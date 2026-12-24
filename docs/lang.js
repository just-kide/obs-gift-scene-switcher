// Language: saved choice, otherwise the browser language (ru/uk/be/kk -> ru),
// otherwise English. Runs in <head> so the page never flashes the wrong one.
(function () {
  var saved = null;
  try { saved = localStorage.getItem("lang"); } catch (e) {}
  var nav = (navigator.language || "en").toLowerCase();
  var lang = saved || (/^(ru|uk|be|kk)/.test(nav) ? "ru" : "en");
  document.documentElement.setAttribute("data-lang", lang);
  document.documentElement.setAttribute("lang", lang);
  window.setLang = function (l) {
    document.documentElement.setAttribute("data-lang", l);
    document.documentElement.setAttribute("lang", l);
    try { localStorage.setItem("lang", l); } catch (e) {}
  };
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-set]");
    if (b) window.setLang(b.getAttribute("data-set"));
  });
})();
