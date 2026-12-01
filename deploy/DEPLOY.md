# 自建部署说明（v3.3.0）

本仓库 fork 自 [23Star/xianyu-super-butler](https://github.com/23Star/xianyu-super-butler)，
在 v3.3.0 基线上重放了「AI 厂商配置通用化」补丁，并额外提供一份适合国内小机器的部署镜像。

## 一、本仓库相对上游的差异

| 文件 | 改动 |
|---|---|
| `app/db_manager.py` | 移除写死的厂商默认值（原 `DEFAULT_BASE_URL='https://ai.corleom.com/v1'`、`DEFAULT_MODEL='qwen-plus'`），建表/保存/异常兜底的默认值一并置空 |
| `app/reply_server.py` | `AIReplySettings` 默认值置空；新增 `POST /ai-models` |
| `app/ai_reply_engine.py` | `_is_dashscope_api` 改为只按 `base_url` 判断（含 `/apps/` 才走 DashScope 应用链路） |
| `frontend/components/Settings.tsx` | API 地址不再默认 dashscope；模型改为自由输入 + 「获取列表」按钮 |
| `frontend/components/AIReply.tsx` | 账号级不再预填中转站地址与 `qwen-plus` |
| `frontend/services/api.ts` | 新增 `fetchAIModels`，账号 AI 设置默认值置空 |
| `deploy/Dockerfile.deploy` | 自建部署镜像 |
| `static/` | 对应上述前端改动的构建产物 |

> 上游 v3.3.0 已原生具备：商品级发货规则（`delivery_rules` 的 `user_id/cookie_id/item_id`）、
> 推理模型 `max_tokens` 被思维链吃空的重试机制、模型名自由输入。
> 因此本 fork 不再携带 v2 时代那些补丁。

## 二、镜像

```bash
docker build -f deploy/Dockerfile.deploy -t xianyu-butler:3.3.0 .
```

与仓库根 `Dockerfile` 的差别：

1. **不做前端构建**。前端需先在构建前预构建到 `static/`：

   ```bash
   docker run --rm -v "$PWD":/work -w /work/frontend \
     -e npm_config_registry=https://registry.npmmirror.com node:20-alpine \
     sh -c 'npm config set registry https://registry.npmmirror.com && npm ci && npm run build'
   ```

2. **Debian 源换清华镜像**，国内 apt 快很多。
3. **Playwright 版本覆盖为 1.65.2**，目的是复用宿主机
   `/root/.cache/ms-playwright` 里已下好的 `chromium-1255`。
   构建时不下载浏览器（服务器出口带宽约 1Mbps，下 170MB 要 40 分钟）。
   运行时把该目录只读挂进容器：

   ```
   -v /root/.cache/ms-playwright:/ms-playwright:ro
   ```

   **依赖项**：删掉宿主机这个缓存，Playwright 相关功能（商品详情抓取、订单详情、滑块）会失效。
   若要改成自包含镜像，把 Dockerfile 里那行 `sed` 去掉，让镜像自己执行 `playwright install chromium`。
4. 装了系统 `chromium` 供 DrissionPage 滑块链路使用，`xvfb` 供有头模式使用
   （`entrypoint.sh` 会自动拉起 Xvfb）。

## 三、运行

```bash
/opt/xianyu-run-v33.sh
```

脚本内容（资源限制按 4C / 3.7G 的小机器设定）：

```
--memory=1400m --memory-swap=1400m   硬上限，禁 swap
--cpus=1.5                           最多 1.5 核
--pids-limit=2048                    防浏览器进程爆炸
--shm-size=256m
--log-opt max-size=20m max-file=3    日志最多占 60MB
-p 127.0.0.1:8080:8080               只绑回环，公网走反向代理
-v /opt/xianyu-data/data:/app/data
-v /opt/xianyu-data/logs:/app/logs
-v /opt/xianyu-data/backups:/app/backups
-v /root/.cache/ms-playwright:/ms-playwright:ro
```

反代用 Caddy（自动 HTTPS），站点块：

```
xianyu.example.com {
	encode gzip
	reverse_proxy 127.0.0.1:8080 {
		flush_interval -1
	}
}
```

## 四、数据库

- 位置：宿主 `/opt/xianyu-data/data/xianyu_data.db`（容器内 `DB_PATH` 默认 `data/xianyu_data.db`）
- v2 → v3.3 迁移实测：`db_version 1.5 → 1.7`，表 24 → 44，自动补齐
  `cards.delivery_template_*`、`cookies.nickname/avatar_url/bio/...`、
  `ai_reply_settings.context_*`、`orders.seller_note` 等列
- **AI 厂商配置保存在 `system_settings` 的 `ai_api_url` / `ai_model` / `ai_api_key`，迁移后原样保留**

升级前务必备份：

```bash
cp -a /opt/xianyu-data/data/xianyu_data.db \
      /opt/xianyu-data/backups/xianyu_before_upgrade_$(date +%Y%m%d-%H%M%S).db
```

### 从 v2 的 item_card_bindings 迁移到 v3.3 的商品级规则

v3.3 不再读旧的 `item_card_bindings` 表，需要把绑定转成 `delivery_rules`
（带 `cookie_id` + `item_id` 作用域）：

```sql
INSERT INTO delivery_rules
    (keyword, card_id, delivery_count, enabled, description, user_id, cookie_id, item_id)
SELECT b.item_title, b.card_id, b.delivery_count, 1, '由旧版商品绑定迁移', 1, b.cookie_id, b.item_id
FROM item_card_bindings b;
```

（`user_id` 填管理员 id，`keyword` 可随便给，v3.3 命中商品级规则时不依赖它。）

## 五、回滚

三层都留着：

1. 代码：`/opt/xianyu-super-butler`（旧版）与 `/opt/xianyu-super-butler-v33`（新版）并存
2. 镜像：旧镜像 `xianyu-butler:1.0` 未删除，`bash /opt/xianyu-run.sh` 即可切回
3. 数据：升级前的 DB 备份在 `/opt/xianyu-data/backups/`

git 侧旧基线打了标签：`pre-v3.3-fork`。

## 六、常用运维

```bash
docker logs -f --tail 100 xianyu-butler
docker restart xianyu-butler
docker stats --no-stream xianyu-butler
docker exec -it xianyu-butler bash
```
