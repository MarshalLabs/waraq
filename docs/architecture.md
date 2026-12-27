# Architecture

One app and one PostgreSQL database. No separate queue, cache or second service: every part added is a part that can fail or be attacked, and this app served about 1,000 pages a second on a 4-core machine without them (`tests/load.mjs`, app, database and visitors on the same machine).

```
buyer ── my-shop.example-shops.com ─┐                 ┌─ login kolshi_auth ── iam.*     people, sessions, shops
                                    ├─ Kolshi (Node) ─┤
owner ── app.example.com ───────────┘                 └─ login kolshi_app ─── public.*  one business at a time
                                                         login kolshi_owner ─ changes tables; the running app never has it
```

## One event, everything updated

There is no syncing between shop, ERP and CRM because they are the same rows. One database transaction does all of it, or none of it.

| Step | Stock | Books | Customer |
|---|---|---|---|
| Order placed | pieces reserved | nothing yet | added or matched by phone |
| Given to courier | leaves the shelf at average cost | stock → goods on the way | |
| Delivered | | invoice, sale, tax, cost; cash is now "held by courier" | counts as accepted, earns credit if the shop turned that on |
| Refused | back on the shelf | goods on the way → stock. No sale, no invoice | marked, and shown on the next order |
| Courier pays | | courier → cash, minus the courier's fee | |
| Returned | back on the shelf | credit note, money out | earned credit is taken back |

## Rules kept by the database, not by hope

- **Businesses cannot mix.** Row-level security is forced on every business table. A forgotten filter returns nothing, not someone else's data. Foreign keys carry the business id, so a row cannot point across.
- **Money is whole numbers** in the smallest unit (1 JOD = 1000 fils). No decimals in memory.
- **Entries balance.** A trigger checks debit = credit when the transaction ends. Entries, stock movements and the activity log can be added, never changed or deleted by the app.
- **No overselling.** `reserved <= on_hand` is a constraint, and stock rows are locked in a fixed order.
- **Invoice numbers have no gaps.** The counter is in the same transaction as the invoice.

## Templates

There are 12, and each is one idea about how that trade sells, not a colour set: perfume chosen by mood, furniture shown at true scale, books on a shelf with a first page to read, coffee chosen by taste, jewellery that hangs, groceries filled without leaving the page, wholesale by code and quantity, one shoe per screen, an outfit put together from three rows, a gift box filled piece by piece, skin care in the order of the day, and two devices compared side by side. Each has a file in `src/themes/skins/` and a style file `public/t-*.css`; the shared parts (prices, buying form, menu, search) are in `src/themes/kit.tsx`, so a fix there reaches all of them.

What an owner edits is data: a page is a list of sections, checked against a fixed list of types. Colours, fonts and shapes are a second small set of checked values (`src/themes/look.ts`), kept once for each template. It cannot hold code, so a shop account can never put a script on a page. A new template takes real design work, a day or more. The tests check that every template has all its pages, both languages and readable contrast.

## Things that leave the system

Emails, WhatsApp messages, JoFotara invoices and payment checks are first written to one list (`iam.outbox`), then sent by the app every few seconds, with retries and a limit. A slow or broken service never blocks an order. The app can call only a fixed list of hosts (`src/core/net.ts`). Keys of other services are sealed with `APP_SECRET` and never shown again.

- **Cards** (`pay.ts`): the buyer types the card at PayTabs. An order becomes paid only by a signed message or by our own question to PayTabs. An unpaid order is released after an hour.
- **JoFotara** (`jofotara.ts`), **WhatsApp** (`whatsapp.ts`): each shop uses its own account.
- **The counter without internet**: the page and the product list are kept in the browser. Sales wait there with a key each, so sending twice saves once.
- **Plans** (`plans.ts`, `billing.ts`): limits are checked when something is added. Nothing that exists is taken away.

## When it grows

1. More visitors: run more copies of the app. Sessions and limits are in the database already. Pictures must move to shared storage (S3 style) first; today they are on the app's disk.
2. Bigger database: split large tables by business id, then read copies.
3. A very large customer: their own database with the same code.
