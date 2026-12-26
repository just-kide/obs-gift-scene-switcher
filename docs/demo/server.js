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
  var cfg = JSON.parse(JSON.stringify(DATA.config), function (k, v) { return typeof v === 'string' && v.charAt(0) === '§' ? TX[v.slice(1)] : v; });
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
    return [{type: 'hello', version: DATA.version}, {type: 'widgets', widgets: cfg.overlay_widgets}];
  }
  function makeEventSource(win) {
    return function DemoEventSource(url) {
      var self = this, u = String(url), bus = u.indexOf('/api/overlay/bus') === 0;
      this.url = u; this.readyState = 0; this.onmessage = this.onopen = this.onerror = null; this.kinds = {};
      if (bus) new URLSearchParams(u.split('?')[1]).getAll('s').forEach(function (s, i) { self.kinds[kindOf(s)] = i; });
      else this.kinds[kindOf(u)] = 0;
      this.push = function (kind, text) {
        if (self.readyState !== 1 || !self.onmessage) return;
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
  function brief(j) {
    var actions = [];
    if (alertOf(j.t, j.ctx)) actions.push('alert');
    if (j.t.sound_file && !off(j.t, 'sound')) actions.push('sound');
    if (keysOf(j.t)) actions.push('keys');
    if (sceneOf(j.t)) actions.push('obs');
    return {id: j.id, title: j.title, nick: j.ctx.nick || '', count: j.ctx.gift ? j.ctx.count : null, image: j.ctx.gift_image || '', actions: actions};
  }
  function guard() { return Math.max(0, Math.round(guardUntil - now())); }
  function desk() {
    return {queue: {running: cur ? [brief(cur)] : [], waiting: waiting.slice(0, 50).map(brief), total: waiting.length, max: 200, paused: paused}, guard: guard(),
      obs: (cfg.obs_targets || []).map(function (o) { return {id: o.id, name: o.name, connected: true}; })};
  }
  function run(t, title, ctx, first) {
    var job = {id: ++ids, t: t, title: title, ctx: ctx};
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
    send('poll', pollState());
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
      wheel: {phase: wheel.phase, queue: 0, overlays: 0, id: (wheel.w || {}).id, title: (wheel.w || {}).title, result: wheel.phase === 'result' ? wheel.w.sectors[wheel.result].label : undefined}});
  }
  function sample(gift) { var g = giftOf(gift && gift !== '*' ? gift : 'Rose') || {name: gift, img: ''}; return {nick: YOU.nick, avatar: YOU.avatar, gift: g.name, gift_image: g.img, count: 3, amount: '100', message: TX.chat[0]}; }
  function test(kind, index) {
    var section = {gift: 'triggers', chat: 'chat_triggers', like: 'like_triggers', platform: 'platform_triggers', follow: 'follow_trigger', share: 'share_trigger', guard: 'master_gift', idle: 'inactivity_timer', random: 'random_gift_trigger'}[kind];
    var t = Array.isArray(cfg[section]) ? cfg[section][index] : cfg[section]; if (!t) return null;
    if (kind === 'random') t = {type: t.extra_type, scene: t.extra_scene, source: t.extra_source, keys: t.extra_keys, overlay: t.extra_overlay, sound_file: t.extra_sound_file, off_actions: t.extra_off_actions, duration_seconds: t.extra_duration_seconds};
    var ctx = sample(t.gift); if (kind !== 'gift' && kind !== 'guard') { delete ctx.gift; delete ctx.gift_image; } if (kind === 'like') ctx.count = t.likes;
    var acts = brief({t: t, ctx: ctx, id: 0, title: ''}).actions;
    if (acts.length) { quiet = now() + 14; if (cur) skip(); cur = null; run(t, t.display_name || (t.gift && t.gift !== '*' ? t.gift : TX.test), ctx, true); }
    return {actions: acts, overlay: 1, title: t.display_name || t.gift || ''};
  }
  function route(url, options) {
    var parts = url.split('?'), path = parts[0], q = new URLSearchParams(parts[1] || ''), post = (options.method || 'GET').toUpperCase() !== 'GET', body = {}, m;
    if (typeof options.body === 'string') { try { body = JSON.parse(options.body); } catch (e) {} }
    var ok = function (x, headers) { return {status: 200, body: x == null ? {status: 'ok'} : x, headers: headers || {}}; };
    if (path === '/api/config') {
      if (post) { var was = JSON.stringify(cfg.overlay_widgets); Object.assign(cfg, body); rev++; if (JSON.stringify(cfg.overlay_widgets) !== was) widgetsChanged(); refresh(); }
      return ok(cfg, {'X-Config-Rev': String(rev)});
    }
    if (path === '/api/status') return ok(status());
    if (path === '/api/dashboard') return ok(desk());
    if (path === '/api/gifts') return ok({region: '', gifts: gifts, seen: DATA.seen.map(function (s) { return Object.assign({}, giftOf(s[0]), {count: s[1]}); })});
    if (path === '/api/gift-image') return ok({url: (giftOf(q.get('name')) || giftOf('Rose')).img});
    if (path === '/api/triggers/test') { var r = test(body.kind, body.index || 0); return r ? ok(r) : {status: 404, body: {detail: '…'}}; }
    if ((m = /^\/api\/queue\/([\w-]+)$/.exec(path))) {
      if (m[1] === 'skip') skip(body.id); else if (m[1] === 'clear') { waiting = []; } else if (m[1] === 'end-guard') { guardUntil = 0; skip(); } else paused = m[1] === 'pause';
      pump(); return ok(desk());
    }
    if (path === '/test' || path === '/gift') { handleGift(q.get('gift') || body.gift || 'Rose', 1, YOU); return ok(); }
    if (path === '/api/overlay/widgets') { cfg.overlay_widgets = body; rev++; widgetsChanged(); return ok({overlay_widgets: body}); }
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
    windows.forEach(function (x) { if (x.demoPanel) return; if (theme) x.document.documentElement.dataset.theme = theme; else delete x.document.documentElement.dataset.theme; });
    hook('theme', theme);
  }

  // --- A page of the program starts inside a frame ---------------------------------------
  function install(win) {
    win.demoPanel = /panel[.]html$/.test(win.location.pathname);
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
      css.textContent = '.rail-item[data-page="setup"], .rail-item[data-page="tts"], #uiLangSelect, #langBox, .lang-switch, #helpBtn { display: none !important; }';
      win.document.head.appendChild(css);
      win.showPage = function (page) { if (page === 'setup' || page === 'tts') { win.toast(TX.inApp); return; } show(page); };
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
    if (busy || waiting.length > 2) return;
    if (what === 'follow') follow(v);
    if (what === 'gift') handleGift(pick(['Doughnut', 'Galaxy']), 1, v);
    if (what === 'combo') { var n = 0, rose = setInterval(function () { n++; handleGift('Rose', 1, v, n); if (n >= 7 || now() < quiet) clearInterval(rose); }, 330); }
  }, 2700);

  server = window.DemoServer = {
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
