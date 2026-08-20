/**
 * 修复专项验证：每个提问只保留第一条回答首句。
 * 断言：
 * 1. 每个提问行下至多一条回答子行（dso-rowSub）。
 * 2. kimi.com 提问的子项文本精确等于第一句（无省略号）。
 * 3. 计数趋近 1:1（回答数 ≤ 提问数 + 无归属容差）。
 * 4. 存量多回答缓存自动收敛：预置含 3 条回答的 v2 缓存 → 打开后收敛为 1 条。
 */
import { createRequire } from 'node:module'
const require = createRequire('E:/dsh_workplace/super_resume_creator/package.json')
const { chromium } = require('playwright')

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1680, height: 950 } })
const logs = []
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`) })
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))

const SESSION_ID = 'session-642689b8-2dbd-4b51-9bff-2d3740c5714b'

await page.goto('http://127.0.0.1:3080', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForTimeout(10000)
await page.evaluate(() => {
  const rows = Array.from(document.querySelectorAll('.YDXeBa_sessionRow'))
  rows.find((r) => !r.classList.contains('YDXeBa_selected'))?.click()
})
await page.waitForTimeout(6000)

// 预置"污染"缓存：给一个提问塞 3 条回答（模拟旧版多回答缓存）
await page.evaluate((sid) => {
  const key = `dsh-chat-outline.q.v2.${sid}`
  const fake = {
    v: 2,
    minSeq: 1,
    maxSeq: 999999,
    complete: true,
    items: [
      { kind: 'question', seq: 900001, time: Date.now() - 3600000, text: '污染测试提问' },
      { kind: 'answer', seq: 900101, time: Date.now() - 3590000, text: '第一条回答', questionSeq: 900001 },
      { kind: 'answer', seq: 900102, time: Date.now() - 3580000, text: '第二条回答', questionSeq: 900001 },
      { kind: 'answer', seq: 900103, time: Date.now() - 3570000, text: '第三条回答', questionSeq: 900001 },
    ],
  }
  localStorage.setItem(key, JSON.stringify(fake))
}, SESSION_ID)

await page.reload({ waitUntil: 'domcontentloaded' })
await page.waitForTimeout(10000)
await page.evaluate(() => {
  const rows = Array.from(document.querySelectorAll('.YDXeBa_sessionRow'))
  rows.find((r) => !r.classList.contains('YDXeBa_selected'))?.click()
})
await page.waitForTimeout(8000)

await page.hover('.dso-strip')
await page.waitForTimeout(2500)

const result = await page.evaluate(() => {
  const p = document.querySelector('.dso-panel')
  const rows = Array.from(p.querySelectorAll('.dso-row'))
  // 解析层级：提问行（无 dso-rowSub）与子行（dso-rowSub）
  let maxChildren = 0
  let currentChildren = 0
  let kimiSubText = null
  let inKimi = false
  for (const row of rows) {
    const isSub = row.classList.contains('dso-rowSub')
    if (!isSub) {
      maxChildren = Math.max(maxChildren, currentChildren)
      currentChildren = 0
      const text = row.querySelector('.dso-text')?.textContent ?? ''
      inKimi = text.startsWith('https://www.kimi.com/chat')
      continue
    }
    currentChildren++
    if (inKimi && kimiSubText === null) kimiSubText = row.querySelector('.dso-text')?.textContent ?? null
  }
  maxChildren = Math.max(maxChildren, currentChildren)
  const count = p.querySelector('.dso-count')?.textContent
  return { maxChildren, kimiSubText, count }
})
console.log('assertions:', JSON.stringify(result, null, 1))

const EXPECTED_FIRST = '我先了解一下 DSH 的客户端插件机制，以及 kimi.com 页面右侧大纲的实际样子。'
console.log('A1 every question <=1 answer:', result.maxChildren <= 1)
console.log('A2 kimi first sentence exact:', result.kimiSubText === EXPECTED_FIRST)
if (result.kimiSubText !== EXPECTED_FIRST) console.log('   got:', result.kimiSubText)
const m = result.count?.match(/(\d+) 个提问 · (\d+) 个回答/)
const q = m ? Number(m[1]) : -1
const a = m ? Number(m[2]) : -1
console.log('A3 counts ~1:1:', `${q} / ${a}`, a >= q - 3 && a <= q + 1)
// 污染缓存收敛：预置的 3 条回答（seq 900101-900103）应只剩第一条（900101）
const cache = await page.evaluate((sid) => {
  const key = `dsh-chat-outline.q.v2.${sid}`
  const v = JSON.parse(localStorage.getItem(key) ?? 'null')
  if (!v) return null
  return {
    total: v.items.length,
    inRange: v.items.filter((i) => i.seq >= 900001 && i.seq <= 900199).map((i) => i.seq),
  }
}, SESSION_ID)
const survived = cache?.inRange?.sort((a, b) => a - b).join(',')
console.log('A4 polluted cache converged:', JSON.stringify(cache), survived === '900001,900101')
console.log('--- console errors/warnings ---')
console.log(logs.slice(-20).join('\n') || '(none)')
await browser.close()
