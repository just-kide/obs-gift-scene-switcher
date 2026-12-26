// The landing page: menus, the live demo's frames and the visitor's buttons.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, all = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var S = window.DemoServer, UI = window.UI_TEXT, phone = $('phone'), app = $('app'), narrow = matchMedia('(max-width: 860px)');

  all('[data-lang]').forEach(function (a) { a.addEventListener('click', function () { try { localStorage.setItem('lang', a.dataset.lang); } catch (e) {} a.hash = location.hash; }); });
  document.addEventListener('click', function (e) { all('.menu[open]').forEach(function (m) { if (!m.contains(e.target) || e.target.closest('.menu-list a')) m.open = false; }); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    all('.menu[open]').forEach(function (m) { m.open = false; m.querySelector('summary').focus(); });
    if (app.classList.contains('full')) closeApp();
  });

  // Frames start when they are about to be seen.
  function start(frame) { if (!frame.src && frame.dataset.src) frame.src = frame.dataset.src; }
  var soon = new IntersectionObserver(function (list) { list.forEach(function (x) { if (x.isIntersecting) { if (x.target.id !== 'panelFrame' || !narrow.matches) start(x.target); soon.unobserve(x.target); } }); }, {rootMargin: '500px'});
  all('iframe[data-src]').forEach(function (f) { soon.observe(f); });
  S.on('panel', function () { $('appWait').hidden = true; });
  narrow.addEventListener('change', function () { if (!narrow.matches) { closeApp(); start($('panelFrame')); } });

  // The overlays keep their real size and are scaled to the card.
  function fit(box) {
    var f = box.firstElementChild, w = box.dataset.w, h = box.dataset.h, k = Math.min(box.clientWidth / w, box.clientHeight / h);
    f.style.width = w + 'px'; f.style.height = h + 'px';
    f.style.transform = 'translate(' + (box.clientWidth - w * k) / 2 + 'px,' + (box.clientHeight - h * k) / 2 + 'px) scale(' + k + ')';
  }
  var sizes = new ResizeObserver(function (list) { list.forEach(function (x) { fit(x.target); }); });
  all('.ov-box').forEach(function (box) { box.style.aspectRatio = box.dataset.w + ' / ' + box.dataset.h; fit(box); sizes.observe(box); });

  // The demo stream runs only while something of it is on screen.
  var seen = new Set(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var watch = new IntersectionObserver(function (list) { list.forEach(function (x) { if (x.isIntersecting) seen.add(x.target); else seen.delete(x.target); }); S.setActive(seen.size > 0 && !calm); });
  watch.observe($('demo')); watch.observe($('overlays'));

  // On a phone the program opens over the whole screen.
  function closeApp() { app.classList.remove('full'); document.documentElement.classList.remove('locked'); }
  $('appOpen').addEventListener('click', function () { start($('panelFrame')); app.classList.add('full'); document.documentElement.classList.add('locked'); $('appClose').focus(); });
  $('appClose').addEventListener('click', function () { closeApp(); $('appOpen').focus(); });

  // What the program does outside the overlay: scenes and keys.
  var noteTimer = 0, scene = '';
  function note(text) { var n = $('phoneNote'); n.textContent = text; n.classList.add('show'); clearTimeout(noteTimer); noteTimer = setTimeout(function () { n.classList.remove('show'); }, 2600); }
  S.on('scene', function (name) { scene = name; phone.classList.toggle('space', !!name); if (name) note(UI.scene.replace('{0}', name)); });
  S.on('keys', function (keys) { note(UI.keys.replace('{0}', keys)); });

  // Video lessons: one player, the list picks what it plays, the next one follows by itself.
  var video = $('video'), stage = $('vidStage'), lessons = all('#vidList a');
  function lesson(a) {
    lessons.forEach(function (x) { if (x === a) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });
    video.poster = a.dataset.poster; video.src = a.href;
  }
  function cover(on) { stage.classList.toggle('cover', on); video.controls = !on; }
  function play() { cover(false); var p = video.play(); if (p) p.catch(function () {}); }
  cover(true);
  $('vidPlay').addEventListener('click', function () { play(); video.focus({preventScroll: true}); });
  video.addEventListener('click', function () { if (stage.classList.contains('cover')) play(); });
  lessons.forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      if (a.getAttribute('aria-current') && !video.paused) { video.pause(); return; }
      if (!a.getAttribute('aria-current')) lesson(a);
      play();
      var top = stage.getBoundingClientRect().top - 78;
      if (top < 0) scrollBy({top: top, behavior: 'smooth'});
    });
  });
  ['play', 'pause'].forEach(function (n) { video.addEventListener(n, function () { stage.parentNode.classList.toggle('playing', !video.paused); }); });
  video.addEventListener('ended', function () {
    var i = lessons.findIndex(function (a) { return a.getAttribute('aria-current'); }) + 1;
    if (i < lessons.length) { lesson(lessons[i]); play(); } else { lesson(lessons[0]); cover(true); }
  });

  $('danceWord').textContent = window.DEMO_TEXT.dance;
  var acts = {
    chat: function () { S.chat(window.DEMO_TEXT.dance); }, like: function () { S.like(20); }, follow: function () { S.follow(); },
    spin: function () { S.spin(); }, coins: function () { S.addCoins(500); }, time: function () { S.addTime(300); },
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.gift) S.gift(b.dataset.gift); else if (b.dataset.act) acts[b.dataset.act](); else if (b.dataset.vote) S.vote(+b.dataset.vote); else if (b.dataset.theme != null) S.setTheme(b.dataset.theme); else return;
    // On a phone the answer appears above the buttons: bring it into view.
    var top = phone.getBoundingClientRect().top - 78;
    if (narrow.matches && b.closest('.viewer') && top < 0) scrollBy({top: top, behavior: 'smooth'});
    if (b.dataset.gift || b.dataset.act) { b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); }
  });
  S.on('theme', function (theme) { all('.styles button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.theme === theme)); }); });
  $('sayForm').addEventListener('submit', function (e) { e.preventDefault(); var i = $('sayText'), t = i.value.trim(); if (t) { S.chat(t); i.value = ''; } });

  S.keepPoll = S.keepWheel = true;
  S.showWheel(); S.startPoll('p1', [12, 9, 5]);
})();
