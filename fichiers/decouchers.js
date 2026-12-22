/*
 * Extension Ulyss — découchés lus dans la PRÉ-PLANIFICATION (21/12/2026, demande de Guillaume).
 *
 * 17 h 56 (Guillaume) : « Il vaut mieux que ça parte de la pré-planification. […] Il faut vraiment que ce soit les gens qui
 * créent le dossier qui indiquent quand est-ce que les personnes découchent. Donc juste en ajoutant une étape qui ne soit
 * ni 87, ni L, ni GM, on sait que les personnes ne rentrent pas au dépôt le soir. »
 * 17 h 58 : « uniquement ceux de la semaine en cours et de la semaine suivante. Il n'y a pas besoin d'aller au-delà. »
 *
 * Règle : pour chaque jour d'une phase, la DERNIÈRE étape de la journée (hors « Pause ») dit où l'équipe finit la journée.
 *   - étape de trajet (« 87>19 », « 76>L ») : la destination (après le dernier « > ») ;
 *   - étape chargement / livraison : le département de son adresse (76200 → 76) ;
 *   - destination 87, L, GM… ou IMMO = l'équipe rentre ; toute autre = elle DÉCOUCHE ce soir-là ;
 *   - rien de lisible (étape sans trajet ni adresse) = « à vérifier », jamais deviné.
 * Les jours de la pré-planification (attribut data-events, dates « 1970-01-0n ») sont rapprochés des cartes du Planning par le
 * compteur de la carte : la carte « j/n » est le j-ième jour de la phase (relevé du 21/12 sur DGTDF2610-059 : 6 jours de
 * pré-planification, cartes 1/6 à 6/6). Phase d'une carte : celle dont les dates (en-tête de la phase) contiennent son jour.
 * Les NOMS viennent du Planning : personnes de la carte ce jour-là (fiches EXT écartées ; les intérimaires comptent, 18 h 46).
 *
 * Affichage : en bas de chaque colonne de société de chaque jour du Planning (vue semaine), « Découchent ce soir : … ».
 * Seuls les jours de la semaine en cours et de la suivante sont traités. Lectures : une page de pré-planification par
 * dossier (≈ 0,7 s, 3 à la fois), gardée 4 h sur le poste et oubliée dès qu'on rouvre la pré-planification du dossier ;
 * fiches (nom court → n° de fiche, intérimaire ou non) par le panneau d'affectation du jour, gardées 24 h. Lecture seule.
 * Partagé avec le Dashboard V2 (bloc « Déplacements ») par window.__extUlyssDecouchers.
 */
