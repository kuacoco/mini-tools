// Actual registered WXML/WXSS in Chromium, with platform/cloud data mocked.
// This is render evidence, not a claim of Skyline/device verification.
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const { createRequire } = require('node:module')
const { chromium } = require('playwright')
const { projectRoutes } = require('../scripts/project-routes')
const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const artifacts = '/tmp/theme-verification'
fs.mkdirSync(artifacts, { recursive: true })
function css(file) {
  return read(file).replace(/@import\s+["']([^"']+)["'];/g, (_, target) => css(target.startsWith('/') ? target.slice(1) : path.join(path.dirname(file), target)))
    .replace(/(\d*\.?\d+)rpx/g, (_, n) => Number(n) / 2 + 'px')
    .replace(/(^|\n)page(?=\s*\{)/g, '$1body').replace(/\btext(?=\s*\{)/g, 'span')
}
function markup(file) {
  return read(file).replace(/<include src="([^"']+)"\s*\/>/g, (_, target) => markup(target.startsWith('/') ? target.slice(1) : path.join(path.dirname(file), target)))
}
const growthAdapter = read('scripts/preview-growth.js')
let renderer = growthAdapter.slice(growthAdapter.indexOf('const template = document.createElement'), growthAdapter.indexOf('window.render=render;') + 'window.render=render;'.length)
renderer = renderer.replace("bar.textContent='‹　　　　　　成长手记'", "bar.textContent='‹　'+node.getAttribute('title');bar.style.backgroundColor=node.getAttribute('background')||'var(--theme-bg-f7f5ff,#f7f5ff)';bar.style.color=node.getAttribute('color')||'var(--theme-ink-1f1f1f,#1f1f1f)'")
renderer = renderer.replace("if(tag==='page-loader')continue;", "if(tag==='page-loader')continue;")
const fixtures = {
  monthKey: '2026-12', monthLabel: '2026年12月', currentMonthLabel: '2026年12月', dateLabel: '12月6日',
  monthPickerItems: [{ monthKey: '2026-12', label: '2026年12月' }], copyTargetMonthKey: '2026-12',
  totalAmountText: '1,268.50', pageReady: true, loading: false, isLoading: false,
  weekDays: ['一', '二', '三', '四', '五', '六', '日'],
  courseList: [{ id: 'demo', name: '钢琴课', firstChar: '琴', remainCount: 20, totalCount: 40, remainingText: '20', totalText: '40', barWidth: '50%', barColor: '#f07891', trackColor: '#ffe6ec', avatarColor: 'linear-gradient(145deg, #ff91a6, #e85f7d)' }],
  copyBudgetItems: [{ id: 'demo', name: '水果零食', parentCategoryName: '食品酒水', checked: true }], copySelectedCount: 1,
  feideeConfigs: [{ id: 'demo', name: '家庭账本' }],
}
function dataFor(route) {
  let definition
  const file = path.join(root, route + '.js')
  vm.runInNewContext(read(route + '.js'), { require: createRequire(file), Page: value => { definition = value }, wx: {}, console, setTimeout, clearTimeout })
  return { ...JSON.parse(JSON.stringify(definition.data)), ...fixtures }
}
function html(route, data, scene) {
  const bundle = { markup: markup(route + '.wxml'), theme: read('utils/theme.js'), tokens: require('../utils/theme-tokens'), data, homeCode: route === 'pages/index/index' ? read(route + '.js') : null }
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>
  *{box-sizing:border-box}html,body{margin:0;height:100%;font-family:sans-serif}body{display:block!important}#app{height:100%;display:flex;flex-direction:column}button,input{font:inherit}input{background:transparent;border:0}button{border:0}.mock-navigation{min-height:60px;display:flex;align-items:center;padding:0 18px;background:var(--theme-bg-f7f5ff,#f7f5ff);color:var(--theme-ink-393a52,#393a52)}scroll-view{overflow:auto}
  ${css('app.wxss')}${css(route + '.wxss')}
  </style><main id="app"></main><script>
  const bundle=${JSON.stringify(bundle).replace(/</g, '\\u003c')};
  window.systemTheme='light';window.wx={getAppBaseInfo:()=>({theme:window.systemTheme}),getStorageSync:()=>'',setStorageSync(){},onThemeChange:callback=>window.systemChange=callback};
  function moduleValue(code,require){const module={exports:{}};new Function('module','require',code)(module,require);return module.exports}
  window.themeApi=moduleValue(bundle.theme,()=>bundle.tokens);
  const themeDisplay=moduleValue(${JSON.stringify(read('utils/theme-style.wxs'))},()=>({}));
  function getRegExp(source,flags){return new RegExp(source,flags)}
  let page;
  function setData(values){Object.assign(this.data,values);render()}
  if(bundle.homeCode){window.Page=value=>{page=value;page.setData=setData};new Function('require',bundle.homeCode)(name=>name.endsWith('/theme')?window.themeApi:{isPrivilegedUser:async()=>true});Object.assign(page.data,bundle.data)}
  else page={data:bundle.data,setData};window.page=page;
  ${renderer}
  window.themeApi.subscribe(next=>page.setData(next));
  </script></html>`
}
async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] })
  const results = []
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    for (const route of projectRoutes(require('../app.json')).filter(route => !route.includes('child-growth') && (!process.env.THEME_ROUTE || route.includes(process.env.THEME_ROUTE)))) {
      const name = route.split('/')[1]
      const base = dataFor(route)
      const scenes = [['overview', base]]
      for (const flag of Object.keys(base).filter(key => /^show.*(?:Popup|Dropdown|FabMenu)$/.test(key))) scenes.push([flag, { ...base, [flag]: true }])
      for (const [scene, data] of scenes) {
        const errors = []
        page.on('pageerror', error => errors.push(error.message))
        await page.goto('about:blank')
        await page.setContent(html(route, data, scene))
        for (const mode of ['light', 'dark']) {
          if (name === 'index') await page.getByRole('button', { name: mode === 'dark' ? '夜间主题' : '日间主题', exact: true }).click()
          else await page.evaluate(mode => window.themeApi.setThemeMode(mode), mode)
          await page.waitForTimeout(950)
          assert.equal(await page.evaluate(() => window.page.data.theme), mode)
          if (name === 'feidee-bill' || name === 'category-expense') {
            const header = page.locator('.expense-top-card')
            assert.ok(await header.isVisible(), `${route}: summary card must be visible`)
            assert.ok(await header.locator('.amount-value').isVisible())
            assert.equal(await header.locator('.month-pager-btn').count(), 2)
          }
          assert.ok(await page.locator('#app').innerText(), `${route} ${scene}`)
          const surfaces = await page.locator('#app').evaluate(el => [...el.querySelectorAll('*')].filter(node => node.getBoundingClientRect().width && node.getBoundingClientRect().height).map(node => ({ cls: node.className, bg: getComputedStyle(node).backgroundColor })))
          if (mode === 'dark') {
            const masks = surfaces.filter(({ cls }) =>
              typeof cls === 'string' && /(?:^| )(?:popup-mask|share-name-mask|fab-mask|calendar-dropdown-mask|record-dropdown-mask)(?: |$)/.test(cls))
            for (const { bg } of masks) assert.match(bg, /^rgba\(0, 0, 0, 0\.(44|64)\)$/, `${route} ${scene}: neutral night mask`)
            const navColor = await page.locator('.mock-navigation').evaluate(el => getComputedStyle(el).color)
            assert.ok(navColor.match(/\d+/g).slice(0,3).every(n => Number(n) > 150), 'native navigation title must stay legible')
            const bright = surfaces.filter(item => /^rgb\(/.test(item.bg) && item.bg.match(/\d+/g).slice(0,3).every(n => Number(n) > 230))
            assert.deepEqual(bright, [], `${route} ${scene}: bright surfaces in dark mode`)
          }
          await page.screenshot({ path: path.join(artifacts, `${name}-${scene}-${mode}.png`) })
        }
        if (name === 'index') {
          await page.getByRole('button', { name: '跟随系统主题', exact: true }).click()
          await page.evaluate(() => { window.systemTheme='dark'; window.systemChange({theme:'dark'}) })
          assert.equal(await page.evaluate(() => window.page.data.theme), 'dark')
          await page.evaluate(() => { window.systemTheme='light'; window.systemChange({theme:'light'}) })
          assert.equal(await page.evaluate(() => window.page.data.theme), 'light')
          assert.equal(await page.getByRole('button', { name: '跟随系统主题', exact: true }).getAttribute('aria-pressed'), 'true')
        }
        assert.deepEqual(errors, [], route)
        results.push(`${name}/${scene}`)
        page.removeAllListeners('pageerror')
      }
    }
    fs.writeFileSync(path.join(artifacts, 'evidence.json'), JSON.stringify({ adapter: 'actual WXML/WXSS; mocked platform/data; not Skyline runtime', scenes: results }, null, 2))
    console.log(`Verified ${results.length} page/popup scenes in both themes: ${artifacts}`)
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exit(1) })
