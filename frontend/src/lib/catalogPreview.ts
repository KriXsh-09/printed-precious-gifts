import type { Product } from '../App';

export const catalogOnly = import.meta.env.VITE_CATALOG_ONLY === 'true';
export const previewProducts: Product[] = ['divine','couples','singles','vault'].map((collection_id, index) => ({
  id: index + 1, collection_id,
  title: ['Divine Ganesha Statue', 'Couple Sculpture', 'Custom Figurine', 'Gift Box'][index],
  description: 'Sample item for browsing the staging store.',
  image: ['https://files.catbox.moe/hhyds5.png', 'https://files.catbox.moe/zhjil3.png',
    'https://files.catbox.moe/rix4zz.png', 'https://files.catbox.moe/ghoz6k.png'][index],
  price: [500, 1500, 750, 350][index], rating: 0, reviews: 0, is_popular: true
}));
export function previewNotice() {
  window.alert('Catalog preview only. Sign-in, photo uploads and checkout are disabled until the test services are connected.');
}
