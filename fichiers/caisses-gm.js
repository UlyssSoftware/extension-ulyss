/*
 * Extension Ulyss — ouvrir une caisse de garde-meuble depuis le dossier (22/12/2026, demande de Guillaume, 10 h 08).
 *
 * « Dans les dossiers garde-meubles, on a la vue sur toutes les caisses du client. On voit dans quel dépôt se trouve la caisse.
 *   Si on clique là-dessus, ça nous amène sur le dépôt. Est-ce que tu peux faire en sorte que quand on clique sur le numéro
 *   de caisse, ça nous ouvre directement la caisse du client, comme si on était dans l'interface de garde-meuble et qu'on
 *   ouvre une caisse. »
 *
 * Relevé production du 22/12/2026 (lecture seule, contrat 12592) :
 *   - fiche du contrat GM : une ligne par caisse, `div.grid.grid-cols-4` = Dépôt (lien /furniture_storages/<d>, nouvel
 *     onglet) · Position (« 1-I-010 ») · Conteneur (« Caisse 254 ») · Volume ;
 *   - plan du dépôt : `[id^="storage_position_"]`, `.text-bold` = n° de caisse, `.text-xs` = position ; la caisse s'ouvre par
 *     le lien `/furniture_storages/<d>/storage_container_uses/<uid>/edit` (data-turbo-frame
 *     « storage-container-use-modal-frame ») : c'est la fenêtre de la caisse du module Garde-Meuble (client, dates, inventaire).
 *     Cette page n'a pas de mise en page propre : elle ne s'ouvre que dans le plan du dépôt.
 * Donc : le n° de caisse devient un lien vers le plan du dépôt, dans un nouvel onglet comme le lien du dépôt, avec
 * « #ext-caisse=<position>|<caisse> » ; sur le plan, l'extension retrouve la place (position ET n° de caisse) et clique sur la
 * caisse : la fenêtre native s'ouvre, avec tout ce qu'elle permet. Rien n'est écrit dans Ulyss par l'extension.
 * Caisse introuvable (libérée, déplacée depuis) : message, le plan reste affiché.
 */
(() => {
  'use strict';
  const HOTES = /^(fraisseix\.staging\.unova\.fr|ulyss\.fr)$/;
  if (!HOTES.test(location.hostname) && !window.__extUlyssRdvEssai) return;
  const MARQUE = 'extUlyssCaisse';
  const propre = (t) => String(t || '').replace(/\s+/g, ' ').trim();

  // ---------- Fiche du contrat : n° de caisse cliquable ----------
  function decorer() {
    if (!/^\/contracts\/\d+/.test(location.pathname)) return;
    document.querySelectorAll('div.grid.grid-cols-4').forEach((ligne) => {
      const depot = ligne.querySelector('a[href^="/furniture_storages/"]');
      if (!depot) return;
      const cellules = [...ligne.children];
      const cel = (titre) => cellules.find((c) => { const t = c.querySelector('.text-secondary-title'); return t && new RegExp('^' + titre, 'i').test(propre(t.textContent)); });
      const cPos = cel('Position'), cCaisse = cel('Conteneur');
      if (!cPos || !cCaisse || cCaisse.dataset[MARQUE]) return;
      const valeur = (c) => propre([...c.childNodes].filter((n) => !(n.nodeType === 1 && n.classList.contains('text-secondary-title'))).map((n) => n.textContent).join(' '));
      const position = valeur(cPos), libelle = valeur(cCaisse), numero = libelle.replace(/^caisse\s*/i, '');
      if (!numero) return;
      cCaisse.dataset[MARQUE] = '1';
      const base = depot.getAttribute('href').split('#')[0].split('?')[0];
      const a = document.createElement('a');
      a.href = base + '#ext-caisse=' + encodeURIComponent(position + '|' + numero);
      a.target = '_blank'; a.rel = 'noopener'; a.setAttribute('data-turbo', 'false');
      a.textContent = libelle;
      a.title = 'Ouvrir la caisse ' + numero + ' (' + position + ') dans le module Garde-Meuble';
      a.style.cssText = 'color:#1d4fd7;font-weight:700;text-decoration:underline;text-underline-offset:2px;cursor:pointer';
      [...cCaisse.childNodes].filter((n) => !(n.nodeType === 1 && n.classList.contains('text-secondary-title'))).forEach((n) => n.remove());
      cCaisse.appendChild(a);
    });
  }

  // ---------- Plan du dépôt : ouvrir la caisse demandée ----------
  function message(texte) {
    const m = document.createElement('div');
    m.textContent = texte;
    m.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:2147483646;background:#111a66;color:#fff;padding:10px 16px;border-radius:10px;font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25)';
    document.body.appendChild(m); setTimeout(() => m.remove(), 6000);
  }
  let essais = 0;
  function ouvrirCaisse() {
    const m = location.hash.match(/^#ext-caisse=(.+)$/);
    if (!m || !/^\/furniture_storages\/\d+/.test(location.pathname)) return;
    const [position, numero] = decodeURIComponent(m[1]).split('|');
    const places = [...document.querySelectorAll('[id^="storage_position_"]')];
    if (!places.length) { if (++essais < 40) setTimeout(ouvrirCaisse, 250); return; }
    const norm = (t) => propre(t).toUpperCase();
    const trouve = places.find((p) => { const b = p.querySelector('.text-bold'), x = p.querySelector('.text-xs');
      return b && x && norm(b.textContent) === norm(numero) && norm(x.textContent) === norm(position); })
      || places.find((p) => { const b = p.querySelector('.text-bold'); return b && norm(b.textContent) === norm(numero); });
    history.replaceState(null, '', location.pathname + location.search);
    const lien = trouve && trouve.querySelector('a[href*="/storage_container_uses/"]');
    if (!lien) { message('Caisse ' + numero + ' introuvable à la place ' + position + ' de ce dépôt (libérée ou déplacée depuis ?).'); return; }
    trouve.scrollIntoView({ block: 'center', inline: 'center' });
    lien.click();
  }

  document.addEventListener('turbo:load', () => { decorer(); essais = 0; ouvrirCaisse(); });
  document.addEventListener('turbo:frame-load', decorer);
  new MutationObserver(() => { clearTimeout(decorer.t); decorer.t = setTimeout(decorer, 300); }).observe(document.documentElement, { childList: true, subtree: true });
  decorer();
  ouvrirCaisse();
})();
