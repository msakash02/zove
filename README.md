# Midnight Gold NYE 2027 — Ticketing & QR Entry System

Mobile-first New Year Event Ticketing and QR-Based Entry Management System built with React, Vite, JavaScript, Tailwind CSS, and Supabase PostgreSQL/Auth.

## Local Development

1. Install dependencies:
   ```powershell
   npm.cmd install
   ```
2. Configure environment variables:
   - Copy `.env.example` to `.env`
   - Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (public publishable/anon key only — never add `service_role` or database passwords)
3. Apply SQL migrations in **Supabase Dashboard → SQL Editor** in numeric order (`001` through `006`) inside `supabase/migrations/`.
4. Create staff users in **Supabase Dashboard → Authentication → Users → Add user** and assign `admin` or `scanner` roles in `public.staff`.
5. Run locally:
   ```powershell
   npm.cmd run dev
   ```

## Pre-Event End-to-End Verification Checklist

- [ ] **Public Home Page (`/`)**: Loads cleanly on mobile & desktop, displays event date/venue, highlights, pass categories (no payment gateway), and contact info.
- [ ] **Admin & Scanner Auth (`/login`)**: Unauthenticated access to `/admin`, `/admin/generate`, `/admin/tickets`, `/admin/scans`, and `/scanner` redirects to `/login`. Public signup does not exist.
- [ ] **Role Isolation**: `scanner` accounts are blocked from `/admin*` routes and can only scan via `validate_ticket_scan` RPC.
- [ ] **500-Ticket Generation (`/admin/generate`)**: Generates `NY27-0001` through `NY27-0500` in batches; refreshing the page mid-way does not duplicate ticket numbers.
- [ ] **Printable A4 PDF**: Downloads 4 passes per A4 page with large scannable QR codes containing only opaque random tokens.
- [ ] **Mobile Rear Camera Scanner (`/scanner`)**:
  - First scan of an `UNUSED` ticket plays the approved chime and displays the **Green** screen with ticket number.
  - Second scan of the same ticket plays the rejected tone and displays the **Red (`ALREADY_USED`)** screen with original scan timestamp and gate.
  - Cancelled or invalid QR codes display the **Red** error screen and log to `scan_logs`.
- [ ] **Ticket Management (`/admin/tickets`)**: Used tickets cannot be reset; unused tickets can be cancelled; CSV reports export cleanly.
- [ ] **Scan History (`/admin/scans`)**: Search, status/gate filtering, Duplicates Only filter, and CSV export all work.

## Deployment (Vercel / Netlify / Cloudflare Pages)

1. Push the repository to GitHub/GitLab (`.env` is gitignored).
2. Import the project into Vercel (`vercel.json` handles SPA routing) or Netlify/Cloudflare Pages (`public/_redirects` handles SPA routing).
3. Add environment variables in your hosting dashboard:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Build command: `npm run build` | Output directory: `dist`.
5. In **Supabase Dashboard → Authentication → URL Configuration**, add your production HTTPS URL to **Site URL** and **Redirect URLs**.
6. Mobile camera scanning requires **HTTPS** (provided automatically by Vercel, Netlify, and Cloudflare Pages).
