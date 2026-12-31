package com.toolcrib;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;

/** Pure scheduling rules; callers supply all active blocking intervals for one item. */
public final class Availability {
    private static final long QUARTER_SECONDS = 15 * 60;
    private final Clock clock;

    public Availability(Clock clock) { this.clock = Objects.requireNonNull(clock); }

    public record Interval(Instant start, Instant end) {
        public Interval {
            Objects.requireNonNull(start);
            Objects.requireNonNull(end);
            if (!end.isAfter(start)) throw new IllegalArgumentException("End must follow start");
        }
        public boolean overlaps(Interval other) {
            return start.isBefore(other.end) && other.start.isBefore(end);
        }
    }

    public static Instant ceilQuarter(Instant value) {
        long seconds = value.getEpochSecond();
        long floor = Math.floorDiv(seconds, QUARTER_SECONDS) * QUARTER_SECONDS;
        return seconds == floor && value.getNano() == 0
            ? value : Instant.ofEpochSecond(Math.addExact(floor, QUARTER_SECONDS));
    }

    /** Null explicitly means no promised availability; never infer an overdue return. */
    public Instant nextAvailable(List<Interval> blocking, boolean overdueCheckout, Integer durationMinutes) {
        int minutes = durationMinutes == null ? 60 : durationMinutes;
        if (minutes <= 0 || minutes > 14 * 24 * 60)
            throw new IllegalArgumentException("Duration must be 1 to 20160 minutes");
        if (overdueCheckout) return null;
        Instant now = clock.instant();
        Instant candidate = ceilQuarter(now);
        Instant horizon = now.plus(Duration.ofDays(14));
        Duration duration = Duration.ofMinutes(minutes);
        for (Interval interval : blocking.stream().sorted(Comparator.comparing(Interval::start)).toList()) {
            if (!interval.end.isAfter(candidate)) continue;
            if (!candidate.plus(duration).isAfter(interval.start)) break;
            candidate = ceilQuarter(interval.end);
        }
        return candidate.plus(duration).isAfter(horizon) ? null : candidate;
    }
}
