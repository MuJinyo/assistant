# GitLab CI/CD 部署

## 配置位置

- `.gitlab-ci.yml` 负责全局阶段、Node/pnpm 环境和流水线入口。
- `ci/web.yml` 负责检查、构建并发布普通用户网站。
- `ci/admin.yml` 负责检查、构建并发布管理后台。
- `ci/frontend-base.yml` 保存两个前端子应用共用的静态文件发布模板。
- `ci/routing.yml` 在 Caddy 配置变化时更新域名和静态目录路由。
- `ci/backend.yml` 负责检查并发布 Node API。
- `docker/` 保存后端镜像和 Caddy 的配置。

根配置通过 `include` 同时加载各部分任务。`web`、`admin` 和后端根据变更路径分别运行，任何一个子应用都可以独立发布。

## 分支与目录

| 分支 | 环境 | 前端静态目录 | 后端 Compose 项目 |
| --- | --- | --- | --- |
| `develop` | development | `/opt/deploy/apps/zhushou/frontend/development/{web,admin}` | `zhushou-backend-development` |
| `staging` | staging | `/opt/deploy/apps/zhushou/frontend/staging/{web,admin}` | `zhushou-backend-staging` |
| `main` | production | `/srv/www/zhushou/frontend/production/{web,admin}` | Bun + `zhushou.service` |

Caddy 从各环境的 `web/` 目录提供用户页，从 `admin/` 目录提供 `/admin/` 管理页，并转发 `/api` 和语音 WebSocket。新生产入口是 `https://101.42.7.217`；旧域名 `https://app.mj.ihoey.com` 暂时仍指向旧服务器。staging 入口是 `https://stage.app.mj.ihoey.com`，development 入口是 `https://dev.app.mj.ihoey.com`。前端 API 使用同源相对路径。

development 和 staging 仍使用服务器上的 Caddy Compose 配置。production 使用新服务器的系统 Caddy；部署准备和首次发布见[生产环境 Bun 部署](production-bun.md)。

## GitLab 项目变量

在 **Settings > CI/CD > Variables** 添加以下受保护变量，环境范围选 `*`。这些值继续供 development 和 staging 使用；生产 job 会在脚本中切换到新服务器：

| 变量 | 值 |
| --- | --- |
| `DEPLOY_HOST` | `121.40.88.149` |
| `DEPLOY_USER` | `deploy` |
| `DEPLOY_ROOT` | `/opt/deploy/apps/zhushou` |
| `DEPLOY_ENV_ROOT` | `/opt/deploy/secrets/zhushou` |

部署私钥和已核验的 SSH 主机公钥保存在 **Settings > CI/CD > Secure Files**：

- `zhushou-gitlab-ci-key`：CI 专用 Ed25519 私钥。
- `zhushou-known-hosts`：服务器 SSH host key，使用 IP `121.40.88.149`。

部署任务通过 `CI_JOB_TOKEN` 下载 Secure Files，不会把私钥写入仓库或作业日志。`main` 已受保护；要启用 `develop` 和 `staging` 的部署，也要在 GitLab 中把这两个分支设为受保护分支。

## 服务器环境文件

development 和 staging 后端部署前，在旧服务器创建：

```text
/opt/deploy/secrets/zhushou/development.env
/opt/deploy/secrets/zhushou/staging.env
```

在文件中填写所需的模型、搜索和语音服务密钥，并限制权限：

```sh
chmod 600 /opt/deploy/secrets/zhushou/*.env
```

生产环境文件改为 `/srv/config/zhushou/production.env`，不会上传到 GitLab。详见[生产环境 Bun 部署](production-bun.md)。
