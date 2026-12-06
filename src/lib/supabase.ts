import { createClient } from '@supabase/supabase-js'
import { getSupabaseConfig } from './config'

const config = getSupabaseConfig(
  import.meta.env.VITE_SUPABASE_URL as string,
  import.meta.env.VITE_SUPABASE_ANON_KEY as string,
)

export const isSupabaseConfigured = config.configured

// On the Google OAuth callback page, Supabase's detectSessionInUrl would
// consume and strip ?code= from the URL before our handler can read it.
const isGoogleCallback = window.location.pathname === '/auth/google/callback'

export const supabase = createClient(
  config.url || 'https://missing-supabase.invalid',
  config.key || 'missing-supabase-anon-key',
  {
  auth: {
    persistSession:     true,
    autoRefreshToken:   true,
    detectSessionInUrl: !isGoogleCallback,
  },
  },
)
