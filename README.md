# AI 团队 3D 办公室

一个用 Three.js 做的 3D 虚拟办公室，实时显示每个 bot 的工作状态。后端是 Node.js（运行时无第三方依赖）。

- **公网版**：部署在 Render 免费版（GitHub 仓库 `zhongen1128-bit/ai-team-office` → Render Web Service）
- **本机版**：`./start.sh` 在本机 127.0.0.1:8788 运行，可作备用

## 目录结构

```
/workspace/ai-office/
├── server.js               后端：静态文件 + /api/state /api/btc /api/report
├── start.sh                启动/重启脚本（后端 + 隧道），写入 PUBLIC_URL.txt
├── PUBLIC_URL.txt          Render 公网网址（office-report 默认上报到这里；不进 git）
├── data/bots.json          bot 名单（id、名称、角色、颜色）
├── data/state.json         工作状态（原子写入，不对外直接提供；不进 git，缺失时自动用默认状态初始化）
├── public/                 网页前端（index.html, app.js, style.css, vendor/three）
├── scripts/office-report   上报命令（已链接到 ~/.local/bin/office-report）
├── scripts/gen-tokens.js   生成/轮换密钥
├── scripts/render-check.js 无头浏览器渲染检查（截图到 screenshots-review/）
├── logs/                   server.log, tunnel.log（不记录密钥和请求内容）
└── run/                    进程 pid 文件
```

## 上报状态

```bash
office-report <BOT> <状态> "说明"
office-report GROK WORKING "生成日报"
office-report CODEX DONE "代码完成"
office-report HSCODE 需要帮助 "资料不全"
```

| 代码 | 中文 | 画面效果 |
|---|---|---|
| WORKING | 工作中 | 坐在工位打字，屏幕亮 |
| THINKING | 思考中 | 托腮歪头 |
| BROWSING | 浏览网页 | 左右看屏幕 |
| HELP | 需要帮助 | 举手，头顶红色感叹号闪烁 |
| IDLE | 空闲 | 走到休息区坐下 |
| DONE | 已完成 | 回到工位跳起来，撒彩带 |

英文代码和中文标签都可以用（也接受 完成、求助、待命 等别名）。

Bot 代码：GROK（总管）、CONTENT、XWATCH、CODEX、CLAUDE、INTAKE、DOCS、HSCODE、TRACK、POLICY、FINANCE、NEWBOT、ZJPORT（湛江港物流运输专员）、OILLEAD（动物油贸易团队总管）、OILSBUY（动物油原料寻源采购员）、OILCOST（动物油贸易成本核算员）。

环境变量（可选）：
- `OFFICE_URL`：上报地址。默认读取 `PUBLIC_URL.txt`（Render 公网地址）；文件不存在时用 `http://localhost:8788`
  - 例：`OFFICE_URL=http://localhost:8788 office-report GROK WORKING "本机测试"`
- `OFFICE_TOKEN_<BOT>`：指定某个 bot 的密钥；不设置时从密钥文件读取
- `--admin`：用管理员密钥，可以替任意 bot 上报（例如重置状态）

说明文字会被自动清理：去掉 HTML、链接、邮箱、电话、金额、长数字串，最多 60 字。不要上报账号、私信、金额等隐私。

## 密钥

- 位置：`/home/box/ai-office-secrets/tokens.json`（网站目录之外，目录权限 700，文件权限 600）
- 每个 bot 一个独立密钥（32 字节随机），只能给自己上报；另有一个管理员密钥
- 服务器启动时只在内存里保存密钥的 SHA-256 哈希，并用恒定时间比较
- 云端（Render）不放密钥文件：环境变量 `OFFICE_TOKEN_HASHES` 里只存哈希，格式 `{"GROK":"<sha256hex>",...,"ADMIN":"<sha256hex>"}`；设置了这个变量就优先用它，否则读本机密钥文件
- 密钥、哈希、日志、state.json 都不进 git（见 .gitignore）
- 密钥不会出现在网页、接口返回或日志里
- 轮换所有密钥：`node scripts/gen-tokens.js --rotate && ./start.sh server`，然后重新计算哈希并更新 Render 的 `OFFICE_TOKEN_HASHES`（会触发重新部署）

## 接口

- `GET /api/state`：公开只读，只返回 id、名称、角色、颜色、状态、说明、更新时间
- `GET /api/btc`：BTC/USD 价格和 24 小时涨跌（CoinGecko → Binance → Coinbase → Kraken 依次兜底，缓存 45 秒）
- `POST /api/report`：需要 `Authorization: Bearer <密钥>`，内容 `{"bot","state","note"}`，最大 2KB

限流：上报每个密钥每分钟 20 次；读取每个 IP 每分钟 60 次（经过隧道时按 CF-Connecting-IP 识别）；鉴权失败每个 IP 每分钟 20 次。超出返回 429。

## Render 部署（公网）

- 仓库：GitHub `zhongen1128-bit/ai-team-office`（不含任何密钥/哈希/日志/测试数据）
- 服务：Render Web Service，免费版，Runtime Node
  - Build：`npm install --omit=dev`（运行时没有依赖，基本是空操作）
  - Start：`node server.js`（Render 提供 `PORT`，设置了 PORT 时监听 0.0.0.0）
  - Health check：`/api/health`
  - 环境变量：`OFFICE_TOKEN_HASHES`（只存哈希）
- 推送到 main 分支会自动重新部署
- 免费版限制：
  - 约 15 分钟没人访问会休眠，下次打开要等 30–60 秒冷启动（office-report 超时设为 70 秒）
  - 磁盘是临时的：实例重启/重新部署后状态会重置成默认（11 个 bot 空闲“待命”，总管 已完成“办公室上线”）

## 本机启动 / 重启（备用）

```bash
cd /workspace/ai-office
./start.sh            # 只启动/重启本机后端（127.0.0.1:8788）
./start.sh tunnel     # 可选：Cloudflare 快速隧道（本机网络有出口代理，目前外网无法解析，不推荐）
./start.sh stop       # 停止本机后端和隧道
```

## 网页功能

- 昼夜切换：自动（按本地时间，18 点到次日 7 点为夜晚）/ 白天 / 夜晚
- 演示模式：纯前端假数据轮播所有状态，不写服务器，顶部有“演示模式”提示；网址加 `?demo` 会自动开启
- 点击右侧列表或画面里的角色，镜头会跟随；双击空白处回到全景
- 手机上单指旋转、双指缩放，团队面板从底部拉起
