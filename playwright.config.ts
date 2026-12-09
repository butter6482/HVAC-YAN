import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  reporter: 'list',
  use: {baseURL:'http://127.0.0.1:5180', headless:true, serviceWorkers:'block',
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH
        || (process.platform === 'win32'
          ? 'C:/Users/aleja/AppData/Local/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe'
          : undefined),
    },
    trace:'retain-on-failure'},
  webServer: {command:'npm run dev -- --host 127.0.0.1 --port 5180 --strictPort', url:'http://127.0.0.1:5180',reuseExistingServer:!process.env.CI,
    env:{VITE_SUPABASE_URL:'https://qa-fixtures.supabase.co',VITE_SUPABASE_ANON_KEY:'qa-public-key',VITE_GOOGLE_CLIENT_ID:'qa-client.apps.googleusercontent.com'}},
})
