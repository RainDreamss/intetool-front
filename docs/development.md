# 开发约定与环境搭建

> 面向日常改动的 SOP。构建部署见 [`deployment.md`](deployment.md)，接口对照见 [`api_mapping.md`](api_mapping.md)。

---

## 一、环境搭建

### 路径红线

本项目必须位于 ext4 路径（当前 `~/workspace/intetool-front`）。严禁在 `/mnt/c`、OneDrive 目录下执行 `npm install`：跨文件系统 IO 极慢，且 `node_modules` 的符号链接与文件权限在 9p/drvfs 下行为不一致，会产出无法复现的依赖树。

### Node 与依赖

```bash
node -v          # 要求 ≥ 18，建议 20/22 LTS；本地实测 v22.23.4
npm -v           # 本地实测 10.9.9
cd ~/workspace/intetool-front
npm ci           # 按 package-lock.json 精确安装，优于 npm install
npm run serve    # http://localhost:8080
```

仓库带 `package-lock.json`，一律用 `npm ci` 装依赖，保证与 CI / Docker 构建一致。要新增依赖时用 `npm i <pkg>` / `npm i -D <pkg>`，让 npm 同步更新 lock，不要手改 `package.json` 而不更新 lock（会导致 `npm ci` 直接报 "not in sync" 失败）。

Node 版本正式固化后需同步三处：本文件、Dockerfile 与 CI workflow。

### 后端联动启动

前端不带 mock 数据，开发时需另起后端（另一个终端）：

```bash
cd ~/workspace/intetool-backend
~/workspace/.venv/bin/python run.py     # development 模式，监听 :5000
```

后端首次启动会自动建 SQLite 库表并初始化 admin，临时密码打印到控制台。

---

## 二、代理与环境变量

### 联调时请求怎么走到后端 5000 端口

不需要本地 nginx。开发态的转发由 webpack dev server 内置的代理承担，它就是原本地 nginx 的替代品：

```
浏览器
  │  GET http://localhost:8080/api/me     ← 只认 8080，同源，不触发 CORS
  ▼
webpack dev server（:8080，即 npm run serve）
  │  命中 /api 代理规则，按 DEV_PROXY_API 转发
  ▼
Flask 后端（127.0.0.1:5000，intetool.service）
     蓝图 url_prefix='/api'，收到 /api/me
```

浏览器全程只和 8080 说话，不知道 5000 的存在，因此不存在跨域问题，前端代码里也从不出现后端地址（`src/services/api.js` 的 `baseURL` 是相对路径 `/api`，取自 `VUE_APP_BASE_API`）。

三种场景用三套机制，不要混：

| 场景 | 谁做转发 | 配置在哪 |
|---|---|---|
| 开发（WSL 本机） | webpack dev server 代理 | `vue.config.js` + `DEV_PROXY_API` |
| 生产（容器） | nginx `location /api/` | 镜像内 `nginx.conf`，见 [`deployment.md`](deployment.md) |
| 绕过前端直接调后端 | 不转发 | `curl http://127.0.0.1:5000/api/...`，自己带 `Authorization: Bearer <token>` |

用 systemd 托管 dev server 时的起停命令、与后端 `intetool.service` 的联动方向、内存闸与 unit 文件位置，全部见 [`deployment.md`](deployment.md) 第二节，本文件不重复。unit 不随仓库发布。

验证链路是否通（后端已起的前提下）：

```bash
curl -i http://localhost:8080/api/me
```

返回后端的 401 JSON 响应外壳即为通；返回 502 说明后端没起或端口不对；返回 dev server 的 `index.html` 说明代理没命中（请求路径没走到 `/api`）。

### 代理配置

只有一条代理，目标从环境变量读取，`vue.config.js` 里不含任何环境地址：

| 前端前缀 | 重写为 | 环境变量 | 默认值 |
|---|---|---|---|
| `/api` | `api` | `DEV_PROXY_API` | `http://127.0.0.1:5000` |

若要接入 InteTool 之外的服务，先确认后端确实提供该能力，再走环境变量注入，不要把地址写进 `vue.config.js`。

改本机后端地址的正确做法：新建 `.env.development.local`（已被 gitignore）写入 `DEV_PROXY_API=http://你的地址:端口`，不要改 `vue.config.js` 或 `.env.development`。Vue CLI 在读取 `vue.config.js` 之前就已加载 `.env` 系列文件，所以配置里能直接读 `process.env`；`DEV_PROXY_API` 没有 `VUE_APP_` 前缀，只在 Node 侧（构建配置）可见，不会打进前端产物。**改完必须重启 dev server**（env 只在启动时读一次）：`sudo systemctl restart intetool-front`。

`pathRewrite` 沿用历史写法 `'^/api': 'api'`（替换目标无前导斜杠），看着像笔误但实网验证可用。改动前先跑通一次真实请求确认 http-proxy 的路径归一化行为，不要顺手「修正」后直接提交。

### 构建期变量：`.env`

