# InteTool 前端 · 多云运维工具系统 Web 端
InteTool 前端是 [intetool-backend](https://github.com/RainReam233/intetool-backend) 后端的配套 Web 界面：Vue 3 单页应用，element-plus 侧边栏布局 + 路由直连页面组件，覆盖云账号管理、云资源管理（资产清单 / 告警规则 / 覆盖扫描）、IP 定位、带宽排行、资产查询、远程主机 hosts 管理、邮件转发规则、运维组管理等运维工具。所有请求经 `src/services/` 封装层打到后端统一 `/api` 前缀。

> 仓库Fork源:gitee `inte-tool-master`，接口契约以后端仓库 `docs/` 为准。

[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)

## 特性
- 多云资源视图：云账号（AK/SK）管理、共享带宽包与 EIP 带宽排行、公网 IP 定位与实例查询、RAM 子用户批量查询
- 云资源管理：云资产清单同步与浏览、告警规则同步、云监控覆盖扫描（未配规则 / 疑似已覆盖）与 Excel 导出
- 远程主机运维：SSH 凭证托管，`/etc/hosts` 批量查看与改写
- 邮件转发：邮箱、转发规则、屏蔽规则与通知机器人的集中管理
- 资产查询：对接 OP 资产系统做多维查询，附带 ping / DNS 拨测
- 权限可见性：侧边栏菜单与路由按角色显隐，真实权限校验在后端
- 产物是纯静态文件，nginx 托管并反代 `/api`，运行期不依赖 Node

各页面支持的云厂商不完全相同，以后端能力边界为准，明细见 [`docs/api_mapping.md`](docs/api_mapping.md)。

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

Node.js 要求 ≥ 18，建议 20/22 LTS。

## 快速开始（本地开发）
```bash
cd intetool-front
npm ci                 # 按 package-lock.json 精确安装
npm run serve          # 开发服务器，默认 http://localhost:8080
```

前端不带 mock 数据，需同时启动后端（另一终端）：
```bash
cd path/to/intetool-backend
python run.py          # 默认 :5000，需先装好后端依赖
```

开发态后端地址由 devServer 代理转发（`/api` 前缀），目标从环境变量 `DEV_PROXY_API` 读取，默认 `http://127.0.0.1:5000`，与上面的后端启动方式一致，开箱即用。要指向别的地址，新建 `.env.development.local`（已 gitignore）覆盖，不要改 `vue.config.js`，详见 [`docs/development.md`](docs/development.md)。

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

`dist/` 由 nginx 托管，`/api` 反向代理到后端服务；单页应用需配 `try_files $uri $uri/ /index.html` 兜底 history 路由。

三种部署形态 —— 本机测试（systemd 托管 dev server）、单机 nginx、容器化 + CI —— 的配置样例与验证清单见 [`docs/deployment.md`](docs/deployment.md)。

## 文档导航
| 文档 | 内容 |
|------|------|
| [`docs/README.md`](docs/README.md) | 前端文档索引 + 后端文档指引 |
| [`docs/development.md`](docs/development.md) | 环境搭建、代理与 env 变量、项目结构与页面清单、开发约定、新增页面 SOP |
| [`docs/deployment.md`](docs/deployment.md) | 三种部署形态（本机测试 systemd / 单机 nginx / 容器化与 CI）、构建产物、验证清单 |
| [`docs/api_mapping.md`](docs/api_mapping.md) | 接口 ↔ service ↔ 页面 对照表 |
| [`tests/README.md`](tests/README.md) | 测试选型结论与分层策略 |
| [后端 `docs/README.md`](https://github.com/RainReam233/intetool-backend/blob/main/docs/README.md) | 后端全量接口速查表与通用约定（接口契约唯一来源） |
| [`CHANGELOG.md`](CHANGELOG.md) | 对外变更日志 |

## 变更日志

见 [CHANGELOG.md](CHANGELOG.md)。

## 许可证

本项目基于 Apache License 2.0 开源，详见 [LICENSE](LICENSE)。
