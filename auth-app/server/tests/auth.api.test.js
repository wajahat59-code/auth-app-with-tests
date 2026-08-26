const fs = require('fs');
const path = require('path');

// Point the "database" at a throwaway file so tests never touch the real
// users.json, and give jsonwebtoken a fixed secret. Must be set BEFORE
// server.js is required, since it reads these at module-load time.
const TEST_DB_FILE = path.join(__dirname, 'test-users.json');
process.env.USERS_DB_FILE = TEST_DB_FILE;
process.env.JWT_SECRET = 'test-secret';
process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../server');

function freshUser(overrides = {}) {
  return {
    name: 'Ada Lovelace',
    email: `ada+${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
    password: 'Str0ng!Pass',
    ...overrides,
  };
}

beforeEach(() => {
  // Reset the "database" before every test so tests don't leak into each other.
  if (fs.existsSync(TEST_DB_FILE)) fs.unlinkSync(TEST_DB_FILE);
});

afterAll(() => {
  if (fs.existsSync(TEST_DB_FILE)) fs.unlinkSync(TEST_DB_FILE);
});

describe('GET /api/health', () => {
  it('responds ok:true so uptime checks / load balancers can probe it', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});

describe('POST /api/auth/signup', () => {
  it('happy path: creates an account with valid data', async () => {
    const user = freshUser();
    const res = await request(app).post('/api/auth/signup').send(user);

    expect(res.status).toBe(201);
    expect(res.body.message).toMatch(/account created/i);
  });

  it('failure: rejects a weak password with a specific reason', async () => {
    const user = freshUser({ password: 'weak' });
    const res = await request(app).post('/api/auth/signup').send(user);

    expect(res.status).toBe(400);
    expect(res.body.errors.password).toMatch(/at least 8 characters/i);
  });

  it('failure: rejects a malformed email', async () => {
    const user = freshUser({ email: 'not-an-email' });
    const res = await request(app).post('/api/auth/signup').send(user);

    expect(res.status).toBe(400);
    expect(res.body.errors.email).toMatch(/valid email/i);
  });

  it('failure: rejects a duplicate email (409 Conflict)', async () => {
    const user = freshUser();
    await request(app).post('/api/auth/signup').send(user); // first signup succeeds

    const res = await request(app).post('/api/auth/signup').send(user); // second fails
    expect(res.status).toBe(409);
    expect(res.body.errors.email).toMatch(/already exists/i);
  });

  it('never stores the plaintext password', async () => {
    const user = freshUser();
    await request(app).post('/api/auth/signup').send(user);

    const stored = JSON.parse(fs.readFileSync(TEST_DB_FILE, 'utf-8'));
    expect(stored[0].passwordHash).toBeDefined();
    expect(stored[0].passwordHash).not.toBe(user.password);
  });
});

describe('POST /api/auth/login', () => {
  it('happy path: logs in with correct credentials and sets the session cookie', async () => {
    const user = freshUser();
    await request(app).post('/api/auth/signup').send(user);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: user.password });

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(user.email.toLowerCase());
    expect(res.headers['set-cookie'][0]).toMatch(/auth_token=/);
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
  });

  it('failure: rejects a wrong password (401, generic message)', async () => {
    const user = freshUser();
    await request(app).post('/api/auth/signup').send(user);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'WrongPassword1!' });

    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid email or password/i);
  });

  it('failure: rejects a login for an email that was never registered', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ghost@example.com', password: 'whatever123!' });

    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid email or password/i);
  });

  it('failure: rejects a request missing the password field', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@b.com' });
    expect(res.status).toBe(400);
  });
});

describe('GET /api/auth/me (protected)', () => {
  it('failure: 401s with no session cookie at all', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/not authenticated/i);
  });

  it('failure: 401s with a garbage/invalid cookie', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', ['auth_token=not-a-real-jwt']);
    expect(res.status).toBe(401);
  });

  it('happy path: returns the user once logged in', async () => {
    const user = freshUser();
    await request(app).post('/api/auth/signup').send(user);
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: user.password });
    const cookie = loginRes.headers['set-cookie'];

    const meRes = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe(user.email.toLowerCase());
  });
});

describe('POST /api/auth/logout', () => {
  it('clears the session cookie', async () => {
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(200);
    expect(res.headers['set-cookie'][0]).toMatch(/auth_token=;/); // cleared
  });
});
