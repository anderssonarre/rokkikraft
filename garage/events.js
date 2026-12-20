// Ersätter garagets gamla onclick= / oninput= / onchange= (Rokkikraft säkerhetsregel stoppar sådana): elementen har
// data-gev (händelsen), data-gfn (funktionen), data-ga/gb/gc (argumenten, data-gat="b" = sant/falskt) och data-gval
// (elementets värde skickas med sist).
(function () {
  for (const ev of ['click', 'input', 'change']) document.addEventListener(ev, function (e) {
    const el = e.target && e.target.closest ? e.target.closest('[data-gev="' + ev + '"]') : null; if (!el) return;
    const d = el.dataset;
    if (d.gfn === '__click') { const t = document.getElementById(d.ga); if (t) t.click(); return; }
    const f = window[d.gfn]; if (typeof f !== 'function') return;
    const a = []; for (const k of ['ga', 'gb', 'gc']) if (k in d) a.push(d[k + 't'] === 'b' ? d[k] === 'true' : d[k]);
    if (d.gval) a.push(el.value);
    f.apply(el, a);
  });
})();
