<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# 移动端约定

同时遵守根目录 `AGENTS.md`；保留上方 Next.js 自动生成块。

## 布局与控件

- 一级页面为商城、团购、订单、我的，统一 `pt-4 pb-6` 边距且不显示二级页式顶部导航；`MobileShell` 预留 `pt-[var(--mobile-safe-top)]` 顶部安全区（`globals.css` 在 iOS/iPadOS 下通过 `@supports (-webkit-touch-callout: none)` 保障 `calc(max(env(safe-area-inset-top, 0px), 24px) + 8px)`，确保 `MobileHeader`、吸顶 `StickySearchBar`、`Toaster`、`AuthBootstrap`、全屏 `ImagePreview` 与高 `Drawer` 均不与 iOS/iPadOS 状态栏或灵动岛重叠），有底部导航时 `MobileScrollArea` 预留 `pb-8` 避免底栏凸起的圆形发布入口（`MobilePublishEntry`，`size-14 -mt-8`）遮挡滚到底部的操作按钮。二级页面 `MobileHeader` 在 `history.length <= 1` 时按路由前缀回退（`/orders/*`、`/group/*`、`/profile/*`、`/pocket/*`、默认 `/shop`），避免飞书深链返回无响应。
- 商城页由 `ShopWorkspace` 承载顶部 4 频道切换（`ShopChannelBar` / `ShopChannelPanel`）包裹现货集市；列表搜索栏复用 `StickySearchBar` + `SearchInput`，其祖先容器不得设置 `overflow-x: hidden` 以免破坏 `position: sticky`。
- `hasMobileNavigationSkeleton` 与路由级 `loading.tsx` 仅覆盖真正服务端 `await` RPC 的详情路由；客户端缓存页保持静态壳预渲染、直接挂载并自行呈现单段局部骨架，避免两段骨架切换。`TransactionForegroundRefresh` 同样仅在前台返回服务端动态详情路由时触发 `router.refresh()`。
- 底部中间“发布”Drawer 用于选择发布功能（飞书 UI 环境下展示“上架现货”扫码入口，以及“发起 Pocket”），保留扩展入口的结构，不把表单直接替换进入口选择层。
- 小屏底部弹层使用 Drawer，适配较宽视口时用现有 `ResponsiveDialog`；保留拖拽横条、顶部圆角、安全区和底部留白，层级高于底部导航，不改成 Sheet。`DrawerHeader` 默认居中对齐 `DrawerTitle` 与 `DrawerDescription`，内部滚动区加 `data-vaul-no-drag`，且不要用固定 `max-h-[88dvh]` 覆盖 `DrawerContent` 内置的 `--mobile-safe-top` 护栏。
- 抽屉根容器限制高度并裁切溢出，滚动只发生在内部列表/表单，操作区保持可见。个人中心的地址簿、收款码和交易协议查看层不额外加底部关闭按钮；其他弹层按功能保留合适关闭方式。
- 复用 `MobileShell`、`useMobileKeyboard` 和 `MobileFixedFooter` 的键盘及占位逻辑；输入法打开时隐藏导航并移除占位，避免底栏被顶到键盘上方或重复底部 padding。
- 使用既有 `app-scrollbar`，不引入自绘或滚动显隐滚动条；页面滚动限制在内容区，不延伸到底部导航之后。
- 触屏不依赖 hover，保留按压和 `focus-visible` 反馈；图标按钮提供明确无障碍名称及约 44×44 触控区（图形可小于触控区）。
- 标题与右侧功能入口垂直对齐，统一图标与文字风格；状态 badge 在列表与详情保持一致。

## 业务交互

- “我的”用户信息仅显示 Avatar 与用户名；“收款码”按微信/支付宝居中对齐展示状态与“点击上传/更换收款码”提示，整张卡片负责上传或更改，不在管理入口直接展示二维码。
- 地址使用两行中国大陆省市区级联 Select（省+市 / 区县，避免 3 列在 390px 下截断），编辑保留输入与字段错误；地址卡片底部提供显式操作栏（`设为默认` / `编辑` / `删除`）而非隐藏左滑，卡片主区仍支持聚焦及 Enter/Space。
- 订单列表 Brief 卡片不展示原始订单号和重复件数；订单详情底部仅剩联系操作时展示完整文字按钮而非孤立图标。
- 采购中商品卡使用勾选/半选区分全购与部分/不购买；分发商品卡通过主信息区展开并保留折叠动画，点击紧凑胶囊单价按钮独立改价，买家行使用显式紧凑文本操作（`部分` / `不发` / `撤销`）；支付核对页直接暴露待确认账单的 `确认收款` 并用 `Collapsible` 展开明细。
- 子操作与卡片展开互不触发且不嵌套 `button`。仅在接口提供原价/变更依据时展示“改价后”等比较文案，不拿模板参考价推断实际价变化。
- 商品条码页始终在扫码卡内提供“手动输入条码”入口，条码输入框右侧在飞书 UI 下常驻重扫按钮；SDK 未就绪、扫码取消或失败时保留手输与重试，扫描中禁止重复扫描或保存竞争。
- 再次点击当前底部导航：已滚动时回到顶部，已在顶部时防抖执行 `refreshActiveResources()` 定向刷新当前挂载的缓存资源（动态详情路由同步触发 `router.refresh()`），不直接重建路由或误清其他未挂载页缓存；`MobileScrollContext` 保持读写分离，避免滚动位置变化触发无关组件重渲染。

## 验收

- 常用视口为 390×844，涉及支付、固定底栏和表单时加测矮屏与键盘弹出；必要时核对真实 computed style。
- 视觉核查结束后保留移动端视口；临时 UA/SDK 模拟须恢复或说明。相机与飞书原生底栏必须注明是否经过真机验证。
- 优先复用已有组件行为测试；间距、字号或图标微调用视觉验收，不新增逐 class/源码字符串的镜像断言。
