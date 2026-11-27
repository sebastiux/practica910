/* Tema visual: "metal" (oscuro, por defecto) o "claro" (para proyectar o imprimir). */
(function () {
  'use strict';
  var KEY = 'ag-tema', root = document.documentElement, saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) { /* almacenamiento bloqueado */ }
  var q = /[?&]tema=(claro|metal)/.exec(location.search);
  var theme = q ? (q[1] === 'claro' ? 'light' : 'dark') : (saved || 'dark');
  root.setAttribute('data-theme', theme);
  window.setTheme = function (t) {
    root.setAttribute('data-theme', t);
    try { localStorage.setItem(KEY, t); } catch (e) { /* sin persistencia */ }
    var b = document.getElementById('themeToggle');
    if (b) b.textContent = t === 'dark' ? '☀ Claro' : '🤘 Metal';
    window.dispatchEvent(new Event('resize'));
  };
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('themeToggle');
    if (!b) return;
    b.textContent = root.getAttribute('data-theme') === 'dark' ? '☀ Claro' : '🤘 Metal';
    b.onclick = function () { window.setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); };
  });
})();
