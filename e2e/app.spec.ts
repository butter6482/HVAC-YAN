import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

// All auth, database, Edge Function and Calendar requests are intercepted.
// No credentials, fixtures, mutations or messages reach a real project.
async function fixture(page: Page, loggedIn = true) {
  const userId = '11111111-1111-4111-8111-111111111111'
  const client = {id:'22222222-2222-4222-8222-222222222222',user_id:userId,full_name:'Cliente de prueba local',phone:'7875550000',email:null,address:null,equipment_count:2,maintenance_frequency_months:3,last_maintenance_date:'2026-09-07',next_maintenance_date:'2026-12-07',is_active:true,notes:null}
  const record = {id:'33333333-3333-4333-8333-333333333333',client_id:client.id,due_date:'2026-12-07',status:'pending',scheduled_at:null as string|null,completed_at:null as string|null,price:125.5,duration_hours:1,google_event_id:'fixture-event',google_calendar_id:'fixture-calendar',google_sync_state:'synced',google_sync_error:null as string|null,google_synced_at:'2026-12-06T12:00:00Z',client}
  const settings = {id:'44444444-4444-4444-8444-444444444444',user_id:userId,business_name:'HVAC local',selected_calendar_id:'fixture-calendar',monthly_report_enabled:true,report_email:'local@example.test',timezone:'America/Puerto_Rico',reminder_days:[7,1]}
  const user = {id:userId,email:'local@example.test',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}
  const token = `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({sub:userId,exp:4102444800,aud:'authenticated',role:'authenticated'})).toString('base64url')}.fixture`
  const session = {access_token:token,refresh_token:'fixture-refresh',token_type:'bearer',expires_in:3600,expires_at:4102444800,user}
  const googleWrites: {method:string;body:any}[] = []
  const dbWrites: {path:string;body:any}[] = []
  const violations: string[] = []
  let failDb = false, failGoogle = false, failSettings = false, workerOffline = false
  const job = {id:'66666666-6666-4666-8666-666666666666',maintenance_id:record.id,operation:'upsert',state:'synced',attempts:0,next_attempt_at:'2026-12-06T12:00:00Z',last_error:null as string|null,synced_at:'2026-12-06T12:00:00Z',updated_at:'2026-12-06T12:00:00Z'}
  const queue = (operation='upsert') => {job.operation=operation;job.state='pending';record.google_sync_state='pending';job.maintenance_id=record.id}
  const runWorker = (retry=false) => {
    if (retry && job.state==='needs_attention') job.state='pending'
    if (job.state==='pending') {
      job.attempts++
      if (!settings.selected_calendar_id || failGoogle) {
        job.state=settings.selected_calendar_id ? 'pending' : 'needs_attention'
        job.last_error=settings.selected_calendar_id ? 'Google no disponible. Se reintentará automáticamente.' : 'Conecta Google y selecciona un calendario.'
        record.google_sync_state=job.state;record.google_sync_error=job.last_error
      } else {
        const id=record.google_event_id ?? `hvac${record.id.replaceAll('-','')}`
        const colorId=({pending:'5',scheduled:'1',completed:'2',cancelled:'4'} as Record<string,string>)[record.status]
        const start=record.scheduled_at
        const dateEnd=new Date(`${record.due_date}T00:00:00Z`);dateEnd.setUTCDate(dateEnd.getUTCDate()+1)
        const bounds=start ? {start:{date:null,dateTime:start,timeZone:'America/Puerto_Rico'},end:{date:null,dateTime:new Date(Date.parse(start)+record.duration_hours*3600000).toISOString(),timeZone:'America/Puerto_Rico'}} : {start:{date:record.due_date,dateTime:null,timeZone:null},end:{date:dateEnd.toISOString().slice(0,10),dateTime:null,timeZone:null}}
        googleWrites.push({method:job.operation==='delete' ? 'DELETE' : record.google_event_id ? 'PATCH' : 'POST',body:{id,colorId,...bounds,...(client.address ? {location:client.address} : {}),reminders:{useDefault:false,overrides:['completed','cancelled'].includes(record.status) ? [] : [{method:'email',minutes:10080},{method:'popup',minutes:10080}]}}})
        if(job.operation!=='delete'){record.google_event_id=id;record.google_calendar_id=record.google_calendar_id ?? settings.selected_calendar_id}
        job.state='synced';job.last_error=null;record.google_sync_state='synced';record.google_sync_error=null
      }
    }
    return {processed:1,synced:job.state==='synced'?1:0,pending:job.state==='pending'?1:0,needs_attention:job.state==='needs_attention'?1:0}
  }
  await page.clock.setFixedTime(new Date('2026-12-06T12:00:00Z'))
  await page.addInitScript(({session,loggedIn}) => {
    if (!localStorage.getItem('hvac-theme')) localStorage.setItem('hvac-theme','light')
    if (loggedIn) localStorage.setItem('sb-qa-fixtures-auth-token',JSON.stringify(session))
  },{session,loggedIn})
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method()
    const body = request.postDataJSON?.() ?? null
    const json = (data:unknown,status=200) => route.fulfill({status,contentType:'application/json',body:JSON.stringify(data),headers:{'Access-Control-Allow-Origin':'*'}})
    if (url.hostname === '127.0.0.1') return route.continue()
    if (method === 'OPTIONS') return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'}})
    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return route.abort()
    if (url.hostname === 'www.googleapis.com') {violations.push('Browser wrote directly to Google');return route.abort()}
    if (url.hostname !== 'qa-fixtures.supabase.co') { violations.push(request.url()); return route.abort() }
    if (url.pathname.includes('/auth/v1/logout')) return json({})
    if (url.pathname.includes('/auth/v1/token')) return json(session)
    if (url.pathname.includes('/auth/v1/user')) return json(user)
    if (url.pathname.includes('/functions/v1/google-auth')) {
      if (url.searchParams.get('action') === 'calendars') return json({calendars:[{id:'fixture-calendar',summary:'Calendario local',primary:true}]})
      return json({access_token:'fixture-google-token',ok:true})
    }
    if (url.pathname.includes('/functions/v1/calendar-outbox')) {if(workerOffline)return json({error:'offline'},503);return json(runWorker(Boolean(body?.retry)))}
    if (url.pathname.endsWith('/calendar_sync_jobs')) {expect(url.searchParams.get('select')).not.toMatch(/payload|lease|locked|\*/);expect(url.searchParams.get('user_id')).toBe(`eq.${userId}`);return json([job])}
    if (url.pathname.includes('/functions/v1/calendar-sync')) return json({synced:1,missing:0})
    if (url.pathname.endsWith('/rpc/complete_maintenance')) { dbWrites.push({path:url.pathname,body}); if(failDb) return json({message:'fixture write failed'},500); record.status='completed';record.completed_at='2026-12-06T12:00:00Z';queue();return json(record) }
    if (url.pathname.endsWith('/rpc/create_client_with_maintenance')) { dbWrites.push({path:url.pathname,body});Object.assign(client,body.p_client,{id:body.p_request_id});Object.assign(record,{id:'55555555-5555-4555-8555-555555555555',client_id:client.id,due_date:client.next_maintenance_date,status:'pending',google_event_id:null,google_calendar_id:null});queue();return json({client,maintenance:record}) }
    if (url.pathname.endsWith('/rpc/remove_client')) { dbWrites.push({path:url.pathname,body}); if(failDb) return json({message:'fixture removal failed'},500); client.is_active=false;if(body.p_mode!=='keep')queue('delete');return json(body.p_mode==='keep'?[]:[record]) }
    if (url.pathname.endsWith('/clients')) {
      if (method === 'PATCH') {dbWrites.push({path:url.pathname,body});Object.assign(client,body);queue();return json(null)}
      if (url.searchParams.get('is_active') === 'eq.true' && !client.is_active) return json([])
      return json([client])
    }
    if (url.pathname.endsWith('/settings')) {
      if (method === 'PATCH') {dbWrites.push({path:url.pathname,body});if(failSettings) return json({message:'fixture settings failure'},500); Object.assign(settings,body);if(body.selected_calendar_id)queue();return json(null)}
      return json(settings)
    }
    if (url.pathname.endsWith('/maintenance_records')) {
      if (method === 'PATCH') {dbWrites.push({path:url.pathname,body});if(failDb) return json({message:'fixture write failed'},500);Object.assign(record,body);queue();return json(null)}
      if(url.searchParams.get('client.is_active')==='eq.true' && !client.is_active) return json([])
      if (url.searchParams.get('status') === 'eq.pending' && record.status !== 'pending') return json([])
      return json([record])
    }
    violations.push(request.url()); return route.abort()
  })
  return {record,settings,googleWrites,dbWrites,violations,job,queue,runWorker,setWorkerOffline:(value:boolean)=>{workerOffline=value},setFailDb:(value:boolean)=>{failDb=value},setFailGoogle:(value:boolean)=>{failGoogle=value},setFailSettings:(value:boolean)=>{failSettings=value}}
}

