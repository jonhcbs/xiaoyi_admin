# 小易视频 · API 与后台管理系统

<p align="center">
  <strong>小易视频 Api 和后台管理系统</strong><br/>
  为「小易全能视频下载器」提供账号、会员、支付、版本与运营配置能力<br/>
  Node.js · TypeScript · MySQL · React · Ant Design · Vite
</p>

<p align="center">
  <a href="./README.md">简体中文</a> · <a href="./README.en.md">English</a>
</p>

<p align="center">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-20+-339933?style=flat-square&logo=nodedotjs&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="MySQL" src="https://img.shields.io/badge/MySQL-8-4479A1?style=flat-square&logo=mysql&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" />
  <img alt="Ant Design" src="https://img.shields.io/badge/Ant%20Design-6-0170FE?style=flat-square&logo=antdesign&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite&logoColor=white" />
  <img alt="License" src="https://img.shields.io/badge/License-Private-lightgrey?style=flat-square" />
</p>

---

## ✨ 项目简介

本仓库文档描述 **小易视频 API + 管理后台** 的业务流程与技术架构。系统面向桌面客户端「小易全能视频下载器」，提供：

- **客户端 API**：注册 / 登录、会员权益、设备绑定、用量统计、套餐购买、版本检查、运行配置
- **管理后台**：用户与会员运营、套餐与支付配置、客户端发版、站点 / 邮件 / 密码策略、审计日志
- **支付回调**：对接 XorPay / V免签（VMQ），完成订单核销与会员开通

| 项 | 说明 |
|---|---|
| 🖥️ 产品 | 小易全能视频下载器（Electron 桌面端） |
| 🔌 API | `/api/client/**` 客户端 · `/api/admin/**` 管理端 · `/api/pay/notify/**` 支付回调 |
| 🎛️ 后台入口 | 同源静态资源 `/admin/`（React SPA） |
| 📱 账号页 | 轻量 H5 `/h5/`（登录、账号相关页） |
| 🗄 数据 | MySQL（连接池 + 启动自动建表 / 种子数据） |

---

## 🧩 功能特性

### 客户端 API
- 🔐 **账号体系**：邮箱注册 / 登录、验证码、找回密码；密码策略与站点开关可配置
- 👑 **会员权益**：套餐等级、到期时间、设备上限、试用策略；权益摘要统一由 `/me` 返回
- 💻 **设备管理**：登录绑定设备；超限拦截；用户自助解绑 / 后台强制解绑
- 📊 **用量上报**：按日累计任务次数，供套餐限额判定
- 💳 **在线支付**：微信 / 支付宝通道；创建订单 → 二维码 → 异步回调开通会员
- 📦 **版本与配置**：客户端更新包地址 / SHA256、FFmpeg 下载地址等远程配置

### 管理后台
- 📈 **仪表盘**：用户数、今日注册、有效会员、即将到期、今日成交额
- 👤 **用户管理**：搜索、启停账号、重置密码、设备列表增删改
- 💎 **会员运营**：套餐 CRUD、手工开通 / 取消会员
- 💰 **支付设置**：通道开关、XorPay / VMQ 凭证、回调公网地址、订单超时
- 🧾 **订单与审计**：支付订单查询、管理员操作审计
- ⚙️ **系统设置**：站点名、邮件 SMTP、密码策略、会员试用策略、客户端版本与配置

### 工程能力
- 🧱 **同源一体部署**：API + `/admin` + `/h5` 同一 Node 进程对外服务
- 🛡️ **双角色鉴权**：用户 Token / 管理员 Token 分离密钥与有效期
- ♻️ **配置热读**：站点、支付、邮件、客户端配置存 `settings` 表，无需改代码发版
- 🧪 **接口测试**：Node 原生 test runner 覆盖核心 API 流程

---

## 🏗 技术架构

### 技术栈

