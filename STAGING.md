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
