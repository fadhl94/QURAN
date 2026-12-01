/* إضافات: حفظ الصوت أوفلاين + المشاركة + شعار التحديث (يُحمَّل بعد السكربت الرئيسي) */
(function () {
  'use strict';
  var APP_VERSION = '2026.12.2';   // غيّر هذا الرقم مع كل تحديث ليظهر الشعار مرة واحدة
  var NEWS = ['يعمل التطبيق الآن بدون إنترنت', 'يُحفظ الصوت تلقائيًا عند تشغيله للاستماع دون اتصال', 'زر مشاركة التطبيق في الأعلى', 'إصلاح ظهور الخطوط والحروف بدون إنترنت'];
  var AUDIO_CACHE = 'quran-audio-v1';
  var AUDIO_RE = /^https?:\/\/[^\/]*mp3quran\.net\/.+\.mp3$/i;
  var $ = function (i) { return document.getElementById(i); };
  var ar = function (n) { return Number(n).toLocaleString('ar-EG'); };
  var lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };

  var tt;
  function toast(m) { var el = $('toast'); if (!el) return; el.textContent = m; el.classList.add('show'); clearTimeout(tt); tt = setTimeout(function () { el.classList.remove('show'); }, 2600); }

  /* ---------- أنماط ---------- */
  var st = document.createElement('style');
  st.textContent = '#dlStat{margin-top:8px;text-align:center;font-size:.8rem;color:var(--muted);min-height:1.2em}#dlStat.ok{color:var(--accent);font-weight:700}' +
    '#splash{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;color:#fff;' +
    'background:linear-gradient(160deg,#0f3d2e,#1b5e47);opacity:0;transition:opacity .5s}#splash.show{opacity:1}' +
    '#splash img{width:140px;height:140px;border-radius:32px;box-shadow:0 14px 40px rgba(0,0,0,.4);animation:spl 1.2s ease both}' +
    '@keyframes spl{from{transform:scale(.6);opacity:0}to{transform:none;opacity:1}}' +
    '#splash h2{margin:6px 0 0;font-size:1.5rem}#splash p{margin:0;opacity:.85}#splash ul{list-style:none;margin:4px 0;padding:0;line-height:2;font-size:.95rem}' +
    '#splash button{margin-top:10px;background:#c9a24b;color:#2b2108;border:none;border-radius:99px;padding:12px 38px;font-size:1rem;font-weight:800}' +
    '#splash button:focus{outline:4px solid #fff}';
  document.head.appendChild(st);

  /* ---------- زر المشاركة ---------- */
  function share(url, text) {
    var d = { title: document.title, text: text, url: url };
    if (navigator.share) { navigator.share(d).catch(function () {}); return; }
    var done = function () { toast('تم نسخ الرابط 📋'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { prompt('انسخ الرابط:', url); });
    else { var t = document.createElement('textarea'); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { prompt('انسخ الرابط:', url); } t.remove(); }
  }
  var base = function () { return location.href.split('#')[0]; };
  var b1 = document.createElement('button');
  b1.className = 'icon-btn'; b1.id = 'shareBtn'; b1.setAttribute('aria-label', 'مشاركة التطبيق'); b1.textContent = '📤';
  b1.onclick = function () { share(base(), 'متابع حفظ القرآن الكريم — تابع حفظك واستمع للسور'); };
  var hb = document.querySelector('.hero-btns'); if (hb) hb.insertBefore(b1, hb.firstChild);
  var b2 = b1.cloneNode(true); b2.id = 'shareSurahBtn'; b2.setAttribute('aria-label', 'مشاركة السورة');
  b2.onclick = function () { share(base() + location.hash, 'سورة من القرآن الكريم'); };
  var fm = $('fontMinus'); if (fm) fm.parentNode.insertBefore(b2, fm);

  /* ---------- حفظ الصوت للاستماع دون إنترنت ---------- */
  var aud = $('audio'), player = $('player');
  var stat = document.createElement('div'); stat.id = 'dlStat'; if (player) player.appendChild(stat);
  var saved = {}, busy = {};
  var curUrl = function () { var s = aud.currentSrc || aud.src || ''; return AUDIO_RE.test(s) ? s : ''; };

  function paint() {
    var u = curUrl(); stat.className = '';
    if (!u) { stat.textContent = ''; return; }
    if (saved[u]) { stat.className = 'ok'; stat.textContent = '✓ محفوظ للاستماع دون إنترنت'; }
    else if (busy[u] != null) stat.textContent = '⬇ جارٍ حفظ الصوت دون إنترنت ' + (busy[u] >= 0 ? ar(busy[u]) + '٪' : '...');
    else stat.textContent = '';
  }
  function checkSaved() {
    var u = curUrl(); if (!u || !window.caches) { paint(); return; }
    caches.open(AUDIO_CACHE).then(function (c) { return c.match(u); }).then(function (r) { if (r) saved[u] = true; paint(); }).catch(paint);
  }
  function download(u) {
    if (!u || !window.caches || saved[u] || busy[u] != null || !navigator.onLine) return;
    busy[u] = -1; paint();
    caches.open(AUDIO_CACHE).then(function (c) {
      return c.match(u).then(function (hit) {
        if (hit) { saved[u] = true; return; }
        return fetch(u, { mode: 'cors' }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          var total = +res.headers.get('content-length') || 0, got = 0;
          if (!res.body || !window.ReadableStream) return c.put(u, res).then(function () { saved[u] = true; });
          var rd = res.body.getReader();
          var stream = new ReadableStream({
            pull: function (ctrl) {
              return rd.read().then(function (x) {
                if (x.done) { ctrl.close(); return; }
                got += x.value.length;
                if (total) { busy[u] = Math.floor(got / total * 100); if (curUrl() === u) paint(); }
                ctrl.enqueue(x.value);
              });
            }, cancel: function () { rd.cancel(); }
          });
          return c.put(u, new Response(stream, { headers: res.headers })).then(function () {
            if (total && got < total) { c.delete(u); throw new Error('incomplete'); }
            saved[u] = true;
          });
        });
      });
    }).catch(function (e) {
      if (e && /quota/i.test(e.name + e.message)) toast('المساحة غير كافية لحفظ الصوت');
    }).then(function () { delete busy[u]; paint(); });
  }
  if (aud) {
    aud.addEventListener('play', function () { download(curUrl()); });
    ['loadstart', 'emptied', 'loadedmetadata'].forEach(function (ev) { aud.addEventListener(ev, checkSaved); });
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});

  /* ---------- Service Worker + تحميل نصوص السور مسبقًا ---------- */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').then(function () { return navigator.serviceWorker.ready; }).then(function () {
      if (lsGet('textPrefetched_v1') === '1') return;
      var id = 0;
      (function next() {
        if (!navigator.onLine) return;
        if (++id > 114) { lsSet('textPrefetched_v1', '1'); toast('تم تجهيز نصوص القرآن للقراءة دون إنترنت ✓'); return; }
        fetch('https://api.alquran.cloud/v1/surah/' + id + '/quran-uthmani').then(function (r) { return r.text(); }).catch(function () {})
          .then(function () { setTimeout(next, 150); });
      })();
    }).catch(function () {});
  }

  /* ---------- حفظ كل ملفات الخطوط (جميع الأجزاء) لتظهر الحروف كاملة دون إنترنت ---------- */
  function prefetchFonts() {
    if (lsGet('fontsPrefetched_v2') === '1' || !navigator.onLine) return;
    var links = [].slice.call(document.querySelectorAll('link[href*="fonts.googleapis.com/css"]'));
    Promise.all(links.map(function (l) {
      return fetch(l.href, { mode: 'cors' }).then(function (r) { return r.text(); }).then(function (css) {
        var urls = [], re = /url\(\s*['"]?(https:[^)'"]+)['"]?\s*\)/g, m;
        while ((m = re.exec(css))) if (urls.indexOf(m[1]) < 0) urls.push(m[1]);
        var i = 0, fail = 0;
        function worker() {
          if (i >= urls.length) return Promise.resolve();
          var u = urls[i++];
          return fetch(u, { mode: 'cors' }).then(function (r) { if (!r.ok) fail++; return r.arrayBuffer(); })
            .catch(function () { fail++; }).then(worker);
        }
        return Promise.all([worker(), worker(), worker()]).then(function () { return fail === 0; });
      });
    })).then(function (res) {
      if (res.length && res.every(Boolean)) { lsSet('fontsPrefetched_v2', '1'); toast('تم حفظ الخطوط للعمل دون إنترنت ✓'); }
    }).catch(function () {});
  }
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.ready.then(function () { setTimeout(prefetchFonts, 1500); }).catch(function () {});
  }
  window.addEventListener('offline', function () { toast('أنت الآن بدون إنترنت 📴'); });
  window.addEventListener('online', function () { toast('عاد الاتصال بالإنترنت'); });

  /* ---------- شعار التحديث (مرة واحدة لكل إصدار) ---------- */
  var prev = lsGet('seenVersion');
  if (prev !== APP_VERSION) {
    lsSet('seenVersion', APP_VERSION);
    var ic = $('installIcon'), sp = document.createElement('div');
    sp.id = 'splash';
    sp.innerHTML = (ic && ic.src ? '<img alt="" src="' + ic.src + '">' : '') +
      '<h2>متابع حفظ القرآن الكريم</h2><p>' + (prev ? 'تم تحديث التطبيق ✨' : 'أهلًا بك 🌿') + '</p><ul>' +
      NEWS.map(function (n) { return '<li>• ' + n + '</li>'; }).join('') + '</ul><button type="button">حسنًا</button>';
    document.body.appendChild(sp);
    var close = function () { sp.classList.remove('show'); setTimeout(function () { sp.remove(); }, 500); };
    sp.querySelector('button').onclick = close;
    requestAnimationFrame(function () { sp.classList.add('show'); sp.querySelector('button').focus(); });
    setTimeout(close, 7000);
  }
})();
