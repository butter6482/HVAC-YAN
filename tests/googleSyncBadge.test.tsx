import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { GoogleSyncBadge } from '@/components/GoogleSyncBadge'

describe('server acknowledged Calendar badges',()=>{
  it('does not treat a linked event as synced without server acknowledgement',()=>{
    Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
    const host=document.createElement('div'),root=createRoot(host)
    act(()=>root.render(<GoogleSyncBadge record={{google_event_id:'existing'}}/>))
    expect(host.textContent).toContain('Pendiente de enviar')
    act(()=>root.render(<GoogleSyncBadge record={{google_sync_state:'synced',google_synced_at:'2026-12-09T10:00:00Z'}}/>))
    expect(host.textContent).toContain('Sincronizada')
    act(()=>root.render(<GoogleSyncBadge record={{google_sync_state:'needs_attention',google_sync_error:'Vuelve a conectar Google'}}/>))
    expect(host.textContent).toContain('Necesita atención')
    expect(host.textContent).toContain('Vuelve a conectar Google')
    act(()=>root.unmount())
  })
})
