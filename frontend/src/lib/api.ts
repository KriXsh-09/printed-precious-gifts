import { supabase } from './supabase';

export const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '');
export async function api(path: string, options: RequestInit = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Please sign in again.');
  const headers = new Headers(options.headers);
  headers.set('Authorization', 'Bearer ' + session.access_token);
  const response = await fetch(API_BASE + '/api/' + path, { ...options, headers });
  if (!response.ok) throw new Error(response.status === 429 ? "Too many requests. Please wait one minute." : 'Request failed. Please refresh and try again.');
  return response;
}
