(function () {
  // ---------- راهنمای نام کشور/منطقه زیر نشانگر
  var tip = null;
  document.querySelectorAll('.map-stage .map, .map-box .map').forEach(function (svg) {
    if (window.matchMedia && matchMedia('(hover: none)').matches) return;
    svg.addEventListener('mousemove', function (e) {
      var path = e.target.closest && e.target.closest('[data-name]');
      var name = path && path.getAttribute('data-name');
      if (!name) { hide(); return; }
      if (!tip) { tip = document.createElement('div'); tip.className = 'map-tip'; document.body.appendChild(tip); }
      tip.textContent = name;
      tip.style.left = e.clientX + 'px';
      tip.style.top = e.clientY + 'px';
      tip.hidden = false;
    });
    svg.addEventListener('mouseleave', hide);
  });
  function hide() { if (tip) tip.hidden = true; }

  // ---------- بستن منوی زبان با کلیک بیرون
  document.addEventListener('click', function (e) {
    document.querySelectorAll('details.langs[open], details.menu[open]').forEach(function (d) {
      if (!d.contains(e.target)) d.removeAttribute('open');
    });
  });

  // ---------- جستجو، سمت مرورگر (تا روی نسخهٔ ایستا هم کار کند)
  var cfg = window.SEARCH_I18N;
  var box = document.querySelector('.search-box input[name=q]');
  var out = document.getElementById('search-results');
  var status = document.getElementById('search-status');
  if (!cfg || !box || !out) return;

  var rows = null, pending = null;
  function load() {
    if (rows) return Promise.resolve(rows);
    return fetch(cfg.index).then(function (r) { return r.json(); }).then(function (d) { rows = d; return d; });
  }

  // متن را برای مقایسه ساده می‌کند: حروف کوچک، بدون اعراب، با «ی/ک» یکدست
  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
      .replace(/[ً-ْ‌]/g, '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  function render(q) {
    var query = norm(q).trim();
    if (!query) { out.innerHTML = ''; status.textContent = cfg.hint; return; }
    load().then(function (data) {
      var words = query.split(/\s+/);
      var hits = data.filter(function (r) {
        var hay = norm([r.t, r.s, r.a, r.c, r.r].join(' '));
        return words.every(function (w) { return hay.indexOf(w) >= 0; });
      });
      status.textContent = hits.length ? cfg.results.replace('{n}', hits.length.toLocaleString(cfg.lang === 'fa' ? 'fa-IR' : cfg.lang)) : cfg.none;
      out.innerHTML = hits.map(function (r) {
        var img = r.i
          ? '<img class="card-img" src="/caravanways-site/media/' + r.i + '-sm.webp" alt="" loading="lazy">'
          : '<span class="card-img noimg"></span>';
        return '<article class="card"><a class="card-link" href="' + r.u + '">' + img +
          '<span class="card-body"><span class="meta">' + esc(r.c) + (r.r ? ' · ' + esc(r.r) : '') + '</span>' +
          '<span class="card-title">' + esc(r.t) + '</span>' +
          (r.s ? '<span class="summary">' + esc(r.s) + '</span>' : '') +
          '<span class="meta">' + esc(r.a) + '</span></span></a></article>';
      }).join('');
    }).catch(function () { status.textContent = cfg.none; });
  }

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // فرم جستجو در این صفحه بدون رفت‌وبرگشت به سرور کار می‌کند
  box.form.addEventListener('submit', function (e) {
    e.preventDefault();
    history.replaceState(null, '', box.value ? '?q=' + encodeURIComponent(box.value) : location.pathname);
    render(box.value);
  });
  box.addEventListener('input', function () {
    clearTimeout(pending);
    pending = setTimeout(function () { render(box.value); }, 150);
  });

  var initial = new URLSearchParams(location.search).get('q');
  if (initial) { box.value = initial; render(initial); }
  box.focus();
})();

// ---------- عضویت در خبرنامه (صفحهٔ /subscribe/)
(function () {
  var cfg = window.SUBSCRIBE_I18N;
  var form = document.getElementById('subscribe-form');
  var confirmForm = document.getElementById('confirm-form');
  var note = document.getElementById('subscribe-note');
  if (!cfg || !form) return;
  var email = '';
  // ایمیلی که در کارت عضویت صفحهٔ اول نوشته شده
  var pre = new URLSearchParams(location.search).get('email');
  if (pre) form.email.value = pre;

  function say(text, kind) {
    note.textContent = text;
    note.className = 'form-note ' + (kind || '');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var data = { name: form.name.value.trim(), email: form.email.value.trim(), lang: cfg.lang };
    if (!data.name || !data.email) return;
    say('…');
    fetch('/api/subscribe', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data),
    }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, b: b }; }); })
      .then(function (res) {
        if (!res.ok) return say(cfg.failed, 'bad');
        if (res.b.already) return say(cfg.already, 'ok');
        email = data.email;
        form.hidden = true;
        confirmForm.hidden = false;
        say(cfg.sent);
        confirmForm.code.focus();
      }).catch(function () { say(cfg.failed, 'bad'); });
  });

  confirmForm.addEventListener('submit', function (e) {
    e.preventDefault();
    say('…');
    fetch('/api/subscribe/confirm', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: email, code: confirmForm.code.value.trim() }),
    }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, b: b }; }); })
      .then(function (res) {
        if (!res.ok) return say(cfg.wrong, 'bad');
        confirmForm.hidden = true;
        say(cfg.done, 'ok');
      }).catch(function () { say(cfg.failed, 'bad'); });
  });
})();

