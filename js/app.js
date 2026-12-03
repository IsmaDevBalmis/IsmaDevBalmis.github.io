'use strict';
/* Enrutador mínimo por hash: #/stock, #/mercadillo/<id>, #/tpv/<id>... */
const App = (() => {
  const views = {};
  const view = (name, fn) => (views[name] = fn);
  const navRoute = { tpv: 'mercadillo' };

  function render() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    const name = views[parts[0]] ? parts[0] : 'inicio';
    const el = document.getElementById('view');
    el.onclick = el.oninput = el.onchange = null;
    document.body.dataset.route = name;
    document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === (navRoute[name] || name)));
    views[name](el, parts.slice(1).map(decodeURIComponent));
  }

  /* Re-pinta la vista actual conservando scroll y foco */
  function refresh() {
    setTimeout(() => {
      const focusId = document.activeElement && document.activeElement.id;
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
      const n = focusId && document.getElementById(focusId);
      if (n) n.focus();
    }, 0);
  }

  window.addEventListener('hashchange', () => {
    render();
    window.scrollTo(0, 0);
  });
  document.addEventListener('DOMContentLoaded', () => {
    render();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW no registrado', e));
    }
  });

  return { view, render, refresh, go: (h) => (location.hash = h) };
})();
