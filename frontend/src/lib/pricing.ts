import type { Product } from '../App';
export const ready = (p: Product) => p.size_prices ? Object.entries(p.size_prices)
  .sort(([a],[b])=>Number(a)-Number(b)).map(([height,price])=>({size:height+'"',price})) : ['vault','lamps','readymade'].includes(p.collection_id);
export const options = (p: Product) => p.size_prices ? Object.entries(p.size_prices)
  .sort(([a],[b])=>Number(a)-Number(b)).map(([height,price])=>({size:height+'"',price})) : [
  { size:'4"', price:p.price_4in ?? p.price },
  { size:'6"', price:p.price_6in ?? p.price * 1.5 },
  { size:'8"', price:p.price_8in ?? p.price * 2 }
];
export type Size = string;
export const available = (p: Product) => p.is_available !== false && p.stock !== 0;