| 层级 | 技术 |
|---|---|
| 运行时 | Node.js（原生 `http` + Fetch `Request`/`Response` 适配） |
| 语言 | TypeScript（`tsx` / `--experimental-strip-types`） |
| 数据库 | MySQL 8（`mysql2` 连接池） |
| 管理前端 | React 19 + Ant Design 6 + Vite 7 |
| 安全 | scrypt 密码哈希 · HMAC 签名 Token |
| 支付 | XorPay · V免签（VMQ） |
| 客户端消费方 | Electron 桌面端（独立工程） |

### 整体架构

```mermaid
flowchart TB
  subgraph Clients["消费端"]
    Desktop["小易全能视频下载器<br/>Electron Desktop"]
    AdminUI["管理后台 SPA<br/>/admin/"]
    H5["账号 H5<br/>/h5/"]
  end

  subgraph Server["xiaoyi-server · Node.js"]
    Router["统一路由 handle()"]
    ClientAPI["/api/client/**"]
    AdminAPI["/api/admin/**"]
    PayNotify["/api/pay/notify/**"]
    Static["静态资源<br/>admin · h5"]
    Router --> ClientAPI
    Router --> AdminAPI
    Router --> PayNotify
    Router --> Static
  end

  subgraph Data["数据层"]
    MySQL[(MySQL<br/>users · memberships · orders · settings …)]
  end

  subgraph Third["第三方"]
    XorPay["XorPay"]
    VMQ["V免签 VMQ"]
    SMTP["邮件 SMTP"]
  end

  Desktop -->|Bearer User Token| ClientAPI
  AdminUI -->|Bearer Admin Token| AdminAPI
  H5 --> ClientAPI
  ClientAPI --> MySQL
  AdminAPI --> MySQL
  PayNotify --> MySQL
  ClientAPI --> XorPay
  ClientAPI --> VMQ
  PayNotify --> XorPay
  PayNotify --> VMQ
  ClientAPI --> SMTP
  AdminAPI --> SMTP
```

### 目录结构（源码工程）

```text
xiaoyi_admin/
├── server/                 # API 服务（xiaoyi-server）
│   ├── src/
│   │   ├── index.ts        # HTTP 入口，监听端口
│   │   ├── app.ts          # 路由、业务、鉴权、支付闭环
│   │   ├── db.ts           # MySQL、建表、种子数据、settings
│   │   ├── crypto.ts       # 密码哈希 / Token 签名校验
│   │   └── pay.ts          # XorPay / VMQ 下单与验签
│   ├── public/
│   │   ├── admin/          # 管理后台构建产物
│   │   └── h5/             # 账号相关 H5
│   ├── config.example.json
│   └── test/api.test.ts
├── admin/                  # 管理后台前端（xiaoyi-admin）
│   ├── src/App.tsx         # 登录 + 各业务页
│   └── vite.config.ts      # base=/admin/，产物输出到 server/public/admin
├── README.md
└── README.en.md
```

### 数据模型要点

| 表 | 职责 |
|---|---|
| `users` | 客户端用户（邮箱、密码哈希、状态、`token_version`） |
| `admins` | 后台管理员 |
| `devices` | 用户绑定设备（登录上限控制） |
| `plans` | 会员套餐（价格、设备数、时长、终身标记） |
| `memberships` | 用户当前会员（套餐、到期、来源） |
| `orders` | 支付订单（通道、二维码、状态、支付时间） |
| `usage_daily` | 每日用量 |
| `settings` | JSON 配置（site / mail / payment / client / config …） |
| `audit_logs` | 管理员操作审计 |
| `verify_codes` / `reset_tokens` | 邮箱验证码与重置令牌 |

---

## 🔄 核心业务流程

### 1. 用户注册 → 试用会员

```mermaid
sequenceDiagram
  participant App as 桌面端
  participant API as /api/client
  participant DB as MySQL
  participant Mail as SMTP

  App->>API: POST /auth/send-code
  API->>DB: 写入 verify_codes
  API->>Mail: 发送验证码
  App->>API: POST /auth/register
  API->>DB: 创建 users
  API->>DB: grantTrial / ensureFree → memberships
  API-->>App: 注册成功
```

