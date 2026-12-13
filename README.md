<div align="center">
  <img src="public/visuals/empty-portfolio-dark.webp" alt="Aureo Wealth Management" width="100%" style="border-radius: 14px;" />

  <br /><br />

  <h1>aureo — Self-Hosted Wealth, Cashflow & Shariah Platform</h1>

  <p>
    <strong>Real-Time Portfolio Tracking · Monthly Cashflow Sankey · IBKR Flex & Open Banking · Multi-Country Tax & Islamic Finance</strong>
  </p>

  <a href="https://github.com/Younsko"><img src="https://img.shields.io/badge/Built_by-@Younsko-10b981?style=for-the-badge&logo=github&logoColor=white" alt="Younsko" /></a>
  <img src="https://img.shields.io/badge/Mode-100%25_Self--Hosted_%26_Private-0e1110?style=for-the-badge&logo=lock&logoColor=e6c27a" alt="Self-Hosted" />
  <img src="https://img.shields.io/badge/Data-Zero_Demo_%26_Live_Feeds-059669?style=for-the-badge&logo=lightning&logoColor=white" alt="Live Feeds" />
  <img src="https://img.shields.io/badge/Network-Tailscale_%2B_PWA_Ready-1f2937?style=for-the-badge&logo=tailscale&logoColor=white" alt="Tailscale PWA" />

  <br />

  <img src="https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Express-111827?style=for-the-badge&logo=express&logoColor=white" alt="Express" />
  <img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker" />
</div>

<img src="https://user-images.githubusercontent.com/73097560/115834477-dbab4500-a447-11eb-908a-139a6edaec5c.gif" width="100%" />

## 🎯 Vision & Engineering Principles

> **"Own your financial data. Zero SaaS paywalls, zero demo fluff, live market feeds, and transparent Shariah & multi-country tax rules — accessible privately from PC & phone over Tailscale."**

**Aureo** is a self-hosted personal wealth & budget operating system built to consolidate real brokerage accounts (**Interactive Brokers**, **Trade Republic**, **Fortuneo**, **BoursoBank**), banks (**Revolut** PSD2/CSV/OFX), **crypto exchanges & on-chain wallets**, and real estate into a single local `SQLite` database.

```mermaid
flowchart LR
    C["PC / Mobile PWA<br/>Obsidian & Botanical UI"] --> T["LAN / Tailscale HTTPS<br/>PIN Auth + Ctrl+K"]
    T --> S["Express API Server<br/>HMAC Secret Isolation"]
    S --> DB[("SQLite Store<br/>data/aureo.sqlite")]
    S --> F["Live Market & On-Chain<br/>Yahoo · CoinGecko · BTC/ETH/SOL"]
    S --> K["Automated Connectors<br/>IBKR Flex · Binance · Kraken · PSD2"]

    style C fill:#0e1110,stroke:#10b981,stroke-width:2px,color:#f4f6f5
    style T fill:#131715,stroke:#10b981,stroke-width:2px,color:#f4f6f5
    style S fill:#131715,stroke:#e6c27a,stroke-width:2px,color:#f4f6f5
    style DB fill:#0e1110,stroke:#e6c27a,stroke-width:2px,color:#e6c27a
    style F fill:#181e1b,stroke:#10b981,stroke-width:2px,color:#f4f6f5
    style K fill:#181e1b,stroke:#e6c27a,stroke-width:2px,color:#f4f6f5
```

- **Zero Demo Data:** Starts cleanly at `0 €` with guided 4-step onboarding and instant CSV/OFX/XML/API ingestion.
- **Server-Side Secret Isolation:** Exchange API secrets (`HMAC-SHA256` Binance, `HMAC-SHA512` Kraken), IBKR Flex tokens, and GoCardless PSD2 keys remain strictly in `SQLite` on the host — never returned unmasked to the browser.
- **Dual Interface (`Simple ↔ Expert`):** One-click topbar switch between a distraction-free overview and full institutional analytics (TWR/TRI, ETF Look-Through, Fee Drag, Expatriation Tax Engine).
- **Opt-In Islamic Finance Ecosystem:** Disabled by default for universal compatibility; activates full **AAOIFI / MSCI / FTSE / DJIM** screening, **`HIWS`** & Halal ETF catalog, live Gold/Silver **Zakat al-Mal**, and **Purification (*Tathir*)** on toggle.

<img src="https://user-images.githubusercontent.com/73097560/115834477-dbab4500-a447-11eb-908a-139a6edaec5c.gif" width="100%" />

## 🧠 Core Platform Capabilities

