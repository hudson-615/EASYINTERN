(() => {
  'use strict';
  const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const save = (key) => { try { localStorage.setItem(key, '1'); } catch {} };
  const popup = document.getElementById('sinho-welcome-popup');
  if (popup && popup.closest('.sx-landing')) {
    const key = 'easyintern:sinho:landing:welcome:v1';
    popup.hidden = read(key) === '1';
    popup.querySelector('.sinho-popup-close')?.addEventListener('click', () => {
      popup.hidden = true; save(key);
    });
  }
  const dash = document.querySelector('.sx-dashboard');
  if (!dash) return;
  dash.querySelector('[data-sx-nav="recomendadas"]')?.addEventListener('click', () => {
    document.getElementById('nav-recomendadas')?.click();
  });
  dash.querySelector('[data-sx-nav="perfil"]')?.addEventListener('click', () => {
    const nav = document.querySelector('#nav-perfil') || Array.from(document.querySelectorAll('[data-section="perfil"]')).find(el => !dash.contains(el) && el.getClientRects().length);
    nav?.click();
  });
  let applied = null;
  function update() {
    // currentUser is assigned by dashboard.js only after successful /me.
    const u = typeof currentUser !== 'undefined' ? currentUser : null;
    if (!u || !u.id_usuario || applied === u.id_usuario) return;
    applied = u.id_usuario;
    const key = `easyintern:sinho:dashboard:seen:${u.id_usuario}`;
    const first = u.conta_recente === true && !read(key);
    const desc = document.getElementById('sx-dash-description');
    const title = document.getElementById('sx-dash-bubble-title');
    const text = document.getElementById('sx-dash-bubble-text');
    if (first) {
      desc.textContent = 'Sua jornada profissional começa aqui. Encontre oportunidades e desenvolva seu perfil.';
      title.textContent = 'Olá! Eu sou o Sinho,';
      text.textContent = ' mascote e IA do EasyIntern. Vamos começar?';
    } else {
      desc.textContent = 'Que bom ver você de novo. Continue sua jornada e acompanhe suas oportunidades.';
      title.textContent = 'Que bom ter você de volta!';
      text.textContent = ' Vamos continuar sua jornada?';
    }
    save(key);
  }
  const greeting = document.getElementById('dash-greeting');
  if (greeting) new MutationObserver(update).observe(greeting, {childList:true,characterData:true,subtree:true});
  update();
  // Fallback for cases in which /me returns after the existing greeting observer.
  let attempts = 0;
  if (applied === null) {
    const timer = setInterval(() => { update(); if (applied !== null || ++attempts >= 120) clearInterval(timer); }, 250);
  }
})();
