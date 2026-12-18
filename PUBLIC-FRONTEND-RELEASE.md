# Live website frontend release (2026-12-18)

This is a deliberately partial public frontend release, independent of the draft Firebase changes in PR #1.

- Main branch serves GitHub Pages; confirmed by successful prior Pages deployment on commit acbab5f60c54a1813caf100d22665142f3f5edc3.
- Homepage and booking.html use the read-only gallery/calendar design. The offline fallback lists five recently observed rooms and the seven verified repository photographs for บ้านมองดูหมอก only; other rooms show explicit placeholders. No live prices or availability are invented. The old index-website.html redirects to the homepage.
- The new getPublicRoomCalendar callable is not deployed. Live statuses remain unknown until it is installed and validated. No Firestore rules, Cloud Functions, booking records, or payments have been changed by this release. The previous createPublicBooking endpoint may still exist; server-side online booking shutdown remains pending verification and deployment.
- The frontend calls getPublicRoomCalendar when available. Review the PR before deploying it; reconcile this frontend-only main change with the development branch before merging. Keep current production payment processing for existing bookings intact.
- Previous production source: acbab5f60c54a1813caf100d22665142f3f5edc3. Roll back by creating a revert commit on main if needed, rather than force-pushing.

## V2.2
Replaced the horizontally scrolling 31-column table with a seven-column calendar, month controls, room filter, selected-date room summaries and explicit unknown states. The home page embeds the revised calendar. Gallery continues to use only verified room images; known local images supplement live results for the matching room ID. No new verified photos for the other four rooms were present in the repo or the corresponding Drive folders. Live Firebase integration remains pending.

## V2.3
Read-only Firebase console inspection located room photos under different image field names (imageUrls/galleryImageUrls). Restored 57 object-specific gallery URLs for the four missing houses; retained seven local Mok photos. The public fallback is a dated catalog snapshot, not a live calendar. New CI verifies image HTTP responses without printing full URLs. Old excluded Thoe images remain excluded. No Firebase security, booking or payment changes.

## V2.4
Refined homepage and calendar typography to Prompt/Sarabun, a mountain-mist palette with emerald and warm gold, strong availability contrast, larger mobile date labels, daily counts and same-origin iframe height adjustment. Existing gallery and callable are unchanged. No Firebase deployment is performed by this release.
