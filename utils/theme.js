// Shared theme state. Only the display preference is stored; never account data.
const tokens = require('./theme-tokens')
const STORAGE_KEY = 'mini-tools-theme-mode'
const MODES = ['system', 'light', 'dark']
const LABELS = ['跟随系统', '日间', '夜间']
let initialized = false
let mode = 'system'
let systemTheme = 'light'
const listeners = new Set()
let cached

function readSystemTheme() {
  try {
    const info = wx.getAppBaseInfo && wx.getAppBaseInfo()
    if (info && (info.theme === 'dark' || info.theme === 'light')) return info.theme
  } catch (_) {}
  try { return wx.getSystemInfoSync().theme === 'dark' ? 'dark' : 'light' } catch (_) { return 'light' }
}
function initTheme() {
  if (initialized || typeof wx === 'undefined') return
  initialized = true
  try { const stored = wx.getStorageSync(STORAGE_KEY); if (MODES.includes(stored)) mode = stored } catch (_) {}
  systemTheme = readSystemTheme()
  if (typeof wx.onThemeChange === 'function') wx.onThemeChange(handleThemeChange)
}
function handleThemeChange(event) {
  if (!event || !['light', 'dark'].includes(event.theme)) return
  systemTheme = event.theme
  publish()
}
function state() {
  initTheme()
  const theme = mode === 'system' ? systemTheme : mode
  if (!cached || cached.theme !== theme || cached.themeMode !== mode) {
    const index = theme === 'dark' ? 1 : 0
    const themeVariables = Object.keys(tokens).map(key => `--${key}:${tokens[key][index]}`).join(';')
    const pageNativeStyle = `background-color:${theme === 'dark' ? '#19181c' : '#f7f5ff'};color:${theme === 'dark' ? '#f0edf2' : '#30314a'}`
    const themeStyle = themeVariables + ';' + pageNativeStyle
    cached = { theme, themeMode: mode, themeModeIndex: MODES.indexOf(mode), themeModeLabel: LABELS[MODES.indexOf(mode)], themeStyle, themeVariables, pageNativeStyle }
  }
  return cached
}
function applyNativeTheme() {
  if (typeof wx === 'undefined') return
  const dark = state().theme === 'dark'
  if (typeof wx.setNavigationBarColor === 'function') wx.setNavigationBarColor({ frontColor: dark ? '#ffffff' : '#000000', backgroundColor: dark ? '#19181c' : '#f7f5ff' })
  if (typeof wx.setBackgroundColor === 'function') wx.setBackgroundColor({ backgroundColor: dark ? '#19181c' : '#f7f5ff', backgroundColorTop: dark ? '#19181c' : '#f7f5ff', backgroundColorBottom: dark ? '#19181c' : '#f7f5ff' })
  if (typeof wx.setBackgroundTextStyle === 'function') wx.setBackgroundTextStyle({ textStyle: dark ? 'light' : 'dark' })
}
function publish() {
  cached = null
  const next = state()
  listeners.forEach(listener => listener(next))
  if (typeof getCurrentPages === 'function') getCurrentPages().forEach(page => {
    if (page.data.themeStyle !== next.themeStyle || page.data.themeMode !== next.themeMode) page.setData(next)
  })
  applyNativeTheme()
}
function setThemeMode(next) {
  if (!MODES.includes(next)) return
  mode = next
  try { wx.setStorageSync(STORAGE_KEY, mode) } catch (_) {}
  systemTheme = readSystemTheme()
  publish()
}
function refreshTheme() {
  initTheme()
  const next = readSystemTheme()
  if (next !== systemTheme) { systemTheme = next; publish() }
}
function subscribe(listener) {
  initTheme()
  listeners.add(listener)
  listener(state())
  return () => listeners.delete(listener)
}
function themedPage(options) {
  const { onLoad, onShow, onUnload } = options
  return { ...options,
    data: { ...options.data, ...state() },
    onLoad(...args) {
      this._unsubscribeTheme = subscribe(next => this.setData(next))
      return onLoad && onLoad.apply(this, args)
    },
    onShow(...args) {
      refreshTheme()
      this.setData(state())
      applyNativeTheme()
      return onShow && onShow.apply(this, args)
    },
    onUnload(...args) {
      if (this._unsubscribeTheme) this._unsubscribeTheme()
      return onUnload && onUnload.apply(this, args)
    },
    onThemeModeChange(event) {
      const selected = event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.mode
      const next = selected || MODES[Number(event.detail && event.detail.value)]
      if (!MODES.includes(next)) return
      setThemeMode(next)
      this.setData(state())
    },
  }
}
module.exports = { initTheme, state, subscribe, refreshTheme, setThemeMode, themedPage, applyNativeTheme, handleThemeChange }
