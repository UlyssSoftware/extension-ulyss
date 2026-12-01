/*
 * Extension Ulyss — voile de chargement pendant le report du chiffrage (01/12/2026).
 * Guillaume, 11 h 18 : « il y a plein d'écrans qui apparaissent et disparaissent rapidement… est-ce qu'il n'y a pas moyen de
 * masquer ces différents écrans et d'arriver directement à Devis ? Sinon, ça fait vraiment un effet stroboscopique. »
 * Lancé dès le début du chargement de chaque page d'Ulyss (document_start) : si un report est en cours (repère posé par
 * content.js dans l'onglet, moins de 40 s), la page est cachée derrière un écran neutre avant même d'être dessinée.
 * content.js retire le voile une fois le devis prêt (ou en cas de problème). Sécurité : il se retire seul au bout de 25 s.
 */
(() => {
  'use strict';
  if (window.top !== window) return;
  window.__gcVoile = {
    montrer(texte, debut) {
      if (debut) { try { sessionStorage.setItem('gc-voile', String(Date.now())); } catch (e) {} }   // seul le clic « Reporter » (re)lance le délai
      let s = document.getElementById('gc-voile-style');
      if (!s) {
        s = document.createElement('style'); s.id = 'gc-voile-style';
        s.textContent = 'html{background:#f3f5f7!important}body{visibility:hidden!important}' +
          '#gc-voile{position:fixed;inset:0;z-index:2147483647;background:#f3f5f7;display:flex;align-items:center;justify-content:center;visibility:visible!important;font:15px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#17212b}' +
          '#gc-voile div{display:flex;align-items:center;gap:12px;background:#fff;border-radius:10px;padding:16px 22px;box-shadow:0 6px 24px rgba(15,23,30,.10)}' +
          '#gc-voile i{width:18px;height:18px;border-radius:50%;border:3px solid #cfe3e6;border-top-color:#0f6b7a;animation:gcv .8s linear infinite}' +
          '@keyframes gcv{to{transform:rotate(360deg)}}';
        (document.head || document.documentElement).appendChild(s);
      }
      let v = document.getElementById('gc-voile');
      if (!v) { v = document.createElement('div'); v.id = 'gc-voile'; v.innerHTML = '<div><i></i><span></span></div>'; document.documentElement.appendChild(v); }
      v.querySelector('span').textContent = texte || 'Report du chiffrage dans Ulyss…';
      clearTimeout(window.__gcVoileMinuteur);
      window.__gcVoileMinuteur = setTimeout(() => window.__gcVoile.cacher(), 25000);
    },
    cacher() {
      try { sessionStorage.removeItem('gc-voile'); } catch (e) {}
      clearTimeout(window.__gcVoileMinuteur);
      ['gc-voile', 'gc-voile-style'].forEach((id) => { const n = document.getElementById(id); if (n) n.remove(); });
    }
  };
  let depuis = 0;
  try { depuis = Number(sessionStorage.getItem('gc-voile') || 0); } catch (e) {}
  if (depuis && Date.now() - depuis < 40000) window.__gcVoile.montrer('Report du chiffrage dans Ulyss…');
  else if (depuis) { try { sessionStorage.removeItem('gc-voile'); } catch (e) {} }
})();
