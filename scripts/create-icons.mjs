import { chromium } from '@playwright/test'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined})
try {
  const svg = await readFile('public/icon.svg','utf8')
  await mkdir('public/icons',{recursive:true})
  for (const size of [180,192,512]) {
    const page = await browser.newPage({viewport:{width:size,height:size},deviceScaleFactor:1})
    await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`)
    await page.screenshot({path:resolve(size===180 ? 'public/apple-touch-icon.png' : `public/icons/icon-${size}.png`),omitBackground:false})
    await page.close()
  }
} finally { await browser.close() }
