#!/usr/bin/env bash
# Emit a single, one-time migration for the original production schema.
# Pre-existing orders must never be treated as verified captures.
set -euo pipefail
cd "$(dirname "$0")"
echo "set local lock_timeout='5s';"
cat production-compat.sql
sed -e '/^begin;$/d' -e '/^commit;$/d' phase1.sql
cat phase3.sql phase4.sql
sed "s/from public.orders where payment_status in/from public.orders where not legacy and payment_status in/" phase5.sql
cat phase6.sql customer_address.sql
echo 'update public.intake set paused=true;'
