# Working assumptions pending organizer validation

These policies are proposals, not validated organizer requirements.

| Policy | Proposed v1 behavior | Configuration |
| --- | --- | --- |
| Approval | Reservations confirm immediately | Future approval flow requires explicit state/schema changes |
| Maximum loan | 24 hours by default | `equipment.max_loan_hours` |
| Pickup window | `start_at <= now < end_at` | Domain policy object; validate changes with organizer |
| Overdue grace | Zero, overdue when `end_at < now` | Domain policy object |
| Maintenance | Preserve bookings and flag all affected active reservations | Return affected reservations atomically |
| Return | Borrower may record their own return | Validate whether organizer inspection is required |
| Availability search | Default 60 minutes; ceil candidate to UTC quarter-hour; search 14 days | Explicit validated duration |

A late return makes physical availability unknown. Never promise a next free time while an overdue item remains checked out. Maintenance overlaps confirmed or checked-out reservations without deleting them. Pickup must be denied for any active maintenance overlapping the reservation.

The maximum loan setting must be checked under the equipment lock. Account registration must always assign MEMBER; only a trusted administrative process can assign ORGANIZER.

Booking creation accepts start times up to five minutes in the past to support an immediate handoff despite clock/UI minute rounding; the end must remain in the future. Existing reservation/window equipment IDs are immutable through the API. Deleting an equipment item archives it and preserves history; active reservations must be resolved first. These are additional v1 assumptions pending organizer validation.
