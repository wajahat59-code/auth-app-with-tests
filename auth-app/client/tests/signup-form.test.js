const { mountApp, typeInto, submit, flush } = require('./testUtils');

describe('signup form', () => {
  it('lights up the live password rule checklist as the user types', async () => {
    const { $ } = mountApp();
    await flush();

    typeInto($('signupPassword'), 'weak');
    let met = [...$('pwRules').querySelectorAll('li.met')].map((li) => li.dataset.rule);
    expect(met).toEqual(['lower']); // only "lowercase" satisfied so far

    typeInto($('signupPassword'), 'Str0ng!Pass');
    met = [...$('pwRules').querySelectorAll('li.met')].map((li) => li.dataset.rule).sort();
    expect(met).toEqual(['len', 'lower', 'num', 'special', 'upper']);
  });

  it('shows a "passwords do not match" error when confirm differs from password', async () => {
    const { $ } = mountApp();
    await flush();

    typeInto($('signupName'), 'Ada Lovelace');
    typeInto($('signupEmail'), 'ada@example.com');
    typeInto($('signupPassword'), 'Str0ng!Pass');
    typeInto($('signupConfirm'), 'DifferentPass1!');
    submit($('signupForm'));

    expect($('signupConfirmError').textContent).toMatch(/do not match/i);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('submits to the API once all fields are valid, and surfaces a server-side duplicate-email error', async () => {
    const { $ } = mountApp();
    await flush();

    global.fetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ errors: { email: 'An account with this email already exists.' } }),
    });

    typeInto($('signupName'), 'Ada Lovelace');
    typeInto($('signupEmail'), 'ada@example.com');
    typeInto($('signupPassword'), 'Str0ng!Pass');
    typeInto($('signupConfirm'), 'Str0ng!Pass');
    submit($('signupForm'));
    await flush(50);

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/auth/signup'),
      expect.objectContaining({ method: 'POST' })
    );
    expect($('signupEmailError').textContent).toMatch(/already exists/i);
  });
});
