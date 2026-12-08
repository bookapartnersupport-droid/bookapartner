# Book A Partner — launch readiness audit

Date: 2026-12-08
Scope: targeted launch-preparation changes only. Supabase schema migrations were applied with explicit user approval. No customer/partner/booking/payment rows were changed. No payment/refund or production website deployment was performed.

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
- A Google Maps browser key remains embedded in the public HTML. It has NOT been rotated or restricted: Google Cloud Console credentials are not accessible through the connected GitHub/Supabase tools. The owner must rotate it and restrict it to the exact production/preview HTTP referrers and only Maps JavaScript API + Places API before launch.
- Customer and partner Places autocomplete code captures formatted address and coordinates, and city selection is limited to Delhi, Gurgaon/Gurugram, and Noida.
- The final partner-search script requires a selected address with coordinates. If Places fails, manual address text alone cannot complete partner search. This is intentional fail-closed behavior until a safe coordinate source is available; do not silently use city-centre coordinates.

### Booking and Manual UPI
- The live backend uses the booking-create edge function and the manual-upi-submit function. The customer-facing UPI flow explicitly says admin bank-credit verification is required before partner notification/action.
- The legacy demo booking handler is replaced by the live adapter at runtime. Verify this script ordering in browser tests before production.
- No real payment or refund was initiated during this audit.

### Admin and payment security
- Current bookings grants show authenticated users have SELECT only; INSERT/UPDATE are service-role only. payment_transactions are service-role only. This materially limits direct client-side payment-state tampering.
- The partner-application review SECURITY DEFINER function checks is_admin() before changing approval state. Partner lookup/search SECURITY DEFINER functions require an authenticated customer role and approved/active partner rows. is_admin() derives admin status from the configured support email or admin profile role.
- The bookings table has now been added to `supabase_realtime` via the approved migration `20261208140558_enable_bookings_realtime_launch`.
- The authenticated bookings SELECT policy also uses is_admin() and allows customer/partner scoped reads. Keep grants and RLS reviewed together; do not grant client INSERT/UPDATE as a shortcut.

### Admin and mobile UI review
- `admin.html` checks the signed-in user's profile role before showing the admin console. The payment center independently checks admin/finance roles; the booking operations page checks admin/operations/safety/finance roles. The Manual UPI review Edge Function repeats the role check server-side.
- Admin pages include narrow-screen CSS breakpoints and responsive grid changes. Data tables still require real-device horizontal-scroll/usability verification.
- The public page has mobile breakpoints around 700px and 430px; payment/login layouts also have narrower breakpoints. This is static CSS review only. No graphical browser/device automation is available in this run, so real mobile tap-target, overflow, and navigation QA remains outstanding.

## Approved targeted work completed on 2026-12-08
- Dynamic UPI QR now uses browser-side QR generation (QRCode.js); the booking-specific UPI URI and amount are encoded in the browser. The previous third-party QR image-generation endpoint has been removed. The payment button now reads `Submit for verification`, and the copy states that scanning does not confirm payment.
- Applied `20261208140558_enable_bookings_realtime_launch` and verified `public.bookings` is present in `supabase_realtime`.
- Applied `20261208140601_harden_booking_overlap_launch`; the trigger now runs BEFORE INSERT OR UPDATE. No active bookings existed at application time and no booking rows were changed.
- Applied `20261208140640_secure_booking_slot_range_search_path` to pin the helper function search_path.
- Read-only SQL assertions passed for partial overlap, containment, adjacent non-overlap, cross-midnight overlap, and different-day non-overlap.
- GitHub Actions booking-overlap regression workflow passed on the QR code commit.

## Still required before production
1. Rotate and restrict the Google Maps browser key in Google Cloud Console; the new restricted key must be reflected in all public HTML variants and tested on preview.
2. Test the new dynamic QR by scanning it from a real UPI app on a phone, confirm payee and amount, and verify the manual admin bank-credit review flow without making a production test payment.
3. Run end-to-end browser tests for signup/login, partner onboarding/approval, customer search, booking creation, UPI submission, admin bank-credit review, partner visibility after approval, cancellation/refund states, and logout/session expiry.
4. Verify admin UI and privileged Edge Functions using authenticated non-admin and admin test accounts.
5. Test mobile and desktop breakpoints on actual browsers.
6. Keep production website deployment disabled until explicit final approval.

## Test boundary
The PR contains the Realtime and booking-overlap migrations, isolated regression tests, CI workflow, booking-create Edge Function source update, local QR generation change, and this audit note. Supabase schema-only migrations were applied with user approval; no user or financial rows were changed. No website production deployment occurred.
