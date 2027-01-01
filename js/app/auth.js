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
        <p>Register employees, set salary, run the monthly payroll, and record payments in one simple place.</p>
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
          <li>Open SQL Editor and run the eleven files in <code>supabase/migrations/</code> in order: <code>0001</code>, <code>0002</code>, <code>0003</code>, <code>0004</code>, <code>0005</code>, <code>0006</code>, <code>0007</code>, <code>0008</code>, <code>0009</code>, <code>0010</code>, <code>0011</code>.</li>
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
            <p class="hint" style="text-align:right"><button type="button" class="btn btn-ghost btn-sm" id="open-forgot">Forgot password?</button></p>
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

          <form id="forgot-form" class="stack" hidden novalidate>
            <div class="field">
              <label for="forgot-email">Email</label>
              <input class="input" id="forgot-email" name="email" type="email" autocomplete="email" required>
            </div>
            <p class="form-error" id="forgot-error" role="alert" hidden></p>
            <p class="hint" id="forgot-sent" role="status" hidden></p>
            <button class="btn btn-primary btn-block" type="submit" id="forgot-button">Send reset link</button>
            <button class="btn btn-ghost btn-block" type="button" id="forgot-back">Back to sign in</button>
          </form>

          <p class="auth-switch" id="auth-switch-row">
            <span id="auth-switch-text">New user?</span>
            <button type="button" class="btn btn-ghost btn-sm" id="auth-switch">Create an account</button>
          </p>
        </div>
      </section>
    </div>`;

  const signInForm = container.querySelector('#sign-in-form');
  const signUpForm = container.querySelector('#sign-up-form');
  const forgotForm = container.querySelector('#forgot-form');
  const switchRow = container.querySelector('#auth-switch-row');
  const switchButton = container.querySelector('#auth-switch');
  const switchText = container.querySelector('#auth-switch-text');
  const title = container.querySelector('#auth-title');
  const hint = container.querySelector('#auth-hint');
  let mode = 'signin';

  const showMode = (next) => {
    mode = next;
    const signingIn = mode === 'signin';
    const signingUp = mode === 'signup';
    signInForm.hidden = !signingIn;
    signUpForm.hidden = !signingUp;
    forgotForm.hidden = mode !== 'forgot';
    switchRow.hidden = mode === 'forgot';
    title.textContent = signingIn ? 'Sign in' : signingUp ? 'Create account' : 'Reset password';
    hint.textContent = signingIn
      ? 'Use your work email and password.'
      : signingUp
        ? 'Create an account. An administrator assigns your role.'
        : 'Enter your work email. The app sends a reset link to that address.';
    switchText.textContent = signingIn ? 'New user?' : 'Already have an account?';
    switchButton.textContent = signingIn ? 'Create an account' : 'Sign in';
    container.querySelector(signingIn ? '#signin-email' : signingUp ? '#signup-name' : '#forgot-email').focus();
  };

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

  switchButton.addEventListener('click', () => showMode(mode === 'signin' ? 'signup' : 'signin'));
  container.querySelector('#open-forgot').addEventListener('click', () => showMode('forgot'));
  container.querySelector('#forgot-back').addEventListener('click', () => showMode('signin'));

  forgotForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errorBox = container.querySelector('#forgot-error');
    const sentBox = container.querySelector('#forgot-sent');
    const button = container.querySelector('#forgot-button');
    errorBox.hidden = true;
    sentBox.hidden = true;
    const email = forgotForm.email.value.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errorBox.textContent = 'Enter a valid email address.';
      errorBox.hidden = false;
      return;
    }
    button.disabled = true;
    button.textContent = 'Sending...';
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    button.disabled = false;
    button.textContent = 'Send reset link';
    if (error) {
      errorBox.textContent = error.message || 'Could not send the reset email.';
      errorBox.hidden = false;
      return;
    }
    sentBox.textContent = 'If an account exists for this email, a reset link is on its way. Open the link in the email, then enter a new password here. Check the spam folder if you do not see it.';
    sentBox.hidden = false;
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

export function renderResetPassword(container) {
  container.innerHTML = `
    <div class="auth-screen">
      ${brandBlock()}
      <section class="auth-panel">
        <div class="auth-card">
          <div class="auth-logo-mobile brand">
            <img src="assets/logo-mark.png" alt="SB Shah logo">
            <div><div class="brand-name">SB Shah Payroll</div></div>
          </div>
          <h2>Set a new password</h2>
          <p class="hint">Enter a new password for your account. Use at least 8 characters.</p>
          <form id="reset-password-form" class="stack" novalidate>
            <div class="field">
              <label for="reset-password">New password</label>
              <input class="input" id="reset-password" name="password" type="password" autocomplete="new-password" minlength="8" required>
            </div>
            <div class="field">
              <label for="reset-password-confirm">Repeat new password</label>
              <input class="input" id="reset-password-confirm" name="password_confirm" type="password" autocomplete="new-password" minlength="8" required>
            </div>
            <p class="form-error" id="reset-error" role="alert" hidden></p>
            <button class="btn btn-primary btn-block" type="submit" id="reset-button">Save new password</button>
          </form>
        </div>
      </section>
    </div>`;

  const form = container.querySelector('#reset-password-form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errorBox = container.querySelector('#reset-error');
    const button = container.querySelector('#reset-button');
    errorBox.hidden = true;
    const password = form.querySelector('#reset-password').value;
    const confirm = form.querySelector('#reset-password-confirm').value;
    if (password.length < 8) {
      errorBox.textContent = 'Use at least 8 characters for the new password.';
      errorBox.hidden = false;
      return;
    }
    if (password !== confirm) {
      errorBox.textContent = 'The two passwords do not match.';
      errorBox.hidden = false;
      return;
    }
    button.disabled = true;
    button.textContent = 'Saving...';
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      errorBox.textContent = error.message || 'Could not update the password.';
      errorBox.hidden = false;
      button.disabled = false;
      button.textContent = 'Save new password';
      return;
    }
    toast('Password updated. You are signed in.', 'success');
    window.location.hash = '';
    window.location.reload();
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
