const { test, expect } = require('@playwright/test');

// Fresh, unique email per run so repeated test runs don't collide with the
// "email already exists" (409) rule on a shared e2e-users.json file.
const uniqueEmail = () => `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

test.describe('signup -> login -> dashboard -> logout', () => {
  test('a new user can sign up, log in, see their dashboard, and log out', async ({ page }) => {
    const email = uniqueEmail();
    const password = 'Str0ng!Pass1';

    // --- Sign up -----------------------------------------------------------
    await page.goto('/#/signup');
    await page.locator('#signupName').fill('Ada Lovelace');
    await page.locator('#signupEmail').fill(email);
    await page.locator('#signupPassword').fill(password);
    await page.locator('#signupConfirm').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page.locator('#signupBanner')).toContainText(/account created/i);

    // Signup redirects to #/login automatically after a short delay.
    await expect(page).toHaveURL(/#\/login$/, { timeout: 3000 });

    // --- Log in --------------------------------------------------------------
    await page.locator('#loginEmail').fill(email);
    await page.locator('#loginPassword').fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();

    // --- Land on the protected dashboard, see our own data -----------------
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.locator('#dashEmail')).toHaveText(email);
    await expect(page.locator('#dashGreeting')).toContainText('Welcome back, Ada');

    // --- Log out, and confirm the protected page is no longer reachable ----
    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/#\/login$/);

    await page.goto('/#/dashboard');
    await expect(page).toHaveURL(/#\/login$/); // bounced — no valid session anymore
  });

  test('rejects login with the wrong password (real server round-trip)', async ({ page }) => {
    const email = uniqueEmail();
    const password = 'Str0ng!Pass1';

    await page.goto('/#/signup');
    await page.locator('#signupName').fill('Grace Hopper');
    await page.locator('#signupEmail').fill(email);
    await page.locator('#signupPassword').fill(password);
    await page.locator('#signupConfirm').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/#\/login$/, { timeout: 3000 });

    await page.locator('#loginEmail').fill(email);
    await page.locator('#loginPassword').fill('TheWrongPassword1!');
    await page.getByRole('button', { name: 'Log in' }).click();

    await expect(page.locator('#loginBanner')).toContainText(/invalid email or password/i);
    await expect(page).toHaveURL(/#\/login$/); // never left the login screen
  });
});
