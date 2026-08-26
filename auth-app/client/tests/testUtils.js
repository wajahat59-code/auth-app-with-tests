const fs = require('fs');
const path = require('path');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf-8');

/**
 * app.js is a plain IIFE (no module.exports) that wires itself up to
 * `document` the moment it's required. To test it like a real app, we:
 *   1. Load the *actual* index.html markup into jsdom (so ids/classes stay
 *      in sync with the real app — no hand-copied duplicate markup to drift).
 *   2. Reset the module registry so app.js re-runs against the fresh DOM.
 *   3. Stub `fetch` so no real network calls happen.
 * Returns handles to the form elements tests care about most often.
 */
function mountApp() {
  document.documentElement.innerHTML = HTML;
  window.location.hash = '';

  global.fetch = jest.fn();

  jest.resetModules();
  require('../app.js');

  return {
    $: (id) => document.getElementById(id),
  };
}

/** Set an <input>'s value and fire a real 'input' event, like a user typing. */
function typeInto(input, value) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Submit a form the way a user would: click its submit button. */
function submit(form) {
  form.querySelector('button[type="submit"]').click();
}

/** Flush pending microtasks + the app's 200ms view-transition timers. */
function flush(ms = 450) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { mountApp, typeInto, submit, flush };
