require('dotenv').config();

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const fs = require('fs');
const path = require('path');

const app = express();

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me-in-.env';
const TOKEN_TTL = '2h';
const IS_PROD = process.env.NODE_ENV === 'production';
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
// Overridable so tests can point at a throwaway file instead of the real users.json
const DB_FILE = process.env.USERS_DB_FILE || path.join(__dirname, 'users.json');

// ---------------------------------------------------------------------------
// Tiny file-backed "database" (swap for Postgres/Mongo/etc. in real use)
// ---------------------------------------------------------------------------
function loadUsers() {
  if (!fs.existsSync(DB_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
  } catch {
    return [];
  }
}
function saveUsers(users) {
  fs.writeFileSync(DB_FILE, JSON.stringify(users, null, 2));
}

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------
app.use(express.json());
app.use(cookieParser());
app.use(
  cors({
    origin: CLIENT_ORIGIN,
    credentials: true, // required so the browser sends/receives the httpOnly cookie
  })
);

// Slow down brute-force attempts against auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again later.' },
});

// ---------------------------------------------------------------------------
// Validation helpers (mirrors the client-side rules)
// ---------------------------------------------------------------------------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateSignupPayload({ name, email, password }) {
  const errors = {};

  if (!name || !name.trim()) errors.name = 'Name is required.';

  if (!email || !email.trim()) errors.email = 'Email is required.';
  else if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email address.';

  if (!password) errors.password = 'Password is required.';
  else {
    const rules = [
      [password.length >= 8, 'at least 8 characters'],
      [/[A-Z]/.test(password), 'one uppercase letter'],
      [/[a-z]/.test(password), 'one lowercase letter'],
      [/[0-9]/.test(password), 'one number'],
      [/[^A-Za-z0-9]/.test(password), 'one special character'],
    ];
    const failed = rules.filter(([ok]) => !ok).map(([, msg]) => msg);
    if (failed.length) errors.password = `Password needs ${failed.join(', ')}.`;
  }

  return errors;
}

// ---------------------------------------------------------------------------
// Auth middleware — reads the JWT out of the httpOnly cookie
// ---------------------------------------------------------------------------
function requireAuth(req, res, next) {
  const token = req.cookies?.auth_token;
  if (!token) return res.status(401).json({ error: 'Not authenticated.' });

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
app.post('/api/auth/signup', authLimiter, async (req, res) => {
  const { name, email, password } = req.body || {};
  const errors = validateSignupPayload({ name, email, password });
  if (Object.keys(errors).length) return res.status(400).json({ errors });

  const users = loadUsers();
  if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    return res.status(409).json({ errors: { email: 'An account with this email already exists.' } });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    name: name.trim(),
    email: email.trim().toLowerCase(),
    passwordHash,
    createdAt: new Date().toISOString(),
  };

  users.push(user);
  saveUsers(users);

  res.status(201).json({ message: 'Account created. You can now log in.' });
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const users = loadUsers();
  const user = users.find((u) => u.email.toLowerCase() === email.toLowerCase());

  // Generic error on purpose — don't reveal whether the email exists
  const invalid = () => res.status(401).json({ error: 'Invalid email or password.' });

  if (!user) return invalid();
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return invalid();

  const token = jwt.sign({ sub: user.id, name: user.name, email: user.email }, JWT_SECRET, {
    expiresIn: TOKEN_TTL,
  });

  // httpOnly cookie: JavaScript on the frontend can never read this token,
  // which is what keeps it safe from XSS-based theft (unlike localStorage).
  res.cookie('auth_token', token, {
    httpOnly: true,
    secure: IS_PROD, // requires HTTPS in production
    sameSite: 'lax',
    maxAge: 2 * 60 * 60 * 1000, // 2h, matches TOKEN_TTL
  });

  res.json({ user: { name: user.name, email: user.email } });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('auth_token', {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: 'lax',
  });
  res.json({ message: 'Logged out.' });
});

// Who am I? — the frontend calls this on load to decide if the session is valid
app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: { name: req.user.name, email: req.user.email } });
});

// Example protected resource
app.get('/api/protected/dashboard-data', requireAuth, (req, res) => {
  res.json({
    message: `Welcome back, ${req.user.name}.`,
    stats: {
      accountEmail: req.user.email,
      loginIssuedAt: new Date().toISOString(),
    },
  });
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

// Only bind to a port when run directly (`node server.js`). When required
// from a test file (e.g. via supertest), we just want the `app` object.
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Auth server running at http://localhost:${PORT}`);
  });
}

module.exports = app;
