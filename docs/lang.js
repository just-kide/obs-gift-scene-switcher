// Terms, Privacy and Refund exist in English (the binding version), Ukrainian
// and Russian. The language chosen on the main page decides which one opens.
(function () {
  var saved = null, has = {en: 1, uk: 1, ru: 1}, near = {kk: 'ru', be: 'ru'};
  try { saved = localStorage.getItem('lang'); } catch (e) {}
  var want = (saved || navigator.language || 'en').slice(0, 2).toLowerCase();
  function show(l) { document.documentElement.setAttribute('data-lang', l); document.documentElement.setAttribute('lang', l); }
  show(has[want] ? want : near[want] || 'en');
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-set]'); if (b) show(b.getAttribute('data-set')); });
})();