// ---------- لایک و نظر (صفحهٔ سفرنامه)
(function () {
  var cfg = window.SOCIAL_I18N;
  if (!cfg) return;

  var btn = document.querySelector('.like-btn');
  if (btn) {
    btn.addEventListener('click', function () {
      btn.disabled = true;
      fetch('/api/posts/' + encodeURIComponent(btn.dataset.post) + '/like', { method: 'POST' })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          btn.classList.toggle('on', d.mine);
          btn.setAttribute('aria-pressed', d.mine ? 'true' : 'false');
          btn.querySelector('.heart').textContent = d.mine ? '♥' : '♡';
          btn.querySelector('.like-label').textContent = d.mine ? cfg.liked : cfg.like;
          btn.querySelector('.like-count').textContent =
            Number(d.count).toLocaleString(cfg.lang === 'fa' ? 'fa-IR' : cfg.lang);
        })
        .catch(function () {})
        .then(function () { btn.disabled = false; });
    });
  }

  var form = document.getElementById('comment-form');
  var note = document.getElementById('comment-note');
  if (!form) return;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var body = { name: form.name.value.trim(), body: form.body.value.trim(), lang: cfg.lang };
    if (!body.body) return;
    note.textContent = '…';
    note.className = 'form-note';
    fetch('/api/posts/' + encodeURIComponent(form.dataset.post) + '/comments', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }).then(function (r) {
      if (!r.ok) throw new Error('failed');
      form.reset();
      note.textContent = cfg.thanks;
      note.className = 'form-note ok';
    }).catch(function () {
      note.textContent = cfg.failed;
      note.className = 'form-note bad';
    });
  });
})();

// ---------- فرستادن سفرنامه برای دیگران
(function () {
  var btn = document.querySelector('.share .sh-copy');
  if (!btn) return;
  var canShare = typeof navigator.share === 'function';
  if (canShare) btn.textContent = btn.dataset.share;

  btn.addEventListener('click', function () {
    if (canShare) {
      navigator.share({ title: btn.dataset.title, url: btn.dataset.url }).catch(function () {});
      return;
    }
    copy(btn.dataset.url).then(function () {
      btn.textContent = btn.dataset.copied;
      btn.classList.add('done');
      setTimeout(function () {
        btn.textContent = btn.dataset.copy;
        btn.classList.remove('done');
      }, 2000);
    });
  });

  // روی http (بدون گواهی) کلیپ‌بورد مرورگر کار نمی‌کند؛ راه قدیمی جایگزینش است
  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) { /* بی‌خیال */ }
      document.body.removeChild(ta);
      resolve();
    });
  }
})();

