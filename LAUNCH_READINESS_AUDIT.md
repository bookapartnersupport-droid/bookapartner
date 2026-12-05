# Book A Partner — launch readiness audit

Date: 2026-12-05
Scope: static code and read-only Supabase checks. No customer/partner rows were changed. No payment, refund, or production deployment was performed.

## Findings

### Booking overlap hardening (branch update)
- The live database already had an advisory-lock overlap trigger for inserts, but it only covered INSERT and compared same-day `time` values.
- The launch-prep migration replaces it with a half-open timestamp range check, handles cross-midnight slots, locks partner IDs in stable order, and guards INSERT plus UPDATE.
- The booking-create Edge Function now reuses only an exact same-customer/same-service/same-duration pending request; other overlaps are rejected by the database trigger and surfaced as HTTP 409.
- Regression SQL covers partial overlap, containment, adjacent slots, cross-midnight overlap, different-day non-overlap, and INSERT/UPDATE trigger coverage. GitHub Actions runs it against an isolated PostgreSQL 16 database; no production booking rows are used.

### Demo/test data
- The public page variants (`index.html`, `fresh.html`, and `app.html`) no longer contain hard-coded demo partner profiles or a local-only booking creation / fake OTP success path.
- Retired localStorage-based partner dashboard, customer approval, payout, and admin handlers are overridden with fail-closed stubs. Chat access no longer depends on prototype localStorage bookings.
- The live backend adapter and final live-search script remain the only intended customer/partner data paths. Database records were not deleted or modified.
- Do not delete database customer, partner, booking, or payment records as part of this cleanup.

### Google Maps and location
- A Google Maps browser key is embedded in the public HTML. Browser keys are expected to be visible, but this key must be rotated and restricted in Google Cloud Console to the production and preview referrers and only the required Maps JavaScript/Places APIs.
- Customer and partner Places autocomplete code captures formatted address and coordinates, and city selection is limited to Delhi, Gurgaon/Gurugram, and Noida.
- The final partner-search script requires a selected address with coordinates. If Places fails, manual address text alone cannot complete partner search. This is intentional fail-closed behavior until a safe coordinate source is available; do not silently use city-centre coordinates.

### Booking and Manual UPI
- The live backend uses the booking-create edge function and the manual-upi-submit function. The customer-facing UPI flow explicitly says admin bank-credit verification is required before partner notification/action.
- The legacy demo booking handler is replaced by the live adapter at runtime. Verify this script ordering in browser tests before production.
- No real payment or refund was initiated during this audit.

### Admin and payment security
- Current bookings grants show authenticated users have SELECT only; INSERT/UPDATE are service-role only. payment_transactions are service-role only. This materially limits direct client-side payment-state tampering.
- The partner-application review SECURITY DEFINER function checks is_admin() before changing approval state. Partner lookup/search SECURITY DEFINER functions require an authenticated customer role and approved/active partner rows. is_admin() derives admin status from the configured support email or admin profile role.
- The bookings table is not currently in supabase_realtime, while the live adapter subscribes to it. This can cause booking status changes not to refresh in real time. The companion migration adds it idempotently.
- The authenticated bookings SELECT policy also uses is_admin() and allows customer/partner scoped reads. Keep grants and RLS reviewed together; do not grant client INSERT/UPDATE as a shortcut.

### Admin and mobile UI review
- `admin.html` checks the signed-in user's profile role before showing the admin console. The payment center independently checks admin/finance roles; the booking operations page checks admin/operations/safety/finance roles. The Manual UPI review Edge Function repeats the role check server-side.
- Admin pages include narrow-screen CSS breakpoints and responsive grid changes. Data tables still require real-device horizontal-scroll/usability verification.
- The public page has mobile breakpoints around 700px and 430px; payment/login layouts also have narrower breakpoints. This is static CSS review only. No graphical browser/device automation is available in this run, so real mobile tap-target, overflow, and navigation QA remains outstanding.

## Required before production
1. Rotate and restrict the exposed Google Maps browser key in Google Cloud Console; then test customer and partner autocomplete on the preview domain.
2. Apply the bookings Realtime publication migration in a controlled Supabase migration window.
3. Run end-to-end browser tests for signup/login, partner onboarding/approval, customer search, booking creation, UPI submission, admin bank-credit review, partner visibility after approval, cancellation/refund states, and logout/session expiry.
4. Verify admin UI and every privileged Edge Function using authenticated non-admin and admin test accounts.
5. Test mobile and desktop breakpoints on actual browsers.
6. Keep GitHub Pages production deployment disabled until explicit final approval.

## Test boundary
This PR contains the Realtime and booking-overlap migrations, isolated overlap regression tests, CI workflow, booking-create Edge Function source update, and this audit note. It does not modify production data, apply the migration, change payment settings, or deploy the website.
