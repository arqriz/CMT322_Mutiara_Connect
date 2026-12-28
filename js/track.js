// My Reports: the signed-in user's reports, search by ticket ID, status and official response. Data comes from the server.
(function () {
  var STEPS = ['received', 'forwarded', 'action', 'resolved'];
  var esc = MC.esc;
  var reports = [];

  function pageMessage(html) {
    document.querySelector('main').insertAdjacentHTML('beforeend', html);
  }

  function loginNotice(text) {
    document.getElementById('search-form').closest('.section').hidden = true;
    document.getElementById('detail').hidden = true;
    document.getElementById('rows').closest('.section').hidden = true;
    pageMessage('<section class="section"><div class="card done-box"><h2>Log in to see your reports</h2><p style="margin:0 auto 1.25rem">' + text +
      '</p><a class="btn btn-primary" href="login.html?next=track.html">Log In / Register</a></div></section>');
  }

  function drawList() {
    document.getElementById('total').textContent = reports.length + (reports.length === 1 ? ' report' : ' reports');
    document.getElementById('rows').innerHTML = reports.length ? reports.map(function (r) {
      return '<tr><td><a class="ticket-link" href="#detail" data-id="' + esc(r.ticket) + '">' + esc(r.ticket) + '</a></td><td>' + esc(r.description) + '</td>' +
        '<td>' + esc(stationName(r.station)) + '</td><td><span class="pill pill-' + esc(r.status) + '">' + esc(STATUS_LABEL[r.status]) + '</span></td>' +
        '<td>' + esc(MC.when(r.updatedAt)) + '</td><td><button class="btn btn-outline btn-sm" type="button" data-id="' + esc(r.ticket) + '">View</button></td></tr>';
    }).join('') : '<tr><td colspan="6">You have not sent any reports yet. <a href="report.html">Report a concern</a>.</td></tr>';
  }

  function show(r) {
    document.getElementById('detail').hidden = false;
    document.getElementById('d-id').textContent = r.ticket;
    document.getElementById('d-meta').textContent = r.concern + ' · ' + stationName(r.station) + (r.landmark ? ' · ' + r.landmark : '');
    var pill = document.getElementById('d-pill');
    pill.className = 'pill pill-' + r.status; pill.textContent = STATUS_LABEL[r.status];
    document.getElementById('d-text').textContent = r.description;

    var photoBox = document.getElementById('d-photo');
    if (!photoBox) { photoBox = document.createElement('p'); photoBox.id = 'd-photo'; document.getElementById('d-text').after(photoBox); }
    photoBox.innerHTML = r.hasPhoto ? '<a href="/api/complaints/' + encodeURIComponent(r.ticket) + '/photo" target="_blank" rel="noopener">View the photo you attached</a>' : '';

    var reached = STEPS.indexOf(r.status);
    document.getElementById('d-steps').innerHTML = STEPS.map(function (s, i) {
      var h = (r.history || []).filter(function (x) { return x.status === s; })[0];
      return '<li class="' + (i < reached ? 'done' : i === reached ? (s === 'resolved' ? 'done' : 'current') : '') + '">' + esc(STATUS_LABEL[s]) + (h ? '<small>' + esc(MC.when(h.at)) + '</small>' : '') + '</li>';
    }).join('');
    document.getElementById('d-response').innerHTML = r.response
      ? '<h4>Official response</h4><p style="margin:0">' + esc(r.response) + '</p>'
      : '<h4>Official response</h4><p style="margin:0">No response yet. The responsible authority replies within 3 days of the report being forwarded.</p>';
    document.getElementById('detail').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Click a ticket or View button: use the list we already have, then ask the server for the latest copy.
  function open(id) {
    var local = reports.filter(function (r) { return r.ticket === id; })[0];
    if (local) show(local);
    MC.get('/api/complaints/' + encodeURIComponent(id)).then(function (r) { if (r.ok) show(r.data.complaint); });
  }

  document.getElementById('rows').addEventListener('click', function (e) {
    var b = e.target.closest('[data-id]'); if (!b) return;
    e.preventDefault();
    open(b.getAttribute('data-id'));
  });

  document.getElementById('search-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = document.getElementById('ticket').value.trim().toUpperCase();
    var err = document.getElementById('search-err');
    if (!/^MC-\d{4}-\d{5}$/.test(v)) { err.textContent = 'Ticket IDs look like MC-2026-04817.'; err.hidden = false; return; }
    MC.get('/api/complaints/' + encodeURIComponent(v)).then(function (r) {
      if (r.status === 401) { loginNotice('Your session has ended. Log in again to see your reports.'); return; }
      if (!r.ok) { err.textContent = r.data.message || 'No report found with ticket ID ' + v + '. Check the ID in your confirmation.'; err.hidden = false; return; }
      err.hidden = true;
      show(r.data.complaint);
    }, function () { err.textContent = MC.netError(); err.hidden = false; });
  });

  MC.initHeader().then(function (u) {
    if (!u) { loginNotice('Your reports are private, so please log in first.'); return; }
    if (u.role !== 'user') { loginNotice('Staff accounts do not have My Reports. Log in with a public account.'); return; }
    MC.get('/api/complaints/mine').then(function (r) {
      reports = r.ok ? r.data.complaints : [];
      drawList();
      var t = new URLSearchParams(location.search).get('ticket');
      if (t) { document.getElementById('ticket').value = t; open(t.toUpperCase()); }
    }, function () { document.getElementById('rows').innerHTML = '<tr><td colspan="6">' + esc(MC.netError()) + '</td></tr>'; });
  });
})();
