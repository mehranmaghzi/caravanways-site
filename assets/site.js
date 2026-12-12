(function () {
  // ---------- راهنمای نام کشور/منطقه زیر نشانگر
  var tip = null;
  document.querySelectorAll('.map-stage .map').forEach(function (svg) {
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
    document.querySelectorAll('details.langs[open]').forEach(function (d) {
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
    if (!body.name || !body.body) return;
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
    var photo = form.photo.files[0];
    if (photo && photo.size > MAX_PHOTO) return say(cfg.tooBig, 'bad');

    var data = new FormData();
    data.append('name', form.name.value.trim());
    data.append('email', form.email.value.trim());
    data.append('lang_native', form.lang_native.value);
    data.append('lang_form', cfg.lang);
    data.append('country', form.country.value);
    data.append('about', form.about.value.trim());
    data.append('links', form.links.value.trim());
    if (photo) data.append('photo', photo);
    if (!data.get('name') || !data.get('email') || !data.get('lang_native') || !data.get('about')) return;

    say('…');
    fetch('/api/apply', { method: 'POST', body: data })
      .then(function (r) {
        if (r.status === 404) return { offsite: true };
        return r.json().then(function (b) { return { ok: r.ok, b: b }; });
      })
      .then(function (res) {
        if (res.offsite) return offsite();
        if (!res.ok) return say(res.b && res.b.error === 'photo' ? cfg.tooBig : cfg.failed, 'bad');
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
    im.src = p.currentSrc || p.src;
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
