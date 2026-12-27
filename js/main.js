import { looksConfigured, loadError, isConfigured, supabase } from './lib/supabase.js';
import { rpc } from './lib/api.js';
import { escapeHtml } from './lib/dom.js';
import { renderConfigScreen, renderLogin, renderNoAccess } from './app/auth.js';
import { renderShell, initTheme } from './app/shell.js';
import { startRouter } from './app/router.js';

function buildAccess(raw) {
  const permissions = raw.permissions || [];
  const roles = raw.roles || [];
  return {
    profile: raw.profile || {},
    roles,
    permissions,
    can: (permission) => permissions.includes(permission),
    canAny: (...list) => list.some((permission) => permissions.includes(permission)),
  };
}

function renderFatal(app, title, message, actionLabel, action) {
  app.innerHTML = `
    <div class="setup-screen">
      <div class="setup-card">
        <h1>${escapeHtml(title)}</h1>
        <p class="small muted">${escapeHtml(message)}</p>
        <button type="button" class="btn btn-primary mt-md" id="fatal-action">${escapeHtml(actionLabel)}</button>
      </div>
    </div>`;
  app.querySelector('#fatal-action').addEventListener('click', action);
}

async function boot() {
  initTheme();
  const app = document.getElementById('app');
  if (!looksConfigured || loadError || !isConfigured || !supabase) {
    renderConfigScreen(app);
    return;
  }

  let session = null;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    session = data.session;
  } catch (error) {
    renderFatal(app, 'Cannot reach Supabase', error.message || 'Check the project URL and your network connection.', 'Reload', () => window.location.reload());
    return;
  }

  if (!session) {
    renderLogin(app);
    return;
  }

  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      window.location.hash = '';
      window.location.reload();
    }
  });

  try {
    const raw = await rpc('get_my_access');
    const access = buildAccess(raw);
    if (!access.permissions.length) {
      renderNoAccess(app, access);
      return;
    }
    renderShell(app, access);
    startRouter(access);
  } catch (error) {
    renderFatal(
      app,
      'Could not load your access',
      `${error.message || 'The access check failed.'} Make sure the SQL files in supabase/migrations were run in order.`,
      'Sign out',
      async () => {
        await supabase.auth.signOut();
        window.location.reload();
      },
    );
  }
}

boot();
