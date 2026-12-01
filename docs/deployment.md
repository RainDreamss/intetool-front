# 构建与部署

> 开发态见 [`development.md`](development.md)。后端部署形态见 [`../../intetool-backend/docs/deployment.md`](../../intetool-backend/docs/deployment.md)。

---

## 一、部署共识

| 项 | 结论 |
|---|---|
| 生产落位 | crazysurface（4c8g），局域网内部「线上环境」，不对公网暴露 |
| 形态 | 容器化 docker-compose：`backend`（gunicorn）+ `frontend`（nginx 托管 dist）+ `mysql` + `email-forwarder` |
| 镜像构建 | GitHub Actions 构建并推送阿里云 ACR（已开通，只用 ACR，不用 ghcr） |
| compose 归属 | 前端服务纳入后端仓库 `intetool-backend/docker-compose.yaml`，镜像从 ACR 拉取 |
| 开发机 | WSL 只做开发态，不装 docker、不部署 nginx，镜像一律 CI 构建 |
| 裸机路线 | 废弃。flask debug 直跑 + 宿主机 nginx 的前公司形态不再维护 |

上述容器化条目均待实施。

---

## 二、构建产物

```bash
npm ci
npm run build          # 输出 dist/
```

`dist/` 是纯静态文件（`index.html` + `static/js|css|img|fonts`），无任何服务端运行时。构建期注入的变量在打包时已被替换为字面量，运行时改环境变量无效，需要换后端地址就得重新构建。

构建前必须确认：

- `.env` 中不含 `NODE_ENV`（原先误写的 `NODE_ENV=development` 已于 2026-11-24 移除）。首次构建后按第六节第 5 条实测产物是否压缩，确认修复生效。
- `VUE_APP_BASE_API=/api`，生产走相对路径 + nginx 反代，不要写绝对后端地址。

---

## 三、nginx 托管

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

前端只与 InteTool 后端通信，生产 nginx 只需上面那一条 `location /api/`。原先的 `/cdn-api`、`/bandwidth-special` 指向公司内部服务，已于 2026-11-24 随对应功能（CDN 查询页、共享带宽的腾讯云分支）一并移除，nginx 与 `vue.config.js` 中都不再有残留，背景见 [`api_mapping.md`](api_mapping.md) 第九节。将来若要接入其它后端服务，地址必须通过环境变量或 compose 的 `environment` 注入，不得写死在镜像里。

### 根目录 `default` 文件

仓库根目录的 `default` 是前公司宿主机 nginx 站点配置存档（Debian 默认模板 + 一段 `location /api/ { proxy_pass http://127.0.0.1:5000; }`），无敏感信息，仅作反代写法参考。Dockerfile 落地后用上面的容器内配置取代它，届时从仓库移除。

---

## 四、Dockerfile 规划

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

## 五、CI/CD 规划

GitHub Actions 单条流水线，未落地：

```
push / tag → npm ci → npm run lint（--no-fix）→ npm run build → docker build → 推阿里云 ACR
```

- 只推 ACR，凭据走 GitHub Actions secrets（`ACR_REGISTRY` / `ACR_USERNAME` / `ACR_PASSWORD`），不入仓库。
- 镜像 tag 建议 `git sha` + 语义化版本双标签，便于 crazysurface 上回滚。
- Actions 在国内网络下访问 npm registry 可能超时，需要时在 workflow 里配 npm 镜像源；构建机在 GitHub 侧，与开发机网络环境无关。
- 远端仓库选型（GitHub 公开 / 私有）待去公司化审核完成后再定，审核前不 push。gitee 原仓不再维护，迁移后在 README 注明。

---

## 六、部署验证清单

镜像跑起来后按序确认：

1. `curl -I http://<host>/` 返回 200 且 `Content-Type: text/html`。
2. 浏览器直接访问 `http://<host>/shared-bandwidth` 并刷新，不出现 404（验证 `try_files` 兜底）。
3. `curl -i http://<host>/api/me` 返回后端的 401 JSON 响应外壳，而不是 nginx 的 404 或 502（验证反代连通且 `/api` 前缀未被吃掉）。后端 `/health` 挂在根路径不在 `/api` 下，用不上这条代理，需要健康检查就单独加一个 `location`。
4. 登录一次，确认 `Authorization` 头正常透传、退出后能重新弹出登录框。
5. 构建产物已确认压缩：`dist/js/app.*.js` 为 2 行、单行 25 万字符，源码注释未进产物，文件名带 content hash，`index.html` 引用的也是 hash 产物。`.env` 里原先误写的 `NODE_ENV=development` 已于 2026-11-24 移除并经此验证。
6. 决定 `productionSourceMap`：Vue CLI 默认为 `true`，当前 `dist/js/*.map` 合计 12MB（实际交付资源仅 3.0MB）。sourcemap 会还原出完整源码与注释，仓库公开后若把 `dist/` 一起发布等于把源码摊开。建议在 `vue.config.js` 里设 `productionSourceMap: false`，或部署时不发布 `.map` 文件。
