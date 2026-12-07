# 小程序按需分包

主包只注册 `pages/index/index`。其余 11 个页面按原目录声明为普通分包，进入工具时由微信按需加载；不主动预下载全部工具。

保持所有原始页面路径不变，因此首页入口、工具间跳转、返回首页和既有分享/二维码路径无需迁移。使用普通分包（不设置 independent），允许引用主包共用的导航栏、加载组件、主题、样式、模板和工具模块。禁止主包引用分包文件，或分包直接引用另一个分包的文件；跨页面的 navigateTo 路由不属于文件引用。

| 分包名 / root | 页面 |
|---|---|
| child-growth / pages/child-growth | 成长手记 |
| expense-calendar / pages/expense-calendar | 消费日历 |
| expense-calendar-detail / pages/expense-calendar-detail | 日消费明细 |
| budget / pages/budget | 预算看板 |
| feidee-bill / pages/feidee-bill | 消费账单 |
| category-expense / pages/category-expense | 分类支出 |
| course / pages/course | 消课记录 |
| course-detail / pages/course-detail | 课程详情 |
| qing-calendar / pages/qing-calendar | 青青日历 |
| location / pages/location | 定位 |
| admin / pages/admin | 管理 |

共用组件和工具仍在主包，仅一份；单页资源、代码和样式随各自分包加载。新增工具优先使用新的工具目录分包，避免改变现有路径。新增资源前确认未被主包引用，才能放入分包。

`project.config.json` 将未引用的 1.4MB 原始标志图片与独立部署的云函数源目录排除在客户端包外；原始图片及云函数仍保留在仓库，部署目录不变。

## 检查

```bash
node scripts/check-repo.js
node scripts/check-packages.js
node --test tests/theme.test.js tests/regression.test.js tests/growth.test.js
```

`scripts/project-routes.js` 是检查/浏览器适配器共用的路由枚举器，覆盖主包与 app.json.subPackages 的所有页面，不再只检查 app.json.pages。

`check-packages.js` 检查依赖边界、重复路由/根目录、首页归属及每包运行时源文件体积。分包后主包原始运行时文件约 228KiB，最大分包约 76KiB；这是未编译的源文件统计，不能替代微信 CI/开发者工具给出的最终编译包体积。设备还需验证首次进入各分包、分享直达、返回栈和弱网下载行为。

此调整不改云函数实现或页面业务数据。
