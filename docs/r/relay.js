// The phone's side of the remote over the internet (triggera.stream/r/#<id>.<key>).
// Our server only passes messages between this page and the streamer's program: they are
// encrypted with the key from the link, which the browser sends to nobody. The other side
// is InternetAccess in remote.py, the server's part is RemoteRelay in license_server/worker.js.
//
// First byte of a message: 1 = greeting, 2 = refused, 3 = encrypted, 4 = greet again. A greeting carries 16
// random bytes from each side, so every connection has its own two keys (one per direction)
// and the messages in it are numbered: an old one can't be replayed.
(function () {
  'use strict';
  var link = /^#([a-z2-7]{16})\.([A-Za-z0-9_-]{20,64})$/.exec(location.hash);
  if (!link || !window.crypto || !crypto.subtle) return;
  var ID = link[1], KEY = link[2], HASH = location.hash;
  var SERVER = window.REMOTE_SERVER || 'wss://license.triggera.workers.dev/v1/remote/phone';
  var PIECE = 128 * 1024, AHEAD = 4 * PIECE; // of a file: one message; how much may be on its way
  var text = new TextEncoder(), untext = new TextDecoder(), subtle = crypto.subtle;
  var ws = null, session = null, tries = 0, timer = 0, number = 0, last = null, mine = null, probe = 0;
  var incoming = Promise.resolve(), outgoing = Promise.resolve(), waiting = new Map(), ready = [], files = new Map();
  // status: wait (connecting), off (the program isn't there), on, refused (detail says why)
  var net = {key: KEY, id: ID, hash: HASH, status: 'wait', info: null, detail: '', onchange: function () {}, call: call, upload: upload, retry: retry};

  function set(status) { if (net.status !== status) { net.status = status; net.onchange(); } }
  function join() {
    var parts = Array.from(arguments), out = new Uint8Array(parts.reduce(function (n, p) { return n + p.length; }, 0)), at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }
  function nonce(n) { var b = new Uint8Array(12); new DataView(b.buffer).setUint32(8, n); return b; }
  function sha(s) { return subtle.digest('SHA-256', text.encode(s)).then(function (b) { return new Uint8Array(b); }); }
  function secret(raw, use) { return subtle.importKey('raw', raw, 'AES-GCM', false, [use]); }

  function connect() {
    clearTimeout(timer);
    var s = ws = new WebSocket(SERVER + '?id=' + ID);
    s.binaryType = 'arraybuffer';
    s.onmessage = function (e) {
      if (e.data === 'pong') { clearTimeout(probe); probe = 0; return; }
      incoming = incoming.then(function () { if (ws === s) return receive(s, e.data); }).catch(function () { lost(s); });
    };
    s.onclose = s.onerror = function () { lost(s); };
    timer = setTimeout(function () { if (s.readyState !== 1) lost(s); }, 15000);
  }
  // The connection is gone (or silent, which looks the same): start again.
  function lost(s) {
    if (ws !== s) return;
    ws = null;
    try { s.close(); } catch (e) {}
    forget();
    if (++tries > 1) set('off');
    clearTimeout(timer);
    timer = setTimeout(connect, Math.min(20000, 600 * Math.pow(2, tries)) * (0.7 + Math.random() * 0.6));
  }
  function forget() {
    session = null; last = null;
    clearTimeout(probe); probe = 0;
    waiting.forEach(function (w) { clearTimeout(w.timer); w.fail(new Error('offline')); });
    waiting.clear();
    files.forEach(function (f) { f.fail(new Error('offline')); });
    files.clear();
  }
  function retry() {
    if (ws && ws.readyState === 1 && net.status !== 'refused') { greet(ws).catch(function () {}); return; }
    var s = ws; ws = null; tries = 0;
    if (s) { try { s.close(); } catch (e) {} }
    connect();
  }

  async function receive(s, data) {
    if (typeof data === 'string') {
      var said = JSON.parse(data);
      if (said.host === true) await greet(s);
      else if (said.host === false) { forget(); set('off'); }
      return;
    }
    var bytes = new Uint8Array(data), kind = bytes[0];
    if (kind === 1 && mine) {
      var base = await subtle.importKey('raw', text.encode(KEY), 'HKDF', false, ['deriveBits']);
      var keys = new Uint8Array(await subtle.deriveBits({name: 'HKDF', hash: 'SHA-256', salt: join(mine, bytes.slice(1, 17)), info: text.encode('trg-remote ' + ID)}, base, 512));
      var next = {out: await secret(keys.slice(0, 32), 'encrypt'), in: await secret(keys.slice(32), 'decrypt'), sent: 0, got: 0, ws: s};
      var info = JSON.parse(untext.decode(await subtle.decrypt({name: 'AES-GCM', iv: nonce(next.got++)}, next.in, bytes.slice(17))));
      mine = null; session = next; tries = 0; net.info = info;
      set('on');
      ready.splice(0).forEach(function (go) { go(); });
    } else if (kind === 2) {
      mine = null; net.detail = JSON.parse(untext.decode(bytes.slice(1))).detail || '';
      set('refused');
      ready.splice(0).forEach(function (go) { go(); });
    } else if (kind === 4 && session) {
      await greet(s);
    } else if (kind === 3 && session) {
      answer(JSON.parse(untext.decode(await subtle.decrypt({name: 'AES-GCM', iv: nonce(session.got++)}, session.in, bytes.slice(1)))));
    }
  }
  async function greet(s) {
    forget();
    mine = crypto.getRandomValues(new Uint8Array(16));
    var hello = join([1], (await sha('trg-kid:' + KEY)).slice(0, 8), mine);
    if (s.readyState === 1) s.send(hello);
  }
  function answer(a) {
    if (a.file !== undefined) { var f = files.get(a.file); if (f) f.got(a.got); return; }
    var w = waiting.get(a.n);
    if (!w) return;
    waiting.delete(a.n);
    clearTimeout(w.timer);
    w.done(a);
  }
  // Numbered and sent strictly in order, though encryption is asynchronous.
  function send(bytes) {
    var to = session, n = to.sent++;
    outgoing = outgoing.then(async function () {
      var sealed = new Uint8Array(await subtle.encrypt({name: 'AES-GCM', iv: nonce(n)}, to.out, bytes));
      if (session === to && to.ws.readyState === 1) to.ws.send(join([3], sealed));
    }).catch(function () {});
  }
  function online() {
    if (session) return Promise.resolve();
    return new Promise(function (go, fail) {
      var t = setTimeout(function () { ready = ready.filter(function (x) { return x !== mineReady; }); fail(new Error('offline')); }, 8000);
      function mineReady() { clearTimeout(t); if (session) go(); else fail(new Error(net.detail || 'offline')); }
      ready.push(mineReady);
    });
  }
  function ask(what, body, ms) {
    return new Promise(function (done, fail) {
      if (!session) { fail(new Error('offline')); return; }
      var n = ++number, s = ws;
      waiting.set(n, {done: done, fail: fail, timer: setTimeout(function () { lost(s); }, ms)});
      send(join([74], text.encode(JSON.stringify({n: n, what: what, body: body})))); // 'J'
    });
  }

  // As fetch() on the home network: /api/remote/<what>. The program answers «state» when
  // something has changed, or after 20 seconds.
  async function call(path, body) {
    var what = path.split('/').pop();
    if (net.status === 'refused') return {ok: false, status: 403, json: async function () { return {detail: net.detail}; }};
    await online();
    if (what === 'state' && last) body = Object.assign({seen: last.seen}, body);
    var a = await ask(what, body || {}, 32000);
    if (what === 'state' && a.status === 200) {
      if (a.same) a.body = last.body;
      else last = {seen: a.seen, body: a.body};
    }
    return {ok: a.status === 200, status: a.status, json: async function () { return a.body; }};
  }
  async function upload(kind, file, progress) {
    await online();
    var a = await ask('upload', {kind: kind, name: file.name, size: file.size}, 20000), id, at = 0, taken = 0, wake = null, broken = null;
    if (a.status !== 200) return a;
    id = a.body.id;
    files.set(id, {got: function (n) { taken = n; progress(Math.min(99, Math.round(n / file.size * 100))); if (wake) wake(); }, fail: function (e) { broken = e; if (wake) wake(); }});
    try {
      while (at < file.size) {
        while (at - taken >= AHEAD && !broken) await new Promise(function (go) { wake = go; });
        if (broken) throw broken;
        var piece = new Uint8Array(await file.slice(at, at + PIECE).arrayBuffer()), head = new Uint8Array(5);
        if (broken || !session) throw broken || new Error('offline');
        head[0] = 85; new DataView(head.buffer).setUint32(1, id); // 'U'
        send(join(head, piece));
        at += piece.length;
      }
      return await ask('stored', {id: id}, 120000);
    } finally { files.delete(id); }
  }

  // A phone that has been asleep often keeps a dead connection: ask, and don't wait long.
  function check() {
    if (document.hidden) return;
    if (!ws) { tries = 0; connect(); return; }
    var s = ws;
    if (s.readyState !== 1 || probe) return;
    s.send('ping');
    probe = setTimeout(function () { probe = 0; tries = 0; lost(s); }, 4000);
  }
  document.addEventListener('visibilitychange', check);
  window.addEventListener('online', check);
  window.remoteNet = net;
  connect();
})();
