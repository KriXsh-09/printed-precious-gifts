# Phase 1 | Security changes and staging checklist

This branch requires a coordinated database, API and storefront release. It targets the existing Giftworld tables. Do not point a branch preview at production. No migration runs on application startup.

## Before staging

1. Rotate shared admin credentials and revoke old sessions. Configure MFA through the identity provider and verify the enrollment and login flow before enforcing it. The branch checks a verified user ID and database role. It does not implement a second-factor challenge.
2. Use a private staging Supabase project with synthetic fixtures and a separate Razorpay test account or test mode. Confirm preview builds and Render deploys are isolated. Use Node 24, install with npm ci in backend and frontend, and supply the variables in README. STOREFRONT_ORIGINS is a comma-separated list of exact origins without trailing slashes. Public Vite variables must never contain service credentials. Use HTTPS outside localhost.
3. Compare a schema export against supabase/phase1.sql. Check user IDs are UUIDs, product IDs are positive integers, prices are rupees, order IDs are strings, and payment fields accept pending orders without a signature. Verify orders have no duplicate provider references across different purchases. Multiple lines per purchase share a reference. Inspect existing column grants, permissive and restrictive policies, views, triggers, privileged functions and storage policies. Confirm storage.objects RLS is enabled and service_role bypasses RLS. Check review ID defaults and sequence privileges. Remove unrelated broad grants separately if found.
4. Back up schema, grants, data and storage separately. Rehearse restoration. Validate each admin UUID against trusted account records and provision user_roles through a privileged console. Remove unapproved historical grants. No email address automatically becomes admin.
5. Apply supabase/phase1.sql once to staging with a migration owner. It revokes browser access to sensitive writes, restricts customer order reads, disables the previous role provisioning RPC and closes both customer buckets. Confirm product-images is public and contains only intended catalog media. Check legacy policies do not block legitimate reads.
6. For legacy reference images, inventory the old objects and match each to a verified owner and order before copying. Decode and re-encode to JPEG without metadata. Store using private-customizations/<owner UUID>/<random UUID>.jpg and save only the relative owner/object path in custom_photo_url. Validate downloads using staff credentials. Quarantine unmatched objects for manual review. Invalidate public caches and old links. Existing public URLs and inline data are deliberately rejected by the new download endpoint. Schedule orphan cleanup and a retention policy for completed orders.

## Verification

Run npm test in backend. The HTTP test uses a local service fixture. The PostgreSQL test uses PGlite with representative policies, synthetic accounts and no external database connection. Run npm run build and npm run lint in frontend.

Start both apps with the root dev script after root npm ci. In staging, configure the webhook endpoint /api/orders/webhook for payment.captured and order.paid using a separate secret. Enable automatic capture or arrange a capture process. Only a matching captured INR payment may release an order.

- Sign in as two customers and a staff member. Check own orders, role revocation, denied cross-account photo access and denied direct writes. Inspect public and authenticated storage access with real staging policies.
- Upload JPEG, PNG and WebP files. Test invalid formats, excessive dimensions, over 5 MB, interrupted uploads and access after sign-out. Product uploads are public. Customer files use the authenticated API. Configure rate limits and storage quotas before opening uploads.
- Check all sizes, stale prices, a multi-line order and address corrections. Singles and couples require photos. Vault, readymade and lamps use Standard. Other collections use 4, 6 or 8 inches with existing legacy multipliers when variant prices are missing. Quantities are limited to 100 per line and 30 lines per request. Confirm these business assumptions.
- Test payment failure, browser closure, delayed capture, concurrent callbacks and retries after shipment. Verify one captured total, no false success and no reset of fulfillment. Reconcile old pending and paid records against the provider before printing. If a gateway order exists without a local match, investigate manually. Monitor webhook retries. Full checkout retry keys, durable event history, automated reconciliation and refunds remain follow-up work.
- Verify staff product upload, edit, delete, photo download and allowed status transitions. Cancellation does not issue a refund. Verify delivered buyers can submit reviews.
- Verify a custom domain, mobile checkout and gateway redirect in the staging environment. Collect logs without credentials, private photos or addresses.

## Release and recovery

Require separate release approval. Pause checkout and uploads while coordinating the cutover. Keep incoming payment events available or arrange provider replay. Release the guarded backend, policies and frontend together. Verify existing orders and private media before reopening. If checks fail, keep checkout disabled, preserve the private storage and database restrictions, roll forward with a compatible API and reconcile provider events. Do not restore the old paid fallback or public buckets.
