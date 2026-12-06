import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

function worker() {
  const listeners = new Map<string,(event:any)=>void>()
  const offline = new Response('<html>Sin conexión</html>',{headers:{'Content-Type':'text/html'}})
  const cache = {match:vi.fn(async()=>offline)}
  const fetcher = vi.fn(async()=>{throw new TypeError('offline')})
  const scope = {location:{origin:'https://app.example'},addEventListener:(name:string,fn:(e:any)=>void)=>listeners.set(name,fn)}
  new Function('self','caches','fetch','Response',readFileSync('public/sw.js','utf8'))(scope,cache,fetcher,Response)
  return {listeners,cache,fetcher}
}
describe('offline service worker',()=>{
  it('never substitutes HTML for a failed script or stylesheet',async()=>{
    for (const destination of ['script','style']) {
      const {listeners} = worker()
      let response:Promise<Response>|undefined
      listeners.get('fetch')!({request:{method:'GET',url:'https://app.example/assets/main.js',destination},respondWith:(value:Promise<Response>)=>{response=value}})
      expect((await response!).status).toBe(503)
      expect(await (await response!).text()).toBe('')
    }
  })
  it('uses the offline page for navigation but never intercepts Supabase or Google',async()=>{
    const {listeners,cache} = worker()
    let response:Promise<Response>|undefined
    const respondWith = vi.fn(value=>{response=value})
    listeners.get('fetch')!({request:{method:'GET',url:'https://app.example/clientes',destination:'document'},respondWith})
    expect(await (await response!).text()).toContain('Sin conexión')
    expect(cache.match).toHaveBeenCalledWith('/offline.html')
    respondWith.mockClear()
    listeners.get('fetch')!({request:{method:'GET',url:'https://qa-fixtures.supabase.co/rest/v1/clients',destination:''},respondWith})
    expect(respondWith).not.toHaveBeenCalled()
  })
})
