package com.toolcrib;

import java.time.Clock;
import java.time.Instant;
import java.util.Objects;

/** Checked inside the equipment transaction, after SELECT ... FOR UPDATE. */
public final class ReservationRules {
    public enum Status { CONFIRMED, CHECKED_OUT, RETURNED, CANCELLED }
    public record Rejection(String code, String message) {}
    private final Clock clock;
    public ReservationRules(Clock clock) { this.clock = Objects.requireNonNull(clock); }

    public boolean overdue(Status status, Instant end) {
        return status == Status.CHECKED_OUT && end.isBefore(clock.instant());
    }

    public Rejection pickup(Status status, Instant start, Instant end,
                            boolean physicallyCheckedOut, boolean maintenanceConflict) {
        if (status != Status.CONFIRMED)
            return new Rejection("INVALID_RESERVATION_STATE", "Only confirmed reservations can be picked up.");
        if (physicallyCheckedOut)
            return new Rejection("EQUIPMENT_CURRENTLY_CHECKED_OUT", "This item has not yet been returned.");
        Instant now = clock.instant();
        if (now.isBefore(start) || !now.isBefore(end))
            return new Rejection("OUTSIDE_PICKUP_WINDOW", "Pickup is allowed from the reservation start until its end.");
        if (maintenanceConflict)
            return new Rejection("EQUIPMENT_IN_MAINTENANCE", "This reservation overlaps active maintenance.");
        return null;
    }

    public static boolean canTransition(Status from, Status to) {
        return (from == Status.CONFIRMED && (to == Status.CHECKED_OUT || to == Status.CANCELLED))
            || (from == Status.CHECKED_OUT && to == Status.RETURNED);
    }
}
