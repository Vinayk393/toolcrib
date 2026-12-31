package com.toolcrib;

import java.time.*;
import java.util.*;
import static com.toolcrib.ReservationRules.Status.*;

/** Executable domain checks independent of Spring; integration tests are still required. */
public final class DomainChecks {
    private static int checks;
    private static final Instant NOW = Instant.parse("2026-12-30T10:00:00Z");
    private static Instant t(String time) { return Instant.parse("2026-12-30T" + time + "Z"); }
    private static Availability.Interval span(String a, String b) {
        return new Availability.Interval(t(a), t(b));
    }
    private static void eq(Object expected, Object actual) {
        checks++;
        if (!Objects.equals(expected, actual)) throw new AssertionError("Expected " + expected + ", got " + actual);
    }
    public static void main(String[] args) {
        var a = new Availability(Clock.fixed(NOW, ZoneOffset.UTC));
        eq(NOW, a.nextAvailable(List.of(), false, null));
        eq(null, a.nextAvailable(List.of(), true, 60));
        eq(t("12:00:00"), a.nextAvailable(List.of(span("10:00:00","11:00:00"), span("10:30:00","12:00:00")), false, 60));
        eq(NOW, a.nextAvailable(List.of(span("11:00:00","12:00:00")), false, 60));
        eq(t("11:15:00"), a.nextAvailable(List.of(span("10:00:00","11:01:00")), false, 60));
        eq(false, span("10:00:00","11:00:00").overlaps(span("11:00:00","12:00:00")));
        eq(true, span("10:00:00","12:00:00").overlaps(span("10:30:00","11:00:00")));
        eq(t("10:15:00"), Availability.ceilQuarter(NOW.plusNanos(1)));
        eq(t("10:00:00"), Availability.ceilQuarter(NOW));
        eq(null, a.nextAvailable(List.of(new Availability.Interval(NOW, NOW.plus(Duration.ofDays(14)))), false, 60));
        try { a.nextAvailable(List.of(), false, 0); throw new AssertionError("Accepted zero duration"); }
        catch (IllegalArgumentException expected) { checks++; }
        var rules = new ReservationRules(Clock.fixed(NOW, ZoneOffset.UTC));
        eq(null, rules.pickup(CONFIRMED, NOW, NOW.plusSeconds(60), false, false));
        eq("OUTSIDE_PICKUP_WINDOW", rules.pickup(CONFIRMED, NOW.plusSeconds(1), NOW.plusSeconds(60), false, false).code());
        eq("OUTSIDE_PICKUP_WINDOW", rules.pickup(CONFIRMED, NOW.minusSeconds(60), NOW, false, false).code());
        eq("EQUIPMENT_CURRENTLY_CHECKED_OUT", rules.pickup(CONFIRMED, NOW, NOW.plusSeconds(60), true, false).code());
        eq("EQUIPMENT_IN_MAINTENANCE", rules.pickup(CONFIRMED, NOW, NOW.plusSeconds(60), false, true).code());
        eq(true, rules.overdue(CHECKED_OUT, NOW.minusSeconds(1)));
        eq(false, rules.overdue(CHECKED_OUT, NOW));
        eq(false, rules.overdue(RETURNED, NOW.minusSeconds(1)));
        eq(true, ReservationRules.canTransition(CONFIRMED, CANCELLED));
        eq(true, ReservationRules.canTransition(CHECKED_OUT, RETURNED));
        eq(false, ReservationRules.canTransition(RETURNED, CHECKED_OUT));
        eq("RESERVATION_OVERLAP", DatabaseConflicts.code("23P01", "excl_no_overlapping_active_reservations"));
        eq("EMAIL_ALREADY_EXISTS", DatabaseConflicts.code("23505", "uq_users_email"));
        eq("ASSET_TAG_ALREADY_EXISTS", DatabaseConflicts.code("23505", "uq_equipment_asset_tag"));
        eq("EQUIPMENT_CURRENTLY_CHECKED_OUT", DatabaseConflicts.code("23505", "uq_one_active_checkout_per_equipment"));
        eq("CONFLICT", DatabaseConflicts.code("23505", "excl_no_overlapping_active_reservations"));
        eq("CONFLICT", DatabaseConflicts.code("23P01", "uq_users_email"));
        eq("CONFLICT", DatabaseConflicts.code("23505", null));
        eq(null, DatabaseConflicts.code("08001", "uq_users_email"));
        System.out.println("PASS: " + checks + " domain checks");
    }
}
