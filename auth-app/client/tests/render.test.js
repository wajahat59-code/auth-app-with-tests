const { mountApp, flush } = require('./testUtils');

describe('initial render', () => {
  it('shows the login view by default, with the other views hidden', async () => {
    const { $ } = mountApp();
    await flush();

    const login = document.querySelector('[data-view="login"]');
    const signup = document.querySelector('[data-view="signup"]');
    const dashboard = document.querySelector('[data-view="dashboard"]');

    expect(login.classList.contains('is-active')).toBe(true);
    expect(signup.style.display).toBe('none');
    expect(dashboard.style.display).toBe('none');
    expect($('loginForm')).not.toBeNull();
  });

  it('renders login/signup links in the topbar when logged out', async () => {
    mountApp();
    await flush();

    const actions = document.getElementById('topbarActions');
    expect(actions.querySelector('[data-nav="#/login"]')).not.toBeNull();
    expect(actions.querySelector('[data-nav="#/signup"]')).not.toBeNull();
    expect(actions.querySelector('#logoutBtn')).toBeNull();
  });
});
