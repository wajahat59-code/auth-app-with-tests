(() => {
  const API_BASE = "http://localhost:4000/api";

  const stage = document.getElementById("viewStage");
  const views = Array.from(document.querySelectorAll(".view"));
  const topbarActions = document.getElementById("topbarActions");

  let currentView = null;
  let authState = { checked: false, user: null };

  // ---------------------------------------------------------------------
  // Tiny router: hash-based, animates the outgoing view out before the
  // incoming view animates in.
  // ---------------------------------------------------------------------
  const routes = ["login", "signup", "dashboard"];

  function getRouteFromHash() {
    const raw = (location.hash || "#/login").replace("#/", "");
    return routes.includes(raw) ? raw : "login";
  }

  async function renderRoute() {
    const requested = getRouteFromHash();

    if (requested === "dashboard") {
      await showView("checking");
      const user = await fetchCurrentUser();
      if (!user) {
        location.hash = "#/login";
        return; // hashchange will re-trigger renderRoute
      }
      populateDashboard(user);
      await showView("dashboard");
    } else {
      await showView(requested);
    }

    renderTopbar();
  }

  function showView(name) {
    return new Promise((resolve) => {
      const next = views.find((v) => v.dataset.view === name);
      if (!next) return resolve();

      if (currentView && currentView !== next) {
        const outgoing = currentView;
        outgoing.classList.remove("is-active");
        outgoing.classList.add("is-leaving");
        setTimeout(() => {
          outgoing.classList.remove("is-leaving");
          outgoing.style.display = "none";
          activateView(next);
          resolve();
        }, 200);
      } else {
        activateView(next);
        resolve();
      }
    });
  }

  function activateView(el) {
    views.forEach((v) => {
      if (v !== el) {
        v.classList.remove("is-active", "is-leaving");
        v.style.display = "none";
      }
    });
    el.style.display = "block";
    // restart animation cleanly
    el.classList.remove("is-active");
    void el.offsetWidth;
    el.classList.add("is-active");
    currentView = el;
  }

  window.addEventListener("hashchange", renderRoute);
  document.addEventListener("click", (e) => {
    const link = e.target.closest("[data-nav]");
    if (link) {
      e.preventDefault();
      location.hash = link.dataset.nav;
    }
  });

  // ---------------------------------------------------------------------
  // Topbar (shows logout when authenticated, login/signup otherwise)
  // ---------------------------------------------------------------------
  function renderTopbar() {
    if (authState.user) {
      topbarActions.innerHTML = `<button class="btn btn-ghost" id="logoutBtn">Log out</button>`;
      document.getElementById("logoutBtn").addEventListener("click", handleLogout);
    } else {
      topbarActions.innerHTML = `
        <a class="btn btn-ghost" data-nav="#/login">Log in</a>
        <a class="btn btn-ghost" data-nav="#/signup">Sign up</a>
      `;
    }
  }

  // ---------------------------------------------------------------------
  // Auth API calls
  // ---------------------------------------------------------------------
  async function fetchCurrentUser() {
    try {
      const res = await fetch(`${API_BASE}/auth/me`, { credentials: "include" });
      if (!res.ok) {
        authState = { checked: true, user: null };
        return null;
      }
      const data = await res.json();
      authState = { checked: true, user: data.user };
      return data.user;
    } catch {
      authState = { checked: true, user: null };
      return null;
    }
  }

  async function populateDashboard(user) {
    document.getElementById("dashGreeting").textContent = `Welcome back, ${user.name.split(" ")[0]}`;
    document.getElementById("dashEmail").textContent = user.email;
    try {
      const res = await fetch(`${API_BASE}/protected/dashboard-data`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        document.getElementById("dashIssued").textContent = new Date(data.stats.loginIssuedAt).toLocaleString();
      }
    } catch {
      /* non-critical */
    }
  }

  async function handleLogout() {
    try {
      await fetch(`${API_BASE}/auth/logout`, { method: "POST", credentials: "include" });
    } finally {
      authState = { checked: true, user: null };
      location.hash = "#/login";
    }
  }

  // ---------------------------------------------------------------------
  // Validation helpers
  // ---------------------------------------------------------------------
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function passwordRuleResults(pw) {
    return {
      len: pw.length >= 8,
      upper: /[A-Z]/.test(pw),
      lower: /[a-z]/.test(pw),
      num: /[0-9]/.test(pw),
      special: /[^A-Za-z0-9]/.test(pw),
    };
  }

  function setFieldError(inputEl, errorEl, message) {
    if (message) {
      inputEl.classList.add("invalid");
      errorEl.textContent = message;
      errorEl.classList.add("show");
    } else {
      inputEl.classList.remove("invalid");
      errorEl.textContent = "";
      errorEl.classList.remove("show");
    }
  }

  function setBanner(el, type, message) {
    el.className = "form-banner";
    if (message) {
      el.classList.add("show", type);
      el.textContent = message;
    }
  }

  function setLoading(btn, loading, labelWhileLoading) {
    btn.disabled = loading;
    btn.classList.toggle("is-loading", loading);
    if (loading) {
      btn.dataset.originalLabel = btn.dataset.originalLabel || btn.textContent;
      btn.textContent = labelWhileLoading;
    } else {
      btn.textContent = btn.dataset.originalLabel || btn.textContent;
    }
  }

  // ---------------------------------------------------------------------
  // Signup form
  // ---------------------------------------------------------------------
  const signupForm = document.getElementById("signupForm");
  const signupName = document.getElementById("signupName");
  const signupEmail = document.getElementById("signupEmail");
  const signupPassword = document.getElementById("signupPassword");
  const signupConfirm = document.getElementById("signupConfirm");
  const pwMeter = document.getElementById("pwMeter");
  const pwRules = document.getElementById("pwRules");
  const signupBanner = document.getElementById("signupBanner");

  signupPassword.addEventListener("input", () => {
    const results = passwordRuleResults(signupPassword.value);
    const metCount = Object.values(results).filter(Boolean).length;

    pwRules.querySelectorAll("li").forEach((li) => {
      li.classList.toggle("met", !!results[li.dataset.rule]);
    });

    pwMeter.className = "pw-meter";
    if (signupPassword.value.length > 0) {
      const tier = metCount <= 1 ? "s1" : metCount <= 3 ? "s2" : metCount === 4 ? "s3" : "s4";
      pwMeter.classList.add(tier);
    }
  });

  function validateSignup() {
    let ok = true;

    if (!signupName.value.trim()) {
      setFieldError(signupName, document.getElementById("signupNameError"), "Name is required.");
      ok = false;
    } else {
      setFieldError(signupName, document.getElementById("signupNameError"), "");
    }

    if (!signupEmail.value.trim()) {
      setFieldError(signupEmail, document.getElementById("signupEmailError"), "Email is required.");
      ok = false;
    } else if (!EMAIL_RE.test(signupEmail.value.trim())) {
      setFieldError(signupEmail, document.getElementById("signupEmailError"), "Enter a valid email address.");
      ok = false;
    } else {
      setFieldError(signupEmail, document.getElementById("signupEmailError"), "");
    }

    const results = passwordRuleResults(signupPassword.value);
    const allMet = Object.values(results).every(Boolean);
    if (!signupPassword.value) {
      setFieldError(signupPassword, document.getElementById("signupPasswordError"), "Password is required.");
      ok = false;
    } else if (!allMet) {
      setFieldError(signupPassword, document.getElementById("signupPasswordError"), "Password doesn't meet all requirements yet.");
      ok = false;
    } else {
      setFieldError(signupPassword, document.getElementById("signupPasswordError"), "");
    }

    if (!signupConfirm.value) {
      setFieldError(signupConfirm, document.getElementById("signupConfirmError"), "Please confirm your password.");
      ok = false;
    } else if (signupConfirm.value !== signupPassword.value) {
      setFieldError(signupConfirm, document.getElementById("signupConfirmError"), "Passwords do not match.");
      ok = false;
    } else {
      setFieldError(signupConfirm, document.getElementById("signupConfirmError"), "");
    }

    return ok;
  }

  [signupName, signupEmail, signupConfirm].forEach((el) => el.addEventListener("blur", validateSignup));

  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setBanner(signupBanner, "", "");
    if (!validateSignup()) return;

    const submitBtn = document.getElementById("signupSubmit");
    setLoading(submitBtn, true, "Creating account…");

    try {
      const res = await fetch(`${API_BASE}/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: signupName.value.trim(),
          email: signupEmail.value.trim(),
          password: signupPassword.value,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.errors) {
          if (data.errors.name) setFieldError(signupName, document.getElementById("signupNameError"), data.errors.name);
          if (data.errors.email) setFieldError(signupEmail, document.getElementById("signupEmailError"), data.errors.email);
          if (data.errors.password) setFieldError(signupPassword, document.getElementById("signupPasswordError"), data.errors.password);
        } else {
          setBanner(signupBanner, "error", data.error || "Something went wrong. Please try again.");
        }
        return;
      }

      setBanner(signupBanner, "success", "Account created! Redirecting to login…");
      signupForm.reset();
      pwMeter.className = "pw-meter";
      pwRules.querySelectorAll("li").forEach((li) => li.classList.remove("met"));
      setTimeout(() => { location.hash = "#/login"; }, 900);
    } catch {
      setBanner(signupBanner, "error", "Couldn't reach the server. Is the backend running?");
    } finally {
      setLoading(submitBtn, false);
    }
  });

  // ---------------------------------------------------------------------
  // Login form
  // ---------------------------------------------------------------------
  const loginForm = document.getElementById("loginForm");
  const loginEmail = document.getElementById("loginEmail");
  const loginPassword = document.getElementById("loginPassword");
  const loginBanner = document.getElementById("loginBanner");

  function validateLogin() {
    let ok = true;

    if (!loginEmail.value.trim()) {
      setFieldError(loginEmail, document.getElementById("loginEmailError"), "Email is required.");
      ok = false;
    } else if (!EMAIL_RE.test(loginEmail.value.trim())) {
      setFieldError(loginEmail, document.getElementById("loginEmailError"), "Enter a valid email address.");
      ok = false;
    } else {
      setFieldError(loginEmail, document.getElementById("loginEmailError"), "");
    }

    if (!loginPassword.value) {
      setFieldError(loginPassword, document.getElementById("loginPasswordError"), "Password is required.");
      ok = false;
    } else {
      setFieldError(loginPassword, document.getElementById("loginPasswordError"), "");
    }

    return ok;
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setBanner(loginBanner, "", "");
    if (!validateLogin()) return;

    const submitBtn = document.getElementById("loginSubmit");
    setLoading(submitBtn, true, "Logging in…");

    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include", // required to receive the httpOnly cookie
        body: JSON.stringify({
          email: loginEmail.value.trim(),
          password: loginPassword.value,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setBanner(loginBanner, "error", data.error || "Invalid email or password.");
        return;
      }

      authState = { checked: true, user: data.user };
      loginForm.reset();
      location.hash = "#/dashboard";
    } catch {
      setBanner(loginBanner, "error", "Couldn't reach the server. Is the backend running?");
    } finally {
      setLoading(submitBtn, false);
    }
  });

  // ---------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------
  renderRoute();
})();
