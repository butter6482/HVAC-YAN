export function getSupabaseConfig(url?: string, key?: string) {
  const supabaseUrl = url?.trim() ?? ''
  const supabaseKey = key?.trim() ?? ''

  return {
    url: supabaseUrl,
    key: supabaseKey,
    configured: Boolean(supabaseUrl && supabaseKey),
  }
}
