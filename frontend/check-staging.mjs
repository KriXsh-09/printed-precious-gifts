const { STAGING_PROJECT_REF: ref, VITE_SUPABASE_URL: url, VITE_API_BASE_URL: api,
  VITE_SUPABASE_ANON_KEY: key } = process.env;
if (process.env.VITE_CATALOG_ONLY === "true") {
  if (api && !/^https:\/\/giftworld-staging-api[a-z0-9-]*\.onrender\.com$/.test(api)) throw Error('Invalid catalog API');
  if (ref || url || key) throw Error("Catalog preview cannot use connected service settings");
  process.exit(0);
}
if (!ref && url==='https://nealakkkimmolutfdjiy.supabase.co' &&
    (key?.startsWith('sb_publishable_') || key?.startsWith('eyJ')) &&
    (!api || api.replace(/\/$/,'')==='https://printed-precious-gifts-backend.onrender.com')) process.exit(0);
if (!/^[a-z0-9]{20}$/.test(ref || '') || ref === 'nealakkkimmolutfdjiy' ||
    url !== 'https://' + ref + '.supabase.co' || !key?.startsWith('sb_publishable_') ||
    !/^https:\/\/giftworld-staging-api[a-z0-9-]*\.onrender\.com$/.test(api || '')) {
  throw Error('Supply the isolated staging project, publishable key and staging API');
}
