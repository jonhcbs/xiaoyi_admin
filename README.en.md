# XiaoYi Video · API & Admin Console

<p align="center">
  <strong>XiaoYi Video API and Admin Management System</strong><br/>
  Account, membership, payment, release, and ops configuration for XiaoYi All-in-One Video Downloader<br/>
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

## ✨ Overview

This repository documents the **process flows and technical architecture** of the **XiaoYi Video API + Admin Console**. The system powers the desktop product **XiaoYi All-in-One Video Downloader** with:

- **Client API** — register / login, membership entitlements, device binding, usage metering, plan purchase, update checks, remote config
- **Admin console** — user & membership ops, plans & payment settings, client releases, site / mail / password policy, audit logs
- **Payment webhooks** — WeChat Pay and Alipay callbacks to settle orders and grant membership

| | |
|---|---|
| 🖥️ Product | XiaoYi All-in-One Video Downloader (Electron) |
| 🔌 API | `/api/client/**` clients · `/api/admin/**` admin · `/api/pay/notify/**` webhooks |
| 🎛️ Admin UI | Same-origin static SPA at `/admin/` |
| 📱 Account H5 | Lightweight pages under `/h5/` |
| 🗄 Data | MySQL (pool + auto schema / seed on boot) |

---

## 🧩 Features

### Client API
- 🔐 **Accounts** — email register / login, verification codes, password reset; configurable policy & site switches
- 👑 **Membership** — plan tier, expiry, device limits, trial policy; unified entitlement summary via `/me`
- 💻 **Devices** — bind on login; reject over-limit; self-service or admin unbind
- 📊 **Usage** — daily task counters for plan quotas
- 💳 **Payments** — WeChat / Alipay channels; create order → QR → async webhook → grant plan
- 📦 **Release & config** — installer URL / SHA256, FFmpeg download URLs, and other remote settings

### Admin console
- 📈 **Dashboard** — users, registrations today, active members, expiring soon, paid amount today
- 👤 **Users** — search, enable / disable, reset password, device CRUD
- 💎 **Membership ops** — plan CRUD, manual grant / cancel
- 💰 **Payment settings** — WeChat / Alipay channel toggles & merchant credentials, public notify base URL, order TTL
- 🧾 **Orders & audit** — payment order lookup, admin action audit trail
- ⚙️ **System settings** — site name, SMTP, password policy, trial policy, client version & config

### Engineering
- 🧱 **Single-origin deploy** — API + `/admin` + `/h5` served by one Node process
- 🛡️ **Dual-role auth** — separate secrets & TTL for user vs admin tokens
- ♻️ **Config in DB** — site / payment / mail / client settings without code redeploys
- 🧪 **API tests** — Node test runner covers core flows

---

## 🏗 Architecture

### Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js (native `http` + Fetch `Request`/`Response` adapter) |
| Language | TypeScript (`tsx` / `--experimental-strip-types`) |
| Database | MySQL 8 (`mysql2` pool) |
| Admin UI | React 19 + Ant Design 6 + Vite 7 |
| Security | scrypt password hashing · HMAC-signed tokens |
| Payments | WeChat Pay · Alipay |
| Consumer | Electron desktop app (separate project) |

### System diagram

```mermaid
flowchart TB
  subgraph Clients["Consumers"]
    Desktop["XiaoYi Downloader<br/>Electron Desktop"]
    AdminUI["Admin SPA<br/>/admin/"]
    H5["Account H5<br/>/h5/"]
  end

  subgraph Server["xiaoyi-server · Node.js"]
    Router["Unified router handle()"]
    ClientAPI["/api/client/**"]
    AdminAPI["/api/admin/**"]
    PayNotify["/api/pay/notify/**"]
    Static["Static assets<br/>admin · h5"]
    Router --> ClientAPI
    Router --> AdminAPI
    Router --> PayNotify
    Router --> Static
  end

  subgraph Data["Data"]
    MySQL[(MySQL<br/>users · memberships · orders · settings …)]
  end

  subgraph Third["Third parties"]
    WeChat["WeChat Pay"]
    Alipay["Alipay"]
    SMTP["SMTP"]
  end

  Desktop -->|Bearer User Token| ClientAPI
  AdminUI -->|Bearer Admin Token| AdminAPI
  H5 --> ClientAPI
  ClientAPI --> MySQL
  AdminAPI --> MySQL
  PayNotify --> MySQL
  ClientAPI --> WeChat
  ClientAPI --> Alipay
  PayNotify --> WeChat
  PayNotify --> Alipay
  ClientAPI --> SMTP
  AdminAPI --> SMTP
```

