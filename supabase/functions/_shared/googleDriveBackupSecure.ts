import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (value: string) => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4)), c => c.charCodeAt(0));

export const corsHeaders = { 'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') || '', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
export const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
export const config = () => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL'); const anonKey = Deno.env.get('SUPABASE_ANON_KEY'); const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); const appOrigin = Deno.env.get('APP_ORIGIN');
  const clientId = Deno.env.get('GOOGLE_DRIVE_BACKUP_OAUTH_CLIENT_ID'); const clientSecret = Deno.env.get('GOOGLE_DRIVE_BACKUP_OAUTH_CLIENT_SECRET'); const tokenKey = Deno.env.get('GOOGLE_DRIVE_BACKUP_TOKEN_ENCRYPTION_KEY'); const backupKey = Deno.env.get('GOOGLE_DRIVE_BACKUP_ENCRYPTION_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !appOrigin || !clientId || !clientSecret || !tokenKey || !backupKey) return null;
  return { supabaseUrl, anonKey, serviceRoleKey, appOrigin: appOrigin.replace(/\/$/, ''), clientId, clientSecret, tokenKey, backupKey };
};
export type DriveConfig = NonNullable<ReturnType<typeof config>>;
export const adminClient = (c: DriveConfig) => createClient(c.supabaseUrl, c.serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
export const privateDb = (db: SupabaseClient) => db.schema('private');
export const verifiedUser = async (request: Request, c: DriveConfig) => {
  const authorization = request.headers.get('Authorization'); if (!authorization) return null;
  const client = createClient(c.supabaseUrl, c.anonKey, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: authorization } } });
  const { data: { user }, error } = await client.auth.getUser(); return error || !user ? null : user;
};
const cryptoKey = async (key: string) => { const raw = unb64(key); if (raw.length !== 32) throw new Error('invalid_key'); return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); };
export const encryptSecret = async (value: string, key: string) => { const iv = crypto.getRandomValues(new Uint8Array(12)); const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cryptoKey(key), encoder.encode(value)); return { ciphertext: b64(new Uint8Array(data)), iv: b64(iv) }; };
export const decryptSecret = async (ciphertext: string, iv: string, key: string) => decoder.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await cryptoKey(key), unb64(ciphertext)));
export const sha256 = async (value: string) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))));
export const randomUrlToken = (length = 32) => b64(crypto.getRandomValues(new Uint8Array(length)));
