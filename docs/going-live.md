# Going live

Not done yet: this has never run on a public server. The list is what must be true first.

1. **Two domains.** `app.yourname.com` for the panel, and a different one for shops with a wildcard: `*.yourname-shops.com`.
2. **A server** with 2 cores and 4 GB is a sensible start. PostgreSQL 16 or later, not reachable from the internet.
3. **HTTPS in front**, for example Caddy or Cloudflare, with a wildcard certificate. It must set `X-Forwarded-For` and pass the original `Host`.
4. **Settings**: `NODE_ENV=production`, `APP_ORIGIN=https://app.yourname.com`, `STORE_DOMAIN=yourname-shops.com`, `TRUST_PROXY=1`, three different long passwords, and `APP_SECRET` from `openssl rand -base64 32`. The app refuses to start without the important ones. Keep `APP_SECRET` in a safe place: losing it turns off everyone's two-step login.
5. **Database**: `scripts/create-db.sh`, then `npm run migrate` with the owner login. Do not give the owner login to the running app. Do not run the seed.
6. **Backups**: `scripts/backup.sh` every night to another machine. Test `scripts/restore.sh` every month. Backup and restore were tested once, on 26 Dec 2026, with the demo data.
7. **Watch** `/healthz` and the error log. Errors are one line of JSON each, without personal data.
8. **Before the first paying shop**: an outside security test, privacy policy and terms, email service, and a decision about JoFotara with an accountant.
