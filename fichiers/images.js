/*
 * Extension Ulyss — module « Images des échanges » (15/12/2026).
 * Guillaume, 7 h 38 : « Ajoute un bouton dans les écrans Échanges client et SAV que tu nommeras Images pour regrouper en un écran
 * la visualisation de toutes les images présentes dans l'échange client ou SAV. Pour éviter de devoir ouvrir chaque photo
 * individuellement. »
 *
 * Page d'un échange (/contracts/<id>/communication_requests/<n>) ou d'une demande de SAV (/contracts/<id>/after_sales_requests/<n>) :
 * bouton « 🖼 Images » à gauche de « Modifier ». Au clic seulement : lecture du détail de chaque message (formulaire GET
 * form.select-form, cadre service_request_item_detail — relevé production 14-15/12/2026, lecture seule), récupération des pièces
 * jointes qui sont des images (lien /rails/active_storage/blobs/… avec vignette, ou nom de fichier image). Un écran : vignettes
 * groupées par message (auteur, date), clic = image en grand avec ← → et Échap, lien vers l'original. Rien n'est écrit.
 */
(() => {
  'use strict';
  if (window.top !== window) return;
  const HOTES = /^(fraisseix\.staging\.unova\.fr|ulyss\.fr)$/;
  if (!HOTES.test(location.hostname) && !window.__extUlyssRdvEssai) return;
  if (window.__extUlyssActif && !window.__extUlyssActif('images')) return;

  const RE_PAGE = /^\/contracts\/\d+\/(communication_requests|after_sales_requests)\/\d+\/?$/;
  const RE_IMG = /\.(jpe?g|png|gif|webp|bmp|heic|heif|tiff?)$/i;
  const ID_BOUTON = 'ext-ulyss-images-bouton';
  const propre = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const absolu = (u) => { try { return new URL(u, location.origin).href; } catch (e) { return u; } };
  const nomDe = (h) => { try { return decodeURIComponent((h.split('?')[0].split('/').pop()) || ''); } catch (e) { return ''; } };
  function el(tag, attrs, ...enfants) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (v == null) return; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v); });
    enfants.flat().forEach((c) => { if (c != null && c !== '') e.append(c.nodeType ? c : String(c)); });
    return e;
  }

  /** Images de la page : un groupe par message (auteur, date, images). */
  async function lireImages(etape) {
    const messages = [...document.querySelectorAll('div[id^="service_request_item_"]')].filter((d) => /^service_request_item_\d+$/.test(d.id));
    const groupes = [], vues = new Set();
    let k = 0;
    for (const msg of messages) {
      k++;
      const f = msg.querySelector('form.select-form'); if (!f) continue;
      if (!/[1-9]\d* documents?/i.test(msg.textContent)) continue;   // message sans pièce : rien à lire
      if (etape) etape('Lecture du message ' + k + ' / ' + messages.length + '…');
      const d = new DOMParser().parseFromString(await (await fetch(f.getAttribute('action'), { credentials: 'same-origin', headers: { 'Turbo-Frame': 'service_request_item_detail' } })).text(), 'text/html');
      const zone = d.querySelector('turbo-frame#service_request_item_detail') || d.body;
      const images = [];
      zone.querySelectorAll('a[href*="/rails/active_storage/blobs/"]').forEach((a) => {
        const h = absolu(a.getAttribute('href')); const im = a.querySelector('img'); const nom = propre(a.textContent) || nomDe(h);
        // Ulyss met aussi une vignette aux PDF et aux .msg : seule l'extension du nom (texte du lien ou adresse) dit si c'est une image.
        const sansExt = !/\.[a-z0-9]{2,5}$/i.test(nom) && !/\.[a-z0-9]{2,5}$/i.test(nomDe(h));
        if (vues.has(h) || !(RE_IMG.test(nom) || RE_IMG.test(nomDe(h)) || (sansExt && im))) return;
        vues.add(h); images.push({ h, t: im ? absolu(im.getAttribute('src')) : h, nom: nom || nomDe(h) });
      });
      if (!images.length) continue;
      const tete = propre(msg.textContent).match(/^(.{2,60}?)\s+(\d\d\/\d\d\/\d{4}(?:\s+\d\d:\d\d)?)/);
      groupes.push({ qui: tete ? tete[1] : '', quand: tete ? tete[2] : '', images });
    }
    return groupes;
  }

  function ouvrirEcran() {
    const hote = el('div', { id: 'ext-ulyss-images-ecran', style: 'position:fixed;inset:0;z-index:2147483646' });
    const ombre = hote.attachShadow({ mode: 'open' });
    ombre.innerHTML = `<style>
      :host{all:initial} *{box-sizing:border-box;font-family:Inter,system-ui,sans-serif}
      .fond{position:fixed;inset:0;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center}
      .boite{background:#fff;border-radius:18px;width:min(1400px,94vw);height:min(900px,92vh);display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.3)}
      .tete{display:flex;align-items:center;gap:12px;padding:16px 22px;border-bottom:1px solid #e2e8f0}
      .tete h2{margin:0;font-size:18px;color:#111a66;flex:1}
      .x{border:0;background:#f1f5f9;border-radius:10px;width:36px;height:36px;font-size:18px;cursor:pointer;color:#111a66}
      .corps{flex:1;overflow:auto;padding:18px 22px}
      .groupe{margin-bottom:22px} .gt{font-size:12px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.6px;margin-bottom:8px}
      .grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px}
      .vig{border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;cursor:zoom-in;background:#f8fafc;display:flex;flex-direction:column}
      .vig img{width:100%;height:170px;object-fit:cover;display:block;background:#e2e8f0}
      .vig span{font-size:11.5px;color:#334155;padding:6px 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .info{color:#64748b;font-size:14px;padding:30px;text-align:center}
      .grand{position:fixed;inset:0;background:rgba(2,6,23,.92);display:flex;align-items:center;justify-content:center;z-index:2}
      .grand img{max-width:88vw;max-height:84vh;object-fit:contain;border-radius:6px;box-shadow:0 10px 40px rgba(0,0,0,.5)}
      .nav{position:fixed;top:50%;transform:translateY(-50%);border:0;background:rgba(255,255,255,.14);color:#fff;width:54px;height:54px;border-radius:50%;font-size:26px;cursor:pointer}
      .nav:hover{background:rgba(255,255,255,.28)} .g{left:24px} .d{right:24px}
      .bas{position:fixed;bottom:18px;left:0;right:0;text-align:center;color:#e2e8f0;font-size:13px}
      .bas a{color:#93c5fd;margin-left:12px}
      .fermer{position:fixed;top:18px;right:24px;border:0;background:rgba(255,255,255,.14);color:#fff;width:42px;height:42px;border-radius:50%;font-size:20px;cursor:pointer}
    </style>`;
    const corps = el('div', { class: 'corps' }, el('div', { class: 'info' }, 'Lecture des messages…'));
    const titre = el('h2', {}, '🖼 Images de ' + (/after_sales/.test(location.pathname) ? 'la demande de SAV' : 'l\'échange client'));
    const fermer = () => { hote.remove(); document.removeEventListener('keydown', clavier, true); };
    const boite = el('div', { class: 'boite', onclick: (e) => e.stopPropagation() },
      el('div', { class: 'tete' }, titre, el('button', { class: 'x', title: 'Fermer (Échap)', onclick: fermer }, '✕')), corps);
    const fond = el('div', { class: 'fond', onclick: fermer }, boite);
    ombre.append(fond);
    let toutes = [], grand = null, pos = 0;
    const montrer = (i) => {
      pos = (i + toutes.length) % toutes.length; const im = toutes[pos];
      if (!grand) { grand = el('div', { class: 'grand', onclick: (e) => { if (e.target === grand) fermerGrand(); } }); ombre.append(grand); }
      grand.replaceChildren(
        el('img', { src: im.h, alt: im.nom }),
        toutes.length > 1 ? el('button', { class: 'nav g', title: 'Précédente (←)', onclick: () => montrer(pos - 1) }, '‹') : '',
        toutes.length > 1 ? el('button', { class: 'nav d', title: 'Suivante (→)', onclick: () => montrer(pos + 1) }, '›') : '',
        el('button', { class: 'fermer', title: 'Retour aux vignettes (Échap)', onclick: () => fermerGrand() }, '✕'),
        el('div', { class: 'bas' }, (pos + 1) + ' / ' + toutes.length + ' · ' + im.nom + (im.qui ? ' · ' + im.qui : '') + (im.quand ? ' · ' + im.quand : ''), el('a', { href: im.h, target: '_blank', rel: 'noopener' }, 'Ouvrir l\'original ↗')));
    };
    const fermerGrand = () => { if (grand) { grand.remove(); grand = null; } };
    const clavier = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (grand) fermerGrand(); else fermer(); }
      else if (grand && e.key === 'ArrowRight') { e.preventDefault(); montrer(pos + 1); }
      else if (grand && e.key === 'ArrowLeft') { e.preventDefault(); montrer(pos - 1); }
    };
    document.addEventListener('keydown', clavier, true);
    document.body.append(hote);
    lireImages((t) => { corps.firstChild.textContent = t; }).then((groupes) => {
      toutes = groupes.flatMap((g) => g.images.map((im) => Object.assign(im, { qui: g.qui, quand: g.quand })));
      titre.textContent += ' · ' + toutes.length + ' image' + (toutes.length > 1 ? 's' : '');
      if (!toutes.length) { corps.replaceChildren(el('div', { class: 'info' }, 'Aucune image dans les messages de cet échange.')); return; }
      let i = 0;
      corps.replaceChildren(...groupes.map((g) => el('div', { class: 'groupe' },
        el('div', { class: 'gt' }, [g.qui, g.quand].filter(Boolean).join(' · ') + ' — ' + g.images.length + ' image' + (g.images.length > 1 ? 's' : '')),
        el('div', { class: 'grille' }, ...g.images.map((im) => { const n = i++; return el('div', { class: 'vig', title: im.nom, onclick: () => montrer(n) }, el('img', { src: im.t, loading: 'lazy', alt: im.nom }), el('span', {}, im.nom)); })))));
    }).catch((e) => { corps.replaceChildren(el('div', { class: 'info', style: 'color:#b91c1c' }, 'Lecture impossible : ' + e.message)); });
  }

  function poser() {
    if (!RE_PAGE.test(location.pathname)) return;
    if (document.getElementById(ID_BOUTON)) return;
    const modifier = document.querySelector('#tab-content a[id^="edit-service_request-"][id$="-link"]');
    if (!modifier) return;
    const b = el('a', { id: ID_BOUTON, href: '#', class: 'btn ml-4', title: 'Toutes les images des messages, sur un seul écran',
      onclick: (e) => { e.preventDefault(); ouvrirEcran(); } }, '🖼 Images');
    modifier.parentElement.insertBefore(b, modifier);
  }
  poser();
  document.addEventListener('turbo:load', poser);
  document.addEventListener('turbo:frame-load', poser);
  let prevu = false;
  new MutationObserver(() => { if (prevu) return; prevu = true; setTimeout(() => { prevu = false; poser(); }, 300); }).observe(document.documentElement, { childList: true, subtree: true });
  window.__extUlyssImages = { lireImages, ouvrirEcran };
})();
