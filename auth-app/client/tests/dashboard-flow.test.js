const { mountApp, typeInto, submit, flush } = require('./testUtils');

describe('login -> dashboard flow', () => {
  it('logs in, lands on the dashboard, and shows the signed-in user', async () => {
    const { $ } = mountApp();
    await flush();

    global.fetch.mockImplementation((url) => {
      if (String(url).includes('/auth/login')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ user: { name: 'Ada Lovelace', email: 'ada@example.com' } }),
        });
      }
      if (String(url).includes('/auth/me')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ user: { name: 'Ada Lovelace', email: 'ada@example.com' } }),
        });
      }
      if (String(url).includes('/protected/dashboard-data')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            message: 'Welcome back, Ada.',
            stats: { accountEmail: 'ada@example.com', loginIssuedAt: new Date().toISOString() },
          }),
        });
      }
      return Promise.resolve({ ok: false, json: async () => ({}) });
    });

    typeInto($('loginEmail'), 'ada@example.com');
    typeInto($('loginPassword'), 'Str0ng!Pass');
    submit($('loginForm'));

    await flush(700); // let the login call + hashchange-driven dashboard route resolve

    expect(window.location.hash).toBe('#/dashboard');
    expect($('dashEmail').textContent).toBe('ada@example.com');
    expect($('dashGreeting').textContent).toMatch(/welcome back, ada/i);

    const dashboard = document.querySelector('[data-view="dashboard"]');
    expect(dashboard.classList.contains('is-active')).toBe(true);
  });
});
