Live at https://assignment-tracker.gymtracker-dan.workers.dev (Cloudflare Workers, static files).

After every change: run `npx wrangler deploy`, then commit and push to main. A push alone does not update Cloudflare.
A new file the site needs must also be listed in `.assetsignore`.
