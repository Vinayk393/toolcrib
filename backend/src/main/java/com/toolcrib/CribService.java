package com.toolcrib;

import java.sql.*;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CribService {
    private final JdbcTemplate db;
    private final Clock clock;
    public CribService(JdbcTemplate db, Clock clock) { this.db = db; this.clock = clock; }
    static final RowMapper<Map<String, Object>> ROW = (rs, n) -> {
        Map<String, Object> out = new LinkedHashMap<>();
        var metadata = rs.getMetaData();
        for (int i = 1; i <= metadata.getColumnCount(); i++) {
            String key = metadata.getColumnLabel(i);
            StringBuilder camel = new StringBuilder(); boolean upper = false;
            for (char c : key.toCharArray()) {
                if (c == '_') upper = true;
                else { camel.append(upper ? Character.toUpperCase(c) : c); upper = false; }
            }
            Object v = rs.getObject(i);
            if (v instanceof Timestamp t) v = t.toInstant();
            if (v instanceof OffsetDateTime t) v = t.toInstant();
            out.put(camel.toString(), v);
        }
        return out;
    };
    List<Map<String, Object>> rows(String sql, Object... args) { return db.query(sql, ROW, args); }
    Map<String, Object> one(String sql, Object... args) {
        return rows(sql, args).stream().findFirst().orElseThrow(() -> new ApiProblem(404, "NOT_FOUND", "Record not found."));
    }
    static Timestamp ts(Instant value) { return Timestamp.from(value); }
    static UUID uuid(Object value) { return UUID.fromString(value.toString()); }
    static Instant time(Map<String, Object> row, String key) { return (Instant) row.get(key); }
    boolean organizer(Authentication auth) { return auth != null && auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_ORGANIZER")); }
    UUID actor(Authentication auth) {
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) return null;
        return uuid(one("SELECT id FROM users WHERE email = ?", auth.getName()).get("id"));
    }
    void requireOrganizer(Authentication auth) {
        if (!organizer(auth)) throw new ApiProblem(403, "FORBIDDEN", "Organizer access is required.");
    }
    void lock(UUID id) { one("SELECT id FROM equipment WHERE id = ? FOR UPDATE", id); }
    Map<String, Object> equipment(UUID id) { return one("SELECT * FROM equipment WHERE id = ?", id); }
    boolean exists(String sql, Object... args) { return Boolean.TRUE.equals(db.queryForObject(sql, Boolean.class, args)); }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<Map<String, Object>> catalog(Integer durationMinutes) {
        return rows("SELECT * FROM equipment WHERE NOT archived ORDER BY asset_tag").stream()
            .map(e -> decorateEquipment(e, durationMinutes)).toList();
    }
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Map<String, Object> detail(UUID id, Integer durationMinutes) { return decorateEquipment(equipment(id), durationMinutes); }
    Map<String, Object> decorateEquipment(Map<String, Object> e, Integer durationMinutes) {
        UUID id = uuid(e.get("id")); Instant now = clock.instant();
        boolean overdue = exists("SELECT EXISTS(SELECT 1 FROM reservations WHERE equipment_id=? AND status='CHECKED_OUT' AND end_at < ?)", id, ts(now));
        boolean checkedOut = exists("SELECT EXISTS(SELECT 1 FROM reservations WHERE equipment_id=? AND status='CHECKED_OUT')", id);
        boolean maintenance = exists("SELECT EXISTS(SELECT 1 FROM maintenance_windows WHERE equipment_id=? AND status='ACTIVE' AND start_at<=? AND end_at>?)", id, ts(now), ts(now));
        List<Availability.Interval> blocking = rows("""
            SELECT start_at,end_at FROM reservations WHERE equipment_id=? AND status IN ('CONFIRMED','CHECKED_OUT') AND end_at>?
            UNION ALL SELECT start_at,end_at FROM maintenance_windows WHERE equipment_id=? AND status='ACTIVE' AND end_at>?
            """, id, ts(now), id, ts(now)).stream().map(b -> new Availability.Interval(time(b,"startAt"), time(b,"endAt"))).toList();
        e.put("overdue", overdue); e.put("checkedOut", checkedOut); e.put("inMaintenance", maintenance);
        e.put("nextAvailableAt", new Availability(clock).nextAvailable(blocking, overdue, durationMinutes));
        return e;
    }
    @Transactional
    public Map<String, Object> createEquipment(EquipmentInput input, Authentication auth) {
        requireOrganizer(auth); UUID id = UUID.randomUUID();
        db.update("INSERT INTO equipment(id,asset_tag,name,category,description,max_loan_hours) VALUES (?,?,?,?,?,?)", id,
            input.assetTag().strip(), input.name().strip(), input.category().strip(), input.description(), input.maxLoanHours());
        return equipment(id);
    }
    @Transactional
    public Map<String, Object> updateEquipment(UUID id, EquipmentInput input, Authentication auth) {
        lock(id); requireOrganizer(auth);
        db.update("UPDATE equipment SET asset_tag=?,name=?,category=?,description=?,max_loan_hours=? WHERE id=?",
            input.assetTag().strip(),input.name().strip(),input.category().strip(),input.description(),input.maxLoanHours(),id);
        return equipment(id);
    }
    @Transactional
    public void archiveEquipment(UUID id, Authentication auth) {
        lock(id); requireOrganizer(auth);
        if (exists("SELECT EXISTS(SELECT 1 FROM reservations WHERE equipment_id=? AND status IN ('CONFIRMED','CHECKED_OUT'))",id))
            throw new ApiProblem(409,"ACTIVE_RESERVATIONS","Cancel or finish this item's reservations before archiving it.");
        db.update("UPDATE equipment SET archived=true WHERE id=?", id);
    }

    private static final String RESERVATIONS = """
        SELECT r.id,r.equipment_id,r.start_at,r.end_at,r.status,r.purpose,r.picked_up_at,r.returned_at,r.cancelled_at,
          e.asset_tag,e.name AS equipment_name,
          EXISTS(SELECT 1 FROM maintenance_windows m WHERE m.equipment_id=r.equipment_id AND m.status='ACTIVE'
                 AND m.start_at<r.end_at AND m.end_at>r.start_at) AS maintenance_conflict
        FROM reservations r JOIN equipment e ON e.id=r.equipment_id
        """;
    Map<String, Object> decorateReservation(Map<String, Object> row) {
        boolean overdue = "CHECKED_OUT".equals(row.get("status")) && time(row,"endAt").isBefore(clock.instant());
        row.put("overdue",overdue);
        row.put("overdueMinutes", overdue ? Duration.between(time(row,"endAt"),clock.instant()).toMinutes() : 0);
        return row;
    }
    Map<String, Object> viewReservation(UUID id) { return decorateReservation(one(RESERVATIONS+" WHERE r.id=?",id)); }
    @Transactional(readOnly = true)
    public List<Map<String, Object>> mine(Authentication auth) {
        return rows(RESERVATIONS+" WHERE r.user_id=? ORDER BY r.start_at DESC",actor(auth)).stream().map(this::decorateReservation).toList();
    }
    @Transactional(readOnly = true)
    public Map<String, Object> calendar(Instant start, Instant end, Authentication auth) {
        validateRange(start,end);
        if (Duration.between(start,end).compareTo(Duration.ofDays(14))>0) throw new IllegalArgumentException("Calendar range too long");
        UUID user = actor(auth); boolean admin = organizer(auth);
        var bookings = rows(RESERVATIONS+" WHERE r.status IN ('CONFIRMED','CHECKED_OUT') AND (r.start_at<? AND r.end_at>? OR r.status='CHECKED_OUT' AND r.end_at<?) ORDER BY r.start_at",ts(end),ts(start),ts(clock.instant()));
        for (var b: bookings) {
            var owner = one("SELECT user_id FROM reservations WHERE id=?",b.get("id"));
            boolean own = user != null && user.equals(owner.get("userId")); b.put("mine",own);
            if (!admin && !own) b.put("purpose",null);
            decorateReservation(b);
        }
        var maintenance = rows("SELECT id,equipment_id,start_at,end_at,reason,status FROM maintenance_windows WHERE status='ACTIVE' AND start_at<? AND end_at>?",ts(end),ts(start));
        return Map.of("reservations",bookings,"maintenance",maintenance);
    }
    static void validateRange(Instant start, Instant end) {
        if (start == null || end == null || !end.isAfter(start)) throw new IllegalArgumentException("End must follow start");
    }
    boolean maintenanceOverlap(UUID equipment, Instant start, Instant end) {
        return exists("SELECT EXISTS(SELECT 1 FROM maintenance_windows WHERE equipment_id=? AND status='ACTIVE' AND start_at<? AND end_at>?)", equipment,ts(end),ts(start));
    }
    Map<String, Object> recovery(UUID equipment, Integer duration) {
        Map<String,Object> detail = decorateEquipment(equipment(equipment), duration);
        Map<String,Object> result = new LinkedHashMap<>();
        result.put("nextAvailableAt",detail.get("nextAvailableAt")); result.put("overdue",detail.get("overdue"));
        return result;
    }
    @Transactional
    public Map<String, Object> reserve(ReservationInput input, Authentication auth) {
        lock(input.equipmentId());
        var e = equipment(input.equipmentId()); validateRange(input.startAt(),input.endAt());
        if (Boolean.TRUE.equals(e.get("archived"))) throw new ApiProblem(409,"EQUIPMENT_ARCHIVED","This item is no longer bookable.");
        long minutes = Duration.between(input.startAt(),input.endAt()).toMinutes();
        if (!input.endAt().isAfter(clock.instant()) || input.startAt().isBefore(clock.instant().minus(Duration.ofMinutes(5)))
            || Duration.between(input.startAt(),input.endAt()).compareTo(Duration.ofHours(((Number)e.get("maxLoanHours")).longValue()))>0)
            throw new ApiProblem(400,"INVALID_BOOKING_TIME","Choose a current or future slot within the item's maximum loan length.");
        if (maintenanceOverlap(input.equipmentId(),input.startAt(),input.endAt()))
            throw new ApiProblem(409,"EQUIPMENT_IN_MAINTENANCE","This time overlaps active maintenance.",recovery(input.equipmentId(),(int)Math.max(1,minutes)));
        if (exists("SELECT EXISTS(SELECT 1 FROM reservations WHERE equipment_id=? AND status IN ('CONFIRMED','CHECKED_OUT') AND start_at<? AND end_at>?)", input.equipmentId(),ts(input.endAt()),ts(input.startAt())))
            throw new ApiProblem(409,"RESERVATION_OVERLAP","This item is already reserved during that time.",recovery(input.equipmentId(),(int)Math.max(1,minutes)));
        UUID id = UUID.randomUUID();
        db.update("INSERT INTO reservations(id,equipment_id,user_id,start_at,end_at,status,purpose) VALUES (?,?,?,?,?,'CONFIRMED',?)",id,input.equipmentId(),actor(auth),ts(input.startAt()),ts(input.endAt()),input.purpose());
        return viewReservation(id);
    }
    // equipment_id is immutable in this API. Look up the lock key, lock equipment, then re-read state.
    Map<String, Object> lockedReservation(UUID id) {
        UUID equipmentId = uuid(one("SELECT equipment_id FROM reservations WHERE id=?",id).get("equipmentId"));
        lock(equipmentId); return one("SELECT * FROM reservations WHERE id=?",id);
    }
    void requireOwnerOrOrganizer(Map<String,Object> row, Authentication auth) {
        if (!organizer(auth) && !actor(auth).equals(row.get("userId"))) throw new ApiProblem(403,"FORBIDDEN","This reservation belongs to another member.");
    }
    void requireStatus(Map<String,Object> row, String status) {
        if (!status.equals(row.get("status"))) throw new ApiProblem(409,"INVALID_RESERVATION_STATE","The reservation state has changed. Refresh and try again.");
    }
    @Transactional
    public Map<String,Object> cancel(UUID id, Authentication auth) {
        var row=lockedReservation(id); requireOwnerOrOrganizer(row,auth); requireStatus(row,"CONFIRMED");
        db.update("UPDATE reservations SET status='CANCELLED',cancelled_at=?,updated_at=? WHERE id=?",ts(clock.instant()),ts(clock.instant()),id);
        return viewReservation(id);
    }
    @Transactional
    public Map<String,Object> pickup(UUID id, Authentication auth) {
        var row=lockedReservation(id); requireOrganizer(auth);
        UUID equipmentId=uuid(row.get("equipmentId"));
        var current=rows("SELECT u.display_name,u.email,r.end_at FROM reservations r JOIN users u ON u.id=r.user_id WHERE r.equipment_id=? AND r.status='CHECKED_OUT'",equipmentId);
        var rejection=new ReservationRules(clock).pickup(ReservationRules.Status.valueOf(row.get("status").toString()),time(row,"startAt"),time(row,"endAt"),!current.isEmpty(),maintenanceOverlap(equipmentId,time(row,"startAt"),time(row,"endAt")));
        if (rejection!=null) throw new ApiProblem(409,rejection.code(),rejection.message(),current.isEmpty()?Map.of():Map.of("currentHolder",current.getFirst()));
        db.update("UPDATE reservations SET status='CHECKED_OUT',picked_up_at=?,updated_at=? WHERE id=?",ts(clock.instant()),ts(clock.instant()),id);
        return viewReservation(id);
    }
    @Transactional
    public Map<String,Object> giveBack(UUID id, Authentication auth) {
        var row=lockedReservation(id); requireOwnerOrOrganizer(row,auth); requireStatus(row,"CHECKED_OUT");
        db.update("UPDATE reservations SET status='RETURNED',returned_at=?,updated_at=? WHERE id=?",ts(clock.instant()),ts(clock.instant()),id);
        return viewReservation(id);
    }
    @Transactional
    public Map<String,Object> createMaintenance(MaintenanceInput input, Authentication auth) {
        lock(input.equipmentId()); requireOrganizer(auth); validateRange(input.startAt(),input.endAt());
        UUID id=UUID.randomUUID();
        db.update("INSERT INTO maintenance_windows(id,equipment_id,start_at,end_at,reason,created_by) VALUES (?,?,?,?,?,?)",id,input.equipmentId(),ts(input.startAt()),ts(input.endAt()),input.reason(),actor(auth));
        var affected=rows(RESERVATIONS+" WHERE r.equipment_id=? AND r.status IN ('CONFIRMED','CHECKED_OUT') AND r.start_at<? AND r.end_at>?",input.equipmentId(),ts(input.endAt()),ts(input.startAt()));
        for (var row : affected) {
            row.put("borrower", one("SELECT u.display_name,u.email FROM users u JOIN reservations r ON u.id=r.user_id WHERE r.id=?", row.get("id")));
            decorateReservation(row);
        }
        return Map.of("window",one("SELECT * FROM maintenance_windows WHERE id=?",id),"affectedReservations",affected);
    }
    @Transactional
    public Map<String,Object> resolveMaintenance(UUID id, Authentication auth) {
        UUID equipmentId=uuid(one("SELECT equipment_id FROM maintenance_windows WHERE id=?",id).get("equipmentId"));
        lock(equipmentId); requireOrganizer(auth);
        if (db.update("UPDATE maintenance_windows SET status='RESOLVED',resolved_at=? WHERE id=? AND status='ACTIVE'",ts(clock.instant()),id)!=1)
            throw new ApiProblem(409,"INVALID_MAINTENANCE_STATE","This window is already resolved.");
        return one("SELECT * FROM maintenance_windows WHERE id=?",id);
    }
    @Transactional(readOnly=true)
    public List<Map<String,Object>> maintenance(Authentication auth) { requireOrganizer(auth); return rows("SELECT m.*,e.asset_tag FROM maintenance_windows m JOIN equipment e ON e.id=m.equipment_id WHERE m.status='ACTIVE' ORDER BY m.start_at"); }
    @Transactional(readOnly=true)
    public List<Map<String,Object>> organizerReservations(boolean overdue, Authentication auth) {
        requireOrganizer(auth);
        String filter=overdue?"r.status='CHECKED_OUT' AND r.end_at<?":"r.status='CONFIRMED' AND r.end_at>?";
        var result=rows(RESERVATIONS+" WHERE "+filter+" ORDER BY r.start_at",ts(clock.instant()));
        for(var row:result) {
            row.put("borrower",one("SELECT u.display_name,u.email FROM users u JOIN reservations r ON u.id=r.user_id WHERE r.id=?",row.get("id")));
            decorateReservation(row);
        }
        return result;
    }
}
