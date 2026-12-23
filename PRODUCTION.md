# Giftworld production release

This release opens the public catalog, account, private upload, cart and
administration features on the existing production resources. The public
checkout stops before payment. No simulated payments or refunds are enabled.
The production intake row starts paused. Enabling sales requires a separate
review of provider capture, refunds, fulfillment and recovery. Never point
production at the staging project.

The original production database uses a different schema from fresh staging.
The one-time migration is emitted by bash supabase/production-release.sh.
It preserves existing orders as legacy history outside new payment totals
and fulfillment. Do not reapply it. Do not seed sample products.
Keep both production and staging environment variables separate. Production
uses the original VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in the frontend
and SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on Render. STAGING_PROJECT_REF
must be absent on production.

For rollback, preserve the database and intake pause. Avoid reverting to
the old direct-write checkout. Serve a maintenance notice if needed and
restore a compatible frontend/API pair. Check the storefront, account roles,
payment disablement and access restrictions after each release.

## Gift collections
Apply `supabase/gift_collections.sql` once before releasing the new admin form.
The change extends the phase 3 price constraint without modifying rows.
Review existing singles and couples, which default to Full Statue. Edit the
statue style to move half portraits. Divine listings stay in admin for
reassignment and are excluded from browsing and new checkout quotes.
Ready-made Gifts keeps the legacy vault identifier and deep links.