// ---------- درخواست نویسندگی
// فرم با multipart می‌رود، چون ممکن است عکس هم داشته باشد. اول یک کد به ایمیل
// می‌رود تا مطمئن شویم نشانی مال خودش است؛ بعد مدیر درخواست را می‌بیند.
(function () {
  var cfg = window.APPLY_I18N;
  var form = document.getElementById('apply-form');
  var confirmForm = document.getElementById('apply-confirm');
  var note = document.getElementById('apply-note');
  if (!cfg || !form) return;
  var email = '';
  var MAX_PHOTO = 10 * 1024 * 1024;

  function fieldError(key, message) {
    var field = form.elements.namedItem(key === 'lang' ? 'lang_native' : key);
    var text = message || (cfg.errors || {})[key] || cfg.failed;
    say(text, 'bad');
    if (!field) return;
    field.setAttribute('aria-invalid', 'true');
    var id = 'apply-error-' + key;
    var error = document.getElementById(id);
    if (!error) {
      error = document.createElement('span');
      error.id = id;
      error.className = 'field-error';
      field.insertAdjacentElement('afterend', error);
    }
    error.textContent = text;
    field.setAttribute('aria-describedby', id);
    field.focus();
  }
  form.addEventListener('input', function (e) {
    e.target.removeAttribute('aria-invalid');
    var id = e.target.getAttribute('aria-describedby');
    if (id && id.indexOf('apply-error-') === 0) {
      var error = document.getElementById(id);
      if (error) error.textContent = '';
      e.target.removeAttribute('aria-describedby');
    }
  });

  function say(text, kind) {
    note.textContent = text;
    note.className = 'form-note ' + (kind || '');
  }

  /** وقتی روی نسخهٔ ایستا باز شده، فرستادن ممکن نیست؛ راه سایت اصلی را نشان بده */
  function offsite() {
    note.textContent = cfg.offsite + ' ';
    note.className = 'form-note bad';
    var a = document.createElement('a');
    a.href = cfg.offsiteUrl;
    a.textContent = cfg.offsiteUrl;
    note.appendChild(a);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var fields = form.elements;
    if (!fields.namedItem('name').value.trim()) return fieldError('name');
    if (!fields.email.value.trim() || !fields.email.validity.valid) return fieldError('email');
    if (!fields.lang_native.value) return fieldError('lang');
    if (!fields.about.value.trim()) return fieldError('about');
    var photo = fields.photo.files[0];
    if (photo && photo.size > MAX_PHOTO) return fieldError('photo', cfg.tooBig);

    var data = new FormData();
    data.append('name', form.elements.namedItem('name').value.trim());
    data.append('email', form.email.value.trim());
    data.append('lang_native', form.lang_native.value);
    data.append('lang_form', cfg.lang);
    data.append('country', form.country.value);
    data.append('about', form.about.value.trim());
    data.append('links', form.links.value.trim());
    if (photo) data.append('photo', photo);

    say('…');
    fetch('/api/apply', { method: 'POST', body: data })
      .then(function (r) {
        if (r.status === 404) return { offsite: true };
        return r.json().then(function (b) { return { ok: r.ok, b: b }; });
      })
      .then(function (res) {
        if (res.offsite) return offsite();
        if (!res.ok) {
          var key = res.b && res.b.error;
          if (cfg.errors && cfg.errors[key]) return fieldError(key);
          return say(cfg.failed, 'bad');
        }
        if (res.b.already) return say(cfg.already, 'ok');
        email = form.email.value.trim();
        form.hidden = true;
        confirmForm.hidden = false;
        say(cfg.sent);
        confirmForm.code.focus();
      })
      .catch(function () { say(cfg.failed, 'bad'); });
  });

  confirmForm.addEventListener('submit', function (e) {
    e.preventDefault();
    say('…');
    fetch('/api/apply/confirm', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: email, code: confirmForm.code.value.trim() }),
    }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, b: b }; }); })
      .then(function (res) {
        if (!res.ok) return say(cfg.wrong, 'bad');
        confirmForm.hidden = true;
        say(cfg.done, 'ok');
      }).catch(function () { say(cfg.failed, 'bad'); });
  });
})();