| Pillar | Capabilities | Implementation |
| :--- | :--- | :--- |
| **Wealth & Cashflow** | Gross / Net / Financial worth (`1J → TOUT`), Allocation donut & bars, Interactive **Sankey** cashflow (`Inflows → Categories → Savings`), `Recurring Rules`, CSV/OFX deduplication | [`SyntheseView.tsx`](src/components/SyntheseView.tsx), [`BudgetView.tsx`](src/components/BudgetView.tsx), [`csvImport.ts`](server/csvImport.ts) |
| **Automated Connectors** | **IBKR Flex Web Service** XML (positions, cash, trades, dividends), Read-Only **Binance** & **Kraken** APIs, **Open Banking PSD2** (GoCardless), On-Chain **BTC / ETH / SOL** + Yahoo/CoinGecko live refresh | [`ibkrFlex.ts`](server/connectors/ibkrFlex.ts), [`cryptoExchange.ts`](server/connectors/cryptoExchange.ts), [`openBanking.ts`](server/connectors/openBanking.ts) |
| **Analytics & Benchmarks** | ETF **Look-Through** (regions, sectors & overlap detection across `HIWS`, `CW8`, `SPUS`, etc.), Automatic **Health Check**, True **TWR** & **TRI (XIRR)** vs `HIWS.L` / `CW8.PA` / `ESE.PA`, 12M Dividend Calendar, 10y/20y Fee Drag, Criteria Allocator | [`lookthroughData.ts`](server/lookthroughData.ts), [`performance.ts`](server/performance.ts), [`OrdersBenchmarkSection.tsx`](src/components/OrdersBenchmarkSection.tsx) |
| **Opt-In Islamic Finance** | Configurable Shariah screening (`AAOIFI`, `MSCI`, `FTSE`, `DJIM`, `CUSTOM`), Halal ETF catalog (`HIWS`, `ISWD`, `ISUS`, `IGDA`, `SPUS`, `GOLD.PA`), Live Gold/Silver Nisab **Zakat al-Mal**, **Tathir** purification ledger | [`islamicData.ts`](server/islamicData.ts), [`IslamicView.tsx`](src/components/IslamicView.tsx) |
| **Multi-Country Tax & Academy** | 10-country tax engine (`FR`, `BE`, `CH`, `UK`, `AE`, `SA`, `CA`, `US`, `DE`, `MA`), 8 display currencies, Expatriation savings simulator, **Académie** (`PEA vs CTO`, `ACC vs DIST` live simulator, Ireland vs Lux WHT), `±2%` FIRE trajectories & HCSF `35%` loan calc | [`taxData.ts`](server/taxData.ts), [`AcademyView.tsx`](src/components/AcademyView.tsx), [`OutilsView.tsx`](src/components/OutilsView.tsx) |
| **PC & Mobile UX** | Two signature themes (**Obsidian & Emerald** Dark + **Alabaster & Botanical Sage** Light), **`Ctrl+K` Command Palette**, Mobile floating **⚡ Express Cashflow** numeric keypad, contextual `?` HelpTips, credibility badges (`Live` / `On-Chain` / `Manuel`) | [`CommandPalette.tsx`](src/components/CommandPalette.tsx), [`QuickCashflowFab.tsx`](src/components/QuickCashflowFab.tsx), [`aureo.css`](src/styles/aureo.css) |

<img src="https://user-images.githubusercontent.com/73097560/115834477-dbab4500-a447-11eb-908a-139a6edaec5c.gif" width="100%" />

## 📂 Repository Architecture

| Path | Purpose |
| :--- | :--- |
| [`server/`](server/) | Express REST API, `sql.js` atomic SQLite persistence (`data/aureo.sqlite`), market feeds, tax & Shariah engines, TWR/XIRR benchmark math |
| [`server/connectors/`](server/connectors/) | Decoupled IBKR Flex XML, Binance/Kraken HMAC, and GoCardless Open Banking PSD2 integrations |
| [`src/`](src/) | React 19 + TypeScript + Vite SPA with `Obsidian Emerald` & `Botanical Sage` themes, PWA metadata, and SVG charts/Sankey |
| [`shared/`](shared/) | Shared TypeScript contracts across client and server ([`shared/types.ts`](shared/types.ts)) |
| [`public/visuals/`](public/visuals/) | Light/dark editorial `.webp` studio visuals & PWA app icons (`aureo.ico`, `icon-192.png`) |
| [`server/tests/`](server/tests/) | Automated `node --test` suite covering CSV/OFX/IBKR XML parsers, HMAC signatures, XIRR, Shariah, Zakat, Tax & API endpoints |

<img src="https://user-images.githubusercontent.com/73097560/115834477-dbab4500-a447-11eb-908a-139a6edaec5c.gif" width="100%" />

## 🚀 Quickstart (Local · Tailscale · Docker)

### 💻 Local / Self-Hosted Server
```bash
npm install
npm run build
npm start
```
The server binds to `0.0.0.0:3000` and prints all detected endpoints (`localhost`, LAN Wi-Fi, **Tailscale IP**, and **MagicDNS**):
- **Desktop:** `http://localhost:3000` (use `Ctrl+K` to jump anywhere)
- **Mobile (iOS / Android PWA):** Open your Tailscale URL (or run `tailscale serve --bg 3000` for HTTPS) and tap **Add to Home Screen**.
- **Windows Shortcut & Auto-Start:** Launch quietly via [`launch-aureo.vbs`](launch-aureo.vbs) or register startup execution with [`install-autostart.ps1`](install-autostart.ps1).

### 🐳 Docker Compose
```bash
docker compose up -d --build
```
Persists all SQLite data in `./data`.

### 🧪 Verification Suite
```bash
npm run typecheck
npm test
npm run build
```

<img src="https://user-images.githubusercontent.com/73097560/115834477-dbab4500-a447-11eb-908a-139a6edaec5c.gif" width="100%" />

<div align="center">
  <sub>Maintained privately by <a href="https://github.com/Younsko"><strong>@Younsko</strong></a> • Aureo Self-Hosted Wealth Platform • Obsidian Emerald & Botanical Sage</sub>
</div>
