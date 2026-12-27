# Decisions

## 1. Our own core, on open source libraries

The question was whether to build on WordPress, Joomla, Drupal or similar. Licenses were read in each project's own LICENSE file on 26 Dec 2026. This is a reading by a builder, not legal advice.

| Project | License | What it means for a paid hosted service |
|---|---|---|
| WordPress, WooCommerce, Joomla, Drupal | GPL | Allowed. If you hand the code to someone, you must hand it over under GPL |
| OpenCart, EverShop, ERPNext, Vendure | GPLv3 (Vendure also sells a commercial one) | Same |
| PrestaShop | OSL-3.0 / AFL-3.0 | OSL counts offering it over a network as handing it over: you must share your changes |
| Twenty (CRM) | AGPLv3 | Users of the service may ask for your changed source |
| Odoo Community | LGPLv3 | Allowed, changes to its own parts stay LGPL |
| Medusa, Bagisto, Krayin, AureusERP, Shopware, Puck | MIT (Medusa's enterprise files are not) | Free to use, keep the notice |
| Saleor, Spree | BSD-3 | Free to use, keep the notice |

So a license would not have stopped us. We built our own for three other reasons:

1. **None of them is all three.** A shop, double-entry accounting and customers would mean two or three systems copying data to each other. That copying is where stock and cash go wrong, and it is exactly the problem this product exists to remove.
2. **Safety between businesses.** We need the database itself to keep businesses apart. These projects separate them in the application, or with one installation per shop.
3. **Plugins are the weak point.** Patchstack counted 11,334 new holes in the WordPress world in 2025, 91% of them in plugins ([report](https://patchstack.com/whitepaper/state-of-wordpress-security-in-2026/)).

The cost of this choice: we have far fewer features than they do, no plugin market, and we must fix our own bugs. If a wide range of features matters more than simplicity, Medusa (MIT) with our accounting beside it is the runner-up.

Libraries used: Hono, zod, tsx, node-postgres, qrcode-generator (MIT), sharp (Apache-2.0; its image engine libvips is LGPL and used unchanged). Fonts are under the SIL Open Font License. Templates are original. Where the sample pictures come from is in [pictures](pictures.md).

## 2. Pages made on the server
Fast on old phones and weak networks, works before any script loads, and leaves less to attack than a separate browser app with an API.

## 3. Cash on delivery first
Card payments need a contract with a payment company, so they are there but off until the owner connects one. The basis is the thing most small shops here do every day, and competitors do as an add-on: confirm, ship, get refused, chase the courier for cash. "Most" is an assumption to check in interviews.

## 4. Spoken Arabic in the interface
"شو بدك تعمل هلأ" instead of formal words. It fits Jordan and Palestine. For the Gulf and Egypt it needs a neutral version: texts are written inline as pairs, so this means a pass over the pages.

## 5. Mowfir gives ideas, not code
Mowfir (`MarshalLabs/mowfir-saas`) was read on 27 Dec 2026. It covers more modules (staff shifts, payroll, restaurants, supplier ratings), but it stores money as decimal numbers, accepts sale totals from the browser, and keeps its server in one file of 11,276 lines. Fixing those means rewriting its core. We took credit for returning buyers and the setup by type of business. Later the same night: quotes for wholesale, barcode labels and the counter without internet.

## 6. Eight templates instead of twelve
The first 12 shared one layout in 12 colours, and it showed. Eight that work differently are worth more than twelve that look alike.

## 7. Selling without tricks
A sales page can stack an offer, compare, answer doubts and give a promise. It shows "left in stock" only from real stock and an end date only if the owner set one, and the price really changes on that date. No invented reviews, visitor numbers or restarting timers.
