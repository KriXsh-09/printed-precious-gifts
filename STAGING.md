# Giftworld staging

Deploy the staging branch only. Bring reviewed application changes into staging. Promote the original application commits to main after approval, never this branch's deployment settings or fixtures.

The Render blueprint defines a static storefront and a free Node API. The services use their own provider subdomains and deploy from staging. No production DNS changes are needed. Free services can sleep or pause. Service names and URLs must be verified after creation. The banner and noindex header are labels, not access controls. Keep the environment synthetic and restrict signups to invited testers.

1. Use a new empty Supabase project with email registration disabled. Apply supabase/staging.sql followed by supabase/phase1.sql once. Confirm two sample products and private storage. Provision synthetic customer and admin accounts via Supabase Auth. Grant only the admin UUID the admin role through public.user_roles using a privileged connection.
2. Use render.yaml from staging. Set STAGING_PROJECT_REF to the new project's reference on both services. Set SUPABASE_URL and VITE_SUPABASE_URL to its HTTPS URL. Put only its publishable key in VITE_SUPABASE_ANON_KEY. Store the new project's server key only in SUPABASE_SERVICE_ROLE_KEY on the API. Keep secrets in the provider dashboard.
3. Set VITE_API_BASE_URL to the assigned staging API origin and STOREFRONT_ORIGINS to the staging shop origin, without trailing slashes. Set the Supabase site URL to the staging shop origin. Rebuild after changing frontend settings.
4. Use only a dedicated Razorpay test key pair. Set a unique webhook secret and register the staging API /api/orders/webhook for payment.captured and order.paid in test mode. Never repoint the production webhook. Verify /healthz, the visible staging banner and test-mode checkout. Follow the PHASE1.md verification checklist. Do not submit real photos or fulfillment details.
5. Confirm pushes to staging update both services and main remains unchanged. Keep any existing production Pages preview builds separate from staging. Revert a bad staging commit on staging only. Reset synthetic data only after confirming the project reference.

## Catalog-only deployment

Until isolated services are ready, set VITE_CATALOG_ONLY=true with no other API or Supabase settings on the static site. This mode bundles synthetic products, disables account access and checkout, omits the payment script and blocks browser connections through CSP. For integrated staging, remove the catalog-only flag when setting all frontend variables in one update and rebuild. Reuse the existing static site rather than creating a duplicate from the blueprint.

In catalog-only mode VITE_API_BASE_URL can optionally point to the isolated Render read-only API, which supplies staging products when reachable. Local samples display during cold starts. The Node service uses backend/staging.js with SUPABASE_PUBLISHABLE_KEY. Only public product reads and health checks work until the four private server settings are present. Switch the frontend to integrated mode after checking the API and configuring test accounts.

## Staged activation

The storefront can now use staging Supabase Auth even before payments are ready. Set VITE_CATALOG_ONLY=false on the static site alongside its public Supabase settings. Never reuse production credentials. With only a publishable key, the API remains read-only. Adding SUPABASE_SERVICE_ROLE_KEY to the API enables role checks and staff tools independently of payments. Approve individual verified tester UUIDs in user_roles as customer or admin. Only those testers can upload or initiate payments. Require all three Razorpay test variables before payment endpoints can run. Verify /healthz after each change.

## Phase 2 storefront checks

Use supabase/phase2_samples.sql only in the dedicated staging project after the initial migrations. It updates unused starter examples and fills missing Divine and Couples collections. Product illustrations are generated samples. Confirm real photography, size and price data before any production rollout.

- Browse the four collections, search, sort by price, open a product and reload its URL. Test the gallery and Escape.
- On a Divine, Couples or Singles item select a height, then sign in with an approved staging account and add a sample reference. Check that the selected price follows through to the cart.
- Add a Vault item and check the absence of sizes and uploads. Reload to verify per-account cart recovery. The cart retains a private storage reference without saving the image bytes, name, phone or address.
- In Admin Dashboard, choose Add New Product. Toggle Customized and Vault. Check three prices against one, and edit the saved product to verify that switching to Vault clears all previous size prices.
- Check PIN format and delivery estimates. Carrier serviceability, exact arrival dates and extra sizes beyond 4, 6 and 8 inches are outside the current integration. Payment processing still requires test configuration.

## Phase 3 inventory