| 文件 | 内容 | 是否入库 |
|---|---|---|
| `.env` | `VUE_APP_BASE_API=/api`，各模式共用；也是 `src/services/api.js` 的 axios `baseURL` | 是 |
| `.env.development` | `DEV_PROXY_API` 默认值，以及另两条代理的填写说明 | 是 |
| `.env.development.local` | 本机覆盖（真实后端地址等） | 否，gitignore |

Vue CLI 只把 `VUE_APP_*` 前缀的变量注入客户端代码，其他名字在 `src/` 里读不到。生产同样走相对路径 + nginx 反代，因此不需要 `.env.production`。

`.env` 里不要写 `NODE_ENV`：Vue CLI 由 mode 推断（`serve` → development，`build` → production），而 `.env` 在所有模式下都会被加载，写死 `NODE_ENV=development` 会让 `npm run build` 产出未压缩的非生产构建。

---

## 三、项目结构与页面清单

### 目录结构

```
intetool-front/
├── vue.config.js          # webpack / devServer 代理配置（代理目标读环境变量）
├── .env                   # VUE_APP_BASE_API=/api（构建期注入）
├── .env.development       # 开发态代理目标默认值（DEV_PROXY_API）
├── vitest.config.js       # 测试运行器配置（不参与 webpack 构建）
├── jsconfig.json          # 编辑器路径别名 @/* → src/*
├── public/                # index.html 模板与静态资源
├── src/
│   ├── main.js            # 应用入口：pinia / router / element-plus 装配
│   ├── App.vue            # 布局壳：侧边栏、权限菜单、登录弹窗、路由白名单
│   ├── router/index.js    # 静态路由表 + 页面标题守卫
│   ├── components/        # 页面级组件（路由直连）；email/ 与 cloud-resource/ 为邮件监控、云资源管理的 Tab 子面板
│   ├── services/          # API 封装层：api.js（axios 实例）+ 业务域文件
│   ├── stores/            # pinia store（用户态）
│   ├── utils/             # 通用工具（cookie / 时间格式化 datetime / 字段错误 formErrors / 任务轮询 taskPoll / 主题 theme / 图表配色 chartTheme）
│   └── assets/            # 图片资源
├── docs/                  # 前端侧文档（索引：docs/README.md）
└── tests/                 # 测试（策略见 tests/README.md）
```

### 页面清单

路由与页面组件一对一，权威来源是 `src/router/index.js`：

| 路由 | 组件 | 功能 | 可见性 |
|------|------|------|--------|
| `/dashboard` | Dashboard.vue | 仪表盘（默认首页） | 全部 |
| `/shared-bandwidth` | SharedBandwidth.vue | 共享带宽包 / EIP 带宽排行 | 全部 |
| `/email-monitor` | EmailMonitor.vue | 邮箱、转发/屏蔽规则、通知机器人 | 全部 |
| `/op-query` | OPQuery.vue | OP 资产系统多维查询、ping/DNS 拨测 | 全部 |
| `/hosts-management` | HostsManagement.vue | 远程主机 SSH 凭证与 `/etc/hosts` 批量管理 | admin / oper |
| `/public-ip` | PublicIP.vue | 公网 IP 定位与实例查询 | admin / oper |
| `/ram-user-query` | RamUserQuery.vue | RAM 子用户批量查询 | admin / oper |
| `/password-generator` | PasswordGenerator.vue | 密码生成器 | admin / oper |
| `/user-profile` | UserProfile.vue | 个人信息（头像下拉进入） | 登录用户 |
| `/user-management` | UserManagement.vue | 用户管理 | admin / oper |
| `/cloud-account-management` | CloudAccountManagement.vue | 云账号 AK/SK 管理 | admin / oper |
| `/group-management` | GroupManagement.vue | 运维组管理 | admin / oper |
| `/cloud-resources` | CloudResourceManagement.vue | 云资产清单、告警规则同步、云监控覆盖扫描与 Excel 导出 | 全部（写操作 admin/oper，配置管理 Tab 仅 admin） |

「可见性」只决定菜单与路由的 UI 显隐，真实权限校验在后端。各页面调用的接口见 [`api_mapping.md`](api_mapping.md)，新增页面的步骤见下一节之后的「五、新增页面 SOP」。

---

## 四、代码约定

### 组件

- 统一用 Composition API + `<script setup>`；存量文件里混有 Options API（如 `Dashboard.vue`），新写的一律 `<script setup>`。
- 页面级组件放 `src/components/`，一个路由一个文件，文件名用大驼峰并与路由 `name` 对应。仅被单个页面使用的子面板放同名子目录（现有 `components/email/`）。
- UI 一律用 element-plus，图标从 `@element-plus/icons-vue` 按需 import（全局注册见 `main.js`，图标未全局注册）。
- 样式写 `<style scoped>`；`App.vue` 的全局样式承载布局壳与折叠态菜单的穿透规则，改侧边栏前先读那一段注释。
- 单文件普遍偏大（两千行级），改前先通读结构；不要在不理解状态来源的情况下抽 composable。

### 接口调用

