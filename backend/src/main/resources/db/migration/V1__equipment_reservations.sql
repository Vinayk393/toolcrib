CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE users (
    id UUID PRIMARY KEY,
    email VARCHAR(254) NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    display_name VARCHAR(120) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'MEMBER',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT chk_users_email_normalized CHECK (email = lower(btrim(email))),
    CONSTRAINT chk_users_role CHECK (role IN ('MEMBER', 'ORGANIZER'))
);

CREATE TABLE equipment (
    id UUID PRIMARY KEY,
    asset_tag VARCHAR(40) NOT NULL,
    name VARCHAR(160) NOT NULL,
    category VARCHAR(80) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    max_loan_hours INTEGER NOT NULL DEFAULT 24,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_equipment_asset_tag UNIQUE (asset_tag),
    CONSTRAINT chk_equipment_max_loan CHECK (max_loan_hours > 0)
);

CREATE TABLE reservations (
    id UUID PRIMARY KEY,
    equipment_id UUID NOT NULL REFERENCES equipment(id),
    user_id UUID NOT NULL REFERENCES users(id),
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    during TSTZRANGE GENERATED ALWAYS AS (tstzrange(start_at, end_at, '[)')) STORED,
    status VARCHAR(20) NOT NULL,
    purpose VARCHAR(240),
    picked_up_at TIMESTAMPTZ,
    returned_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_reservation_time CHECK (end_at > start_at),
    CONSTRAINT chk_reservation_status CHECK (status IN ('CONFIRMED','CHECKED_OUT','RETURNED','CANCELLED')),
    CONSTRAINT chk_reservation_timestamps CHECK (
        (status = 'CONFIRMED' AND picked_up_at IS NULL AND returned_at IS NULL AND cancelled_at IS NULL)
        OR (status = 'CHECKED_OUT' AND picked_up_at IS NOT NULL AND returned_at IS NULL AND cancelled_at IS NULL)
        OR (status = 'RETURNED' AND picked_up_at IS NOT NULL AND returned_at >= picked_up_at AND returned_at IS NOT NULL AND cancelled_at IS NULL)
        OR (status = 'CANCELLED' AND cancelled_at IS NOT NULL AND picked_up_at IS NULL AND returned_at IS NULL)
    ),
    CONSTRAINT excl_no_overlapping_active_reservations
        EXCLUDE USING gist (equipment_id WITH =, during WITH &&)
        WHERE (status IN ('CONFIRMED', 'CHECKED_OUT'))
);

CREATE UNIQUE INDEX uq_one_active_checkout_per_equipment
    ON reservations(equipment_id) WHERE status = 'CHECKED_OUT';
CREATE INDEX ix_reservations_user_start ON reservations(user_id, start_at);

CREATE TABLE maintenance_windows (
    id UUID PRIMARY KEY,
    equipment_id UUID NOT NULL REFERENCES equipment(id),
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    reason VARCHAR(500) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    created_by UUID NOT NULL REFERENCES users(id),
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_maintenance_time CHECK (end_at > start_at),
    CONSTRAINT chk_maintenance_status CHECK (status IN ('ACTIVE','RESOLVED')),
    CONSTRAINT chk_maintenance_resolution CHECK (
        (status = 'ACTIVE' AND resolved_at IS NULL)
        OR (status = 'RESOLVED' AND resolved_at IS NOT NULL)
    )
);
CREATE INDEX ix_maintenance_equipment ON maintenance_windows(equipment_id, start_at, end_at)
    WHERE status = 'ACTIVE';
