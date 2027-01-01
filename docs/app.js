// The site's pages. Every block starts only where its markup is present;
// pages with live pieces of the program also have DemoServer (server.js).
(function () {
  'use strict';
  const $ = id => document.getElementById(id), all = (s, r) => Array.from((r || document).querySelectorAll(s));
  const S = window.DemoServer, UI = window.UI_TEXT || {}, TX = window.DEMO_TEXT || {}, LANG = window.DEMO_LANG || document.documentElement.lang;
  const narrow = matchMedia('(max-width: 860px)'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pick = list => list[Math.floor(Math.random() * list.length)], clamp = (v, a, b) => Math.min(b, Math.max(a, v)), put = (t, v) => t.replace('{0}', () => v);
  const again = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const seen = (el, fn, options) => new IntersectionObserver(list => fn(list[list.length - 1].isIntersecting), options || {threshold: .2}).observe(el);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const isOn = t => t.getAttribute('aria-checked') === 'true';
  const flip = t => { t.setAttribute('aria-checked', String(!isOn(t))); return isOn(t); };
  // A small scene that plays while it is on screen: step() returns the pause before the next one.
  function play(box, step) {
    let shown = false, running = false;
    async function loop() { if (running) return; running = true; while (shown && !document.hidden) await wait(step() || 1000); running = false; }
    if (calm) return;
    seen(box, on => { shown = on; if (on) loop(); });
    document.addEventListener('visibilitychange', () => { if (shown) loop(); });
  }

  // --- Counting visits: Google Analytics, only after the visitor allows it --------------
  // Until then nothing of Google's is loaded. The choice can be changed with «Cookies» in the footer.
  const GA = document.documentElement.dataset.ga;
  let counting = false;
  const count = (name, data) => { if (counting) window.gtag('event', name, data || {}); };
  if (GA) {
    const box = $('consent'), saved = () => { try { return localStorage.getItem('consent'); } catch (e) { return null; } };
    const save = v => { try { localStorage.setItem('consent', v); } catch (e) {} };
    const on = () => {
      window['ga-disable-' + GA] = false;
      if (counting) return;
      counting = true;
      if (window.gtag) return;
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('consent', 'default', {analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'});
      window.gtag('js', new Date());
      let from = null; try { from = sessionStorage.getItem('from'); sessionStorage.removeItem('from'); } catch (e) {}
      window.gtag('config', GA, Object.assign({allow_google_signals: false, allow_ad_personalization_signals: false, site_language: LANG}, from ? {page_referrer: from} : {}));
      const s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA; document.head.append(s);
    };
    const off = () => {
      counting = false; window['ga-disable-' + GA] = true;
      document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(n => /^_ga/.test(n)).forEach(n => ['', '; domain=' + location.hostname, '; domain=.' + location.hostname].forEach(d => { document.cookie = n + '=; path=/; max-age=0' + d; }));
    };
    const ask = focus => { box.hidden = false; if (focus) $('ckNo').focus(); };
    $('ckYes').addEventListener('click', () => { save('yes'); box.hidden = true; on(); });
    $('ckNo').addEventListener('click', () => { save('no'); box.hidden = true; off(); });
    $('ckAgain').addEventListener('click', () => ask(true));
    if (saved() === 'yes') on(); else if (saved() !== 'no' && !navigator.globalPrivacyControl) ask(false);
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href]');
      if (!a) return;
      if (/[.]exe$/.test(a.href)) count('download_app', {site_language: LANG, page: document.documentElement.dataset.page});
      else if (/creem[.]io[/]payment/.test(a.href)) count('begin_checkout', {currency: 'USD', value: 10, site_language: LANG, page: document.documentElement.dataset.page});
    });
    let tried = false;  // somebody clicked into the live demo
    addEventListener('blur', () => { const f = document.activeElement; if (!tried && f && f.tagName === 'IFRAME' && !f.closest('.vid-stage')) { tried = true; count('demo_start', {page: document.documentElement.dataset.page}); } });
  }

  // --- Menus, languages, tabs, copying ------------------------------------------------
  all('[data-lang]').forEach(a => a.addEventListener('click', () => { try { localStorage.setItem('lang', a.dataset.lang); } catch (e) {} a.hash = location.hash; }));
  document.addEventListener('click', e => all('.menu[open]').forEach(m => { if (!m.contains(e.target) || e.target.closest('.menu-list a')) m.open = false; }));
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    all('.menu[open]').forEach(m => { m.open = false; m.querySelector('summary').focus(); });
    all('.app.full').forEach(closeApp);
  });
  function tabs(list, choose) {
    list.forEach((b, i) => {
      b.addEventListener('click', () => choose(b, true));
      b.addEventListener('keydown', e => {
        const by = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.key];
        if (by) { e.preventDefault(); const next = list[(i + by + list.length) % list.length]; next.focus(); choose(next, false); }
      });
    });
    choose(list[0], false);
  }
  const mark = (list, b) => list.forEach(x => { x.setAttribute('aria-selected', String(x === b)); x.tabIndex = x === b ? 0 : -1; });
  all('[data-copy]').forEach(b => b.addEventListener('click', async () => {
    const label = b.querySelector('span'), was = label.dataset.was = label.dataset.was || label.textContent;
    try { await navigator.clipboard.writeText(b.dataset.copy); } catch (e) { getSelection().selectAllChildren(b.querySelector('code')); return; }
    label.textContent = label.dataset.done; clearTimeout(b.timer); b.timer = setTimeout(() => { label.textContent = was; }, 1800);
  }));
  const rail = document.querySelector('.rail-in [aria-current]');
  if (rail) rail.parentNode.scrollLeft = rail.offsetLeft - (rail.parentNode.clientWidth - rail.offsetWidth) / 2;

  // --- Live pieces: frames, the phone, the viewer's buttons ---------------------------
  function closeApp(app) { app.classList.remove('full'); document.documentElement.classList.remove('locked'); app.querySelector('.app-open').focus({preventScroll: true}); }
  let acted = 0;
  const phone = $('phone');
  if (S) {
    all('iframe[data-src]').forEach(f => { const o = new IntersectionObserver(list => { if (list.some(x => x.isIntersecting)) { f.src = f.dataset.src; o.disconnect(); } }, {rootMargin: '600px'}); o.observe(f); });
    all('.app').forEach(app => {
      const f = app.querySelector('.panel'), part = app.dataset.part, src = f.dataset.panel + (part ? '?part=' + part : '') + '#' + (part || 'triggers');
      const o = new IntersectionObserver(list => { if (list.some(x => x.isIntersecting)) { f.src = src; o.disconnect(); } }, {rootMargin: '500px'}); o.observe(app);
      S.on('panel', () => app.classList.add('ready'));
      app.querySelector('.app-open').addEventListener('click', () => { app.classList.add('full'); document.documentElement.classList.add('locked'); app.querySelector('.app-close').focus(); });
      app.querySelector('.app-close').addEventListener('click', () => closeApp(app));
      narrow.addEventListener('change', () => { if (!narrow.matches && app.classList.contains('full')) closeApp(app); });
    });
    // The overlays keep their real size and are scaled to the box.
    const fit = box => {
      const f = box.firstElementChild, w = +box.dataset.w, h = +box.dataset.h, k = Math.min(box.clientWidth / w, box.clientHeight / h);
      Object.assign(f.style, {width: w + 'px', height: h + 'px', transform: `translate(${(box.clientWidth - w * k) / 2}px,${(box.clientHeight - h * k) / 2}px) scale(${k})`});
    };
    const sizes = new ResizeObserver(list => list.forEach(x => fit(x.target)));
    all('.ov-box').forEach(box => { box.style.aspectRatio = box.dataset.w + ' / ' + box.dataset.h; sizes.observe(box); });
    // The demo stream runs only while something of it is on screen.
    const shown = new Set();
    all('.phone, .app, .ov-box').forEach(x => seen(x, on => { if (on) shown.add(x); else shown.delete(x); S.setActive(shown.size > 0 && !calm); }, {threshold: 0}));
  }
  if (S && phone) {
    // Scenes and keys happen outside the overlay: a note on the phone tells about them.
    let noteTimer = 0, visible = true, pipTimer = 0;
    const note = text => { const n = $('phoneNote'); n.textContent = text; n.classList.add('show'); clearTimeout(noteTimer); noteTimer = setTimeout(() => n.classList.remove('show'), 2600); };
    S.on('scene', name => { phone.classList.toggle('space', !!name); if (name) note(put(UI.scene, name)); });
    S.on('keys', keys => note(put(UI.keys, keys)));
    const heart = (x, y) => {
      const h = el('span', 'heart', pick(['❤️', '💗', '💜', '🧡'])); h.style.cssText = `left:${x}px;top:${y}px;--dx:${Math.random() * 90 - 45}px;--dr:${Math.random() * 50 - 25}deg`;
      phone.append(h); setTimeout(() => h.remove(), 1500);
    };
    $('phoneTap').addEventListener('click', e => { const r = phone.getBoundingClientRect(); S.like(1); heart(e.clientX ? e.clientX - r.left : r.width / 2, e.clientY ? e.clientY - r.top : r.height / 2); });
    // On a small screen the phone returns as a little window when the visitor's action happens out of sight.
    seen(phone.parentNode, on => { visible = on; if (on) phone.classList.remove('pip'); }, {threshold: .35});
    document.querySelector('main').addEventListener('click', e => { if (e.isTrusted) acted = Date.now(); }, true);
    const peek = () => {
      if (!narrow.matches || visible || Date.now() - acted > 5000 || document.querySelector('.app.full')) return;
      phone.classList.add('pip'); clearTimeout(pipTimer); pipTimer = setTimeout(() => phone.classList.remove('pip'), 5200);
    };
    ['run', 'effect', 'remote', 'poll'].forEach(n => S.on(n, peek));
  }
  if (S) {
    const acts = {chat: () => S.chat(TX.dance), like: () => S.like(20), follow: () => S.follow(), spin: () => S.spin(), coins: () => S.addCoins(500), time: () => S.addTime(300)};
    document.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.gift) S.gift(b.dataset.gift); else if (b.dataset.act) acts[b.dataset.act](); else if (b.dataset.vote) S.vote(+b.dataset.vote); else if (b.dataset.theme != null) S.setTheme(b.dataset.theme); else return;
      if (b.dataset.gift || b.dataset.act) again(b, 'hit');
    });
    S.on('theme', theme => all('.styles button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === theme))));
    all('form.say').forEach(f => f.addEventListener('submit', e => {
      e.preventDefault(); const i = f.querySelector('input[type="text"]'), t = i.value.trim(), p = f.querySelector('input[name="pf"]:checked');
      if (t) { S.say(p ? p.value : 'tiktok', t); i.value = ''; }
    }));
    if ($('danceWord')) $('danceWord').textContent = TX.dance;
    if ($('votes')) { S.keepPoll = S.keepWheel = true; S.showWheel(); S.startPoll('p1', [12, 9, 5]); }
  }

  // --- Home: gifts fly along the wires, through the toggle, into the stream --------------
  if ($('board')) {
    const board = $('board'), svg = $('wires'), toggle = $('mainToggle'), cap = $('toggleCap'), gifts = all('.gift', board), spot = board.querySelector('.phone-spot');
    let paths = {}, out = null, busy = 0;
    const ns = (tag, at) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.keys(at).forEach(k => n.setAttribute(k, at[k])); return n; };
    function draw() {
      const b = board.getBoundingClientRect(), box = x => { const r = x.getBoundingClientRect(); return {l: r.left - b.left, r: r.right - b.left, t: r.top - b.top, b: r.bottom - b.top, x: (r.left + r.right) / 2 - b.left, y: (r.top + r.bottom) / 2 - b.top}; };
      const t = box(toggle), p = box(spot), down = p.t > t.b; paths = {}; svg.textContent = '';
      const grad = ns('linearGradient', {id: 'wireGrad', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: down ? 0 : b.width, y2: down ? b.height : 0});
      grad.append(ns('stop', {offset: 0, 'stop-color': '#8b7bff'}), ns('stop', {offset: 1, 'stop-color': '#ff3b7a'})); svg.append(grad);
      const wire = (x1, y1, x2, y2) => {
        const d = down ? `M${x1} ${y1}C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}` : `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;
        const line = ns('path', {d: d}), run = ns('path', {d: d, class: 'run'}); svg.append(line, run); return {line: line, run: run};
      };
      gifts.forEach(g => { const r = box(g); paths[g.dataset.send] = down ? wire(r.x, r.b + 4, t.x, t.t - 6) : wire(r.r + 4, r.y, t.l - 8, t.y); });
      out = down ? wire(t.x, t.b + 6, p.x, p.t - 2) : wire(t.r + 8, t.y, p.l - 2, t.y); lit();
    }
    function lit() { all('path:not(.run)', svg).forEach(p => p.classList.toggle('live', p !== out.line || isOn(toggle))); }
    function pulse(w, ms) { const n = w.run.getTotalLength(); w.run.animate([{opacity: 1, strokeDasharray: `50 ${n + 60}`, strokeDashoffset: 50}, {opacity: 1, strokeDasharray: `50 ${n + 60}`, strokeDashoffset: -n}], {duration: ms, easing: 'ease-in-out'}); }
    function along(item, w, ms, from, to) {
      const n = w.line.getTotalLength(), steps = 20, frames = [];
      for (let i = 0; i <= steps; i++) { const p = w.line.getPointAtLength(n * i / steps), k = from + (to - from) * i / steps; frames.push({transform: `translate(${p.x - 17}px,${p.y - 20}px) scale(${k})`}); }
      return item.animate(frames, {duration: ms, easing: 'ease-in-out', fill: 'forwards'}).finished;
    }
    // The same gift again is a combo; another one is answered at once, without waiting for the alert before it.
    let last = '';
    function deliver(name) { if (name !== last) S.skipAll(); last = name; S.gift(name); }
    async function send(g) {
      again(g, 'hit');
      const name = g.dataset.send;
      if (calm) { if (isOn(toggle)) deliver(name); return; }
      const item = el('span', 'flying', g.querySelector('b').textContent); board.append(item); busy++;
      pulse(paths[name], 520); await along(item, paths[name], 520, 1, 1.15);
      if (isOn(toggle)) {
        again(toggle, 'zap'); pulse(out, 430); await along(item, out, 430, 1.15, .7); deliver(name);
      } else {
        again(toggle, 'nope'); const at = paths[name].line.getPointAtLength(paths[name].line.getTotalLength());
        await item.animate([{transform: `translate(${at.x - 17}px,${at.y - 20}px)`}, {transform: `translate(${at.x - 34}px,${at.y - 52}px) rotate(-20deg)`, offset: .3}, {transform: `translate(${at.x - 58}px,${at.y + 150}px) rotate(-80deg)`, opacity: 0}], {duration: 700, easing: 'ease-in'}).finished;
      }
      item.remove(); busy--;
    }
    let touched = 0, turn = 0;
    gifts.forEach(g => g.addEventListener('click', () => { touched = Date.now(); send(g); }));
    toggle.addEventListener('click', () => { touched = Date.now(); const on = flip(toggle); cap.textContent = on ? cap.dataset.on : cap.dataset.off; toggle.setAttribute('aria-label', cap.textContent); lit(); if (!on) S.skipAll(); });
    new ResizeObserver(draw).observe(board); draw();
    play(board, () => { if (Date.now() - touched > 9000 && !busy) send(gifts[turn++ % 3]); return turn === 1 ? 3800 : 5200; });
  }

  // --- Home: the wire lights up with the scroll and switches every stop on ---------------
  if ($('path')) {
    const path = $('path'), fill = $('pathFill'), stops = all('.stop', path);
    const light = () => {
      const r = path.getBoundingClientRect(), y = clamp(innerHeight * .62 - r.top, 0, r.height); fill.style.clipPath = `inset(0 0 ${r.height - y}px 0)`;
      stops.forEach(s => { const n = s.querySelector('.node'), at = n.getBoundingClientRect(), on = calm || at.top + at.height / 2 - r.top < y; n.classList.toggle('on', on); if (on || at.top < innerHeight * .8) s.classList.add('seen'); });
    };
    let asked = false; const ask = () => { if (!asked) { asked = true; requestAnimationFrame(() => { asked = false; light(); }); } };
    addEventListener('scroll', ask, {passive: true}); addEventListener('resize', ask); light();

    const rows = all('.sc-row'), pop = document.querySelector('.sc-pop'); let r = -1;
    const fire = row => { rows.forEach(x => x.classList.toggle('fire', x === row)); pop.firstElementChild.textContent = row.dataset.e; pop.lastElementChild.textContent = '×' + (1 + Math.floor(Math.random() * 68)); again(pop, 'go'); };
    rows.forEach(row => { const t = row.querySelector('.tg'); t.addEventListener('click', () => { const on = flip(t); row.classList.toggle('off', !on); if (on) fire(row); else row.classList.remove('fire'); }); });
    play($('scRows'), () => { const live = rows.filter(x => !x.classList.contains('off')); if (live.length) fire(live[++r % live.length]); else pop.classList.remove('go'); return 1700; });

    const canvas = $('scCanvas'), items = all('.cv-item', canvas), hand = $('cvHand'); let mine = false, move = 0;
    const PLAN = [[0, 50, 30], [3, 74, 70], [1, 38, 56], [0, 50, 14], [3, 80, 76], [1, 50, 50]];
    const handTo = (x, y, ms) => { hand.style.transition = `transform ${ms}ms cubic-bezier(.4,0,.2,1)`; hand.style.transform = `translate(${x * canvas.clientWidth / 100}px,${y * canvas.clientHeight / 100}px)`; };
    handTo(62, 92, 0);
    items.forEach(item => item.addEventListener('pointerdown', e => {
      e.preventDefault(); mine = true; hand.style.opacity = 0; item.setPointerCapture(e.pointerId); item.classList.add('drag'); item.style.transition = '';
      const go = m => { const c = canvas.getBoundingClientRect(); item.style.left = clamp((m.clientX - c.left) / c.width * 100, 8, 92) + '%'; item.style.top = clamp((m.clientY - c.top) / c.height * 100, 8, 92) + '%'; };
      item.addEventListener('pointermove', go); item.addEventListener('lostpointercapture', () => { item.removeEventListener('pointermove', go); item.classList.remove('drag'); }, {once: true});
    }));
    play(canvas, () => {
      if (mine) return 4000;
      const [i, x, y] = PLAN[move++ % PLAN.length], item = items[i];
      handTo(parseFloat(item.style.left), parseFloat(item.style.top), 600);
      setTimeout(() => { if (mine) return; item.classList.add('drag'); item.style.transition = 'left .9s cubic-bezier(.4,0,.2,1), top .9s cubic-bezier(.4,0,.2,1), box-shadow .2s'; item.style.left = x + '%'; item.style.top = y + '%'; handTo(x, y, 900); }, 680);
      setTimeout(() => item.classList.remove('drag'), 1650);
      return 2500;
    });

    const PF = [['TikTok', '#ff2b55'], ['Twitch', '#9146ff'], ['Kick', '#53fc18', '#0c1a06'], ['YouTube', '#ff0033']], feed = document.querySelector('#scChat ol'), bars = all('.eq i'); let line = 0, reading = false;
    const say = () => {
      const [name, c, ct] = PF[line % 4], li = el('li'), tag = el('em', '', name); tag.style.cssText = `--c:${c};--ct:${ct || '#fff'}`;
      li.append(tag, el('span', '', TX.chat[line % TX.chat.length])); feed.append(li); while (feed.children.length > 4) feed.firstChild.remove();
      li.classList.add('read'); reading = true; setTimeout(() => { li.classList.remove('read'); reading = false; }, 1300); line++; return 1900;
    };
    if (S) { say(); say(); say(); play($('scChat'), say); }
    if (!calm) setInterval(() => bars.forEach((b, i) => { b.style.height = (reading ? 10 + Math.abs(Math.sin(Date.now() / 90 + i * 1.3)) * 40 * Math.random() : 8) + 'px'; }), 110);

    const key = $('scKeyCap'), left = $('scKeyLeft'); let until = 0, idle = 0;
    const lock = () => { until = Date.now() + 5000; key.classList.add('locked'); const i = key.querySelector('i'); i.style.transition = 'none'; i.style.transform = 'scaleX(1)'; void i.offsetWidth; i.style.transition = 'transform 5s linear'; i.style.transform = 'scaleX(0)'; };
    $('scKeyGift').addEventListener('click', () => { again($('scKeyGift'), 'hit'); lock(); });
    play($('scKey'), () => {
      const rest = Math.ceil((until - Date.now()) / 1000);
      if (rest > 0) { left.textContent = '0:0' + rest; again(key, 'shake'); idle = 0; return 600; }
      key.classList.remove('locked', 'shake'); left.textContent = ''; key.classList.add('down'); setTimeout(() => key.classList.remove('down'), 130);
      if (++idle > 4) { again($('scKeyGift'), 'hit'); setTimeout(lock, 250); }
      return 700;
    });

    const spin = $('scSpin'), time = $('scTime'), wheel = $('scWheel'), clock = $('scTimer'), rad = document.querySelector('.rad'); let turnBy = 0, secs = 5025, press = 0;
    const show = () => { clock.textContent = Math.floor(secs / 3600) + ':' + String(Math.floor(secs % 3600 / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0'); };
    const tap = (b, fn) => { again(b, 'press'); setTimeout(() => b.classList.remove('press'), 160); again(rad, 'go'); setTimeout(fn, 620); };
    const doSpin = () => tap(spin, () => { wheel.style.transform = `rotate(${turnBy += 1080 + Math.random() * 360}deg)`; }), doTime = () => tap(time, () => { secs += 300; show(); again(clock, 'bump'); });
    spin.addEventListener('click', doSpin); time.addEventListener('click', doTime); setInterval(() => { secs--; show(); }, 1000);
    play($('scRemote'), () => { (press++ % 2 ? doTime : doSpin)(); return 4300; });
  }

  // --- Triggers -------------------------------------------------------------------------
  if ($('explorer')) {
    const list = all('.ev-list button'), bodies = all('.ev-body [data-ev]'); let now = list[0].dataset.ev;
    tabs(list, (b, fire) => { now = b.dataset.ev; mark(list, b); bodies.forEach(x => { x.hidden = x.dataset.ev !== now; }); if (fire) S.happen(now); });
    $('evAgain').addEventListener('click', () => S.happen(now));
    setTimeout(() => { if (!acted && !calm) S.happen(now); }, 2600);
  }
  if ($('patch')) {
    const cells = all('.cell'), run = $('patchRun');
    const fire = () => { again(run, 'hit'); cells.forEach((c, i) => { clearTimeout(c.timer); c.classList.remove('lit'); if (c.classList.contains('off')) return; c.timer = setTimeout(() => { c.classList.add('lit'); c.timer = setTimeout(() => c.classList.remove('lit'), 1700); }, 90 * i + 60); }); };
    cells.forEach(c => { const t = c.querySelector('.tg'), show = () => c.classList.toggle('off', !isOn(t)); t.addEventListener('click', () => { flip(t); show(); }); show(); });
    run.addEventListener('click', fire); play($('patch'), () => { if (!run.matches(':hover')) fire(); return 4600; });
  }
  if ($('queue')) {
    const box = $('queue'), slot = box.querySelector('.q-slot span'), bar = box.querySelector('.q-slot i'), list = box.querySelector('.q-wait'), guard = $('qGuard'), label = guard.querySelector('span'), LONG = 1900;
    let cur = false, until = 0, tick = 0;
    function next() {
      if (cur || Date.now() < until) return;
      const li = list.querySelector('.front') || list.firstElementChild; if (!li) { slot.textContent = ''; return; }
      li.remove(); cur = true; slot.textContent = ''; slot.append(el('b', '', li.textContent), li.dataset.name);
      bar.style.transition = 'none'; bar.style.transform = 'scaleX(1)'; void bar.offsetWidth; bar.style.transition = `transform ${LONG}ms linear`; bar.style.transform = 'scaleX(0)';
      setTimeout(() => { cur = false; slot.textContent = ''; next(); }, LONG);
    }
    function add(name, icon, front) { if (list.children.length > 11) return; const li = el('li', front ? 'front' : '', icon); li.dataset.name = name; if (front) list.prepend(li); else list.append(li); next(); }
    all('[data-q]').forEach(b => b.addEventListener('click', () => { again(b, 'hit'); add(b.dataset.q, b.querySelector('b').textContent, b.dataset.q === 'Galaxy'); }));
    guard.addEventListener('click', () => {
      until = Date.now() + 6000; box.classList.add('guard'); clearInterval(tick);
      const show = () => { const rest = Math.ceil((until - Date.now()) / 1000); if (rest > 0) { label.textContent = put(label.dataset.on, rest); return; } clearInterval(tick); label.textContent = label.dataset.t; box.classList.remove('guard'); next(); };
      show(); tick = setInterval(show, 250);
    });
    let filled = false; seen(box, on => { if (on && !filled) { filled = true; add('Rose', '🌹'); add('Doughnut', '🍩'); add('Rose', '🌹'); add('Rose', '🌹'); } }, {threshold: .4});
  }

  // --- Free and PRO ---------------------------------------------------------------------------
  if ($('cmpTable')) {
    const table = $('cmpTable'), tip = el('div', 'tip'), hide = () => tip.remove();
    // The mouse over an «i» shows the text beside it; a click opens it as a row of the table.
    all('.info').forEach(b => {
      const row = $(b.getAttribute('aria-controls'));
      b.addEventListener('pointerenter', e => {
        if (e.pointerType !== 'mouse' || !row.hidden) return;
        tip.textContent = row.textContent; document.body.append(tip);
        const r = b.getBoundingClientRect(), up = r.bottom + tip.offsetHeight + 12 > innerHeight;
        tip.style.left = Math.max(16, Math.min(r.left - 24, innerWidth - tip.offsetWidth - 16)) + 'px'; tip.style.top = (up ? r.top - tip.offsetHeight - 10 : r.bottom + 10) + 'px';
      });
      b.addEventListener('pointerleave', hide);
      b.addEventListener('click', () => { hide(); row.hidden = !row.hidden; b.setAttribute('aria-expanded', String(!row.hidden)); row.previousElementSibling.classList.toggle('open', !row.hidden); });
    });
    addEventListener('scroll', hide, {passive: true});
    $('onlyDiff').addEventListener('click', () => table.classList.toggle('diff', flip($('onlyDiff'))));
  }

  // --- Comments aloud ----------------------------------------------------------------------
  if ($('tts')) {
    const box = $('tts'), rules = {}, items = all('.tts-list li'), playText = box.querySelector('.tts-list').dataset.play;
    const why = li => li.dataset.why === 'cmd' ? li.dataset.skip : li.dataset.why && rules[li.dataset.why] ? li.dataset.skip : rules.subs && !li.dataset.sub ? items[4].dataset.nosub : '';
    const words = li => { const m = li.querySelector('.msg').textContent, n = li.dataset.nick.replace(/[\d_.]+/g, ' ').trim(); return rules.nick ? box.dataset.says.replace('{0}', () => n).replace('{1}', () => m) : m; };
    const show = () => items.forEach(li => { const skip = why(li); li.classList.toggle('muted', !!skip); li.querySelector('.verdict').textContent = skip || '▶ ' + playText; });
    all('.rules .tg').forEach(t => { rules[t.dataset.rule] = isOn(t); t.addEventListener('click', () => { rules[t.dataset.rule] = flip(t); show(); }); });
    items.forEach(li => li.querySelector('button').addEventListener('click', () => {
      if (why(li)) { again(li, 'hit'); return; }
      const talk = window.speechSynthesis; items.forEach(x => x.classList.remove('speak')); li.classList.add('speak');
      const end = () => li.classList.remove('speak'); clearTimeout(box.timer); box.timer = setTimeout(end, 6000);
      if (!talk) return;
      talk.cancel(); const u = new SpeechSynthesisUtterance(words(li)); u.lang = LANG; const near = talk.getVoices().filter(x => x.lang.toLowerCase().startsWith(LANG)), v = near.find(x => x.localService) || near[0]; if (v) u.voice = v; u.onend = u.onerror = end; talk.speak(u);
    }));
    show();
  }

  // --- Effects: a runner whose jump can be taken away -----------------------------------------
  if ($('game')) {
    const box = $('game'), view = $('gameView'), g = view.getContext('2d'), key = $('gameKey'), hitsText = $('gameHits');
    let W = 0, H = 0, y = 0, vy = 0, tilt = 0, knob = 0, until = 0, hits = 0, mine = false, over = false, things = [], gap = 0, last = 0, far = 0, raf = 0;
    const locked = () => Date.now() < until, size = () => { const k = Math.min(devicePixelRatio || 1, 2); W = view.clientWidth; H = view.clientHeight; view.width = W * k; view.height = H * k; g.setTransform(k, 0, 0, k, 0, 0); };
    const go = () => { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); };  // with «less motion» the game waits for the visitor's first jump
    function jump() {
      if (locked()) { again(key, 'shake'); return; }
      key.classList.add('down'); setTimeout(() => key.classList.remove('down'), 120); if (y === 0) vy = 760;
    }
    const mineJump = () => { if (calm && !mine) go(); mine = true; jump(); };
    const capsule = (x, top, w, h) => { g.beginPath(); g.roundRect(x, top, w, h, w / 2); g.fill(); };
    function frame(t) {
      raf = requestAnimationFrame(frame); const dt = Math.min(.04, (t - last) / 1000 || 0), speed = 250; last = t; far += dt;
      const ground = H - 46, X = clamp(W * .2, 60, 170), lock = locked();
      key.classList.toggle('locked', lock);
      gap -= dt * speed; if (gap <= 0) { things.push({x: W + 30, h: 26 + Math.random() * 22, w: 20 + Math.random() * 14}); gap = 300 + Math.random() * 260; }
      if (!mine && y === 0 && things.some(o => !o.hit && o.x > X && o.x - X < 74)) jump();
      if (y > 0 || vy > 0) { y += vy * dt; vy -= 2300 * dt; if (y <= 0) { y = 0; vy = 0; } }
      things.forEach(o => {
        o.x -= speed * dt; if (o.hit) { o.t += dt; return; }
        if (o.x < X + 34 && o.x + o.w > X + 4 && y < o.h - 6) { o.hit = true; o.t = 0; tilt = -.5; hits++; hitsText.textContent = put(box.dataset.hits, hits); }
      });
      things = things.filter(o => o.x > -80 && !(o.hit && o.t > 1)); tilt *= Math.pow(.02, dt); knob += ((lock ? 1 : 0) - knob) * Math.min(1, dt * 12);
      g.clearRect(0, 0, W, H);
      const sky = g.createLinearGradient(0, 0, W, H); sky.addColorStop(0, '#231a45'); sky.addColorStop(1, '#3a1d3f'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 26; i++) { const x = ((i * 137 - far * (6 + i % 3 * 4)) % (W + 20) + W + 20) % (W + 20); g.fillRect(x, 16 + i * 53 % (H * .5), 2, 2); }
      [[.16, '#2c2150', 70], [.34, '#241a42', 44]].forEach(([k, c, h]) => { g.fillStyle = c; for (let i = -1; i < W / 150 + 2; i++) { const x = i * 150 - far * speed * k % 150; capsule(x, ground - h - (i * i * 7 + 90) % 26, 96, h + 120); } });
      g.fillStyle = '#120d22'; g.fillRect(0, ground, W, H - ground); g.fillStyle = '#4b3f74'; for (let i = 0; i < W / 60 + 2; i++) g.fillRect(i * 60 - far * speed % 60, ground + 16, 26, 3);
      things.forEach(o => { g.save(); g.translate(o.x + o.w / 2, ground - o.h / 2 - (o.hit ? Math.sin(o.t * 3) * 90 : 0)); if (o.hit) { g.rotate(o.t * 9); g.globalAlpha = Math.max(0, 1 - o.t); } g.fillStyle = '#fbbf24'; g.beginPath(); g.roundRect(-o.w / 2, -o.h / 2, o.w, o.h, 7); g.fill(); g.restore(); });
      // The runner is the logo's toggle: with the jump taken away it switches off.
      g.save(); g.translate(X + 19, ground - y - 1); g.rotate(tilt + (y > 0 ? vy / 5200 : Math.sin(far * 16) * .035)); const squeeze = y === 0 ? Math.abs(Math.sin(far * 8)) * 3 : 0, body = g.createLinearGradient(-19, -78, 19, 0);
      if (lock) { body.addColorStop(0, '#5c5673'); body.addColorStop(1, '#3a3550'); } else { body.addColorStop(0, '#8b7bff'); body.addColorStop(1, '#ff3b7a'); }
      g.fillStyle = body; capsule(-19, -78 + squeeze, 38, 78 - squeeze); g.fillStyle = lock ? '#b5afca' : '#fff'; g.beginPath(); g.arc(0, -59 + squeeze + knob * 40, 13, 0, 7); g.fill(); g.fillStyle = '#1a1230'; g.beginPath(); g.arc(4, -60 + squeeze + knob * 40, 3.4, 0, 7); g.fill(); g.restore();
    }
    size(); addEventListener('resize', size); hitsText.textContent = put(box.dataset.hits, 0);
    seen(box, on => { cancelAnimationFrame(raf); over = over && on; if (!on) return; go(); if (calm && !mine) setTimeout(() => { if (!mine) cancelAnimationFrame(raf); }, 60); }, {threshold: .05});
    view.addEventListener('pointerdown', mineJump); key.addEventListener('click', mineJump);
    box.addEventListener('pointerenter', () => { over = true; }); box.addEventListener('pointerleave', () => { over = false; });
    document.addEventListener('keydown', e => { if ((e.code === 'Space' || e.code === 'ArrowUp') && (over || document.activeElement === view) && !e.target.closest('input, a, .gift')) { e.preventDefault(); if (!e.repeat) mineJump(); } });

    // --- a mouse gone slow or wild
    const aim = $('aim'), cursor = $('aimCursor'), target = $('aimTarget'), count = $('aimCount'); let cx = 120, cy = 150, tx = 0, ty = 0, prev = null, speedOf = 1, caught = 0, visitor = false, free = true;
    const place = () => { cursor.style.transform = `translate(${cx}px,${cy}px)`; if (free && Math.hypot(cx - tx, cy - ty) < 27) { free = false; caught++; count.textContent = put(aim.dataset.caught, caught); target.classList.add('got'); setTimeout(fresh, 260); } };
    function fresh() { tx = 40 + Math.random() * (aim.clientWidth - 80); ty = 50 + Math.random() * (aim.clientHeight - 90); target.style.left = tx + 'px'; target.style.top = ty + 'px'; target.classList.remove('got'); free = true; }
    const point = e => { const r = aim.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; };
    aim.addEventListener('pointerenter', e => { visitor = true; prev = point(e); if (speedOf === 1) { cx = prev.x; cy = prev.y; place(); } });
    aim.addEventListener('pointerdown', e => { visitor = true; prev = point(e); });
    aim.addEventListener('pointermove', e => { const p = point(e); if (!prev) prev = p; if (speedOf === 1 && e.pointerType === 'mouse') { cx = p.x; cy = p.y; } else { cx += (p.x - prev.x) * speedOf; cy += (p.y - prev.y) * speedOf; } cx = clamp(cx, 0, aim.clientWidth - 6); cy = clamp(cy, 0, aim.clientHeight - 6); prev = p; place(); });
    aim.addEventListener('pointerleave', () => { prev = null; });
    fresh(); count.textContent = put(aim.dataset.caught, 0); place();
    play(aim, () => { if (visitor) return 1500; const k = speedOf < 1 ? .03 : speedOf > 1 ? .5 : .16; cx += (tx - cx) * k + (speedOf > 1 ? Math.random() * 160 - 80 : 0); cy += (ty - cy) * k + (speedOf > 1 ? Math.random() * 120 - 60 : 0); cx = clamp(cx, 0, aim.clientWidth - 6); cy = clamp(cy, 0, aim.clientHeight - 6); place(); return 40; });

    let mouseTimer = 0;
    all('[data-fx]').forEach(b => b.addEventListener('click', () => {
      const kind = b.dataset.fx, label = b.dataset.label; again(b, 'hit');
      if (kind === 'jump') {
        until = Date.now() + 8000; S.gift('Doughnut'); S.effect({kind: 'key', key: 'space', label: label, seconds: 8});
        const i = key.querySelector('i'); i.style.transition = 'none'; i.style.transform = 'scaleX(1)'; void i.offsetWidth; i.style.transition = 'transform 8s linear'; i.style.transform = 'scaleX(0)'; return;
      }
      speedOf = kind === 'slow' ? 1 / 8 : 3.6; aim.classList.toggle('slow', kind === 'slow'); aim.classList.toggle('fast', kind === 'fast');
      S.effect({kind: 'mouse_' + kind, label: label, seconds: 10}); clearTimeout(mouseTimer); mouseTimer = setTimeout(() => { speedOf = 1; aim.classList.remove('slow', 'fast'); }, 10000);
    }));
  }

  // --- Effects: the voice. The same maths as in the program (voice_dsp.py) -----------------------
  if ($('voice')) {
    const RATE = 48000, box = $('voice'), wave = $('voWave'), note = $('voNote'), rec = $('voRec'), sampleBtn = $('voSample'), buttons = all('[data-v]', box);
    let ctx = null, sound = null, source = null, startAt = 0, shown = null, raf = 0, job = 0;
    const context = () => { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)({sampleRate: RATE}); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
    function fft(re, im) {
      const n = re.length;
      for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
      for (let len = 2; len <= n; len <<= 1) {
        const a = -2 * Math.PI / len;
        for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + len / 2, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; }
      }
    }
    // The sound is rebuilt with all phases at zero: a flat pitch, the words stay clear.
    function robot(x) {
      const N = 1024, hop = N / 2, out = new Float32Array(x.length + N), win = Float32Array.from({length: N}, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N)), re = new Float64Array(N), im = new Float64Array(N);
      for (let at = 0; at < x.length; at += hop) {
        for (let i = 0; i < N; i++) { re[i] = (x[at + i] || 0) * win[i]; im[i] = 0; } fft(re, im);
        for (let i = 0; i < N; i++) { re[i] = Math.hypot(re[i], im[i]); im[i] = 0; } fft(re, im);
        for (let i = 0; i < N; i++) out[at + i] += re[(i + hop) % N] / N * win[i];
      }
      return out.map((v, i) => v * (1.15 + .45 * Math.sin(2 * Math.PI * 50 * i / RATE)));
    }
    // Read faster than it was said; before running out, jump back by whole voice periods.
    function higher(x, R) {
      const FADE = 240, MATCH = 480, NEAR = 300, FAR = 1100, late = FADE * R + 4 + FAR, cut = .47 / R, fir = [], src = new Float32Array(x.length); let sum = 0;
      for (let k = -16; k <= 16; k++) { const v = (k ? Math.sin(2 * Math.PI * cut * k) / (Math.PI * k) : 2 * cut) * (.54 + .46 * Math.cos(Math.PI * k / 16)); fir.push(v); sum += v; }
      for (let i = 0; i < x.length; i++) { let v = 0; for (let k = 0; k < 33; k++) v += (x[i + k - 16] || 0) * fir[k]; src[i] = v / sum; }
      const read = p => { const i = Math.floor(p), f = p - i; return (src[i] || 0) * (1 - f) + (src[i + 1] || 0) * f; }, out = new Float32Array(x.length); let pos = 0, old = 0, fading = 0;
      for (let i = 0; i < out.length; i++) {
        if (!fading && pos + FADE * R + 4 >= i + late && pos > FAR) {
          const s = Math.floor(pos); let best = -2, jump = FAR;
          for (let d = NEAR; d <= FAR; d += 2) { let c = 0, e = 1e-9; for (let k = 0; k < MATCH; k += 3) { const v = src[s - d + k] || 0; c += v * (src[s + k] || 0); e += v * v; } c /= Math.sqrt(e); if (c > best) { best = c; jump = d; } }
          old = pos; pos -= jump; fading = FADE;
        }
        if (fading) { const w = 1 - fading / FADE; out[i] = read(pos) * w + read(old) * (1 - w); old += R; fading--; } else out[i] = read(pos);
        pos += R; if (pos > i + late) pos = i + late;
      }
      return out;
    }
    // Read slower than it was said; when too far behind, jump ahead by whole voice periods.
    function lower(x, R) {
      const FADE = 300, MATCH = 480, NEAR = 300, FAR = 1100, LATE = 1900, at = p => x[p] || 0, read = p => { const i = Math.floor(p), f = p - i; return at(i) * (1 - f) + at(i + 1) * f; }, out = new Float32Array(x.length); let pos = -700, old = 0, fading = 0;
      for (let i = 0; i < out.length; i++) {
        if (!fading && i - pos > LATE) {
          const s = Math.floor(pos), far = Math.min(FAR, i - s - MATCH); let best = -2, jump = NEAR;
          for (let d = NEAR; d <= far; d += 2) { let c = 0, e = 1e-9; for (let k = 0; k < MATCH; k += 3) { const v = at(s + d + k); c += v * at(s + k); e += v * v; } c /= Math.sqrt(e); if (c > best) { best = c; jump = d; } }
          old = pos; pos += jump; fading = FADE;
        }
        if (fading) { const w = 1 - fading / FADE; out[i] = read(pos) * w + read(old) * (1 - w); old += R; fading--; } else out[i] = read(pos);
        pos += R;
      }
      return out;
    }
    function filter(x, kind, freq) {
      const w = 2 * Math.PI * freq / RATE, a = Math.sin(w) * .7071, c = Math.cos(w), side = (kind === 'low' ? 1 - c : 1 + c) / 2, mid = kind === 'low' ? 1 - c : -(1 + c), out = new Float32Array(x.length); let z1 = 0, z2 = 0;
      for (let i = 0; i < x.length; i++) { const v = x[i], y = (side * v + z1) / (1 + a); z1 = mid * v + 2 * c * y + z2; z2 = side * v - (1 - a) * y; out[i] = y; }
      return out;
    }
    const sine = (freq, i) => Math.sin(2 * Math.PI * freq * i / RATE);
    function giant(x) { const y = lower(x, .68), chest = filter(y, 'low', 220); return y.map((v, i) => 1.05 * v + .45 * chest[i]); }
    function demon(x) { const a = lower(x, .62), b = lower(x, .5); return a.map((v, i) => Math.tanh((.9 * v + .75 * b[i]) * 3.2) * .43 * (.8 + .3 * sine(34, i))); }
    function alien(x) { let phase = 0; return higher(x, 1.28).map((v, i) => { phase += 2 * Math.PI * (95 + 45 * sine(.9, i)) / RATE; return v * (.35 + 1.35 * Math.sin(phase)); }); }
    function radio(x) {
      const voice = filter(filter(x, 'high', 480), 'high', 480), hiss = filter(x.map(() => (Math.random() + Math.random() + Math.random() - 1.5) * 2), 'high', 1500); let talk = 0;
      return filter(filter(voice.map((v, i) => { talk = Math.max(Math.abs(x[i]), talk * .99985); return Math.tanh(v * 9) * .42 + hiss[i] * Math.min(.03, talk * .2); }), 'low', 2600), 'low', 2600).map(v => v * .72);
    }
    function underwater(x) {
      const late = x.map((_, i) => { const p = i - 900 - 420 * sine(2.3, i) - 160 * sine(5.1, i), k = Math.floor(p), f = p - k; return (x[k] || 0) * (1 - f) + (x[k + 1] || 0) * f; });
      return filter(filter(late, 'low', 520), 'low', 620).map((v, i) => v * (1.7 + .45 * sine(3.1, i)));
    }
    // Now and then a scrap of a word is said two or three times more.
    function stutter(x) {
      const N = 5280, FADE = 240, out = x.slice(); let next = RATE / 2;
      for (let at = N; at + N * 4 < x.length; at += 480) {
        if (at < next) continue;
        let e = 0; for (let i = at - N; i < at; i += 4) e += x[i] * x[i]; if (Math.sqrt(e * 4 / N) < .04) continue;
        const len = N * (Math.random() < .5 ? 2 : 3);
        for (let i = 0; i < len; i++) {
          const k = i % N; let v = x[at - N + k] * Math.min(1, k / FADE, (N - 1 - k) / FADE);
          if (i < FADE) v += x[at + i] * (1 - i / FADE); else if (i >= len - FADE) v += x[at + i] * (1 - (len - i) / FADE);
          out[at + i] = v;
        }
        at += len; next = at + RATE * (.35 + Math.random() * .45);
      }
      return out;
    }
    function echo(x) { const D = Math.round(RATE * .28), out = new Float32Array(x.length + D * 5), wet = new Float32Array(out.length); for (let i = 0; i < out.length; i++) { const back = i >= D ? wet[i - D] : 0, v = x[i] || 0; wet[i] = v + .45 * back; out[i] = v + .6 * back; } return out; }
    const EFFECTS = {'': x => x, robot: robot, chipmunk: x => higher(x, 1.6), giant: giant, demon: demon, alien: alien, radio: radio, underwater: underwater, stutter: stutter, echo: echo};
    const limit = x => x.map(v => { const a = Math.abs(v); return a > .8 ? Math.sign(v) * (.8 + .2 * Math.tanh((a - .8) / .2)) : v; });
    function draw(done) {
      const k = Math.min(devicePixelRatio || 1, 2), W = wave.clientWidth, H = wave.clientHeight, g = wave.getContext('2d'); if (wave.width !== Math.round(W * k)) { wave.width = Math.round(W * k); wave.height = Math.round(H * k); }
      g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H); const n = Math.floor(W / 7), hue = getComputedStyle(box).getPropertyValue('--hue');
      for (let i = 0; i < n; i++) {
        let top = .03; if (shown) { const a = Math.floor(shown.length * i / n), b = Math.floor(shown.length * (i + 1) / n); for (let j = a; j < b; j += 16) top = Math.max(top, Math.abs(shown[j])); }
        const h = Math.max(4, Math.min(1, top * 1.25) * H); g.fillStyle = i / n < done ? hue : '#453e5e'; g.beginPath(); g.roundRect(i * 7, (H - h) / 2, 4, h, 2); g.fill();
      }
    }
    const decode = async data => { const b = await context().decodeAudioData(data), x = b.getChannelData(0).slice(); let top = 0; x.forEach(v => { top = Math.max(top, Math.abs(v)); }); return top > .001 ? x.map(v => v / top * .75) : x; };
    const loadSample = async () => decode(await (await fetch(box.dataset.src)).arrayBuffer());
    function stop() { if (source) { source.onended = null; try { source.stop(); } catch (e) {} source = null; } cancelAnimationFrame(raf); buttons.forEach(b => b.setAttribute('aria-pressed', 'false')); draw(0); }
    async function sing(b) {
      const mine = ++job; stop(); b.setAttribute('aria-pressed', 'true'); context(); note.textContent = '';
      if (!sound) sound = await loadSample(); if (mine !== job) return;
      await wait(20); shown = limit(EFFECTS[b.dataset.v](sound)); if (mine !== job) return;
      const buf = ctx.createBuffer(1, shown.length, RATE); buf.copyToChannel(Float32Array.from(shown), 0); source = ctx.createBufferSource(); source.buffer = buf; source.connect(ctx.destination); source.onended = stop; source.start(); startAt = ctx.currentTime;
      const move = () => { if (!source) return; draw((ctx.currentTime - startAt) / buf.duration); raf = requestAnimationFrame(move); }; move();
    }
    const from = b => { sampleBtn.setAttribute('aria-pressed', String(b === sampleBtn)); rec.setAttribute('aria-pressed', String(b === rec)); };
    buttons.forEach(b => b.addEventListener('click', () => { if (b.getAttribute('aria-pressed') === 'true') { job++; stop(); } else sing(b); }));
    sampleBtn.addEventListener('click', () => { from(sampleBtn); sound = null; sing(buttons[0]); });
    rec.addEventListener('click', async () => {
      if (rec.classList.contains('busy')) return;
      job++; stop(); note.textContent = ''; const text = rec.querySelector('span'), was = text.textContent; let mic;
      try { mic = await navigator.mediaDevices.getUserMedia({audio: true}); } catch (e) { note.textContent = box.dataset.mic; return; }
      const recorder = new MediaRecorder(mic), parts = []; recorder.ondataavailable = e => parts.push(e.data);
      rec.classList.add('busy'); text.textContent = rec.dataset.busy; recorder.start(); await wait(4000);
      await new Promise(r => { recorder.onstop = r; recorder.stop(); }); mic.getTracks().forEach(t => t.stop()); rec.classList.remove('busy'); text.textContent = was;
      try { sound = await decode(await new Blob(parts, {type: recorder.mimeType}).arrayBuffer()); from(rec); sing(buttons[1]); } catch (e) { sound = null; note.textContent = box.dataset.mic; }
    });
    draw(0); addEventListener('resize', () => draw(0)); window.voiceTest = EFFECTS;
  }

  // --- The helper's phone ----------------------------------------------------------------------
  if ($('duo')) {
    const run = document.querySelector('#duoWire .run'), frame = $('remoteFrame'), roles = all('.roles button');
    S.on('remote', () => { const n = 330; run.animate([{opacity: 1, strokeDasharray: `60 ${n * 3}`, strokeDashoffset: 60}, {opacity: 1, strokeDasharray: `60 ${n * 3}`, strokeDashoffset: -n}], {duration: 700, easing: 'ease-in-out'}); });
    roles.forEach(b => b.addEventListener('click', () => {
      roles.forEach(x => x.setAttribute('aria-pressed', String(x === b))); all('.duo-hint').forEach(p => { p.hidden = p.dataset.role !== b.dataset.role; });
      frame.src = frame.dataset.src.replace('k=mod', 'k=' + b.dataset.role);
    }));
  }

  // --- The whole program with small tasks ---------------------------------------------------------
  if ($('tasks')) {
    const box = $('tasks'), done = name => { const li = box.querySelector(`[data-task="${name}"]`); if (li.classList.contains('done')) return; li.classList.add('done'); li.querySelector('.tg').classList.add('on'); if (all('li:not(.done)', box).length === 0) box.querySelector('.tasks-done').hidden = false; };
    const LISTS = ['triggers', 'chat_triggers', 'like_triggers', 'platform_triggers'], off = c => LISTS.reduce((n, k) => n + (c[k] || []).filter(t => t.enabled === false).length, 0) + ['follow_trigger', 'share_trigger', 'random_gift_trigger', 'master_gift', 'inactivity_timer'].filter(k => (c[k] || {}).enabled === false).length;
    let roses = 0; all('[data-gift="Rose"]').forEach(b => b.addEventListener('click', () => { if (++roses >= 3) done('gift'); }));
    S.on('test', () => done('test')); S.on('poll', () => done('poll'));
    S.on('config', x => {
      if (x.now.triggers && x.before.triggers && off(x.now) > off(x.before)) done('off');
      const a = x.before.overlay_widgets || {}, b = x.now.overlay_widgets || {}; if (Object.keys(b).some(k => b[k] && a[k] && b[k].x != null && (Math.abs(b[k].x - a[k].x) > .5 || Math.abs(b[k].y - a[k].y) > .5))) done('move');
    });
  }

  // --- A film from YouTube: our picture first, the player only after a click --------------------------
  const tube = (link, stage, changed) => {
    let frame = null, state = null;
    addEventListener('message', e => {
      if (!frame || e.source !== frame.contentWindow) return;
      let d; try { d = JSON.parse(e.data); } catch (_) { return; }
      const s = d && d.info && d.info.playerState;
      if (typeof s === 'number' && s !== state) { state = s; changed(s); }
    });
    const drop = () => { if (frame) frame.remove(); frame = state = null; };
    const say = m => frame.contentWindow.postMessage(JSON.stringify(m), '*');
    return {
      play(id) {
        drop(); // a new frame every time: a changed address would fill the browser's Back button
        frame = document.createElement('iframe'); frame.title = 'YouTube'; frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; frame.allowFullscreen = true; frame.referrerPolicy = 'strict-origin-when-cross-origin';
        frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&playsinline=1&enablejsapi=1&hl=' + document.documentElement.lang + '&origin=' + encodeURIComponent(location.origin);
        const f = frame; f.addEventListener('load', () => { if (f === frame) say({event: 'listening', id: 1, channel: 'widget'}); });
        count('video_start', {video: id});
        link.hidden = true; stage.classList.remove('cover'); stage.append(frame); frame.focus({preventScroll: true});
      },
      pause() { say({event: 'command', func: 'pauseVideo', args: []}); },
      reset() { drop(); link.hidden = false; stage.classList.add('cover'); },
      get playing() { return state === 1 || state === 3; }
    };
  };
  // --- Home: the promo film ------------------------------------------------------------------------
  if ($('promo') && $('promo').dataset.yt) {
    const link = $('promo'), player = tube(link, $('promoStage'), s => { if (s === 0) player.reset(); }), start = e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); player.play(link.dataset.yt); };
    player.reset(); link.addEventListener('click', start); $('promoPlay').addEventListener('click', start);
  } else if ($('promo')) {
    const film = $('promo'), stage = $('promoStage'), cover = on => { stage.classList.toggle('cover', on); film.controls = !on; };
    const start = () => { cover(false); const p = film.play(); if (p) p.catch(() => {}); };
    cover(true);
    $('promoPlay').addEventListener('click', () => { start(); film.focus({preventScroll: true}); });
    film.addEventListener('click', () => { if (stage.classList.contains('cover')) start(); });
    film.addEventListener('ended', () => { film.load(); cover(true); });
  }
  // --- Help: guides and video lessons ---------------------------------------------------------------
  if ($('guides')) { const list = all('.tabs button'), panes = all('.guide'); tabs(list, b => { mark(list, b); panes.forEach(p => { p.hidden = p.dataset.g !== b.dataset.g; }); }); }
  if ($('video') && $('video').dataset.yt) {
    // The same with YouTube's player.
    const link = $('video'), stage = $('vidStage'), lessons = all('#vidList a'), current = () => lessons.find(a => a.getAttribute('aria-current'));
    const lesson = a => { lessons.forEach(x => { if (x === a) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); }); link.href = a.href; link.dataset.yt = a.dataset.yt; link.firstElementChild.src = a.dataset.poster; };
    const player = tube(link, stage, s => {
      stage.parentNode.classList.toggle('playing', s === 1 || s === 3);
      if (s !== 0) return;
      const next = lessons[lessons.indexOf(current()) + 1];
      lesson(next || lessons[0]); if (next) player.play(next.dataset.yt); else player.reset();
    });
    const start = e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); player.play(current().dataset.yt); };
    player.reset(); link.addEventListener('click', start); $('vidPlay').addEventListener('click', start);
    lessons.forEach(a => a.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      if (a === current() && player.playing) { player.pause(); return; }
      lesson(a); player.play(a.dataset.yt);
      const top = stage.getBoundingClientRect().top - 84; if (top < 0) scrollBy({top: top, behavior: 'smooth'});
    }));
  } else if ($('video')) {
    // One player, the list picks what it plays, the next one follows by itself.
    const video = $('video'), stage = $('vidStage'), lessons = all('#vidList a');
    const lesson = a => { lessons.forEach(x => { if (x === a) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); }); video.poster = a.dataset.poster; video.src = a.href; };
    const cover = on => { stage.classList.toggle('cover', on); video.controls = !on; };
    const start = () => { cover(false); const p = video.play(); if (p) p.catch(() => {}); };
    cover(true);
    $('vidPlay').addEventListener('click', () => { start(); video.focus({preventScroll: true}); });
    video.addEventListener('click', () => { if (stage.classList.contains('cover')) start(); });
    lessons.forEach(a => a.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      if (a.getAttribute('aria-current') && !video.paused) { video.pause(); return; }
      if (!a.getAttribute('aria-current')) lesson(a);
      start(); const top = stage.getBoundingClientRect().top - 84; if (top < 0) scrollBy({top: top, behavior: 'smooth'});
    }));
    ['play', 'pause'].forEach(n => video.addEventListener(n, () => stage.parentNode.classList.toggle('playing', !video.paused)));
    video.addEventListener('ended', () => { const i = lessons.findIndex(a => a.getAttribute('aria-current')) + 1; if (i < lessons.length) { lesson(lessons[i]); start(); } else { lesson(lessons[0]); cover(true); } });
  }
  if ($('getToggle')) { const t = $('getToggle'); setTimeout(() => t.classList.add('on'), calm ? 0 : 700); t.addEventListener('click', () => t.classList.toggle('on')); $('getIt').addEventListener('click', () => { t.classList.add('on'); again(t, 'zap'); }); }
})();
