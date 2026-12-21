// A new staging service can verify connectivity before secrets are provisioned.
// The application API requires a server key. Payments stay locked until configured.
import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';

const env = process.env;
const ref = env.STAGING_PROJECT_REF;
if (!/^[a-z0-9]{20}$/.test(ref || '') || ref === 'nealakkkimmolutfdjiy' ||
    env.SUPABASE_URL !== 'https://' + ref + '.supabase.co' ||
    (env.RAZORPAY_KEY_ID && !env.RAZORPAY_KEY_ID.startsWith('rzp_test_'))) {
  throw Error('Staging project or payment mode mismatch');
}
if (env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
  const { server } = await import('./index.js');
  if (env.RUN_STAGING_CHECK === 'true') {
    const { checkStaging } = await import('./staging-check.js');
    checkStaging(server).catch(() => console.error('GW-CHECK interrupted'));
  }
} else {
  const db = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: env.STOREFRONT_ORIGINS.split(',') }));
  app.get('/healthz', (_, res) => res.json({ environment: 'staging', mode: 'catalog', payments: 'disabled' }));
  app.get('/api/catalog', async (_, res) => {
    try {
      const { data, error } = await db.from('products').select('*').order('id');
      if (error) throw error;
      res.json(data);
    } catch {
      res.sendStatus(503);
    }
  });
  app.use((_, res) => res.status(503).json({ error: 'Staging is in catalog-only mode' }));
  app.listen(env.PORT || 5000);
}
