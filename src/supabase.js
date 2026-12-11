import { createClient } from '@supabase/supabase-js';
const url=import.meta.env.VITE_SUPABASE_URL; const key=import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured=Boolean(url&&key&&url.includes('supabase.co')&&!key.includes('YOUR_'));
const mergeAuthCallback=typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('merge_auth')==='1';
export const supabase=configured?createClient(url,key,{auth:{detectSessionInUrl:!mergeAuthCallback}}):null;
// A separate auth storage key lets the user prove control of a second account without replacing the active session.
export const mergeAuth=configured?createClient(url,key,{auth:{storageKey:'bookcheef-merge-secondary-auth',storage:typeof window!=='undefined'?window.sessionStorage:undefined,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;
