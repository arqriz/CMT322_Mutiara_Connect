# Member B pack: complaint API, page wiring, deployment

## Run it on your laptop
```
npm install          (installs the server packages too)
npm run seed --prefix server      demo citizen: aisyah@email.com / Aisyah#2026
npm start            http://localhost:3000
npm test             13 automated tests
```

## What is new
| Path | What it is |
|---|---|
| `server/routes/complaintRoutes.js` | `POST /api/complaints`, `GET /api/complaints/mine`, `GET /api/complaints/:ticket`, `GET /api/complaints/:ticket/photo` |
| `server/controllers/complaintController.js` | reads the request, calls the model, sends JSON |
| `server/models/complaintModel.js` | all SQL (parameterised), ticket IDs, status history, `changeStatus()` |
| `server/middleware/` | `requireRole`, `validateComplaint`, `upload` (photo checks), `forceHttps` |
| `server/db.js` | tables `users`, `complaints`, `complaint_history` |
| `js/api.js` | fetch helper used by the pages (CSRF token, errors, log out button) |
| `js/login.js` `js/report.js` `js/track.js` | now talk to the API instead of localStorage |
| `server/stub-auth/` | STAND-IN login, register, logout and CSRF so the pages run today. **Arif replaces these.** |

## For Arif (what must match)
1. After login the session holds `req.session.user = { id, name, email, role, authority }`. `role` is `user`, `authority` or `admin`. If yours differs, change only `getUser()` in `middleware/requireRole.js`.
2. The pages call: `POST /api/auth/register`, `POST /api/auth/login` (returns `{ user, csrfToken }`), `POST /api/auth/logout`, `GET /api/auth/me` (returns `{ user }` or `{ user: null }`), `GET /api/csrf-token` (returns `{ token }`). Every POST sends the header `X-CSRF-Token`.
3. Login errors need a `message` field. Validation errors use `{ error: 'validation', fields: { name: '...' } }`.
4. In `app.js` delete the lines marked STAND-IN and mount your own. Keep `app.set('trust proxy', 1)` and `forceHttps` or Secure cookies will not work on Render/Railway.
5. The tables in `db.js` are a proposal. If Adib's ERD differs, change `db.js` and `complaintModel.js` only. Controllers, routes, pages and tests do not change.

## For Adam (status changes and notifications)
Call the model, do not write new SQL:
```
const model = require('../models/complaintModel');
await model.getByTicket('MC-2026-04850');
await model.changeStatus(ticket, 'forwarded', { by: user.id, forwardedTo: 'contractor' });  // admin
await model.changeStatus(ticket, 'action',    { by: user.id });                              // authority
await model.changeStatus(ticket, 'resolved',  { by: user.id, response: 'text shown to the citizen' });
```
It only moves one step forward (received, forwarded, action, resolved) and writes the history row the citizen sees in My Reports. Hook the notification into the line after each call. Protect your routes with `requireRole('admin')` or `requireRole('authority')`.

## Rules I applied (use them in the security part of the report)
- Server-side validation repeats every form rule. The browser is never trusted.
- Parameterised SQL only. A ticket path such as `MC-2026-04850' OR '1'='1` is refused before it reaches the database.
- A user can only open their own tickets. Someone else's ticket returns 404, the same as one that does not exist.
- Photos: JPG or PNG only, 5 MB, checked by declared type and by the file's first bytes, saved under a random name, served only to the owner with `nosniff`.
- Text is saved as typed and escaped when drawn on the page, so `<script>` shows as plain text.
- The server decides the role after login. The staff dropdown on the page is only a check.
- Open redirects blocked: `?next=` accepts only `report.html` or `track.html`.
- Production: HTTP is redirected to HTTPS and HSTS is sent.
