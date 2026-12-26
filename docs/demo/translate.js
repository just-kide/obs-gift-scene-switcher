(function () {
  var P = window.__I18N__ || { lang: "ru", dict: {} }, D = P.dict || {}, has = Object.prototype.hasOwnProperty;
  var WS = /\s+/g, CYR = /[А-Яа-яЁёІіЇїЄєҐґ]/;
  function norm(s) { return String(s).replace(WS, " ").trim(); }
  function fmt(s, args) { for (var i = 0; i < args.length; i++) s = s.split("{" + i + "}").join(args[i]); return s; }
  var PATS = [];
  Object.keys(D).forEach(function (k) {
    if (k.indexOf("{0}") < 0) return;
    var rx = "^", order = [];
    k.split(/(\{\d\})/).forEach(function (p) {
      var m = /^\{(\d)\}$/.exec(p);
      if (m) { rx += "([\\s\\S]+?)"; order.push(+m[1]); }
      else rx += p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    });
    try { PATS.push({ re: new RegExp(rx + "$"), order: order, val: D[k] }); } catch (e) {}
  });
  function lookup(n) {
    if (has.call(D, n)) return D[n];
    if (!CYR.test(n)) return null;
    for (var i = 0; i < PATS.length; i++) {
      var m = PATS[i].re.exec(n);
      if (m) {
        var args = [];
        PATS[i].order.forEach(function (idx, j) { args[idx] = msg(m[j + 1]); });
        return fmt(PATS[i].val, args);
      }
    }
    return null;
  }
  function msg(s) { var n = norm(s), v = n ? lookup(n) : null; return v == null ? s : v; }
  window.T = function (s) {
    var n = norm(s), v = n && has.call(D, n) ? D[n] : String(s);
    var args = Array.prototype.slice.call(arguments, 1).map(function (a) { return typeof a === "string" ? msg(a) : a; });
    return fmt(v, args);
  };
  window.Tmsg = msg;
  if (!Object.keys(D).length) return;
  var ATTRS = ["title", "placeholder", "aria-label", "data-title", "alt", "label"];
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1 };
  function skipEl(el) { return el.nodeType === 1 && (SKIP[el.tagName] || el.hasAttribute("data-no-i18n")); }
  function inSkip(node) { for (var e = node; e && e.nodeType === 1; e = e.parentNode) if (skipEl(e)) return true; return false; }
  function doText(node) {
    var v = node.nodeValue;
    if (!v || !CYR.test(v)) return;
    var n = norm(v), t = lookup(n);
    if (t == null || t === n) return;
    node.nodeValue = v.match(/^\s*/)[0] + t + v.match(/\s*$/)[0];
  }
  function doAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var v = el.getAttribute(ATTRS[i]);
      if (!v || !CYR.test(v)) continue;
      var n = norm(v), t = lookup(n);
      if (t != null && t !== n) el.setAttribute(ATTRS[i], t);
    }
  }
  var FILTER = { acceptNode: function (n) { return n.nodeType === 1 && skipEl(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } };
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { if (!inSkip(root.parentNode)) doText(root); return; }
    if (root.nodeType === 1) {
      if (inSkip(root)) return;
      doAttrs(root);
      if (root.tagName === "TEMPLATE") { walk(root.content); return; }
    } else if (root.nodeType !== 9 && root.nodeType !== 11) return;
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, FILTER), n;
    while ((n = tw.nextNode())) {
      if (n.nodeType === 3) doText(n);
      else { doAttrs(n); if (n.tagName === "TEMPLATE") walk(n.content); }
    }
  }
  var obs = new MutationObserver(function (muts) {
    for (var i = 0; i < muts.length; i++) {
      var m = muts[i];
      if (m.type === "characterData") { if (!inSkip(m.target.parentNode)) doText(m.target); }
      else if (m.type === "attributes") { if (!inSkip(m.target)) doAttrs(m.target); }
      else for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
    }
  });
  document.documentElement.setAttribute("lang", P.lang);
  obs.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  window.__i18nFlush = function () { walk(document.body); };
  document.addEventListener("DOMContentLoaded", window.__i18nFlush);
})();