(() => {
  'use strict';
  if (window.__extUlyssActif && !window.__extUlyssActif('deplacement')) return;
  const HOTES = /^(fraisseix\.staging\.unova\.fr|ulyss\.fr)$/;
  const essai = () => !!window.__extUlyssRdvEssai;
  if (!HOTES.test(location.hostname) && !essai()) return;
  const CLE = 'ext-ulyss-decouchers-v2', CLE_FICHES = 'ext-ulyss-fiches-v1', CLASSE = 'ext-ulyss-decouchers';
  const DUREE = 4 * 3600000;

  const isoJ = (d) => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  const MOIS_U = { jan: 0, janv: 0, fév: 1, févr: 1, fevr: 1, mars: 2, avr: 3, mai: 4, juin: 5, juil: 6, août: 7, aout: 7, sept: 8, oct: 9, nov: 10, déc: 11, dec: 11 };
  const dateU = (t) => { const m = String(t || '').toLowerCase().match(/(\d{1,2})\s+([a-zéûô]+)\.?\s+(\d{4})/); return m && MOIS_U[m[2]] !== undefined ? new Date(+m[3], MOIS_U[m[2]], +m[1]) : null; };
  const propre = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const lire = (k) => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } };
  const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  function fenetre() {
    const auj = new Date(); auj.setHours(0, 0, 0, 0);
    const lundi = new Date(auj); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7));
    return { L1: isoJ(lundi), D2: isoJ(new Date(lundi.getTime() + 13 * 86400000)), lundi };
  }

  // ---------- Pré-planification ----------
  function departement(lieu) {
    const m = String(lieu || '').match(/\b(\d{5})\b/); if (!m) return '';
    const cp = m[1]; if (/^20/.test(cp)) return cp < '20200' ? '2A' : '2B'; if (/^97/.test(cp)) return cp.slice(0, 3); return cp.slice(0, 2);
  }
  function destination(ev) {
    const n = propre(ev.name);
    if (n.includes('>')) { const d = n.split('>').pop().trim().split(/[\s/,;]+/)[0].toUpperCase(); if (d) return d; }
    // Jour « IMMO » (camion immobilisé, l'équipe ne travaille pas sur le chantier — relevé 22/12 sur DGTDL2611-053) : au dépôt.
    if (/^(IMMO|GM)\b/i.test(n)) return n.slice(0, 4).toUpperCase().replace(/[^A-Z]/g, '');
    return departement(ev.location);
  }
  const chezNous = (d) => d === '87' || d === 'L' || /^GM/.test(d) || /^IMMO/.test(d);
  function lirePhase(doc, phaseId) {
    const ev = (() => { try { return JSON.parse((doc.querySelector('[data-events]') || {}).getAttribute?.('data-events') || '[]'); } catch (e) { return []; } })()
      .filter((e) => e && e.start && !/^\s*pause\s*$/i.test(e.name || ''));
    const parJour = {};
    ev.forEach((e) => { const j = String(e.start).slice(0, 10); (parJour[j] = parJour[j] || []).push(e); });
    // 22/12/2026, 07 h 36 (Guillaume) : heure de départ = début de la première étape du jour hors 87 / L / GM (« le but est de
    // dire à l'équipe à quelle heure ils quittent Limoges ») ; départements visités = tous ceux des étapes, hors 87 / L / GM.
    const lieuxEtape = (e) => { const n = propre(e.name); const t = n.includes('>') ? n.toUpperCase().split(/[>/]+/).map((x) => x.trim().split(/[\s,;]+/)[0]).filter(Boolean) : []; const d = departement(e.location); return t.concat(d ? [d] : []); };
    const heure = (e) => { const m = String(e.start || '').match(/T(\d{2}):(\d{2})/); return m ? m[1] + ':' + m[2] : ''; };
    const jours = Object.keys(parJour).sort().map((j) => {
      const tri = parJour[j].slice().sort((a, b) => (String(a.start) < String(b.start) ? -1 : String(a.start) > String(b.start) ? 1 : 0));
      const der = parJour[j].slice().sort((a, b) => (String(a.end || a.start) < String(b.end || b.start) ? -1 : String(a.end || a.start) > String(b.end || b.start) ? 1 : String(a.start) < String(b.start) ? -1 : 1)).pop();
      const dest = destination(der);
      const hors = tri.find((e) => lieuxEtape(e).some((x) => /^[0-9][0-9AB]?[0-9]?$/.test(x) && !chezNous(x)));
      const depts = [...new Set(tri.flatMap(lieuxEtape).filter((x) => /^(\d{2,3}|2A|2B)$/.test(x) && !chezNous(x)))];
      return { dest, nuit: dest ? !chezNous(dest) : null, depart: hors ? heure(hors) : '', depts };
    });
    const t = doc.getElementById('phase-title'), bloc = t && t.parentElement ? (t.parentElement.querySelector('#phase-dates') || t.parentElement.querySelector('.ml-2')) : null;
    const m = bloc && !/p[ée]riode/i.test(bloc.textContent) ? propre(bloc.textContent).match(/(\d{1,2} [^\d-]+? \d{4})\s*-\s*(\d{1,2} [^\d-]+? \d{4})/) : null;
    const d1 = m && dateU(m[1]), d2 = m && dateU(m[2]);
    const b = doc.querySelector('#contract_header_banner');
    const num = b ? (b.textContent.match(/DGT[CD][A-Z]\d{4}-\d{3}(?:_\d+)?/) || [''])[0] : '';
    const sous = b ? [...b.querySelectorAll('h2#subtitle')].map((h) => propre(h.textContent)) : [];
    const badge = b && (b.querySelector('.badge.embed') || b.querySelector('.badge[class*="contract-"]'));
    const cli = b && b.querySelector('span.text-secondary-title');
    const pastilles = b ? [...b.querySelectorAll('.rounded-full')].map((x) => propre(x.textContent)) : [];
    return { id: String(phaseId || ''), titre: t ? propre(t.textContent) : '', debut: d1 ? isoJ(d1) : '', fin: d2 ? isoJ(d2) : '', jours,
      num, op: sous.filter((x) => x !== num && !/^détails dossier$/i.test(x))[0] || '', etat: badge ? propre(badge.textContent) : '', client: cli ? propre(cli.textContent) : '',
      vol: pastilles.find((x) => /m³$/.test(x)) || '', km: pastilles.find((x) => /km$/.test(x)) || '' };
  }
  const html = (u) => fetch(u, { credentials: 'same-origin', headers: { Accept: 'text/html' } }).then((r) => { if (r.redirected && /sign_in|login/.test(r.url)) throw new Error('session'); if (!r.ok) throw new Error('lecture ' + r.status); return r.text(); })
    .then((t) => new DOMParser().parseFromString(t.replace(/<script[\s\S]*?<\/script>/gi, ''), 'text/html'));
  const enVol = {};
  async function lireDossier(id, force) {
    id = String(id); const cache = lire(CLE);
    if (!force && cache[id] && Date.now() - cache[id].lu < DUREE) return cache[id];
    if (enVol[id]) return enVol[id];
    enVol[id] = (async () => {
      const doc = await html('/contracts/' + id + '/phases');
      const ici = (doc.querySelector('turbo-frame[id^="edit-phase-"]') || {}).id || '';
      const premier = ici.replace(/\D/g, '');
      const autres = [...new Set([...doc.querySelectorAll('a[href]')].map((a) => (a.getAttribute('href').match(new RegExp('^/contracts/' + id + '/phases/(\\d+)(?:[/?#]|$)')) || [])[1]).filter((p) => p && p !== premier))];
      const phases = [lirePhase(doc, premier)];
      for (const p of autres.slice(0, 6)) { try { phases.push(lirePhase(await html('/contracts/' + id + '/phases/' + p), p)); } catch (e) {} }
      const r = { lu: Date.now(), phases };
      const c = lire(CLE); c[id] = r;
      Object.keys(c).forEach((k) => { if (Date.now() - c[k].lu > 7 * 86400000) delete c[k]; });
      ecrire(CLE, c);
      return r;
    })().finally(() => { delete enVol[id]; });
    return enVol[id];
  }
  /** Nuit d'une carte : { nuit: true | false | null, dest, phase } ; null si le jour n'est pas rapprochable. */
  function nuitDeCarte(dossier, jour, compteur) {
    if (!dossier || !dossier.phases || !dossier.phases.length) return null;
    const m = String(compteur || '').match(/^(\d+)\/(\d+)$/), j = m ? +m[1] : 0, n = m ? +m[2] : 0;
    const ph = dossier.phases.find((p) => p.debut && p.fin && jour >= p.debut && jour <= p.fin) || dossier.phases.find((p) => n && p.jours.length === n) || (dossier.phases.length === 1 ? dossier.phases[0] : null);
    if (!ph || !j || !ph.jours[j - 1]) return { nuit: null, dest: '', phase: ph };
    return { nuit: ph.jours[j - 1].nuit, dest: ph.jours[j - 1].dest, phase: ph };
  }

  // ---------- Planning ----------
  function cartesDuPlanning(doc) {
    // Jour d'une carte = dernier lien « new?date=… » qui la précède ; société = structure_id de ce lien.
    const out = []; let jour = '', st = '';
    const w = doc.createTreeWalker(doc.body || doc, 1);
    for (let n = w.currentNode; n; n = w.nextNode()) {
      if (n.tagName === 'A') { const m = (n.getAttribute('href') || '').match(/\/exploitation_requirements\/new\?date=(\d{4}-\d{2}-\d{2})(?:.*structure_id=(\d+))?/); if (m) { jour = m[1]; st = m[2] || ''; } }
      if (n.id && /^card_exploitation_requirement_\d+$/.test(n.id) && jour) {
        const lien = n.querySelector('a[href^="/contracts/"]'), dossier = lien ? (lien.getAttribute('href').match(/^\/contracts\/(\d+)/) || [])[1] || '' : '';
        // Noms en <b> (« SebN », « - Vincent »…) ; classe text-card-blue = le matin seulement, text-card-pink = l'après-midi.
        const groupes = [...n.querySelectorAll('a[href*="/exploitation_requirements/affectation"]')].map((a) => {
          const bs = [...a.querySelectorAll('b')];
          const brut = bs.length ? bs.map((b) => ({ t: b.textContent, matin: /text-card-blue/.test(b.className || '') })) : a.textContent.split(/\s+-\s+|\n/).map((t) => ({ t, matin: false }));
          return brut.map((x) => ({ nom: x.t.replace(/^\s*-\s*/, '').replace(/[*\s]+/g, '').trim(), matin: x.matin })).filter((x) => x.nom && !/^Dem\b/.test(x.nom));
        });
        const compteur = [...n.querySelectorAll('b')].map((b) => b.textContent.trim()).find((t) => /^\d+\/\d+$/.test(t)) || '';
        const titre = propre((n.querySelector('.text-bold') || {}).textContent || '');
        // Deux groupes de liens : véhicules puis personnel (relevé 21/12). Un seul : on garde tout, le tri se fait par les fiches.
        out.push({ el: n, carte: n.id.replace(/\D/g, ''), jour, st, dossier, compteur, titre, deuxGroupes: groupes.length >= 2, gens: groupes.length >= 2 ? groupes[groupes.length - 1] : groupes.flat() });
      }
    }
    return out;
  }
  // Fiches : le panneau d'affectation d'un jour liste l'effectif de ce jour (nom court, n° de fiche ; fond #00000050 =
  // intérimaire, rattaché à SAS LIMO DEM). Un jour lu est gardé 24 h ; les noms connus sont gardés 30 jours.
  const fichesEnVol = {};
  async function fiches(jours) {
    const c = lire(CLE_FICHES); c.jours = c.jours || {}; c.noms = c.noms || {};
    const aLire = [...new Set(jours || [isoJ(new Date())])].filter((j) => !c.jours[j] || Date.now() - c.jours[j] > 24 * 3600000);
    let k = 0;
    const ouv = async () => { while (k < aLire.length) { const j = aLire[k++];
      if (!fichesEnVol[j]) fichesEnVol[j] = html('/exploitation_requirements/affectation?date=' + j).then((doc) => {
        const g = [...doc.querySelectorAll('[data-type="collaborator"][data-id]')]; if (!g.length) return null;
        const r = {}; g.forEach((x) => { const nom = x.textContent.replace(/\s+/g, ''); if (nom) r[nom] = { id: x.getAttribute('data-id'), interim: /background-color:\s*#000000/i.test(x.getAttribute('style') || '') }; });
        return r; }).catch(() => null).finally(() => { setTimeout(() => { delete fichesEnVol[j]; }, 0); });
      const r = await fichesEnVol[j]; if (!r) continue;
      const cc = lire(CLE_FICHES); cc.jours = cc.jours || {}; cc.noms = cc.noms || {};
      Object.entries(r).forEach(([n, v]) => { cc.noms[n] = { ...v, lu: Date.now() }; }); cc.jours[j] = Date.now();
      Object.keys(cc.noms).forEach((n) => { if (Date.now() - cc.noms[n].lu > 30 * 86400000) delete cc.noms[n]; });
      Object.keys(cc.jours).forEach((x) => { if (Date.now() - cc.jours[x] > 3 * 86400000) delete cc.jours[x]; });
      ecrire(CLE_FICHES, cc); } };
    await Promise.all([ouv(), ouv(), ouv()]);
    return lire(CLE_FICHES).noms || {};
  }
  /** Personnes qui découchent sur une carte : ni EXT (« extérieurs, ceux-là ne suivent jamais »), ni « le matin seulement »
      (le chargement du matin ne part pas). 21/12/2026, 18 h 46 (Guillaume) : « les intérimaires peuvent également découcher » —
      ils comptent comme les autres dès qu'ils sont sur la carte d'un jour où l'équipe ne rentre pas. Carte à un seul groupe
      de liens : seuls les noms connus des fiches sont des personnes (sinon des véhicules). */
  const personnes = (carte, f) => carte.gens.filter((x) => !x.matin && !/^(EXT|Dem)/i.test(x.nom) && (carte.deuxGroupes || f[x.nom])).map((x) => x.nom);

  window.__extUlyssDecouchers = { lireDossier, nuitDeCarte, cartesDuPlanning, fiches, personnes, fenetre, html };

  // Pré-planification ouverte : sa lecture est oubliée (elle vient peut-être d'être modifiée).
  // 22/12/2026, 07 h 23 (Guillaume) : le calcul du bloc « Déplacements » du dashboard (ext-ulyss-depl-dash-v3 depuis la 1.8.211) est oublié
  // aussi, pour qu'une étape ajoutée (« 23>87 » = retour au dépôt) se voie tout de suite sur ce poste. Aussi après chaque
  // enregistrement fait dans la pré-planification (turbo:submit-end), sans attendre un changement de page.
  function oublierSiPreplanif() {
    const m = location.pathname.match(/^\/contracts\/(\d+)\/phases/); if (!m) return;
    const c = lire(CLE); if (c[m[1]]) { delete c[m[1]]; ecrire(CLE, c); }
    try { ['ext-ulyss-depl-dash-v2', 'ext-ulyss-depl-dash-v3'].forEach((k) => localStorage.removeItem(k)); } catch (e) {}
  }
  document.addEventListener('turbo:submit-end', oublierSiPreplanif);

  // ---------- Affichage au Planning (vue semaine) ----------
  const STYLE = 'ext-ulyss-decouchers-style';
  function poserStyle() {
    if (document.getElementById(STYLE)) return;
    const s = document.createElement('style'); s.id = STYLE;
    s.textContent = `.${CLASSE}{margin:6px 4px 2px;padding:6px 8px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#7f1d1d;font-size:11.5px;line-height:1.35}
      .${CLASSE} b{font-weight:700} .${CLASSE} .av{display:block;color:#92400e;margin-top:2px} .${CLASSE}.vide{background:#f8fafc;border-color:#e2e8f0;color:#94a3b8}`;
    document.head.appendChild(s);
  }
  let tour = 0;
  async function afficher() {
    if (!/^\/exploitation_requirements\/?$/.test(location.pathname)) return;
    const mien = ++tour;
    const { L1, D2 } = fenetre();
    const cartes = cartesDuPlanning(document).filter((c) => c.jour >= L1 && c.jour <= D2 && c.dossier);
    if (!cartes.length) { document.querySelectorAll('.' + CLASSE).forEach((e) => e.remove()); return; }
    const f = await fiches([...new Set(cartes.map((c) => c.jour))]);
    const dossiers = [...new Set(cartes.map((c) => c.dossier))], infos = {}; let k = 0;
    const ouv = async () => { while (k < dossiers.length) { const d = dossiers[k++]; try { infos[d] = await lireDossier(d); } catch (e) { infos[d] = null; } } };
    await Promise.all([ouv(), ouv(), ouv()]);
    if (mien !== tour) return;
    poserStyle();
    // Une note par colonne (jour × société) : la colonne est l'ancêtre commun des cartes de ce jour et de cette société.
    const parCol = new Map();
    cartes.forEach((c) => {
      const col = c.el.parentElement && c.el.closest('div.grid.grid-cols-3.col-span-3 > div') || c.el.parentElement; if (!col) return;
      const x = parCol.get(col) || { noms: new Set(), aVoir: new Set(), sansNom: new Set() }; parCol.set(col, x);
      const r = nuitDeCarte(infos[c.dossier], c.jour, c.compteur);
      if (!r || r.nuit === null) { if (infos[c.dossier] && infos[c.dossier].phases.some((p) => p.jours.some((j) => j.nuit))) x.aVoir.add(c.titre || c.dossier); return; }
      if (!r.nuit) return;
      const qui = personnes(c, f);
      if (qui.length) qui.forEach((n) => x.noms.add(n)); else x.sansNom.add(c.titre || c.dossier);
    });
    document.querySelectorAll('.' + CLASSE).forEach((e) => { if (!parCol.has(e.parentElement)) e.remove(); });
    parCol.forEach((x, col) => {
      let note = [...col.children].find((e) => e.classList && e.classList.contains(CLASSE));
      if (!x.noms.size && !x.aVoir.size && !x.sansNom.size) { if (note) note.remove(); return; }
      if (!note) { note = document.createElement('div'); note.className = CLASSE; }
      note.replaceChildren();
      if (x.noms.size) { const b = document.createElement('b'); b.textContent = '🌙 Découchent ce soir : '; note.append(b, [...x.noms].join(', ')); }
      if (x.sansNom.size) { const s = document.createElement('span'); s.className = 'av'; s.textContent = 'Découcher prévu, équipe à affecter : ' + [...x.sansNom].join(', '); note.append(s); }
      if (x.aVoir.size) { const s = document.createElement('span'); s.className = 'av'; s.textContent = '⚠ Étape du jour sans trajet ni adresse (pré-planification à vérifier) : ' + [...x.aVoir].join(', '); note.append(s); }
      note.title = 'Calculé par l\'extension Ulyss d\'après la dernière étape de chaque jour de la pré-planification (ni 87, ni L, ni GM = l\'équipe ne rentre pas). EXT non comptés.';
      if (col.lastElementChild !== note) col.appendChild(note);
    });
  }

  // ---------- Planning plein écran (/exploitation_requirements/fullscreen?access_token=…) ----------
  /* 22/12/2026, 14 h 21 (Guillaume) : « Cette page affiche les plannings, peux-tu appliquer la même chose que les plannings de
     base où tu as fait apparaître les découchers ». Relevé du 22/12 (lecture seule) : turbo-frame #fullscreen rechargé toutes
     les 30 s ; jours en `.col-span-3.grid.grid-cols-3` (colonnes FRA, LDL, BD) ; cartes `div.bg-white.rounded-8.overflow-hidden`
     SANS lien vers le dossier ni compteur « j/n » (page ouverte par un jeton, sans session). La pré-planification n'y est donc
     pas lisible : la nuit se lit sur le TRAJET de la carte, qu'Ulyss tire des étapes du jour (du premier au dernier lieu,
     vérifié le 21/12) — « 23>87 » ajouté en pré-planification donne « 23>87 » sur la carte. Même règle : trajet finissant ni
     dans le 87, ni à L, ni au GM / IMMO = l'équipe découche. Noms : dernier groupe de la carte, sans « matin seulement » ni
     EXT ; intérimaires comptés. Rien n'est lu ni écrit ailleurs que dans la page. */
  function afficherPleinEcran() {
    if (!/^\/exploitation_requirements\/fullscreen/.test(location.pathname)) return;
    poserStyle();
    const finCarte = (c) => {
      const ri = c.querySelector('.icon-route'); if (!ri) return '';
      let t = '', x = ri.nextSibling;
      while (x && !(x.nodeType === 1 && /icon-/.test(String(x.className || '')))) { if (x.nodeType === 3) t += x.textContent; x = x.nextSibling; }
      const fin = t.replace(/\s+/g, '').split(/[>+]/).pop().toUpperCase();
      return fin;
    };
    document.querySelectorAll('.col-span-3.grid.grid-cols-3').forEach((jour) => {
      [...jour.children].forEach((col) => {
        const noms = new Set(), sansNom = [];
        col.querySelectorAll('div.bg-white.rounded-8.overflow-hidden').forEach((c) => {
          if (!c.querySelector('.icon-route')) return;
          const fin = finCarte(c); if (!fin || chezNous(fin) || /^IMMO/.test(fin)) return;
          const groupes = [...c.querySelectorAll('.px-1 > div:not(.mb-1)')].filter((d) => d.querySelector(':scope > b'));
          const gens = groupes.length >= 2 ? [...groupes[groupes.length - 1].querySelectorAll(':scope > b')] : [];
          const qui = gens.filter((b) => !/text-card-blue/.test(b.className || '')).map((b) => b.textContent.replace(/^\s*-\s*/, '').replace(/[*]/g, '').trim()).filter((n) => n && !/^(EXT|Dem)/i.test(n));
          if (qui.length) qui.forEach((n) => noms.add(n)); else sansNom.push(propre((c.querySelector('.mb-1 b') || {}).textContent || '').replace(/\*/g, ''));
        });
        let note = [...col.children].find((e) => e.classList && e.classList.contains(CLASSE));
        if (!noms.size && !sansNom.length) { if (note) note.remove(); return; }
        if (!note) { note = document.createElement('div'); note.className = CLASSE; }
        note.replaceChildren();
        if (noms.size) { const b = document.createElement('b'); b.textContent = '🌙 Découchent ce soir : '; note.append(b, [...noms].join(', ')); }
        if (sansNom.length) { const sp = document.createElement('span'); sp.className = 'av'; sp.textContent = 'Découcher prévu, équipe à affecter : ' + sansNom.join(', '); note.append(sp); }
        if (col.lastElementChild !== note) col.appendChild(note);
      });
    });
  }
  let minuterie = null;
  const relancer = () => { clearTimeout(minuterie); minuterie = setTimeout(() => { afficher().catch(() => {}); try { afficherPleinEcran(); } catch (e) {} }, 600); };
  document.addEventListener('turbo:load', () => { oublierSiPreplanif(); relancer(); });
  document.addEventListener('turbo:frame-load', relancer);
  if (window.__extUlyssSurveiller) window.__extUlyssSurveiller(() => { if (/^\/exploitation_requirements\/?$/.test(location.pathname)) { const n = document.querySelectorAll('[id^="card_exploitation_requirement_"]').length; if (n !== relancer.n) { relancer.n = n; relancer(); } } else if (/^\/exploitation_requirements\/fullscreen/.test(location.pathname) && !document.querySelector('#fullscreen .' + CLASSE)) relancer(); });
  else new MutationObserver(() => { if (/^\/exploitation_requirements\/?$/.test(location.pathname)) { const n = document.querySelectorAll('[id^="card_exploitation_requirement_"]').length; if (n !== relancer.n) { relancer.n = n; relancer(); } } else if (/^\/exploitation_requirements\/fullscreen/.test(location.pathname) && !document.querySelector('#fullscreen .' + CLASSE)) relancer(); }).observe(document.documentElement, { childList: true, subtree: true });
  oublierSiPreplanif();
  relancer();
})();
