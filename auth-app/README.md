# WZ — Auth Starter (Signup / Login / Protected Dashboard)

A complete, working authentication flow: dark-themed frontend + Node/Express
backend, wired together over `fetch` with a secure httpOnly-cookie session.

```
auth-app/
├── server/          Express API — bcrypt hashing, JWT, rate limiting
│   ├── server.js
│   ├── package.json
│   ├── .env.example
│   └── tests/       Jest + Supertest API tests
├── client/          Vanilla JS single-page app — no build step
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── tests/       Jest + jsdom frontend tests
└── e2e/             Playwright end-to-end tests (real browser + real servers)
    ├── playwright.config.js
    └── tests/
```

## How the pieces fit together

- **Password hashing** — `bcryptjs`, 12 salt rounds, on signup (`server.js`).
- **Session token** — a JWT signed on login, valid 2 hours.
- **Where the token lives** — in an **httpOnly cookie**, not `localStorage`.
  This is the deliberate security choice here: JavaScript can never read an
  httpOnly cookie, so it can't be stolen by an XSS payload. The browser
  attaches it automatically on every request to the API (`credentials:
  "include"` on the frontend, `cors({ credentials: true })` on the backend).
- **Protected route** — `#/dashboard` in the SPA. On navigation it calls
  `GET /api/auth/me`; if that 401s (no/invalid cookie), it redirects to
  `#/login` before rendering anything.
- **Logout** — `POST /api/auth/logout` clears the cookie server-side, then
  the frontend forgets its local auth state and redirects to login.
- **Client-side validation** — required fields, email format, live password
  rule checklist + strength meter, confirm-password match — mirrored by the
  same rules on the server, since client checks alone are just UX.

## Run it

**1. Backend**
```bash
cd server
cp .env.example .env      # then set a real JWT_SECRET
npm install
npm start                 # → http://localhost:4000
```

**2. Frontend** (any static file server — it just can't be opened via
`file://`, since cookies need a real origin)
```bash
cd client
npx serve -l 5173         # → http://localhost:5173
```

Open `http://localhost:5173`, sign up, then log in. You'll land on the
protected dashboard. Try opening `http://localhost:5173/#/dashboard` in a
fresh incognito tab — it'll bounce you to `/login` since there's no session.

## Running the tests

There are three independent test suites: backend API tests, frontend unit
tests, and one end-to-end (e2e) test that drives a real browser against both
real servers. Each lives next to the code it tests and has its own
`package.json`, so install and run them separately.

### 1. Backend — Jest + Supertest

Covers every route in `server.js`: signup (valid data, weak password, bad
email, duplicate email, password never stored in plaintext), login (valid
credentials + cookie set, wrong password, unknown email, missing field),
the protected `/api/auth/me` route (no cookie, garbage cookie, valid
session), and logout. 14 tests total.

```bash
cd server
npm install
npm test
```

Tests point the "database" at a throwaway `test-users.json` (via the
`USERS_DB_FILE` env var) so they never touch your real `users.json`, and
each test resets it — they can run in any order, repeatedly, without
manual cleanup.

### 2. Frontend — Jest + jsdom

Loads the *real* `index.html` and `app.js` into a simulated DOM (no
framework needed since this is vanilla JS) and drives it like a user would:
typing into fields, clicking submit, reading back error messages. `fetch`
is stubbed so no real network calls happen. 8 tests across 4 files:

- `render.test.js` — default view is login; topbar shows login/signup links when logged out
- `login-validation.test.js` — empty fields blocked with required errors; malformed email rejected
- `signup-form.test.js` — live password-rule checklist; confirm-password mismatch; duplicate-email error surfaced from a mocked API response
- `dashboard-flow.test.js` — full login → protected dashboard render, with the signed-in user's name and email shown

```bash
cd client
npm install
npm test
```

> Each test file gets its own fresh jsdom environment (Jest's default), so
> tests that trigger real navigation (like the dashboard flow) are isolated
> in their own file rather than sharing a `window` with other tests.

### 3. End-to-end — Playwright

One real Chromium browser, driving the actual frontend against the actual
backend — no mocks anywhere. Covers the full flow: **sign up → log in →
land on the protected dashboard → see your own name/email → log out → confirm
the dashboard is no longer reachable**, plus a wrong-password case.

```bash
cd e2e
npm install
npx playwright install chromium   # one-time browser download
npm test
```

Playwright starts both the backend (on port 4000, pointed at a throwaway
`e2e-users.json`) and the frontend (via `npx serve` on port 5173)
automatically before the test run and shuts them down after — you don't
need to start anything yourself first.

## Swapping in a real database

Users are currently stored in `server/users.json` for simplicity (see
`loadUsers`/`saveUsers` in `server.js`). Replace those two functions with
calls to Postgres/MongoDB/etc. and nothing else in the auth logic needs to
change.

## Password rules (client + server)

At least 8 characters, one uppercase, one lowercase, one number, one special
character. Edit `passwordRuleResults()` in `app.js` and
`validateSignupPayload()` in `server.js` together if you change these.
