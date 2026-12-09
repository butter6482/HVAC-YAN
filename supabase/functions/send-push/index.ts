import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0'
import webpush from 'npm:web-push@3.6.7'
import { puertoRicoDate } from '../_shared/report.ts'

const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

webpush.setVapidDetails(
  `mailto:${Deno.env.get('VAPID_MAILTO') ?? 'hvac@example.com'}`,
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!
)

Deno.serve(async (req: Request) => {
  if (req.headers.get('Authorization') !== `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`)
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  if (req.method !== 'POST')
    return Response.json({ error: 'Método no permitido' }, { status: 405 })

  const today = puertoRicoDate()
  const d = new Date(today + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + 7)
  const targetDate = d.toISOString().slice(0, 10)

  const { data: records, error: recErr } = await db
    .from('maintenance_records')
    .select('id, client_id, clients(full_name, user_id)')
    .eq('due_date', targetDate)
    .in('status', ['pending', 'scheduled'])

  if (recErr) return Response.json({ error: recErr.message }, { status: 500 })

  let sent = 0, failed = 0, cleaned = 0

  for (const rec of records ?? []) {
    const client = rec.clients as { full_name: string; user_id: string } | null
    if (!client) continue

    const { data: subs } = await db
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', client.user_id)

    for (const sub of subs ?? []) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify({
            title: '🔧 Mantenimiento en 7 días',
            body: `${client.full_name} tiene mantenimiento el ${new Date(targetDate + 'T12:00:00Z').toLocaleDateString('es-PR', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Puerto_Rico' })}`,
            tag: `hvac-${rec.client_id}`,
            url: '/',
          })
        )
        sent++
      } catch (err: unknown) {
        failed++
        if (err && typeof err === 'object' && 'statusCode' in err && (err as { statusCode: number }).statusCode === 410) {
          await db.from('push_subscriptions').delete().eq('id', sub.id)
          cleaned++
        }
      }
    }
  }

  return Response.json({ ok: true, sent, failed, cleaned, targetDate })
})
