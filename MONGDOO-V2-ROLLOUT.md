# MONGDOO website V2 — read-only calendar

Draft only. Do not merge or deploy until the checks below are complete.

- Existing homepage gallery uses the new callable and embeds the read-only calendar. The replacement booking.html has no booking or payment form, and retains the old URL.
- getPublicRoomCalendar returns an allowlisted catalog and statuses, not raw booking documents. It never writes to Firestore. The public booking callable is explicitly disabled in this proposed branch; the prior code remains for rollback.
- Confirm no staff application or other authorized integration depends on createPublicBooking before deploying that change. Keep payments/webhooks and staff APIs unchanged, including existing reservations.
- Check the deployed Firebase project against the actual website hosting and verify active room records, all intended public photos/descriptions, date formats, booking statuses, and any pendingBookings/bookingLocks or other calendar sources. The algorithm follows the existing bookings collection; waiting bookings stay blocked until cancelled. No source or status should be silently assumed.
- Run npm ci --prefix functions and npm test. Test the new callable on a staging project or the emulator using test fixtures, including missing data, read-only behavior and absence of customer/payment fields. Compare actual availability with the staff calendar before rollout. A limit of 5000 total booking records fails closed; the per-instance 30-second cache and maxInstances are not a rate limit. Review billing and traffic controls before public rollout.
- Confirm hosting configuration separately: firebase.json in this repository describes functions, not the production hosting target. Back up current website and release. Deploy only getPublicRoomCalendar after staging verification; test catalog and calendar; publish frontend and disable createPublicBooking only after the staff-dependency check. Verify public booking requests are rejected, staff booking continues, and payment processing for existing reservations remains intact.
- Rollback: revert the relevant branch changes and redeploy only verified previous functions/website files. Never change Firestore rules to allow public booking reads.

## Preflight findings (2026-12-18)

- GitHub Actions run 50228580297 passed 24/24 tests on commit 830983a. npm reported 15 dependency advisories (2 critical, 2 high, 11 moderate); review actual advisory paths before release.
- Firebase console showed five active room documents. The sixth historically listed house was not found in that visible list. No new room records were created.
- bookingLocks and pendingBookings exist; their exact semantics are not confirmed. As a temporary safeguard the new callable checks whether either collection has documents (no field values returned). When present, it reports otherwise-available cells as unknown and preserves confirmed unavailable nights. This is intentionally conservative and not a final replacement for staff calendar parity.
- The custom domain was not listed in the booking-f90a4 Firebase Hosting site. CNAME in the repository suggests a separate static hosting configuration; verify actual publishing source before changing main.
- Read-only preflight: in an authorized shell, checkout this branch, run `npm ci --prefix functions`, ensure application-default credentials for the project are available, then run `node scripts/preflight-public-calendar.mjs`. Review only the redacted schema/count report. This is not deployment and makes no database writes. Do not share credentials.

## V2.1 verification

- GitHub Actions run 50230298151: 26/26 tests passed, TypeScript compilation succeeded. Dependency audit warnings remain unresolved.
- Added mocked end-to-end callable checks (no production credentials or customer data), and independent gallery fallback when the monthly availability read fails. These are not Firebase emulator or live-project tests.
- Next required step: run the read-only preflight from an authorized Google Cloud Shell with this branch checked out. Do not use a blanket Firebase deploy. Production publication remains blocked until hosting, staff app dependencies, calendar parity, and dependency advisories have been reviewed.

## Latest verified checks
- GitHub Actions run 50230901260, commit 6abd208: all 31 tests passed (including five mocked callable integration checks). This is not a live Firebase test.
- Added a separate read-only release diagnostics job to retrieve public DNS/HTTP hosting clues and audit production dependencies. High/critical audit findings must be addressed before release. No automatic dependency upgrades, secrets, or deployment commands are added.
- Firebase preflight still requires the owner's authenticated shell or a supported Firebase connection; neither CI nor a successful mock test proves production data parity.

## Hosting and audit result (run 50235435619)

- All 31 tests passed. Public DNS A records for the custom domain match GitHub Pages addresses and the HTTP server responded GitHub.com, while Firebase Hosting resolves elsewhere. This confirms strong evidence for GitHub Pages; verify Settings > Pages source branch before publishing.
- The audit gate correctly failed with 2 critical and 2 high findings (proxy-addr, websocket-driver, @grpc/grpc-js, body-parser). Moderate findings also remain. A separate CI job now generates and tests an npm lockfile repair within existing dependency ranges, without force, without modifying package.json, and without any deploy. Its candidate must be reviewed and committed before the release gate can pass.
- Firebase Admin major upgrades are not automatically applied. Production preflight and staff-calendar verification remain required.

## Dependency repair result (run 50235691867)

- The candidate job passed all 31 tests and the high/critical production audit gate. npm retained 7 moderate findings (major Firebase Admin upgrade would be required for remaining paths).
- Applied exactly the 14 lockfile entries generated by CI, verified normalized SHA-256 e3c10dbeb256ebad173155c88e3ea5fb0b3f8fd6fffd08035212a65c5679ad67. package.json unchanged; no forced major update. The candidate includes a gaxios downgrade within the dependency range (6.7.1 to 6.3.0), so live Firebase integration remains a release check.
- Removed the temporary candidate generation job; retained independent production dependency audit and tests. Re-run against the committed lockfile before release. No merge, deployment, or database mutation.

## Firebase preflight reconciliation
Owner's read-only report confirmed 5 active rooms, 4 pending reservations with dates and room IDs, and 5 bookingLocks with bookingId/operation metadata (no dates or room IDs). Reconcile pending rows by stay dates and exact room mapping; linked locks are not separate reservations. Orphan locks or relevant unmapped reservations still suppress vacancies. Unverified pending expiry semantics remain conservative. Run npm test and node scripts/check-live-calendar.mjs in the authorized shell, compare current-month statuses with staff calendar. Do not deploy other functions or merge the stale frontend draft over main. No write to existing reservations.
