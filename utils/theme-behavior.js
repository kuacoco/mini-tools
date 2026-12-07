const { subscribe } = require('./theme')
module.exports = register => register({
  lifetimes: {
    attached() { this._unsubscribeTheme = subscribe(next => this.setData({ theme: next.theme, themeVariables: next.themeVariables })) },
    detached() { if (this._unsubscribeTheme) this._unsubscribeTheme() },
  },
})