// ---------- زیرنویس عکس‌ها: پاراگرافی که فقط یک متن کج دارد و درست بعد از عکس/ویدئو آمده
// Native selects retain keyboard and screen-reader support after filtering.
document.querySelectorAll('[data-filter-select]').forEach(function (input) {
  var select = document.getElementById(input.dataset.filterSelect);
  if (!select) return;
  var options = Array.from(select.options).map(function (o) { return { value: o.value, text: o.textContent }; });
  var count = document.createElement('span');
  count.className = 'filter-count';
  count.setAttribute('role', 'status');
  input.insertAdjacentElement('afterend', count);
  input.hidden = false;
  function normalize(s) { return s.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک'); }
  input.addEventListener('input', function () {
    var selected = select.value;
    var query = normalize(input.value.trim());
    var matches = options.filter(function (o) { return !o.value || o.value === selected || normalize(o.text).includes(query); });
    select.replaceChildren.apply(select, matches.map(function (o) { return new Option(o.text, o.value, false, o.value === selected); }));
    var template = (window.APPLY_I18N || {}).matches || '{n}';
    count.textContent = template.replace('{n}', matches.filter(function (o) { return o.value; }).length);
  });
});

// The floating shortcut yields to content, controls, the keyboard and footer.
(function () {
  var fab = document.querySelector('.ask-fab');
  if (!fab || document.body.classList.contains('home')) return;
  var queued = false;
  function update() {
    queued = false;
    var rect = fab.getBoundingClientRect();
    function overlaps(node) {
      var r = node.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.left < rect.right + 8 && r.right > rect.left - 8 && r.top < rect.bottom + 8 && r.bottom > rect.top - 8;
    }
    var focused = document.activeElement;
    var blocked = !!document.querySelector('dialog[open], .lb:not([hidden])') ||
      (focused && /^(INPUT|TEXTAREA|SELECT)$/.test(focused.tagName)) ||
      Array.from(document.querySelectorAll('footer, main p, main a, main button, main input, main textarea, main select, main h1, main h2, main h3')).some(overlaps);
    fab.classList.toggle('obstructed', !!blocked);
    fab.setAttribute('aria-hidden', blocked ? 'true' : 'false');
    fab.tabIndex = blocked ? -1 : 0;
  }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(update); } }
  ['scroll', 'resize', 'focusin', 'focusout', 'click'].forEach(function (event) { window.addEventListener(event, schedule, { passive: true }); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', schedule);
  update();
})();

document.querySelectorAll('.story .prose img + p, .story .prose video + p').forEach(function (p) {
  var em = p.firstElementChild;
  if (em && em.tagName === 'EM' && p.children.length === 1 && em.textContent.trim() === p.textContent.trim()) {
    p.classList.add('cap');
  }
});

// ---------- نمای بزرگ عکس با زوم (صفحهٔ سفرنامه)
// روی هر عکس متن یا کاور بزنید: عکس جدا و تمام‌صفحه باز می‌شود. زوم با دو انگشت،
// چرخ موس یا دو بار زدن؛ وقتی بزرگ شده با کشیدن جابه‌جا می‌شود. بستن با ×، Esc،
// زدن روی زمینهٔ تیره یا دکمهٔ «برگشت» گوشی.
(function () {
  var pics = Array.prototype.slice.call(document.querySelectorAll('.story .prose img, .story .cover img'));
  if (!pics.length) return;
  var rtl = document.documentElement.dir === 'rtl';
  var L = {
    fa: ['بستن', 'عکس قبلی', 'عکس بعدی'], en: ['Close', 'Previous photo', 'Next photo'],
    ru: ['Закрыть', 'Предыдущее фото', 'Следующее фото'], es: ['Cerrar', 'Foto anterior', 'Foto siguiente'],
    tr: ['Kapat', 'Önceki fotoğraf', 'Sonraki fotoğraf'], uz: ['Yopish', 'Oldingi surat', 'Keyingi surat'],
  }[document.documentElement.lang] || ['Close', 'Previous', 'Next'];
  var MAX = 5;

  var box = document.createElement('div');
  box.className = 'lb';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.innerHTML = '<img class="lb-img" alt="" draggable="false"><p class="lb-cap"></p><span class="lb-count" dir="ltr"></span>'
    + '<button type="button" class="lb-prev"></button><button type="button" class="lb-next"></button>'
    + '<button type="button" class="lb-close">×</button>';
  document.body.appendChild(box);
  var im = box.querySelector('.lb-img'), cap = box.querySelector('.lb-cap'), count = box.querySelector('.lb-count');
  var bClose = box.querySelector('.lb-close'), bPrev = box.querySelector('.lb-prev'), bNext = box.querySelector('.lb-next');
  bClose.setAttribute('aria-label', L[0]); bPrev.setAttribute('aria-label', L[1]); bNext.setAttribute('aria-label', L[2]);
  // پیکان‌ها به سمت جهت خواندن
  bPrev.textContent = rtl ? '›' : '‹';
  bNext.textContent = rtl ? '‹' : '›';

  var idx = 0, s = 1, tx = 0, ty = 0, open = false, lastFocus = null;

  function apply(anim) {
    box.classList.toggle('anim', !!anim);
    box.classList.toggle('zoomed', s > 1.01);
    im.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')';
  }
  function clamp() {
    if (s <= 1) { s = 1; tx = 0; ty = 0; return; }
    var mx = Math.max(0, (im.offsetWidth * s - window.innerWidth) / 2);
    var my = Math.max(0, (im.offsetHeight * s - window.innerHeight) / 2);
    tx = Math.min(mx, Math.max(-mx, tx));
    ty = Math.min(my, Math.max(-my, ty));
  }
  // زوم دور یک نقطهٔ صفحه، طوری که همان نقطهٔ عکس زیر انگشت/موس بماند
  function zoomAt(ns, x, y) {
    ns = Math.min(MAX, Math.max(1, ns));
    var cx = x - window.innerWidth / 2, cy = y - window.innerHeight / 2;
    tx = cx - (cx - tx) * (ns / s);
    ty = cy - (cy - ty) * (ns / s);
    s = ns;
    clamp();
  }

  function show(i) {
    idx = (i + pics.length) % pics.length;
    var p = pics[idx];
    s = 1; tx = 0; ty = 0; apply(false);
    // نمای بزرگ همیشه نسخهٔ کامل را نشان می‌دهد، حتی اگر صفحه نسخهٔ کوچک را گرفته باشد
    im.src = p.getAttribute('srcset') ? p.src : (p.currentSrc || p.src);
    im.alt = p.alt || '';
    cap.textContent = p.closest('.cover') ? '' : (p.alt || '');
    cap.hidden = !cap.textContent;
    var many = pics.length > 1;
    bPrev.hidden = bNext.hidden = count.hidden = !many;
    count.textContent = (idx + 1) + ' / ' + pics.length;
  }
  function openAt(i) {
    lastFocus = document.activeElement;
    show(i);
    box.hidden = false;
    open = true;
    document.documentElement.style.overflow = 'hidden';
    try { history.pushState({ lb: 1 }, ''); } catch (e) { /* بدون تاریخچه هم کار می‌کند */ }
    bClose.focus({ preventScroll: true });
  }
  function shut(fromHistory) {
    if (!open) return;
    open = false;
    box.hidden = true;
    document.documentElement.style.overflow = '';
    if (!fromHistory && history.state && history.state.lb) history.back();
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  window.addEventListener('popstate', function () { shut(true); });

  pics.forEach(function (p, i) {
    p.tabIndex = 0;
    p.setAttribute('role', 'button');
    p.addEventListener('click', function () { openAt(i); });
    p.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAt(i); }
    });
  });

  bClose.addEventListener('click', function () { shut(); });
  bPrev.addEventListener('click', function () { show(idx - 1); });
  bNext.addEventListener('click', function () { show(idx + 1); });
  document.addEventListener('keydown', function (e) {
    if (!open) return;
    if (e.key === 'Escape') shut();
    else if (e.key === 'ArrowRight') show(idx + (rtl ? -1 : 1));
    else if (e.key === 'ArrowLeft') show(idx + (rtl ? 1 : -1));
    else if (e.key === '+' || e.key === '=') { zoomAt(s * 1.5, innerWidth / 2, innerHeight / 2); apply(true); }
    else if (e.key === '-') { zoomAt(s / 1.5, innerWidth / 2, innerHeight / 2); apply(true); }
  });

  // چرخ موس / دو انگشت روی تاچ‌پد
  box.addEventListener('wheel', function (e) {
    e.preventDefault();
    zoomAt(s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025)), e.clientX, e.clientY);
    apply(false);
  }, { passive: false });

  // انگشت و موس با Pointer Events
  var pts = {}, startDist = 0, startS = 1, mid = null, moved = false, downX = 0, downY = 0, downT = 0;
  var lastTap = { t: 0, x: 0, y: 0 }, downOnImg = false;
  function list() { return Object.keys(pts).map(function (k) { return pts[k]; }); }

  box.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button')) return;
    box.setPointerCapture && box.setPointerCapture(e.pointerId);
    pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    var a = list();
    if (a.length === 1) { downOnImg = e.target === im; moved = false; downX = e.clientX; downY = e.clientY; downT = Date.now(); }
    if (a.length === 2) {
      startDist = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1;
      startS = s;
      mid = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 };
      moved = true;
    }
    box.classList.add('dragging');
  });

  box.addEventListener('pointermove', function (e) {
    var p = pts[e.pointerId];
    if (!p) return;
    var dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    var a = list();
    if (a.length >= 2) {
      var d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      var m = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 };
      tx += m.x - mid.x; ty += m.y - mid.y; mid = m;
      zoomAt(startS * d / startDist, m.x, m.y);
      apply(false);
    } else {
      if (Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) > 8) moved = true;
      if (s > 1) { tx += dx; ty += dy; clamp(); apply(false); }
      else if (moved) { im.style.transform = 'translate(' + (e.clientX - downX) + 'px,0)'; }
    }
  });

  function up(e) {
    if (!pts[e.pointerId]) return;
    delete pts[e.pointerId];
    var left = list().length;
    if (left === 1) { // از دو انگشت به یک انگشت: کشیدن ادامه پیدا کند
      startS = s;
      return;
    }
    if (left > 0) return;
    box.classList.remove('dragging');
    var x = e.clientX, y = e.clientY, now = Date.now();
    if (s <= 1.01) {
      var sx = x - downX;
      // کشیدن افقی در اندازهٔ عادی: عکس بعدی/قبلی
      if (moved && pics.length > 1 && Math.abs(sx) > 60 && Math.abs(sx) > Math.abs(y - downY)) {
        show(idx + ((sx < 0) !== rtl ? 1 : -1));
        return;
      }
      // کشیدن رو به پایین: بستن
      if (moved && y - downY > 110 && Math.abs(y - downY) > Math.abs(sx)) { shut(); return; }
      if (moved) { s = 1; tx = ty = 0; apply(true); return; }
    }
    if (moved || now - downT > 500) return;
    // دو بار زدن: زوم یا برگشت به اندازهٔ عادی
    if (now - lastTap.t < 320 && Math.abs(x - lastTap.x) < 30 && Math.abs(y - lastTap.y) < 30) {
      lastTap.t = 0;
      clearTimeout(tapTimer);
      if (s > 1.01) { s = 1; tx = ty = 0; } else zoomAt(2.5, x, y);
      apply(true);
      return;
    }
    lastTap = { t: now, x: x, y: y };
    // یک بار زدن روی زمینهٔ تیره (نه خود عکس) در اندازهٔ عادی: بستن
    if (!downOnImg && s <= 1.01) {
      clearTimeout(tapTimer);
      tapTimer = setTimeout(function () { shut(); }, 330);
    }
  }
  var tapTimer = null;
  box.addEventListener('pointerup', up);
  box.addEventListener('pointercancel', function (e) {
    delete pts[e.pointerId];
    if (!list().length) { box.classList.remove('dragging'); clamp(); apply(true); }
  });
  window.addEventListener('resize', function () { if (open) { clamp(); apply(false); } });
})();

