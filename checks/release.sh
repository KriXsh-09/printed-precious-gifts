#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Build a disposable browser fixture with no private credentials.
export STAGING_PROJECT_REF=wperpxdowjrqmrdikpzy VITE_SUPABASE_URL=https://wperpxdowjrqmrdikpzy.supabase.co VITE_SUPABASE_ANON_KEY=sb_publishable_fixture VITE_API_BASE_URL=https://giftworld-staging-api.onrender.com VITE_CATALOG_ONLY=false;
npm --prefix backend test
node backend/load-check.js
npm --prefix frontend run lint
npm --prefix frontend run build
python checks/checkout.py
