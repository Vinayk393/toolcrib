package com.toolcrib;

import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.UUID;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("demo")
class DemoSeeder implements ApplicationRunner {
    private final JdbcTemplate db; private final PasswordEncoder passwords; private final Clock clock;
    DemoSeeder(JdbcTemplate db,PasswordEncoder passwords,Clock clock) { this.db=db;this.passwords=passwords;this.clock=clock; }
    static UUID id(String value) { return UUID.nameUUIDFromBytes(("toolcrib-demo:"+value).getBytes(StandardCharsets.UTF_8)); }
    @Override @Transactional public void run(ApplicationArguments args) {
        // Serialize seeders across simultaneous backend starts. No existing demo row is reset.
        db.execute("SELECT pg_advisory_xact_lock(704271)");
        account("organizer","DemoOrg!2026","ORGANIZER"); account("member","DemoMember!2026","MEMBER"); account("member2","DemoMember!2026","MEMBER");
        String[][] items={
            {"CAM-01","Sony A7 IV Camera Kit","Photography"},{"OSC-02","Rigol Oscilloscope","Electronics"},
            {"SOL-01","Soldering Station","Electronics"},{"PRT-01","Prusa MK4 3D Printer","Fabrication"},
            {"LOG-01","Saleae Logic Analyzer","Electronics"},{"TRP-03","Carbon Fiber Tripod","Photography"},
            {"AUD-02","Wireless Mic Kit","Audio"},{"MCU-04","Raspberry Pi 5 Bench Kit","Computing"}};
        for (var item:items) db.update("INSERT INTO equipment(id,asset_tag,name,category,description,max_loan_hours) VALUES (?,?,?,?,?,24) ON CONFLICT DO NOTHING",id(item[0]),item[0],item[1],item[2],"Complete kit. Please check all accessories before returning.");
        Instant now=clock.instant().truncatedTo(java.time.temporal.ChronoUnit.SECONDS);
        booking("pickup","CAM-01","member",now.minusSeconds(900),now.plusSeconds(3600),"CONFIRMED",null,null);
        booking("checkout","OSC-02","member2",now.minusSeconds(3600),now.plusSeconds(7200),"CHECKED_OUT",now.minusSeconds(3500),null);
        booking("overdue","AUD-02","member",now.minusSeconds(18000),now.minusSeconds(7200),"CHECKED_OUT",now.minusSeconds(17900),null);
        booking("returned","TRP-03","member",now.minusSeconds(86400),now.minusSeconds(82800),"RETURNED",now.minusSeconds(86300),now.minusSeconds(83000));
        booking("upcoming","LOG-01","member2",now.plusSeconds(10800),now.plusSeconds(14400),"CONFIRMED",null,null);
        db.update("INSERT INTO maintenance_windows(id,equipment_id,start_at,end_at,reason,created_by) VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING",id("maintenance"),id("PRT-01"),CribService.ts(now.minusSeconds(1800)),CribService.ts(now.plusSeconds(86400)),"Nozzle calibration and safety inspection",id("organizer"));
    }
    void account(String user,String password,String role) {
        db.update("INSERT INTO users(id,email,password_hash,display_name,role) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING",id(user),user+"@demo.local",passwords.encode(password),"Demo "+user,role);
    }
    void booking(String key,String tag,String user,Instant start,Instant end,String status,Instant pickup,Instant returned) {
        db.update("INSERT INTO reservations(id,equipment_id,user_id,start_at,end_at,status,purpose,picked_up_at,returned_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING",id(key),id(tag),id(user),CribService.ts(start),CribService.ts(end),status,"Demo lab session",pickup==null?null:CribService.ts(pickup),returned==null?null:CribService.ts(returned));
    }
}