// ---------- نقشه: مرز قرمز دور جایی که نشانگر یا انگشت رویش است (با سفرنامه یا بدون آن)
(function () {
  document.querySelectorAll('svg.map').forEach(function (svg) {
    var layer = svg.querySelector('.shapes') || svg;
    var line = null, cur = null;
    function show(path) {
      if (path === cur) return;
      cur = path;
      if (!path) { if (line) line.remove(); return; }
      if (!line) {
        line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        line.setAttribute('class', 'place-outline');
        line.setAttribute('aria-hidden', 'true');
      }
      line.setAttribute('d', path.getAttribute('d'));
      layer.appendChild(line); // آخر از همه کشیده می‌شود تا همسایه‌ها رویش را نپوشانند
    }
    function pick(e) { return e.target.closest ? e.target.closest('.place[data-name]') : null; }
    // موس: با رفتن روی هر جا؛ لمس: با زدن (روی گوشی بعد از لمس، رویداد خروج هم می‌آید و نباید مرز را پاک کند)
    svg.addEventListener('pointerover', function (e) { if (e.pointerType === 'mouse') show(pick(e)); });
    svg.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') show(null); });
    svg.addEventListener('click', function (e) { show(pick(e)); });
    document.addEventListener('click', function (e) { if (!svg.contains(e.target)) show(null); });
  });
})();

