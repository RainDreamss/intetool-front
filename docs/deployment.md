# 构建与部署

> 开发态见 [`development.md`](development.md)。后端部署形态见 [后端 deployment.md](https://github.com/RainDreamss/intetool-backend/blob/main/docs/deployment.md)。

---

## 一、部署形态与共识

本文覆盖三种部署形态，职责与落地状态如下：

| 形态 | 用途 | 状态 | 章节 |
|---|---|---|---|
| 本机测试部署 | WSL 上用 systemd 托管 dev server，做联调与逐页回归 | 已在用 | 第二节 |
| 单机部署 | 一台机器上 nginx 托管 `dist/` 并反代 `/api`，不依赖 docker | 正式支持（提供用户选择），配置样例就绪 | 第三、四节 |
| 容器部署 | GitHub Actions 构建镜像推阿里云 ACR，部署端 compose 起服务 | 重点方向，规划中 | 第五、六节 |

三种形态共用第三节的构建产物与第七节的验证清单。

既有共识：

| 项 | 结论 |
|---|---|
| 生产落位 | crazysurface（4c8g），局域网内部「线上环境」，不对公网暴露 |
| 容器编排 | docker-compose：`backend`（gunicorn）+ `frontend`（nginx 托管 dist）+ `mysql` + `email-forwarder` |
| 镜像构建 | GitHub Actions 构建并推送阿里云 ACR（已开通，只用 ACR，不用 ghcr） |
| compose 归属 | 前端服务纳入后端仓库 `intetool-backend/docker-compose.yaml`，镜像从 ACR 拉取 |
| 开发机 | WSL 只做开发态，不装 docker，镜像一律 CI 构建 |
| 历史参考 | 根目录 `default` 为前公司宿主机 nginx 站点配置存档，仅作反代写法参考（见第四节末） |

容器化落地后为重点部署形态；单机部署作为用户选择长期正式支持。

---

## 二、本机测试部署（systemd）

开发态的 dev server 已包成 systemd 服务，给人和 agent 共用一个与会话无关的句柄：双方用同一组命令管控，进程不绑定任何一方的终端或 agent 会话（agent 用后台方式跑的话，进程会绑在那一轮工具调用上，人既看不见也控不了）。

unit 源文件在 `backup/local/intetool-front.service`（不入库：这是本机测试便利，不是交付形态），已安装到 `/etc/systemd/system/intetool-front.service`。

```bash
sudo systemctl start intetool-front               # 起
sudo systemctl stop intetool-front                # 停（共同开发期仅维护者统一操作）
systemctl status intetool-front                   # 状态 + 最近几行日志
journalctl -u intetool-front -f                   # 跟日志（webpack 编译进度与报错都在这）
systemctl show intetool-front -p MemoryCurrent    # 实时内存占用
```

浏览器访问 `http://localhost:8080`（`HOST=0.0.0.0`，Windows 侧浏览器经 WSL localhost 转发可直接访问，局域网设备也能用 IP 访问；只想本机访问就把 unit 里的 HOST 改 127.0.0.1）。

约定：

- 未 enable，不随 WSL 自启；共同开发期服务常驻，各会话不 stop，停止由维护者统一操作，避免误停他人正在使用的共享服务（与后端 `intetool.service` 同一约定，后端 2026-12-16 起调整）
- `start` 会通过 `Wants=intetool.service` + `After=` 顺带拉起后端，不必手动起两次；反向不成立，`stop` 前端不会停后端（联调时常常只想重启前端）。只用 curl 调接口时可单起后端：`sudo systemctl start intetool`
- 对后端是单向弱依赖：后端 unit 不存在时前端照样能起，只是所有 `/api` 请求 502
- `Restart=on-failure` + 120 秒内最多重启 3 次；动手前先 `status` 确认当前状态，别假设
- `MemoryMax=1800M` / `MemorySwapMax=512M`：把 webpack 内存爆掉的破坏范围限制在本服务内，不拖垮整个 WSL。实测稳定运行 `MemoryCurrent` 约 613MB，上限有充足余量；被 cgroup OOM 杀时 `journalctl` 里会有 memory limit 记录，此时要么先腾内存要么调高上限
- WSL 可用内存过低时 webpack 首次编译会失败，先腾内存，或调高 `C:\Users\<用户>\.wslconfig` 的 `memory=` 后 `wsl --shutdown` 重启 WSL
- 改 unit 的流程：改 `backup/local/intetool-front.service` → `sudo cp` 到 `/etc/systemd/system/` → `sudo systemctl daemon-reload` → `sudo systemctl restart intetool-front`

链路已验证通（2026-11-26）：服务起来后 `curl -i http://localhost:8080/api/me` 返回后端 401 JSON（`server: gunicorn`、带 `trace_id`），证明 devServer 代理 → gunicorn 全链路正常。逐页 UI 回归尚未做完，清单见 `TODO.md`。

---

## 三、构建产物

```bash
npm ci
npm run build          # 输出 dist/
```

`dist/` 是纯静态文件（`index.html` + `static/js|css|img|fonts`），无任何服务端运行时。构建期注入的变量在打包时已被替换为字面量，运行时改环境变量无效，需要换后端地址就得重新构建。

构建前必须确认：

- `.env` 中不含 `NODE_ENV`：Vue CLI 由 mode 推断，写死会让 `npm run build` 产出未压缩的非生产构建。首次构建后按第七节第 5 条实测产物是否压缩。
- `VUE_APP_BASE_API=/api`，生产走相对路径 + nginx 反代，不要写绝对后端地址。

---

## 四、nginx 托管

两个必须处理的点：

1. **history 路由兜底**：`src/router/index.js` 用 `createWebHistory`，直接访问 `/shared-bandwidth` 这类路径时 nginx 找不到对应文件，必须 `try_files` 回退到 `index.html`，否则刷新即 404。
2. **`/api` 反向代理**：前端只发相对路径，由 nginx 转发到后端容器。

compose 内的参考配置（前端镜像内 `/etc/nginx/conf.d/default.conf`）：

```nginx
server {
    listen 80;
    server_name _;

    root /usr/share/nginx/html;
    index index.html;

    # 静态资源长缓存：文件名带 hash，可放心 immutable
    location /static/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files $uri =404;
    }

    # 后端反代：指向 compose 内的 backend 服务名
    location /api/ {
        proxy_pass http://backend:5000;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;      # 云 API 调用较慢，前端 axios 超时为 60s
    }

    # history 路由兜底
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

注意 `proxy_pass http://backend:5000;` 结尾不带 `/`，`/api/xxx` 会原样透传为 `/api/xxx`，与后端蓝图 `url_prefix='/api/...'` 一致。加了尾斜杠反而会吃掉前缀。

### 只有 `/api` 一条代理

前端只与 InteTool 后端通信，生产 nginx 只需上面那一条 `location /api/`。若要接入其它后端服务，地址必须通过环境变量或 compose 的 `environment` 注入，不得写死在镜像里。

### 根目录 `default` 文件

仓库根目录的 `default` 是前公司宿主机 nginx 站点配置存档（Debian 默认模板 + 一段 `location /api/ { proxy_pass http://127.0.0.1:5000; }`），无敏感信息，仅作反代写法参考。Dockerfile 落地后用上面的容器内配置取代它，届时从仓库移除。

---

## 五、Dockerfile 规划

多阶段构建，未落地：

```dockerfile
# ---- build ----
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VUE_APP_BASE_API=/api
ENV VUE_APP_BASE_API=$VUE_APP_BASE_API
RUN npm run build

# ---- runtime ----
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
```

要点：

- 先只 COPY 两个 manifest 再 `npm ci`，让依赖层可缓存，改代码不重装依赖。
- Node 版本与 `docs/development.md`、CI workflow 三处保持一致，构建链路验证后固化（TODO 里预判 20 LTS，本地实测 22 亦可，以跑通为准）。
- 需要 `.dockerignore` 排除 `node_modules`、`dist`、`.git`、`backup/`、`TODO.md`、`docs/`，避免把本地存档打进构建上下文。
- `nginx.conf` 随镜像固化进仓库，不依赖外部挂载。

---

## 六、CI/CD 规划

GitHub Actions 单条流水线，未落地：

```
push / tag → npm ci → npm run lint（--no-fix）→ npm run build → docker build → 推阿里云 ACR
```

- 只推 ACR，凭据走 GitHub Actions secrets（`ACR_REGISTRY` / `ACR_USERNAME` / `ACR_PASSWORD`），不入仓库。
- 镜像 tag 建议 `git sha` + 语义化版本双标签，便于 crazysurface 上回滚。
- Actions 在国内网络下访问 npm registry 可能超时，需要时在 workflow 里配 npm 镜像源；构建机在 GitHub 侧，与开发机网络环境无关。
- 远端为 GitHub 公开仓库（RainDreamss/intetool-front）；gitee 原仓不再维护，fork 源已在 README 注明。

---

## 七、部署验证清单

镜像跑起来后按序确认：

1. `curl -I http://<host>/` 返回 200 且 `Content-Type: text/html`。
2. 浏览器直接访问 `http://<host>/shared-bandwidth` 并刷新，不出现 404（验证 `try_files` 兜底）。
3. `curl -i http://<host>/api/me` 返回后端的 401 JSON 响应外壳，而不是 nginx 的 404 或 502（验证反代连通且 `/api` 前缀未被吃掉）。后端 `/health` 挂在根路径不在 `/api` 下，用不上这条代理，需要健康检查就单独加一个 `location`。
4. 登录一次，确认 `Authorization` 头正常透传、退出后能重新弹出登录框。
5. 构建产物已确认压缩：`dist/js/app.*.js` 为 2 行、单行 25 万字符，源码注释未进产物，文件名带 content hash，`index.html` 引用的也是 hash 产物。`.env` 里原先误写的 `NODE_ENV=development` 已于 2026-11-24 移除并经此验证。
6. 生产构建不含 sourcemap：`productionSourceMap: false` 已于 2026-12-12 写入 `vue.config.js` 并实测验证（`find dist -name "*.map"` 为 0，dist 由 15MB 降至 3.1MB）。背景：sourcemap 可完整还原源码与注释，仓库公开后若把 `dist/` 一起发布等于把源码摊开；代价仅是生产环境报错堆栈为压缩后不可读，开发调试不受影响（dev server 有独立 sourcemap）。
