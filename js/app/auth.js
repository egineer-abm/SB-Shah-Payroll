import { escapeHtml, toast } from '../lib/dom.js';
import { rpc } from '../lib/api.js';
import { supabase, loadError } from '../lib/supabase.js';

const moonIcon = '<svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 15.5A8.5 8.5 0 018.5 4 8.5 8.5 0 1020 15.5z"/></svg>';
const sunIcon = '<svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>';

function brandBlock() {
  return `
    <section class="auth-brand">
      <div>
        <div class="auth-brand-top">
          <img src="assets/logo-mark.png" alt="SB Shah logo">
          <div>
            <strong>SB Shah Construction</strong>
            <span>Sujawal Head Office</span>
          </div>
        </div>
      </div>
      <div>
        <h1>Payroll, kept on one clean ledger.</h1>
        <p>Register employees, set salary, run the monthly payroll, and record payments with a full audit trail.</p>
      </div>
      <ul class="auth-facts">
        <li><svg class="auth-fact-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>Employees and salary history</li>
        <li><svg class="auth-fact-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>Advances and monthly payroll runs</li>
        <li><svg class="auth-fact-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>Payments, payslips and reports</li>
        <li><svg class="auth-fact-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>PKR and Asia/Karachi time</li>
      </ul>
    </section>`;
}

export function renderConfigScreen(container) {
  container.innerHTML = `
    <div class="setup-screen">
      <div class="setup-card">
        <div class="brand">
          <img src="assets/logo-mark.png" alt="SB Shah logo">
          <div><div class="brand-name">SB Shah Payroll</div><div class="brand-sub">Secure setup</div></div>
        </div>
        <h1>Connect your Supabase project</h1>
        <p class="small muted">${escapeHtml(loadError || 'The app needs the project URL and publishable key before it can sign in.')}</p>
        <ol>
          <li>Create a project at <a class="link" href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">supabase.com/dashboard</a>.</li>
          <li>Open SQL Editor and run the five files in <code>supabase/migrations/</code> in order: <code>0001</code>, <code>0002</code>, <code>0003</code>, <code>0004</code>, <code>0005</code>.</li>
          <li>Copy the Project URL and the anon (publishable) key from Project Settings &gt; API.</li>
          <li>Paste them into <code>js/config.js</code> and reload this page.</li>
          <li>Create your account on the sign-in screen, then claim the first administrator setup.</li>
        </ol>
        <p class="small muted mt-md">Never put the <code>service_role</code> key in <code>js/config.js</code>. File upload is off in this MVP; all other data is stored in Supabase with row level security.</p>
      </div>
    </div>`;
}