// ---------- نقشه: بزرگ‌نمایی، جابه‌جایی، قطب‌نما و لمس دومرحله‌ای روی گوشی
(function () {
  var touchOnly = window.matchMedia && matchMedia('(hover: none)').matches;
  document.querySelectorAll('[data-map-panel]').forEach(function (panel) {
    var wrap = panel.querySelector('[data-map]');
    var box = panel.querySelector('.map-box');
    var touch = panel.querySelector('.map-touch');
    if (!wrap || !box) return;
    var s = 1, x = 0, y = 0, MAX = 4;
    function apply() {
      var w = wrap.clientWidth, h = wrap.clientHeight, lim = (s - 1) / 2;
      x = Math.max(-w * lim, Math.min(w * lim, x));
      y = Math.max(-h * lim, Math.min(h * lim, y));
      box.style.transform = s === 1 ? '' : 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
      wrap.classList.toggle('zoomed', s > 1);
    }
    panel.querySelectorAll('[data-zoom]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-zoom');
        if (k === 'in') s = Math.min(MAX, s * 1.5);
        else if (k === 'out') { s = Math.max(1, s / 1.5); x /= 1.5; y /= 1.5; }
        else { s = 1; x = 0; y = 0; }
        apply();
      });
    });
    // کشیدن نقشهٔ بزرگ‌شده؛ کلیک بعد از کشیدن حساب نمی‌شود
    var drag = null, moved = false, pointers = new Map(), pinch = null, suppressUntil = 0;
    function pair() { return Array.from(pointers.values()).slice(0, 2); }
    function distance(points) { return Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y); }
    function center(points) { return { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 }; }
    wrap.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.map-touch')) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        var points = pair();
        var r = wrap.getBoundingClientRect();
        pinch = { distance: distance(points), center: center(points), s: s, x: x, y: y, origin: { x: r.left + r.width / 2, y: r.top + r.height / 2 } };
        drag = null; moved = true;
        suppressUntil = Date.now() + 700;
        box.style.transition = 'none';
        return;
      }
      drag = { px: e.clientX, py: e.clientY, x: x, y: y }; moved = false;
    });
    window.addEventListener('pointermove', function (e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pointers.size >= 2) {
        var points = pair(), c = center(points);
        s = Math.max(1, Math.min(MAX, pinch.s * distance(points) / Math.max(1, pinch.distance)));
        var ratio = s / pinch.s;
        x = c.x - pinch.origin.x - (pinch.center.x - pinch.origin.x - pinch.x) * ratio;
        y = c.y - pinch.origin.y - (pinch.center.y - pinch.origin.y - pinch.y) * ratio;
        moved = true; suppressUntil = Date.now() + 700;
        apply();
        return;
      }
      if (!drag) return;
      var dx = e.clientX - drag.px, dy = e.clientY - drag.py;
      if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      suppressUntil = Date.now() + 700;
      box.style.transition = 'none';
      x = drag.x + dx; y = drag.y + dy; apply();
    });
    function release(e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (pinch) { suppressUntil = Date.now() + 700; pinch = null; }
      if (pointers.size === 1 && s > 1) {
        var p = pair()[0]; drag = { px: p.x, py: p.y, x: x, y: y };
      } else drag = null;
      if (!pointers.size) box.style.transition = '';
    }
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', function () { pointers.clear(); drag = null; pinch = null; box.style.transition = ''; });
    wrap.addEventListener('click', function (e) {
      if (e.detail !== 0 && (moved || Date.now() < suppressUntil)) { e.preventDefault(); e.stopPropagation(); moved = false; return; }
      if (e.detail === 0) return;
      if (!touchOnly || !touch) return;
      // روی گوشی: لمس اول نام را نشان می‌دهد، لمس دوم یا پیوند زیر نقشه باز می‌کند
      var a = e.target.closest && e.target.closest('svg a');
      var link = touch.querySelector('a');
      if (!a) {
        // جای بدون سفرنامه: فقط نامش، بدون پیوند
        var bare = e.target.closest && e.target.closest('svg [data-name]');
        if (!bare) { touch.hidden = true; return; }
        touch.dataset.href = '';
        touch.querySelector('.name').textContent = bare.getAttribute('data-name');
        link.hidden = true;
        touch.hidden = false;
        return;
      }
      var path = a.querySelector('[data-name]');
      var href = a.getAttribute('href');
      if (touch.dataset.href === href && !touch.hidden) return;
      e.preventDefault();
      touch.dataset.href = href;
      touch.querySelector('.name').textContent = path ? path.getAttribute('data-name') : '';
      link.href = href;
      link.textContent = (touch.getAttribute('data-open') || '') + ' ↗';
      link.hidden = false;
      touch.hidden = false;
    }, true);
  });
})();