Apply supabase/phase3.sql once after Phase 1 and before the new API.
Legacy prices remain readable. New custom listings support 1–20 distinct
heights in half-inch increments from 0.5 to 99 inches. Vault uses one price.
Blank stock leaves capacity untracked. Zero blocks checkout. Custom slots
are pooled across heights per listing. Pausing keeps the listing visible.

The checkout insert reserves capacity for 15 minutes. Displayed stock is
on hand, including temporary holds. The database checks active holds at
checkout and debits on payment. Cancellation restores a tracked debit once.
A late capture without enough capacity returns a conflict. Before enabling
payments, implement reconciliation and refunds for these provider events.
Uploads and checkout starts are throttled per account per API process.
Use shared limits before scaling to multiple instances.

## Phase 4 buyer checkout

Apply supabase/phase4.sql after phase3.sql. A second checkout for the same
account during an active reservation returns 423 and opens My Orders.
Roll back the frontend and API together. The guard remains compatible with
Phase 3 inserts, but the old client cannot resume interrupted orders.

With Razorpay disabled, only an admin on the dedicated staging project can
simulate payment. Use synthetic contact details and sample images. Simulation
orders start with sim_ and affect staging inventory and history. Never use
them as financial evidence or dispatch instructions.

1. Add two different heights, review the order, edit the address and confirm.
2. Start simulation, close the tab, then return to My Orders within 15 minutes.
3. Check status and simulate payment. Verify one receipt, both lines and
   the corrected address. Check stock and the admin order list.
4. Repeat with an expired hold. The payment action should be unavailable.
5. A separate customer account must have no access to these orders or photos.

With Razorpay test keys configured, the simulator routes are disabled.
Check payment status calls the provider before offering the same order again.
A capture that conflicts with stock enters payment review and blocks fulfillment.
Handle this manually until the Phase 5 refund workflow is ready. My Orders
refreshes on focus and every 30 seconds while visible. Updates are in-app.
Before launch test real test-mode webhooks, delivery coverage and tax policy.

## Phase 5 staff workflow

Apply supabase/phase5.sql after Phase 4 before deploying the API and UI.
The staff dashboard opens on Orders. Active excludes completed deliveries,
delivered replacements and cancellations. Choose All to find past work.
Search by payment or order reference, buyer, phone, item or tracking number.

For a rehearsal use the Phase 4 admin simulation with synthetic data.
Approve the custom artwork, start printing and inspect. Vault goes directly
to inspection. Pass inspection, enter courier and tracking at dispatch,
then confirm delivery. Set deadlines manually. Pause and resume unfinished
work when a buyer requests a change. Buyer history shows fulfillment and
tracking while staff notes remain private.

Cancellation before dispatch returns all tracked units and simulates a
full credit. After dispatch issue a reasoned partial or full credit. For a
delivered damaged item without refunds, replace one unit per order line
instead. A replacement uses one tracked unit and has separate tracking.
Stock changes can be blocked during active checkout holds. Refresh before
retrying. No refund or cancellation action calls a payment provider.
Only sim_ orders can be credited. Courier updates are manual.

Daily totals use India time and payment references. Captures count on
confirmation, credits on the action date. Existing paid or review orders
use the creation date as an estimate for historical captures. Both simulation
and test activity belong to staging. These figures exclude fees and taxes
as separate categories and are not settlement reports.

If a rollback is required, stop staff mutations and revert both deployments
together. Preserve the database and activity history. The previous API cannot
handle the new stages or record credits, so keep staff actions paused until
the Phase 5 API is restored.

## Customer account and delivery

Apply supabase/customer_address.sql before deploying the profile and cart.
One optional default delivery address belongs to each authenticated user.
Removing it leaves the original delivery instructions on existing orders.
Delivery numbers are not login credentials. Existing email users should
link a phone in My profile before using mobile sign-in.

The Mobile OTP option reads the Supabase project's phone provider status.
With phone auth disabled, it explains how to continue with email. No
provider secret belongs in the browser or Git. For an isolated test,
configure Supabase phone auth with test numbers and fixed six-digit codes,
using no routable SMS credentials. Remove test numbers before any live use.
Keep the staging tester role requirement for private uploads and checkout.

Before real SMS, confirm provider pricing and Indian DLT requirements,
set spending limits and server-side OTP limits, and integrate CAPTCHA
before enabling it. Check registration, expired codes, resend throttling,
sign-in, phone linking and recovery on real devices. Never set a shared
production OTP. The browser suite mocks verification and sends no texts.
