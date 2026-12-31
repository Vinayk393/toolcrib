package com.toolcrib;

/** Only SQLSTATE plus the exact constraint selects a public conflict code. */
public final class DatabaseConflicts {
    private DatabaseConflicts() {}
    public static String code(String sqlState, String constraint) {
        if ("23P01".equals(sqlState))
            return "excl_no_overlapping_active_reservations".equals(constraint)
                ? "RESERVATION_OVERLAP" : "CONFLICT";
        if (!"23505".equals(sqlState)) return null;
        if (constraint == null) return "CONFLICT";
        return switch (constraint) {
            case "uq_one_active_checkout_per_equipment" -> "EQUIPMENT_CURRENTLY_CHECKED_OUT";
            case "uq_users_email" -> "EMAIL_ALREADY_EXISTS";
            case "uq_equipment_asset_tag" -> "ASSET_TAG_ALREADY_EXISTS";
            default -> "CONFLICT";
        };
    }
}