// ---------- زبانه‌ها (کارت عضویت)
(function () {
  document.querySelectorAll('[role=tablist]').forEach(function (list) {
    var tabs = list.querySelectorAll('[role=tab]');
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        tabs.forEach(function (t) {
          var on = t === tab;
          t.setAttribute('aria-selected', on ? 'true' : 'false');
          var pane = document.getElementById(t.getAttribute('aria-controls'));
          if (pane) pane.hidden = !on;
        });
      });
    });
  });
})();

// ---------- صفحهٔ عضویت: انتخاب مهمان/نویسنده بدون بارگذاری دوباره و فرم مهمان
(function () {
  var choices = document.querySelectorAll('[data-join]');
  choices.forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var as = a.getAttribute('data-join');
      choices.forEach(function (c) { if (c === a) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current'); });
      document.querySelectorAll('.join-pane').forEach(function (p) { p.hidden = p.getAttribute('data-pane') !== as; });
      history.replaceState(null, '', '?as=' + as);
    });
  });

  var cfg = window.GUEST_I18N;
  var form = document.getElementById('guest-form');
  var confirmForm = document.getElementById('guest-confirm');
  var note = document.getElementById('guest-note');
  if (!cfg || !form) return;
  var email = '';
  function say(text, kind) { note.textContent = text; note.className = 'form-note ' + (kind || ''); }
  function offsite() {
    note.textContent = cfg.offsite + ' ';
    note.className = 'form-note bad';
    var a = document.createElement('a'); a.href = cfg.offsiteUrl; a.textContent = cfg.offsiteUrl; note.appendChild(a);
  }
  function post(url, body) {
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) {
        if (r.status === 404 && !/json/.test(r.headers.get('content-type') || '')) return { offsite: true };
        return r.json().then(function (b) { return { ok: r.ok, b: b }; });
      });
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var body = { name: form.name.value.trim(), email: form.email.value.trim(), lang: form.lang.value, newsletter: form.newsletter.checked };
    if (!body.name || !body.email) return;
    say('…');
    post('/api/join/guest', body).then(function (res) {
      if (res.offsite) return offsite();
      if (!res.ok) return say(cfg.failed, 'bad');
      if (res.b.already) return say(cfg.already, 'ok');
      email = body.email;
      form.hidden = true; confirmForm.hidden = false;
      say(cfg.sent); confirmForm.code.focus();
    }).catch(function () { say(cfg.failed, 'bad'); });
  });
  confirmForm.addEventListener('submit', function (e) {
    e.preventDefault();
    say('…');
    post('/api/join/guest/confirm', { email: email, code: confirmForm.code.value.trim() }).then(function (res) {
      if (res.offsite) return offsite();
      if (!res.ok) return say(cfg.wrong, 'bad');
      confirmForm.hidden = true;
      say(cfg.done, 'ok');
    }).catch(function () { say(cfg.failed, 'bad'); });
  });
})();

