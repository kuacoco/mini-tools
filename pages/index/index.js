const { themedPage } = require('../../utils/theme')
const { isPrivilegedUser } = require('../../utils/privileged-user')

const PRIVILEGED_TOOL_LIST = [
  {
    id: 'budget',
    title: '预算看板',
    desc: '按自然月追踪预算使用进度，支持快速录入',
    path: '/pages/budget/budget',
  },
  {
    id: 'spending-bill',
    title: '消费账单',
    desc: '按月份查看消费，并按分类整理账单',
    path: '/pages/feidee-bill/feidee-bill',
  },
  {
    id: 'category-expense',
    title: '分类支出',
    desc: '按分类查看支出分布，展开查看消费明细',
    path: '/pages/category-expense/category-expense',
  },
  {
    id: 'spending-calendar',
    title: '消费日历',
    desc: '以月历查看每日消费，点按日期查看流水',
    path: '/pages/expense-calendar/expense-calendar',
  },
]

const BASE_TOOL_LIST = [
  {
    id: 'child-growth',
    title: '成长手记',
    desc: '记录孩子身高体重，在时间线与曲线里看见长大',
    path: '/pages/child-growth/child-growth',
  },
  {
    id: 'course',
    title: '消课记录',
    desc: '记录兴趣班上课打卡，查看剩余课时',
    path: '/pages/course/course',
  },
  {
    id: 'qing-calendar',
    title: '青青日历',
    desc: '无限滚动月历展示，多日程管理与共享查看',
    path: '/pages/qing-calendar/qing-calendar',
  },
  {
    id: 'location',
    title: '定位拾取(gcj02)',
    desc: '获取当前所在位置的经纬度并支持复制',
    path: '/pages/location/location',
  },
]

Page(themedPage({
  data: {
    toolIconBaseUrl: 'https://ccboxpicbeds.oss-cn-shanghai.aliyuncs.com/picbed/solid-',
    pressedToolPath: '',
    toolList: BASE_TOOL_LIST,
    toolGroups: [{ id: 'life', title: '生活工具', items: BASE_TOOL_LIST }],
  },

  async onShow() {
    const privileged = await isPrivilegedUser()
    const toolList = privileged
      ? [...PRIVILEGED_TOOL_LIST, ...BASE_TOOL_LIST]
      : BASE_TOOL_LIST
    const toolGroups = [
      ...(privileged ? [{ id: 'feidee', title: '随手记', items: PRIVILEGED_TOOL_LIST }] : []),
      { id: 'life', title: '生活工具', items: BASE_TOOL_LIST },
    ]
    this.setData({ toolList, toolGroups })
  },

  onToolTap(e) {
    const path = e.currentTarget.dataset.path
    if (!path || this.data.pressedToolPath) return

    this.setData({ pressedToolPath: path }, () => {
      this.toolTapTimer = setTimeout(() => {
        this.toolTapTimer = null
        wx.navigateTo({
          url: path,
          complete: () => this.setData({ pressedToolPath: '' }),
        })
      }, 120)
    })
  },

  onUnload() {
    clearTimeout(this.toolTapTimer)
  },

  onShareAppMessage() {
    return {
      title: '实用小工具',
      path: '/pages/index/index',
    }
  },
}))
