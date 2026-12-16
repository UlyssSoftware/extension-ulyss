/*
 * Extension Ulyss — module « Avis clients » (26/11/2026, demande de Guillaume).
 *  1. Relevé du matin : le premier poste connecté à Ulyss dans la journée fait relever par l'extension les avis Google de
 *     moins de 7 jours des sociétés suivies (Fraisseix seule depuis le 27/11/2026) (onglet Google Maps ouvert puis refermé par l'extension, voir
 *     maps-avis.js et fond.js), puis rapproche chaque nouvel avis d'un dossier d'Ulyss et retrouve l'équipe au Planning.
 *  2. Module : entrée « Avis clients » de la barre latérale. Liste des avis, niveau du rapprochement, et modération :
 *     masquer / réafficher, rattacher à un dossier (l'équipe est relue au Planning), corriger l'équipe.
 * Mémoire commune aux postes : ulyss-software.com/extension-ulyss/avis/ (compartiment déduit de la clé, purge à 30 jours).
 * Ulyss n'est que LU (liste des dossiers, phases, Planning, fiches collaborateur) : aucune écriture dans Ulyss.
 * Règles (Guillaume, 26/11) : un rapprochement « probable » est affiché avec son équipe ; un avis non rapproché est affiché
 * sans équipe ; un avis n'est affiché que 7 jours ; une correction manuelle n'est jamais écrasée par le relevé suivant.
 */
