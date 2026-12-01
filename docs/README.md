# 前端文档索引

## 本仓库文档

| 文档 | 内容 |
|------|------|
| [`development.md`](development.md) | 环境搭建、代理与 env 变量、项目结构与页面清单、开发约定、新增页面 SOP、代码检查与测试 |
| [`deployment.md`](deployment.md) | 构建产物、nginx 反代配置、history 路由兜底、容器化与 CI 参考配置 |
| [`api_mapping.md`](api_mapping.md) | 接口 ↔ service ↔ 页面 对照表、欠账汇总 |
| [`../tests/README.md`](../tests/README.md) | 测试选型结论、分层策略、隔离约定 |
| [`../README.md`](../README.md) | 项目入口：项目介绍、特性、技术栈、快速开始、构建部署 |
| [`../CHANGELOG.md`](../CHANGELOG.md) | 对外变更公告（骨架） |

## 后端文档（接口契约唯一来源）

后端仓库位于 `../../intetool-backend`。本仓库不复制后端接口文档，只维护调用侧对照表。

下面的链接是同级目录的相对路径，前提是两仓库并排 checkout（当前 `~/workspace/` 下即如此）。仓库公开后若两者不再同级，这些链接需要改成后端仓库的绝对 URL，`README.md`、`CHANGELOG.md`、`api_mapping.md`、`deployment.md` 里都有同类引用，一并处理。

| 文档 | 内容 |
|------|------|
| [`docs/README.md`](../../intetool-backend/docs/README.md) | 全量接口速查表、通用约定（响应外壳 / 错误码 / 分页 / 鉴权） |
| [`docs/architecture.md`](../../intetool-backend/docs/architecture.md) | 后端五层架构、启动流程、横切机制 |
| [`docs/auth_api.md`](../../intetool-backend/docs/auth_api.md) | 登录认证、Token |
| [`docs/user_api.md`](../../intetool-backend/docs/user_api.md) | 用户 / 资料 / 密码 |
| [`docs/cloud_account_api.md`](../../intetool-backend/docs/cloud_account_api.md) | 云账号（AK/SK）管理 |
| [`docs/cloud_tool_api.md`](../../intetool-backend/docs/cloud_tool_api.md) | 地域列表、RAM 子用户、IP 定位与实例查询 |
| [`docs/cloud_monitor_api.md`](../../intetool-backend/docs/cloud_monitor_api.md) | 共享带宽包 / EIP 带宽排行（含 2026-11-21 路径更名说明） |
| [`docs/oper_group_api.md`](../../intetool-backend/docs/oper_group_api.md) | 运维组管理 |
| [`docs/remote_host_api.md`](../../intetool-backend/docs/remote_host_api.md) | SSH 凭证与远程 `/etc/hosts` 批量操作 |
| [`docs/email_forwarder_api.md`](../../intetool-backend/docs/email_forwarder_api.md) | 邮箱、转发 / 屏蔽规则、通知机器人 |
| [`docs/op_system_api.md`](../../intetool-backend/docs/op_system_api.md) | OP 资产系统查询、ping / DNS 拨测（规划剥离） |
| [`docs/system_api.md`](../../intetool-backend/docs/system_api.md) | `/health` 健康检查、Consul 配置热加载 |
| [`docs/development.md`](../../intetool-backend/docs/development.md) | 后端开发约定：新增模块五层 SOP、契约变更流程 |
| [`docs/deployment.md`](../../intetool-backend/docs/deployment.md) | 后端部署形态与生产注意事项 |

本目录只放随仓库发布的公开文档。
