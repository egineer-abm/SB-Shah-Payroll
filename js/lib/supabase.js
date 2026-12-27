const config = window.SB_CONFIG || {};

const looksConfigured = Boolean(
  config.supabaseUrl
  && config.supabaseAnonKey
  && !config.supabaseUrl.includes('YOUR-')
  && !config.supabaseAnonKey.includes('YOUR-')
);

export let loadError = null;
let sdk = null;

if (looksConfigured) {
  try {
    sdk = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  } catch {
    loadError = 'Could not load the Supabase client library. Check your internet connection and reload.';
  }
}

export const isConfigured = looksConfigured && Boolean(sdk);

export const supabase = isConfigured
  ? sdk.createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  })
  : null;

export const configInfo = config;
export { looksConfigured };