(() => {
  'use strict';
  const HOTES = /^(fraisseix\.staging\.unova\.fr|ulyss\.fr)$/;
  const ID_RACCOURCI = 'ext-ulyss-raccourci-avis';
  const JOURS_AFFICHES = 7;
  const FENETRE_JOURS = 75;          // le déménagement s'est terminé au plus 75 jours avant l'avis
  // Fiches Google (identifiants relevés sur Google Maps le 26/11/2026). FLS n'est pas suivi.
  // 27/11/2026 (Guillaume) : Fraisseix seulement. 10/12/2026 (Guillaume) : relevé aussi des fiches Bardon et LDL.
  const SUIVIES = ['F', 'B', 'L'];
  const TOUTES = [
    { s: 'F', nom: 'Fraisseix Déménagements', couleur: '#1A2D4B', pastille: ['DÉMÉNAGEMENTS', 'FRAISSEIX', '#1A2D4B', '#CAAE47', '#CAAE47'],
      url: 'https://www.google.com/maps/place/Fraisseix+D%C3%A9m%C3%A9nagements/data=!4m2!3m1!1s0x47f9337a6af5a6bf:0xfe734386eca4b58a' },
    { s: 'L', nom: 'Les Déménageurs Limousins', couleur: '#DA291C', pastille: ['LES DÉMÉNAGEURS', 'LIMOUSINS', '#002554', '#DA291C', '#FFFFFF'],   // 10/12/2026 : couleurs des modèles LDL
      url: 'https://www.google.com/maps/place/Les+D%C3%A9m%C3%A9nageurs+Limousins/data=!4m2!3m1!1s0x47fecb819b7398b1:0x420bee76346672b7' },
    { s: 'B', nom: 'Bardon Déménagements', couleur: '#FF4A01', pastille: ['DÉMÉNAGEMENTS', 'BARDON', '#151E5F', '#FF4A01', '#FFFFFF'],   // 10/12/2026 : couleurs des modèles Bardon
      url: 'https://www.google.com/maps/place/Bardon+D%C3%A9m%C3%A9nagements/data=!4m2!3m1!1s0x47f9358a7a91f44f:0xebc79946619759ca' },
  ];
  const FICHES = TOUTES.filter((f) => SUIVIES.includes(f.s));
  const ETATS_FAITS = /^(réalisé|lv ok|planning ok|clôturé)$/i;
  const NIVEAUX = { certain: 'Certain', probable: 'Probable', manuel: 'Rattaché à la main', non: 'Non trouvé', '': 'À rapprocher' };

  const EXT = (() => { try { return typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id ? chrome.runtime : null; } catch (e) { return null; } })();
  function demander(msg) {
    if (window.__extUlyssRdvEssai) return window.__extUlyssRdvEssai(msg);
    return new Promise((ok) => {
      try { EXT.sendMessage(msg, (r) => { void chrome.runtime.lastError; ok(r || { ok: false, motif: "l'extension ne répond pas (recharger la page)" }); }); }
      catch (e) { ok({ ok: false, motif: "l'extension a été mise à jour : recharger la page" }); }
    });
  }
  async function serveur(donnees, silencieux) {
    const r = await demander({ type: 'gc-rdv', cible: 'avis', donnees: { instance: location.hostname, ...donnees } });
    if (r && !r.ok && r.motif === 'code') {
      if (silencieux || !window.__gcDemanderCode) throw new Error('code');
      await new Promise((ok) => window.__gcDemanderCode(ok));
      return serveur(donnees, true);
    }
    if (!r || !r.ok) throw new Error((r && r.motif) || 'pas de réponse');
    if (!r.corps || !r.corps.ok) throw new Error((r.corps && r.corps.erreur) || 'réponse illisible du serveur (code ' + r.statut + ') : le dossier « avis » est-il déposé ?');
    return r.corps;
  }
  function idPoste() {
    try { let p = localStorage.getItem('ext-ulyss-poste'); if (!p) { p = 'p' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem('ext-ulyss-poste', p); } return p; } catch (e) { return ''; }
  }
  const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const plus = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return iso(x); };
  const fr = (d) => (d ? d.split('-').reverse().join('/') : '');
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  const page = (url) => fetch(url, { credentials: 'same-origin' }).then((r) => (r.ok ? r.text() : '')).then((h) => new DOMParser().parseFromString(h, 'text/html'));

  // ---------------------------------------------------------------------------
  // Lecture d'Ulyss (relevés production 25 et 26/11/2026)
  // ---------------------------------------------------------------------------
  /** Liste des dossiers pour un mot : [{id, ref, s, client, etat}] (colonnes : Ste, Numéro, Nom du client, …, État). */
  async function chercherDossiers(mot) {
    const doc = await page('/contracts/filter?filter_contract%5Bsearch%5D=' + encodeURIComponent(mot));
    return [...doc.querySelectorAll('tbody tr')].map((tr) => {
      const ref = (tr.textContent.match(/DGT[CD][A-Z]\d{4}-\d{3}(?:_\d+)?/) || [''])[0];
      const lien = [...tr.querySelectorAll('a[href]')].map((a) => a.getAttribute('href') || '').find((h) => /^\/contracts\/\d+$/.test(h));
      const c = tr.cells;
      return { id: lien ? lien.split('/').pop() : '', ref, s: (ref.match(/^DGT[CD]([A-Z])/) || [])[1] || '', client: c[2] ? c[2].textContent.replace(/\s+/g, ' ').trim() : '', etat: c[9] ? c[9].textContent.replace(/\s+/g, ' ').trim() : '' };
    }).filter((d) => d.id && d.ref);
  }
  const MOIS_ULYSS = { janv: 1, jan: 1, févr: 2, fevr: 2, fév: 2, mars: 3, mar: 3, avr: 4, mai: 5, juin: 6, juil: 7, août: 8, aout: 8, sept: 9, sep: 9, oct: 10, nov: 11, déc: 12, dec: 12 };
  function dateUlyss(s) {
    const m = String(s || '').trim().toLowerCase().match(/^(\d{1,2})\s+([a-zéû]+)\.?\s+(\d{4})$/);
    const mois = m && MOIS_ULYSS[m[2]];
    return mois ? `${m[3]}-${String(mois).padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
  }
  /** Dates réelles du chantier : en-tête de la phase (« 08 Oct. 2026 - 09 Oct. 2026 »), présent quand l'organisation est validée. */
  async function datesDuDossier(id) {
    const doc = await page(`/contracts/${id}/phases`);
    const titre = doc.getElementById('phase-title');
    const bloc = titre && titre.parentElement ? titre.parentElement.querySelector('.ml-2') : null;
    const m = bloc ? bloc.textContent.replace(/\s+/g, ' ').match(/(\d{1,2} [^\d-]+? \d{4})\s*-\s*(\d{1,2} [^\d-]+? \d{4})/) : null;
    const debut = m ? dateUlyss(m[1]) : '', fin = m ? dateUlyss(m[2]) : '';
    return debut && fin ? { debut, fin } : null;
  }
  /** Équipe du jour 1 au Planning (même méthode que le rappel du déménagement) : [{id, prenom}] ; prénom lu sur la fiche. */
  async function equipeDuDossier(dossier, jour1) {
    const nom = norm((dossier.client.split(' ').filter((m) => m === m.toUpperCase() && /[A-ZÀ-Ý]/.test(m)).join(' ')) || dossier.client);
    if (!jour1 || !nom) return [];
    const doc = await page(`/exploitation_requirements/affectation?date=${jour1}&structures%5B%5D=1&structures%5B%5D=2&structures%5B%5D=3&view=compact`);
    const cartes = [...doc.querySelectorAll('[id^="card_exploitation_requirement"]')]
      .filter((c) => norm((c.querySelector('.text-bold') || {}).textContent).startsWith(nom.split(' ')[0]))
      .map((c) => c.id.replace(/\D/g, '')).slice(0, 4);
    const equipe = [];
    for (const er of cartes) {
      const h = await fetch(`/exploitation_requirements/${er}/edit`, { credentials: 'same-origin' }).then((r) => (r.ok ? r.text() : ''));
      if (!h.includes(`contracts/${dossier.id}/`)) continue;
      const d = new DOMParser().parseFromString(h, 'text/html');
      const form = d.querySelector('form[action*="simple_collaborator_affectation"]') || d;
      for (const sel of form.querySelectorAll('select[name*="[collaborator_id]"]')) {
        const o = sel.selectedOptions[0];
        if (o && o.value && !equipe.some((m) => m.id === o.value)) equipe.push({ id: o.value, prenom: o.textContent.trim() });
      }
    }
    for (const m of equipe) {
      try {
        const f = await page(`/collaborators/${m.id}`);
        const t = ((f.querySelector('h1') || {}).textContent || '').replace(/\s+/g, ' ').replace(/^.*?-\s*/, '').trim();
        const p = t.split(' ').filter((x) => x !== x.toUpperCase()).join(' ');
        if (p) m.prenom = p;
      } catch (e) { /* nom court du Planning gardé */ }
    }
    return equipe;
  }
  async function chercherCollaborateur(texte) {
    const doc = await page(`/collaborators/filter?scope=default&filter_collaborator%5Bsearch%5D=${encodeURIComponent(texte)}&filter_collaborator%5Bactive_status%5D=active`);
    for (const tr of doc.querySelectorAll('tbody tr')) {
      const a = [...tr.querySelectorAll('a')].find((x) => /^\/collaborators\/\d+$/.test(x.getAttribute('href') || ''));
      if (!a) continue;
      const nomComplet = a.textContent.trim().replace(/\s+/g, ' ');
      return { id: a.getAttribute('href').split('/').pop(), prenom: nomComplet.split(' ').filter((m) => m !== m.toUpperCase()).join(' ') || nomComplet.split(' ')[0] };
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Rapprochement d'un avis avec un dossier
  // ---------------------------------------------------------------------------
  /**
   * Nom de l'auteur → dossiers de la même société, réalisés (ou planifiés), terminés dans les 75 jours avant l'avis.
   * « certain » : un seul dossier, prénom et nom communs ; « probable » : le nom de famille seul, ou plusieurs dossiers
   * possibles (on garde le plus récent) ; « non » sinon. Jamais de correspondance forcée.
   */
  async function rapprocher(a) {
    const mots = norm(a.auteur).split(' ').filter((m) => m.length >= 3).slice(0, 3);
    if (!mots.length) return { niveau: 'non' };
    const vus = new Map();
    for (const m of mots) for (const d of await chercherDossiers(m)) vus.set(d.id, d);
    const candidats = [];
    for (const d of vus.values()) {
      if (d.s !== a.s || !ETATS_FAITS.test(d.etat)) continue;
      const client = norm(d.client).split(' ');
      const famille = d.client.split(' ').filter((m) => m === m.toUpperCase() && /[A-ZÀ-Ý]/.test(m)).map(norm);
      const communs = mots.filter((m) => client.includes(m)).length;
      const fort = communs >= 2, faible = famille.some((f) => mots.includes(f));
      if (fort || faible) candidats.push({ ...d, fort });
    }
    candidats.sort((x, y) => (y.fort - x.fort) || y.ref.localeCompare(x.ref));
    const retenus = [];
    for (const d of candidats.slice(0, 6)) {
      const dates = await datesDuDossier(d.id).catch(() => null);
      if (!dates || dates.fin > a.date || dates.fin < plus(a.date, -FENETRE_JOURS)) continue;
      retenus.push({ ...d, dates });
    }
    if (!retenus.length) return { niveau: 'non' };
    retenus.sort((x, y) => (y.fort - x.fort) || y.dates.fin.localeCompare(x.dates.fin));
    const choix = retenus[0];
    const equipe = await equipeDuDossier(choix, choix.dates.debut).catch(() => []);
    return { niveau: choix.fort && retenus.length === 1 ? 'certain' : 'probable', dossier: { id: choix.id, ref: choix.ref }, dem: choix.dates.fin, equipe };
  }
  /** Rattachement demandé par une personne : numéro de dossier → dossier, dates, équipe. */
  async function rattacher(ref) {
    const n = String(ref || '').trim().toUpperCase();
    if (!/^DGT[CD][A-Z]\d{4}-\d{3}(?:_\d+)?$/.test(n)) throw new Error('Numéro de dossier attendu, par exemple DGTDF2611-087.');
    const d = (await chercherDossiers(n)).find((x) => x.ref === n);
    if (!d) throw new Error('Dossier ' + n + ' introuvable dans Ulyss.');
    const dates = await datesDuDossier(d.id).catch(() => null);
    const equipe = dates ? await equipeDuDossier(d, dates.debut).catch(() => []) : [];
    return { dossier: { id: d.id, ref: d.ref }, dem: dates ? dates.fin : '', equipe, sansDates: !dates };
  }

  // ---------------------------------------------------------------------------
  // Relevé (matin, ou bouton du module)
  // ---------------------------------------------------------------------------
  const CLE_MEMO = 'ext-ulyss-avis-releve';
  const memo = (v) => { try { if (v) localStorage.setItem(CLE_MEMO, JSON.stringify(v)); return JSON.parse(localStorage.getItem(CLE_MEMO) || '{}'); } catch (e) { return {}; } };
  let releveEnCours = null;
  /** suivre(texte) reçoit l'avancement. Renvoie l'état du serveur après le relevé, ou null si un autre poste s'en charge. */
  function relever(forcer, suivre) {
    if (releveEnCours) return releveEnCours;
    suivre = suivre || (() => {});
    releveEnCours = (async () => {
      const poste = idPoste();
      let etat = await serveur({ action: 'reserver', poste, forcer: !!forcer }, !forcer);
      if (!etat.accorde) return etat.releve && etat.releve.fait && !forcer ? etat : null;
      suivre('Lecture des avis sur Google…');
      const lu = await demander({ type: 'gc-avis-releve', fiches: FICHES.map((f) => ({ s: f.s, url: f.url })) });
      if (!lu || !lu.ok) throw new Error((lu && lu.motif) || 'relevé Google impossible (extension à mettre à jour ?)');
      const fiches = {}, avis = [];
      for (const r of lu.fiches || []) {
        fiches[r.s] = { ok: !!r.ok, motif: r.motif || '', nb: r.nb || 0 };
        for (const a of r.avis || []) avis.push({ s: r.s, auteur: a.auteur, note: a.note, texte: a.texte, jours: a.jours, reponse: a.reponse || '' });
      }
      etat = await serveur({ action: 'relever', poste, fiches, avis }, true);
      const aFaire = Object.entries(etat.avis || {}).filter(([, a]) => !a.niveau && !a.manuel);
      for (const [i, [id, a]] of aFaire.entries()) {
        suivre(`Rapprochement avec les dossiers (${i + 1}/${aFaire.length})…`);
        const r = await rapprocher(a).catch(() => null);
        if (r) etat = await serveur({ action: 'rapprocher', poste, id, ...r }, true);   // lecture d'Ulyss en échec : on réessaiera au prochain relevé
      }
      // Tout n'est « fait » pour la journée que si les trois fiches ont été lues.
      if (FICHES.every((f) => fiches[f.s] && fiches[f.s].ok)) etat = await serveur({ action: 'terminer', poste }, true);
      ecranDepot(true).catch(() => {});   // photos des équipes pour l'écran du dépôt
      return etat;
    })().finally(() => { releveEnCours = null; });
    return releveEnCours;
  }
  // Écran du dépôt servi par ulyss-software.com (30/11/2026) : la TV ne peut pas lire Ulyss, donc les photos des fiches
  // collaborateur des équipes affichées sont déposées sur le serveur (photos/equipe/<n° de fiche>.jpg, comme pour les mails).
  async function photoBase64(id) {
    try {
      const doc = await page(`/collaborators/${id}`);
      const img = [...doc.querySelectorAll('img')].find((i) => /active_storage/.test(i.getAttribute('src') || '') && !/logotype|logo/i.test(decodeURIComponent(i.getAttribute('src'))));
      if (!img) return '';
      const blob = await fetch(img.getAttribute('src'), { credentials: 'same-origin' }).then((x) => (x.ok ? x.blob() : null));
      if (!blob) return '';
      const bmp = await createImageBitmap(blob);
      const cote = Math.min(bmp.width, bmp.height), sx = (bmp.width - cote) / 2, sy = bmp.height > bmp.width ? (bmp.height - cote) * 0.12 : 0;
      const c = document.createElement('canvas');
      c.width = c.height = 300;
      c.getContext('2d').drawImage(bmp, sx, sy, cote, cote, 0, 0, 300, 300);
      return c.toDataURL('image/jpeg', 0.88);
    } catch (e) { return ''; }
  }
  /** Demande l'adresse de l'écran et dépose les photos d'équipe qui manquent au serveur ; rend l'adresse. */
  async function ecranDepot(silencieux) {
    const r = await serveur({ action: 'ecran' }, silencieux);
    const photosAEnvoyer = [];
    for (const id of (r.photos_manquantes || []).slice(0, 15)) {
      const b = await photoBase64(String(id));
      if (b) photosAEnvoyer.push({ id: String(id), photo_base64: b });
    }
    if (photosAEnvoyer.length) await serveur({ action: 'photos', photos: photosAEnvoyer }, silencieux);
    return r.url;
  }

  async function releveDuMatin() {
    if (window.__extUlyssActif && !window.__extUlyssActif('avis')) return;
    if (window.top !== window || (!HOTES.test(location.hostname) && !window.__extUlyssRdvEssai)) return;
    if (!document.getElementById('global-sidebar')) return;                     // pas connecté à Ulyss
    const auj = iso(new Date()), m = memo();
    if (m.jour === auj && (m.fait || m.attendre > Date.now())) return;
    try {
      const etat = await relever(false);
      // null : un autre poste relève, ou le relevé automatique n'est pas encore amorcé (premier relevé à faire depuis le module)
      memo(etat && etat.releve && etat.releve.fait ? { jour: auj, fait: true } : { jour: auj, attendre: Date.now() + 30 * 60000 });
    } catch (e) {
      memo({ jour: auj, attendre: Date.now() + 10 * 60000, erreur: String((e && e.message) || e).slice(0, 160) });
    }
  }

  // ---------------------------------------------------------------------------
  // Module
  // ---------------------------------------------------------------------------
  // 16/12/2026 (Guillaume : « une page plein écran pour les avis, plus sympa à naviguer et chartée comme le reste des pages ») :
  // même charte que l'Activité commerciale et le Dashboard V2 (fond #eef1fa, cartes blanches, marine #111a66, Manrope).
  const CSS = `
    :host{all:initial}
    *{box-sizing:border-box}
    .page{position:fixed;top:0;right:0;bottom:0;background:#eef1fa;overflow:auto;z-index:900;font-family:Manrope,system-ui,-apple-system,'Segoe UI',Arial,sans-serif;color:#1f2a44;font-size:13px;padding:26px 32px 40px}
    h1{margin:0;font-size:24px;font-weight:800;color:#111a66;letter-spacing:-.01em} .sous{color:#6b7392;margin-top:4px;font-size:13px}
    .barre-haut{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;margin:-8px 0 14px;min-height:56px}
    .barre-haut .logo{height:51px;width:auto;display:block} .barre-haut .slot-ext{justify-self:end;display:flex;align-items:center}
    .haut{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;flex-wrap:wrap;margin-bottom:18px}
    .actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
    .kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:14px}
    .carte{background:#fff;border-radius:16px;padding:18px 20px;box-shadow:0 1px 3px rgba(17,26,102,.06);min-width:0}
    .kpi .t{font-size:12px;font-weight:700;color:#6b7392} .kpi .v{font-size:26px;font-weight:800;color:#111a66;margin:6px 0 2px;letter-spacing:-.02em;white-space:nowrap} .kpi .d{font-size:12px;color:#6b7392;line-height:1.4}
    .kpi .v .et{font-size:18px;margin-left:6px}
    .outils{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;margin:4px 0 12px}
    .seg{display:inline-flex;background:#fff;border-radius:12px;padding:3px;box-shadow:0 1px 2px rgba(17,26,102,.06);flex-wrap:wrap}
    .seg button{border:0;background:none;font:600 12.5px Manrope,system-ui,sans-serif;color:#4a5578;padding:7px 12px;border-radius:9px;cursor:pointer;white-space:nowrap}
    .seg button[aria-pressed=true]{background:#111a66;color:#fff} .seg button .n{font-weight:800;margin-left:5px;opacity:.75}
    .barre{display:flex;gap:10px;align-items:center;flex-wrap:wrap;color:#6b7392;font-size:12px;margin-bottom:12px}
    .fiche{display:inline-flex;align-items:center;gap:6px;background:#fff;border-radius:999px;padding:4px 10px;box-shadow:0 1px 2px rgba(17,26,102,.06)}
    .pt{width:8px;height:8px;border-radius:50%;background:#c3cad6} .pt.ok{background:#39a56b} .pt.ko{background:#d9534f}
    .btn{border:0;background:#111a66;color:#fff;font:700 12.5px Manrope,system-ui,sans-serif;border-radius:10px;padding:8px 14px;cursor:pointer;white-space:nowrap} .btn:disabled{opacity:.5;cursor:default}
    .mini{border:0;background:#fff;border-radius:10px;padding:8px 12px;font:600 12.5px Manrope,system-ui,sans-serif;cursor:pointer;color:#1f2a44;white-space:nowrap;box-shadow:0 1px 2px rgba(17,26,102,.08)} .mini:disabled{opacity:.5}
    .avis .mini{box-shadow:none;border:1px solid #dfe4f3;padding:6px 10px;font-size:12px}
    .lien{background:none;border:0;color:#111a66;cursor:pointer;font:600 12px Manrope,system-ui,sans-serif;padding:0;text-decoration:underline}
    .msg{flex:1;min-width:200px} .err{color:#a23b1c} .msg .lien{width:min(420px,60%);font:12px monospace;padding:4px 6px;border:1px solid #cfd6e4;border-radius:6px;margin:0 6px;text-decoration:none} .msg a{margin-left:8px;color:#111a66;font-weight:700}
    .liste{display:grid;gap:14px;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:1fr;align-items:stretch}
    .liste > .vide, .liste > .carte{grid-column:1/-1}
    .vide{padding:40px 20px;text-align:center;color:#6b7392;background:#fff;border-radius:16px}
    .avis{background:#fff;border-radius:16px;padding:18px 20px;box-shadow:0 1px 3px rgba(17,26,102,.06);display:grid;grid-template-columns:minmax(0,1fr) 202px;gap:18px;min-width:0}
    .principal{min-width:0;display:flex;flex-direction:column} .principal .rep-bloc{margin-top:auto} .principal .txt{margin-bottom:14px}
    .dem-date{font-size:11.5px;color:#6b7392;margin-top:-2px}
    .avis.masque{opacity:.6} .avis.vieux{background:#fbfcfe}
    .l1{display:flex;gap:9px;align-items:center;flex-wrap:wrap}
    .soc{color:#fff;border-radius:7px;padding:2px 8px;font-weight:800;font-size:11px}
    .soc-logo{height:40px;max-width:150px;object-fit:contain;display:block;flex:none} .soc-logo-F{height:46px} .soc-logo-B{height:46px}
    .et{color:#e0a62a;letter-spacing:1px;font-size:15px} .et i{color:#d5dae3;font-style:normal}
    .aut{font-weight:800;color:#111a66} .date{color:#6b7392;font-size:12px}
    .txt{margin:10px 0 0;color:#2f3a55;line-height:1.55;font-size:13.5px;white-space:pre-line}
    .pastille{border-radius:999px;padding:2px 9px;font-size:11px;font-weight:700;background:#f1f3f8;color:#4a5578}
    .pastille.certain{background:#eaf5ec;color:#22693a} .pastille.probable{background:#fdf2d6;color:#8a6410} .pastille.manuel{background:#e4eefb;color:#2a5a9c} .pastille.non{background:#fdebe4;color:#a23b1c} .pastille.hors{background:#f1f3f8;color:#8a94a6}
    .pastille.arep{background:#fdebe4;color:#a23b1c} .pastille.rep{background:#eaf5ec;color:#22693a} .pastille.brou{background:#fdf2d6;color:#8a6410}
    .cote{font-size:12px;color:#4a5578;border-left:1px solid #eef1fa;padding-left:16px;display:flex;flex-direction:column;gap:8px;min-width:0} .cote a{color:#111a66;font-weight:700;text-decoration:none} .cote .rang{margin-top:0}
    .gestion{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:8px} .gestion .rang{margin-top:0}
    .photos{display:flex;flex-wrap:wrap;gap:9px;align-content:flex-start;max-width:183px;padding:6px 0 2px}
    .avis-haut{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px;align-items:start}
    .sans-equipe{font-size:11.5px;color:#8a94a6}
    .ph{position:relative;width:39px;height:39px;border-radius:50%;box-shadow:0 0 0 2px #fff,0 0 0 3px #CAAE47;background:#24395C}
    .ph img{width:100%;height:100%;border-radius:50%;object-fit:cover;object-position:50% 35%;display:block}   /* 16/12/2026, 8 h 15 (Guillaume) : cadrage 15 % plus haut, pour voir le haut du visage et moins la tenue */
    .ph button{position:absolute;top:-8px;right:-8px;width:14px;height:14px;border:0;background:none;color:#8a94a6;font-size:11px;line-height:14px;padding:0;cursor:pointer;opacity:.75;transition:opacity .15s,color .15s}
    .ph:hover button,.ph button:focus{opacity:1;color:#1f2a44}
    .puces{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
    .puce{background:#f1f3f8;border-radius:999px;padding:3px 4px 3px 10px;display:inline-flex;align-items:center;gap:4px}
    .puce button{background:none;border:0;color:#8a94a6;cursor:pointer;font-size:12px;padding:0 4px}
    .rang{display:flex;gap:6px;margin-top:6px} .rang input{flex:1;min-width:0;border:1px solid #dfe4f3;border-radius:8px;padding:6px 8px;font:12px Manrope,system-ui,sans-serif;color:#1f2a44}
    .info{font-size:11.5px;color:#8a94a6;margin-top:6px;min-height:14px} .info.err{color:#a23b1c}
    .rep-bloc{margin-top:14px;border-top:1px solid #eef1fa;padding-top:12px}
    .rep-g{background:#f6f8fd;border-left:3px solid #111a66;border-radius:8px;padding:10px 12px;color:#2f3a55;line-height:1.5;white-space:pre-line;margin-top:6px}
    .rep-t{font-size:11px;font-weight:800;color:#6b7392;text-transform:uppercase;letter-spacing:.05em}
    textarea.rep{width:100%;min-height:120px;border:1px solid #dfe4f3;border-radius:10px;padding:10px 12px;font:13px/1.5 Manrope,system-ui,sans-serif;color:#1f2a44;resize:vertical;margin-top:6px}
    .rep-act{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:center}
    .dem{width:100%;border-collapse:collapse;font-size:13px} .dem th{text-align:left;font-size:11px;font-weight:700;color:#6b7392;text-transform:uppercase;letter-spacing:.04em;padding:0 8px 8px 0} .dem td{padding:9px 8px 9px 0;border-top:1px solid #eef1fa;vertical-align:middle} .dem td a{color:#111a66;font-weight:700;text-decoration:none}
    .pastille.recu{background:#eaf5ec;color:#22693a} .pastille.attente{background:#fdf2d6;color:#8a6410} .pastille.echec{background:#fdebe4;color:#a23b1c}
    .resume{display:flex;gap:18px;flex-wrap:wrap;padding:0 0 12px;color:#4a5578} .resume b{font-size:18px;color:#111a66;margin-right:4px}
    @media(max-width:1200px){.liste{grid-template-columns:1fr}.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
  `;
  function el(tag, attrs = {}, ...enfants) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== null) n.setAttribute(k, v);
    }
    enfants.flat().forEach((e) => n.append(e instanceof Node ? e : document.createTextNode(String(e))));
    return n;
  }

  /* Brouillon de réponse proposé (16/12/2026, Guillaume : « répondre directement aux avis depuis le module »). Modèles par
     note, au nom de la société, sans nommer les déménageurs (réponse publique) ; à relire et ajuster avant publication. */
  function reponseProposee(a) {
    const f = TOUTES.find((x) => x.s === a.s) || { nom: 'notre entreprise' };
    const prenom = String(a.auteur || '').split(' ')[0];
    const bonjour = 'Bonjour' + (prenom && /^[A-ZÀ-Ý][a-zà-ÿ'-]+$/.test(prenom) ? ' ' + prenom : '') + ',';
    if (a.note >= 5) return bonjour + '\n\nMerci beaucoup pour ce très bel avis et pour votre confiance. Toute l\'équipe est ravie que votre déménagement se soit bien passé, et nous transmettons vos compliments aux déménageurs qui sont intervenus chez vous.\n\nAu plaisir de vous accompagner à nouveau.\n\nL\'équipe ' + f.nom;
    if (a.note === 4) return bonjour + '\n\nMerci pour votre avis et pour votre confiance. Nous sommes heureux que votre déménagement se soit bien déroulé. Vos remarques nous aident à progresser : n\'hésitez pas à nous dire ce qui aurait mérité vos cinq étoiles.\n\nAu plaisir de vous accompagner à nouveau.\n\nL\'équipe ' + f.nom;
    return bonjour + '\n\nMerci d\'avoir pris le temps de nous faire part de votre expérience. Nous sommes sincèrement désolés que notre prestation n\'ait pas été à la hauteur de vos attentes. Nous souhaitons comprendre ce qui s\'est passé et trouver une solution avec vous : pourriez-vous contacter directement notre agence ?\n\nL\'équipe ' + f.nom;
  }
  const aRepondre = (a) => !a.reponse_google && !(a.reponse && a.reponse.statut === 'publiee');

  /* Écran plein page (16/12/2026) : remplace la fenêtre. Adresse #avis-clients, comme #activite-commerciale. */
  const ID_ECRAN = 'ext-ulyss-ecran-avis', ANCRE = '#avis-clients';
  let ecran = null, veilleSb = null;
  function caler() {
    if (!ecran) return;
    const sb = document.getElementById('global-sidebar'), z = ecran.shadowRoot.querySelector('.page');
    if (z) z.style.left = (sb ? Math.round(sb.getBoundingClientRect().right) : 0) + 'px';
  }
  function monter() {
    if (ecran && ecran.isConnected) return;
    ecran = el('div', { id: ID_ECRAN }); document.body.append(ecran);
    const racine = ecran.attachShadow({ mode: 'open' });
    const pageEl = el('div', { class: 'page', role: 'main', 'aria-label': 'Avis clients' });
    racine.append(el('style', {}, CSS), pageEl);
    caler(); window.addEventListener('resize', caler);
    const sb = document.getElementById('global-sidebar');
    if (sb && window.ResizeObserver) { veilleSb = new ResizeObserver(caler); veilleSb.observe(sb); }
    construire(pageEl);
    if (window.__extUlyssPlacerVersion) window.__extUlyssPlacerVersion();
  }
  function demonter() {
    if (veilleSb) { veilleSb.disconnect(); veilleSb = null; } window.removeEventListener('resize', caler);
    if (ecran) { ecran.remove(); ecran = null; }
    if (window.__extUlyssPlacerVersion) window.__extUlyssPlacerVersion();   // la version retourne dans l'en-tête d'Ulyss
    const e = document.getElementById(ID_RACCOURCI); if (e) e.classList.remove('active');
    if (window.__extUlyssEcranQuitte) window.__extUlyssEcranQuitte();
  }
  function suivreAdresse() {
    if (location.hash === ANCRE) { monter(); const e = document.getElementById(ID_RACCOURCI); if (window.__extUlyssEcranActif) window.__extUlyssEcranActif(e, 'Ulyss - Avis clients'); else if (e) e.classList.add('active'); }
    else if (ecran) demonter();
  }
  function ouvrir() { if (location.hash !== ANCRE) history.pushState(history.state, '', location.pathname + location.search + ANCRE); suivreAdresse(); }

  function construire(pageEl) {
    let etat = null, vue = 'semaine', ste = '';
    const zoneFiches = el('span', { class: 'barre', style: 'margin:0' }), msg = el('span', { class: 'msg' }), liste = el('div', { class: 'liste' });
    const kpis = el('div', { class: 'kpis' }), segVue = el('div', { class: 'seg' }), segSte = el('div', { class: 'seg' });
    function dire(t, erreur) { msg.textContent = t || ''; msg.className = 'msg' + (erreur ? ' err' : ''); }
    const bRelever = el('button', { class: 'btn', onclick: async () => {
      bRelever.disabled = true; dire('Relevé en cours…');
      try {
        const r = await relever(true, dire);
        if (!r) dire('Un autre poste est en train de relever les avis : réessayer dans quelques minutes.');
        else { etat = r; dire(''); dessiner(); }
      } catch (e) { dire(e.message, true); }
      bRelever.disabled = false;
    } }, '↻ Relever maintenant');
    const bDepot = el('button', { class: 'mini', title: 'La bande verticale prévue pour l\'écran du dépôt, avec les avis et les équipes du moment', onclick: () => { if (etat) apercuDepot(etat); } }, 'Aperçu écran dépôt');
    const bLien = el('button', { class: 'mini', title: 'Adresse de la page à donner au logiciel de l\'écran du dépôt (TV) ; dépose aussi les photos des équipes affichées', onclick: async () => {
      bLien.disabled = true; dire('Préparation du lien de l\'écran…');
      try {
        const url = await ecranDepot(false);
        const champ = el('input', { class: 'lien', readonly: 'readonly', value: url, onclick: (e) => e.target.select() });
        const bCopier = el('button', { class: 'mini', onclick: async () => { try { await navigator.clipboard.writeText(url); bCopier.textContent = 'Copié ✓'; } catch (e) { champ.select(); document.execCommand('copy'); bCopier.textContent = 'Copié ✓'; } } }, 'Copier');
        msg.className = 'msg'; msg.replaceChildren('Lien de l\'écran : ', champ, bCopier, el('a', { href: url, target: '_blank', rel: 'noopener' }, 'Ouvrir'));
        champ.select();
      } catch (e) { dire('Lien indisponible : ' + e.message, true); }
      bLien.disabled = false;
    } }, 'Lien écran dépôt');

    async function demandes() {
      liste.replaceChildren(el('div', { class: 'vide' }, 'Lecture des demandes envoyées…'));
      let r; try { r = await serveur({ action: 'demandes' }); } catch (e) { liste.replaceChildren(el('div', { class: 'vide err' }, 'Historique indisponible : ' + e.message)); return; }
      if (vue !== 'demandes') return;
      const d = (r.demandes || []).filter((x) => !ste || (String(x.ref || '').match(/^DGT[CD]([A-Z])/) || [])[1] === ste);
      if (!d.length) { liste.replaceChildren(el('div', { class: 'vide' }, 'Aucune demande d\'avis envoyée pour le moment.')); return; }
      const recus = d.filter((x) => x.statut === 'repondu').length, envoyees = d.filter((x) => x.statut !== 'echec').length;
      const jour = (iso) => fr(String(iso).slice(0, 10));
      const statut = (x) => x.statut === 'repondu'
        ? el('span', { class: 'pastille recu', title: 'Avis Google relevé et rattaché à ce dossier' + (x.avis.niveau === 'probable' ? ' (rapprochement probable)' : '') }, 'Avis reçu ' + '★'.repeat(x.avis.note || 0) + ' le ' + fr(x.avis.date))
        : x.statut === 'attente' ? el('span', { class: 'pastille attente' }, 'Pas encore d\'avis' + (x.jours !== null ? ' · envoyée il y a ' + x.jours + ' j' : ''))
        : el('span', { class: 'pastille echec' }, 'Échec de l\'envoi');
      liste.replaceChildren(el('div', { class: 'carte' },
        el('div', { class: 'resume' }, el('span', {}, el('b', {}, String(envoyees)), 'demande' + (envoyees > 1 ? 's' : '') + ' envoyée' + (envoyees > 1 ? 's' : '')), el('span', {}, el('b', {}, String(recus)), 'avis reçu' + (recus > 1 ? 's' : '')), envoyees ? el('span', {}, el('b', {}, Math.round(recus / envoyees * 100) + ' %'), 'de réponse') : ''),
        el('table', { class: 'dem' }, el('thead', {}, el('tr', {}, ['Envoyée le', 'Dossier', 'Client', 'Statut', 'Envois'].map((t) => el('th', {}, t)))),
          el('tbody', {}, d.map((x) => el('tr', {},
            el('td', {}, x.premier ? jour(x.premier) : jour(x.dernier)),
            el('td', {}, x.dossier_id ? el('a', { href: '/contracts/' + x.dossier_id, target: '_blank' }, x.ref) : x.ref),
            el('td', {}, x.client || '—'),
            el('td', {}, statut(x)),
            el('td', { title: x.echecs ? x.echecs + ' échec(s) d\'envoi' : '' }, String(x.envois) + (x.envois > 1 ? ' (renvoyée)' : '')))))),
        el('div', { class: 'info' }, 'Un avis compte comme reçu quand il a été relevé sur Google et rattaché au dossier (automatiquement ou à la main). Un client qui signe son avis d\'un autre nom reste « Pas encore d\'avis » tant qu\'on ne rattache pas son avis au dossier.')));
    }

    function dessiner() {
      if (!etat) return;
      const fiches = (etat.releve && etat.releve.fiches) || {};
      zoneFiches.replaceChildren(...FICHES.map((f) => {
        const e = fiches[f.s];
        return el('span', { class: 'fiche', title: e ? (e.ok ? 'Lu le ' + new Date(e.quand * 1000).toLocaleString('fr-FR') : 'Échec : ' + e.motif) : 'Jamais relevé' }, el('span', { class: 'pt' + (e ? (e.ok ? ' ok' : ' ko') : '') }), f.nom);
      }));
      const limite = plus(etat.aujourdhui, -(JOURS_AFFICHES - 1));
      const tous = Object.entries(etat.avis || {}).filter(([, a]) => SUIVIES.includes(a.s) && (!ste || a.s === ste)).sort(([, u], [, v]) => String(v.date).localeCompare(String(u.date)));
      const semaine = tous.filter(([, a]) => a.date >= limite);
      const notes = tous.map(([, a]) => a.note), moy = notes.length ? notes.reduce((t, n) => t + n, 0) / notes.length : 0;
      const nArep = tous.filter(([, a]) => aRepondre(a)).length, nNeg = tous.filter(([, a]) => a.note <= 3).length;
      const kpi = (t, v, d) => el('div', { class: 'carte kpi' }, el('div', { class: 't' }, t), el('div', { class: 'v' }, v), el('div', { class: 'd' }, d));
      kpis.replaceChildren(
        kpi('Note moyenne', [notes.length ? moy.toFixed(1).replace('.', ',') : '—', el('span', { class: 'et' }, '★')], notes.length + ' avis relevés sur 30 jours'),
        kpi('Cette semaine', String(semaine.length), 'avis de moins de 7 jours, sur l\'écran du dépôt s\'ils ne sont pas retirés'),
        kpi('À répondre', String(nArep), nArep ? 'avis sans réponse de l\'entreprise sur Google' : 'tous les avis ont une réponse'),
        kpi('3 étoiles ou moins', String(nNeg), nNeg ? 'à traiter en priorité' : 'aucun avis négatif sur 30 jours'));
      const VUES = [['semaine', 'Cette semaine', semaine.length], ['repondre', 'À répondre', nArep], ['tout', 'Tous (30 jours)', tous.length], ['retires', 'Retirés de l\'écran', tous.filter(([, a]) => a.masque).length], ['demandes', 'Demandes envoyées', null]];
      segVue.replaceChildren(...VUES.map(([k, t, n]) => el('button', { 'aria-pressed': String(vue === k), onclick: () => { vue = k; dessiner(); } }, t, n !== null ? el('span', { class: 'n' }, String(n)) : '')));
      segSte.replaceChildren(...[['', 'Toutes']].concat(FICHES.map((f) => [f.s, { F: 'Fraisseix', L: 'LDL', B: 'Bardon' }[f.s] || f.nom])).map(([k, t]) => el('button', { 'aria-pressed': String(ste === k), onclick: () => { ste = k; dessiner(); } }, t)));
      if (vue === 'demandes') { demandes(); return; }
      const montres = vue === 'semaine' ? semaine : vue === 'repondre' ? tous.filter(([, a]) => aRepondre(a)) : vue === 'retires' ? tous.filter(([, a]) => a.masque) : tous;
      liste.replaceChildren(...(montres.length ? montres.map(([id, a]) => carte(id, a, a.date < limite))
        : [el('div', { class: 'vide' }, vue === 'semaine' ? (tous.length ? 'Aucun avis de moins de 7 jours : la bande du dépôt est vide.' : 'Aucun avis relevé pour le moment.') : vue === 'repondre' ? 'Aucun avis en attente de réponse. 👍' : 'Aucun avis.')]));
    }

    function carte(id, a, vieux) {
      const f = FICHES.find((x) => x.s === a.s) || { nom: a.s, couleur: '#566074', url: '' };
      const info = el('div', { class: 'info' });
      const noter = (t, erreur) => { info.textContent = t || ''; info.className = 'info' + (erreur ? ' err' : ''); };
      const envoyer = async (donnees, texte) => {
        noter(texte || 'Enregistrement…');
        try { etat = await serveur({ action: 'moderer', id, ...donnees }); dessiner(); }
        catch (e) { noter(e.message, true); }
      };
      const fRef = el('input', { placeholder: 'N° de dossier', title: 'Numéro de dossier, par exemple DGTDF2611-087', value: '' });
      const bRef = el('button', { class: 'mini', onclick: async () => {
        bRef.disabled = true; noter('Lecture du dossier et du Planning…');
        try { const r = await rattacher(fRef.value); await envoyer({ dossier: r.dossier, dem: r.dem, equipe: r.equipe }, 'Enregistrement…'); }
        catch (e) { noter(e.message, true); bRef.disabled = false; }
      } }, 'Rattacher');
      const fNom = el('input', { placeholder: 'Ajouter une personne', title: 'Nom de la personne dans Ulyss' });
      const bNom = el('button', { class: 'mini', onclick: async () => {
        if (!fNom.value.trim()) return;
        bNom.disabled = true; noter('Recherche…');
        const c = await chercherCollaborateur(fNom.value.trim()).catch(() => null);
        if (!c) { noter('Personne introuvable dans les collaborateurs actifs.', true); bNom.disabled = false; return; }
        if ((a.equipe || []).some((m) => m.id === c.id)) { noter('Déjà dans l\'équipe.'); bNom.disabled = false; return; }
        envoyer({ equipe: [...(a.equipe || []), c] });
      } }, 'Ajouter');
      const etoiles = el('span', { class: 'et' }, '★'.repeat(a.note), el('i', {}, '★'.repeat(5 - a.note)));

      // Réponse (16/12/2026) : publiée sur Google (lue au relevé) ; sinon brouillon proposé, à copier sur la fiche Google.
      const blocRep = el('div', { class: 'rep-bloc' });
      const dessinerRep = (ouvert) => {
        const r = a.reponse || null;
        if (a.reponse_google) { blocRep.replaceChildren(el('div', { class: 'rep-t' }, 'Réponse publiée sur Google' + (a.reponse && a.reponse.verifiee ? ' depuis le module, le ' + new Date(a.reponse.le * 1000).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '')), el('div', { class: 'rep-g' }, a.reponse_google)); return; }
        if (!ouvert && !r) { blocRep.replaceChildren(el('div', { class: 'rep-act' }, el('button', { class: 'btn', onclick: () => dessinerRep(true) }, '✎ Répondre'), el('span', { class: 'info', style: 'margin:0' }, 'Pas encore de réponse de l\'entreprise sur Google.'))); return; }
        const zone = el('textarea', { class: 'rep' }); zone.value = r ? r.texte : reponseProposee(a);
        const statut = r ? (r.statut === 'publiee' ? 'Marquée publiée — elle sera confirmée au prochain relevé' : r.statut === 'copiee' ? 'Copiée vers Google le ' + new Date(r.le * 1000).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) + ' — à coller et publier sur la fiche' : 'Brouillon enregistré') : 'Réponse proposée : relisez-la et ajustez-la avant de la publier.';
        const garder = (st) => envoyer({ reponse: { texte: zone.value, statut: st } }, 'Enregistrement de la réponse…');
        /* « Publier sur Google » (16/12/2026, Guillaume : « go ») : premier clic = arme, second = publie. L'extension ouvre la
           fiche dans une petite fenêtre à elle, retrouve l'avis, saisit le texte, clique « Répondre », puis relit la réponse sous
           l'avis. Il faut que ce Chrome soit connecté au compte Google gestionnaire des fiches. Un seul essai, jamais repris
           automatiquement (pas de double publication). */
        let arme = false;
        const etatPub = el('div', { class: 'info' });
        const bPub = el('button', { class: 'btn', title: 'Publie cette réponse sous l\'avis, sur la fiche Google de la société (ce Chrome doit être connecté au compte Google gestionnaire des fiches)', onclick: async () => {
          const texte = zone.value.trim();
          if (!texte) { etatPub.textContent = 'La réponse est vide.'; etatPub.className = 'info err'; return; }
          if (!arme) { arme = true; bPub.textContent = 'Confirmer la publication publique'; bPub.style.background = '#a23b1c'; etatPub.className = 'info'; etatPub.textContent = 'La réponse sera visible de tous sur Google. Cliquez de nouveau pour publier.'; setTimeout(() => { if (arme && bPub.isConnected && !bPub.disabled) { arme = false; bPub.textContent = 'Publier sur Google'; bPub.style.background = ''; } }, 8000); return; }
          arme = false; bPub.disabled = true; bPub.textContent = 'Publication…'; bPub.style.background = '';
          etatPub.className = 'info'; etatPub.textContent = 'Ouverture de la fiche Google, saisie et publication (jusqu\'à 1 min 30)…';
          await envoyer({ reponse: { texte, statut: 'brouillon' } }, 'Enregistrement de la réponse…').catch(() => {});
          const r = await demander({ type: 'gc-avis-publier', url: f.url, auteur: a.auteur, texte });
          if (r && r.ok) { await envoyer({ reponse: { texte, statut: 'publiee', verifiee: true }, reponse_google: r.reponse || texte }, 'Réponse publiée et relue sur Google ✓'); return; }
          if (r && r.deja) { await envoyer({ reponse_google: r.reponse || '' }, 'Cet avis avait déjà une réponse sur Google : rien n\'a été publié.'); return; }
          bPub.disabled = false; bPub.textContent = 'Publier sur Google';
          etatPub.className = 'info err';
          etatPub.textContent = (r && r.avant ? '✖ Rien n\'a été publié : ' : '⚠ Publication non confirmée : ') + ((r && r.motif) || 'pas de réponse de l\'extension (la recharger ?)') + (r && r.avant ? '' : ' — regardez la fiche Google avant de recommencer.');
        } }, 'Publier sur Google');
        blocRep.replaceChildren(el('div', { class: 'rep-t' }, 'Votre réponse'), zone,
          el('div', { class: 'rep-act' },
            bPub,
            el('button', { class: 'mini', title: 'Copie le texte, ouvre la fiche Google de la société dans un nouvel onglet : cliquez « Répondre » sous cet avis, collez, publiez.', onclick: async () => {
              try { await navigator.clipboard.writeText(zone.value); } catch (e) { zone.select(); document.execCommand('copy'); }
              if (f.url) window.open(f.url, '_blank', 'noopener');
              garder('copiee');
            } }, 'Copier et ouvrir Google'),
            el('button', { class: 'mini', onclick: () => garder('brouillon') }, 'Enregistrer le brouillon'),
            el('button', { class: 'mini', title: 'Déjà publiée sur Google ; le prochain relevé la confirmera', onclick: () => garder('publiee') }, 'Marquer publiée'),
            r ? '' : el('button', { class: 'lien', onclick: () => dessinerRep(false) }, 'Annuler')),
          etatPub, el('div', { class: 'info' }, statut));
      };
      dessinerRep(false);
      const etiquetteRep = a.reponse_google ? el('span', { class: 'pastille rep' }, 'Répondu') : a.reponse && a.reponse.statut !== 'brouillon' ? el('span', { class: 'pastille ' + (a.reponse.statut === 'publiee' ? 'rep' : 'brou') }, a.reponse.statut === 'publiee' ? 'Répondu (déclaré)' : 'Copiée — à publier sur Google') : a.reponse ? el('span', { class: 'pastille brou' }, 'Brouillon') : el('span', { class: 'pastille arep' }, 'À répondre');
      // 16/12/2026, 7 h 35 puis 7 h 57 (Guillaume) : l'équipe en photos miniatures (fiche collaborateur d'Ulyss, silhouette sinon),
      // à DROITE du texte de l'avis ; prénom au survol ; petite croix discrète en haut à droite de la miniature pour retirer la personne.
      const photos = (a.equipe || []).length
        ? el('div', { class: 'photos' }, a.equipe.map((m, i) => {
          const img = el('img', { alt: m.prenom, src: SILHOUETTE });
          photoFiche(m.id).then((src) => { if (src) img.src = src; });
          return el('div', { class: 'ph', title: m.prenom }, img, el('button', { title: 'Retirer ' + m.prenom + ' de l\'équipe', 'aria-label': 'Retirer ' + m.prenom + ' de l\'équipe', onclick: () => envoyer({ equipe: a.equipe.filter((_, j) => j !== i) }) }, '✕'));
        }))
        : el('div', { class: 'sans-equipe' }, a.dossier ? 'Aucune personne trouvée au Planning.' : 'Sans équipe : affiché sans photos.');
      // 16/12/2026, 8 h 14 (Guillaume) : à gauche l'avis et la réponse (toute la place au commentaire) ; à droite, en colonne,
      // les photos de l'équipe puis le dossier, « Rattacher », « Ajouter » et « Retirer de l'affichage ».
      return el('div', { class: 'avis' + (a.masque ? ' masque' : '') + (vieux ? ' vieux' : '') },
        el('div', { class: 'principal' },
          el('div', { class: 'l1' }, logoSociete(a.s, f), etoiles, el('span', { class: 'aut' }, a.auteur), el('span', { class: 'date' }, 'avis du ' + fr(a.date)), etiquetteRep,
            vieux ? el('span', { class: 'pastille hors' }, 'Plus de 7 jours') : (a.masque ? el('span', { class: 'pastille hors' }, 'Retiré de l\'affichage') : '')),
          el('p', { class: 'txt' }, a.texte || '(note sans commentaire)'),
          blocRep),
        el('div', { class: 'cote' },
          photos,
          el('div', { class: 'l1' }, el('span', { class: 'pastille ' + (a.niveau || '') }, NIVEAUX[a.niveau || '']),
            a.dossier ? el('a', { href: '/contracts/' + a.dossier.id, target: '_blank' }, a.dossier.ref) : ''),
          a.dem ? el('div', { class: 'dem-date' }, 'déménagement du ' + fr(a.dem)) : '',
          el('div', { class: 'rang' }, fRef, bRef),
          el('div', { class: 'rang' }, fNom, bNom),
          el('button', { class: 'mini', style: 'align-self:flex-start', onclick: () => envoyer({ masque: !a.masque }) }, a.masque ? 'Remettre à l\'affichage' : 'Retirer de l\'affichage'),
          info));
    }

    // 16/12/2026, 7 h 38 (Guillaume) : cohérence avec les autres pages : logo Ulyss au centre du haut, version de l'extension
    // en haut à droite (badge « ext x.y.z » posé par content.js dans .slot-ext, comme sur le Dashboard V2).
    pageEl.append(
      el('div', { class: 'barre-haut' }, el('span', {}), window.__extUlyssLogo ? el('img', { class: 'logo', src: window.__extUlyssLogo, alt: 'Ulyss' }) : el('span', {}), el('span', { class: 'slot-ext' })),
      el('div', { class: 'haut' },
        el('div', {}, el('h1', {}, 'Avis clients')),
        el('div', { class: 'actions' }, bDepot, bLien, bRelever)),
      kpis,
      el('div', { class: 'outils' }, segVue, segSte),
      el('div', { class: 'barre' }, zoneFiches, msg),
      liste);
    liste.append(el('div', { class: 'vide' }, 'Chargement…'));
    serveur({ action: 'lire', poste: idPoste() }).then((r) => { etat = r; dessiner(); if (r.releve && r.releve.en_cours && !r.releve.a_moi) dire('Un poste relève les avis en ce moment.'); })
      .catch((e) => { liste.replaceChildren(el('div', { class: 'vide err' }, 'Avis indisponibles : ' + e.message)); });
  }

  // ---------------------------------------------------------------------------
  // Aperçu de l'écran du dépôt (27/11/2026) : la bande verticale 480 × 1080 (un quart d'écran), rendue avec les avis
  // affichables du moment — moins de 7 jours, non retirés, 6 au plus — et les photos des fiches collaborateur d'Ulyss.
  // Règles de Guillaume (26/11) : titre neutre, avis négatifs comme les autres, « probable » avec son équipe, avis non
  // rapproché sans équipe, bande vide s'il n'y a pas d'avis récent. Rien n'est enregistré : c'est un aperçu.
  // ---------------------------------------------------------------------------
  const LOGOS_DEPOT = { F: 'photos/fraisseix/logo.png', L: 'photos/ldl/logo-signature.png', B: 'photos/bardon/logo-marine.png' };
  // 16/12/2026, 8 h 31 (Guillaume) : sur les cartes du module aussi, le vrai logo de la société à la place de l'étiquette
  // au nom complet. L'étiquette revient d'elle-même si l'image ne se charge pas.
  function logoSociete(s, f) {
    const etiquette = el('span', { class: 'soc', style: 'background:' + (f.couleur || '#4a5578') }, f.nom);
    const chemin = LOGOS_DEPOT[s]; if (!chemin) return etiquette;
    const img = el('img', { class: 'soc-logo soc-logo-' + s, src: 'https://www.ulyss-software.com/extension-ulyss/' + chemin, alt: f.nom, title: f.nom });
    img.onerror = () => img.replaceWith(etiquette);
    return img;
  }
  const SILHOUETTE = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#24395C"/><circle cx="40" cy="31" r="14" fill="#7C8BA6"/><path d="M12 80c2-18 14-27 28-27s26 9 28 27z" fill="#7C8BA6"/></svg>');
  const photos = new Map();   // id de fiche → adresse de la photo (gardée le temps de la page)
  async function photoFiche(id) {
    if (!id) return '';
    if (photos.has(id)) return photos.get(id);
    let src = '';
    try {
      const doc = await page(`/collaborators/${id}`);
      const img = [...doc.querySelectorAll('img')].find((i) => /active_storage/.test(i.getAttribute('src') || '') && !/logotype|logo/i.test(decodeURIComponent(i.getAttribute('src'))));
      src = img ? img.getAttribute('src') : '';
    } catch (e) { src = ''; }
    photos.set(id, src);
    return src;
  }
  const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  /** « Sandrine Pantaleao » → « Sandrine P. » ; le nom complet de l'auteur n'est pas affiché au dépôt. */
  function nomCourt(auteur) {
    const m = String(auteur || '').trim().split(/\s+/).filter(Boolean);
    if (!m.length) return 'Client';
    if (m[0].length <= 2) return m.map((x) => x.charAt(0).toUpperCase() + '.').join(' ');
    return m[0] + (m.length > 1 ? ' ' + m[m.length - 1].charAt(0).toUpperCase() + '.' : '');
  }
  const CSS_DEPOT = `
    :host{all:initial}
    .voile{position:fixed;inset:0;background:rgba(10,16,30,.82);z-index:2147483002;display:flex;align-items:center;justify-content:center;font-family:Montserrat,'Segoe UI',Arial,sans-serif}
    .cadre{position:relative}
    .bande{width:480px;height:1080px;box-sizing:border-box;display:flex;flex-direction:column;background:#FAF7EE;color:#1A2D4B;transform-origin:top left;box-shadow:0 20px 60px rgba(0,0,0,.5);overflow:hidden}
    header{background:#1A2D4B;padding:14px 22px 13px;border-bottom:3px solid #CAAE47}
    header small{display:block;font-size:11px;font-weight:600;letter-spacing:3px;color:#CAAE47}
    header b{display:block;font-family:'Cormorant Garamond','Cormorant Infant',Georgia,serif;font-size:27px;line-height:30px;font-weight:600;color:#fff;margin-top:2px}
    article{flex:0 0 auto;display:flex;flex-direction:column;justify-content:center;border-top:1px solid #E4DDC8}
    .page article:first-child{border-top:0}
    .fenetre{flex:1;min-height:0;overflow:hidden;position:relative}
    .piste{display:flex;height:100%;transition:transform .9s ease-in-out}
    .page{flex:0 0 100%;height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-evenly;overflow:hidden}
    .points{display:flex;justify-content:center;gap:8px;padding:8px 0 12px;background:#FAF7EE}
    .points i{width:8px;height:8px;border-radius:50%;background:#DDD6C2;transition:background .4s} .points i.on{background:#CAAE47}
    .haut{display:flex;align-items:center;justify-content:space-between}
.marque{display:flex;align-items:center;min-height:64px} .logo-img{display:block;height:54px;width:auto;max-width:220px;object-fit:contain} .logo-img.logo-F{height:66px} .logo-img.logo-B{height:68px}
    .logo{background:#1A2D4B;color:#CAAE47;font-family:'Cormorant Garamond','Cormorant Infant',Georgia,serif;letter-spacing:3px;border-radius:3px;border-bottom:2px solid #CAAE47;text-align:center}
    .logo i{display:block;font-style:normal;font-family:Montserrat,'Segoe UI',Arial,sans-serif;color:#fff;font-weight:400;letter-spacing:2px}
    .droite{display:flex;flex-direction:column;align-items:flex-end}
    .et{color:#B8901C} .et i{color:#DDD6C2;font-style:normal}
    .qui{color:#4A5568} .qui strong{color:#1A2D4B}
    p{margin:0;font-family:'Cormorant Garamond','Cormorant Infant',Georgia,serif;font-weight:500;color:#1A2D4B;display:block}
    .equipe{display:flex} .m{display:flex;flex-direction:column;align-items:center} .m img{border-radius:50%;object-fit:cover;border-style:solid;border-color:#CAAE47;background:#24395C} .m span{font-weight:600}
    .sans{align-self:flex-start;border:1px dashed #CAAE47;border-radius:8px;color:#4A5568} .sans strong{color:#1A2D4B}
    .vide{flex:1}
    /* jusqu'à 3 avis : grand ; 4 à 6 : compact (6 avis tiennent dans la hauteur) */
    .grand article{padding:18px 24px;gap:14px} .grand .logo{font-size:19px;padding:6px 12px 5px} .grand .logo i{font-size:7px}
    .grand .et{font-size:23px;line-height:24px;letter-spacing:3px} .grand .qui{font-size:13.5px;line-height:17px} .grand .droite{gap:3px}
    .grand p{font-size:var(--t,23px);line-height:1.22} .grand .equipe{gap:6px} .grand .m{width:92px;gap:6px} .grand .m img{width:66px;height:66px;border-width:3px} .grand .m span{font-size:15px;line-height:18px}
    .grand .sans{padding:9px 14px;font-size:13px;line-height:18px}
    .compact article{padding:8px 22px;gap:5px} .compact .logo{font-size:14px;padding:4px 9px 3px} .compact .logo i{font-size:5.5px}
    .compact .et{font-size:17px;line-height:18px;letter-spacing:2px} .compact .qui{font-size:11.5px;line-height:14px} .compact .droite{gap:2px}
    .compact p{font-size:17px;line-height:20px;max-height:40px} .compact .equipe{gap:4px} .compact .m{width:62px;gap:3px} .compact .m img{width:38px;height:38px;border-width:2px} .compact .m span{font-size:11px;line-height:13px}
    .compact .sans{padding:5px 10px;font-size:10.5px;line-height:14px}
    .fermer{position:fixed;top:18px;right:22px;background:#fff;border:0;border-radius:10px;padding:9px 14px;font-weight:600;font-size:13px;cursor:pointer;color:#1A2D4B;font-family:inherit}
    .legende{position:fixed;left:22px;bottom:18px;color:#C9D0DC;font-size:12px;max-width:340px;line-height:17px}
  `;
  function apercuDepot(etat) {
    try {   // polices de la charte ; si Ulyss les refuse, Georgia prend le relais
      if (!document.getElementById('ext-ulyss-polices-avis')) { const l = document.createElement('link'); l.id = 'ext-ulyss-polices-avis'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Montserrat:wght@400;500;600&display=swap'; document.head.append(l); }
    } catch (e) {}
    const hote = el('div');
    document.body.append(hote);
    const racine = hote.attachShadow({ mode: 'open' });
    racine.append(el('style', {}, CSS_DEPOT));
    const limite = plus(etat.aujourdhui, -(JOURS_AFFICHES - 1));
    // 15/12/2026, 17 h 23 (Guillaume) : avis en entier, 3 par page au plus, la page glisse toutes les 8 s (12 avis au plus).
    const montres = Object.values(etat.avis || {}).filter((a) => SUIVIES.includes(a.s) && !a.masque && a.date >= limite).sort((u, v) => String(v.date).localeCompare(String(u.date))).slice(0, 12);
    const bande = el('div', { class: 'bande grand' },
      el('header', {}, el('small', {}, 'AVIS CLIENTS GOOGLE'), el('b', {}, 'Les avis de la semaine')));
    const images = [];
    const articles = [];
    montres.forEach((a) => {
      const f = TOUTES.find((x) => x.s === a.s) || { nom: a.s };
      const mots = f.nom.replace(/\s*Déménagements?\s*/i, '').trim().toUpperCase() || f.nom.toUpperCase();
      const d = a.dem ? new Date(a.dem + 'T12:00:00') : null;
      const equipe = a.equipe || [];
      articles.push(el('article', {},
        el('div', { class: 'haut' },
          // 16/12/2026, 8 h 22 (Guillaume) : le vrai logo de la société (le même que sur la page TV du dépôt), pastille en secours.
          (() => {
            const pastille = el('div', { class: 'logo', title: f.nom, style: f.pastille ? 'background:' + f.pastille[2] + ';border-bottom-color:' + f.pastille[3] + ';color:' + f.pastille[4] : '' }, el('i', {}, f.pastille ? f.pastille[0] : 'DÉMÉNAGEMENTS'), f.pastille ? f.pastille[1] : mots);
            const chemin = LOGOS_DEPOT[a.s]; if (!chemin) return pastille;
            const img = el('img', { class: 'logo-img logo-' + a.s, src: 'https://www.ulyss-software.com/extension-ulyss/' + chemin, alt: f.nom });
            img.onerror = () => img.replaceWith(pastille);
            return el('div', { class: 'marque' }, img);
          })(),
          el('div', { class: 'droite' },
            el('div', { class: 'et' }, '★'.repeat(a.note), el('i', {}, '★'.repeat(5 - a.note))),
            el('div', { class: 'qui' }, el('strong', {}, nomCourt(a.auteur)), d ? ` · déménagement du ${d.getDate()} ${MOIS_COURTS[d.getMonth()]}` : ''))),
        a.texte ? el('p', {}, '« ' + a.texte + ' »') : '',
        equipe.length
          ? el('div', { class: 'equipe' }, equipe.slice(0, 5).map((m) => { const img = el('img', { alt: '', src: SILHOUETTE }); images.push([img, m.id]); return el('div', { class: 'm' }, img, el('span', {}, m.prenom)); }))
          : el('div', { class: 'sans' }, 'Équipe non identifiée.', el('br'), el('strong', {}, 'Vous reconnaissez ce déménagement ? Dites-le au bureau.'))));
    });
    const pages = [];
    for (let k = 0; k < articles.length; k += 3) pages.push(el('div', { class: 'page' }, ...articles.slice(k, k + 3)));
    const piste = el('div', { class: 'piste' }, ...pages);
    const points = pages.length > 1 ? el('div', { class: 'points' }, ...pages.map(() => el('i'))) : null;
    if (pages.length) bande.append(el('div', { class: 'fenetre' }, piste), points || '');
    else bande.append(el('div', { class: 'vide' }));
    let minuteur = 0;
    const cadre = el('div', { class: 'cadre' }, bande);
    const ajuster = () => { const k = Math.min(1, (window.innerHeight - 40) / 1080); bande.style.transform = `scale(${k})`; cadre.style.width = 480 * k + 'px'; cadre.style.height = 1080 * k + 'px'; };
    const fermer = () => { clearInterval(minuteur); window.removeEventListener('resize', ajuster); hote.remove(); };
    const legende = el('div', { class: 'legende' }, montres.length ? `${montres.length} avis sur la bande (480 × 1080, un quart d'écran), 3 par page${pages.length > 1 ? ', ' + pages.length + ' pages qui glissent toutes les 8 secondes' : ''}. Photos : fiches collaborateur d'Ulyss.` : 'Aucun avis de moins de 7 jours : la bande reste vide.');
    racine.append(el('div', { class: 'voile', onclick: (e) => { if (e.target === e.currentTarget) fermer(); } }, cadre, legende, el('button', { class: 'fermer', onclick: fermer }, 'Fermer ✕')));
    ajuster(); window.addEventListener('resize', ajuster);
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => {
      // Avis en entier : une page trop haute voit son texte réduit pas à pas (23 → 15 px). Comme la page TV du serveur.
      pages.forEach((pg) => { let t = 23; pg.style.setProperty('--t', t + 'px'); while (pg.scrollHeight > pg.clientHeight + 1 && t > 15) { t -= 1; pg.style.setProperty('--t', t + 'px'); } });
      let i = 0;
      const montrer = () => { piste.style.transform = 'translateX(' + (-100 * i) + '%)'; if (points) [...points.children].forEach((z, k) => { z.className = k === i ? 'on' : ''; }); };
      montrer();
      if (pages.length > 1) minuteur = setInterval(() => { if (!hote.isConnected) { clearInterval(minuteur); return; } i = (i + 1) % pages.length; montrer(); }, 8000);
    });
    // photos lues une à une, après l'affichage
    (async () => { for (const [img, id] of images) { if (!hote.isConnected) return; const src = await photoFiche(id); if (src) img.src = src; } })();
  }

  /** Entrée de la barre latérale, bâtie comme les modules d'Ulyss, sous « Taux de charge » (ou sous le premier module). */
  function insererRaccourci() {
    if (!HOTES.test(location.hostname) && !window.__extUlyssRdvEssai) return;
    if (document.getElementById(ID_RACCOURCI)) return;
    const zone = document.querySelector('#global-sidebar .discret-scroll') || document.getElementById('global-sidebar');
    const liens = zone ? [...zone.querySelectorAll(':scope > a.sidebar-link')] : [];
    if (!liens.length) return;
    const r = document.createElement('a');
    r.id = ID_RACCOURCI; r.href = ANCRE; r.className = 'sidebar-link';
    r.title = 'Avis clients : avis Google de la semaine et équipes (Extension Ulyss)';
    r.innerHTML = '<div class="text-3xl mr-3.75"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" style="display:block;margin:3px 0"><path d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/></svg></div><div class="reductible">Avis clients</div>';
    r.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); ouvrir(); });
    (document.getElementById('ext-ulyss-raccourci-charge') || liens[0]).insertAdjacentElement('afterend', r);
    // Toute autre entrée de la barre latérale referme l'écran (comme l'Activité commerciale).
    zone.addEventListener('click', (e) => { const l = e.target.closest && e.target.closest('a.sidebar-link'); if (l && l.id !== ID_RACCOURCI && ecran) { if (!/^ext-ulyss-/.test(l.id)) history.replaceState(history.state, '', location.pathname + location.search); demonter(); } }, true);
  }
  if (window.__extUlyssAvisEssai) Object.assign(window.__extUlyssAvisEssai, { rapprocher, rattacher, chercherDossiers, datesDuDossier, relever });
  const poser = () => { if (window.__extUlyssActif && !window.__extUlyssActif('avis')) return; insererRaccourci(); };
  const poserEcran = () => { if (window.__extUlyssActif && !window.__extUlyssActif('avis')) return; insererRaccourci(); suivreAdresse(); };
  document.addEventListener('turbo:load', poserEcran);
  window.addEventListener('hashchange', poserEcran); window.addEventListener('popstate', poserEcran);
  (window.__extUlyssSurveiller || ((f, o) => new MutationObserver(f).observe(document.documentElement, o && o.attributs ? { childList: true, subtree: true, attributes: true, attributeFilter: o.attributs } : { childList: true, subtree: true })))(poser);
  poserEcran();
  setTimeout(() => (window.__extUlyssFileMatin || ((n, f) => f()))('avis', releveDuMatin), 20000);   // file du matin (02/12/2026)   // après le préchargement du taux de charge, sans gêner l'ouverture de la page
})();
