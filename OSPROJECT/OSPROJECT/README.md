# CPU Scheduling Simulator (OS lab project) - with backend

12 CPU scheduling algorithms with a Gantt chart and metrics. Users register and log in. The server runs the scheduling algorithm, saves every run to MongoDB, and the site shows history, statistics, saved process sets, CSV export, an account page and an admin dashboard.

**Stack:** Node.js, Express, MongoDB (Mongoose). The frontend is plain HTML/CSS/JS in `public/`.

## Run it

1. Install Node.js 18 or newer.
2. Have a MongoDB ready, one of:
   - MongoDB Community Server running on your PC (default address `mongodb://127.0.0.1:27017`), or
   - a free MongoDB Atlas cluster (copy its connection string).
3. In this folder:
   ```
   npm install
   copy .env.example .env        (Windows)   |   cp .env.example .env   (Mac/Linux)
   ```
4. Open `.env` and set `JWT_SECRET` to a long random string. Make one with:
   ```
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
   If you use Atlas, also set `MONGO_URI`.
5. Start the server and open <http://localhost:3000>:
   ```
   npm start
   ```
   Open the site through this address. Opening the HTML files directly from the folder will not work, because the pages talk to the server.

## Password reset

"Forgot password" creates a one-time link that works for 30 minutes (only a hash of the token is stored in the database).
- Without SMTP settings in `.env`, the link is printed in the **server console**. Copy it into the browser.
- With `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` set, the link is emailed.

## API

All routes except register, login, forgot and reset need the login cookie.

| Method | Route | What it does |
|---|---|---|
| POST | `/api/auth/register` | Create an account (`name`, `email`, `password`) |
| POST | `/api/auth/login` | Log in (`email`, `password`, `remember`); sets an httpOnly cookie |
| POST | `/api/auth/logout` | Clear the cookie |
| GET | `/api/auth/me` | Who is logged in: name, email, role (401 if nobody) |
| POST | `/api/auth/forgot` | Send a reset link (`email`) |
| POST | `/api/auth/reset` | Set a new password (`token`, `password`) |
| POST | `/api/simulate` | **Run an algorithm on the server.** Body: `algorithm`, `quantum`, `agingInterval`, `processes[{at,bt,pr,per}]`, `save`. Returns Gantt segments, per-process times and metrics; saves the run when `save` is true |
| GET | `/api/history` | List my saved runs, newest first |
| GET | `/api/history/export` | Download my runs as a CSV file |
| DELETE | `/api/history/:id` | Delete one run |
| DELETE | `/api/history` | Delete all my runs |
| GET | `/api/stats` | My runs grouped by algorithm: runs, average waiting, turnaround, response, CPU use (MongoDB aggregation) |
| GET | `/api/presets` | List my saved process sets |
| POST | `/api/presets` | Save a named process set (409 if the name exists) |
| PUT | `/api/presets/:id` | Replace a saved set |
| DELETE | `/api/presets/:id` | Delete a saved set |
| PATCH | `/api/account/profile` | Change my name |
| POST | `/api/account/password` | Change my password (`currentPassword`, `newPassword`) |
| DELETE | `/api/account` | Delete my account and everything under it (`password`) |
| GET | `/api/admin/overview` | Admin: totals, popular algorithms, runs per day |
| GET | `/api/admin/users` | Admin: all users with their run counts |
| DELETE | `/api/admin/users/:id` | Admin: delete a normal user and their data |

## MongoDB collections

- `users`: name, email (unique), role, passwordHash (bcrypt), failedAttempts, lockUntil, resetTokenHash, resetExpires, tokenVersion
- `simulations`: user, algorithm, quantum, agingInterval, processes[{at, bt, pr, per}], metrics{avgWaiting, avgTurnaround, avgResponse, cpuUtilization, totalDuration, throughput, deadlinesMissed}, createdAt
- `presets`: user, name (unique per user), algorithm, quantum, agingInterval, processes[{at, bt, pr, per}]

## Admin dashboard

In `.env`, set `ADMIN_EMAILS` to your email (several emails can be separated by commas), then register with that email (or restart the server if the account already exists). An **Admin** button appears at the top of the simulator.

## Where the scheduling code lives

`public/engine.js` holds all 12 algorithms. The server loads it for `POST /api/simulate`. The same file is also sent to the browser, which uses it only as a fallback when the server cannot be reached (that run is then not saved).

Inputs must be whole numbers: arrival 0-1000, burst 1-100, priority 0-1000, period 1-1000 (EDF and RM), quantum and aging interval 1-100.

## Folder layout

```
server.js            starts Express and connects to MongoDB
routes/auth.js       register, login, logout, me, forgot, reset
routes/simulate.js   runs an algorithm and saves the run
routes/history.js    list, export (CSV) and delete runs
routes/stats.js      aggregation of my runs per algorithm
routes/presets.js    saved process sets (CRUD)
routes/account.js    change name, change password, delete account
routes/admin.js      admin overview and user list
models/              User, Simulation, Preset (Mongoose)
middleware/auth.js   checks the login cookie, requireAdmin
utils/               validation, session cookie, CSV, mailer, async helper
public/engine.js     the 12 scheduling algorithms (shared by server and browser)
public/              the website (login, register, forgot, reset, index, account, admin)
.env.example         settings to copy into .env
```

## Security notes

- Passwords are hashed with bcrypt on the server. Nothing secret is kept in the browser.
- Login uses a signed JWT in an httpOnly, SameSite=Lax cookie (30 days with "Keep me logged in", otherwise until the browser closes).
- 5 wrong passwords lock the account for 30 seconds. Auth routes are also rate limited per IP.
- Changing the password logs out every old session.
- Every input is validated again on the server. Metrics of saved runs are calculated by the server, not taken from the browser.
- Changing the password in Account logs out the other devices; deleting an account removes its runs and saved sets.
- When you deploy over HTTPS, set `NODE_ENV=production` so the cookie is sent only over HTTPS. Do not set it for plain `http://localhost`.
- Only the `public/` folder is served, so `.env` and the server code are never exposed.
