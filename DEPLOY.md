# Deploy with HTTPS (Ikhwan)

The demo needs the live HTTPS link, and the rubric asks for database persistence. **Ask Arif which database the team keeps**, then pick the row:

| Database | Host | Why |
|---|---|---|
| SQLite (what is in this pack) | **Railway** with a volume | Data survives restarts and redeploys |
| PostgreSQL or MySQL | Render with its free database (or Railway) | Data lives outside the web server |
| SQLite on Render free | not recommended | Render free wipes the disk on every deploy, restart and after 15 idle minutes, so reports disappear |

Both hosts give you a free `https://...` address with a valid certificate. You do not buy or install one.

## A. Railway + SQLite (data survives)
1. Push the repo to GitHub (root of the repo must contain `package.json`).
2. railway.com > New Project > Deploy from GitHub repo.
3. Service > Variables, add:
   - `NODE_ENV` = `production`
   - `SESSION_SECRET` = a long random string (run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
   - `SEED_DEMO` = `1`
   - `DEMO_PASSWORD` = a password only your team knows
4. Service > Settings > add a **Volume**, mount path `/data`. Then add variables `DATABASE_FILE` = `/data/mutiara.db` and `UPLOAD_DIR` = `/data/uploads`.
5. Settings > Networking > **Generate Domain**. That is your `https://xxxx.up.railway.app` link.
6. Railway free services sleep when idle. Open the link 2 minutes before the demo.

## B. Render (use with a hosted database)
1. render.com > New > Blueprint > pick the repo (it reads `render.yaml`).
2. Set `DEMO_PASSWORD` when asked. `SESSION_SECRET` is generated for you.
3. Open the `https://xxxx.onrender.com` link. First load after idle takes about a minute.

## Check HTTPS before the demo (and screenshot each for the report)
1. Browser shows the padlock on the live link.
2. `curl -I http://YOUR-LINK` shows `301` and `Location: https://...`.
3. `curl -I https://YOUR-LINK` shows `strict-transport-security`.
4. DevTools > Application > Cookies: `mc.sid` has HttpOnly, Secure and SameSite ticked.
5. Register, log in, report with a photo, restart the service, log in again and see the report (persistence proof, needs option A or a hosted database).

Free-plan limits above come from Render's and Railway's own docs as of today; check them again before you deploy.
