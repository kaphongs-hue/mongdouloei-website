# Live website frontend release (2026-12-18)

This is a deliberately partial public frontend release, independent of the draft Firebase changes in PR #1.

- Main branch serves GitHub Pages; confirmed by successful prior Pages deployment on commit acbab5f60c54a1813caf100d22665142f3f5edc3.
- Homepage and booking.html use the read-only gallery/calendar design. The offline fallback lists five recently observed rooms and the seven verified repository photographs for บ้านมองดูหมอก only; other rooms show explicit placeholders. No live prices or availability are invented. The old index-website.html redirects to the homepage.
- The new getPublicRoomCalendar callable is not deployed. Live statuses remain unknown until it is installed and validated. No Firestore rules, Cloud Functions, booking records, or payments have been changed by this release. The previous createPublicBooking endpoint may still exist; server-side online booking shutdown remains pending verification and deployment.
- The frontend calls getPublicRoomCalendar when available. Review the PR before deploying it; reconcile this frontend-only main change with the development branch before merging. Keep current production payment processing for existing bookings intact.
- Previous production source: acbab5f60c54a1813caf100d22665142f3f5edc3. Roll back by creating a revert commit on main if needed, rather than force-pushing.
