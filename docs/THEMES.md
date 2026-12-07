# 日夜主题

默认跟随微信/系统外观。首页「外观」三段按钮可改为日间或夜间；偏好仅存储在本机 `mini-tools-theme-mode`，不写入云数据库。返回「跟随系统」后立即采用当前系统主题。

## 运行时所有者

- `utils/theme.js`：读取 `wx.getAppBaseInfo().theme`（旧版回退到系统信息），监听 `wx.onThemeChange`，前台恢复时重新读取；统一更新已打开页面和原生导航栏/窗口背景。手动模式优先于系统事件。页面卸载注销订阅。
- 每个页面用 `Page(themedPage({...}))` 保留原有生命周期，并在 WXML 使用真实 `view.theme-root` 承载 `style="{{themeStyle}}"`。`page-meta` 只设置窗口底色/字色，不承担 CSS 变量切换；共用组件自己的根节点也绑定 `themeVariables`，不依赖不适用于 Skyline 的浏览器滤镜或全屏反色。
- `app.json` / `theme.json` 启用微信原生 DarkMode；导航、窗口背景与状态栏文字同时适配。
- `utils/theme-behavior.js` 同步共用组件的主题状态。成长 Canvas 显式传入当前主题并重新绘制；导航返回箭头和单色 SVG 使用对应夜间资源。
- 动态分类/日程色仅在 WXML 显示时经 `theme-style.wxs` 转成变量；原始数据和共享色值保持不变。

## 配色维护

日间保留原来的字色、渐变、边框和阴影。夜间使用深紫灰底与分层深色表面，保留各模块的色相；分别映射背景、文字、边框和阴影，避免将白色文字与白色卡片当作同一种颜色处理。

`utils/theme-tokens.js` 与 `styles/theme-tokens.wxss` 由 `scripts/build-theme-tokens.py` 生成；所有 18 个页面/组件/共用头部样式所有者使用统一变量。默认 WXSS 是原始日间值，主题根 view 根据当前选择覆盖变量。新增字面量颜色时运行：

```bash
python3 scripts/build-theme-tokens.py --migrate
python3 scripts/build-theme-tokens.py --check
```

不要单独编辑生成文件。夜间规则、角色和例外在生成器中维护。新增路由必须使用共享页面包装、page-meta 和真实主题根 view；`tests/theme.test.js` 会依据 app.json 检查所有路由覆盖。

## 覆盖清单

| 页面 | 覆盖内容 |
|---|---|
| 首页 | 简介、全部工具卡片、文件夹区域、外观选择器 |
| 成长手记 | 档案、身高体重、时间线、参考曲线、档案/记录/来源弹层 |
| 消费日历 | 汇总、月历、日期及消费状态 |
| 日消费明细 | 汇总、二级分类小计、每笔流水、加载/空/错误状态 |
| 预算看板 | 汇总、预算分组、进度、菜单、增改/删除/复制弹窗、金额键盘 |
| 消费账单 | 共用头部、筛选、分类及账单行 |
| 分类支出 | 共用头部、分类卡片及二级明细 |
| 消课记录 | 课程、进度、下拉菜单、新增弹窗 |
| 课程详情 | 课程汇总、签到日历、消课流水、错误状态 |
| 青青日历 | 月历、日程/颜色、共享日历、日程及共享设置弹窗 |
| 定位 | 坐标卡片、复制/刷新、定位错误提示 |
| 管理 | 账本卡片、账号配置表单及弹窗 |

共用组件：导航栏、加载遮罩、签到日历、金额键盘、成长曲线。外部分类图片、用户共享日历图标等原始图片不做反色。

## 验证

```bash
node scripts/check-repo.js
node --test tests/regression.test.js tests/growth.test.js tests/theme.test.js
python3 scripts/build-theme-tokens.py --check
node tests/theme-browser.js
node tests/growth-browser.js
```

Chromium 适配器使用实际 WXML/WXSS 与模拟微信/云数据，输出截图到 `/tmp/theme-verification`、`/tmp/growth-verification`。它不等价于微信 Skyline 运行时。设备验收应包含：冷启动深色、系统切换、手动覆盖、页面返回栈、所有弹窗、原生日期选择与键盘、成长曲线、共享直达页面。微信原生键盘/系统选择器的外观由平台控制。

此次功能不改云函数。

## 2026-12-07 调试修复

首页改为直接触发的三段按钮；处理函数直接更新当前页，避免只依赖订阅链路。系统主题同时通过 App.onThemeChange 和 wx.onThemeChange 接收，补充页面栈同步。浏览器回归必须使用真实首页代码点击按钮并验证文字和颜色，不能只直接调用主题管理器方法。微信真机行为仍需持续调试。
