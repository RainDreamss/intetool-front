# 测试体系说明

结构参照后端 `../../intetool-backend/tests/README.md` 的分层思路，按前端形态适配。

## 选型结论

选 vitest + @vue/test-utils，不选 `@vue/cli-plugin-unit-jest`。

| 维度 | vitest（选定） | @vue/cli-plugin-unit-jest（弃用） |
|---|---|---|
| 维护状态 | 活跃 | Vue CLI 插件已进入维护态 |
| Vue 3 SFC / `<script setup>` | `@vitejs/plugin-vue` 开箱可用 | 需额外配 babel-jest transform，ESM 摩擦多 |
| 与现有构建的关系 | 只作测试运行器，不参与打包；webpack 构建链路完全不受影响 | 绑定 Vue CLI 插件体系 |
| 配置面 | 单个 `vitest.config.js` | jest.config + babel 配置 |
| watch / 并发 | 原生快 | 一般 |

本项目构建仍留在 Vue CLI 5（webpack），vitest 走自己的 Vite 管线，两者互不干扰。Vite 迁移（TODO.md 长期项）落地后测试配置可平滑复用。

## 依赖尚未安装

`vitest.config.js`、本目录与用例骨架已就位，但依赖没有写进 `package.json`：`package.json` 与 `package-lock.json` 一旦不同步，`npm ci` 会直接报 "not in sync" 失败，会打断构建链路验证。因此安装与 `npm ci` 验证合并为一步执行：

```bash
cd ~/workspace/intetool-front
npm ci                                     # 先确认现有依赖树可复现
npm i -D vitest jsdom @vue/test-utils @vitejs/plugin-vue @vitest/coverage-v8
npm run test:unit                          # 需先加 script，见下
```

同时给 `package.json` 的 `scripts` 补：

```json
"test:unit": "vitest run",
"test:watch": "vitest",
"test:coverage": "vitest run --coverage"
```

## 分层策略

投入产出比递减，按序推进：

| 层 | 位置 | 内容 | 依赖 |
|---|---|---|---|
| 1. 纯逻辑层 | `tests/unit/` | `utils/` 纯函数、`stores/` 状态机、`services/` 的 URL 与方法拼装 | jsdom，零网络 |
| 2. 组件层 | `tests/components/`（规划） | 用 `@vue/test-utils` 挂载页面组件，断言渲染与交互；service 层 mock 掉 | jsdom + mock |
| 3. 契约层 | `tests/contract/`（规划） | 对本地起的真实后端打接口冒烟，校验响应外壳与字段名，防止前后端契约漂移 | 本地后端，缺失自动 skip |

第 1 层是当前唯一有实际用例的层。组件普遍上千行且逻辑与 UI 高度耦合，第 2 层优先覆盖小而有逻辑的组件（LoginDialog.vue、NotFound.vue、PasswordGenerator.vue），不要一上来啃 SharedBandwidth.vue。

## 当前覆盖

| 用例 | 覆盖点 |
|---|---|
| `tests/unit/utils/cookie.spec.js` | set/get 往返、encodeURIComponent 特殊字符、exists、remove 后取回 null、缺失键返回 null |
| `tests/unit/stores/userStore.spec.js` | 初始未登录、setUser 持久化到 localStorage、角色判定（admin / administrator / super_admin / oper / operator / user）、clearUser、initUser 从 localStorage 恢复与脏数据兜底 |

`services/` 层尚无用例。第一优先是给 `api.js` 的响应拦截器补测试（返回的是响应体本身而非 axios response、401 走 reject 并派发 `show-login-dialog`、5xx 弹 Error ID），这层是全仓库的错误处理单点，改动风险最高。

## 隔离约定

- 一律 mock，**严禁**在测试中打真实后端、真实云 API 或任何 InteTool 之外的服务。第 3 层契约测试只连本机 `localhost:5000`，且后端未启动时自动 skip。
- 测试数据不得出现真实主机名、公网 IP、资源 ID；占位规范同后端脱敏标准（`192.0.2.0/24`、`203.0.113.0/24`、`host001`）。
- 每个用例自己清 `localStorage` 与 cookie，不依赖执行顺序。
- 涉及 element-plus 弹窗（`ElMessageBox`）的用例需要 stub 掉，否则测试会挂在未关闭的对话框上。

## ESLint 现状（2026-11-24 已实测）

`npx vue-cli-service lint --no-fix` 在装完依赖后跑通，`No lint errors found`，退出码 0。原先担心 `package.json` 的 `eslintConfig` 只声明 `env: { node: true }` 会让 `document` / `window` / `localStorage` 报 `no-undef`（`src/utils/cookie.js`、`src/App.vue` 大量使用），实测未出现，`plugin:vue/vue3-essential` 已带 browser 环境，不需要加 overrides。

装完 vitest 依赖后需重跑一次确认 `tests/` 目录也干净：用例里 `describe` / `it` / `expect` 都是从 `vitest` 显式 import 的，不依赖全局注入，预期不会触发 `no-undef`。
