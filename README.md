<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
  <img src="docs/images/logo-light.svg" alt="ورق (Waraq)" width="190">
</picture>

### The store, the books and the customers of a small business, in one app

Waraq (ورق, "paper") is an Arabic-first SaaS for online sellers.<br>
One order updates the stock, the accounts and the customer's file by itself.

![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-15171c?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-1b3fd8?logo=typescript&logoColor=white)
![PostgreSQL 16+](https://img.shields.io/badge/PostgreSQL-16%2B-15171c?logo=postgresql&logoColor=white)
![Status: pre-launch](https://img.shields.io/badge/status-pre--launch-ffe25a)

[Features](#features) · [Quick start](#quick-start) · [Development](#development) · [Testing](#testing) · [Architecture](#architecture) · [Security](#security) · [Documentation](#documentation)

<img src="docs/images/home.webp" alt="The Waraq home page" width="100%">

</div>

## Why Waraq

A small online seller usually keeps orders in a chat app, stock in a notebook and money in a spreadsheet. The real profit, and the cash still held by the courier, are hard to know. Waraq keeps all of it in one database, so there is nothing to sync and nothing to enter twice.

## Features

| Area | What it does |
|---|---|
| **Online store** | 12 templates that each sell in their own way, in Arabic and English, built for phones first. Discount codes, automatic offers, reviews from real buyers, order tracking, custom domain |
| **Design studio** | 29 drag and drop elements, colours, 22 fonts, undo and older versions. No code needed |
| **Sales pages** | 6 layouts for ads, with quantity offers, add-ons and A/B comparison |
| **Orders** | A drag and drop board, bulk actions, shipping slips, courier companies and courier cash |
| **Stock and buying** | Product options, average cost, purchases, suppliers, barcode labels |
| **Accounting** | Double-entry books that write themselves, tax, invoices, quotes, expenses, salaries, profit reports |
| **Customers** | History, groups, deals, follow-ups, store credit, abandoned baskets, a warning about buyers who refused deliveries |
| **Point of sale** | A counter page on the same stock that keeps working without internet |
| **Team** | Five roles, two-step login and an activity log that cannot be edited |

Integrations: PayTabs (cards), JoFotara (Jordan e-invoicing), WhatsApp, Meta, TikTok and Snapchat. They are built and tested against simulated responses, and have not been used with live accounts yet.

### Stores

Each template follows how its trade sells. Sweets are picked piece by piece, furniture is tapped inside a room, and shoes fill the screen one at a time.

<img src="docs/images/stores.webp" alt="Six store templates on a phone: sweets, furniture, coffee, shoes, groceries and skin care" width="100%">

### Control panel

| Orders board | Design studio |
|---|---|
| <img src="public/demo/shots/j-board.webp" alt="Orders board"> | <img src="public/demo/shots/j-studio.webp" alt="Design studio"> |
| **Reports** | **Courier cash** |
| <img src="public/demo/shots/j-reports.webp" alt="Reports"> | <img src="public/demo/shots/j-settle.webp" alt="Courier cash"> |

## Quick start

You need [Docker](https://docs.docker.com/get-docker/).

```bash
git clone https://github.com/MarshalLabs/waraq.git
cd waraq
docker compose up --build
```

| Page | Address |
|---|---|
| Website | http://localhost:4000 |
| Control panel | http://localhost:4000/login |
| Sample store | http://localhost:4000/s/maktabti |
| Sample sales page | http://localhost:4000/s/maktabti/f/akl |

Log in with `demo@maktabti.example` and `kahwa-sabah-1984`. All names, orders and numbers in the demo are invented.

<details>
<summary>The other 11 sample stores</summary>

Replace `maktabti` in the store address with `layl`, `rukn`, `bunn`, `dahab`, `khudra`, `jumla`, `haraka`, `zayy`, `hala`, `subh` or `jihaz`.

</details>

Stop with `Ctrl+C`. To start again from zero, run `docker compose down -v`, which deletes the trial data.

> [!WARNING]
> The passwords in `docker-compose.yml` are for a local trial only. For a real server, follow [Going live](docs/going-live.md).

## Development

You need Node.js 22+ and PostgreSQL 16+.

```bash
npm ci
sudo -u postgres env OWNER_PW=dev APP_PW=dev AUTH_PW=dev DB=kolshi bash scripts/create-db.sh
cp .env.example .env
```

In `.env`, set the three database passwords to `dev`, and set `APP_SECRET` to the output of `openssl rand -base64 32`. Then:

```bash
npm run migrate
npm run seed
npm run dev
```

| Command | Purpose |
|---|---|
| `npm run dev` | Start the app and restart it on changes |
| `npm start` | Start the app |
| `npm run migrate` | Apply database changes |
| `npm run seed` | Add the sample stores |
| `npm run typecheck` | Check types |
| `npm run reset-password` | Reset one person's password from the server |
| `npm run plans` | List and answer plan payment requests |

Every setting is explained in [`.env.example`](.env.example).

## Testing

Create a second database the same way with `DB=kolshi_test`, then:

```bash
DATABASE_OWNER_URL=postgres://kolshi_owner:dev@localhost:5432/kolshi_test npm run migrate
npm test
npx playwright install chromium
npm run test:browser
```

- `npm test` runs 120 checks on business rules, money, permissions and break-in attempts.
- `npm run test:browser` plays a shop's full first day in a real browser, in 28 steps.
- `node tests/load.mjs http://localhost:4000/s/maktabti 100 10` measures speed with 100 visitors for 10 seconds.

## Architecture

One Node.js app and one PostgreSQL database. Every step of an order is a single transaction, so stock, books and customer change together or not at all.

```mermaid
flowchart LR
  B([Buyer]) -->|store domain| A[Waraq app]
  O([Owner and team]) -->|panel domain| A
  A -->|one business at a time| D[(PostgreSQL)]
  A --> Q[Outbox with retries]
  Q --> X[Email, WhatsApp, JoFotara, PayTabs]
```

| Order step | Stock | Books | Customer |
|---|---|---|---|
| Placed | Pieces reserved | | Added or matched by phone |
| Given to the courier | Leaves the shelf at average cost | Goods on the way | |
| Delivered | | Invoice, sale, tax and cost recorded | Counted as accepted |
| Refused | Back on the shelf | No sale, no invoice | Marked for next time |
| Courier pays | | Cash received, minus the fee | |

**Stack:** TypeScript, [Hono](https://hono.dev) with server-rendered pages, PostgreSQL, Zod, Sharp. There is no front-end framework.

```text
migrations/     Database tables and the rules that must never break
src/core/       Login, roles, encryption, activity log
src/modules/    Orders, stock, accounting, customers, payments, messages, plans
src/themes/     The 12 templates and the design studio
src/web/        Pages: store/ for buyers, admin/ for the business
public/         Styles, scripts and pictures
tests/          Automatic, browser and load tests
docs/           Design and operating documents
```

## Security

- Businesses are kept apart by the database itself, with forced row-level security.
- Prices are always read on the server, and amounts are stored as whole numbers.
- Passwords use scrypt. Sessions are stored only as hashes. Keys of outside services are encrypted.
- Stores run on a separate domain from the control panel, under a strict content security policy.

There has been no independent security test yet, and one is needed before the first real customer. The full list of protections and open risks is in [docs/security.md](docs/security.md). Please report a problem privately to the repository owner, not in an issue.

## Project status

Waraq is feature-complete for a first pilot and is not online yet. Next steps:

- [ ] Usability tests with five shop owners
- [ ] Hosting, domains and email service
- [ ] Independent security test
- [ ] First live card payment and first live JoFotara invoice
- [ ] Free pilot with three to five shops

## Documentation

| Document | Contents |
|---|---|
| [Architecture](docs/architecture.md) | How the app works and how it grows |
| [Decisions](docs/decisions.md) | What was chosen, and why |
| [Security](docs/security.md) | Protections, how they were checked, and open risks |
| [Going live](docs/going-live.md) | Setting up a real server, backups and restore |
| [Pictures](docs/pictures.md) | Source and licence of every photo |

## Licence

This is private, proprietary software. All rights reserved. Photos, fonts and libraries keep their own licences; the photos are listed in [docs/pictures.md](docs/pictures.md).
