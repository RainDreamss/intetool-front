# InteTool 前端 · 多云运维工具系统 Web 端
InteTool 前端是 [intetool-backend](../intetool-backend) 后端的配套 Web 界面：Vue 3 单页应用，element-plus 侧边栏布局 + 路由直连页面组件，覆盖云账号管理、IP 定位、带宽排行、资产查询、远程主机 hosts 管理、邮件转发规则、运维组管理等运维工具。所有请求经 `src/services/` 封装层打到后端统一 `/api` 前缀。

> 仓库Fork源:gitee `inte-tool-master`，接口契约以后端仓库 `docs/` 为准。

## 技术栈
| 类别 | 选型 |
|------|------|
| 语言 / 框架 | JavaScript（无 TypeScript）+ Vue 3.2（Composition API、`<script setup>`） |
| 构建 | Vue CLI 5（webpack 5）+ Babel |
| UI 组件库 | element-plus 2.11 + `@element-plus/icons-vue` |
| 状态管理 | pinia 3（`src/stores/userStore.js`） |
| 路由 | vue-router 4（`createWebHistory`，静态路由表） |
| HTTP | axios 1.13（统一实例 `src/services/api.js`，带请求/响应拦截器） |
| 图表 | echarts 6 + vue-echarts 8 |
| 工具库 | xlsx / file-saver（表格导出）、pinyin-pro |
| 包管理 | npm（仓库带 `package-lock.json`，用 `npm ci` 安装） |
| 代码检查 | ESLint 7 + eslint-plugin-vue（`plugin:vue/vue3-essential`） |

Node.js 要求 ≥ 18，建议 20/22 LTS。本地实测环境 Node v22.23.4 + npm 10.9.9：`npm ci`（976 个包，19 秒）与 `npm run build`（30 秒）均已通过，`npm run lint` 无存量错误。正式固化版本（README / Dockerfile / CI 三处一致）待 `npm run serve` 一并验证后确定。

## 快速开始（本地开发）
```bash
cd intetool-front
npm ci                 # 按 package-lock.json 精确安装
npm run serve          # 开发服务器，默认 http://localhost:8080
```

开发态后端地址由 devServer 代理转发（`/api` 前缀），目标从环境变量 `DEV_PROXY_API` 读取，默认 `http://127.0.0.1:5000`，与下面的后端启动方式一致，开箱即用。需要指向别的地址时新建 `.env.development.local`（已 gitignore）覆盖，不要改 `vue.config.js`，详见 [`docs/development.md`](docs/development.md)。

后端需同时启动（另一终端）：
```bash
cd ../intetool-backend
~/workspace/.venv/bin/python run.py    # 默认 :5000
```

常用命令：
| 命令 | 作用 |
|------|------|
| `npm run serve` | 开发服务器（热更新） |
| `npm run build` | 生产构建，输出 `dist/` |
| `npm run lint` | ESLint 检查并自动修复 |

## 构建部署
```bash
npm run build          # 产物在 dist/，纯静态文件
```

`dist/` 由 nginx 托管，`/api` 反向代理到后端服务；单页应用需配 `try_files $uri $uri/ /index.html` 兜底 history 路由。配置样例与容器化方案见 [`docs/deployment.md`](docs/deployment.md)。

## 项目结构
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
│   ├── components/        # 页面级组件（路由直连）；email/ 为邮件监控的 Tab 子面板
│   ├── services/          # API 封装层：api.js（axios 实例）+ 9 个业务域文件
│   ├── stores/            # pinia store（用户态）
│   ├── utils/             # 通用工具（cookie 读写）
│   └── assets/            # 图片资源
├── docs/                  # 前端侧文档（索引：docs/README.md）
├── tests/                 # 测试（策略见 tests/README.md，框架待安装）
└── backup/                # 本地存档，gitignore，不入仓库
```

## 页面清单
| 路由 | 组件 | 功能 | 可见性 |
|------|------|------|--------|
| `/dashboard` | Dashboard.vue | 仪表盘（默认首页） | 全部 |
| `/shared-bandwidth` | SharedBandwidth.vue | 共享带宽包 / EIP 带宽排行 | 全部 |
| `/email-monitor` | EmailMonitor.vue | 邮箱、转发/屏蔽规则、通知机器人 | 全部 |
| `/op-query` | OPQuery.vue | OP 资产系统多维查询、ping/DNS 拨测（规划剥离） | 全部 |
| `/hosts-management` | HostsManagement.vue | 远程主机 SSH 凭证与 `/etc/hosts` 批量管理 | admin / oper |
| `/public-ip` | PublicIP.vue | 公网 IP 定位与实例查询 | admin / oper |
| `/ram-user-query` | RamUserQuery.vue | RAM 子用户批量查询 | admin / oper |
| `/cloud-monitor` | CloudMonitor.vue | 云监控（当前为 `el-empty` 占位） | admin / oper |
| `/password-generator` | PasswordGenerator.vue | 密码生成器 | admin / oper |
| `/user-profile` | UserProfile.vue | 个人信息（头像下拉进入） | 登录用户 |
| `/user-management` | UserManagement.vue | 用户管理 | admin / oper |
| `/cloud-account-management` | CloudAccountManagement.vue | 云账号 AK/SK 管理 | admin / oper |
| `/group-management` | GroupManagement.vue | 运维组管理 | admin / oper |

`components/index.vue` 为无引用的遗留样板，待清理。

上表 13 条路由即当前全部页面。前端 61 个接口调用与后端注册路由逐条比对零失配，对照表与已下线链路的说明见 [`docs/api_mapping.md`](docs/api_mapping.md)。

## 文档导航
| 文档 | 内容 |
|------|------|
| [`docs/README.md`](docs/README.md) | 前端文档索引 + 后端文档指引 |
| [`docs/development.md`](docs/development.md) | 环境搭建、开发约定、新增页面 SOP |
| [`docs/deployment.md`](docs/deployment.md) | 构建产物、nginx 配置、容器化与 CI 方案 |
| [`docs/api_mapping.md`](docs/api_mapping.md) | 接口 ↔ service ↔ 页面 对照表 |
| [`tests/README.md`](tests/README.md) | 测试选型结论与分层策略 |
| [`../intetool-backend/docs/README.md`](../intetool-backend/docs/README.md) | 后端全量接口速查表与通用约定（接口契约唯一来源） |
| [`CHANGELOG.md`](CHANGELOG.md) | 对外变更日志 |

## 变更日志
见 [CHANGELOG.md](CHANGELOG.md)。
