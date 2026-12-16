/*
 * Extension Ulyss — relevé des avis Google d'une fiche (26/11/2026, demande de Guillaume : veille des avis clients).
 * Ce script ne fait RIEN sur Google Maps, sauf dans un onglet que l'extension vient d'ouvrir elle-même pour le relevé
 * (le service worker tient la liste de ces onglets et répond « oui » à gc-avis-onglet). Il ouvre alors l'onglet « Avis »,
 * trie par « Plus récents », lit les premiers avis (auteur, note, texte, ancienneté) et les rend ; l'onglet est refermé.
 * Sélecteurs relevés le 26/11/2026 ; Google peut les changer : en cas d'échec, le motif remonte dans le module Avis clients.
 */
(() => {
  'use strict';
  const attendre = (f, ms) => new Promise((ok) => { const t0 = Date.now(); (function voir() { let r = null; try { r = f(); } catch (e) {} if (r) return ok(r); if (Date.now() - t0 > (ms || 15000)) return ok(null); setTimeout(voir, 300); })(); });
  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const propre = (s) => String(s || '').replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();
  /** « il y a 5 jours » → 5 ; heures, minutes → 0 ; « une semaine » et au-delà → 99. */
  function jours(age) {
    const t = propre(age).toLowerCase();
    if (/minute|heure|hour|instant|now/.test(t)) return 0;
    const m = t.match(/(\d+|un|a)\s+(jour|day)/);
    if (m) return /^\d+$/.test(m[1]) ? parseInt(m[1], 10) : 1;
    return 99;
  }
  async function lire() {
    const onglet = await attendre(() => [...document.querySelectorAll('button[role="tab"]')].find((b) => /^(avis|reviews)$/i.test(propre(b.textContent)) || /[-–] (avis|reviews)$/i.test(propre(b.getAttribute('aria-label')))), 20000);
    if (!onglet) return { ok: false, motif: location.hostname.indexOf('consent') >= 0 ? 'page de consentement Google' : "onglet « Avis » introuvable sur la fiche" };
    onglet.click();
    const tri = await attendre(() => [...document.querySelectorAll('button')].find((b) => /trier|sort/i.test(propre(b.getAttribute('aria-label') || '') + ' ' + propre(b.getAttribute('data-value') || ''))), 12000);
    if (!tri) return { ok: false, motif: 'bouton « Trier » introuvable' };
    tri.click();
    const recents = await attendre(() => [...document.querySelectorAll('[role="menuitemradio"]')].find((m) => /plus récents|newest/i.test(propre(m.textContent))), 8000);
    if (!recents) return { ok: false, motif: 'tri « Plus récents » introuvable' };
    const avant = document.querySelector('div.jftiEf');
    recents.click();
    await attendre(() => { const p = document.querySelector('div.jftiEf'); return p && p !== avant ? p : null; }, 8000);
    await pause(1200);
    // 10/12/2026 : le texte du CLIENT seulement. La réponse de l'entreprise (bloc .CDe7pd « Réponse du propriétaire ») a aussi
    // un .wiI7pd ; quand le client n'a mis que des étoiles, c'était la réponse qui était prise pour l'avis (avis du 10/12).
    const texteClient = (b) => {
      const t = [...b.querySelectorAll('.wiI7pd')].find((x) => !x.closest('.CDe7pd'));
      return t ? propre(t.textContent) : '';
    };
    const blocs = [...document.querySelectorAll('div.jftiEf')].slice(0, 20);
    if (!blocs.length) return { ok: false, motif: 'aucun avis lisible (présentation de Google modifiée ?)' };
    blocs.forEach((b) => { const plus = b.querySelector('button.w8nwRe'); if (plus) plus.click(); });
    await pause(500);
    const avis = blocs.map((b) => {
      const etoiles = (b.querySelector('.kvMYJc') || { getAttribute: () => '' }).getAttribute('aria-label') || '';
      const age = propre((b.querySelector('.rsqaWe') || {}).textContent);
      // 16/12/2026 : réponse de l'entreprise (« Réponse du propriétaire », bloc .CDe7pd), pour savoir qu'un avis est répondu.
      const rep = b.querySelector('.CDe7pd .wiI7pd');
      return { auteur: propre((b.querySelector('.d4r55') || {}).textContent), note: parseInt((etoiles.match(/\d/) || ['5'])[0], 10), texte: texteClient(b), age, jours: jours(age), reponse: rep ? String(rep.innerText || rep.textContent || '').trim() : '' };
    }).filter((a) => a.auteur);
    // Tous les avis lus partent : le serveur n'ajoute que ceux de moins de 7 jours, et met à jour la réponse des avis connus.
    return { ok: true, nb: avis.length, avis };
  }
  /* Publication d'une réponse (16/12/2026, Guillaume : « répondre directement aux avis depuis le module »). Écrans relevés le
     16/12 dans le Chrome de Guillaume, gestionnaire des trois fiches : sous un avis sans réponse, bouton « Répondre à l'avis
     publié par <auteur> » ; il ouvre un iframe de même origine (…/customers/reviews/reply) avec un textarea « Votre réponse
     publique » (4 000 car.) et un bouton « Répondre » (désactivé tant que le champ est vide). On ne touche jamais aux
     boutons « Modifier » ni « Supprimer » d'une réponse existante : un avis déjà répondu est rendu tel quel (deja). */
  const cle = (t) => propre(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  async function publier(m) {
    const onglet = await attendre(() => [...document.querySelectorAll('button[role="tab"]')].find((b) => /^(avis|reviews)$/i.test(propre(b.textContent)) || /[-–] (avis|reviews)$/i.test(propre(b.getAttribute('aria-label')))), 25000);
    if (!onglet) return { ok: false, avant: true, motif: location.hostname.indexOf('consent') >= 0 ? 'page de consentement Google' : "onglet « Avis » introuvable sur la fiche" };
    onglet.click();
    await attendre(() => document.querySelector('div.jftiEf'), 15000);
    // Tri « Plus récents » : l'avis à répondre est en général parmi les premiers.
    const tri = await attendre(() => [...document.querySelectorAll('button')].find((b) => /trier|sort/i.test(propre(b.getAttribute('aria-label') || '') + ' ' + propre(b.getAttribute('data-value') || ''))), 8000);
    if (tri) { tri.click(); const r = await attendre(() => [...document.querySelectorAll('[role="menuitemradio"]')].find((x) => /plus récents|newest/i.test(propre(x.textContent))), 6000); if (r) { r.click(); await pause(2000); } }
    const voulu = cle(m.auteur);
    const trouver = () => [...document.querySelectorAll('div.jftiEf')].find((b) => cle((b.querySelector('.d4r55') || {}).textContent) === voulu);
    let bloc = trouver();
    const panneau = document.querySelector('div.m6QErb.DxyBCb');
    for (let k = 0; !bloc && panneau && k < 8; k++) { panneau.scrollTop = panneau.scrollHeight; await pause(1300); bloc = trouver(); }
    if (!bloc) return { ok: false, avant: true, motif: 'avis de « ' + m.auteur + ' » introuvable sur la fiche (parmi les plus récents)' };
    const dejaRep = bloc.querySelector('.CDe7pd .wiI7pd');
    if (dejaRep) return { ok: false, avant: true, deja: true, reponse: String(dejaRep.innerText || dejaRep.textContent || '').trim(), motif: 'cet avis a déjà une réponse sur Google : rien n\'a été publié' };
    const bRep = [...bloc.querySelectorAll('button')].find((b) => /^(Répondre à l'avis|Reply to)/i.test(b.getAttribute('aria-label') || ''));
    if (!bRep) return { ok: false, avant: true, motif: 'bouton « Répondre » absent : ce poste est-il connecté au compte Google gestionnaire de la fiche ?' };
    bRep.click();
    const cadre = await attendre(() => [...document.querySelectorAll('iframe')].find((f) => /customers\/reviews\/reply/.test(f.src || '') && f.offsetWidth > 0), 15000);
    if (!cadre) return { ok: false, avant: true, motif: 'éditeur de réponse de Google non ouvert' };
    const d = await attendre(() => { try { const x = cadre.contentDocument; return x && x.querySelector('textarea') ? x : null; } catch (e) { return null; } }, 15000);
    if (!d) return { ok: false, avant: true, motif: 'éditeur de réponse illisible' };
    const champ = d.querySelector('textarea[aria-label*="réponse" i], textarea');
    const fermer = () => { const f = [...d.querySelectorAll('button,[role=button]')].find((x) => /^(Fermer|Close)$/i.test(propre(x.getAttribute('aria-label') || x.innerText))); if (f) f.click(); };
    if (champ.value.trim()) { fermer(); return { ok: false, avant: true, motif: 'l\'éditeur de Google contenait déjà un texte : rien n\'a été publié' }; }
    champ.focus();
    try { d.execCommand('insertText', false, m.texte); } catch (e) { /* repli ci-dessous */ }
    if (champ.value !== m.texte) {
      const setter = Object.getOwnPropertyDescriptor(cadre.contentWindow.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(champ, m.texte); champ.dispatchEvent(new cadre.contentWindow.Event('input', { bubbles: true })); champ.dispatchEvent(new cadre.contentWindow.Event('change', { bubbles: true }));
    }
    await pause(600);
    if (champ.value.trim() !== m.texte.trim()) { fermer(); return { ok: false, avant: true, motif: 'le texte n\'a pas pu être saisi dans l\'éditeur de Google' }; }
    const bPub = await attendre(() => { const b = [...d.querySelectorAll('button')].find((x) => /^(Répondre|Reply|Publier|Post)$/i.test(propre(x.innerText || x.getAttribute('aria-label')))); return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' ? b : null; }, 6000);
    if (!bPub) { fermer(); return { ok: false, avant: true, motif: 'bouton de publication de Google resté désactivé' }; }
    bPub.click();
    // Confirmation : la réponse apparaît sous l'avis (relu sur la fiche).
    const debut = cle(m.texte).slice(0, 40);
    const vu = await attendre(() => { const b = trouver(); const r = b && b.querySelector('.CDe7pd .wiI7pd'); return r && cle(r.innerText || r.textContent).slice(0, 40) === debut ? r : null; }, 25000);
    if (!vu) return { ok: false, avant: false, motif: 'publication demandée à Google, mais la réponse n\'a pas été revue sous l\'avis : vérifier la fiche avant de recommencer' };
    return { ok: true, reponse: String(vu.innerText || vu.textContent || '').trim() };
  }
  if (typeof window !== 'undefined' && window.__extUlyssMapsEssai) { window.__extUlyssMapsEssai.lire = lire; window.__extUlyssMapsEssai.publier = publier; return; }
  let ext = null;
  try { ext = chrome.runtime && chrome.runtime.id ? chrome.runtime : null; } catch (e) {}
  if (!ext || window.top !== window) return;
  ext.sendMessage({ type: 'gc-avis-onglet' }, (r) => {
    void chrome.runtime.lastError;
    if (!r || !r.oui) return;   // onglet ordinaire de l'utilisateur : on n'y touche pas
    (r.mission && r.mission.type === 'publier' ? publier(r.mission) : lire()).catch((e) => ({ ok: false, motif: String((e && e.message) || e) })).then((res) => { try { ext.sendMessage({ type: 'gc-avis-lu', resultat: res }); } catch (e) {} });
  });
})();
