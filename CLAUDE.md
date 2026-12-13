Live at https://assignment-tracker-dan.pages.dev (Cloudflare Pages).

After every change: run `.\deploy.ps1`, then commit and push to main. A push alone does not update Cloudflare.
A new file the site needs must also be listed in `deploy.ps1`.
Changing the web address loses the saved data: Puter and the browser keep it per address.

## PIN lock
One PIN protects the whole site. It lives in Cloudflare secrets (`APP_PIN` and `SESSION_KEY`), never in a file, never in chat, never committed. While `APP_PIN` is not set, the lock is off.
The code is `lib/pin.mjs`, run by `functions/_middleware.js`. The wrong-PIN counter (`Guard`) lives in the `ledger-dan-watch` worker, so `deploy.ps1` deploys that worker first.
To set or change the PIN, run in your own terminal (the site is a Pages project, so use `pages secret`, not `secret`):
`npx wrangler pages secret put APP_PIN --project-name assignment-tracker-dan`
Then paste the new value. A new `SESSION_KEY` works the same way (use a long random value, piped in: `(-join ((1..48) | ForEach-Object { '{0:x}' -f (Get-Random -Maximum 16) })) | npx wrangler pages secret put SESSION_KEY --project-name assignment-tracker-dan`). Changing either one signs everyone out. Pages applies a new secret only to the next deployment, so run `.\deploy.ps1` afterwards.
To test locally with a made-up PIN: put `APP_PIN=123456` and `SESSION_KEY=test` in a `.dev.vars` file (it is git-ignored; delete it after), start the worker with `npx wrangler@4 dev -c worker/wrangler.toml --port 8788 --inspector-port 9230`, then the site with `npx wrangler@4 pages dev --port 8789 --inspector-port 9231 --do GUARD=Guard@ledger-dan-watch`.
