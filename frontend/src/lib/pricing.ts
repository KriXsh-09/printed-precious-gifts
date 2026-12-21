import type { Product } from '../App';
export const ready = (p: Product) => ['vault','lamps','readymade'].includes(p.collection_id);
export const options = (p: Product) => [
  { size:'4"', price:p.price_4in ?? p.price },
  { size:'6"', price:p.price_6in ?? p.price * 1.5 },
  { size:'8"', price:p.price_8in ?? p.price * 2 }
] as const;
export type Size = '4"' | '6"' | '8"';
