/* Editor sign-in gate. Include after the page's firebase.initializeApp() call.
   Covers the page until the editor signs in with their Firebase email/password account,
   so the database rules can require a login for writes (".write": "auth != null").
   Sign-in is per Firebase project: the music and main-site editors each ask once, then remember it. */
(function () {
  var PROJECT_NAMES = {
    'mainsite-eb919': 'main site',
    'music-database-3ee0a': 'music database'
  };

  var CSS = [
    '.auth-gate{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:16px;background:var(--console-bg,#111315)}',
    '.auth-card{width:100%;max-width:360px;padding:28px 24px;border:1px solid var(--console-border,#3a3639);border-radius:10px;background:var(--console-surface,#1c1f22);color:var(--console-ink,#f1eeee);box-shadow:0 12px 40px rgba(0,0,0,.35)}',
    '.auth-card h1{margin:0 0 4px;font-size:20px;letter-spacing:1px}',
    '.auth-card p{margin:0 0 18px;color:var(--console-muted,#b0a7a9);font-size:13px}',
    '.auth-card label{display:block;margin:0 0 6px;font-size:12px;letter-spacing:1px;color:var(--console-muted,#b0a7a9)}',
    '.auth-card input{display:block;width:100%;box-sizing:border-box;height:44px;margin:0 0 14px;padding:0 12px;border:1px solid var(--console-border,#3a3639);border-radius:6px;background:var(--console-control,#25282b);color:inherit;font:inherit;font-size:16px}',
    '.auth-card button{width:100%;height:44px;border:0;border-radius:6px;background:var(--console-accent,#922638);color:#fff;font:inherit;font-weight:700;letter-spacing:1px;cursor:pointer}',
    '.auth-card button:hover{background:var(--console-accent-hover,#ad2b40)}',
    '.auth-card button:disabled{opacity:.6;cursor:wait}',
    '.auth-card .auth-google{display:flex;align-items:center;justify-content:center;gap:10px;background:#fff;color:#1f1f1f;font-weight:600;letter-spacing:0}',
    '.auth-card .auth-google:hover{background:#ececec}',
    '.auth-google svg{width:18px;height:18px;flex-shrink:0}',
    '.auth-divider{display:flex;align-items:center;gap:10px;margin:16px 0;color:var(--console-muted,#b0a7a9);font-size:12px;letter-spacing:1px}',
    '.auth-divider::before,.auth-divider::after{content:"";flex:1;height:1px;background:var(--console-border,#3a3639)}',
    '.auth-error{min-height:18px;margin-top:12px;color:#ff8a8a;font-size:13px}',
    '.auth-signout{position:fixed;right:16px;bottom:16px;z-index:2147483646;padding:8px 12px;border:1px solid var(--console-border,#3a3639);border-radius:6px;background:var(--console-surface,#1c1f22);color:var(--console-muted,#b0a7a9);font:inherit;font-size:12px;cursor:pointer}',
    '.auth-gate[hidden],.auth-signout[hidden]{display:none}',
    '.auth-signout:hover{color:var(--console-ink,#f1eeee);border-color:var(--console-border-strong,#70404a)}'
  ].join('\n');

  var style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  var gate = document.createElement('div');
  gate.className = 'auth-gate';
  gate.innerHTML = '<div class="auth-card"><p>Checking sign-in...</p></div>';
  document.body.appendChild(gate);

  if (typeof firebase === 'undefined' || !firebase.apps.length) {
    gate.querySelector('p').textContent = 'Firebase did not load. Check your connection and refresh.';
    return;
  }

  var projectId = firebase.app().options.projectId;
  var projectName = PROJECT_NAMES[projectId] || projectId;

  // Load the auth SDK at the same version as the page's Firebase app SDK.
  var sdk = document.createElement('script');
  sdk.src = 'https://www.gstatic.com/firebasejs/' + firebase.SDK_VERSION + '/firebase-auth-compat.js';
  sdk.onload = start;
  sdk.onerror = function () {
    gate.querySelector('p').textContent = 'The sign-in service did not load. Check your connection and refresh.';
  };
  document.head.appendChild(sdk);

  function friendlyError(error) {
    switch (error && error.code) {
      case 'auth/invalid-credential':
      case 'auth/invalid-login-credentials':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
      case 'auth/invalid-email':
        return 'Email or password is incorrect.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Wait a few minutes and try again.';
      case 'auth/operation-not-allowed':
        return 'That sign-in method is not turned on for the ' + projectName + ' Firebase project.';
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return '';
      case 'auth/unauthorized-domain':
        return 'This website is not on the Authorized domains list for the ' + projectName + ' Firebase project.';
      case 'auth/account-exists-with-different-credential':
        return 'This email already signs in with a password. Use email and password instead.';
      case 'auth/network-request-failed':
        return 'Network error. Check your connection.';
      default:
        return (error && error.message) || 'Sign-in failed.';
    }
  }

  function showForm() {
    gate.innerHTML =
      '<form class="auth-card" novalidate>' +
        '<h1>EDITOR SIGN-IN</h1>' +
        '<p>Sign in to the ' + projectName + ' to publish changes.</p>' +
        '<button type="button" class="auth-google">' + GOOGLE_ICON + 'Sign in with Google</button>' +
        '<div class="auth-divider">OR</div>' +
        '<label for="authEmail">EMAIL</label>' +
        '<input id="authEmail" type="email" autocomplete="username" required />' +
        '<label for="authPassword">PASSWORD</label>' +
        '<input id="authPassword" type="password" autocomplete="current-password" required />' +
        '<button type="submit" class="auth-submit">Sign in</button>' +
        '<div class="auth-error" aria-live="polite"></div>' +
      '</form>';
    var form = gate.querySelector('form');
    var button = form.querySelector('.auth-submit');
    var googleBtn = form.querySelector('.auth-google');
    var errorLine = form.querySelector('.auth-error');
    form.querySelector('#authEmail').focus();

    googleBtn.addEventListener('click', function () {
      var provider = new firebase.auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      googleBtn.disabled = true;
      errorLine.textContent = '';
      firebase.auth().signInWithPopup(provider).catch(function (error) {
        // Some phones block popups; fall back to a full-page redirect.
        if (error && error.code === 'auth/popup-blocked') {
          return firebase.auth().signInWithRedirect(provider);
        }
        throw error;
      }).catch(function (error) {
        googleBtn.disabled = false;
        errorLine.textContent = friendlyError(error);
      });
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var email = form.querySelector('#authEmail').value.trim();
      var password = form.querySelector('#authPassword').value;
      if (!email || !password) { errorLine.textContent = 'Enter your email and password.'; return; }
      button.disabled = true;
      button.textContent = 'Signing in...';
      errorLine.textContent = '';
      firebase.auth().signInWithEmailAndPassword(email, password).catch(function (error) {
        button.disabled = false;
        button.textContent = 'Sign in';
        errorLine.textContent = friendlyError(error);
      });
    });
  }

  var GOOGLE_ICON = '<svg viewBox="0 0 48 48" aria-hidden="true">' +
    '<path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>' +
    '<path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>' +
    '<path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>' +
    '<path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>' +
    '</svg>';

  var signOutBtn = null;

  function start() {
    // Surface errors from the redirect fallback used when a Google popup is blocked.
    firebase.auth().getRedirectResult().catch(function (error) {
      var errorLine = gate.querySelector('.auth-error');
      if (errorLine) errorLine.textContent = friendlyError(error);
    });
    firebase.auth().onAuthStateChanged(function (user) {
      if (user) {
        gate.hidden = true;
        if (!signOutBtn) {
          signOutBtn = document.createElement('button');
          signOutBtn.type = 'button';
          signOutBtn.className = 'auth-signout';
          signOutBtn.textContent = 'Sign out';
          signOutBtn.addEventListener('click', function () { firebase.auth().signOut(); });
          document.body.appendChild(signOutBtn);
        }
        signOutBtn.title = 'Signed in as ' + (user.email || 'editor');
        signOutBtn.hidden = false;
      } else {
        if (signOutBtn) signOutBtn.hidden = true;
        gate.hidden = false;
        showForm();
      }
    });
  }
})();
