// Report a Concern: three-step form with checks, review and a ticket ID.
(function () {
  var form = document.getElementById('report-form');
  var desc = document.getElementById('desc');
  var station = document.getElementById('station');
  var photo = document.getElementById('photo');
  var user = { name: '', email: '' };   // filled from the server once we know who is logged in

  STATIONS.forEach(function (s) { station.insertAdjacentHTML('beforeend', '<option value="' + s[0] + '">' + s[0] + ' ' + s[1] + '</option>'); });
  var pre = new URLSearchParams(location.search).get('station');
  if (pre) station.value = pre;

  desc.addEventListener('input', function () { document.getElementById('desc-count').textContent = desc.value.length + ' of 600 characters'; });

  function chosenType() { var r = form.querySelector('input[name="type"]:checked'); return r ? r.value : ''; }
  function field(el, bad, text) {
    var f = el.closest('.field'); f.classList.toggle('has-error', bad);
    var old = f.querySelector('.error-text'); if (old && old.id === '') old.remove();
    if (bad) f.insertAdjacentHTML('beforeend', '<span class="error-text">' + text + '</span>');
    return !bad;
  }
  var esc = MC.esc;

  function valid(step) {
    if (step === 1) {
      var t = !!chosenType();
      document.getElementById('type-err').hidden = t;
      var d = field(desc, desc.value.trim().length < 20, 'Write at least 20 characters so the team understands the problem.');
      return t && d;
    }
    if (step === 2) {
      var a = field(station, !station.value, 'Choose the nearest station.');
      var b = field(document.getElementById('landmark'), document.getElementById('landmark').value.trim().length < 3, 'Add a road or landmark.');
      return a && b;
    }
    return true;
  }

  function show(step) {
    form.querySelectorAll('.step').forEach(function (s) { s.hidden = +s.getAttribute('data-step') !== step; });
    document.querySelectorAll('#steps li').forEach(function (li, i) {
      li.className = i + 1 < step ? 'done' : i + 1 === step ? 'current' : '';
    });
    if (step === 3) review();
    var h = form.querySelector('.step[data-step="' + step + '"] h2');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus(); }
  }

  function review() {
    var rows = [['Type of concern', chosenType()], ['Description', esc(desc.value.trim())], ['Nearest station', stationName(station.value)],
                ['Road or landmark', esc(document.getElementById('landmark').value.trim())],
                ['Photo', photo.files[0] ? esc(photo.files[0].name) : 'No photo added'], ['Reported by', esc(user.name) + ' (' + esc(user.email) + ')']];
    document.getElementById('review').innerHTML = rows.map(function (r) { return '<tr><th scope="row">' + r[0] + '</th><td>' + r[1] + '</td></tr>'; }).join('');
  }

  photo.addEventListener('change', function () {
    var f = photo.files[0], err = document.getElementById('photo-err');
    var bad = f && (!/image\/(jpeg|png)/.test(f.type) || f.size > 5 * 1024 * 1024);
    err.textContent = bad ? 'Choose a JPG or PNG image of 5 MB or less.' : '';
    err.hidden = !bad;
    if (bad) photo.value = '';
    review();
  });

  form.addEventListener('click', function (e) {
    var b = e.target.closest('[data-next]'); if (!b) return;
    var to = +b.getAttribute('data-next');
    var from = +b.closest('.step').getAttribute('data-step');
    if (to > from && !valid(from)) return;
    show(to);
  });

  // Show messages the server sent for each field, on the step where that field lives.
  function showServerErrors(fields) {
    var map = { type: 1, description: 1, station: 2, landmark: 2, photo: 3 };
    var first = 9;
    if (fields.type) { document.getElementById('type-err').hidden = false; first = Math.min(first, 1); }
    if (fields.description) { field(desc, true, fields.description); first = Math.min(first, 1); }
    if (fields.station) { field(station, true, fields.station); first = Math.min(first, 2); }
    if (fields.landmark) { field(document.getElementById('landmark'), true, fields.landmark); first = Math.min(first, 2); }
    if (fields.photo) { var pe = document.getElementById('photo-err'); pe.textContent = fields.photo; pe.hidden = false; first = Math.min(first, 3); }
    if (first < 9) show(first);
  }

  function gate(title, text) {
    form.hidden = true;
    var old = document.getElementById('login-gate'); if (old) old.remove();
    form.insertAdjacentHTML('beforebegin', '<div class="done-box" id="login-gate"><h2>' + title + '</h2><p style="margin:0 auto 1.25rem">' + text + '</p>' +
      '<a class="btn btn-primary" href="login.html?next=report.html">Log In / Register</a></div>');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = form.querySelector('button[type="submit"]');
    var data = new FormData();
    data.append('type', chosenType());
    data.append('description', desc.value.trim());
    data.append('station', station.value);
    data.append('landmark', document.getElementById('landmark').value.trim());
    if (photo.files[0]) data.append('photo', photo.files[0]);
    btn.disabled = true;
    MC.post('/api/complaints', data).then(function (r) {
      btn.disabled = false;
      if (r.status === 401) { gate('Your session has ended', 'Log in again to send your report. Your answers are not saved, so copy a long description first.'); return; }
      if (r.status === 400 && r.data.fields) { showServerErrors(r.data.fields); return; }
      if (!r.ok) { alert_(r.data.message || 'Your report could not be sent. Try again.'); return; }
      var id = r.data.complaint.ticket;
      document.getElementById('ticket').textContent = id;
      document.getElementById('track-link').href = 'track.html?ticket=' + encodeURIComponent(id);
      show(4);
    }, function () { btn.disabled = false; alert_(MC.netError()); });
  });

  // Inline notice above the buttons (no pop-up boxes).
  function alert_(text) {
    var box = document.getElementById('submit-err');
    if (!box) { box = document.createElement('p'); box.id = 'submit-err'; box.className = 'error-text'; form.querySelector('.step[data-step="3"] .wizard-nav').before(box); }
    box.textContent = text; box.hidden = false;
  }

  // Only logged-in citizens can report. Everyone else is sent to log in first.
  MC.initHeader().then(function (u) {
    if (!u) gate('Log in to report a concern', 'You need an account so we can send you updates and show the report under My Reports.');
    else if (u.role !== 'user') gate('Staff accounts cannot send reports', 'Log in with a public account to report a concern.');
    else user = u;
  });
})();
