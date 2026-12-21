import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), { name: 'catalog-only', transformIndexHtml(html) {
    if (process.env.VITE_SUPABASE_URL==='https://nealakkkimmolutfdjiy.supabase.co') {
      return html.replace(/<aside[^>]*>STAGING[^<]*<\/aside>/,'').replace(/<meta name="robots"[^>]*>/,'');
    }
    if (process.env.VITE_CATALOG_ONLY !== 'true') return html;
    return html.replace('<script src="https://checkout.razorpay.com/v1/checkout.js"></script>', '')
      .replace('STAGING · Test accounts and sample data only', 'STAGING · Catalog only')
      .replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="connect-src ' + (process.env.VITE_API_BASE_URL || '&apos;none&apos;') + '">');
  } }],
  // Catalog builds have no authentication or payment script.
})
