# Supabase Migrations & Bootstrap Guide

Run the SQL files inside `supabase/migrations/` in numeric order inside **Supabase Dashboard → SQL Editor**:

1. `001_initial_schema.sql` — Creates `events`, `staff`, `tickets`, `scan_logs`, indexes, and the `prevent_used_ticket_reset` trigger.
2. `002_rls_policies.sql` — Grants least-privilege permissions to `authenticated`, enables RLS on all tables, defines `is_active_staff()` / `is_admin()`, and locks `scan_logs` writes to RPC only.
3. `003_seed_event_and_bootstrap.sql` — Seeds the `NY27` event (`Midnight Gold NYE 2027`) and contains the manual SQL snippet to promote your first Supabase Auth user to `admin` (and add `scanner` staff).
4. `004_admin_ticket_rpcs.sql` — Adds `get_admin_dashboard_stats` and `admin_generate_ticket_batch` (atomic, advisory-locked batch generation for `NY27-0001`..`NY27-0500` with `pgcrypto` tokens and SHA-256 hashes).
5. `005_scanner_validation_rpc.sql` — Adds `validate_ticket_scan` (`SECURITY DEFINER` atomic conditional `UPDATE` from `UNUSED` to `USED`, scanner/admin role check, and automatic `scan_logs` audit trail).
6. `006_admin_management_rpcs.sql` — Adds `admin_cancel_ticket` (allows cancelling `UNUSED` tickets while enforcing immutability of `USED` tickets).
7. `007_unique_ticket_codes_and_history.sql` — Upgrades ticket number generation to non-predictable `NY27-XXXX-XXXX` codes and adds `get_duplicate_scan_summary` to track QRs scanned multiple times.
8. `008_update_event_eclipse_2027.sql` — Updates the seeded `NY27` event name to `ECLIPSE 2027`.
9. `009_two_ticket_tiers_250_each.sql` — Configures the two ticket tiers (`GA + Unlimited Food (₹1,299)` and `GA Entry (₹999)`) with a 250-ticket limit per tier (500 total).
10. `010_scanner_readonly_views.sql` — Allows active `scanner` staff to read live dashboard stats, `scan_logs`, duplicate summary, and paginated ticket statuses (without exposing `qr_token` secrets).

> Security Note: There is intentionally no public signup route for Admin or Scanner accounts. Always create staff users in Supabase Auth and assign their role in `public.staff`.
