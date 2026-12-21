# Giftworld release rehearsal

**Decision: staging only.** Production remains on its existing branch. Never
promote this staging build directly. It uses a staging project allowlist,
test keys, simulated refunds, test signage and noindex metadata.

## Repeat the checks

Use Node 24 and Python 3.12. From the repository root run the following in a
disposable checkout. The browser fixture build overwrites frontend/dist and
must never be published.

```sh
npm ci --prefix backend
npm ci --prefix frontend
python -m pip install playwright==1.55.0
python -m playwright install --with-deps chromium
bash checks/release.sh
```

Set CHROME to a local Chromium executable if using an installed browser.
The suite runs API and policy tests, the migration chain, a PGlite recovery
exercise, bounded loopback checks, lint, type checking, build and Chromium
checkout. Browser services are mocked. No secrets are needed.

## Staff rehearsal

1. Apply supabase/phase6.sql once after Phase 5. In Admin → Orders → Checkout
   controls, enter the agreed custom unit limit. Blank means unlimited.
   Count units across all heights and custom listings on the Indian calendar
   day the order started. Paid, uncancelled units and active reservations count.
   Vault uses separate stock. Replacements consume stock outside this intake cap.
2. Use sample photos. Place a simulated custom order with two lines and one
   address. Close checkout and recover it using My Orders. Verify a single
   payment reference and compare the receipt with the admin daily report.
3. Pause new checkouts. Verify a new Vault and a custom attempt both fail
   while existing references can settle. Never turn off webhook handling.
   Lowering a cap does not revoke active reservations. Reopen only after review.
4. Have staff approve artwork, print, inspect, pack, dispatch with test tracking
   and confirm delivery. Issue a partial simulated refund on one line and
   replace a damaged unit on the other. Compare history, stock and net receipts.
5. Record the operator, date, references, expected and actual totals, complete
   one full cycle, and review exceptions before changing the limit.

## Stop and recover

Pause immediately for unexplained captures, duplicate production, privacy
incidents or inventory mismatches. Stop affected fulfillment. Keep callbacks
and payment checks available. Record references and timestamps without
including customer images or secrets. Review captured payments against provider
records and order events before resuming. The work queue warns about payment
review and overdue dispatch. Configure off-site alerts and nominate an operator
for failed checkout, upload, reconciliation and dispatch before a pilot.

For a failed application deploy, pause intake and restore both Render services
to the Phase 5 staging revision 401826d. Keep the additive migration and all
event data. The guard remains active after rollback. Use the Phase 6 admin
controls after restoring the corrected release. Never replay fulfillment or
refunds simply because a browser timed out.

The automated restore test exports a synthetic database, closes it, restores
into a fresh instance and compares orders, catalog, roles, controls and ledger.
It also checks access denial and pause enforcement. Before launch, back up
the hosted database and storage objects separately, restore to a new isolated
project with callbacks and outbound mail disabled, compare counts, ownership,
object checksums and financial totals, verify cross-account denial, and record
actual recovery time and last recovered transaction. Retain the original
project until recovery is signed off.

## Pilot prerequisites

- Agree a measured daily capacity, delivery zones, lead times, tax treatment,
  photo retention, refund authority and named support contact.
- Use separate provider test credentials for a full captured order, repeated
  callbacks, expired holds and refund reconciliation. Implement provider refunds
  and confirm dispatch integration or staff tracking procedures.
- Confirm real-device Android Chrome, iPhone Safari, keyboard and slow-link
  checks. Run a representative hosted load test with an approved traffic budget.
- Complete hosted recovery, staff rehearsal and alert delivery. Review release
  checks and audit dependencies. Rotate previously shared admin credentials.
- Prepare a production configuration without staging simulation, build against
  approved resources, verify rollback and obtain explicit go-live approval.
  Start capped. Review one fulfilled order before expanding.