export function renderLogin(container) {
  container.innerHTML = `
    <div class="auth-screen">
      ${brandBlock()}
      <section class="auth-panel">
        <button type="button" class="icon-btn theme-toggle auth-theme-toggle" id="auth-theme-toggle" aria-label="Switch to dark theme" title="Switch to dark theme">${moonIcon}${sunIcon}</button>
        <div class="auth-card">
          <div class="auth-logo-mobile brand">
            <img src="assets/logo-mark.png" alt="SB Shah logo">
            <div><div class="brand-name">SB Shah Payroll</div></div>
          </div>
          <h2 id="auth-title">Sign in</h2>
          <p class="hint" id="auth-hint">Use your work email and password.</p>

          <form id="sign-in-form" class="stack" novalidate>
            <div class="field">
              <label for="signin-email">Email</label>
              <input class="input" id="signin-email" name="email" type="email" autocomplete="email" required>
            </div>
            <div class="field">
              <label for="signin-password">Password</label>
              <input class="input" id="signin-password" name="password" type="password" autocomplete="current-password" required>
            </div>
            <p class="form-error" id="signin-error" role="alert" hidden></p>
            <button class="btn btn-primary btn-block" type="submit" id="signin-button">Sign in</button>
          </form>

          <form id="sign-up-form" class="stack" hidden novalidate>
            <div class="field">
              <label for="signup-name">Full name</label>
              <input class="input" id="signup-name" name="full_name" type="text" autocomplete="name" required>
            </div>
            <div class="field">
              <label for="signup-email">Email</label>
              <input class="input" id="signup-email" name="email" type="email" autocomplete="email" required>
            </div>
            <div class="field">
              <label for="signup-password">Password</label>
              <input class="input" id="signup-password" name="password" type="password" autocomplete="new-password" minlength="8" required>
              <span class="hint">Use at least 8 characters.</span>
            </div>
            <p class="form-error" id="signup-error" role="alert" hidden></p>
            <button class="btn btn-primary btn-block" type="submit" id="signup-button">Create account</button>
            <p class="hint">A new account starts with no permissions. A Super Admin must assign a role.</p>
          </form>

          <p class="auth-switch">
            <span id="auth-switch-text">New user?</span>
            <button type="button" class="btn btn-ghost btn-sm" id="auth-switch">Create an account</button>
          </p>
        </div>
      </section>
    </div>`;

  const signInForm = container.querySelector('#sign-in-form');
  const signUpForm = container.querySelector('#sign-up-form');
  const switchButton = container.querySelector('#auth-switch');
  const switchText = container.querySelector('#auth-switch-text');
  const title = container.querySelector('#auth-title');
  const hint = container.querySelector('#auth-hint');
  let mode = 'signin';

  const themeButton = container.querySelector('#auth-theme-toggle');
  const syncThemeButton = () => {
    const label = document.documentElement.dataset.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
    themeButton.setAttribute('aria-label', label);
    themeButton.setAttribute('title', label);
  };
  syncThemeButton();
  themeButton.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('sb-payroll-theme', next);
    } catch {
      // The theme still applies for this session when storage is blocked.
    }
    syncThemeButton();
  });

  switchButton.addEventListener('click', () => {
    mode = mode === 'signin' ? 'signup' : 'signin';
    const signingIn = mode === 'signin';
    signInForm.hidden = !signingIn;
    signUpForm.hidden = signingIn;
    title.textContent = signingIn ? 'Sign in' : 'Create account';
    hint.textContent = signingIn ? 'Use your work email and password.' : 'Create an account. An administrator assigns your role.';
    switchText.textContent = signingIn ? 'New user?' : 'Already have an account?';
    switchButton.textContent = signingIn ? 'Create an account' : 'Sign in';
    container.querySelector(signingIn ? '#signin-email' : '#signup-name').focus();
  });

  signInForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errorBox = container.querySelector('#signin-error');
    const button = container.querySelector('#signin-button');
    errorBox.hidden = true;
    const email = signInForm.email.value.trim();
    const password = signInForm.password.value;
    if (!email || !password) {
      errorBox.textContent = 'Enter your email and password.';
      errorBox.hidden = false;
      return;
    }
    button.disabled = true;
    button.textContent = 'Signing in...';
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      errorBox.textContent = error.message || 'Could not sign in.';
      errorBox.hidden = false;
      button.disabled = false;
      button.textContent = 'Sign in';
      return;
    }
    window.location.reload();
  });

  signUpForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errorBox = container.querySelector('#signup-error');
    const button = container.querySelector('#signup-button');
    errorBox.hidden = true;
    const fullName = signUpForm.full_name.value.trim();
    const email = signUpForm.email.value.trim();
    const password = signUpForm.password.value;
    if (fullName.length < 2 || !email || password.length < 8) {
      errorBox.textContent = 'Enter your name, a valid email and a password of at least 8 characters.';
      errorBox.hidden = false;
      return;
    }
    button.disabled = true;
    button.textContent = 'Creating account...';
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
    if (error) {
      errorBox.textContent = error.message || 'Could not create the account.';
      errorBox.hidden = false;
      button.disabled = false;
      button.textContent = 'Create account';
      return;
    }
    if (data.session) {
      window.location.reload();
      return;
    }
    toast('Account created. Check your email to confirm, then sign in.', 'success');
    button.disabled = false;
    button.textContent = 'Create account';
    signUpForm.reset();
  });
}

export function renderNoAccess(container, access) {
  const hasAnyRole = (access.roles || []).length > 0;
  container.innerHTML = `
    <div class="setup-screen">
      <div class="setup-card">
        <h1>${hasAnyRole ? 'No permissions assigned yet' : 'Finish first-time setup'}</h1>
        <p class="small muted">
          ${hasAnyRole
    ? 'Your account has a role, but that role has no permissions yet. Ask the Super Admin to assign the right role.'
    : 'No administrator exists yet. Claim the first Super Admin account now. After this, setup is locked and roles are assigned from Settings.'}
        </p>
        ${hasAnyRole ? '' : '<button type="button" class="btn btn-primary mt-md" id="bootstrap-admin">Claim first administrator setup</button>'}
        <p class="form-error mt-sm" id="bootstrap-error" role="alert" hidden></p>
        <div class="row mt-md">
          <button type="button" class="btn" id="no-access-signout">Sign out</button>
        </div>
      </div>
    </div>`;
  container.querySelector('#no-access-signout').addEventListener('click', async () => {
    await supabase.auth.signOut();
    window.location.hash = '';
    window.location.reload();
  });
  const button = container.querySelector('#bootstrap-admin');
  if (button) {
    button.addEventListener('click', async () => {
      const errorBox = container.querySelector('#bootstrap-error');
      errorBox.hidden = true;
      button.disabled = true;
      button.textContent = 'Setting up...';
      try {
        await rpc('bootstrap_first_admin');
        toast('You are now the Super Admin. Reloading...', 'success');
        window.location.reload();
      } catch (error) {
        errorBox.textContent = error.message || 'Setup failed.';
        errorBox.hidden = false;
        button.disabled = false;
        button.textContent = 'Claim first administrator setup';
      }
    });
  }
}