要点：
1. 站点可关闭注册；邮件开启时可要求验证码
2. 试用天数来自 `settings.membership.trialDays`（默认 7 天体验套餐）
3. 无试用则落入 `free` 套餐

### 2. 登录与设备绑定

```mermaid
sequenceDiagram
  participant App as 桌面端
  participant API as /api/client
  participant DB as MySQL

  App->>API: POST /auth/login {email, password, deviceId, …}
  API->>DB: 校验用户状态与密码
  API->>DB: 检查设备是否已绑定 / 是否超限
  alt 新设备且未超限
    API->>DB: UPSERT devices
  else 超限
    API-->>App: 403 设备数量已达上限
  end
  API-->>App: accessToken + membership 摘要
```

要点：
1. Token 携带 `role=user`、`sub`、`token_version`、`deviceId`
2. 改密 / 停用账号会抬升 `token_version`，旧 Token 失效
3. 试用会员可走 `defaultDeviceLimit` 策略覆盖套餐默认设备数

### 3. 购买会员（支付闭环）

```mermaid
sequenceDiagram
  participant App as 桌面端
  participant API as /api/client
  participant Pay as XorPay / VMQ
  participant Notify as /api/pay/notify
  participant DB as MySQL

  App->>API: POST /orders {plan, channel}
  API->>DB: 计价并创建 pending 订单
  API->>Pay: 创建支付（带 notifyUrl）
  Pay-->>API: 二维码内容
  API-->>App: orderId + qr + expireAt
  App->>App: 展示收款码并轮询 GET /orders/:id
  Pay->>Notify: 异步回调验签
  Notify->>DB: 订单 paid + grant 会员
  App->>API: GET /orders/:id → paid
```

要点：
1. 微信 / 支付宝各自映射到启用的 provider（`xorpay` 或 `vmq`）
2. `notifyBaseUrl` 必须是公网可达地址，否则第三方拒单
3. 同用户同套餐同通道的有效 pending 订单可复用二维码，过期后作废重建
4. 支付成功按套餐时长叠加 / 切换会员，并写审计无关的业务落库

### 4. 管理后台运营流

```mermaid
flowchart LR
  A[管理员登录] --> B[仪表盘总览]
  B --> C[用户 / 设备]
  B --> D[套餐 / 手工开通]
  B --> E[支付通道与凭证]
  B --> F[客户端版本与 FFmpeg 配置]
  B --> G[站点 / 邮件 / 密码策略]
  C --> H[审计日志]
  D --> H
  E --> H
  F --> H
  G --> H
```

要点：
1. 管理员 Token 有效期约 12 小时，密钥与用户侧隔离
2. 敏感配置回显脱敏（支付密钥、邮件密码显示为 `******` / `***`）
3. 关键操作写入 `audit_logs`

### 5. 客户端启动同步

1. 拉取 `/api/client/site`（站点名、是否开放注册、密码策略、邮件是否可用）
2. 拉取 `/api/client/release`（最新版本、下载地址、SHA256、是否强更）
3. 拉取 `/api/client/config`（如 FFmpeg / FFprobe 远程地址）
4. 已登录则拉取 `/api/client/me` 刷新权益；下载任务过程中上报 `/api/client/usage`

---

## 🛠 快速开始

### 环境要求

- Node.js **18+**（推荐 20 LTS）
- MySQL **8+**
- 包管理器：npm

### 配置

复制 `server/config.example.json` 为 `server/config.json`：

```json
{
  "port": 3780,
  "mysql": {
    "host": "127.0.0.1",
    "port": 3306,
    "user": "xiaoyi",
    "password": "数据库密码",
    "database": "xiaoyi"
  }
}
```

也可用环境变量覆盖：`PORT`、`MYSQL_HOST`、`MYSQL_PORT`、`MYSQL_USER`、`MYSQL_PASSWORD`、`MYSQL_DATABASE`。

### 启动 API