### Source layout

```text
xiaoyi_admin/
├── server/                 # API service (xiaoyi-server)
│   ├── src/
│   │   ├── index.ts        # HTTP entry
│   │   ├── app.ts          # Routes, business logic, auth, payments
│   │   ├── db.ts           # MySQL, schema, seeds, settings
│   │   ├── crypto.ts       # Password hash / token sign & verify
│   │   └── pay.ts          # WeChat / Alipay create & verify
│   ├── public/
│   │   ├── admin/          # Built admin SPA
│   │   └── h5/             # Account H5
│   ├── config.example.json
│   └── test/api.test.ts
├── admin/                  # Admin frontend (xiaoyi-admin)
│   ├── src/App.tsx         # Login + feature pages
│   └── vite.config.ts      # base=/admin/, outDir → server/public/admin
├── README.md
└── README.en.md
```

### Data model highlights

| Table | Role |
|---|---|
| `users` | Client users (email, password hash, status, `token_version`) |
| `admins` | Console operators |
| `devices` | Bound devices (login limit enforcement) |
| `plans` | Membership plans (price, devices, duration, lifetime flag) |
| `memberships` | Current plan per user (expiry, source) |
| `orders` | Payment orders (channel, QR, status, paid_at) |
| `usage_daily` | Daily usage counters |
| `settings` | JSON configs (site / mail / payment / client / config …) |
| `audit_logs` | Admin action audit |
| `verify_codes` / `reset_tokens` | Email codes & reset tokens |

---

## 🔄 Core workflows

### 1. Register → trial membership

```mermaid
sequenceDiagram
  participant App as Desktop
  participant API as /api/client
  participant DB as MySQL
  participant Mail as SMTP

  App->>API: POST /auth/send-code
  API->>DB: upsert verify_codes
  API->>Mail: send code
  App->>API: POST /auth/register
  API->>DB: insert users
  API->>DB: grantTrial / ensureFree → memberships
  API-->>App: registered
```

Notes:
1. Registration can be disabled via site settings; email verification is required when mail is enabled
2. Trial length comes from `settings.membership.trialDays` (default 7-day trial plan)
3. Without trial, user lands on `free`

### 2. Login & device binding

```mermaid
sequenceDiagram
  participant App as Desktop
  participant API as /api/client
  participant DB as MySQL

  App->>API: POST /auth/login {email, password, deviceId, …}
  API->>DB: verify user + password
  API->>DB: check known device / limit
  alt new device under limit
    API->>DB: UPSERT devices
  else over limit
    API-->>App: 403 device limit reached
  end
  API-->>App: accessToken + membership summary
```

Notes:
1. Token carries `role=user`, `sub`, `token_version`, `deviceId`
2. Password reset / disable bumps `token_version` and invalidates old tokens
3. Trial users may use `defaultDeviceLimit` instead of the plan default

### 3. Purchase membership (payment loop)

```mermaid
sequenceDiagram
  participant App as Desktop
  participant API as /api/client
  participant Pay as WeChat / Alipay
  participant Notify as /api/pay/notify
  participant DB as MySQL

  App->>API: POST /orders {plan, channel}
  API->>DB: price + create pending order
  API->>Pay: create payment (notifyUrl)
  Pay-->>API: QR payload
  API-->>App: orderId + qr + expireAt
  App->>App: show QR, poll GET /orders/:id
  Pay->>Notify: async callback + verify
  Notify->>DB: mark paid + grant membership
  App->>API: GET /orders/:id → paid
```

Notes:
1. Clients choose WeChat or Alipay per channel; each can be enabled and configured in admin
2. `notifyBaseUrl` must be publicly reachable or payment callbacks will fail
3. Valid pending orders for the same user / plan / channel reuse the QR; expired ones are rebuilt
4. Successful payment grants or extends membership according to plan duration

### 4. Admin operations flow

```mermaid
flowchart LR
  A[Admin login] --> B[Dashboard]
  B --> C[Users / devices]
  B --> D[Plans / manual grant]
  B --> E[Payment channels & secrets]
  B --> F[Client release & FFmpeg config]
  B --> G[Site / mail / password policy]
  C --> H[Audit logs]
  D --> H
  E --> H
  F --> H
  G --> H
```

