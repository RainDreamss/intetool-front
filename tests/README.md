# 测试体系说明

结构参照后端 `../../intetool-backend/tests/README.md` 的分层思路，按前端形态适配。

## 选型结论

选 vitest + @vue/test-utils，不选 `@vue/cli-plugin-unit-jest`。

| 维度 | vitest（选定） | @vue/cli-plugin-unit-jest（弃用） |
|---|---|---|
| 维护状态 | 活跃 | Vue CLI 插件已进入维护态 |
| Vue 3 SFC / `<script setup>` | `@vitejs/plugin-vue` 开箱可用 | 需额外配 babel-jest transform，ESM 摩擦多 |
| 与现有构建的关系 | 只作测试运行器，不参与打包；webpack 构建链路完全不受影响 | 绑定 Vue CLI 插件体系 |
| 配置面 | 单个 `vitest.config.mjs` | jest.config + babel 配置 |
| watch / 并发 | 原生快 | 一般 |

本项目构建仍留在 Vue CLI 5（webpack），vitest 走自己的 Vite 管线，两者互不干扰。Vite 迁移（TODO.md 长期项）落地后测试配置可平滑复用。

## 运行

依赖（vitest / jsdom / @vue/test-utils / @vitejs/plugin-vue / @vitest/coverage-v8）已于 2026-12-12 装入 devDependencies 并与 lock 同步，`scripts` 已就位：

```bash
npm run test:unit       # 单次运行（vitest run）
npm run test:watch      # 监听模式
npm run test:coverage   # 覆盖率报告（v8，只统计 services / stores / utils）
```

配置在仓库根 `vitest.config.mjs`。用 `.mjs` 后缀是因为配置含 ESM 语法而 `package.json` 不能加 `"type": "module"`（`vue.config.js` 是 CJS，加了会挂），`.js` 后缀会触发 Vite 的 configLoader 警告。

## 分层策略

投入产出比递减，按序推进：

| 层 | 位置 | 内容 | 依赖 |
|---|---|---|---|
| 1. 纯逻辑层 | `tests/unit/` | `utils/` 纯函数、`stores/` 状态机、`services/` 的 URL 与方法拼装 | jsdom，零网络 |
| 2. 组件层 | `tests/components/` | 用 `@vue/test-utils` 挂载页面组件，断言渲染与交互；service 层 mock 掉 | jsdom + mock |
| 3. 契约层 | `tests/contract/`（规划） | 对本地起的真实后端打接口冒烟，校验响应外壳与字段名，防止前后端契约漂移 | 本地后端，缺失自动 skip |

第 2 层已有用例（徽标判定类 + 大页面数据渲染，见下表），挂载模式：真 element-plus 插件 + `vi.mock` service + jsdom 补 `ResizeObserver`/`matchMedia` 垫片（el-table 依赖）。组件普遍上千行且逻辑与 UI 高度耦合，第 2 层优先覆盖小而有逻辑的组件与无法真机强制的状态分支。大组件（SharedBandwidth.vue 2100+ 行）已于 2027-01-01 按「重依赖打桩」模式覆盖：vue-echarts mock 成透传 option 的桩组件（断言图表数据映射，不渲染 canvas）、xlsx mock 掉 utils/writeFile（断言导出行映射，不真写文件）、ElMessage spyOn 断言提示；script setup 的 ref/computed/方法可经 wrapper.vm 直接读写驱动状态。

## 当前覆盖