```bash
cd server
npm install
npm start
# → http://127.0.0.1:3780
# 管理后台 /admin/   接口 /api/   账号页 /h5/
```

首次启动会自动建表并写入种子数据。默认管理员：

| 项 | 值 |
|---|---|
| 用户名 | `admin` |
| 初始密码 | `Admin@123456` |

> 生产环境请立即修改管理员密码，并配置真实邮件 / 支付 / 回调地址。

### 开发管理后台

```bash
cd admin
npm install
npm run dev
# → http://127.0.0.1:5180/admin/  （Vite 代理 /api → 3780）
```

构建并嵌入服务端静态目录：

```bash
cd admin
npm run build
# 产物输出到 server/public/admin
```

### 运行测试

```bash
cd server
npm test
```

---

## 🗺 主要 API 一览

### 客户端 `/api/client`

| 方法 | 路径 | 说明 | 鉴权 |
|---|---|---|---|
| GET | `/site` `/config` `/release` `/plans` | 站点 / 配置 / 版本 / 套餐 | 否 |
| GET | `/payments/methods` | 可用支付方式 | 是 |
| POST | `/auth/send-code` `/register` `/login` `/forgot` `/reset` | 账号流程 | 否 |
| GET | `/me` | 会员与用量摘要 | 是 |
| GET/DELETE | `/devices` `/devices/:id` | 设备列表 / 解绑 | 是 |
| POST | `/usage` | 用量 +1 | 是 |
| POST/GET | `/orders` `/orders/:id` | 下单 / 查单 | 是 |

### 管理端 `/api/admin`

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/auth/login` | 管理员登录 |
| GET | `/dashboard` | 运营指标 |
| GET/POST | `/users` · 用户状态 / 重置密码 / 设备 CRUD | 用户运营 |
| CRUD | `/plans` · `/memberships/grant|cancel` | 套餐与会员 |
| GET | `/orders` `/audit` | 订单与审计 |
| GET/PUT | `/settings/{site,mail,password_policy,membership,client,config,payment}` | 系统配置 |

### 支付回调

| 路径 | 说明 |
|---|---|
| `POST /api/pay/notify/xorpay` | XorPay 异步通知 |
| `GET|POST /api/pay/notify/vmq` | V免签异步通知 |

---

## 📦 部署说明

1. 准备 MySQL，填写 `server/config.json`
2. `admin` 执行 `npm run build`，确保 `server/public/admin` 有产物
3. `server` 执行 `npm start`（或用进程管理器托管 `node start.cjs`）
4. 反向代理将公网 HTTPS 域名转到服务端口（默认 `3780`）
5. 后台「支付设置」填写 `notifyBaseUrl` 为公网 HTTPS 根地址
6. 配置邮件 SMTP 后，再开启验证码注册 / 找回密码

建议生产检查清单：

- [ ] 已修改默认管理员密码
- [ ] MySQL 账号最小权限、定期备份
- [ ] 支付回调可达且验签通过
- [ ] 客户端 `release` 的下载地址与 SHA256 已更新
- [ ] CORS / HTTPS 证书正常（服务已默认允许跨域，仍建议前置 Nginx 收口）

---

## 🎯 架构实现要点

1. **单进程同源**：桌面端、管理后台、H5、支付回调共用一个 Node 服务，降低部署面。
2. **配置驱动运营**：套餐、支付、发版、邮件、试用策略全部进库，后台可改，客户端热读。
3. **权益中心化**：`summary(userId)` 统一计算计划、到期、设备占用与今日用量，避免多端口径不一致。
4. **支付可插拔**：通道（微信 / 支付宝）与 provider（XorPay / VMQ）解耦，后台可切换。
5. **安全分层**：用户 / 管理员 Token 分密钥；密码 scrypt；敏感字段回显脱敏；关键后台动作写审计。

---

## 📄 License

Private / Internal use. 未开源授权前请勿公开分发。

---

<p align="center">
  小易视频 Api 和后台管理系统 · Assisted by
  <a href="https://github.com/cursoragent">Cursor Agent</a>
</p>