test('login renders without a session, including recovery', async ({page}) => {
  await fixture(page,false)
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Iniciar sesión'})).toBeVisible()
  await page.getByRole('button',{name:'Olvidé mi contraseña'}).click()
  await expect(page.getByRole('heading',{name:'Recuperar contraseña'})).toBeVisible()
})

test('local auth login and password recovery route work', async ({page}) => {
  await fixture(page,false)
  await page.goto('/')
  await page.getByLabel('Correo electrónico').fill('local@example.test')
  await page.getByLabel('Contraseña',{exact:true}).fill('fixture-password')
  await page.getByRole('button',{name:'Entrar',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Tu negocio, al día.'})).toBeVisible()
  await page.goto('/reset-password')
  await page.getByLabel('Contraseña (mínimo 8 caracteres)').fill('fixture-new-password')
  await page.getByLabel('Repite la contraseña').fill('fixture-new-password')
  await page.getByRole('button',{name:'Guardar contraseña'}).click()
  await expect(page.getByRole('heading',{name:'Configuración',exact:true})).toBeVisible()
})

test('search, edit, details and client removal',async({page})=>{
  const state = await fixture(page)
  await page.goto('/clientes')
  await page.getByLabel('Buscar clientes').fill('does not exist')
  await expect(page.getByText('Sin resultados para esa búsqueda')).toBeVisible()
  await page.getByLabel('Buscar clientes').fill('')
  await page.getByRole('button',{name:'Editar',exact:true}).click()
  await page.getByRole('dialog').getByLabel('Dirección').fill('')
  await page.getByRole('dialog').getByLabel('Nombre completo').fill('Cliente actualizado local')
  await page.getByRole('button',{name:'Guardar cambios'}).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await page.getByRole('button',{name:/Cliente actualizado local/}).click()
  await expect(page.getByRole('heading',{name:'Cliente actualizado local',exact:true})).toBeVisible()
  await expect(page.getByText('Sin dirección')).toBeVisible()
  await page.getByRole('button',{name:'Volver a clientes'}).click()
  await page.getByRole('button',{name:'Eliminar',exact:true}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Eliminar cliente',exact:true}).click()
  await expect(page.getByText('Aún no hay clientes registrados')).toBeVisible()
  expect(state.dbWrites.find(write=>write.body?.p_mode==='future')).toBeTruthy()
  expect(state.dbWrites.every(write=>write.path!== '/delete')).toBe(true)
})

test('cancellation database failure keeps the previous state without sending Google changes',async({page})=>{
  const state = await fixture(page)
  await page.goto('/')
  await page.getByRole('button',{name:'Estado',exact:true}).click()
  await page.getByRole('button',{name:'Cancelado',exact:true}).click()
  state.setFailDb(true)
  await page.getByRole('dialog').getByRole('button',{name:'Confirmar',exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('No se guardó')
  expect(state.googleWrites).toHaveLength(0)
  expect(state.record.status).toBe('pending')
  state.setFailDb(false)
  await page.getByRole('dialog').getByRole('button',{name:'Confirmar',exact:true}).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  expect(state.record.status).toBe('cancelled')
  expect(state.googleWrites.at(-1)?.body.colorId).toBe('4')
})

for (const width of [360,390,768,1024,1440,1920]) {
  for (const theme of ['light','dark'] as const) {
    test(`all screens fit ${width}px / ${theme}`, async ({page}) => {
      const state = await fixture(page)
      await page.setViewportSize({width,height:900})
      await page.goto('/')
      await expect(page.getByRole('heading',{name:'Tu negocio, al día.'})).toBeVisible()
      await page.getByLabel('Tema de apariencia').selectOption(theme)
      for (const [path,title] of [['/','Tu negocio, al día.'],['/clientes','Tus clientes'],['/reportes','Reporte mensual'],['/config','Configuración']]) {
        await page.goto(path)
        await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
        if (width === 390 || width === 1440) await page.screenshot({path:`artifacts/${path.replaceAll('/','') || 'dashboard'}-${width}-${theme}.png`,fullPage:true,animations:'disabled'})
        expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(theme === 'dark')
      }
      await page.screenshot({path:`artifacts/qa-${width}-${theme}.png`,fullPage:true,animations:'disabled'})
      expect(state.violations).toEqual([])
    })
  }
}

test('confirm, reprogram, pending and completed update one linked Google event', async ({page}) => {
  const state = await fixture(page)
  await page.goto('/')
  await page.getByRole('button',{name:'Estado',exact:true}).click()
  await page.getByRole('button',{name:'Confirmado',exact:true}).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Hora de llegada').fill('23:30')
  await dialog.getByLabel('Duración (horas)').fill('2.5')
  await dialog.getByLabel('Precio del servicio').fill('175.25')
  await expect(dialog).toContainText('2026-12-08 · 02:00')
  await dialog.getByRole('button',{name:'Confirmar cita'}).click()
  await expect(dialog).not.toBeVisible()
  expect(state.record.scheduled_at).toBe('2026-12-07T23:30:00-04:00')
  expect(state.record.duration_hours).toBe(2.5)
  expect(state.googleWrites[0].body.start).toEqual({date:null,dateTime:'2026-12-07T23:30:00-04:00',timeZone:'America/Puerto_Rico'})
  await page.getByRole('button',{name:'Estado',exact:true}).click()
  await page.getByRole('button',{name:'Cambiar fecha y hora'}).click()
  await expect(dialog.getByLabel('Hora de llegada')).toHaveValue('23:30')
  await expect(dialog.getByLabel('Duración (horas)')).toHaveValue('2.5')
  await dialog.getByLabel('Hora de llegada').fill('10:00')
  await dialog.getByRole('button',{name:'Confirmar cita'}).click()
  await expect(dialog).not.toBeVisible()
  await page.getByRole('button',{name:'Estado',exact:true}).click()
  await page.getByRole('button',{name:'Pendiente',exact:true}).click()
  await dialog.getByRole('button',{name:'Confirmar',exact:true}).click()
  await expect(dialog).not.toBeVisible()
  expect(state.googleWrites.at(-1)?.body.colorId).toBe('5')
  await page.getByRole('button',{name:'Estado',exact:true}).click()
  await page.getByRole('button',{name:'Completado',exact:true}).click()
  await dialog.getByRole('button',{name:'Confirmar',exact:true}).click()
  await expect(dialog).not.toBeVisible()
  expect(state.googleWrites.at(-1)?.body.colorId).toBe('2')
  expect(state.googleWrites.every(write => write.method === 'PATCH')).toBe(true)
  expect(state.record.status).toBe('completed')
  await page.goto('/reportes')
  await expect(page.getByText('$175.25').first()).toBeVisible()
  expect(state.violations).toEqual([])
})

test('offline Google never blocks a local save and badge waits for server acknowledgement',async({page})=>{
  const state=await fixture(page)
  state.setFailGoogle(true)
  await page.goto('/')
  await page.getByRole('button',{name:'Estado',exact:true}).click()
  await page.getByRole('button',{name:'Confirmado',exact:true}).click()
  state.setFailDb(true)
  await page.getByRole('button',{name:'Confirmar cita'}).click()
  await expect(page.getByRole('alert')).toContainText('No se pudo guardar')
  expect(state.record.status).toBe('pending')
  expect(state.googleWrites).toHaveLength(0)
  state.setFailDb(false)
  await page.getByRole('button',{name:'Confirmar cita'}).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  expect(state.record.status).toBe('scheduled')
  await expect(page.getByText('Pendiente de enviar',{exact:true})).toBeVisible()
  expect(state.record.google_event_id).toBe('fixture-event')
  expect(state.googleWrites).toHaveLength(0)
  state.setFailGoogle(false)
  state.runWorker()
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('Sincronizada',{exact:true})).toBeVisible()
  expect(state.googleWrites[0].body.id).toBe('fixture-event')
})

test('optional address, exclusive date inputs, focus trap and escaped modal', async ({page}) => {
  const state = await fixture(page)
  await page.goto('/clientes')
  await page.getByRole('button',{name:'Nuevo',exact:true}).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio',{name:'Próximo mantenimiento',exact:true}).check()
  await expect(dialog.locator('#client-last-date')).toBeDisabled()
  await expect(dialog.locator('#client-field-7')).toBeEnabled()
  await dialog.getByLabel('Nombre completo').fill('Cliente sin dirección')
  await dialog.getByLabel('Teléfono').fill('7875550002')
  await dialog.locator('#client-field-7').fill('2026-12-08')
  await dialog.getByRole('button',{name:'Registrar cliente'}).focus()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button',{name:'Cerrar ventana'})).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(page.getByRole('button',{name:'Nuevo',exact:true})).toBeFocused()
  await page.getByRole('button',{name:'Nuevo',exact:true}).click()
  await dialog.getByLabel('Nombre completo').fill('Cliente sin dirección')
  await dialog.getByLabel('Teléfono').fill('7875550002')
  await dialog.getByRole('button',{name:'Registrar cliente'}).click()
  await expect(dialog).not.toBeVisible()
  expect(state.dbWrites.find(write => write.path.includes('create_client'))?.body.p_client.address).toBeNull()
  expect(state.googleWrites.at(-1)?.body.colorId).toBe('5')
  expect(state.googleWrites.at(-1)?.body.location).toBeUndefined()
})

test('settings verify calendar, clear email, report errors, and system theme follows OS', async ({page}) => {
  const state = await fixture(page)
  await page.goto('/config')
  await page.getByLabel('Tema de apariencia').first().selectOption('system')
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.getByRole('button',{name:'Verificar / elegir calendario'}).click()
  await expect(page.getByLabel('Calendario para nuevas citas')).toHaveValue('fixture-calendar')
  await page.getByLabel('Correo para reportes').fill('')
  state.setFailSettings(true)
  await page.getByRole('button',{name:'Guardar cambios'}).click()
  await expect(page.getByRole('alert')).toContainText('No se guardaron')
  state.setFailSettings(false)
  await page.getByRole('button',{name:'Guardar cambios'}).click()
  await expect(page.getByRole('status')).toHaveText('Cambios guardados.')
  expect(state.dbWrites.at(-1)?.body.report_email).toBeNull()
  await page.goto('/reportes')
  await page.emulateMedia({media:'print'})
  await expect(page.locator('.app-header')).not.toBeVisible()
  expect(await page.locator('.app-shell').evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(255, 255, 255)')
})


for (const theme of ['light','dark']) for (const width of [390,1280]) test(`status menu stays clickable above the following glass card: ${theme} ${width}`, async ({page}) => {
  await page.setViewportSize({width,height:900})
  await page.addInitScript(theme=>localStorage.setItem('hvac-theme',theme),theme)
  const state = await fixture(page)
  state.record.status='scheduled'
  await page.route('**/rest/v1/maintenance_records?**',async route => route.fulfill({json:[state.record,{...state.record,id:'second',client:{...state.record.client,full_name:'Segundo cliente'}}]}))
  await page.goto('/')
  await page.getByRole('button',{name:'Estado',exact:true}).first().click()
  // Trial click checks the real hit target, not just CSS visibility.
  await page.getByRole('button',{name:'Pendiente',exact:true}).click({trial:true,timeout:3000})
  await page.screenshot({path:`artifacts/status-menu-${theme}-${width}.png`,fullPage:true})
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button',{name:'Cambiar fecha y hora'})).not.toBeVisible()
})

for (const [mode,label] of [['keep','Conservar todas las citas'],['future','Borrar futuras y conservar historial'],['past','Borrar historial y conservar futuras'],['all','Borrar todas las citas']]) {
  test(`client removal option: ${mode}`,async({page})=>{
    const state=await fixture(page)
    let payload:any
    await page.route('**/rest/v1/rpc/remove_client',async route=>{
      payload=route.request().postDataJSON()
      state.record.client.is_active=false
      return route.fulfill({json:mode==='keep'?[]:[state.record]})
    })
    await page.goto('/clientes')
    await page.getByRole('button',{name:'Eliminar',exact:true}).click()
    const dialog=page.getByRole('dialog')
    await dialog.getByRole('radio',{name:label,exact:true}).check()
    await dialog.getByRole('button',{name:'Eliminar cliente',exact:true}).click()
    await expect(dialog).not.toBeVisible()
    expect(payload).toEqual({p_client_id:state.record.client_id,p_mode:mode})
    if(mode!=='keep') state.queue('delete')
    state.runWorker()
    expect(state.googleWrites.filter(w=>w.method==='DELETE').length).toBe(mode==='keep'?0:1)
    expect(state.violations).toEqual([])
    if (mode==='keep' || mode==='past') {
      await page.goto('/')
      await expect(page.getByRole('button',{name:'Estado',exact:true})).toBeVisible()
    }
  })
}


test('removal cancellation, database failure and Google warning',async({page})=>{
  const state=await fixture(page)
  await page.goto('/clientes')
  await page.getByRole('button',{name:'Eliminar',exact:true}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Cancelar',exact:true}).click()
  expect(state.dbWrites).toHaveLength(0)
  expect(state.googleWrites).toHaveLength(0)
  await page.getByRole('button',{name:'Eliminar',exact:true}).click()
  state.setFailDb(true)
  await page.getByRole('dialog').getByRole('button',{name:'Eliminar cliente',exact:true}).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('fixture removal failed')
  expect(state.googleWrites).toHaveLength(0)
  state.setFailDb(false)
  state.setFailGoogle(true)
  await page.getByRole('dialog').getByRole('button',{name:'Eliminar cliente',exact:true}).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(page.getByRole('status')).toContainText('segundo plano')
  expect(state.job.state).toBe('pending')
  expect(state.job.operation).toBe('delete')
})


test('weekly email and phone reminders follow creation, scheduling and cancellation',async({page})=>{
  const state=await fixture(page)
  const weekly={useDefault:false,overrides:[{method:'email',minutes:10080},{method:'popup',minutes:10080}]}
  state.record.google_event_id=null as any
  state.queue();state.runWorker()
  await page.goto('/')
  await expect.poll(()=>state.googleWrites.filter(w=>w.method==='POST').length).toBe(1)
  expect(state.googleWrites.find(w=>w.method==='POST')?.body.reminders).toEqual(weekly)
  await page.getByRole('button',{name:'Estado',exact:true}).click()
  await page.getByRole('button',{name:'Confirmado',exact:true}).click()
  await page.getByRole('dialog').getByLabel('Fecha',{exact:true}).fill('2026-12-10')
  await page.getByRole('dialog').getByLabel('Hora de llegada').fill('10:00')
  await page.getByRole('button',{name:'Confirmar cita',exact:true}).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  expect(state.googleWrites.at(-1)?.body.reminders).toEqual(weekly)
  await page.getByRole('button',{name:'Estado',exact:true}).click()
  await page.getByRole('button',{name:'Cancelado',exact:true}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Confirmar',exact:true}).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  expect(state.googleWrites.at(-1)?.body.reminders).toEqual({useDefault:false,overrides:[]})
})


async function futurePending(page:Page) {
  const state=await fixture(page)
  state.record.due_date='2027-06-07'
  state.record.google_event_id=null as any
  state.record.google_calendar_id=null as any
  state.queue()
  await page.route('**/rest/v1/maintenance_records?**',route=>{
    const url=new URL(route.request().url())
    if(route.request().method()==='GET' && url.searchParams.has('or')) return route.fulfill({json:[]})
    return route.fallback()
  })
  return state
}

test('future pending visit becomes yellow without opening its month or confirming it',async({page})=>{
  const state=await futurePending(page)
  state.runWorker()
  await page.goto('/')
  await expect.poll(()=>state.googleWrites.filter(w=>w.method==='POST').length).toBe(1)
  const created=state.googleWrites.find(w=>w.method==='POST')!
  expect(created.body.colorId).toBe('5')
  expect(created.body.start.date).toBe('2027-06-07')
  expect(created.body.end.date).toBe('2027-06-08')
  expect(state.record.status).toBe('pending')
  await expect.poll(()=>state.record.google_event_id).not.toBeNull()
  await page.reload()
  await expect(page.getByRole('heading',{name:'Tu negocio, al día.'})).toBeVisible()
  expect(state.googleWrites.filter(w=>w.method==='POST')).toHaveLength(1)
})

test('verifying a saved connection leaves future delivery to the durable worker',async({page})=>{
  const state=await futurePending(page)
  await page.goto('/config')
  await page.getByRole('button',{name:'Verificar / elegir calendario'}).click()
  expect(state.googleWrites).toHaveLength(0)
  state.runWorker()
  await expect.poll(()=>state.googleWrites.length).toBe(1)
  expect(state.googleWrites[0].body.colorId).toBe('5')
  expect(state.record.status).toBe('pending')
})

test('selecting Google after creation backfills future pending visits immediately',async({page})=>{
  const state=await futurePending(page)
  state.settings.selected_calendar_id=null as any
  await page.goto('/config')
  await page.getByRole('button',{name:'Verificar / elegir calendario'}).click()
  await page.getByLabel('Calendario para nuevas citas').selectOption('fixture-calendar')
  await expect.poll(()=>state.googleWrites.length).toBe(1)
  expect(state.googleWrites[0].body.colorId).toBe('5')
  expect(state.record.status).toBe('pending')
})


test('creation is yellow immediately, then confirmation updates that same event to blue',async({page})=>{
  const state=await fixture(page)
  await page.goto('/clientes')
  await page.getByRole('button',{name:'Nuevo',exact:true}).click()
  await page.getByLabel('Nombre completo').fill('Visita pendiente local')
  await page.getByLabel('Teléfono').fill('7875550011')
  await page.getByRole('button',{name:'Registrar cliente'}).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  expect(state.googleWrites).toHaveLength(1)
  const yellow=state.googleWrites[0]
  expect(yellow.method).toBe('POST')
  expect(yellow.body.colorId).toBe('5')
  expect(yellow.body.start.date).toBe(state.record.due_date)
  expect(state.record.status).toBe('pending')
  expect(state.record.google_event_id).toBe(yellow.body.id)
  await page.goto('/')
  await page.getByRole('button',{name:'Estado',exact:true}).click()
  await page.getByRole('button',{name:'Confirmado',exact:true}).click()
  await page.getByRole('dialog').getByLabel('Hora de llegada').fill('09:00')
  await page.getByRole('button',{name:'Confirmar cita',exact:true}).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  expect(state.googleWrites).toHaveLength(2)
  expect(state.googleWrites[1].method).toBe('PATCH')
  expect(state.googleWrites[1].body.colorId).toBe('1')
  expect(state.record.google_event_id).toBe(yellow.body.id)
  expect(state.record.status).toBe('scheduled')
})

test('manual retry recovers attention jobs including deleted appointments',async({page})=>{
  const state=await fixture(page)
  state.settings.selected_calendar_id=null as any
  state.queue('delete');state.runWorker()
  await page.goto('/config')
  await expect(page.getByText('Borrado de cita',{exact:false})).toContainText('Necesita atención')
  await expect(page.getByText('Conecta Google y selecciona un calendario.')).toBeVisible()
  state.settings.selected_calendar_id='fixture-calendar'
  await page.getByRole('button',{name:'Reintentar envíos a Google'}).click()
  await expect(page.getByRole('status')).toContainText('1 sincronizadas')
  expect(state.googleWrites[0].method).toBe('DELETE')
  expect(state.googleWrites[0].body.id).toBe('fixture-event')
  expect(state.job.state).toBe('synced')
  expect(state.violations).toEqual([])
})

test('creation without Google still saves and surfaces attention in settings',async({page})=>{
  const state=await fixture(page)
  state.settings.selected_calendar_id=null as any
  await page.goto('/clientes')
  await page.getByRole('button',{name:'Nuevo',exact:true}).click()
  await page.getByLabel('Nombre completo').fill('Pendiente sin calendario')
  await page.getByLabel('Teléfono').fill('7875550012')
  await page.getByRole('button',{name:'Registrar cliente'}).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(page.getByRole('status')).toContainText('aún no aparece en Google')
  expect(state.googleWrites).toHaveLength(0)
  expect(state.record.status).toBe('pending')
})


test('retained pending appointments still synchronize for an inactive client',async({page})=>{
  const state=await futurePending(page)
  state.record.client.is_active=false
  state.runWorker()
  await page.goto('/')
  await expect.poll(()=>state.googleWrites.length).toBe(1)
  expect(state.googleWrites[0].body.colorId).toBe('5')
  expect(state.record.status).toBe('pending')
})

// ── Accessibility (axe-core) ─────────────────────────────────────────────────

test('login page has no critical accessibility violations', async ({page}) => {
  await fixture(page, false)
  await page.goto('/')
  await expect(page.getByRole('heading', {name: 'Iniciar sesión'})).toBeVisible()
  const results = await new AxeBuilder({page})
    .withTags(['wcag2a', 'wcag2aa'])
    .exclude('.innova-fab') // FAB is hidden on login
    .analyze()
  const critical = results.violations.filter(v => v.impact === 'critical' || v.impact === 'serious')
  if (critical.length > 0) {
    console.error('Accessibility violations:', JSON.stringify(critical.map(v => ({id: v.id, impact: v.impact, description: v.description, nodes: v.nodes.length})), null, 2))
  }
  expect(critical).toHaveLength(0)
})

test('dashboard has no critical accessibility violations', async ({page}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await fixture(page)
  await page.goto('/')
  await expect(page.getByRole('heading', {name: 'Tu negocio, al día.'})).toBeVisible()
  const results = await new AxeBuilder({page})
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze()
  const critical = results.violations.filter(v => v.impact === 'critical' || v.impact === 'serious')
  if (critical.length > 0) {
    console.error('Accessibility violations:', JSON.stringify(critical.map(v => ({id: v.id, impact: v.impact, description: v.description, nodes: v.nodes.length})), null, 2))
  }
  expect(critical).toHaveLength(0)
})

async function mockAi(page: Page, delayMs = 600) {
  const calls: unknown[] = []
  await page.route('**/functions/v1/ai-chat', async route => {
    const cors = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'}
    if (route.request().method() === 'OPTIONS') return route.fulfill({status:204,headers:cors})
    calls.push(route.request().postDataJSON())
    await new Promise(r => setTimeout(r, delayMs))
    return route.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify({reply:'Tienes 1 mantenimiento pendiente.',toolsUsed:[]})})
  })
  return calls
}

test('dashboard AI bar uses the same chat: Enter, Send, icon and title all open it', async ({page}) => {
  await page.setViewportSize({width:1440,height:900})
  await fixture(page)
  const calls = await mockAi(page)
  await page.goto('/')
  const input = page.getByLabel('Pregunta para INNOVA AI')
  await expect(input).toBeVisible()
  // desktop: redundant floating launcher is hidden while the integrated bar is visible
  await expect(page.getByRole('button', {name: 'Abrir asistente INNOVA IA'})).toBeHidden()

  await input.click()
  await input.fill('¿Qué mantenimientos tengo pendientes?')
  await input.press('Enter')
  const dialog = page.getByRole('dialog', {name: 'Asistente INNOVA IA'})
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('¿Qué mantenimientos tengo pendientes?')).toBeVisible()
  await expect(dialog.locator('.innova-dot').first()).toBeVisible()          // loading
  await expect(dialog.getByText('Tienes 1 mantenimiento pendiente.')).toBeVisible()
  await expect(dialog.locator('.innova-dot')).toHaveCount(0)                 // loading gone
  expect(calls).toHaveLength(1)

  // close and reopen: same conversation persists
  await dialog.getByRole('button', {name: 'Cerrar', exact: true}).click()
  await expect(dialog).toBeHidden()
  await page.getByRole('button', {name: 'Abrir chat de INNOVA AI'}).click()
  await expect(dialog.getByText('Tienes 1 mantenimiento pendiente.')).toBeVisible()
  await dialog.getByRole('button', {name: 'Cerrar', exact: true}).click()

  // Send button path, continues the same conversation
  await input.fill('¿Y clientes activos?')
  await page.getByRole('button', {name: 'Enviar mensaje a INNOVA AI'}).click()
  await expect(dialog.getByText('¿Y clientes activos?')).toBeVisible()
  await expect(dialog.getByText('Tienes 1 mantenimiento pendiente.')).toHaveCount(2)
  expect(calls).toHaveLength(2)
  expect((calls[1] as {history:unknown[]}).history.length).toBeGreaterThan(0)

  // icon / title open the same chat
  await dialog.getByRole('button', {name: 'Cerrar', exact: true}).click()
  await page.getByText('Asistente inteligente HVAC').click()
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('¿Y clientes activos?')).toBeVisible()
})

test('mobile keeps the floating AI launcher', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await fixture(page)
  await mockAi(page)
  await page.goto('/')
  const fab = page.getByRole('button', {name: 'Abrir asistente INNOVA IA'})
  await expect(fab).toBeVisible()
  await fab.click()
  await expect(page.getByRole('dialog', {name: 'Asistente INNOVA IA'})).toBeVisible()
})

test('monthly and annual revenue charts keep the same scale and print on one page', async ({ page }) => {
  await page.setViewportSize({ width: 1858, height: 860 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const { record } = await fixture(page)
  record.status = 'completed'
  await page.goto('/reportes')

  const chart = page.getByRole('img', { name: /Gráfico de ingresos/ })
  const bar = chart.locator('.report-revenue-bar')
  await expect(bar).toBeVisible()
  const monthlyBar = (await bar.boundingBox())!
  const monthlyChart = (await chart.boundingBox())!
  expect(monthlyBar.width).toBeLessThanOrEqual(72)

  await page.getByRole('button', { name: 'Año', exact: true }).click()
  await expect(chart).toContainText('ene')
  const annualBar = (await bar.boundingBox())!
  expect(Math.round(annualBar.height)).toBe(Math.round(monthlyBar.height))
  expect(Math.round((await chart.boundingBox())!.height)).toBe(Math.round(monthlyChart.height))

  await page.getByRole('button', { name: 'Este mes', exact: true }).click()
  await page.evaluate(() => {
    window.print = () => { document.documentElement.dataset.reportPrint = 'requested' }
  })
  await page.getByRole('button', { name: 'Exportar reporte' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-report-print', 'requested')
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.app-sidebar')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Este mes', exact: true })).toBeHidden()
  await expect(page.getByText('Detalle de servicios')).toBeVisible()

  const pdf = await page.pdf({ format: 'Letter', margin: { top: '0.5in', bottom: '0.5in', left: '0.5in', right: '0.5in' } })
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
})