// ---------- «از کاروان بپرس»: پنجره و صفحهٔ مستقل
// پاسخ از /api/ask می‌آید؛ روی نسخهٔ ایستا (بدون سرور) جست‌وجوی ساده در عنوان و خلاصه جایگزین است و این را می‌گوید.
(function () {
  var cfg = window.ASK_I18N;
  if (!cfg) return;
  var dialog = document.getElementById('ask-dialog');
  var DIRS = { fa: 'rtl' };
  var NAMES = {};
  document.querySelectorAll('.ask-form select[name=l] option').forEach(function (o) { NAMES[o.value] = o.textContent; });

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function render(out, res, simple) {
    if (res.status === 'clarify') { out.innerHTML = '<p class="ask-msg">' + esc(cfg.clarify) + '</p>'; return; }
    if (!res.results || !res.results.length) { out.innerHTML = '<p class="ask-msg">' + esc(cfg.noDoc) + '</p>'; return; }
    out.innerHTML = (simple ? '<p class="ask-msg">' + esc(cfg.simple) + '</p>' : '') +
      (res.otherLang ? '<p class="ask-msg">' + esc(cfg.other) + '</p>' : '') +
      '<ol class="ask-results">' + res.results.map(function (r, i) {
        var prev = res.results[i - 1];
        var same = prev && prev.slug && prev.slug === r.slug && prev.lang === r.lang;
        return '<li class="ask-hit' + (same ? ' more' : '') + '" lang="' + esc(r.lang) + '" dir="' + (DIRS[r.lang] || 'ltr') + '">' +
          (same ? '' : '<span class="kind">' + esc(r.kind === 'tip' ? cfg.tip : cfg.story) + (r.lang !== cfg.lang && NAMES[r.lang] ? ' · ' + esc(NAMES[r.lang]) : '') + '</span>' +
          '<b class="title">' + esc(r.title) + '</b>') +
          (r.heading ? '<span class="sec">' + esc(r.heading) + '</span>' : '') +
          (r.snippet ? '<p class="snip">' + esc(r.snippet) + '</p>' : '') +
          '<a class="open" href="' + esc(r.url) + '">' + esc(cfg.open) + ' ↗</a></li>';
      }).join('') + '</ol>';
  }

  // جایگزین ایستا: نمایهٔ search-{lang}.json
  var indexes = {};
  function norm(s) {
    return String(s || '').toLowerCase().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[ً-ٟ‌]/g, '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  function simpleAsk(q, lang) {
    var url = cfg.index.replace(/search-[a-z]+\.json$/, 'search-' + lang + '.json');
    var p = indexes[lang] || (indexes[lang] = fetch(url).then(function (r) { return r.json(); }));
    return p.then(function (rows) {
      var words = norm(q).split(/[^\p{L}\p{N}]+/u).filter(function (w) { return w.length > 2; });
      if (!words.length) return { status: 'clarify', results: [] };
      var hits = rows.map(function (r) {
        var hay = norm([r.t, r.s, r.c, r.r].join(' '));
        var n = words.filter(function (w) { return hay.indexOf(w.slice(0, Math.max(3, w.length - 2))) >= 0; }).length;
        return { r: r, n: n };
      }).filter(function (x) { return x.n / words.length >= 0.5; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 3);
      return { status: hits.length ? 'ok' : 'none', results: hits.map(function (x) {
        return { kind: x.r.k || 'story', lang: x.r.l || lang, title: x.r.t, snippet: x.r.s, url: x.r.u };
      }) };
    });
  }

  function ask(form) {
    var out = form.parentNode.querySelector('.ask-out');
    var q = form.q.value.trim();
    var lang = form.l ? form.l.value : cfg.lang;
    if (!q) return;
    out.innerHTML = '<p class="ask-msg">…</p>';
    fetch('/api/ask?q=' + encodeURIComponent(q) + '&lang=' + encodeURIComponent(lang))
      .then(function (r) {
        if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) throw new Error('static');
        return r.json();
      })
      .then(function (res) { render(out, res, false); })
      .catch(function () {
        simpleAsk(q, lang).then(function (res) { render(out, res, true); })
          .catch(function () { out.innerHTML = '<p class="ask-msg">' + esc(cfg.failed) + '</p>'; });
      });
  }

  document.querySelectorAll('.ask-form').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!dialog || !dialog.contains(form)) history.replaceState(null, '', '?q=' + encodeURIComponent(form.q.value) + '&l=' + (form.l ? form.l.value : cfg.lang));
      ask(form);
    });
    var ex = form.querySelector('.ask-example');
    if (ex) ex.addEventListener('click', function () { form.q.value = ex.getAttribute('data-example'); ask(form); });
    if (form.l) form.l.addEventListener('change', function () { form.q.setAttribute('lang', form.l.value); });
  });

  if (!dialog || typeof dialog.showModal !== 'function') return;
  document.querySelectorAll('[data-ask]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var menu = a.closest('details'); if (menu) menu.removeAttribute('open');
      dialog.showModal();
      var input = dialog.querySelector('input[name=q]'); if (input) input.focus();
    });
  });
  // در فیلد جست‌وجو Esc اول متن را پاک می‌کند؛ این‌جا یک بار کافی است
  dialog.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); dialog.close(); } });
  dialog.addEventListener('click', function (e) {
    if (e.target === dialog || (e.target.closest && e.target.closest('[data-close]'))) dialog.close();
  });
})();

// نصب روی گوشی/لپ‌تاپ: service worker فقط روی سایت اصلی (ریشهٔ دامنه)، نه در کپی‌های زیرمسیر
(() => {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  const m = document.querySelector('link[rel=manifest]');
  if (!m || !m.getAttribute('href').startsWith('/manifest-')) return;
  window.addEventListener('load', () => navigator.serviceWorker.register('/caravanways-site/sw.js', { scope: '/' }).catch(() => {}));
})();
