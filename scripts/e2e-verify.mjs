/**
 * E2E 验证 v2（纯问题导航）：
 * 1. 打开真实会话 → 悬停条出现（历史提问已全量拉取）
 * 2. 悬停展开 → 面板显示提问列表（按天分组 + 时间戳）
 * 3. 移出收起 / 图钉固定 / Esc 关闭
 * 4. 点击窗口内提问 → 滚动 + 闪光 + 活跃高亮
 * 5. localStorage 缓存写入
 */
import { createRequire } from 'node:module'
const require = createRequire('E:/dsh_workplace/super_resume_creator/package.json')
const { chromium } = require('playwright')

const URL = 'http://127.0.0.1:3080'
const OUT = 'E:/dsh_workplace/dsh_message_sidebar'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1680, height: 950 } })

const logs = []
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))

await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(10000)

// 打开真实会话（跳过选中的空白行）
const opened = await page.evaluate(() => {
  const rows = Array.from(document.querySelectorAll('.YDXeBa_sessionRow'))
  const target = rows.find((r) => !r.classList.contains('YDXeBa_selected'))
  if (!target) return 'no-row'
  target.click()
  return (target.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)
})
console.log('clicked session row:', opened)
await page.waitForTimeout(7000)

const state = await page.evaluate(() => ({
  phase: document.querySelector('[data-phase]')?.getAttribute('data-phase') ?? null,
  chatFlow: !!document.querySelector('[data-chat-flow]'),
  strip: !!document.querySelector('.dso-strip'),
}))
console.log('state:', JSON.stringify(state))

// 悬停展开
const strip = await page.evaluate(() => {
  const el = document.querySelector('.dso-strip')
  return el ? { text: el.textContent.trim() } : null
})
console.log('strip:', JSON.stringify(strip))

if (strip) {
  await page.hover('.dso-strip')
  await page.waitForTimeout(1200)
  const panel = await page.evaluate(() => {
    const p = document.querySelector('.dso-panel')
    if (!p) return null
    return {
      open: p.classList.contains('dso-panelOpen'),
      count: p.querySelector('.dso-count')?.textContent,
      status: p.querySelector('.dso-status')?.textContent ?? null,
      dayHeads: Array.from(p.querySelectorAll('.dso-dayHead')).map((el) => el.textContent),
      rows: Array.from(p.querySelectorAll('.dso-row')).map((r) => ({
        cls: r.className,
        text: r.querySelector('.dso-text')?.textContent,
        time: r.querySelector('.dso-time')?.textContent,
        chevron: !!r.querySelector('.dso-chevron'),
        active: r.classList.contains('dso-rowActive'),
      })).slice(0, 40),
      dividers: Array.from(p.querySelectorAll('.dso-divider')).map((el) => el.textContent.trim()),
      footer: p.querySelector('.dso-footer')?.textContent,
    }
  })
  console.log('panel:', JSON.stringify(panel, null, 1))
  await page.screenshot({ path: OUT + '/e2e-v3-hierarchy.png' })

  // 移出收起
  await page.mouse.move(80, 80)
  await page.waitForTimeout(900)
  const closed = await page.evaluate(() => !document.querySelector('.dso-panel')?.classList.contains('dso-panelOpen'))
  console.log('collapsed after leave:', closed)

  // 点击提问跳转（点第一个窗口内条目）
  await page.hover('.dso-strip')
  await page.waitForTimeout(900)
  const clickResult = await page.evaluate(() => {
    const rows = document.querySelectorAll('.dso-row')
    if (rows.length === 0) return 'no-rows'
    rows[0].click()
    return 'clicked'
  })
  console.log('click item:', clickResult)
  await page.waitForTimeout(1600)
  const jump = await page.evaluate(() => ({
    active: document.querySelector('.dso-rowActive')?.querySelector('.dso-text')?.textContent?.trim() ?? null,
    footer: document.querySelector('.dso-footer')?.textContent,
  }))
  console.log('jump result:', JSON.stringify(jump))
  await page.screenshot({ path: OUT + '/e2e-v2-jump.png' })

  // 图钉固定 → 移出不收起
  await page.mouse.move(80, 80)
  await page.waitForTimeout(700)
  await page.hover('.dso-strip')
  await page.waitForTimeout(800)
  await page.evaluate(() => {
    const pin = Array.from(document.querySelectorAll('.dso-iconBtn')).find((b) => (b.getAttribute('title') || '').includes('固定'))
    pin?.click()
  })
  await page.mouse.move(80, 80)
  await page.waitForTimeout(900)
  const pinnedState = await page.evaluate(() => ({
    open: document.querySelector('.dso-panel')?.classList.contains('dso-panelOpen') ?? false,
    footer: document.querySelector('.dso-footer')?.textContent,
  }))
  console.log('pinned stays open:', JSON.stringify(pinnedState))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  const escState = await page.evaluate(() => document.querySelector('.dso-panel')?.classList.contains('dso-panelOpen') ?? false)
  console.log('esc closed:', !escState)

  // localStorage 缓存
  const cache = await page.evaluate(() => {
    const keys = Object.keys(localStorage).filter((k) => k.startsWith('dsh-chat-outline.q.'))
    return keys.map((k) => {
      try {
        const v = JSON.parse(localStorage.getItem(k))
        return { key: k, items: v.items.length, complete: v.complete }
      } catch {
        return { key: k, items: -1 }
      }
    })
  })
  console.log('localStorage cache:', JSON.stringify(cache))
}

console.log('--- console errors/warnings ---')
console.log(logs.slice(-30).join('\n') || '(none)')
await browser.close()