| 用例 | 覆盖点 |
|---|---|
| `tests/unit/utils/cookie.spec.js` | set/get 往返、encodeURIComponent 特殊字符、exists、remove 后取回 null、缺失键返回 null |
| `tests/unit/stores/userStore.spec.js` | 初始未登录、setUser 持久化到 localStorage、角色判定（admin / administrator / super_admin / oper / operator / user）、clearUser、initUser 从 localStorage 恢复与脏数据兜底 |
| `tests/components/MailboxHealthBadge.spec.js` | 邮箱健康度判定链全 6 分支：停滞（引擎异常场景无法真机强制）、正常、轮询已暂停优先级、last_error 最高优先级、尚未轮询、未启用「-」、调度器配置 403 降级 |
| `tests/components/ScheduleStatusBadge.spec.js` | 定时计划 last_status 四态徽标：triggered/skipped_in_flight/error/尚未触发 的文案与颜色（error 态已于 2027-01-01 用临时假账号 err_badge_smoke 运行时实测，四态仍用 mock 锁定） |
| `tests/unit/utils/formErrors.spec.js` | Phase 3 useFieldErrors：fieldErrors 提取、null field 模型级错误跳过、同字段首条优先、缺 field/message 跳过、整体替换、clear、多实例隔离 |
| `tests/components/GroupFieldErrors.spec.js` | Phase 3 字段级标红接线：Validation_Error 标红对应字段并显示后端原文、多字段同时标红、非字段错误（409）清空旧标红（el-dialog 内联 stub + 100ms 防抖等待） |
| `tests/unit/services/api.spec.js` | api.js 拦截器全链路（25 例）：2xx 返回外壳本身、Bearer 头 cookie 优先/localStorage 回退、Content-Type 终态（post/put json、delete 无、upload multipart）、upload 进度百分比、ApiError 压平（fieldErrors/traceId/requestInfo/HTTP_x 回退）、4xx toast 透传、网络/超时分类、silent 豁免、401 三 code 分流（会话三处清齐+登录框事件 / Login_Failed 交还）、403 Account_Disabled 收敛与权限透传、5xx 弹框诊断卡片（Error ID/Trace ID/接口）与复制/cancel-close 区分、clipboard 缺失 execCommand 回退、download 文件名 RFC 5987 优先/fallback、blob 错误体还原 |
| `tests/components/SharedBandwidth.spec.js` | 共享带宽页数据渲染（16 例，mock 补真实数据阻塞的回归）：账号三厂商过滤+自动首选、华为无地域分支（packages 只带 account、查询不发 region_id）、火山地域新接口映射、未选地域不拉包、查询校验守卫、查询参数与表格字段映射（toFixed/序号）、汇总卡片映射与 >80 标红、attrs=null 清零、空结果、前端筛选 contain/prefix/not_contain+重算序号+空态、图表 Top10 切片/倒序/数据类型切换、导出中文表头+'-' 兜底+汇总 sheet+文件名 |
| `tests/unit/utils/datetime.spec.js` | 时间展示统一工具（8 例，TZ=UTC 固定）：fmtTime falsy 默认 '-' / empty 参数化（Dashboard '—'）/ zh-CN locale 钉死 / 有效时间委托 toLocaleString；fmtDateTime falsy '-' / 非法日期 '-'（修复原 RamUserQuery NaN 串）/ 补零 YYYY-MM-DD HH:mm:ss 精确值 / 可排序格式 |

`services/` 层首个用例已于 2027-01-01 落地：`api.js` 拦截器（全仓库错误处理单点）。零网络模式：`service.defaults.adapter` 注入自定义适配器；注意 axios 的 validateStatus 拒绝逻辑（settle）在内置 xhr/http 适配器内部，自定义适配器须自行对非 2xx reject 带 response/config 的 AxiosError，才与真实错误对象同构。element-plus 整体 vi.mock（ElMessage/ElMessageBox 只断言调用）；baseURL 在模块导入时读 env，须先设 `process.env.VUE_APP_BASE_API` 再动态 import。其余业务 service 的 URL/方法拼装用例仍缺，按需补。

## 隔离约定

- 一律 mock，**严禁**在测试中打真实后端、真实云 API 或任何 InteTool 之外的服务。第 3 层契约测试只连本机 `localhost:5000`，且后端未启动时自动 skip。
- 测试数据不得出现真实主机名、公网 IP、资源 ID；占位规范同后端脱敏标准（`192.0.2.0/24`、`203.0.113.0/24`、`host001`）。
- 每个用例自己清 `localStorage` 与 cookie，不依赖执行顺序。
- 涉及 element-plus 弹窗（`ElMessageBox`）的用例需要 stub 掉，否则测试会挂在未关闭的对话框上。

## ESLint 现状（2026-11-24 已实测）

`npx vue-cli-service lint --no-fix` 在装完依赖后跑通，`No lint errors found`，退出码 0。原先担心 `package.json` 的 `eslintConfig` 只声明 `env: { node: true }` 会让 `document` / `window` / `localStorage` 报 `no-undef`（`src/utils/cookie.js`、`src/App.vue` 大量使用），实测未出现，`plugin:vue/vue3-essential` 已带 browser 环境，不需要加 overrides。

装完 vitest 依赖后已于 2026-12-12 重跑：`tests/` 目录同样干净（用例里 `describe` / `it` / `expect` 均从 `vitest` 显式 import，不依赖全局注入，未触发 `no-undef`）。
