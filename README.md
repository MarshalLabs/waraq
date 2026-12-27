# Kolshi (كلشي)

One place for an online business: the shop, sales pages for ads, stock, buying, accounting and customers.
Arabic first, English everywhere, made for people who sell and are not technical. "Kolshi" is a working name.

## Try it

You need Docker. In this folder:

    docker compose up --build

Open http://localhost:4000 and log in with `demo@maktabti.example` / `kahwa-sabah-1984`. All demo names, orders and numbers are invented.
The demo shop is at http://localhost:4000/s/maktabti and its sales page at http://localhost:4000/s/maktabti/f/akl. Eleven more sample shops, one for each template: `layl`, `rukn`, `bunn`, `dahab`, `khudra`, `jumla`, `haraka`, `zayy`, `hala`, `subh`, `jihaz`.
To stop: `Ctrl+C`. To start from zero: `docker compose down -v` (this deletes the trial data).

## Work on it

Node 22+ and PostgreSQL 16+.

    npm ci
    sudo -u postgres env OWNER_PW=dev APP_PW=dev AUTH_PW=dev DB=kolshi bash scripts/create-db.sh
    cp .env.example .env          # set the three passwords to dev, and APP_SECRET to: openssl rand -base64 32
    npm run migrate && npm run seed && npm run dev

## Test it

Make a second database the same way with `DB=kolshi_test`, then apply the tables:

    DATABASE_OWNER_URL=postgres://kolshi_owner:dev@localhost:5432/kolshi_test npm run migrate
    npm test                      # rules, money, break-in attempts
    npx playwright install chromium && npm run test:browser    # a whole first day in a real browser
    node tests/load.mjs http://localhost:4000/s/maktabti 100 10  # many visitors at once

## Where things are

| Folder | What is in it |
|---|---|
| `migrations/` | The database. Rules that must never break live here |
| `src/core/` | Login, roles, encryption, activity log |
| `src/modules/` | The business rules: orders, stock, accounting, catalogue, customers, shop, payments, messages, plans |
| `src/themes/` | The 12 templates (own pages, style file and sample goods), the elements of the design studio and its style rules |
| `src/web/` | Pages: `store/` for buyers, `admin/` for the business |
| `tests/` | Everything above, checked |

Read next: [architecture](docs/architecture.md), [security](docs/security.md), [decisions](docs/decisions.md), [going live](docs/going-live.md), [pictures](docs/pictures.md).