- 组件内不得 `import axios`，一律走 `src/services/*`。
- 新增业务域时新建 `src/services/fooApi.js`，`import request from './api'` 后导出方法集合，复用共享实例的拦截器；不要自建 axios 实例，也不要覆盖 `baseURL`。
- URL 写在 service 里，组件不拼路径、不读 `process.env`。
- 拦截器返回的是后端响应体本身（`{ code, message, data, trace_id }`，body 里没有 `status` 字段，HTTP 状态码只走响应行），组件里不要再 `.data` 一次。
- 401 / 403 / 5xx 的用户提示已在 `api.js` 统一处理，组件只需处理业务失败分支，不要重复弹窗；确实要自己处理时，在该请求的配置里传 `silent: true` 让拦截器静默。
- 后端契约有破坏性变更时，先查后端 `docs/*_api.md` 与后端 git log（subject 带 `[重要]` 的即破坏性变更）确认迁移动作；改完更新 [`api_mapping.md`](api_mapping.md)，并在 commit body 写明涉及页面。

### 状态与权限

- 用户态只在 `src/stores/userStore.js`（pinia），组件不要自己读 localStorage 拼装用户信息。
- token 双写：cookie `token` + localStorage `authToken`。会话清理有两处实现——401 过期走 `api.js` 内部的 `clearSession()`，用户主动退出走 `App.vue` 的 `handleLogout()`；`clearSession` 未导出，两处清理项等价但代码重复，改任一处都要同步另一处。
- 菜单显隐与路由白名单集中在 `App.vue`，`router/index.js` 的守卫只改 `document.title`，不做权限拦截。前端权限只是 UI 层，真实校验在后端。

---

## 五、新增页面 SOP

1. `src/components/Foo.vue`：写页面，`<script setup>` + element-plus。
2. `src/router/index.js`：顶部 `import Foo from '../components/Foo.vue'`，在 `routes` 中 404 兜底项之前插入 `{ path: '/foo', name: 'Foo', component: Foo, meta: { title: '页面名' } }`。
3. 需要进侧边栏则改 `src/App.vue`：加 `<el-menu-item>` 与图标 import、在 `getMenuIndexFromPath` 的映射表补一条、按角色往 `RESTRICTED_ALLOWED_PATHS` / `NORMAL_USER_ALLOWED_PATHS` 补白名单，并确认 `v-if` 的角色条件写对。
4. 接口调用新增或复用 `src/services/fooApi.js`。
5. 文档收尾：更新 [`api_mapping.md`](api_mapping.md) 对应段落、[`../README.md`](../README.md) 页面清单表；本次改动作为一次独立 commit 提交。
6. 测试：在 `tests/` 补冒烟用例（见 [`../tests/README.md`](../tests/README.md)）。

---

## 六、代码检查与测试

```bash
npm run lint                 # ESLint 检查并自动修复（src/ 与 tests/）
npx vue-cli-service lint --no-fix   # 只报不改，提交前自查用
```

规则集为 `plugin:vue/vue3-essential` + `eslint:recommended`，未加额外自定义规则；`npm run serve` 默认开启 `lintOnSave`，编译期错误会直接打在页面上。`plugin:vue/vue3-essential` 已带 browser 环境，大量使用 `document` / `window` / `localStorage` 的文件不会报 no-undef，无需在 `eslintConfig` 里补 `env`。

测试框架选定 vitest + @vue/test-utils，依赖尚未装入 `package.json`（避免与 `package-lock.json` 不同步导致 `npm ci` 失败）。安装命令与运行方式见 [`../tests/README.md`](../tests/README.md)。

---

## 七、视觉设计规范

设计语言的载体是 [`../src/styles/theme.css`](../src/styles/theme.css)（`--it-*` token 的唯一定义处，同文件同步覆盖 element-plus 的 `--el-*`）与 [`../src/utils/chartTheme.js`](../src/utils/chartTheme.js)（图表调色板）。新页面与改动遵循：

- 改品牌色 / 圆角 / 间距 / 阴影 / 字号只改 theme.css 一处；组件内禁止硬编码 hex（唯一例外是图表调色板，集中在 chartTheme.js，与 theme.css 同步改）
- 页面骨架：最外层 `.it-page`；页头标题加一句话说明用 `.it-page-header`；el-card 头部字样统一 `.it-card-title`；统计卡用 `.it-stat-row` / `.it-stat-card`；并排面板用 `.it-panel-row`。禁止 el-card 内再套 el-card
- 一张卡只承载一个功能块（查询区、表格、图表各占一卡）；间距用 token，不自造魔法数
- 图表统一 vue-echarts 加 `echarts/core` 按需注册（写法参考 Dashboard.vue 与 SharedBandwidth.vue），不全量 import echarts
- 图标从 `@element-plus/icons-vue` 按需 import；element-plus 已挂 zh-cn 语言包，自撰文案用简洁中文，不留英文
- 存量页面按 TODO 分批收敛（硬编码 hex、卡片头 `:deep` 覆盖、侧边栏 `!important`），不一次全仓 sweep
