const { mountApp, typeInto, submit, flush } = require('./testUtils');

describe('login form validation', () => {
  it('blocks submission and shows required-field errors when both fields are empty', async () => {
    const { $ } = mountApp();
    await flush();

    submit($('loginForm'));

    expect($('loginEmailError').textContent).toMatch(/email is required/i);
    expect($('loginPasswordError').textContent).toMatch(/password is required/i);
    expect(global.fetch).not.toHaveBeenCalled(); // never hits the network with invalid input
  });

  it('rejects a malformed email address', async () => {
    const { $ } = mountApp();
    await flush();

    typeInto($('loginEmail'), 'not-an-email');
    typeInto($('loginPassword'), 'somePassword1!');
    submit($('loginForm'));

    expect($('loginEmailError').textContent).toMatch(/valid email/i);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