Notes:
1. Admin tokens last ~12 hours and use a separate signing secret
2. Secrets are masked on read (`******` / `***`)
3. Sensitive actions write `audit_logs`

### 5. Desktop bootstrap sync

1. `GET /api/client/site` — site name, registration flags, password policy, mail availability
2. `GET /api/client/release` — latest version, download URL, SHA256, force-update flags
3. `GET /api/client/config` — remote tooling config (e.g. FFmpeg / FFprobe URLs)
4. If logged in, refresh `/api/client/me`; report `/api/client/usage` during download tasks

---

## 🛠 Quick start

### Requirements

- Node.js **18+** (20 LTS recommended)
- MySQL **8+**
- Package manager: npm

### Configuration

Copy `server/config.example.json` to `server/config.json`:

```json
{
  "port": 3780,
  "mysql": {
    "host": "127.0.0.1",
    "port": 3306,
    "user": "xiaoyi",
    "password": "your-db-password",
    "database": "xiaoyi"
  }
}
```

Env overrides: `PORT`, `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`.

### Start the API

```bash
cd server
npm install
npm start
# → http://127.0.0.1:3780
# Admin /admin/   API /api/   Account H5 /h5/
```

First boot creates tables and seeds data. Default admin:

| | |
|---|---|
| Username | `admin` |
| Password | `Admin@123456` |

> Change the admin password immediately in production, and configure real mail / payment / notify URLs.

### Develop the admin UI

```bash
cd admin
npm install
npm run dev
# → http://127.0.0.1:5180/admin/  (Vite proxies /api → :3780)
```

Build into the server static folder:

```bash
cd admin
npm run build
# output → server/public/admin
```

### Tests

```bash
cd server
npm test
```

---

## 🗺 API map

### Client `/api/client`

| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/site` `/config` `/release` `/plans` | Site / config / release / plans | No |
| GET | `/payments/methods` | Enabled payment methods | Yes |
| POST | `/auth/send-code` `/register` `/login` `/forgot` `/reset` | Account flows | No |
| GET | `/me` | Membership & usage summary | Yes |
| GET/DELETE | `/devices` `/devices/:id` | List / unbind devices | Yes |
| POST | `/usage` | Increment daily usage | Yes |
| POST/GET | `/orders` `/orders/:id` | Create / poll order | Yes |

### Admin `/api/admin`

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/login` | Admin login |
| GET | `/dashboard` | Ops metrics |
| GET/POST | `/users` · status / reset-password / device CRUD | User ops |
| CRUD | `/plans` · `/memberships/grant|cancel` | Plans & membership |
| GET | `/orders` `/audit` | Orders & audit |
| GET/PUT | `/settings/{site,mail,password_policy,membership,client,config,payment}` | System config |

### Payment webhooks

| Path | Purpose |
|---|---|
| `/api/pay/notify/**` | WeChat Pay / Alipay async notify (verify then grant membership) |

---

## 📦 Deployment

1. Provision MySQL and fill `server/config.json`
2. Run `npm run build` in `admin` so `server/public/admin` exists
3. Start `server` (`npm start` or process manager on `node start.cjs`)
4. Reverse-proxy public HTTPS to the service port (default `3780`)
5. Set payment `notifyBaseUrl` to the public HTTPS origin
6. Configure SMTP before enabling code-based register / password reset

Production checklist:

- [ ] Default admin password changed
- [ ] MySQL least-privilege account + backups
- [ ] Payment notify reachable and signature verification passing
- [ ] Client `release` download URL + SHA256 updated
- [ ] HTTPS / reverse proxy healthy (service allows CORS by default; prefer Nginx at the edge)

---

## 🎯 Design notes

1. **Single-origin process** — desktop, admin, H5, and payment callbacks share one Node service.
2. **Ops via settings** — plans, payments, releases, mail, and trial policy live in MySQL and are editable in admin.
3. **Central entitlements** — `summary(userId)` is the single source for plan, expiry, devices, and daily usage.
4. **Configurable payment channels** — WeChat Pay and Alipay can be enabled separately; merchant credentials and notify URL are editable in admin.
5. **Layered security** — separate token secrets; scrypt passwords; masked secret readback; audited admin actions.

---

## 📄 License

Private / Internal use. Do not redistribute without authorization.

---

<p align="center">
  XiaoYi Video API and Admin Management System · Assisted by
  <a href="https://github.com/cursoragent">Cursor Agent</a>
</p>
