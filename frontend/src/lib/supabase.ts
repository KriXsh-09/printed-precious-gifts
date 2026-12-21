import { catalogOnly } from './catalogPreview';
import { createClient } from '@supabase/supabase-js';

const url = catalogOnly ? 'https://catalog.invalid' : import.meta.env.VITE_SUPABASE_URL;
const key = catalogOnly ? 'disabled' : import.meta.env.VITE_SUPABASE_ANON_KEY;
if (!url || !key || /placeholder/i.test(url + key)) {
  throw new Error('Supabase configuration missing');
}

export const supabase = createClient(url, key, catalogOnly ? { auth: { persistSession: false, detectSessionInUrl: false, autoRefreshToken: false } } : {});
