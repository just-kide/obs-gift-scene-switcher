// The live demo on the site. The frames below are the program's own pages
// (panel + stream overlays, exported by tools/build_site.py); this file stands
// in for the program behind them: same addresses, same answers, all in memory.
// Nothing is sent anywhere, and a reload starts it over.
(function () {
  'use strict';
  var server = null;
  try {
    var w = window;
    for (;;) { if (w.DemoServer) { server = w.DemoServer; break; } if (w.parent === w) break; w = w.parent; }
    for (w = window.opener; !server && w;) { if (w.DemoServer) server = w.DemoServer; else if (w.parent === w) break; w = w.parent; }
  } catch (e) {}
  if (server) { server.install(window); return; }
  if (!window.DEMO_TEXT) { location.replace('../'); return; }

  var DATA = window.DEMO_DATA, TX = window.DEMO_TEXT, LANG = window.DEMO_LANG, BASE = window.DEMO_BASE;
  var clone = function (x) { return JSON.parse(JSON.stringify(x)); };
  // "§name" in the prepared settings = a text in the page's language.
  // A page may ask for its own starting settings (window.DEMO_SETUP).
  var SETUP = window.DEMO_SETUP || {};
  var cfg = JSON.parse(JSON.stringify(Object.assign({}, DATA.config, SETUP.config || {})), function (k, v) { return typeof v === 'string' && v.charAt(0) === '§' ? TX[v.slice(1)] : v; });
  var gifts = clone(DATA.gifts), rev = 1, streams = [], windows = [], hooks = {};
  var live = true, active = false, ttsOn = false, likes = 184, ids = 0;
  var hook = function (name, value) { (hooks[name] || []).forEach(function (fn) { fn(value); }); };
  var now = function () { return Date.now() / 1000; };
  var pick = function (list) { return list[Math.floor(Math.random() * list.length)]; };
  var emoji = function (ch) { return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="50" y="55" font-size="78" text-anchor="middle" dominant-baseline="central">' + ch + '</text></svg>'); };
  var face = function (ch, color) { return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="' + color + '"/><text x="50" y="55" font-size="56" text-anchor="middle" dominant-baseline="central">' + ch + '</text></svg>'); };
  gifts.forEach(function (g) { g.img = emoji(g.emoji); delete g.emoji; });
  var giftOf = function (name) { var n = String(name || '').toLowerCase(); return gifts.find(function (g) { return g.name.toLowerCase() === n; }); };
  var VIEWERS = [['olia.k', '🦊', '#7c3aed'], ['max_007', '🐼', '#0ea5e9'], ['zhenya_star', '🌟', '#f59e0b'], ['Dasha', '🐱', '#ec4899'], ['ivan_pro', '🐻', '#22c55e'], ['lena.live', '🐰', '#f43f5e'], ['Tim', '🐸', '#14b8a6']]
    .map(function (v) { return {nick: v[0], avatar: face(v[1], v[2])}; });
  var YOU = {nick: TX.you, avatar: face('😎', '#8b7bff')};

  // --- Streams (the pages' EventSource) --------------------------------------
  function send(kind, message) {
    var text = JSON.stringify(message);
    streams.slice().forEach(function (s) { if (s.kinds[kind] != null) s.push(kind, text); });
  }
  function kindOf(url) {
    if (url.indexOf('/api/chat/') === 0) return 'chat';
    if (url.indexOf('/api/poll/') === 0) return 'poll';
    if (url.indexOf('/api/widgets/') === 0) return (/[?&]w=(\w+)/.exec(url) || [])[1] || 'goals';
    return 'overlay';
  }
  function hello(kind) {
    if (kind === 'chat') return [chatSettings(), {type: 'history', session: 'demo', now: now(), version: DATA.version, messages: chat}];
    if (kind === 'poll') return [Object.assign(pollState(), {version: DATA.version})];
    if (kind === 'goals') return [goalState()];
    if (kind === 'timer') return [timerState()];
    if (kind === 'wheel') return [wheelState()];
    if (kind === 'ticker') return [tickerState()];
    if (kind === 'blur') return [{type: 'state', on: blurOn, frame: ''}];
    return [{type: 'hello', version: DATA.version}, {type: 'effects', items: effectList()}, {type: 'widgets', widgets: cfg.overlay_widgets}];
  }
  // «alerts.html?only=top_likers,likes_gauge»: a frame with these widgets alone, large and in the middle.
  function alone(only, text) {
    var m = JSON.parse(text);
    if (m.type === 'alert' || m.type === 'effects' || m.type === 'preview') return null;
    if (m.type === 'widgets') {
      var names = only.split(','), out = {theme: m.widgets.theme, style: m.widgets.style};
      names.forEach(function (n, i) { out[n] = Object.assign({}, m.widgets[n], {enabled: true, x: 50, y: 100 * (i + 0.5) / names.length, width: n === 'top_likers' ? 62 : 84}); });
      m.widgets = out;
    }
    return JSON.stringify(m);
  }
  function makeEventSource(win) {
    return function DemoEventSource(url) {
      var self = this, u = String(url), bus = u.indexOf('/api/overlay/bus') === 0, only = new URLSearchParams(win.location.search).get('only');
      this.url = u; this.readyState = 0; this.onmessage = this.onopen = this.onerror = null; this.kinds = {};
      if (bus) new URLSearchParams(u.split('?')[1]).getAll('s').forEach(function (s, i) { self.kinds[kindOf(s)] = i; });
      else this.kinds[kindOf(u)] = 0;
      this.push = function (kind, text) {
        if (self.readyState !== 1 || !self.onmessage) return;
        if (only && kind === 'overlay') { text = alone(only, text); if (!text) return; }
        self.onmessage({data: bus ? '{"u":' + self.kinds[kind] + ',"m":' + text + '}' : text});
      };
      this.close = function () { self.readyState = 2; streams = streams.filter(function (s) { return s !== self; }); };
      this.addEventListener = function (name, fn) { self['on' + name] = fn; };
      streams.push(this);
      setTimeout(function () {
        if (self.readyState === 2) return;
        self.readyState = 1;
        if (self.onopen) self.onopen({});
        Object.keys(self.kinds).forEach(function (k) { hello(k).forEach(function (m) { self.push(k, JSON.stringify(m)); }); });
      }, 0);
      win.addEventListener('pagehide', this.close);
    };
  }

  // --- Chat -------------------------------------------------------------------
  var chat = [], giftLine = null;
  function chatSettings() { return {type: 'settings', settings: cfg.chat_overlay, enabled: true, locked: false}; }
  function say(platform, user, text, kind) {
    var m = {type: 'chat', id: ++ids, ts: now(), platform: platform, user: user, text: text, kind: kind || 'chat', total: 0};
    chat.push(m); chat = chat.slice(-60); send('chat', m); return m;
  }
  function sayGift(user, gift, count) {
    if (giftLine && giftLine.user === user && giftLine.gift === gift && now() - giftLine.ts < 8) {
      giftLine.total += count; giftLine.ts = now(); giftLine.text = '🎁 ' + gift + ' ×' + giftLine.total; send('chat', giftLine); return;
    }
    giftLine = say('tiktok', user, '🎁 ' + gift + (count > 1 ? ' ×' + count : ''), 'event'); giftLine.gift = gift; giftLine.total = count;
  }

  // --- Alerts and their queue ---------------------------------------------------
  var waiting = [], cur = null, paused = false, guardUntil = 0;
  function fill(text, ctx) { return String(text || '').replace(/\{(nick|gift|count|amount|message)\}/g, function (_, k) { return ctx[k] == null ? '' : ctx[k]; }).replace(/\s+/g, ' ').trim(); }
  function blocksOf(overlay, ctx) {
    var all = (overlay || {}).blocks || {}, out = [];
    ['gift', 'avatar', 'nick', 'text'].forEach(function (key) {
      var b = all[key]; if (!b || !b.enabled) return;
      var item = {key: key, x: b.x, y: b.y, size: b.size};
      if (key === 'nick' || key === 'text') {
        var text = key === 'nick' ? ctx.nick || '' : fill(b.text, ctx); if (!text) return;
        Object.assign(item, {type: 'text', text: text, color: b.color || '#ffffff', outline: b.outline || '', font: b.font || '', bold: b.bold !== false});
      } else if (key === 'avatar') { if (!ctx.avatar) return; Object.assign(item, {type: 'image', url: ctx.avatar, round: true}); }
      else if (ctx.gift_image) Object.assign(item, {type: 'image', url: ctx.gift_image});
      else if (ctx.gift) Object.assign(item, {type: 'emoji', text: '🎁'}); else return;
      out.push(item);
    });
    return out;
  }
  var off = function (t, act) { return (t.off_actions || []).indexOf(act) >= 0; };
  function alertOf(t, ctx) { var b = off(t, 'alert') ? [] : blocksOf(t.overlay, ctx); return b.length ? {blocks: b, duration: +(t.overlay || {}).duration || 5} : null; }
  function sceneOf(t) { return (t.type === 'obs_scene' || t.type === 'obs_source') && !off(t, 'obs') ? t.type === 'obs_source' ? t.source || t.scene : t.scene : ''; }
  function keysOf(t) { return off(t, 'keys') ? '' : t.keys || ''; }
  // «Эффект на время»: only the countdown, nothing happens to the visitor's own keys and mouse.
  var effects = {}, voice = {on: false, mode: 'link', input: '', output: ''},
    micSet = {gain: 0, noise: 0, lowcut: 0, gate: -80, low: 0, mid: 0, high: 0, comp: 0, deess: 0},
    pcRole = '';
  function effectOf(t) { var e = t.effect || {}; return e.kind && !off(t, 'effect') && (e.kind !== 'key' || e.key) ? e : null; }
  function effectList() { return Object.keys(effects).map(function (k) { var e = effects[k]; return Object.assign({}, e, {left: Math.max(0, e.until - now())}); }).filter(function (e) { return e.left > 0; }); }
  function startEffect(e, short) {
    var id = e.kind === 'key' ? 'key:' + e.key : /^click_/.test(e.kind) ? e.kind : e.kind.split('_')[0], old = effects[id], from = old && old.kind === e.kind && old.until > now() ? old.until : now(), sec = short ? Math.min(10, e.seconds) : e.seconds;
    effects[id] = {id: id, kind: e.kind, key: e.key, label: e.label || '', until: from + sec, total: from + sec - now()};
    send('overlay', {type: 'effects', items: effectList()});
    hook('effect', {kind: e.kind, key: e.key, seconds: effects[id].total});
  }
  // «Бегущая строка»: a trigger's line goes first, then the visitor's own text on its schedule.
  var ticker = {now: null, queue: [], timer: 0, due: 0}, blurOn = false;
  function tickerText() { return String((cfg.ticker || {}).text || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean).join('   •   '); }
  function tickerSpeed() { return {slow: 12, normal: 18, fast: 28}[(cfg.ticker || {}).speed] || 18; }
  function tickerState() {
    var t = cfg.ticker || {}, n = ticker.now;
    return {type: 'state', now: n ? {id: n.id, text: n.text, own: n.own, left: n.until ? Math.max(0, n.until - now()) : null} : null, speed: tickerSpeed(), color: t.color || '', background: t.background || '', opacity: t.opacity == null ? 80 : t.opacity, position: t.position || 'bottom'};
  }
  function tickerRun(text, seconds, own) {
    clearTimeout(ticker.timer);
    var sec = seconds == null ? null : Math.max(+seconds || 0, (100 + 2.6 * text.length) / tickerSpeed());
    ticker.now = {id: ++ids, text: text, own: own, until: sec == null ? 0 : now() + sec};
    send('ticker', tickerState());
    if (sec != null) ticker.timer = setTimeout(function () { ticker.now = null; send('ticker', tickerState()); tickerNext(); }, sec * 1000);
  }
  function tickerNext() {
    var t = cfg.ticker || {};
    if (ticker.queue.length) { if (!ticker.now || ticker.now.own) { var j = ticker.queue.shift(); tickerRun(j[0], j[1], false); } return; }
    if (ticker.now || !t.enabled || !tickerText()) return;
    if (t.mode === 'always') tickerRun(tickerText(), null, true);
    else if (t.mode !== 'times' && now() >= ticker.due) { ticker.due = now() + (t.every_minutes || 10) * 60; tickerRun(tickerText(), t.seconds || 20, true); }
  }
  function tickerConfig(was) {
    var t = cfg.ticker || {}, key = function (x) { x = x || {}; return JSON.stringify([x.enabled, x.mode, x.every_minutes, x.text]); };
    if (key(was) !== key(t)) { ticker.due = 0; if (ticker.now && ticker.now.own) { clearTimeout(ticker.timer); ticker.now = null; } }
    send('ticker', tickerState()); tickerNext();
  }
  setInterval(function () { tickerNext(); }, 1000);
  function lineOf(t) { return off(t, 'ticker') ? '' : String((t.ticker || {}).text || '').trim(); }
  // What a trigger reads aloud (comment_tts.speech_template), here with the browser's voice.
  function sayOf(t) {
    var s = t.speech || {}, b = ((t.overlay || {}).blocks || {}).text || {}, own = String(s.text || '').trim(), text = b.enabled ? String(b.text || '').trim() : '';
    return !s.on ? '' : own || (!text ? '{nick}. {gift}' : text.indexOf('{nick}') >= 0 ? text : '{nick}. ' + text);
  }
  function speak(text) {
    text = text.replace(/ [x×](\d+)/g, function (_, n) { return n === '1' ? '' : ', ' + n; });
    try { var u = new SpeechSynthesisUtterance(text); u.lang = LANG; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
  }
  function brief(j) {
    var actions = [];
    if (alertOf(j.t, j.ctx)) actions.push('alert');
    if (j.t.sound_file && !off(j.t, 'sound')) actions.push('sound');
    if (sayOf(j.t)) actions.push('speech');
    if (lineOf(j.t)) actions.push('ticker');
    if (effectOf(j.t)) actions.push('effect');
    if (keysOf(j.t)) actions.push('keys');
    if (sceneOf(j.t)) actions.push('obs');
    return {id: j.id, title: j.title, nick: j.ctx.nick || '', count: j.ctx.gift ? j.ctx.count : null, image: j.ctx.gift_image || '', actions: actions};
  }
  function guard() { return Math.max(0, Math.round(guardUntil - now())); }
  function desk() {
    return {queue: {running: cur ? [brief(cur)] : [], waiting: waiting.slice(0, 50).map(brief), total: waiting.length, max: 200, paused: paused}, guard: guard(), effects: effectList(), voice: {on: false},
      obs: (cfg.obs_targets || []).map(function (o) { return {id: o.id, name: o.name, connected: true}; })};
  }
  function run(t, title, ctx, first) {
    var job = {id: ++ids, t: t, title: title, ctx: ctx, short: !!first};
    if (first || t.priority) waiting.unshift(job); else if (waiting.length < 200) waiting.push(job);
    pump(); return job;
  }
  function pump() {
    if (cur || paused) return;
    var i = guard() ? waiting.findIndex(function (j) { return j.t.active_during_master || j.guard; }) : 0;
    if (!waiting[i]) return;
    var j = cur = waiting.splice(i, 1)[0], alert = alertOf(j.t, j.ctx), scene = sceneOf(j.t), keys = keysOf(j.t);
    j.show = alert ? alert.duration + 0.5 : 0; j.wait = Math.max(j.show, scene ? +j.t.duration_seconds || 5 : 0, 0.4);
    if (alert) send('overlay', Object.assign({type: 'alert', id: 'a' + j.id}, alert));
    hook('run', {title: j.title, nick: j.ctx.nick, actions: brief(j).actions, short: j.short});
    if (lineOf(j.t)) { ticker.queue.push([fill(lineOf(j.t), j.ctx), (j.t.ticker || {}).seconds]); tickerNext(); }
    if (sayOf(j.t)) speak(fill(sayOf(j.t), j.ctx));
    if (effectOf(j.t)) startEffect(effectOf(j.t), j.short);
    if (scene) hook('scene', scene);
    if (keys) hook('keys', keys);
    j.scene = scene; arm(j);
  }
  function arm(j) { clearTimeout(j.timer); j.timer = setTimeout(function () { end(j); }, j.wait * 1000); }
  function end(j) {
    clearTimeout(j.timer); if (cur !== j) return;
    if (j.scene) hook('scene', '');
    cur = null; setTimeout(pump, 250);
  }
  function skip(id) {
    var i = waiting.findIndex(function (j) { return j.id === id; });
    if (i >= 0) { waiting.splice(i, 1); return; }
    if (cur && (!id || cur.id === id)) { send('overlay', {type: 'skip', id: 'a' + cur.id}); end(cur); }
  }

  // --- What viewers do ------------------------------------------------------------
  var norm = function (s) { return String(s || '').trim().toLowerCase(); };
  function handleGift(name, count, viewer, total) {
    var g = giftOf(name) || {name: name, coins: 1, img: ''};
    sayGift(viewer.nick, g.name, count);
    goal('coins', g.coins * count); addTime((cfg.subathon || {}).per_coin * g.coins * count, viewer.nick);
    (cfg.wheels || []).forEach(function (x) { if (x.gift && norm(x.gift) === norm(g.name)) spin(x, viewer.nick); });
    var ctx = {nick: viewer.nick, avatar: viewer.avatar, gift: g.name, gift_image: g.img, count: total || count};
    var mg = cfg.master_gift || {};
    if (mg.enabled !== false && mg.gift && norm(mg.gift) === norm(g.name)) {
      guardUntil = now() + (+mg.pause_seconds || 60); run(mg, mg.gift, ctx, true).guard = true; pump(); return;
    }
    var on = (cfg.triggers || []).filter(function (t) { return t.enabled !== false; });
    var t = on.find(function (t) { return norm(t.gift) === norm(g.name); }) || on.find(function (t) { return t.gift === '*'; });
    if (!t) return;
    var title = t.display_name || g.name;
    if (t.combo_once) {
      var same = function (j) { return j && j.t === t && j.ctx.nick === ctx.nick && j.ctx.gift === ctx.gift; };
      if (same(cur)) { cur.ctx.count = ctx.count; send('overlay', {type: 'update', id: 'a' + cur.id, blocks: blocksOf(t.overlay, cur.ctx)}); arm(cur); return; }
      var w = waiting.find(same); if (w) { w.ctx.count = ctx.count; return; }
      run(t, title, ctx); return;
    }
    for (var i = Math.min(count, 10); i > 0; i--) run(t, title, Object.assign({}, ctx, {count: ctx.count - i + 1}));
  }
  var chatAt = {};
  function handleChat(platform, viewer, text) {
    say(platform, viewer.nick, text);
    var low = norm(text);
    (cfg.chat_triggers || []).forEach(function (t, i) {
      if (t.enabled === false || now() - (chatAt[i] || 0) < 4) return;
      var hit = (t.words || []).find(function (w) { return low.indexOf(norm(w)) >= 0; });
      if (hit) { chatAt[i] = now(); run(t, t.display_name || '«' + t.words[0] + '»', {nick: viewer.nick, avatar: viewer.avatar, message: text}); }
    });
    if (poll.phase === 'open') { var n = parseInt(low, 10); if (n >= 1 && n <= poll.votes.length && String(n) === low) vote(n - 1); }
  }
  var fired = {}, tops = VIEWERS.slice(0, 6).map(function (v, i) { return {nickname: v.nick, avatar: v.avatar, likes: [96, 61, 44, 27, 15, 8][i]}; });
  function addLikes(n, viewer) {
    var before = likes, rnd = cfg.random_gift_trigger || {}; likes += n;
    if (viewer) { var u = tops.find(function (x) { return x.nickname === viewer.nick; }); if (!u) tops.push(u = {nickname: viewer.nick, avatar: viewer.avatar, likes: 0}); u.likes += n; }
    goal('likes', n);
    (cfg.like_triggers || []).forEach(function (t, i) {
      var key = t.id || i;
      if (t.enabled === false || fired[key] || likes < t.likes || before >= t.likes) return;
      fired[key] = 1; run(t, t.display_name || t.likes + ' ❤', {nick: (viewer || VIEWERS[0]).nick, avatar: (viewer || VIEWERS[0]).avatar, count: t.likes});
    });
    if (rnd.enabled && rnd.likes > 0 && Math.floor(likes / rnd.likes) > Math.floor(before / rnd.likes) && (rnd.repeat || before < rnd.likes)) {
      var pool = (cfg.triggers || []).filter(function (t) { return t.in_random_pool && t.enabled !== false; }), t = pool.length ? pick(pool) : null;
      if (t) { var g = giftOf(t.gift) || {}; run(t, t.display_name || t.gift, {nick: TX.draw, gift: t.gift, gift_image: g.img, count: 1}); }
    }
  }
  function follow(viewer) {
    say('tiktok', viewer.nick, '➕ ' + TX.followed, 'event'); goal('follows', 1);
    var t = cfg.follow_trigger || {};
    if (t.enabled) run(t, t.display_name || TX.newFollower, {nick: viewer.nick, avatar: viewer.avatar});
  }

  // --- Poll, goals, timer, wheel ----------------------------------------------------
  var poll = {phase: 'idle', p: null, votes: [], ends: 0, winners: []}, pollTimer = 0;
  function pollState() {
    var s = {type: 'state', seq: ++ids, phase: poll.phase, demo: false}, p = poll.p; if (!p) return s;
    var total = poll.votes.reduce(function (a, b) { return a + b; }, 0);
    return Object.assign(s, {id: p.id, question: p.question, image: '', image_kind: '', total: total, voters: total, winners: poll.winners, results_seconds: p.results_seconds || 0,
      options: p.options.map(function (o, i) { return {label: o.label, number: p.numbers === false ? 0 : i + 1, words: (o.words || []).slice(0, 3), gift: o.gift || '', gift_votes: o.gift_votes || 1, votes: poll.votes[i], percent: total ? Math.round(poll.votes[i] * 100 / total) : 0}; }),
      remaining: poll.ends ? Math.max(0, poll.ends - now()) : null, duration: poll.ends ? p.duration_seconds : 0});
  }
  function startPoll(id, seed) {
    var p = (cfg.polls || []).find(function (x) { return x.id === id; }) || (cfg.polls || [])[0]; if (!p) return;
    clearTimeout(pollTimer);
    poll = {phase: 'open', p: clone(p), votes: p.options.map(function (_, i) { return seed ? seed[i] || 0 : 0; }), ends: p.duration_seconds ? now() + p.duration_seconds : 0, winners: []};
    if (poll.ends) pollTimer = setTimeout(stopPoll, p.duration_seconds * 1000);
    send('poll', pollState()); if (!seed) hook('poll', p.id);
  }
  function vote(i) { if (poll.phase !== 'open') return; poll.votes[i]++; send('poll', pollState()); }
  function stopPoll() {
    if (poll.phase !== 'open') return; clearTimeout(pollTimer);
    var top = Math.max.apply(null, poll.votes); poll.phase = 'closed'; poll.ends = 0;
    poll.winners = top ? poll.votes.map(function (v, i) { return v === top ? i : -1; }).filter(function (i) { return i >= 0; }) : [];
    send('poll', pollState());
    pollTimer = setTimeout(function () { if (server.keepPoll) startPoll(poll.p.id); else hidePoll(); }, (poll.p.results_seconds || 10) * 1000);
  }
  function hidePoll() { clearTimeout(pollTimer); poll = {phase: 'idle', p: null, votes: [], ends: 0, winners: []}; send('poll', pollState()); }
  var progress = {};
  function goalState() {
    return {type: 'state', seq: ++ids, goals: (cfg.goals || []).map(function (g) {
      var v = progress[g.id] == null ? progress[g.id] = Math.round(g.target * 0.62) : progress[g.id];
      return {id: g.id, title: g.title, kind: g.kind, gift: g.gift || '', value: v, target: g.target, percent: Math.min(100, Math.round(v * 100 / g.target)), reached: v >= g.target, laps: 0};
    })};
  }
  function goal(kind, n) {
    var before = goalState().goals, hit = [];
    before.forEach(function (g) { if (g.kind !== kind || g.reached) return; progress[g.id] += n; if (progress[g.id] >= g.target) hit.push(g); });
    if (!before.some(function (g) { return g.kind === kind; })) return;
    send('goals', goalState());
    hit.forEach(function (g) { send('goals', {type: 'reached', id: g.id}); setTimeout(function () { progress[g.id] = Math.round(g.target * 0.1); send('goals', goalState()); }, 7000); });
  }
  var timer = {phase: 'running', left: 5025, at: now(), add: null};
  function timeLeft() { return timer.phase === 'running' ? Math.max(0, timer.left - (now() - timer.at)) : timer.left; }
  function timerState() { return {type: 'state', seq: ++ids, phase: timer.phase, remaining: timeLeft(), title: (cfg.subathon || {}).title || '', last_add: timer.add, enabled: true}; }
  function setTimer(phase, left) { timer = {phase: phase, left: left, at: now(), add: timer.add}; send('timer', timerState()); }
  function addTime(sec, reason) { if (!sec || timer.phase === 'idle') return; timer.left = Math.max(0, timeLeft() + sec); timer.at = now(); timer.add = {seq: ++ids, seconds: Math.round(sec), reason: reason || ''}; send('timer', timerState()); }
  var wheel = {phase: 'idle', w: null, result: 0, offset: 0.5, turns: 0, at: 0, by: ''}, wheelTimer = 0;
  function wheelState() {
    var s = {type: 'state', seq: ++ids, phase: wheel.phase, queue: 0}, x = wheel.w; if (!x) return s;
    return Object.assign(s, {id: x.id, title: x.title, sectors: x.sectors.map(function (c) { return {label: c.label, color: c.color || '#8b5cf6', weight: c.weight || 1}; }), result: wheel.result, offset: wheel.offset, turns: wheel.turns, spin_seconds: x.spin_seconds || 6, elapsed: now() - wheel.at, by: wheel.by});
  }
  function spin(x, by) {
    if (!x || wheel.phase === 'spinning' || !(x.sectors || []).length) return;
    clearTimeout(wheelTimer);
    var total = x.sectors.reduce(function (a, c) { return a + (c.weight || 1); }, 0), r = Math.random() * total, i = 0;
    while (i < x.sectors.length - 1 && (r -= x.sectors[i].weight || 1) >= 0) i++;
    wheel = {phase: 'spinning', w: clone(x), result: i, offset: 0.2 + Math.random() * 0.6, turns: 5, at: now(), by: by || ''};
    send('wheel', wheelState());
    wheelTimer = setTimeout(function () {
      wheel.phase = 'result'; send('wheel', wheelState());
      if (!server.keepWheel && x.auto_hide !== false) wheelTimer = setTimeout(function () { wheel = {phase: 'idle', w: null}; send('wheel', wheelState()); }, (x.result_seconds || 5) * 1000);
    }, (x.spin_seconds || 6) * 1000);
  }

  // --- The program's addresses -------------------------------------------------------
  function status() {
    var rnd = cfg.random_gift_trigger || {}, s = clone(DATA.status), top = Math.max(0, Math.min(10, +((cfg.overlay_widgets || {}).top_likers || {}).count || 0));
    var state = rnd.enabled && rnd.likes > 0 ? {enabled: true, repeat: !!rnd.repeat, target: rnd.likes, current: rnd.repeat ? likes % rnd.likes : Math.min(likes, rnd.likes)} : {enabled: false, target: rnd.likes || 0, current: 0, progress: 0};
    if (state.enabled) state.progress = Math.round(state.current / state.target * 1000) / 10;
    var p = pollState();
    return Object.assign(s, {tiktok_running: live, tiktok_username: cfg.tiktok_username, likes_total: likes, queue_size: waiting.length, config_rev: rev, tts_enabled: ttsOn, stream_platform: cfg.stream_platform || 'obs',
      overlay_alive: streams.some(function (x) { return x.kinds.overlay != null && x.readyState === 1; }) ? 1 : 0, master_pause_remaining: guard(), random_gift_trigger: state,
      top_likers: tops.slice().sort(function (a, b) { return b.likes - a.likes; }).slice(0, top), top_likers_count: top,
      poll: {phase: p.phase, demo: false, overlays: 0, id: p.id, question: p.question, total: p.total, remaining: p.remaining == null ? null : Math.round(p.remaining), hotkey_errors: {}},
      goals: goalState().goals, subathon: {phase: timer.phase, remaining: Math.round(timeLeft()), enabled: true, overlays: 0},
      wheel: {phase: wheel.phase, queue: 0, overlays: 0, id: (wheel.w || {}).id, title: (wheel.w || {}).title, result: wheel.phase === 'result' ? wheel.w.sectors[wheel.result].label : undefined},
      ticker: {text: ticker.now ? ticker.now.text : '', waiting: ticker.queue.length, overlays: 1}, blur: {on: blurOn, overlays: 1}});
  }
  function sample(gift) { var g = giftOf(gift && gift !== '*' ? gift : 'Rose') || {name: gift, img: ''}; return {nick: YOU.nick, avatar: YOU.avatar, gift: g.name, gift_image: g.img, count: 3, amount: '100', message: TX.chat[0]}; }
  function test(kind, index) {
    var section = {gift: 'triggers', chat: 'chat_triggers', like: 'like_triggers', platform: 'platform_triggers', follow: 'follow_trigger', share: 'share_trigger', guard: 'master_gift', idle: 'inactivity_timer', random: 'random_gift_trigger'}[kind];
    var t = Array.isArray(cfg[section]) ? cfg[section][index] : cfg[section]; if (!t) return null;
    if (kind === 'random') t = {type: t.extra_type, scene: t.extra_scene, source: t.extra_source, keys: t.extra_keys, overlay: t.extra_overlay, effect: t.extra_effect, ticker: t.extra_ticker, speech: t.extra_speech, sound_file: t.extra_sound_file, off_actions: t.extra_off_actions, duration_seconds: t.extra_duration_seconds};
    var ctx = sample(t.gift); if (kind !== 'gift' && kind !== 'guard') { delete ctx.gift; delete ctx.gift_image; } if (kind === 'like') ctx.count = t.likes;
    var acts = brief({t: t, ctx: ctx, id: 0, title: ''}).actions;
    if (acts.length) { quiet = now() + 14; if (cur) skip(); cur = null; run(t, t.display_name || (t.gift && t.gift !== '*' ? t.gift : TX.test), ctx, true); }
    return {actions: acts, overlay: 1, ticker: 1, title: t.display_name || t.gift || ''};
  }
  // --- The phone remote: ?k=mod is a moderator, ?k=super edits everything --------------
  // The described fields are the program's own (remote_editor.py, see build_site.py).
  var RE = DATA.remote, SECTION = Object.assign({}, RE.sections, RE.singles), PERMS = ['polls', 'wheel', 'timer', 'goals', 'triggers', 'tts', 'ticker', 'blur'];
  var fail = function (text) { return {status: 400, body: {detail: text}}; };
  var one = function (kind) { return !!RE.singles[kind]; };
  var newId = function () { return 'r' + (++ids) + Math.random().toString(36).slice(2, 8); };
  function remoteState(k) {
    var s = status(), out = {name: TX.helper, owner: false, perms: SETUP.perms || (k === 'super' ? PERMS : PERMS.slice(0, 6)), version: DATA.version,
      polls: (cfg.polls || []).map(function (p) { return {id: p.id, question: p.question}; }), poll: s.poll,
      wheels: (cfg.wheels || []).map(function (w) { return {id: w.id, title: w.title}; }), wheel: s.wheel, timer: s.subathon, goals: s.goals,
      triggers: (cfg.triggers || []).filter(function (t) { return t.gift && t.gift !== '*' && t.enabled !== false; }).map(function (t) { return {gift: t.gift, title: t.display_name || t.gift}; }),
      tts: {enabled: ttsOn, queue: 0}, blur: {on: (s.blur || {}).on, open: true}, ticker: {text: (s.ticker || {}).text || '', open: true}};
    PERMS.forEach(function (p) {
      if (out.perms.indexOf(p) >= 0) return;
      ({polls: ['polls', 'poll'], wheel: ['wheels', 'wheel']}[p] || [p]).forEach(function (key) { delete out[key]; });
    });
    if (k === 'super') {
      var items = [];
      Object.keys(RE.sections).forEach(function (kind) {
        (cfg[SECTION[kind]] || []).forEach(function (x) {
          x.remote_id = x.remote_id || newId();
          items.push({kind: kind, id: x.remote_id, title: titleOf(kind, x), by: x.created_by || '', on: x.enabled !== false, likes: x.likes, run: x.id, event: kind === 'platform' ? x.platform + ':' + x.event : undefined, name: x.name || '', min: x.min_amount || 0});
        });
      });
      Object.keys(RE.singles).forEach(function (kind) { items.push({kind: kind, id: '', title: '', by: '', on: (cfg[SECTION[kind]] || {}).enabled !== false}); });
      out.create = {kinds: Object.keys(SECTION), keys: true, obs: true, scenes: [TX.scene], targets: [], items: items, triggers: out.triggers ? out.triggers.map(function (x) { return [x.gift, x.title]; }) : []};
    }
    return out;
  }
  function titleOf(kind, x) { return kind === 'poll' ? x.question : kind === 'wheel' || kind === 'goal' ? x.title : x.display_name || (kind === 'platform' ? '' : x.gift || (x.words || []).slice(0, 3).join(', ')) || ''; }
  function remoteAction(a, id, value) {
    if (a === 'poll_start') startPoll(id); else if (a === 'poll_stop') stopPoll(); else if (a === 'poll_hide') hidePoll();
    else if (a === 'wheel_spin') spin((cfg.wheels || []).find(function (x) { return x.id === id; }), '📱 ' + TX.helper);
    else if (a === 'wheel_hide') { wheel = {phase: 'idle', w: null}; send('wheel', wheelState()); }
    else if (a === 'timer_add') addTime(+value || 0, '📱'); else if (a === 'timer_stop') setTimer('idle', 0);
    else if (a === 'timer_start') setTimer('running', 3600); else if (a === 'timer_toggle') setTimer(timer.phase === 'running' ? 'paused' : 'running', timeLeft());
    else if (a === 'goal_add') { progress[id] = Math.max(0, (progress[id] || 0) + (+value || 0)); send('goals', goalState()); }
    else if (a === 'goal_reset') { progress[id] = 0; send('goals', goalState()); }
    else if (a === 'trigger') { var t = (cfg.triggers || []).find(function (x) { return norm(x.gift) === norm(id); }); if (t) run(t, t.display_name || t.gift, sample(t.gift)); }
    else if (a === 'tts_mute' || a === 'tts_unmute') ttsOn = a === 'tts_unmute';
    else if (a.indexOf('blur_') === 0) route('/api/blur/' + a.slice(5), {method: 'POST'});
    else if (a.indexOf('ticker_') === 0) route('/api/ticker/' + a.slice(7), {method: 'POST'});
    hook('remote', a);
  }
  var SPOT = RE.start;
  function plainOf(kind, x) {
    if (kind !== 'random') return x;
    var out = {};
    Object.keys(x).forEach(function (k) { out[k.replace(/^extra_/, '')] = x[k]; });
    return out;
  }
  function fieldsOf(list, x) {
    return (list || []).map(function (f) {
      var v = x[f.k];
      if (f.t === 'event') v = {event: (x.platform || 'twitch') + ':' + (x.event || 'bits'), min: x.min_amount || 0, name: x.name || ''};
      if (f.t === 'gift') v = {name: x.gift || '', ids: x.gift_ids || []};
      if (f.t === 'color') v = v || f.usual;
      return Object.assign({}, f, {v: v});
    });
  }
  function remoteForm(kind, item) {
    var out = {fields: fieldsOf(RE.fields[kind], item), rows: RE.rows[kind]};
    var row = function (x) { var r = {label: x.label || ''}; RE.rows[kind].forEach(function (f) { r[f.k] = x[f.k]; }); return r; };
    if (kind === 'poll') return Object.assign(out, {question: item.question, options: (item.options || []).map(row), seconds: item.duration_seconds});
    if (kind === 'wheel') return Object.assign(out, {title: item.title, sectors: (item.sectors || []).map(row), words: item.words || [], gift: item.gift || ''});
    if (kind === 'goal') return Object.assign(out, {title: item.title, kind: item.kind, gift: item.gift, target: item.target});
    if (kind === 'timer') return Object.assign(out, {enabled: !!item.enabled});
    if (kind === 'blur') return Object.assign(out, {monitors: [[1920, 1080]]});
    if (kind === 'overlay') {
      var items = {};
      RE.layout.forEach(function (k) { items[k] = Object.assign({}, item[k], {on: !!(item[k] || {}).enabled}); });
      return {theme: item.theme || '', style: item.style || null, style_fields: RE.style_fields, presets: RE.presets, items: items};
    }
    if (RE.triggers.indexOf(kind) < 0) return out;
    var x = plainOf(kind, item), ov = x.overlay || {}, bl = ov.blocks || {}, off = x.off_actions || [], place = {media: {x: ov.media ? ov.x : 50, y: ov.media ? ov.y : 38, width: ov.media ? ov.width : 50}}, on = {}, tk = x.ticker || {}, fx = x.effect || {};
    var has = function (name) { return off.indexOf(name) < 0; };
    Object.keys(SPOT).forEach(function (b) { place[b] = Object.assign({}, SPOT[b], bl[b]); on[b] = !!(bl[b] || {}).enabled; });
    Object.assign(out, {enabled: x.enabled !== false, title: x.display_name || '',
      alert: {on: has('alert') && (on.gift || on.avatar || on.nick || on.text || !!ov.media), gift: on.gift, avatar: on.avatar, nick: on.nick, text: on.text ? bl.text.text : '', media: ov.media || '', seconds: ov.duration || 0, place: place, volume: ov.volume, chroma: ov.chroma || '', similarity: ov.similarity, smoothness: ov.smoothness},
      speech: {on: !!(x.speech || {}).on, text: (x.speech || {}).text || ''},
      sound: {on: !!x.sound_file && has('sound'), file: x.sound_file || '', volume: x.sound_volume == null ? 100 : x.sound_volume, target: x.sound_target || 'pc'},
      ticker: {on: !!tk.text && has('ticker'), text: tk.text || '', seconds: tk.seconds || 15},
      scene: {on: x.type !== 'none' && !!x.scene && has('obs'), what: x.type === 'obs_source' ? 'source' : 'scene', name: x.scene || '', source: x.source || '', seconds: x.duration_seconds || 5, targets: []},
      effect: Object.assign({kind: 'key', key: '', raw: false, seconds: 60, label: ''}, fx, {on: !!fx.kind && has('effect'), kind: fx.kind || 'key'}),
      keys: {on: !!x.keys && has('keys'), combo: x.keys || '', hold: x.keys_hold_seconds || 0},
      gift: x.gift || '', gift_ids: x.gift_ids || [], words: x.words || [], match: x.match || 'word', cooldown: x.cooldown_seconds, likes: x.likes});
    return out;
  }
  function takeMore(kind, x, more) {
    (RE.fields[kind] || []).forEach(function (f) {
      if (!more || !(f.k in more)) return;
      var v = more[f.k];
      if (f.t === 'event') { var at = v.event.split(':'); Object.assign(x, {platform: at[0], event: at[1], min_amount: +v.min || 0, name: v.name || ''}); }
      else if (f.t === 'gift') Object.assign(x, {gift: v.name, gift_ids: v.ids});
      else x[f.k] = f.t === 'int' || f.t === 'num' ? Math.max(f.min, Math.min(f.max, +v || 0)) : f.t === 'color' && v === f.usual ? '' : v;
    });
  }
  function remoteBuild(kind, d, old) {
    var clean = function (list) { return (list || []).map(function (s) { return String(s).trim(); }).filter(Boolean); }, x = clone(old || {});
    var rows = function (list, was) { return (list || []).map(function (r, i) { var o = Object.assign({}, (was || []).find(function (w) { return w.label === r.was; }), r); delete o.was; if (kind === 'wheel' && !o.color) o.color = ['#8b5cf6', '#ec4899', '#06b6d4', '#f59e0b', '#22c55e', '#ef4444'][i % 6]; return o; }); };
    takeMore(kind, x, d.more);
    if (kind === 'poll') { x.question = d.question; x.options = rows(d.options, x.options); x.duration_seconds = +d.seconds || 0; return x.question && x.options.length > 1 ? x : null; }
    if (kind === 'wheel') { x.title = d.title; x.gift = d.gift; x.words = d.words || []; x.sectors = rows(d.sectors, x.sectors); x.spin_seconds = x.spin_seconds || 5; return x.sectors.length > 1 ? x : null; }
    if (kind === 'goal') { x.title = d.title; x.kind = d.kind || 'coins'; x.gift = d.gift; x.target = +d.target || 0; return x.title && x.target > 0 ? x : null; }
    if (kind === 'overlay') {
      x.theme = d.theme;
      if (d.style) x.style = d.style;
      RE.layout.forEach(function (k) { if (d.items[k]) { x[k] = Object.assign({}, x[k], d.items[k], {enabled: d.items[k].on}); delete x[k].on; } });
      return x;
    }
    if ('enabled' in d) x.enabled = d.enabled;
    if (RE.triggers.indexOf(kind) < 0) return x;
    var p = plainOf(kind, x), al = d.alert || {}, so = d.sound || {}, tk = d.ticker || {}, sc = d.scene || {}, fx = d.effect || {}, ke = d.keys || {}, off = [], ov = Object.assign({}, p.overlay), bl = clone(ov.blocks || {}), act = {};
    ['gift', 'avatar', 'nick', 'text'].forEach(function (b) { bl[b] = Object.assign({}, SPOT[b], bl[b], (al.place || {})[b], {enabled: !!al[b]}); });
    bl.text.text = al.text || '';
    Object.assign(ov, al.media ? (al.place || {}).media : {}, {media: al.media || '', blocks: bl, duration: +al.seconds || 0, chroma: al.chroma || '', volume: +al.volume, similarity: +al.similarity, smoothness: +al.smoothness});
    if (!al.on) off.push('alert'); if (!so.on) off.push('sound'); if (!tk.on) off.push('ticker'); if (!sc.on) off.push('obs'); if (!fx.on) off.push('effect'); if (!ke.on) off.push('keys');
    Object.assign(act, {overlay: ov, off_actions: off, sound_file: so.file || '', sound_volume: +so.volume, sound_target: so.target, speech: {on: !!(d.speech || {}).on, text: (d.speech || {}).text || ''}, ticker: {text: tk.text || '', seconds: +tk.seconds || 15}, type: sc.name ? (sc.what === 'source' ? 'obs_source' : 'obs_scene') : 'none', scene: sc.name || null, source: sc.source || null, duration_seconds: +sc.seconds || 5,
      effect: {kind: fx.on || fx.key ? fx.kind : '', key: fx.key || '', raw: !!fx.raw, seconds: +fx.seconds || 60, label: fx.label || ''}, keys: ke.combo || null, keys_hold_seconds: +ke.hold || 0});
    Object.keys(act).forEach(function (k) { x[(kind === 'random' ? 'extra_' : '') + k] = act[k]; });
    if (one(kind)) return x;
    x.display_name = d.title || '';
    if (kind === 'gift') Object.assign(x, {gift: d.gift, gift_ids: d.gift_ids || []}); else if (kind === 'chat') Object.assign(x, {words: clean(d.words), match: d.match, cooldown_seconds: +d.cooldown || 0}); else if (kind === 'like') x.likes = +d.likes || 0;
    return (x.gift || (x.words || []).length || x.likes || x.event) && off.length < 6 ? x : null;
  }
  function remoteEdit(b) {
    var key = SECTION[b.kind], single = one(b.kind), list = single ? [] : cfg[key] = cfg[key] || [], i = list.findIndex(function (x) { return b.id && x.remote_id === b.id; }), old = single ? cfg[key] || {} : list[i], id = b.id;
    if (!single && !old && (b.id || (b.op !== 'save' && b.op !== 'get'))) return fail(TX.inApp);
    if (b.op === 'get') return {status: 200, body: {id: id, form: old ? remoteForm(b.kind, old) : {new: true, fields: fieldsOf(RE.fields[b.kind], RE.fresh[b.kind] || {}), rows: RE.rows[b.kind]}, state: remoteState('super')}};
    var before = clone(cfg);
    if (b.op === 'save') {
      var x = remoteBuild(b.kind, b.data || {}, old || RE.fresh[b.kind]); if (!x) return fail(TX.fillAll);
      if (single) cfg[key] = x;
      else if (old) list[i] = x;
      else { id = x.remote_id = newId(); x.id = newId(); x.created_by = TX.helper; if (b.kind === 'goal') progress[x.id] = 0; if (b.kind === 'gift') list.unshift(x); else list.push(x); }
    } else if (b.op === 'toggle') old.enabled = old.enabled === false;
    else if (b.op === 'delete') list.splice(i, 1);
    else if (b.op === 'test') run(plainOf(b.kind, old), titleOf(b.kind, old), sample(old.gift), true);
    if (b.op !== 'test') { if (b.kind === 'overlay') widgetsChanged(); if (b.kind === 'ticker') tickerConfig(before.ticker); refresh(); hook('config', {before: before, now: cfg}); }
    rev++; hook('remote', b.op);
    var r = {id: id, state: remoteState('super')};
    if (b.op === 'test') Object.assign(r, {actions: ['alert'], overlay: 1});
    return {status: 200, body: r};
  }
  function route(url, options) {
    var parts = url.split('?'), path = parts[0], q = new URLSearchParams(parts[1] || ''), post = (options.method || 'GET').toUpperCase() !== 'GET', body = {}, m;
    if (typeof options.body === 'string') { try { body = JSON.parse(options.body); } catch (e) {} }
    var ok = function (x, headers) { return {status: 200, body: x == null ? {status: 'ok'} : x, headers: headers || {}}; };
    if (path === '/api/config') {
      if (post) { var was = JSON.stringify(cfg.overlay_widgets), before = clone(cfg); Object.assign(cfg, body); rev++; hook('config', {before: before, now: cfg}); if (JSON.stringify(cfg.overlay_widgets) !== was) widgetsChanged(); tickerConfig(before.ticker); refresh(); }
      return ok(cfg, {'X-Config-Rev': String(rev)});
    }
    if (path === '/api/status') return ok(status());
    if (path === '/api/remote/state') return ok(remoteState(body.k));
    if (path === '/api/remote/action') { remoteAction(body.action, body.id, body.value); return ok(remoteState(body.k)); }
    if (path === '/api/remote/edit') return remoteEdit(body);
    if (path === '/api/remote/gifts') return ok({gifts: gifts, seen: DATA.seen.map(function (s) { return giftOf(s[0]); })});
    if (path === '/api/dashboard') return ok(desk());
    if (path === '/api/gifts') return ok({region: '', gifts: gifts, seen: DATA.seen.map(function (s) { return Object.assign({}, giftOf(s[0]), {count: s[1]}); })});
    if (path === '/api/gift-image') return ok({url: (giftOf(q.get('name')) || giftOf('Rose')).img});
    if (path === '/api/triggers/test') { hook('test', body.kind); var r = test(body.kind, body.index || 0); return r ? ok(r) : {status: 404, body: {detail: '…'}}; }
    if ((m = /^\/api\/queue\/([\w-]+)$/.exec(path))) {
      if (m[1] === 'skip') skip(body.id); else if (m[1] === 'clear') { waiting = []; } else if (m[1] === 'end-guard') { guardUntil = 0; skip(); } else paused = m[1] === 'pause';
      pump(); return ok(desk());
    }
    if (path === '/test' || path === '/gift') { handleGift(q.get('gift') || body.gift || 'Rose', 1, YOU); return ok(); }
    if (path === '/api/effects/stop') { Object.keys(effects).forEach(function (k) { if (!body.id || k === body.id) delete effects[k]; }); send('overlay', {type: 'effects', items: effectList()}); return ok(desk()); }
    if (post && path === '/api/network') { var net = DATA.answers[path]; net.remote = !!body.remote; net.base = net.remote ? net.name : net.here; return ok(net); }
    if (path === '/api/news') return ok({items: []});
    if (path === '/api/news/read') return ok({unread: 0, sig: ''});
    if (path === '/api/mic/find' || path === '/api/pc/find') return ok({computers: []});
    if (path.indexOf('/api/pc') === 0) {
      if (path === '/api/pc/role') pcRole = body.role || '';
      if (path === '/api/pc/connect' && body.address) return {status: 400, body: {detail: 'Тот компьютер не отвечает. Проверьте, что там запущена Triggera и выбрано «Здесь игра»'}, headers: {}};
      return ok({role: pcRole, here: {open: pcRole === 'game', address: '192.168.1.5:8080', asking: [], computers: [], name: ''},
        there: {on: pcRole === 'stream', state: pcRole === 'stream' ? 'none' : 'off', name: '', address: '', code: '', warning: '', delay_ms: null}});
    }
    if (path.indexOf('/api/voice') === 0 || path.indexOf('/api/mic/') === 0) {
      if (path === '/api/voice/devices') return ok({inputs: ['USB Microphone'], outputs: []});
      if (post && path === '/api/voice') voice = {on: !!body.on, mode: body.mode === 'device' ? 'device' : 'link', input: body.input || '', output: ''};
      if (post && path === '/api/voice/mic') micSet = body;
      if (post && path === '/api/mic/send') return {status: 400, body: {detail: 'Тот компьютер не отвечает. Проверьте, что там запущена Triggera и выбран «Микрофон с другого компьютера»'}, headers: {}};
      return ok({mic: micSet, net: {open: voice.input === '@net', address: '192.168.1.5:8080', asking: [], computers: [], name: '', mic: ''}, send: {on: false, state: 'off', name: '', input: ''},
        config: voice, state: voice.on ? {state: voice.input === '@net' ? 'no_net' : voice.mode === 'link' ? 'on' : 'no_cable', level: 0.05, out: 0.07, gate: true, trouble: ''} : {state: 'off'}, check: {}, blocked: false, link: {open: false, sound: false, silent: false, delay_ms: 0, path: '/voice/demo.html'}});
    }
    if (path === '/api/overlay/widgets') { hook('config', {before: {overlay_widgets: cfg.overlay_widgets}, now: {overlay_widgets: body}}); cfg.overlay_widgets = body; rev++; widgetsChanged(); return ok({overlay_widgets: body}); }
    if (path === '/api/overlay/preview') {
      if (body.action !== 'show') send('overlay', {type: 'preview_end'});
      else if (body.kind === 'widget') send('overlay', {type: 'preview', kind: 'widget', widget: body.widget, settings: body.settings});
      else send('overlay', {type: 'preview', kind: 'media', blocks: blocksOf(body.overlay, sample(body.gift))});
      return ok({alive: 1});
    }
    if (path === '/api/overlay/test') { send('overlay', {type: 'alert', id: 't' + (++ids), blocks: blocksOf(body.overlay, sample(body.gift)), duration: +(body.overlay || {}).duration || 5}); return ok({sent: true, alive: 1}); }
    if (path === '/api/chat/settings') { cfg.chat_overlay = body; send('chat', chatSettings()); return ok({chat_overlay: body}); }
    if (path === '/api/chat/clear') { chat = []; send('chat', {type: 'clear'}); return ok(); }
    if (path === '/api/poll/start') { startPoll(body.id); return ok(status().poll); }
    if (path === '/api/poll/stop') { stopPoll(); return ok(status().poll); }
    if (path === '/api/poll/hide') { hidePoll(); return ok(status().poll); }
    if (path === '/api/wheel/spin') { spin((cfg.wheels || []).find(function (x) { return x.id === q.get('id'); }) || (cfg.wheels || [])[0], ''); return ok(Object.assign({queued: true}, status().wheel)); }
    if (path === '/api/wheel/hide') { wheel = {phase: 'idle', w: null}; send('wheel', wheelState()); return ok({}); }
    if ((m = /^\/api\/subathon\/(\w+)$/.exec(path))) {
      var a = m[1], start = ((cfg.subathon || {}).start_minutes || 60) * 60;
      if (a === 'add') addTime(+q.get('seconds') || 0, ''); else if (a === 'pause' || (a === 'toggle' && timer.phase === 'running')) setTimer('paused', timeLeft()); else if (a === 'stop') setTimer('idle', 0); else setTimer('running', timer.phase === 'paused' ? timer.left : start);
      return ok(status().subathon);
    }
    if ((m = /^\/api\/goals\/(\w+)$/.exec(path))) { progress[body.id] = m[1] === 'add' ? (progress[body.id] || 0) + (+body.value || 0) : m[1] === 'set' ? +body.value || 0 : 0; send('goals', goalState()); return ok({goals: goalState().goals}); }
    if (path === '/api/ticker/show') { if (tickerText()) tickerRun(tickerText(), (cfg.ticker || {}).seconds || 20, true); return ok(status().ticker); }
    if (path === '/api/ticker/hide') { clearTimeout(ticker.timer); ticker.now = null; ticker.queue = []; ticker.due = now() + 600; send('ticker', tickerState()); return ok(status().ticker); }
    if (path === '/api/blur/monitors') return ok({monitors: [{width: 1920, height: 1080, primary: true}]});
    if ((m = /^\/api\/blur\/(on|off|toggle)$/.exec(path))) { blurOn = m[1] === 'toggle' ? !blurOn : m[1] === 'on'; send('blur', {type: 'state', on: blurOn, frame: ''}); return ok(status().blur); }
    if (path === '/api/tiktok/start') { live = true; if (body.username) cfg.tiktok_username = body.username; return ok(); }
    if (path === '/api/tiktok/stop') { live = false; return ok(); }
    if (path === '/api/tts/unmute' || path === '/api/tts/mute-now') { ttsOn = path === '/api/tts/unmute'; return ok(); }
    if (path === '/api/tts/voices') return ok({edge: [], google: [], google_error: ''});
    if (/^\/api\/(media|sounds)$/.test(path)) return {status: 400, body: {detail: TX.noFiles}};
    if (!post && DATA.answers[path]) return ok(DATA.answers[path]);
    return ok();
  }
  function widgetsChanged() { send('overlay', {type: 'widgets', widgets: cfg.overlay_widgets}); paint(); }
  function refresh() { send('goals', goalState()); send('timer', timerState()); }
  function paint() {
    var theme = (cfg.overlay_widgets || {}).theme || '';
    windows = windows.filter(function (x) { try { return !x.closed && x.document && x.document.documentElement; } catch (e) { return false; } });
    windows.forEach(function (x) {  // the main overlay and the panel see to their own widgets
      var page = /(chat|poll|goal|timer|wheel|ticker)[.]html/.exec(x.location.pathname);
      if (page && x.setLook) x.setLook(x.document.documentElement, x.overlayLook(cfg.overlay_widgets, page[1]));
    });
    hook('theme', theme);
  }

  // --- A page of the program starts inside a frame ---------------------------------------
  function install(win) {
    win.demoPanel = /panel[.]html$/.test(win.location.pathname);
    // «panel.html?part=chat#chat»: one page of the program without its menus.
    var part = win.demoPanel && new URLSearchParams(win.location.search).get('part');
    if (part) win.document.documentElement.className += ' part part-' + part;
    var real = win.fetch;
    win.fetch = function (url, options) {
      if (typeof url !== 'string' || url.charAt(0) !== '/') return real.call(win, url, options);
      return new win.Promise(function (resolve) {
        var r = route(url, options || {}), bare = r.status === 204;
        win.setTimeout(function () { resolve(new win.Response(bare ? null : JSON.stringify(r.body), {status: r.status, headers: Object.assign({'Content-Type': 'application/json'}, r.headers)})); }, 0);
      });
    };
    win.EventSource = makeEventSource(win);
    var open = win.open; win.open = function (url, name, spec) { return open.call(win, typeof url === 'string' && url.charAt(0) === '/' ? BASE + 'demo' + url : url, name, spec); };
    if (LANG !== 'ru') win.document.write('<script src="lang/' + LANG + '.js"></' + 'script><script src="translate.js"></' + 'script>');
    if (TX.font) win.document.write('<style>body, button, input, select, textarea { font-family: ' + TX.font + '; }</style>');
    windows.push(win);
    win.document.addEventListener('DOMContentLoaded', function () {
      paint();
      if (!win.demoPanel) return;
      hook('panel');
      var show = win.showPage, css = win.document.createElement('style');
      css.textContent = '.rail-item[data-page="setup"], .rail-item[data-page="tts"], #uiLangSelect, #langBox, .lang-switch, #helpBtn { display: none !important; }' +
        '.part .rail, .part .subnav, .part .topbar, .part-chat #chatOverlayCard, .part-chat .page-head { display: none !important; } .part .app { display: block; } .part .main { height: 100vh; } .part .content { padding: 20px; }' +
        '@media (max-width: 760px) { .part .content { padding: 14px; } }' +
        '@media (min-width: 761px) { .part-overlays .cv { display: grid; grid-template-columns: minmax(0, 1fr) 360px; height: 100%; } .part-overlays .content { overflow: hidden; } .part-overlays .cv-main { min-height: 0; display: flex; flex-direction: column; } .part-overlays .cv-stage-wrap { flex: 1; min-height: 0; height: auto; } .part-overlays .cv-side { overflow-y: auto; border-top: 0; border-left: 1px solid var(--border); } }';
      win.document.head.appendChild(css);
      win.showPage = function (page) { if (page === 'setup' || page === 'tts' || (part && page !== part)) { win.toast(TX.inApp); return; } show(page); };
    });
  }

  // --- A stream that goes on by itself while the visitor watches ---------------------------
  var step = 0, quiet = 0, combo = null;
  var SHOW = ['chat', 'likes', 'chat', 'combo', 'chat', 'likes', 'event', 'chat', 'follow', 'chat', 'gift', 'likes', 'chat'];
  setInterval(function () { if (active && live && !document.hidden) addLikes(1 + Math.floor(Math.random() * 6), pick(VIEWERS)); }, 1300);
  setInterval(function () {
    if (!active || !live || document.hidden) return;
    var what = SHOW[step++ % SHOW.length], busy = now() < quiet, v = pick(VIEWERS);
    if (poll.phase === 'open' && Math.random() < 0.7) vote(Math.random() < 0.5 ? 0 : Math.floor(Math.random() * poll.votes.length));
    if (what === 'chat') { handleChat(pick(['tiktok', 'tiktok', 'twitch', 'youtube', 'kick']), v, TX.chat[Math.floor(step / 2) % TX.chat.length]); return; }
    if (what === 'event') { say('twitch', v.nick, '💎 Bits 100', 'event'); return; }
    if (busy || waiting.length > 2 || SETUP.calm) return;
    if (what === 'follow') follow(v);
    if (what === 'gift') handleGift(pick(['Doughnut', 'Galaxy']), 1, v);
    if (what === 'combo') { var n = 0, rose = setInterval(function () { n++; handleGift('Rose', 1, v, n); if (n >= 7 || now() < quiet) clearInterval(rose); }, 330); }
  }, 2700);

  // One event of every kind, as if it had just come from a viewer.
  function platformRun(event, viewer, ctx) {
    var t = (cfg.platform_triggers || []).find(function (x) { return x.event === event; });
    if (t) run(t, t.display_name || event, Object.assign({nick: viewer.nick, avatar: viewer.avatar}, ctx));
  }
  var burst = 0;
  function happen(kind) {
    var v = YOU; quiet = now() + 14; clearInterval(burst);
    if (cur || waiting.length) { waiting = []; if (cur) skip(); }
    if (kind === 'gift') handleGift('Doughnut', 1, v);
    else if (kind === 'combo') { var n = 0, one = function () { handleGift('Rose', 1, v, ++n); if (n >= 12) clearInterval(burst); }; one(); burst = setInterval(one, 240); }
    else if (kind === 'chat') { chatAt = {}; handleChat('tiktok', v, TX.dance); }
    else if (kind === 'likes') { fired = {}; likes = 988; addLikes(14, v); }
    else if (kind === 'follow') follow(v);
    else if (kind === 'donation') { say('donatello', v.nick, '💸 200 ₴: ' + TX.chat[1], 'event'); platformRun('donation', v, {amount: '200', message: TX.chat[1]}); }
    else if (kind === 'platform') { say('twitch', v.nick, '💎 Bits 500', 'event'); platformRun('bits', v, {amount: '500'}); }
    else if (kind === 'twitch') happen('platform');
    else if (kind === 'kick') { say('kick', v.nick, '🎁 Kicks (100)', 'event'); platformRun('kicks', v, {amount: '100'}); }
    else if (kind === 'youtube') { say('youtube', v.nick, '💰 Super Chat ≈ 250 ₴', 'event'); platformRun('superchat', v, {amount: '250'}); }
    else if (kind === 'silence') { var t = cfg.inactivity_timer || {}; run(t, TX.test, {}); }
  }

  server = window.DemoServer = {
    happen: happen,
    effect: function (e) { startEffect(Object.assign({key: '', label: '', seconds: 10}, e)); },
    stopEffects: function () { effects = {}; send('overlay', {type: 'effects', items: []}); },
    say: function (platform, text) { quiet = now() + 14; chatAt = {}; handleChat(platform, YOU, text); },
    skipAll: function () { waiting = []; if (cur) skip(); },
    install: install,
    keepPoll: false, keepWheel: false,
    on: function (name, fn) { (hooks[name] = hooks[name] || []).push(fn); },
    setActive: function (on) { active = on; },
    config: function () { return cfg; },
    // The visitor plays a viewer.
    gift: function (name) {
      quiet = now() + 14;
      if (combo && combo.name === name && Date.now() - combo.at < 2500) { combo.n++; combo.at = Date.now(); } else combo = {name: name, n: 1, at: Date.now()};
      if (cur && cur.ctx.nick !== YOU.nick) { waiting = waiting.filter(function (j) { return j.ctx.nick === YOU.nick; }); skip(); }
      handleGift(name, 1, YOU, combo.n);
    },
    chat: function (text) { quiet = now() + 14; chatAt = {}; handleChat('tiktok', YOU, text); },
    like: function (n) { quiet = now() + 6; addLikes(n || 15, YOU); },
    follow: function () { quiet = now() + 14; follow(YOU); },
    startPoll: startPoll, stopPoll: stopPoll, vote: vote,
    spin: function () { spin(cfg.wheels[0], YOU.nick); },
    addTime: function (sec) { addTime(sec, YOU.nick); },
    addCoins: function (n) { goal('coins', n); },
    showWheel: function () { wheel = {phase: 'result', w: clone(cfg.wheels[0]), result: 0, offset: 0.5, turns: 0, at: now() - 60, by: ''}; send('wheel', wheelState()); },
    setTheme: function (theme) { cfg.overlay_widgets.theme = theme; rev++; widgetsChanged(); },
  };
  TX.chat.slice(0, 5).forEach(function (text, i) { chat.push({type: 'chat', id: ++ids, ts: now() - 60 + i * 9, platform: ['tiktok', 'twitch', 'youtube', 'tiktok', 'kick'][i], user: VIEWERS[i].nick, text: text, kind: 'chat', total: 0}); });
})();
