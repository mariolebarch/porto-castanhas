/* Porto Castanhas · página de privacidade: o link do WhatsApp vem do config.js */
(function () {
  const n = (window.PC_CONFIG || {}).whatsapp;
  if (n) document.querySelectorAll('.js-wa').forEach(a => { a.href = 'https://wa.me/' + n; });
})();
