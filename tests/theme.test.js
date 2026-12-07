const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const root = path.resolve(__dirname, '..')
const tokens = require('../utils/theme-tokens')
const { projectRoutes } = require('../scripts/project-routes')
function manager(stored, initial = 'dark', unsupported = false) {
  let system = initial, listener, saved, registrations = 0
  const native = []
  const wx = {
    getAppBaseInfo: () => ({ theme: system }),
    getStorageSync: () => stored,
    setStorageSync: (key, value) => { saved = { key, value } },
    setNavigationBarColor: value => native.push(value),
    setBackgroundColor() {}, setBackgroundTextStyle() {},
    ...(unsupported ? {} : { onThemeChange: value => { listener = value; registrations++ } }),
  }
  const module = { exports: {} }
  vm.runInNewContext(fs.readFileSync(path.join(root, 'utils/theme.js'), 'utf8'), { module, require: () => tokens, wx })
  return { api: module.exports, native, saved: () => saved, registrations: () => registrations,
    system(value, notify = true) { system = value; if (notify && listener) listener({ theme: value }) } }
}
test('follows system live, manual modes override events, and preference persists', () => {
  const m = manager()
  assert.equal(m.api.state().theme, 'dark')
  const seen = []
  const unsubscribe = m.api.subscribe(next => seen.push(next.theme))
  m.system('light')
  assert.equal(seen.at(-1), 'light')
  m.api.setThemeMode('dark')
  m.system('light')
  assert.equal(m.api.state().theme, 'dark')
  assert.equal(m.saved().value, 'dark')
  assert.equal(m.native.at(-1).frontColor, '#ffffff')
  m.api.setThemeMode('system')
  assert.equal(m.api.state().theme, 'light')
  const count = seen.length
  unsubscribe(); m.system('dark')
  assert.equal(seen.length, count)
  assert.equal(m.registrations(), 1)
  assert.equal(manager('light').api.state().theme, 'light')
  assert.equal(manager('invalid').api.state().themeMode, 'system')
})
test('page stack updates without replacing handlers; unload removes listener; resume refreshes system', () => {
  const m = manager('system', 'light', true), calls = []
  function page(id) {
    const result = m.api.themedPage({ data: { local: id }, onLoad(query) { calls.push(query.id) }, onShow() { calls.push(id) }, onUnload() { calls.push('unload') } })
    result.setData = values => Object.assign(result.data, values)
    result.onLoad({ id })
    return result
  }
  const a = page('a'), b = page('b')
  m.system('dark', false); b.onShow()
  assert.equal(a.data.theme, 'dark'); assert.equal(b.data.theme, 'dark')
  assert.equal(a.data.local, 'a')
  a.onUnload(); m.api.setThemeMode('light')
  assert.equal(a.data.theme, 'dark'); assert.equal(b.data.theme, 'light')
  assert.deepEqual(calls, ['a', 'b', 'b', 'unload'])
})
test('every registered page participates and no component style owner is omitted', () => {
  const app = require('../app.json')
  assert.equal(app.darkmode, true)
  assert.equal(app.themeLocation, 'theme.json')
  assert.equal(projectRoutes(app).length, 12)
  for (const route of projectRoutes(app)) {
    const js = fs.readFileSync(path.join(root, route + '.js'), 'utf8')
    const wxml = fs.readFileSync(path.join(root, route + '.wxml'), 'utf8')
    assert.match(js, /Page\(themedPage\(/, route)
    assert.match(wxml, /^<page-meta page-style="{{pageNativeStyle}}"/, route)
    assert.match(wxml, /class="theme-root theme-{{theme}}" style="{{themeStyle}}"/, route)
  }
  for (const name of fs.readdirSync(path.join(root, 'components'))) {
    const js = fs.readFileSync(path.join(root, 'components', name, 'index.js'), 'utf8')
    assert.match(js, /theme-behavior/, name)
  }
  const dark = manager('dark').api.state().themeStyle
  for (const [key, values] of Object.entries(tokens)) assert.ok(dark.includes(`--${key}:${values[1]}`), key)
})
test('dynamic fills and monochrome icons follow theme without modifying stored colors', () => {
  const module = { exports: {} }
  vm.runInNewContext(fs.readFileSync(path.join(root, 'utils/theme-style.wxs'), 'utf8'), { module, getRegExp: (source, flags) => new RegExp(source, flags) })
  assert.equal(module.exports.surface('#fff'), 'var(--theme-bg-ffffff,#fff)')
  assert.match(module.exports.surface('linear-gradient(145deg, #ff91a6, #e85f7d)'), /var\(--theme-bg-ff91a6/)
  assert.equal(module.exports.categoryBadge('#f5f6ff', 'light'), 'var(--theme-bg-f5f6ff,#f5f6ff)')
  assert.equal(module.exports.categoryBadge('#f5f6ff', 'dark'), 'var(--theme-accent-f5f6ff,#c8b3e8)')
  assert.equal(module.exports.categoryBadge(null, 'dark'), '#c8b3e8')
  assert.equal(module.exports.icon('/pages/statics/close.svg', 'dark'), '/pages/statics/close-dark.svg')
  assert.equal(module.exports.icon('cloud://photo.svg', 'dark'), 'cloud://photo.svg')
})

test('every declared theme variable has a generated light and dark value, including native nav defaults', () => {
  function check(directory) {
    for (const item of fs.readdirSync(path.join(root, directory), { withFileTypes: true })) {
      const file = path.join(directory, item.name)
      if (item.isDirectory()) { check(file); continue }
      if (!/\.(js|wxml|wxss)$/.test(file) || file.includes('theme-tokens')) continue
      const source = fs.readFileSync(path.join(root, file), 'utf8')
      for (const match of source.matchAll(/var\(--(theme-[a-z0-9_-]+),/g)) {
        assert.ok(tokens[match[1]], `${file}: missing ${match[1]}`)
      }
    }
  }
  for (const folder of ['pages', 'components', 'styles', 'templates']) check(folder)
  assert.ok(tokens['theme-ink-1f1f1f'], 'shared navigation default foreground must adapt')
})

test('shared components subscribe on attach and stop updating after detach', () => {
  const m = manager('dark'), module = { exports: {} }
  vm.runInNewContext(fs.readFileSync(path.join(root, 'utils/theme-behavior.js'), 'utf8'), { module, require: () => ({ subscribe: m.api.subscribe }) })
  const behavior = module.exports(value => value)
  const component = { data: {}, setData(values) { Object.assign(this.data, values) } }
  behavior.lifetimes.attached.call(component)
  assert.equal(component.data.theme, 'dark')
  m.api.setThemeMode('light')
  assert.equal(component.data.theme, 'light')
  behavior.lifetimes.detached.call(component)
  m.api.setThemeMode('dark')
  assert.equal(component.data.theme, 'light')
})

test('client package excludes unused source logo and separately deployed cloud functions', () => {
  const config = require('../project.config.json')
  assert.ok(config.packOptions.ignore.some(item => item.type === 'file' && item.value === 'images/mini-tools-logo.png'))
  assert.ok(config.packOptions.ignore.some(item => item.type === 'folder' && item.value === 'cloudfunctions'))
  assert.equal(config.cloudfunctionRoot, 'cloudfunctions/')
  for (const route of projectRoutes(require('../app.json'))) {
    assert.ok(!fs.readFileSync(path.join(root, route + '.wxml'), 'utf8').includes('mini-tools-logo.png'))
  }
})

test('all original tool and share routes are preserved across on-demand packages', () => {
  const app = require('../app.json')
  assert.deepEqual(app.pages, ['pages/index/index'])
  assert.equal(app.subPackages.length, 11)
  assert.deepEqual(projectRoutes(app), [
    'pages/index/index', 'pages/child-growth/child-growth',
    'pages/expense-calendar/expense-calendar', 'pages/expense-calendar-detail/expense-calendar-detail',
    'pages/budget/budget', 'pages/feidee-bill/feidee-bill', 'pages/category-expense/category-expense',
    'pages/course/course', 'pages/course-detail/course-detail', 'pages/qing-calendar/qing-calendar',
    'pages/location/location', 'pages/admin/admin',
  ])
})

test('real button/picker handlers immediately update the current page, even before subscription', () => {
  const m = manager('system', 'light')
  const page = m.api.themedPage({ data: { draft: '保留未保存输入' } })
  page.setData = values => Object.assign(page.data, values)
  page.onThemeModeChange({ currentTarget: { dataset: { mode: 'dark' } }, detail: {} })
  assert.equal(page.data.themeModeLabel, '夜间')
  assert.equal(page.data.theme, 'dark')
  assert.ok(page.data.themeStyle.includes('--theme-bg-f7f5ff:#19181c'))
  assert.equal(page.data.draft, '保留未保存输入')
  page.onThemeModeChange({ detail: { value: '1' } })
  assert.equal(page.data.theme, 'light')
  page.onThemeModeChange({ currentTarget: { dataset: { mode: 'system' } }, detail: {} })
  page.onLoad()
  m.api.handleThemeChange({ theme: 'dark' })
  assert.equal(page.data.theme, 'dark')
  assert.equal(page.data.themeMode, 'system')
})
