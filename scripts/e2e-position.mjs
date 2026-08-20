/**
 * 专项验证：
 * 1. 打开面板（触发全量 history 拉取）不改变聊天窗口 scrollTop（阅读位置不破坏）。
 * 2. 点击窗口外的最早提问 → 自动翻页 → 目标行滚动到视口内 + 活跃高亮切换。
 */
import { createRequire } from 'node:module'
const require = createRequire('E:/dsh_workplace/super_resume_creator/package.json')
const { chromium } = require('playwright')

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1680, height: 950 } })
const logs = []
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))

await page.goto('http://127.0.0.1:3080', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(10000)
await page.evaluate(() => {
  const rows = Array.from(document.querySelectorAll('.YDXeBa_sessionRow'))
  rows.find((r) => !r.classList.contains('YDXeBa_selected'))?.click()
})
await page.waitForTimeout(7000)

// 1. 记录阅读位置，打开面板（触发拉取），验证 scrollTop 不动
const before = await page.evaluate(() => {
  const sc = document.querySelector('[data-conversation-scroll]')
  return { scrollTop: sc.scrollTop, scrollHeight: sc.scrollHeight, rows: document.querySelectorAll('[data-chat-anchor-key]').length }
})
console.log('before open:', JSON.stringify(before))
await page.hover('.dso-strip')
await page.waitForTimeout(4000) // 等全量拉取完成
const afterOpen = await page.evaluate(() => {
  const sc = document.querySelector('[data-conversation-scroll]')
  return { scrollTop: sc.scrollTop, scrollHeight: sc.scrollHeight, rows: document.querySelectorAll('[data-chat-anchor-key]').length }
})
console.log('after open:', JSON.stringify(afterOpen))
console.log('reading position preserved:', afterOpen.scrollTop === before.scrollTop && afterOpen.scrollHeight === before.scrollHeight)

// 2. 点击最早的提问（窗口外）→ 等待翻页+滚动完成
const firstText = await page.evaluate(() => document.querySelector('.dso-row .dso-text')?.textContent ?? null)
console.log('first question:', firstText?.slice(0, 40))
await page.evaluate(() => document.querySelectorAll('.dso-row')[0].click())
// 等待：最多 12s，直到 footer 不再是"跳转中" 或 出现 dso-flash
let settled = false
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(300)
  const state = await page.evaluate(() => ({
    footer: document.querySelector('.dso-footer')?.textContent,
    flashed: !!document.querySelector('[data-chat-anchor-key].dso-flash'),
  }))
  if (state.footer !== '正在跳转到更早的消息…' && !state.footer?.includes('跳转')) { settled = true; break }
  if (state.flashed) { settled = true; break }
}
console.log('jump settled:', settled)
await page.waitForTimeout(1200)
const afterJump = await page.evaluate(() => {
  const sc = document.querySelector('[data-conversation-scroll]')
  const rows = Array.from(document.querySelectorAll('[data-chat-anchor-key]'))
  const firstRow = rows[0]
  const firstVisible = firstRow ? firstRow.getBoundingClientRect().top - sc.getBoundingClientRect().top : null
  return {
    rows: rows.length,
    firstRowTop: Math.round(firstVisible ?? -1),
    active: document.querySelector('.dso-rowActive .dso-text')?.textContent?.slice(0, 30) ?? null,
    footer: document.querySelector('.dso-footer')?.textContent,
  }
})
console.log('after jump:', JSON.stringify(afterJump, null, 1))
await page.screenshot({ path: 'E:/dsh_workplace/dsh_message_sidebar/e2e-v2-jump-landed.png' })

console.log('--- console errors/warnings ---')
console.log(logs.slice(-20).join('\n') || '(none)')
await browser.close()
