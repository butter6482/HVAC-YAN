// Optional real frontend smoke. Blocks every business mutation before navigation.
import { chromium, expect } from '@playwright/test'
const origin = process.env.SMOKE_ORIGIN || 'https://hvac-yan.vercel.app'
const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined})
try {
  const context = await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}})
  const page = await context.newPage()
  const errors = [], blocked = []
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/*',route=>{
    const request = route.request(), url = new URL(request.url())
    const method = request.method()
    if (['GET','HEAD','OPTIONS'].includes(method)) return route.continue()
    const auth = url.pathname.startsWith('/auth/v1/')
    const googleCredentials = url.pathname.endsWith('/functions/v1/google-auth') && ['refresh','calendars'].includes(url.searchParams.get('action'))
    if (auth || googleCredentials) return route.continue()
    blocked.push(`${method} ${url.pathname}`)
    return route.abort()
  })
  const response = await page.goto(origin)
  if (response.status()!==200) throw new Error('Production HTML failed')
  await expect(page.getByRole('heading',{name:'Iniciar sesión'})).toBeVisible()
  if (process.env.SMOKE_EMAIL && process.env.SMOKE_PASSWORD) {
    await page.getByLabel('Correo electrónico').fill(process.env.SMOKE_EMAIL)
    await page.getByLabel('Contraseña',{exact:true}).fill(process.env.SMOKE_PASSWORD)
    await page.getByRole('button',{name:'Entrar',exact:true}).click()
    await expect(page.getByRole('heading',{name:'Tu negocio, al día.'})).toBeVisible()
    for (const [path,title] of [['/clientes','Tus clientes'],['/reportes','Reporte mensual'],['/config','Configuración']]) {
      await page.goto(`${origin}${path}`)
      await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible()
    }
    await page.getByLabel('Tema de apariencia').first().selectOption('dark')
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click()
    await expect(page.getByRole('heading',{name:'Iniciar sesión'})).toBeVisible()
  }
  if (errors.length || blocked.length) throw new Error(`Smoke failed: runtime errors=${errors.length}; blocked business writes=${blocked.length}`)
  console.log(JSON.stringify({origin,loginRendered:true,authenticated:!!process.env.SMOKE_EMAIL,runtimeErrors:errors.length,businessWrites:blocked.length}))
} finally { await browser.close() }
