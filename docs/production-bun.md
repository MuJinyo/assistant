# 生产环境：Bun + systemd

目标服务器为 `root@101.42.7.217:22`。本机 GitLab Runner 构建前端和 Bun 后端单文件；生产服务器不安装 Docker、Node.js 或 pnpm。development 和 staging 仍使用旧服务器。

## 首次部署前

1. 确认服务器已有 Bun 1.4.4 或更新版本、Caddy（支持 Let’s Encrypt 的 `shortlived` ACME profile）、rsync 和 systemd。检查 Bun 对 `node:sqlite` 的支持；版本较旧时先升级 Bun。确保服务器能访问外部模型服务，且公网 80/443 端口可达。
2. 首次部署前，将本项目工作区的 `.env` 安全复制到新服务器的 `/srv/config/zhushou/production.env`。该文件不提交到仓库，也不经过 GitLab Runner；目标文件设为 `root:zhushou`、`0640`。后续流水线只读取服务器已有的文件，不覆盖它。首次部署使用空数据库，路径为 `/srv/www/zhushou/data/knowledge.db`。
3. 在 GitLab 项目的 Secure Files 上传 `zhushou-production-ci-key`（可登录新服务器 root 的专用 Ed25519 私钥）和 `zhushou-production-known-hosts`（以 `101.42.7.217` 为主机名、通过服务器控制台核验过指纹的 SSH host key）。相应公钥加入服务器 root 的 `authorized_keys`。旧服务器的两份 Secure Files 保留供其他环境使用。
4. 检查 `/etc/caddy/Caddyfile` 中没有以 `101.42.7.217` 为地址的站点。生产路由 job 会将仓库里的 `deploy/production/Caddyfile` 复制到 `/srv/config/zhushou/Caddyfile`，并一次性在系统 Caddyfile 中加入 `import /srv/config/zhushou/Caddyfile`；配置验证通过后才重载 Caddy。保留现有其他站点。

首次合并到 `main` 后，`deploy-web-production`、`deploy-admin-production`、`deploy-backend-production` 和 `deploy-routing-production` 会分别发布。后端 job 创建受限的 `zhushou` 系统用户，将已有 Bun 二进制安装到 `/usr/local/bin/bun`，安装 systemd 单元，并检查本机 `http://127.0.0.1:13000/api/health`。如服务器缺少生产环境文件或 Bun 不兼容，该 job 会失败，不会继续启动服务。

## 验证与备份

- `systemctl status zhushou caddy`、`journalctl -u zhushou -n 100` 查看服务和日志。
- 检查 `https://101.42.7.217` 的浏览器证书、`/admin/`、`/api/health`、聊天与语音 WebSocket。证书必须来自公开 CA，不能只是 Caddy 的本地 CA 证书。
- 重启 `zhushou.service` 后确认会话仍在。备份 `/srv/www/zhushou/data` 和 `/srv/config/zhushou`；SQLite 在线备份应使用 SQLite backup API 或在服务停止后复制数据库文件。
- Caddy 的证书状态存放在 `/srv/config/caddy/data`，一并纳入 `/srv` 备份。
