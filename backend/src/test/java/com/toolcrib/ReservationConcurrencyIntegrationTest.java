package com.toolcrib;

import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import com.fasterxml.jackson.databind.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.*;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class ReservationConcurrencyIntegrationTest {
    @Container static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16");
    @DynamicPropertySource static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url",POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username",POSTGRES::getUsername);
        registry.add("spring.datasource.password",POSTGRES::getPassword);
        registry.add("spring.datasource.hikari.maximum-pool-size",()->16);
    }
    static final Instant NOW=Instant.parse("2026-12-30T12:00:00Z");
    static final UUID ITEM=UUID.fromString("00000000-0000-0000-0000-000000000001");
    static final UUID MEMBER=UUID.fromString("00000000-0000-0000-0000-000000000002");
    static final UUID ORGANIZER=UUID.fromString("00000000-0000-0000-0000-000000000003");
    @TestConfiguration static class TimeConfig {
        @Bean @Primary TestClock testClock() { return new TestClock(); }
    }
    static final class TestClock extends Clock {
        final AtomicReference<Instant> time=new AtomicReference<>(NOW);
        public ZoneId getZone() { return ZoneOffset.UTC; }
        public Clock withZone(ZoneId zone) { return this; }
        public Instant instant() { return time.get(); }
    }
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired TestClock clock;
    @BeforeEach void seed() {
        clock.time.set(NOW);
        db.execute("TRUNCATE maintenance_windows,reservations,equipment,users CASCADE");
        db.update("INSERT INTO users(id,email,password_hash,display_name,role) VALUES (?,?,'unused','Test member','MEMBER')",MEMBER,"member@demo.local");
        db.update("INSERT INTO users(id,email,password_hash,display_name,role) VALUES (?,?,'unused','Test organizer','ORGANIZER')",ORGANIZER,"organizer@demo.local");
        db.update("INSERT INTO users(id,email,password_hash,display_name,role) VALUES (?,'other@demo.local','unused','Other member','MEMBER')", UUID.randomUUID());
        db.update("INSERT INTO equipment(id,asset_tag,name,category,max_loan_hours) VALUES (?,'TEST-01','Test bench','Electronics',24)",ITEM);
    }
    String request(Instant start,Instant end) throws Exception {
        return json.writeValueAsString(Map.of("equipmentId",ITEM,"startAt",start.toString(),"endAt",end.toString(),"purpose","Test slot"));
    }
    MvcResult reserve(Instant start,Instant end) throws Exception {
        return mvc.perform(post("/api/v1/reservations").with(user("member@demo.local").roles("MEMBER")).with(csrf())
            .contentType("application/json").content(request(start,end))).andReturn();
    }
    JsonNode body(MvcResult result) throws Exception { return json.readTree(result.getResponse().getContentAsString()); }
    UUID booking(Instant start,Instant end) throws Exception {
        var result=reserve(start,end); assertEquals(201,result.getResponse().getStatus(),result.getResponse().getContentAsString());
        return UUID.fromString(body(result).path("id").asText());
    }
    MvcResult action(UUID id,String action,String email,String role) throws Exception {
        String prefix=action.equals("pickup")?"/api/v1/organizer/reservations/":"/api/v1/reservations/";
        return mvc.perform(post(prefix+id+"/"+action).with(user(email).roles(role)).with(csrf())).andReturn();
    }
    @Test @Timeout(90) void simultaneousReservationRace() throws Exception {
        var barrier=new CyclicBarrier(12); var pool=Executors.newFixedThreadPool(12);
        try {
            List<Future<MvcResult>> futures=new ArrayList<>();
            for(int i=0;i<12;i++) futures.add(pool.submit(()->{ barrier.await(10,TimeUnit.SECONDS);return reserve(NOW.plusSeconds(3600),NOW.plusSeconds(7200)); }));
            int created=0,conflicts=0;
            for(var future:futures) {
                var result=future.get(30,TimeUnit.SECONDS); int status=result.getResponse().getStatus();
                if(status==201) created++;
                else { assertEquals(409,status,result.getResponse().getContentAsString());assertEquals("RESERVATION_OVERLAP",body(result).path("code").asText());conflicts++; }
            }
            assertEquals(1,created);assertEquals(11,conflicts);
            assertEquals(1,db.queryForObject("SELECT count(*) FROM reservations WHERE status IN ('CONFIRMED','CHECKED_OUT')",Integer.class));
        } finally { pool.shutdownNow(); }
    }
    @RepeatedTest(5) @Timeout(90) void bookingVersusMaintenanceRace() throws Exception {
        var barrier=new CyclicBarrier(2);var pool=Executors.newFixedThreadPool(2);
        try {
            var booking=pool.submit(()->{barrier.await(10,TimeUnit.SECONDS);return reserve(NOW.plusSeconds(3600),NOW.plusSeconds(7200));});
            var maintenance=pool.submit(()->{
                barrier.await(10,TimeUnit.SECONDS);
                return mvc.perform(post("/api/v1/maintenance").with(user("organizer@demo.local").roles("ORGANIZER")).with(csrf()).contentType("application/json")
                    .content(json.writeValueAsString(Map.of("equipmentId",ITEM,"startAt",NOW.plusSeconds(3500).toString(),"endAt",NOW.plusSeconds(7300).toString(),"reason","Safety inspection")))).andReturn();
            });
            var b=booking.get(30,TimeUnit.SECONDS);var m=maintenance.get(30,TimeUnit.SECONDS);
            assertEquals(201,m.getResponse().getStatus());
            if(b.getResponse().getStatus()==201) {
                assertEquals(1,body(m).path("affectedReservations").size());
                assertEquals(body(b).path("id").asText(),body(m).path("affectedReservations").get(0).path("id").asText());
                var mine=mvc.perform(get("/api/v1/reservations/mine").with(user("member@demo.local"))).andReturn();
                assertTrue(body(mine).get(0).path("maintenanceConflict").asBoolean());
                clock.time.set(NOW.plusSeconds(3600));
                assertEquals("EQUIPMENT_IN_MAINTENANCE",body(action(UUID.fromString(body(b).path("id").asText()),"pickup","organizer@demo.local","ORGANIZER")).path("code").asText());
            } else {
                assertEquals(409,b.getResponse().getStatus());assertEquals("EQUIPMENT_IN_MAINTENANCE",body(b).path("code").asText());
                assertEquals(0,body(m).path("affectedReservations").size());
            }
        } finally {pool.shutdownNow();}
    }
    @Test void overdueAvailabilityAndPhysicalPickupBlock() throws Exception {
        UUID old=UUID.randomUUID();
        db.update("INSERT INTO reservations(id,equipment_id,user_id,start_at,end_at,status,picked_up_at) VALUES (?,?,?,?,?,'CHECKED_OUT',?)",old,ITEM,MEMBER,CribService.ts(NOW.minusSeconds(7200)),CribService.ts(NOW.minusSeconds(3600)),CribService.ts(NOW.minusSeconds(7100)));
        UUID next=booking(NOW,NOW.plusSeconds(3600));
        var detail=mvc.perform(get("/api/v1/equipment/"+ITEM).with(user("member@demo.local"))).andReturn();
        assertTrue(body(detail).path("nextAvailableAt").isNull());assertTrue(body(detail).path("overdue").asBoolean());
        var blocked=action(next,"pickup","organizer@demo.local","ORGANIZER");
        assertEquals(409,blocked.getResponse().getStatus());assertEquals("EQUIPMENT_CURRENTLY_CHECKED_OUT",body(blocked).path("code").asText());
        assertTrue(body(blocked).has("currentHolder"));
        assertEquals(200,action(old,"return","member@demo.local","MEMBER").getResponse().getStatus());
        assertEquals(200,action(next,"pickup","organizer@demo.local","ORGANIZER").getResponse().getStatus());
    }
    @Test void pickupWindowBoundaries() throws Exception {
        UUID id=booking(NOW.plusSeconds(60),NOW.plusSeconds(3600));
        var early=action(id,"pickup","organizer@demo.local","ORGANIZER");
        assertEquals(409,early.getResponse().getStatus());assertEquals("OUTSIDE_PICKUP_WINDOW",body(early).path("code").asText());
        clock.time.set(NOW.plusSeconds(3600));
        assertEquals("OUTSIDE_PICKUP_WINDOW",body(action(id,"pickup","organizer@demo.local","ORGANIZER")).path("code").asText());
        clock.time.set(NOW.plusSeconds(60));
        assertEquals(200,action(id,"pickup","organizer@demo.local","ORGANIZER").getResponse().getStatus());
    }
    @Test void halfOpenRangesAndStateRelease() throws Exception {
        UUID first=booking(NOW,NOW.plusSeconds(3600));
        UUID second=booking(NOW.plusSeconds(3600),NOW.plusSeconds(7200));
        for(var times:List.of(new long[]{1800,5400},new long[]{0,7200},new long[]{600,1200}))
            assertEquals(409,reserve(NOW.plusSeconds(times[0]),NOW.plusSeconds(times[1])).getResponse().getStatus());
        assertEquals(200,action(first,"cancel","member@demo.local","MEMBER").getResponse().getStatus());
        UUID replacement=booking(NOW,NOW.plusSeconds(3600));
        assertEquals(200,action(replacement,"pickup","organizer@demo.local","ORGANIZER").getResponse().getStatus());
        assertEquals(200,action(replacement,"return","member@demo.local","MEMBER").getResponse().getStatus());
        booking(NOW,NOW.plusSeconds(3600));
        assertNotNull(second);
    }
    @Test void authenticationCsrfRbacAndOwnership() throws Exception {
        assertEquals(200,mvc.perform(get("/api/v1/equipment")).andReturn().getResponse().getStatus());
        assertEquals(401,mvc.perform(get("/api/v1/auth/me")).andReturn().getResponse().getStatus());
        assertEquals(403,mvc.perform(post("/api/v1/reservations").with(user("member@demo.local")).contentType("application/json").content(request(NOW,NOW.plusSeconds(60)))).andReturn().getResponse().getStatus());
        assertEquals(403,mvc.perform(post("/api/v1/reservations").with(user("member@demo.local")).with(csrf().useInvalidToken()).contentType("application/json").content(request(NOW,NOW.plusSeconds(60)))).andReturn().getResponse().getStatus());
        assertEquals(403,mvc.perform(get("/api/v1/organizer/pickups").with(user("member@demo.local").roles("MEMBER"))).andReturn().getResponse().getStatus());
        UUID id=booking(NOW,NOW.plusSeconds(3600));
        assertEquals(403,action(id,"cancel","other@demo.local","MEMBER").getResponse().getStatus());
        assertEquals(403,action(id,"pickup","member@demo.local","MEMBER").getResponse().getStatus());
        action(id,"pickup","organizer@demo.local","ORGANIZER");
        assertEquals(403,action(id,"return","other@demo.local","MEMBER").getResponse().getStatus());
        var calendar=mvc.perform(get("/api/v1/calendar").param("start",NOW.toString()).param("end",NOW.plusSeconds(86400).toString()).with(user("organizer@demo.local").roles("MEMBER"))).andReturn();
        assertNull(body(calendar).path("reservations").get(0).get("borrower"));
        assertTrue(body(calendar).path("reservations").get(0).path("purpose").isNull());
        var publicCalendar=mvc.perform(get("/api/v1/calendar").param("start",NOW.toString()).param("end",NOW.plusSeconds(86400).toString())).andReturn();
        assertEquals(200,publicCalendar.getResponse().getStatus());
        var publicBooking=body(publicCalendar).path("reservations").get(0);
        assertTrue(publicBooking.path("purpose").isNull());
        assertFalse(publicBooking.has("borrower"));
        assertFalse(publicBooking.path("mine").asBoolean());
    }
    @Test void databaseConstraintNamesMapToSafeErrors() throws Exception {
        var duplicate=mvc.perform(post("/api/v1/auth/register").with(csrf()).contentType("application/json")
            .content("{\"email\":\"member@demo.local\",\"password\":\"DuplicatePass!2026\",\"displayName\":\"Member\"}")).andReturn();
        assertEquals(409,duplicate.getResponse().getStatus());assertEquals("EMAIL_ALREADY_EXISTS",body(duplicate).path("code").asText());
        var tag=mvc.perform(post("/api/v1/organizer/equipment").with(user("organizer@demo.local").roles("ORGANIZER")).with(csrf()).contentType("application/json")
            .content("{\"assetTag\":\"TEST-01\",\"name\":\"Duplicate\",\"category\":\"Lab\",\"description\":\"Test\",\"maxLoanHours\":24}")).andReturn();
        assertEquals("ASSET_TAG_ALREADY_EXISTS",body(tag).path("code").asText());
        UUID first=booking(NOW,NOW.plusSeconds(3600));
        // Direct SQL proves the safety nets, independently of application prechecks.
        var overlap=assertThrows(org.springframework.dao.DataIntegrityViolationException.class,()->
            db.update("INSERT INTO reservations(id,equipment_id,user_id,start_at,end_at,status) VALUES (?,?,?,?,?,'CONFIRMED')",UUID.randomUUID(),ITEM,MEMBER,CribService.ts(NOW),CribService.ts(NOW.plusSeconds(3600))));
        var advice=new ApiErrors();assertEquals("RESERVATION_OVERLAP",advice.integrity(overlap).getBody().get("code"));
        action(first,"pickup","organizer@demo.local","ORGANIZER");
        var checkout=assertThrows(org.springframework.dao.DataIntegrityViolationException.class,()->
            db.update("INSERT INTO reservations(id,equipment_id,user_id,start_at,end_at,status,picked_up_at) VALUES (?,?,?,?,?,'CHECKED_OUT',?)",UUID.randomUUID(),ITEM,MEMBER,CribService.ts(NOW.plusSeconds(3600)),CribService.ts(NOW.plusSeconds(7200)),CribService.ts(NOW)));
        assertEquals("EQUIPMENT_CURRENTLY_CHECKED_OUT",advice.integrity(checkout).getBody().get("code"));
        assertEquals("CONFLICT",DatabaseConflicts.code("23505","unexpected_constraint"));
        assertEquals("CONFLICT",DatabaseConflicts.code("23P01","uq_users_email"));
    }
    // csrf() request postprocessors replace the shared filter's repository with a test wrapper.
    // Rebuild the context so this test exercises the real cookie repository independently.
    @org.springframework.test.annotation.DirtiesContext(methodMode = org.springframework.test.annotation.DirtiesContext.MethodMode.BEFORE_METHOD)
    @Test void realSessionLoginAndSpaCookieCsrf() throws Exception {
        var tokenResult=mvc.perform(get("/api/v1/auth/csrf")).andReturn();
        var cookie=tokenResult.getResponse().getCookie("XSRF-TOKEN");assertNotNull(cookie);
        db.update("UPDATE users SET password_hash=? WHERE id=?",new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder().encode("TestPassword!2026"),MEMBER);
        var login=mvc.perform(post("/api/v1/auth/login").cookie(cookie).header("X-XSRF-TOKEN",cookie.getValue())
            .param("username","member@demo.local").param("password","TestPassword!2026")).andReturn();
        assertEquals(200,login.getResponse().getStatus());
        var session=(org.springframework.mock.web.MockHttpSession)login.getRequest().getSession(false);assertNotNull(session);
        assertEquals(200,mvc.perform(get("/api/v1/auth/me").session(session)).andReturn().getResponse().getStatus());
        var refresh=mvc.perform(get("/api/v1/auth/csrf").session(session)).andReturn();
        var fresh=refresh.getResponse().getCookie("XSRF-TOKEN");assertNotNull(fresh);
        assertEquals(200,mvc.perform(post("/api/v1/auth/logout").session(session).cookie(fresh).header("X-XSRF-TOKEN",fresh.getValue())).andReturn().getResponse().getStatus());
    }
    @Test void maintenanceResolutionRestoresBookingAndPickup() throws Exception {
        UUID id=booking(NOW,NOW.plusSeconds(3600));
        var created=mvc.perform(post("/api/v1/maintenance").with(user("organizer@demo.local").roles("ORGANIZER")).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(Map.of("equipmentId",ITEM,"startAt",NOW.toString(),"endAt",NOW.plusSeconds(7200).toString(),"reason","Inspection")))).andReturn();
        assertEquals(201,created.getResponse().getStatus());
        var affected=body(created).path("affectedReservations");
        assertEquals(1,affected.size());assertTrue(affected.get(0).path("maintenanceConflict").asBoolean());
        assertEquals("member@demo.local",affected.get(0).path("borrower").path("email").asText());
        assertEquals("EQUIPMENT_IN_MAINTENANCE",body(action(id,"pickup","organizer@demo.local","ORGANIZER")).path("code").asText());
        String window=body(created).path("window").path("id").asText();
        assertEquals(200,mvc.perform(post("/api/v1/maintenance/"+window+"/resolve").with(user("organizer@demo.local").roles("ORGANIZER")).with(csrf())).andReturn().getResponse().getStatus());
        var mine=mvc.perform(get("/api/v1/reservations/mine").with(user("member@demo.local"))).andReturn();
        assertFalse(body(mine).get(0).path("maintenanceConflict").asBoolean());
        assertEquals(200,action(id,"pickup","organizer@demo.local","ORGANIZER").getResponse().getStatus());
    }
    @Autowired org.springframework.transaction.PlatformTransactionManager transactions;
    @Test void demoSeederIsIdempotentAndHasRequiredFixtures() {
        db.execute("TRUNCATE maintenance_windows,reservations,equipment,users CASCADE");
        var seeder=new DemoSeeder(db,new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(),clock);
        var template=new org.springframework.transaction.support.TransactionTemplate(transactions);
        template.executeWithoutResult(status->seeder.run(null));
        template.executeWithoutResult(status->seeder.run(null));
        assertEquals(8,db.queryForObject("SELECT count(*) FROM equipment",Integer.class));
        assertEquals(3,db.queryForObject("SELECT count(*) FROM users",Integer.class));
        assertEquals(5,db.queryForObject("SELECT count(*) FROM reservations",Integer.class));
        assertEquals(1,db.queryForObject("SELECT count(*) FROM reservations WHERE status='CHECKED_OUT' AND end_at<?",Integer.class,CribService.ts(NOW)));
        assertEquals(1,db.queryForObject("SELECT count(*) FROM maintenance_windows m JOIN equipment e ON e.id=m.equipment_id WHERE e.asset_tag='PRT-01' AND m.status='ACTIVE'",Integer.class));
    }

}
