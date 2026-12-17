/* Porto Castanhas · rodapé e páginas de políticas: links e ano vêm do config.js */
(function () {
  const C = window.PC_CONFIG || {};
  const set = (sel, url) => { if (url) document.querySelectorAll(sel).forEach(a => { a.href = url; }); };
  if (C.whatsapp) set('.js-wa', 'https://wa.me/' + C.whatsapp);
  set('.js-cat', C.catalogo);
  set('.js-ig', C.instagram);
  document.querySelectorAll('.js-ano').forEach(s => { s.textContent = new Date().getFullYear(); });
})();
