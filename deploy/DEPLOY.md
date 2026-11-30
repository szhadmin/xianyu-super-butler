# 闲鱼超级管家 · 服务器部署说明

部署时间：2026-11-30
服务器：<your-server-ip>（Ubuntu 24.04 / 4C 3.7G）
域名：https://xianyu.shizhenhuang.cloud

## 结构

| 项目 | 路径 / 值 |
|---|---|
| 代码（构建上下文） | `/opt/xianyu-super-butler` |
| 镜像 | `xianyu-butler:1.0`（约 2.1GB） |
| Dockerfile | `/opt/xianyu-super-butler/Dockerfile.deploy` |
| 依赖锁 | `/opt/xianyu-super-butler/requirements.lock.txt` |
| 数据目录 | `/opt/xianyu-data/data` → 容器 `/app/data` |
| 日志目录 | `/opt/xianyu-data/logs` → 容器 `/app/logs` |
| 备份目录 | `/opt/xianyu-data/backups` → 容器 `/app/backups` |
| 容器名 | `xianyu-butler` |
| 监听 | `127.0.0.1:8080`（不对公网直接暴露） |
| 反代 | Caddy，`/etc/caddy/Caddyfile` 末尾，自动签发 Let's Encrypt 证书 |

## 资源限制

```
--memory=1280m --memory-swap=1280m   # 硬上限，禁用 swap
--cpus=1.5                           # 最多 1.5 核（共 4 核）
--pids-limit=2048                    # 防止 chromium 进程爆炸
--shm-size=256m
--log-opt max-size=20m --log-opt max-file=3   # 日志滚动，最多 60MB
```

实测空闲占用：约 272MiB / 1.25GiB（21%），CPU 0.15%。

## Playwright 浏览器

镜像内**不打包**浏览器（否则镜像 +1.4GB）。运行时只读挂载宿主机已有缓存：

```
-v /root/.cache/ms-playwright:/ms-playwright:ro
```

对应 playwright 1.65.2 / chromium-1255，与宿主机 `wxwb` 服务共用同一份。
**注意：如果哪天删了 `/root/.cache/ms-playwright`，容器里的 Playwright 功能会失效。**

DrissionPage 用的是镜像内 apt 装的 Debian chromium（`/usr/bin/chromium`，156），
与 Playwright 的 chromium 相互独立。

## 运维命令

```bash
# 状态
docker ps -a --filter name=xianyu-butler
docker stats --no-stream xianyu-butler

# 日志
docker logs -f --tail 100 xianyu-butler

# 重启
docker restart xianyu-butler

# 进容器
docker exec -it xianyu-butler bash

# 重建（改了代码之后）
cd /opt/xianyu-super-butler && docker build -f Dockerfile.deploy -t xianyu-butler:1.0 . \
  && docker rm -f xianyu-butler && bash /opt/xianyu-run.sh

# 备份数据库
cp /opt/xianyu-data/data/xianyu_data.db /opt/xianyu-data/backups/xianyu_$(date +%F).db
```

## 已知改动

- `requirements.lock.txt`：由本地已验证环境 freeze 得到，Playwright 固定 1.65.2
  （为了对上宿主机 chromium-1255 缓存），移除了可选的 `nuitka` 编译包。
- `.dockerignore` 追加了 `_pw_browsers/`，避免浏览器进镜像。
- 原 `docker-compose.yml` 未使用（它自带 nginx 占 80/443，会和 Caddy 冲突）。
