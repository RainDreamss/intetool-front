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

第 2 层已有用例（徽标判定类，见下表），挂载模式：真 element-plus 插件 + `vi.mock` service + jsdom 补 `ResizeObserver`/`matchMedia` 垫片（el-table 依赖）。组件普遍上千行且逻辑与 UI 高度耦合，第 2 层优先覆盖小而有逻辑的组件与无法真机强制的状态分支，不要一上来啃 SharedBandwidth.vue。

## 当前覆盖

| 用例 | 覆盖点 |
|---|---|
| `tests/unit/utils/cookie.spec.js` | set/get 往返、encodeURIComponent 特殊字符、exists、remove 后取回 null、缺失键返回 null |
| `tests/unit/stores/userStore.spec.js` | 初始未登录、setUser 持久化到 localStorage、角色判定（admin / administrator / super_admin / oper / operator / user）、clearUser、initUser 从 localStorage 恢复与脏数据兜底 |
| `tests/components/MailboxHealthBadge.spec.js` | 邮箱健康度判定链全 6 分支：停滞（引擎异常场景无法真机强制）、正常、轮询已暂停优先级、last_error 最高优先级、尚未轮询、未启用「-」、调度器配置 403 降级 |
| `tests/components/ScheduleStatusBadge.spec.js` | 定时计划 last_status 四态徽标：triggered/skipped_in_flight/error/尚未触发 的文案与颜色（error 态需前置缺失账号，无法真机强制） |

`services/` 层尚无用例。第一优先是给 `api.js` 的响应拦截器补测试（返回的是响应体本身而非 axios response、401 走 reject 并派发 `show-login-dialog`、5xx 弹 Error ID），这层是全仓库的错误处理单点，改动风险最高。

## 隔离约定

- 一律 mock，**严禁**在测试中打真实后端、真实云 API 或任何 InteTool 之外的服务。第 3 层契约测试只连本机 `localhost:5000`，且后端未启动时自动 skip。
- 测试数据不得出现真实主机名、公网 IP、资源 ID；占位规范同后端脱敏标准（`192.0.2.0/24`、`203.0.113.0/24`、`host001`）。
- 每个用例自己清 `localStorage` 与 cookie，不依赖执行顺序。
- 涉及 element-plus 弹窗（`ElMessageBox`）的用例需要 stub 掉，否则测试会挂在未关闭的对话框上。

## ESLint 现状（2026-11-24 已实测）

`npx vue-cli-service lint --no-fix` 在装完依赖后跑通，`No lint errors found`，退出码 0。原先担心 `package.json` 的 `eslintConfig` 只声明 `env: { node: true }` 会让 `document` / `window` / `localStorage` 报 `no-undef`（`src/utils/cookie.js`、`src/App.vue` 大量使用），实测未出现，`plugin:vue/vue3-essential` 已带 browser 环境，不需要加 overrides。

装完 vitest 依赖后已于 2026-12-12 重跑：`tests/` 目录同样干净（用例里 `describe` / `it` / `expect` 均从 `vitest` 显式 import，不依赖全局注入，未触发 `no-undef`）。
