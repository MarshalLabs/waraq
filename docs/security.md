# Security

No system is unhackable, and this document does not say so. It says what is protected, how it was checked, and what is still open.

## What is protected

| Attack | Protection | Checked by |
|---|---|---|
| Reading another business's data | Forced row-level security, business id in every foreign key, 404 for foreign ids | `isolation.test.ts`: raw SQL, forged ids, pictures, previews |
| Stolen database | Passwords with scrypt (about 128 MB per guess), sessions and invites stored only as hashes, two-step secrets encrypted with a key outside the database | `login.test.ts` |
| Guessing passwords | 12 characters or more, limits per address and per account, 15 minute lock after 8 tries, same answer for unknown emails at login | `login.test.ts` |
| Stolen password | Two-step login, backup codes that work once, a new session after each step | `login.test.ts` |
| Acting through another website | A key in every form, origin check, SameSite cookies | `login.test.ts` |
| Script in a name, note or page | Everything is escaped, pages are data and not HTML, and the browser is told to run only our own files | `shop.test.ts`, browser test |
| Changing a price in the browser | The server reads every price from the database | `shop.test.ts` |
| Buying more than exists, using a code twice, double clicks | Row locks and constraints | `money.test.ts`, `shop.test.ts` |
| Using another buyer's credit by typing their phone | An order page opens only what that order earned. The full balance needs a team member | `credit.test.ts` |
| Code through the design studio | Elements and look values come from fixed lists. Expert CSS cannot load from outside, escape or close its block, and the browser policy blocks outside files anyway | `studio.test.ts` |
| Harmful picture | Only JPG, PNG, WebP. The picture is drawn again from its pixels, so hidden data and location are removed | `isolation.test.ts` |
| An employee going too far | Five roles, checked on every request. Removing someone works at once. Activity log cannot be edited | `login.test.ts` |
| A shop page attacking the panel | In production, shops live on another domain and never receive the panel's cookie | browser test |
| Spreadsheet formula in an export | Disarmed | `shop.test.ts` |
| Saying "it is paid" without paying | Only a signed message or our own question to the payment company counts. Amount and currency must match. Messages can arrive many times and count once | `growth.test.ts` |
| Making the server call another address | Fixed list of hosts, no redirects | `growth.test.ts` |
| Taking someone's domain | Proof by a DNS record. An unproven claim blocks nobody | `growth.test.ts` |
| Reading saved keys of other services | Sealed with a key outside the database, never shown again, owner only | `growth.test.ts` |
| Password reset links | One use, short life, stored as a hash, all devices logged out. The answer is the same for unknown emails | `growth.test.ts` |
| Leftovers after erasing a person | Orders, quotes, notes and saved emails are cleaned. Tax records stay | `growth.test.ts`, `shop.test.ts` |
| Invented reviews | Only the buyer's own order page takes one, after delivery, once for each product bought | `selling.test.ts` |
| Buyers' phones going to ad companies | Only for people who came from that company's ad, and only if the owner turned it on. The phone is sent as a hash. The privacy policy must say this | `selling.test.ts` |
| Baskets that were left | Opened only with a long random link, and deleted after 30 days | `selling.test.ts` |
| Known holes in libraries | 8 main libraries plus fonts, `npm audit` clean on 27 Dec 2026 | run it again before each release |

Card numbers are never asked for or stored. The counter keeps product names and prices in the browser so it can work offline; logging out clears the saved page.

## Still open, on purpose or for now

1. **No outside test yet.** The same author wrote the code and the tests. Before real customers, pay an independent tester.
2. **Email needs a service.** Password reset and email confirmation are built, and work once `SMTP_URL` is set. Until then `npm run reset-password` on the server helps one person.
3. The signup page tells you if an email already has an account. A JoFotara invoice already sent keeps the buyer's name, as tax records must.
4. **Someone who knows an owner's email can keep locking new logins** for 15 minutes. Open sessions continue.
5. **Two-step login is offered, not forced.** Consider forcing it for owners.
6. A cashier can give any discount at the counter. It is written in the activity log, but there is no limit.
7. Buyer credit that was not used yet is not shown as a debt in the books. It appears as a discount when it is used. Ask an accountant if the amounts become large.
8. No flood protection beyond the per-address limits. Put a service such as Cloudflare in front.
9. Order pages open with a secret link, without a login. They show the items and the total, not the address or phone.
10. Privacy law (Jordan's Law 24 of 2023, and GDPR if you sell to Europe) needs a lawyer. The app can erase a person, but there is no contract or policy for shops yet.
