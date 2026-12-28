// Mutiara Connect – talks to the server (Part B). Loaded before login.js, report.js and track.js.
var MC = (function () {
  var csrf = null;
  var user;            // undefined = not asked yet, null = not logged in

  function getToken() {
    if (csrf) return Promise.resolve(csrf);
    return fetch('/api/csrf-token', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) { csrf = j.token; return csrf; });
  }

  // Resolves to { ok, status, data }. Only rejects when the server cannot be reached at all.
  function request(method, url, body, retry) {
    var opts = { method: method, credentials: 'same-origin', headers: {} };
    if (body instanceof FormData) opts.body = body;
    else if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    var needsToken = method !== 'GET';
    return (needsToken ? getToken() : Promise.resolve()).then(function (t) {
      if (t) opts.headers['X-CSRF-Token'] = t;
      return fetch(url, opts);
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (res.status === 403 && data.error === 'csrf' && !retry) { csrf = null; return request(method, url, body, true); }
        return { ok: res.ok, status: res.status, data: data };
      });
    });
  }

  function me() {
    if (user !== undefined) return Promise.resolve(user);
    return request('GET', '/api/auth/me').then(function (r) { user = r.data.user || null; return user; }, function () { user = null; return null; });
  }

  function netError() { return 'Cannot reach the server. Check your connection and try again.'; }

  // "12 Nov 2026, 10.15 am" in Penang time
  function when(iso) {
    var d = new Date(iso);
    var date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' });
    var time = d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kuala_Lumpur' }).replace(':', '.');
    return date + ', ' + time;
  }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Turns the header "Log In / Register" button into "Log out" once the visitor is signed in.
  function initHeader() {
    return me().then(function (u) {
      var link = document.querySelector('.top-actions a[href="login.html"]');
      if (!u || !link) return u;
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn btn-outline btn-sm';
      btn.textContent = 'Log out (' + u.name.split(' ')[0] + ')';
      btn.addEventListener('click', function () {
        request('POST', '/api/auth/logout').then(function () { csrf = null; user = null; location.href = 'index.html'; });
      });
      link.replaceWith(btn);
      return u;
    });
  }

  return {
    get: function (url) { return request('GET', url); },
    post: function (url, body) { return request('POST', url, body); },
    setToken: function (t) { csrf = t; },
    forgetUser: function () { user = undefined; },
    me: me, initHeader: initHeader, when: when, esc: esc, netError: netError
  };
})();
