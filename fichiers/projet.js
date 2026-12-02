/*
 * Extension Ulyss — Gestion de projet des dossiers des clients professionnels (29/11/2026, demande de Guillaume).
 * Maquette validée : https://claude.ai/artifact/VUW4g2X1muv6dmmeXoR4kn (doc projet « gestion-projet-dossiers-pros.md »).
 *  - Onglet « Projet » ajouté à la fin des onglets du dossier, seulement si le client est un client Pro (lien /customer_companies/).
 *  - Sous-onglets : Cadrage · Rétro-planning · Suivi et alertes · Comptes rendus · Docs Projet · Besoins externes (vide : lu plus
 *    tard depuis Agora).
 *  - Rétro-planning en Gantt, sur les jours ouvrés : glisser une barre (Maj : toute l'étape), tirer un bord, cliquer dans le vide
 *    d'une ligne = nouvelle période de la MÊME étape (glisser = plusieurs jours), « + Nouvelle étape » par couloir, clic sur une
 *    barre ou un nom = détail. Les étapes qui dépendent d'une autre suivent en cascade.
 *  - Couloir Exploitation : chantiers LUS dans le Planning d'Ulyss (cartes du dossier, regroupées par phase). Ils ne se déplacent
 *    pas ici : un conflit s'affiche si une étape amont déborde.
 *  - Docs Projet : le fichier est déposé dans l'onglet Documents d'Ulyss (« Ajouter », type « Autre »), nommé
 *    « Projet - <catégorie> - <nom> » ; catégorie, étape liée et visibilité client sont gardées avec le projet.
 *  - Données du projet : ulyss-software.com/extension-ulyss/projet/ (un fichier par dossier, contrôle de version entre postes).
 * Relevé production 29/11/2026, lecture seule : barre .tab-tabs (formulaires GET, onglet actif = form.active) ; client Pro =
 * lien /customer_companies/<id>/contracts sur la fiche ; Documents : /contracts/<id>/documents/new (cadre add-document,
 * tag other|mission_note|parking_decree, fichier en envoi direct, contrôleur « upload ») ; Planning :
 * /exploitation_requirements?date=X&structures[]=N = 6 jours ouvrés d'une société, cartes card_exploitation_requirement_<er>
 * dans 6 colonnes alignées sur les en-têtes exploitation_day_header_AAAA-MM-JJ ; phase d'une carte dans /exploitation_requirements/<er>/edit.
 * Écritures dans Ulyss : seulement l'ajout d'un document, à la demande de l'utilisateur, relu après coup.
 */
(() => {
  'use strict';
  if (window.__extUlyssActif && !window.__extUlyssActif('projet')) return;
  const HOTES = /^(fraisseix\.staging\.unova\.fr|ulyss\.fr)$/;
  const essai = () => !!window.__extUlyssRdvEssai;
  if (window.top !== window || (!HOTES.test(location.hostname) && !essai())) return;

  const CHEMIN = /^\/contracts\/(\d+)(?:\/|$)/;
  const ID_ONGLET = 'ext-ulyss-onglet-projet', ID_HOTE = 'ext-ulyss-projet', ANCRE = 'projet';
  const COUL = {
    Commercial: { c: '#be185d', interne: true },
    Client: { c: '#7c3aed' },
    Administratif: { c: '#b45309', interne: true },
    Exploitation: { c: '#22693a' },
    'Sous-traitants': { c: '#0369a1' },
  };
  const ORDRE = ['Commercial', 'Client', 'Administratif', 'Exploitation', 'Sous-traitants'];
  const INI = { Commercial: 'CO', Client: 'CL', Administratif: 'AD', Exploitation: 'EX', 'Sous-traitants': 'ST' };
  const LIB = { fait: 'Fait', cours: 'En cours', retard: 'En retard', afaire: 'À faire', ulyss: 'Planning' };
  const CATS = ['Plan de déménagement', 'Comptes rendus', 'Autorisations', 'Client', 'Sous-traitants', 'Autres'];
  const STRUCTURES = { F: 1, L: 2, B: 3 };
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const JS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const LARG = 260;   // colonne des libellés du Gantt (px)

  const propre = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const idDossier = () => (location.pathname.match(CHEMIN) || [])[1] || '';

  // ---------------------------------------------------------------------------
  // Dates (jours ouvrés)
  // ---------------------------------------------------------------------------
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const isoDe = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const dateDe = (iso) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const ouvre = (d) => d.getDay() !== 0 && d.getDay() !== 6;
  const aujourdhui = () => isoDe(new Date());
  function versOuvre(iso, sens) { const d = dateDe(iso); if (!d) return iso; while (!ouvre(d)) d.setDate(d.getDate() + (sens || 1)); return isoDe(d); }
  function ajouterOuvres(iso, n) {
    const d = dateDe(versOuvre(iso, n < 0 ? -1 : 1)); let k = Math.abs(n); const s = n < 0 ? -1 : 1;
    while (k > 0) { d.setDate(d.getDate() + s); if (ouvre(d)) k--; }
    return isoDe(d);
  }
  function lundiDe(iso) { const d = dateDe(iso); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoDe(d); }
  function semaineIso(iso) { const d = dateDe(iso); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7)); const j = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - j) / 864e5 - 3 + ((j.getDay() + 6) % 7)) / 7); }
  const court = (iso) => { const d = dateDe(iso); return d ? d.getDate() + ' ' + MOIS[d.getMonth()] : ''; };
  const long = (iso) => { const d = dateDe(iso); return d ? JS[d.getDay()] + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()] : ''; };

  // Calendrier du Gantt : liste des jours ouvrés affichés. Reconstruit quand le cadrage ou les périodes débordent.
  let J = [], POS = {};
  function construireCal() {
    const c = P.cadrage; let deb = lundiDe(c.debut || aujourdhui()), fin = ajouterOuvres(c.cible || aujourdhui(), 15);
    const tous = P.etapes.concat(P.ulyss.etapes || []);
    tous.forEach((t) => (t.periodes || []).forEach((x) => { if (x.de < deb) deb = lundiDe(x.de); const f5 = ajouterOuvres(x.a, 5); if (f5 > fin) fin = f5; }));
    J = []; POS = {};
    const d = dateDe(deb), f = dateDe(fin);
    while (d <= f) { if (ouvre(d)) { POS[isoDe(d)] = J.length; J.push(isoDe(d)); } d.setDate(d.getDate() + 1); }
  }
  const NB = () => J.length;
  function idx(iso) { if (POS[iso] != null) return POS[iso]; const o = versOuvre(iso, 1); if (POS[o] != null) return POS[o]; return o < J[0] ? 0 : J.length - 1; }
  function idxAujourdhui() { const a = aujourdhui(); if (a < J[0]) return -0.5; if (a > J[J.length - 1]) return J.length; const o = versOuvre(a, 1); return POS[o] != null ? POS[o] + (o === a ? 0.5 : 0) : J.length; }
  const plage = (a, b) => { if (a === b) return long(J[a]); const da = dateDe(J[a]), db = dateDe(J[b]); return da.getMonth() === db.getMonth() ? da.getDate() + ' – ' + court(J[b]) : court(J[a]) + ' – ' + court(J[b]); };

  // ---------------------------------------------------------------------------
  // État du projet
  // ---------------------------------------------------------------------------
  let P = null;            // projet tel que gardé sur le serveur (dates ISO)
  let version = 0;         // version serveur
  let etapes = [];         // étapes en mémoire, périodes en index de jours ouvrés (P.etapes + chantiers Ulyss)
  let racine = null;       // shadow root
  let vue = 'retro-planning', sel = null, drag = null, vueClient = false, voirTraitees = false, crSel = null, catSel = 'Toutes';
  let compteur = 0, etatSauvegarde = '', minuteurSauvegarde = null, docsUlyss = null, lecturePlanning = null;
  const visibles = {}; ORDRE.forEach((c) => { visibles[c] = true; });
  const nouvelId = (p) => (p || 'e') + Date.now().toString(36) + (++compteur).toString(36);

  function chargerEtapes() {
    construireCal();
    const vers = (t, ulyss) => ({
      id: t.id, nom: t.nom, couloir: ulyss ? 'Exploitation' : (COUL[t.couloir] ? t.couloir : 'Client'), jalon: !!t.jalon && !ulyss,
      e: ulyss ? 'ulyss' : (t.e || 'afaire'), p: +t.p || 0, deps: (t.deps || []).slice(), avant: !!t.avant, ulyss: !!ulyss, info: t.info || '',
      periodes: (t.periodes || []).map((x) => ({ de: idx(x.de), a: idx(x.a) })).filter((x) => x.a >= x.de),
    });
    etapes = P.etapes.map((t) => vers(t, false)).concat((P.ulyss.etapes || []).map((t) => vers(t, true)));
    etapes.forEach((t) => { if (!t.periodes.length) t.periodes = [{ de: 0, a: 0 }]; normaliser(t); });
  }
  function versProjet() {
    P.etapes = etapes.filter((t) => !t.ulyss).map((t) => ({
      id: t.id, nom: t.nom, couloir: t.couloir, jalon: t.jalon, e: t.e, p: t.p, deps: t.deps, avant: t.avant,
      periodes: t.periodes.map((x) => ({ de: J[x.de], a: J[x.a] })),
    }));
  }
  function sync(t) { let d = 1e9, a = -1; t.periodes.forEach((x) => { if (x.de < d) d = x.de; if (x.a > a) a = x.a; }); t.de = d; t.a = a; }
  function normaliser(t) {
    const r = [];
    t.periodes.slice().sort((x, y) => x.de - y.de).forEach((x) => { const der = r[r.length - 1]; if (der && x.de <= der.a + 1) der.a = Math.max(der.a, x.a); else r.push({ de: x.de, a: x.a }); });
    t.periodes = r; sync(t);
  }
  const jours = (t) => t.periodes.reduce((s, x) => s + x.a - x.de + 1, 0);
  const periodesTexte = (t) => t.periodes.map((x) => plage(x.de, x.a)).join(' + ');
  const dureeTexte = (t) => { const n = jours(t); return n + ' jour' + (n > 1 ? 's' : '') + ' ouvré' + (n > 1 ? 's' : '') + (t.periodes.length > 1 ? ' en ' + t.periodes.length + ' périodes' : ''); };
  const trouve = (id) => etapes.find((t) => t.id === id) || null;
  function etatAffiche(t) { if (t.ulyss) return 'ulyss'; if (t.e === 'fait') return 'fait'; if (t.a < idxAujourdhui() - 0.5) return 'retard'; return t.e; }
  const conflits = (t) => t.deps.map(trouve).filter((p) => p && p.a >= t.de);
  function marge() { const C = idx(P.cadrage.cible); let fin = -1; etapes.forEach((t) => { if (t.avant && t.a > fin) fin = t.a; }); return fin < 0 ? null : C - (fin + 1); }
  function avancement() {
    let tot = 0, fait = 0, n = 0; const l = etapes.filter((t) => !t.ulyss);
    l.forEach((t) => { const d = jours(t); tot += d; fait += d * (t.e === 'fait' ? 100 : t.p) / 100; if (t.e === 'fait') n++; });
    return { pct: tot ? Math.round(fait / tot * 100) : 0, faites: n, total: l.length };
  }
  function decaler(id, n, vus) {
    vus = vus || {}; if (vus[id]) return; vus[id] = true;
    const t = trouve(id); if (!t || t.ulyss) return;
    n = Math.max(-t.de, Math.min(NB() - 1 - t.a, n));
    t.periodes.forEach((x) => { x.de += n; x.a += n; }); sync(t);
    etapes.forEach((s) => { if (s.deps.indexOf(id) >= 0 && !s.ulyss && s.de <= t.a) decaler(s.id, t.a + 1 - s.de, vus); });
  }
  function noter(texte) {
    P.journal = P.journal || [];
    P.journal.unshift({ q: new Date().toISOString(), qui: utilisateur(), t: String(texte).replace(/\.\.+/g, '.') });
    if (P.journal.length > 300) P.journal.length = 300;
  }

  // ---------------------------------------------------------------------------
  // Modèles de projet (offsets en jours ouvrés depuis la date cible, négatifs avant)
  // ---------------------------------------------------------------------------
  const MODELES = {
    'Transfert de bureaux': [
      ['visite', 'Visite technique', 'Commercial', -40, -39, {}],
      ['devis', 'Devis validé', 'Commercial', -36, -36, { jalon: 1, deps: ['visite'] }],
      ['lancement', 'Réunion de lancement', 'Commercial', -34, -34, { jalon: 1, deps: ['devis'] }],
      ['plan', 'Plan de déménagement validé', 'Client', -33, -26, { deps: ['lancement'], avant: 1 }],
      ['inventaire', 'Inventaire informatique', 'Client', -30, -23, { deps: ['lancement'] }],
      ['etiquetage', 'Étiquetage par les services', 'Client', -10, -3, { deps: ['plan'], avant: 1 }],
      ['dv', 'Déclaration de valeur, assurance', 'Administratif', -25, -21, { deps: ['devis'], avant: 1 }],
      ['stationnement', 'Demandes de stationnement (J-21)', 'Administratif', -23, -21, { deps: ['lancement'] }],
      ['arretes', 'Arrêtés reçus', 'Administratif', -8, -8, { jalon: 1, deps: ['stationnement'], avant: 1 }],
      ['cartons', 'Livraison des cartons (J-15)', 'Exploitation', -16, -15, { deps: ['plan'], avant: 1 }],
      ['reserves', 'Levée des réserves', 'Exploitation', 3, 5, {}],
      ['mobilier', 'Livraison du mobilier neuf', 'Sous-traitants', -2, -2, { jalon: 1, avant: 1 }],
      ['reseau', 'Coupure et remise du réseau', 'Sous-traitants', -1, 1, {}],
    ],
    Archives: [
      ['visite', 'Visite technique', 'Commercial', -30, -30, {}],
      ['devis', 'Devis validé', 'Commercial', -26, -26, { jalon: 1, deps: ['visite'] }],
      ['inventaire', 'Inventaire des archives (mètres linéaires)', 'Client', -24, -15, { deps: ['devis'], avant: 1 }],
      ['tri', 'Tri et élimination', 'Client', -14, -6, { deps: ['inventaire'], avant: 1 }],
      ['stationnement', 'Demandes de stationnement (J-21)', 'Administratif', -23, -21, { deps: ['devis'] }],
      ['arretes', 'Arrêtés reçus', 'Administratif', -6, -6, { jalon: 1, deps: ['stationnement'], avant: 1 }],
      ['cartons', 'Livraison des conteneurs (J-15)', 'Exploitation', -16, -15, { deps: ['devis'], avant: 1 }],
      ['rayonnages', 'Rayonnages à l\'arrivée', 'Sous-traitants', -3, -2, { avant: 1 }],
    ],
    'Site industriel': [
      ['visite', 'Visite technique et relevé des machines', 'Commercial', -45, -44, {}],
      ['devis', 'Devis validé', 'Commercial', -40, -40, { jalon: 1, deps: ['visite'] }],
      ['lancement', 'Réunion de lancement', 'Commercial', -38, -38, { jalon: 1, deps: ['devis'] }],
      ['plan', 'Plan d\'implantation validé', 'Client', -36, -25, { deps: ['lancement'], avant: 1 }],
      ['consignation', 'Consignation et vidange des machines', 'Client', -3, -1, { deps: ['plan'], avant: 1 }],
      ['plan-prev', 'Plan de prévention', 'Administratif', -20, -15, { deps: ['lancement'], avant: 1 }],
      ['levage', 'Réservation du levage (grue, chariot)', 'Sous-traitants', -25, -20, { deps: ['plan'], avant: 1 }],
      ['raccord', 'Raccordements et remise en route', 'Sous-traitants', 1, 4, {}],
    ],
    'Déménagement par vagues': [
      ['visite', 'Visite technique', 'Commercial', -40, -39, {}],
      ['devis', 'Devis validé', 'Commercial', -36, -36, { jalon: 1, deps: ['visite'] }],
      ['lancement', 'Réunion de lancement', 'Commercial', -34, -34, { jalon: 1, deps: ['devis'] }],
      ['plan', 'Plan des vagues validé', 'Client', -33, -24, { deps: ['lancement'], avant: 1 }],
      ['etiquetage', 'Étiquetage par vague', 'Client', -10, -3, { deps: ['plan'], avant: 1 }],
      ['stationnement', 'Demandes de stationnement (J-21)', 'Administratif', -23, -21, { deps: ['lancement'] }],
      ['arretes', 'Arrêtés reçus', 'Administratif', -8, -8, { jalon: 1, deps: ['stationnement'], avant: 1 }],
      ['cartons', 'Livraison des cartons (J-15)', 'Exploitation', -16, -15, { deps: ['plan'], avant: 1 }],
      ['bilan', 'Point d\'étape après chaque vague', 'Commercial', 2, 2, { jalon: 1 }],
    ],
    'Projet vide': [],
  };
  function projetNeuf(numero, cible, debut, modele, objectif) {
    const base = 'm' + Date.now().toString(36) + '-';
    const l = (MODELES[modele] || []).map(([k, nom, couloir, d, a, o]) => ({
      id: base + k, nom, couloir, jalon: !!o.jalon, e: 'afaire', p: 0, avant: !!o.avant, deps: (o.deps || []).map((x) => base + x),
      periodes: [{ de: ajouterOuvres(cible, d), a: ajouterOuvres(cible, a) }],
    }));
    return {
      v: 1, numero, cree: new Date().toISOString(),
      cadrage: { objectif: objectif || '', cible, debut, modele, contraintes: [], interlocuteurs: [], risques: [] },
      etapes: l, ulyss: { lu: '', etapes: [], cartes: {}, titres: {} }, traitees: {}, crs: [], docs: {},
      partage: { actif: false }, journal: [{ q: new Date().toISOString(), qui: utilisateur(), t: 'Projet créé' + (l.length ? ' depuis le modèle « ' + modele + ' » (' + l.length + ' étapes calées à rebours depuis la date cible).' : '.') }],
    };
  }

  // ---------------------------------------------------------------------------
  // Échanges avec l'extension et le serveur
  // ---------------------------------------------------------------------------
  const EXT = (() => { try { return typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id ? chrome.runtime : null; } catch (e) { return null; } })();
  function demander(msg) {
    if (window.__extUlyssRdvEssai) return window.__extUlyssRdvEssai(msg);
    return new Promise((ok) => {
      try { EXT.sendMessage(msg, (r) => { void chrome.runtime.lastError; ok(r || { ok: false, motif: "l'extension ne répond pas (recharger la page)" }); }); }
      catch (e) { ok({ ok: false, motif: "l'extension a été mise à jour : recharger la page" }); }
    });
  }
  async function serveur(donnees) {
    const r = await demander({ type: 'gc-rdv', cible: 'projet', donnees: { instance: location.hostname, ...donnees } });
    if (!r || !r.ok) throw new Error(r && r.motif === 'code' ? 'code d\'accès de l\'extension jamais saisi sur ce poste' : (r && r.motif) || 'pas de réponse de l\'extension');
    if (!r.corps) throw new Error('réponse illisible (code ' + r.statut + ') : le dossier « projet » est-il déposé sur le serveur ?');
    if (r.statut === 409) { const e = new Error('conflit'); e.conflit = r.corps; throw e; }
    if (!r.corps.ok) throw new Error(r.corps.erreur || 'refusé');
    return r.corps;
  }
  function utilisateur() {
    const d = [...document.querySelectorAll('.dropdown')].find((x) => /déconnexion/i.test(x.textContent));
    const a = d && d.querySelector(':scope > a, :scope > button');
    return a ? propre(a.textContent) : '';
  }
  function numeroDossier() { return (propre(document.body.textContent).match(/\b(?:DGT[CD][A-Z]|GMC[A-Z]|SLC[A-Z])\d{4}-\d{3}(?:_\d+)?/) || [''])[0]; }
  function structureDuDossier(numero) { const m = String(numero).match(/^(?:DGT[CD]|GMC|SLC)([A-Z])/); return m ? STRUCTURES[m[1]] || null : null; }

  function sauverPlusTard() {
    etatSauvegarde = 'attente'; afficherSauvegarde();
    clearTimeout(minuteurSauvegarde); minuteurSauvegarde = setTimeout(sauver, 700);
  }
  async function sauver() {
    clearTimeout(minuteurSauvegarde);
    versProjet();
    etatSauvegarde = 'encours'; afficherSauvegarde();
    try {
      const r = await serveur({ action: 'ecrire', dossier: idDossier(), projet: P, version, qui: utilisateur() });
      version = r.version; etatSauvegarde = 'ok';
    } catch (e) {
      if (e.conflit) {
        P = e.conflit.projet; version = e.conflit.version; completer(); chargerEtapes();
        etatSauvegarde = 'ok'; toast('Le projet venait d\'être modifié' + (e.conflit.qui ? ' par ' + e.conflit.qui : ' sur un autre poste') + ' : rechargé. Refaites votre dernier changement.');
        tout();
      } else { etatSauvegarde = 'erreur:' + e.message; }
    }
    afficherSauvegarde();
  }
  function completer() {
    P.cadrage = Object.assign({ objectif: '', cible: aujourdhui(), debut: aujourdhui(), modele: '', contraintes: [], interlocuteurs: [], risques: [] }, P.cadrage || {});
    P.etapes = P.etapes || []; P.ulyss = Object.assign({ lu: '', etapes: [], cartes: {}, titres: {} }, P.ulyss || {});
    P.traitees = P.traitees || {}; P.crs = P.crs || []; P.docs = P.docs || {}; P.partage = P.partage || { actif: false }; P.journal = P.journal || [];
  }
  // Après chaque changement : sauvegarde différée + rendu
  function change(texte) { if (texte) noter(texte); sauverPlusTard(); tout(); }

  // ---------------------------------------------------------------------------
  // Lectures dans Ulyss (lecture seule)
  // ---------------------------------------------------------------------------
  async function pageUlyss(url, cadre) {
    const r = await fetch(url, { credentials: 'same-origin', headers: cadre ? { Accept: 'text/html', 'Turbo-Frame': cadre } : { Accept: 'text/html' } });
    if (r.redirected && /sign_in|login/.test(r.url)) throw new Error('session Ulyss expirée');
    if (!r.ok) throw new Error('Ulyss a répondu ' + r.status + ' (' + url.split('?')[0] + ')');
    return new DOMParser().parseFromString(await r.text(), 'text/html');
  }
  async function estClientPro(id) {
    if (document.querySelector('a[href^="/customer_companies/"]')) return true;
    if (document.querySelector('a[href^="/customers/"]') && /^\/contracts\/\d+\/?$/.test(location.pathname)) return false;
    const k = 'ext-ulyss-projet-pro-' + id; try { const v = sessionStorage.getItem(k); if (v) return v === '1'; } catch (e) {}
    const d = await pageUlyss('/contracts/' + id);
    const pro = !!d.querySelector('a[href^="/customer_companies/"]');
    try { sessionStorage.setItem(k, pro ? '1' : '0'); } catch (e) {}
    return pro;
  }
  // Chantiers du dossier au Planning : pages de 6 jours ouvrés de la société du dossier, sur la fenêtre du Gantt.
  async function lirePlanning() {
    if (lecturePlanning) return;
    const id = idDossier(), s = structureDuDossier(P.numero || numeroDossier());
    if (!s) { toast('Société du dossier inconnue : planning non lu.'); return; }
    // Lecture à partir d'une semaine avant aujourd'hui jusqu'à la fin du Gantt ; les jours passés déjà lus sont gardés :
    // on ne relit pas tout le Planning d'Ulyss à chaque fois (une page = 6 jours ouvrés, ~5 s).
    const U0 = P.ulyss; U0.jours = U0.jours || {};
    const a = aujourdhui(), depuis = ajouterOuvres(a, -5);
    let d = depuis > J[0] ? depuis : J[0]; const fin = J[J.length - 1];
    d = versOuvre(d, 1); const debutLecture = d;
    const pages = Math.max(1, Math.ceil(J.filter((x) => x >= d).length / 6));
    lecturePlanning = { page: 0, pages }; tout();
    const lues = {};   // date → [er…] pour les jours lus maintenant
    try {
      for (let k = 0; k < 16 && d <= fin; k++) {
        lecturePlanning.page = k + 1; afficherLecture();
        const doc = await pageUlyss('/exploitation_requirements?date=' + d + '&structures%5B%5D=' + s);
        const tetes = [...doc.querySelectorAll('[id^="exploitation_day_header_"]')].map((x) => x.id.slice(-10));
        if (!tetes.length) break;
        doc.querySelectorAll('[id^="card_exploitation_requirement_"]').forEach((c) => {
          if (!c.querySelector('a[href="/contracts/' + id + '"]')) return;
          let col = c; while (col && col.parentElement && !(col.parentElement.className || '').toString().includes('grid-cols-6')) col = col.parentElement;
          if (!col || !col.parentElement) return;
          const colonnes = [...col.parentElement.children].filter((x) => !/\babsolute\b/.test(x.className || ''));
          const i = colonnes.indexOf(col);
          if (i >= 0 && tetes[i]) (lues[tetes[i]] = lues[tetes[i]] || []).push(c.id.replace(/\D+/g, ''));
        });
        tetes.forEach((x) => { lues[x] = lues[x] || []; });
        d = ajouterOuvres(tetes[tetes.length - 1], 1);
      }
      Object.keys(U0.jours).forEach((x) => { if (x >= debutLecture && x <= fin) delete U0.jours[x]; });
      Object.keys(lues).forEach((x) => { if (lues[x].length) U0.jours[x] = lues[x]; });
      const cartes = [];   // [er, date]
      Object.keys(U0.jours).sort().forEach((x) => U0.jours[x].forEach((er) => cartes.push([er, x])));
      // Phase de chaque carte (une lecture par carte jamais vue), puis titre de chaque phase
      const U = P.ulyss;
      for (const [er] of cartes) {
        if (U.cartes[er]) continue;
        const h = await pageUlyss('/exploitation_requirements/' + er + '/edit');
        const m = h.documentElement.innerHTML.match(new RegExp('/contracts/' + id + '/phases/(\\d+)'));
        U.cartes[er] = m ? m[1] : '0';
      }
      for (const ph of new Set(cartes.map(([er]) => U.cartes[er]))) {
        if (U.titres[ph] || ph === '0') continue;
        const h = await pageUlyss('/contracts/' + id + '/phases/' + ph);
        const t = h.querySelector('#phase-title');
        U.titres[ph] = t ? propre(t.firstChild && t.firstChild.nodeType === 3 ? t.firstChild.textContent : t.textContent).slice(0, 80) : 'Phase';
      }
      const parPhase = {};
      cartes.forEach(([er, jour]) => { const ph = U.cartes[er] || '0'; (parPhase[ph] = parPhase[ph] || new Set()).add(jour); });
      const avant = JSON.stringify(U.etapes.map((x) => [x.id, x.periodes]));
      U.etapes = Object.keys(parPhase).map((ph) => {
        const js = [...parPhase[ph]].sort(), per = [];
        js.forEach((j) => { const der = per[per.length - 1]; if (der && ajouterOuvres(der.a, 1) === j) der.a = j; else per.push({ de: j, a: j }); });
        return { id: 'ph' + ph, nom: ph === '0' ? 'Chantier au planning' : U.titres[ph], periodes: per, info: 'Lu dans le Planning d\'Ulyss' };
      });
      U.lu = new Date().toISOString();
      const nouveau = JSON.stringify(U.etapes.map((x) => [x.id, x.periodes]));
      versProjet(); chargerEtapes();
      lecturePlanning = null;
      change(avant !== nouveau ? 'Planning d\'Ulyss relu : ' + (U.etapes.length ? U.etapes.map((x) => x.nom + ' (' + x.periodes.length + ' période' + (x.periodes.length > 1 ? 's' : '') + ')').join(', ') : 'aucun chantier sur la période') + '.' : '');
      toast(cartes.length ? cartes.length + ' jour' + (cartes.length > 1 ? 's' : '') + ' de chantier lu' + (cartes.length > 1 ? 's' : '') + ' dans le Planning' : 'Aucun chantier de ce dossier au Planning sur la période');
    } catch (e) {
      lecturePlanning = null; tout(); toast('Lecture du Planning interrompue : ' + e.message);
    }
  }

  // Docs Projet : liste de l'onglet Documents d'Ulyss (toutes ses pages)
  async function lireDocsUlyss() {
    const id = idDossier(), l = [];
    for (let pg = 1; pg <= 6; pg++) {
      const d = await pageUlyss('/contracts/' + id + '/documents' + (pg > 1 ? '?page=' + pg : ''));
      d.querySelectorAll('tbody tr').forEach((tr) => {
        const td = tr.querySelectorAll('td'); if (td.length < 4) return;
        const ed = tr.querySelector('a[href*="/documents/"][href$="/edit"]'); const doc = ed ? (ed.getAttribute('href').match(/documents\/(\d+)\/edit/) || [])[1] : '';
        const lien = tr.querySelector('a[href*="/rails/active_storage/"]');
        if (!doc) return;
        l.push({ doc, date: propre(td[0].textContent), qui: propre(td[1].textContent), type: propre(td[2].textContent), fichier: lien ? propre(lien.textContent) || propre(td[3].textContent) : propre(td[3].textContent), url: lien ? lien.getAttribute('href') : '' });
      });
      if (![...d.querySelectorAll('a[href*="documents?page=' + (pg + 1) + '"]')].length) break;
    }
    return l;
  }
  // Dépôt dans Ulyss : formulaire « Ajouter » (type Autre), envoi direct par le contrôleur « upload » d'Ulyss, puis relecture.
  async function deposerDansUlyss(fichier, nom) {
    const id = idDossier();
    const avant = (await lireDocsUlyss()).map((x) => x.doc);
    const r = await fetch('/contracts/' + id + '/documents/new', { credentials: 'same-origin', headers: { Accept: 'text/html', 'Turbo-Frame': 'add-document' } });
    if (!r.ok) throw new Error('formulaire d\'ajout introuvable (' + r.status + ')');
    const html = (await r.text()).replace(/<\/?turbo-frame[^>]*>/g, '');
    const boite = document.createElement('div');
    boite.setAttribute('aria-hidden', 'true'); boite.style.cssText = 'position:fixed;left:-10000px;top:0;width:600px;height:10px;overflow:hidden';
    boite.innerHTML = html; document.body.appendChild(boite);
    try {
      const form = boite.querySelector('form[enctype="multipart/form-data"]');
      const entree = form && form.querySelector('input[type=file]');
      if (!form || !entree) throw new Error('formulaire d\'ajout illisible');
      const type = form.querySelector('select[name$="[tag]"]');
      if (type) { if (![...type.options].some((o) => o.value === 'other')) throw new Error('type « Autre » absent'); type.value = 'other'; }
      const nomChamp = entree.name;
      const f = new File([fichier], nom, { type: fichier.type || 'application/pdf' });
      await new Promise((ok) => setTimeout(ok, 1500));   // laisser le contrôleur « upload » d'Ulyss se brancher
      const dt = new DataTransfer(); dt.items.add(f); entree.files = dt.files;
      entree.dispatchEvent(new Event('change', { bubbles: true }));
      let ref = '';
      for (let k = 0; k < 60 && !ref; k++) {
        await new Promise((ok) => setTimeout(ok, 500));
        const h = [...form.querySelectorAll('input[type=hidden]')].find((x) => x.name === nomChamp && x.value);
        if (h) ref = h.value;
      }
      if (!ref) throw new Error('envoi du fichier non confirmé par Ulyss (pas de référence signée)');
      const fd = new FormData(form); fd.delete(nomChamp); fd.append(nomChamp, ref);
      if (type) fd.set(type.name, 'other');
      const env = await fetch(form.action, { method: 'POST', body: fd, credentials: 'same-origin', headers: { Accept: 'text/vnd.turbo-stream.html, text/html' } });
      if (!env.ok && env.status !== 302) throw new Error('Ulyss a répondu ' + env.status);
    } finally { boite.remove(); }
    // Relecture : un document nouveau, de type Autre, portant ce nom de fichier
    const apres = await lireDocsUlyss();
    const n = apres.find((x) => avant.indexOf(x.doc) < 0 && (x.fichier === nom || x.fichier.indexOf(nom.replace(/\.[^.]+$/, '')) === 0));
    if (!n) throw new Error('le document n\'apparaît pas dans l\'onglet Documents à la relecture : rien n\'est confirmé');
    docsUlyss = apres;
    return n;
  }

  // ---------------------------------------------------------------------------
  // Alertes calculées
  // ---------------------------------------------------------------------------
  function alertes() {
    const r = [], A = idxAujourdhui();
    etapes.forEach((t) => {
      if (etatAffiche(t) === 'retard') r.push({ id: 'retard-' + t.id, niv: 'fort', titre: t.nom + ' en retard', texte: 'Prévue jusqu\'au ' + long(J[t.a]) + ', avancement ' + t.p + ' %. Couloir ' + t.couloir + '.', tache: t.id });
      conflits(t).forEach((p) => r.push({ id: 'conflit-' + t.id + '-' + p.id, niv: 'fort', titre: (t.ulyss ? 'Conflit avec le Planning : ' : 'Enchaînement impossible : ') + t.nom, texte: p.nom + ' finit le ' + long(J[p.a]) + ', après le début prévu le ' + long(J[t.de]) + '.' + (t.ulyss ? ' À trancher : décaler le chantier dans Ulyss ou avancer l\'étape amont.' : ''), tache: t.id }));
      if (t.e !== 'fait' && !t.ulyss && t.a >= A - 0.5 && t.a <= A + 3) r.push({ id: 'proche-' + t.id, niv: 'moyen', titre: 'Échéance proche : ' + t.nom, texte: 'À terminer ' + (t.a <= A ? 'aujourd\'hui, ' + long(J[t.a]) : 'avant le ' + long(J[t.a])) + '.', tache: t.id });
      if (t.e === 'afaire' && !t.ulyss && t.de < A - 0.5 && t.a >= A - 0.5) r.push({ id: 'pasdemarre-' + t.id, niv: 'moyen', titre: 'Pas encore commencée : ' + t.nom, texte: 'Devait démarrer le ' + long(J[t.de]) + '.', tache: t.id });
    });
    const m = marge();
    if (m !== null && m <= 0) r.push({ id: 'marge', niv: 'fort', titre: 'Marge consommée', texte: 'Les étapes à finir avant la date cible débordent de ' + (1 - m) + ' jour' + (1 - m > 1 ? 's' : '') + '.' });
    else if (m !== null && m <= 2) r.push({ id: 'marge', niv: 'moyen', titre: 'Marge réduite : ' + m + ' jour' + (m > 1 ? 's' : ''), texte: 'Dernière étape à finir avant la date cible : le ' + long(J[idx(P.cadrage.cible) - m - 1]) + '.' });
    if (!P.ulyss.lu) r.push({ id: 'planning-jamais', niv: 'info', titre: 'Planning d\'Ulyss pas encore lu', texte: 'Le couloir Exploitation se remplit en lisant les chantiers de ce dossier au Planning (bouton « Relire le planning »).' });
    r.forEach((x) => { x.texte = x.texte.replace(/\.\.+/g, '.'); });
    const ordre = { fort: 0, moyen: 1, info: 2 }; r.sort((a, b) => ordre[a.niv] - ordre[b.niv]);
    return r;
  }

  // ---------------------------------------------------------------------------
  // Onglet dans la fiche dossier
  // ---------------------------------------------------------------------------
  let pose = '';
  async function poserOnglet() {
    const id = idDossier(), barre = document.querySelector('.tab-tabs');
    if (!id || !barre || document.getElementById(ID_ONGLET) || pose === id + location.pathname) return;
    pose = id + location.pathname;
    let pro = false; try { pro = await estClientPro(id); } catch (e) { pro = false; }
    if (!pro || document.getElementById(ID_ONGLET) || idDossier() !== id) return;
    const f = document.createElement('form'); f.id = ID_ONGLET; f.className = ''; f.setAttribute('onsubmit', 'return false');
    f.innerHTML = '<button type="button"><span>Projet</span></button>';
    f.querySelector('button').addEventListener('click', (e) => { e.preventDefault(); if (location.hash !== '#' + ANCRE) history.replaceState(null, '', location.pathname + location.search + '#' + ANCRE); activer(); });
    barre.appendChild(f);
    if (location.hash === '#' + ANCRE) activer();
  }
  async function activer() {
    const barre = document.querySelector('.tab-tabs'); if (!barre) return;
    [...barre.children].forEach((x) => x.classList.toggle('active', x.id === ID_ONGLET));
    const contenu = barre.nextElementSibling && barre.nextElementSibling.id !== ID_HOTE ? barre.nextElementSibling : null;
    if (contenu) contenu.style.display = 'none';
    let hote = document.getElementById(ID_HOTE);
    if (!hote) { hote = document.createElement('div'); hote.id = ID_HOTE; barre.insertAdjacentElement('afterend', hote); racine = hote.attachShadow({ mode: 'open' }); brancherRacine(); }
    racine.innerHTML = '<style>' + CSS + '</style><div class="xp"><div class="charge">Chargement du projet…</div></div>';
    try {
      const r = await serveur({ action: 'lire', dossier: idDossier() });
      version = r.version || 0;
      if (r.projet) { P = r.projet; completer(); chargerEtapes(); tout(); if (!P.ulyss.lu || Date.now() - new Date(P.ulyss.lu) > 864e5) lirePlanning(); }
      else ecranCreation();
    } catch (e) { racine.querySelector('.xp').innerHTML = '<div class="carte erreur"><strong>Projet illisible.</strong> ' + esc(e.message) + '</div>'; }
  }

  // ---------------------------------------------------------------------------
  // Rendu
  // ---------------------------------------------------------------------------
  const $ = (s) => racine.querySelector(s);
  const $$ = (s) => [...racine.querySelectorAll(s)];
  function ecranCreation() {
    const num = numeroDossier(), a = aujourdhui();
    squelette(); racine.querySelector('.tete').innerHTML = '';
    racine.querySelector('.corps').innerHTML = '<div class="carte creation"><h2>Gestion de projet</h2><p class="discret">Dossier ' + esc(num) + '. Le projet se cale à rebours depuis la date cible ; tout se modifie ensuite à la main.</p>' +
      '<form id="f-creer"><div class="g2"><label class="champ"><span>Date cible</span><input type="date" id="c-cible" required value="' + ajouterOuvres(a, 40) + '"></label>' +
      '<label class="champ"><span>Début du projet</span><input type="date" id="c-debut" required value="' + a + '"></label></div>' +
      '<div class="champ"><span>Modèle</span><div class="modeles">' + Object.keys(MODELES).map((m, i) => '<label class="choix"><input type="radio" name="modele" value="' + esc(m) + '"' + (i === 0 ? ' checked' : '') + '> ' + esc(m) + ' <small>' + (MODELES[m].length ? MODELES[m].length + ' étapes' : 'aucune étape') + '</small></label>').join('') + '</div></div>' +
      '<label class="champ"><span>Objectif</span><textarea id="c-objectif" placeholder="Ex. : siège opérationnel à la nouvelle adresse, postes et réseau en service, sans interruption de l\'accueil"></textarea></label>' +
      '<div class="pied"><button class="btn prim" type="submit">Créer le projet</button></div></form></div>';
    $('#f-creer').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const cible = versOuvre($('#c-cible').value, 1), debut = $('#c-debut').value, modele = (racine.querySelector('input[name=modele]:checked') || {}).value || 'Projet vide';
      if (!cible || !debut) return;
      P = projetNeuf(num, cible, debut, modele, propre($('#c-objectif').value)); completer();
      try { const r = await serveur({ action: 'ecrire', dossier: idDossier(), projet: P, version, qui: utilisateur() }); version = r.version; }
      catch (e) { toast('Projet non enregistré : ' + e.message); return; }
      chargerEtapes(); vue = 'retro-planning'; tout(); lirePlanning();
    });
  }
  function squelette() {
    if (racine.querySelector('.corps')) return;
    racine.querySelector('.xp').innerHTML = '<div class="tete"></div><div class="corps"></div><aside class="panneau" id="panneau" aria-hidden="true"></aside><div id="bulle"></div><div class="toast" id="toast" role="status"></div><div class="voile" id="voile"></div>';
  }
  function tout() {
    if (!racine || !P) return;
    const al = alertes().filter((a) => !P.traitees[a.id] && a.niv !== 'info').length;
    squelette();
    racine.querySelector('.tete').innerHTML = '<div class="onglets" role="tablist">' +
      [['cadrage', 'Cadrage'], ['retro-planning', 'Rétro-planning'], ['suivi', 'Suivi et alertes'], ['comptes-rendus', 'Comptes rendus'], ['docs', 'Docs Projet'], ['besoins', 'Besoins externes']]
        .map(([k, l]) => '<button type="button" role="tab" data-vue="' + k + '" class="' + (vue === k ? 'on' : '') + '">' + l + (k === 'suivi' && al ? ' <span class="compte">' + al + '</span>' : '') + '</button>').join('') +
      '</div><div class="etat-sauve" id="sauve"></div>';
    racine.querySelector('.corps').innerHTML = rendreVue();
    if (vue !== 'retro-planning' || !sel) { const p = racine.getElementById('panneau'); p.classList.remove('ouvert'); p.setAttribute('aria-hidden', 'true'); }
    afficherSauvegarde();
    if (vue === 'retro-planning') { rendreGantt(); brancherGantt(); }
    if (vue === 'docs') rendreDocs();
    if (sel && vue === 'retro-planning') ouvrirPanneau(sel, true);
  }
  function afficherSauvegarde() {
    const s = racine && racine.getElementById('sauve'); if (!s) return;
    s.className = 'etat-sauve ' + (etatSauvegarde.indexOf('erreur') === 0 ? 'ko' : '');
    s.textContent = etatSauvegarde === 'attente' || etatSauvegarde === 'encours' ? 'Enregistrement…' : etatSauvegarde === 'ok' ? 'Enregistré' : etatSauvegarde.indexOf('erreur') === 0 ? 'Non enregistré : ' + etatSauvegarde.slice(7) : '';
  }
  function afficherLecture() { const b = racine && racine.getElementById('lecture'); if (b && lecturePlanning) b.textContent = 'Lecture du Planning… ' + lecturePlanning.page + ' / ' + lecturePlanning.pages; }
  function rendreVue() {
    if (vue === 'cadrage') return vueCadrage();
    if (vue === 'suivi') return vueSuivi();
    if (vue === 'comptes-rendus') return vueCR();
    if (vue === 'docs') return '<div class="carte"><div class="entete"><h2>Docs Projet</h2><button class="btn prim petit" type="button" id="b-doc">+ Ajouter un document</button></div><div class="cats" id="cats"></div><div id="docs"><p class="discret">Lecture de l\'onglet Documents…</p></div><p class="note">Chaque document ajouté ici est déposé dans l\'onglet <strong>Documents</strong> du dossier Ulyss (type « Autre »), nommé « Projet - catégorie - nom ». PDF et images seulement (ce qu\'accepte Ulyss).</p></div>';
    if (vue === 'besoins') return '<div class="carte"><h2>Besoins externes</h2><p class="discret">Lus depuis Agora, en lecture seule</p><div class="vide"><strong>Rien à afficher pour l\'instant</strong>Cet onglet se remplira avec les besoins lus dans Agora. La liaison n\'est pas encore faite.</div></div>';
    return vueRetro();
  }
  function vueRetro() {
    const av = avancement(), m = marge(), C = idx(P.cadrage.cible), A = idxAujourdhui();
    const jRest = Math.round((dateDe(P.cadrage.cible) - dateDe(aujourdhui())) / 864e5);
    const al = alertes().filter((a) => !P.traitees[a.id]).slice(0, 4);
    const pro = etapes.filter((t) => t.e !== 'fait' && !t.ulyss && t.a >= A - 5).sort((a, b) => a.a - b.a).slice(0, 3);
    return '<div class="carte" id="carte-gantt"><div class="entete"><h2>Rétro-planning depuis la date cible</h2><div class="rang">' +
      (lecturePlanning ? '<span class="pill p-cours" id="lecture">Lecture du Planning… ' + lecturePlanning.page + ' / ' + lecturePlanning.pages + '</span>' : '<button type="button" class="btn petit" id="b-planning" title="Lit les chantiers de ce dossier dans le Planning d\'Ulyss">Relire le planning</button><span class="discret">' + (P.ulyss.lu ? 'lu le ' + long(isoDe(new Date(P.ulyss.lu))) + ' à ' + new Date(P.ulyss.lu).toTimeString().slice(0, 5) : 'jamais lu') + '</span>') +
      '<span class="bascule"><button class="inter" id="b-vue-client" role="switch" aria-checked="' + vueClient + '" aria-label="Voir comme le client"></button>Voir comme le client</span></div></div>' +
      '<div class="filtres">' + ORDRE.map((c) => { const cache = vueClient && COUL[c].interne; return '<button type="button" class="chip" data-couloir="' + esc(c) + '" aria-pressed="' + (visibles[c] && !cache) + '"' + (cache ? ' disabled' : '') + '><i style="background:' + COUL[c].c + '"></i>' + esc(c) + '</button>'; }).join('') + '</div>' +
      (vueClient ? '<div class="bandeau-client">Aperçu de ce que verrait le client : couloirs Client, Exploitation et Sous-traitants. Les couloirs internes sont masqués. (Le lien client viendra avec le portail.)</div>' : '') +
      '<p class="note">Glisser une barre pour la déplacer (Maj + glisser : toute l\'étape) · tirer un bord pour changer sa durée · <strong>cliquer dans le vide de la ligne d\'une étape pour lui ajouter une période d\'un jour, ou y glisser pour plusieurs jours</strong> · glisser dans « + Nouvelle étape » pour créer une étape · cliquer sur une barre ou un nom pour le détail.</p>' +
      '<div class="gantt-zone"><div class="gantt" id="gantt" style="min-width:' + (LARG + NB() * 17) + 'px"></div></div>' +
      '<div class="legende"><span><i class="lg" style="background:#1d4fd7"></i>Fait</span><span><i class="lg" style="background:#c9d3f5"></i>À faire</span><span><i class="lg" style="background:#e8f4ec;border:1px dashed #22693a"></i>Lu dans le Planning</span><span><i class="lg" style="box-shadow:0 0 0 2px #f4b4a6;background:#c9d3f5"></i>En retard</span><span><i class="lg" style="box-shadow:0 0 0 2px #b42318;background:#c9d3f5"></i>Conflit</span></div></div>' +
      '<div class="tuiles"><div class="tuile"><div class="discret">Avancement</div><div class="val">' + av.pct + ' %</div><div class="jauge"><i style="width:' + av.pct + '%"></i></div><div class="discret">' + av.faites + ' étape' + (av.faites > 1 ? 's' : '') + ' faite' + (av.faites > 1 ? 's' : '') + ' sur ' + av.total + '</div></div>' +
      '<div class="tuile"><div class="discret">Date cible</div><div class="val">' + (jRest >= 0 ? 'J-' + jRest : 'J+' + (-jRest)) + '</div><div class="discret">' + long(P.cadrage.cible) + ' ' + P.cadrage.cible.slice(0, 4) + '</div></div>' +
      '<div class="tuile"><div class="discret">Marge</div><div class="val' + (m !== null && m <= 0 ? ' rouge' : '') + '">' + (m === null ? '—' : m + ' j') + '</div><div class="discret">' + (m === null ? 'aucune étape « à finir avant »' : 'avant la date cible') + '</div></div></div>' +
      '<div class="g2"><div class="carte"><h2>Points d\'attention</h2><ul class="liste">' + (al.map((a) => '<li><span class="puce" style="background:' + (a.niv === 'fort' ? '#b42318' : a.niv === 'moyen' ? '#b45309' : '#1d4fd7') + '"></span><span><strong>' + esc(a.titre) + '</strong><br><span class="discret">' + esc(a.texte) + '</span></span></li>').join('') || '<li class="discret">Rien à signaler.</li>') + '</ul></div>' +
      '<div class="carte"><h2>Prochaines actions</h2><ul class="liste">' + (pro.map((t) => { const c = COUL[t.couloir].c; return '<li class="act"><span class="qui" style="color:' + c + ';background:' + c + '1f">' + INI[t.couloir] + '</span><span><strong>' + esc(t.nom) + '</strong><br><span class="discret">' + esc(t.couloir) + ' · ' + (t.a < A - 0.5 ? 'en retard depuis le ' + court(J[t.a]) : 'avant le ' + court(J[t.a])) + '</span></span></li>'; }).join('') || '<li class="discret">Aucune.</li>') + '</ul></div></div>';
  }
  function rendreGantt() {
    const g = racine.getElementById('gantt'); if (!g) return;
    const n = NB(), cols = 'grid-template-columns:' + LARG + 'px repeat(' + n + ',minmax(15px,1fr))';
    let h = '<div class="ligne tete" style="' + cols + '"><div></div>';
    let i = 0;
    while (i < n) { const l = lundiDe(J[i]); let k = i; while (k < n && lundiDe(J[k]) === l) k++; h += '<div class="sem" style="grid-column:span ' + (k - i) + '">S' + semaineIso(J[i]) + '<small>' + court(J[i]) + '</small></div>'; i = k; }
    h += '</div>';
    ORDRE.forEach((c) => {
      if (!visibles[c] || (vueClient && COUL[c].interne)) return;
      const col = COUL[c].c;
      h += '<div class="couloir"><b><i style="background:' + col + '"></i>' + esc(c) + '</b>' + (c === 'Exploitation' ? '<em>Chantiers lus dans le Planning d\'Ulyss</em>' : '<span></span>') + '</div>';
      etapes.filter((t) => t.couloir === c).forEach((t) => {
        const e = etatAffiche(t), cf = conflits(t).length > 0;
        h += '<div class="ligne tache' + (sel === t.id ? ' sel' : '') + (t.ulyss ? ' lu' : '') + '" style="' + cols + '" data-tache="' + esc(t.id) + '" tabindex="0" role="button" aria-label="' + esc(t.nom + ', ' + periodesTexte(t) + ', ' + LIB[e]) + '" title="' + esc(t.nom + ' · ' + periodesTexte(t) + (t.info ? ' · ' + t.info : '')) + '">';
        h += '<div class="lib"><span class="qui" style="color:' + col + ';background:' + col + '1f">' + INI[c] + '</span>' +
          (t.edition ? '<input type="text" id="in-nom" value="' + esc(t.neuf ? '' : t.nom) + '" placeholder="Nom de l\'étape, puis Entrée" aria-label="Nom de l\'étape">' : '<span class="nom">' + esc(t.nom) + '</span><span class="pill p-' + (cf ? 'retard' : e) + '">' + (cf ? 'Conflit' : LIB[e]) + '</span>') + '</div>';
        if (t.jalon) h += '<div class="jalon' + (t.e === 'fait' ? ' fait' : '') + '" data-k="0" style="grid-column:' + (t.de + 2) + ' / span 1"></div>';
        else {
          const tot = jours(t), faitJ = tot * (t.e === 'fait' ? 100 : t.p) / 100; let cum = 0;
          t.periodes.forEach((x, k) => {
            const d = x.a - x.de + 1, f = Math.max(0, Math.min(1, (faitJ - cum) / d)) * 100; cum += d;
            h += '<div class="barre' + (t.ulyss ? ' ulyss' : '') + (e === 'retard' ? ' retard' : '') + (cf ? ' conflit' : '') + '" data-k="' + k + '" title="' + esc(t.nom + ' · ' + plage(x.de, x.a) + (t.periodes.length > 1 ? ' (période ' + (k + 1) + ' sur ' + t.periodes.length + ')' : '')) + '" style="grid-column:' + (x.de + 2) + ' / ' + (x.a + 3) + '"><div class="fait" style="width:' + f + '%"></div>' + (t.ulyss ? '' : '<span class="pg"></span><span class="pd"></span>') + '</div>';
          });
        }
        if (drag && drag.mode === 'periode' && drag.id === t.id && drag.bouge) { const a = Math.min(drag.d0, drag.d1), b = Math.max(drag.d0, drag.d1); h += '<div class="fantome" style="grid-column:' + (a + 2) + ' / ' + (b + 3) + '"></div>'; }
        h += '</div>';
      });
      if (c === 'Exploitation' && !etapes.some((t) => t.ulyss)) h += '<div class="ligne vide-l" style="' + cols + '"><div class="lib discret">' + (P.ulyss.lu ? 'Aucun chantier au Planning sur la période' : 'Planning pas encore lu') + '</div></div>';
      if (!vueClient) {
        h += '<div class="ligne ajout-l" style="' + cols + '" data-ajout="' + esc(c) + '"><div class="lib">+ Nouvelle étape</div><div class="zone-ajout" style="grid-column:2 / ' + (n + 2) + '"></div>';
        if (drag && drag.mode === 'creer' && drag.couloir === c && drag.bouge) { const a = Math.min(drag.d0, drag.d1), b = Math.max(drag.d0, drag.d1); h += '<div class="fantome" style="grid-column:' + (a + 2) + ' / ' + (b + 3) + '"></div>'; }
        h += '</div>';
      }
    });
    const pos = (i) => 'calc(' + LARG + 'px + (100% - ' + LARG + 'px) * ' + (i / n) + ')';
    const A = idxAujourdhui();
    if (A >= 0 && A < n) h += '<div class="trait-v auj" style="left:' + pos(A) + '"><span>Aujourd\'hui</span></div>';
    h += '<div class="trait-v cible" style="left:' + pos(idx(P.cadrage.cible)) + '"><span>Date cible · ' + long(P.cadrage.cible) + '</span></div>';
    g.innerHTML = h;
    racine.getElementById('carte-gantt').classList.toggle('vue-client', vueClient);
    const inp = racine.getElementById('in-nom'); if (inp) { inp.focus(); inp.select(); }
  }
  function jourDe(x) { const r = racine.getElementById('gantt').getBoundingClientRect(), l = r.left + LARG, w = r.width - LARG; return Math.floor((x - l) / w * NB()); }
  const borne = (j) => Math.max(0, Math.min(NB() - 1, j));
  function bulle(x, y, txt) { const b = racine.getElementById('bulle'); if (!b) return; if (!txt) { b.style.display = 'none'; return; } b.textContent = txt; b.style.display = 'block'; b.style.left = (x + 14) + 'px'; b.style.top = (y - 34) + 'px'; }
  function creerEtape(c, de, a) {
    const t = { id: nouvelId('e'), nom: 'Nouvelle étape', couloir: c, periodes: [{ de, a }], jalon: false, e: 'afaire', p: 0, deps: [], avant: false, ulyss: false, info: '', edition: true, neuf: true };
    sync(t); etapes.push(t); visibles[c] = true; rendreGantt();
  }
  let enValidation = false;
  function validerNom(annuler) {
    if (enValidation) return;
    const t = etapes.find((x) => x.edition); if (!t) return;
    enValidation = true;
    const v = propre((racine.getElementById('in-nom') || {}).value);
    if (annuler && t.neuf) { etapes.splice(etapes.indexOf(t), 1); rendreGantt(); enValidation = false; return; }
    if (v) t.nom = v; t.edition = false;
    if (t.neuf) { t.neuf = false; toast('Étape créée : ' + periodesTexte(t)); change('Étape créée : ' + t.nom + ' (' + t.couloir + ', ' + periodesTexte(t) + ').'); }
    else { change(v ? 'Étape renommée : ' + t.nom + '.' : ''); }
    enValidation = false;
  }
  function brancherGantt() {
    const g = racine.getElementById('gantt'); if (!g) return;
    g.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || ev.target.closest('input')) return;
      const row = ev.target.closest('[data-tache],[data-ajout]'); if (!row) return;
      if (etapes.some((x) => x.edition)) validerNom(false);
      const j = jourDe(ev.clientX);
      if (row.dataset.ajout) {
        if (ev.target.closest('.lib')) { const c = row.dataset.ajout, d = borne(Math.max(0, Math.ceil(idxAujourdhui()))); creerEtape(c, Math.min(d, NB() - 2), Math.min(d + 1, NB() - 1)); ev.preventDefault(); return; }
        if (j < 0) return;
        drag = { mode: 'creer', couloir: row.dataset.ajout, d0: borne(j), d1: borne(j), x0: ev.clientX, bouge: false };
      } else {
        const t = trouve(row.dataset.tache); if (!t) return;
        const sur = ev.target.closest('.barre,.jalon');
        if (sur) {
          if (t.ulyss) drag = { mode: 'ulyss', id: t.id, x0: ev.clientX };
          else {
            const k = +sur.dataset.k, m = ev.target.classList.contains('pg') ? 'gauche' : ev.target.classList.contains('pd') ? 'droite' : (ev.shiftKey ? 'tout' : 'deplacer');
            drag = { mode: m, id: t.id, k, j0: j, orig: t.periodes.map((x) => ({ de: x.de, a: x.a })), x0: ev.clientX, bouge: false };
          }
        } else if (ev.target.closest('.lib') || j < 0) drag = { mode: 'clic', id: t.id, x0: ev.clientX };
        else if (t.ulyss || t.jalon || vueClient) drag = { mode: 'videInterdit', id: t.id, x0: ev.clientX };
        else drag = { mode: 'periode', id: t.id, d0: borne(j), d1: borne(j), x0: ev.clientX, bouge: false };
      }
      try { g.setPointerCapture(ev.pointerId); } catch (e) {}
      ev.preventDefault();
    });
    g.addEventListener('pointermove', (ev) => {
      if (!drag) {
        const row = ev.target.closest('[data-tache]');
        if (!row || ev.target.closest('.barre,.jalon,.lib,input')) { if (!ev.target.closest('.zone-ajout')) bulle(); return; }
        const t = trouve(row.dataset.tache), j = jourDe(ev.clientX);
        if (!t || j < 0 || t.ulyss || t.jalon || vueClient) { bulle(); return; }
        bulle(ev.clientX, ev.clientY, '+ Nouvelle période · ' + long(J[borne(j)]) + ' (clic, ou glisser pour plusieurs jours)');
        return;
      }
      if (!drag.bouge && Math.abs(ev.clientX - drag.x0) > 4) { drag.bouge = true; g.classList.add('glisse'); }
      if (!drag.bouge) return;
      const j = borne(jourDe(ev.clientX)), t = drag.id ? trouve(drag.id) : null;
      if (drag.mode === 'creer' || drag.mode === 'periode') { const av = drag.d1; drag.d1 = j; const a = Math.min(drag.d0, j), b = Math.max(drag.d0, j); bulle(ev.clientX, ev.clientY, (drag.mode === 'periode' ? 'Nouvelle période · ' : '') + plage(a, b) + ' · ' + (b - a + 1) + ' j'); if (av !== j || !g.querySelector('.fantome')) rendreGantt(); return; }
      if (drag.mode === 'ulyss') { bulle(ev.clientX, ev.clientY, 'Chantier lu dans le Planning : il se déplace dans Ulyss'); return; }
      if (drag.mode === 'clic' || drag.mode === 'videInterdit') return;
      const avant = JSON.stringify(t.periodes), o = drag.orig, k = drag.k, x = t.periodes[k];
      if (drag.mode === 'tout') { let mn = 1e9, mx = -1; o.forEach((y) => { if (y.de < mn) mn = y.de; if (y.a > mx) mx = y.a; }); const dl = Math.max(-mn, Math.min(NB() - 1 - mx, j - drag.j0)); t.periodes = o.map((y) => ({ de: y.de + dl, a: y.a + dl })); }
      else if (t.jalon) t.periodes = [{ de: j, a: j }];
      else if (drag.mode === 'deplacer') { const dur = o[k].a - o[k].de, nd = Math.max(0, Math.min(NB() - 1 - dur, o[k].de + (j - drag.j0))); x.de = nd; x.a = nd + dur; }
      else if (drag.mode === 'gauche') x.de = Math.min(j, x.a);
      else if (drag.mode === 'droite') x.a = Math.max(j, x.de);
      sync(t);
      const cur = drag.mode === 'tout' || t.jalon ? null : t.periodes[k];
      bulle(ev.clientX, ev.clientY, cur ? plage(cur.de, cur.a) + ' · ' + (cur.a - cur.de + 1) + ' j' : (drag.mode === 'tout' ? 'Toute l\'étape · ' : '') + periodesTexte(t));
      if (avant !== JSON.stringify(t.periodes)) rendreGantt();
    });
    const fin = () => {
      if (!drag) return; const d = drag; drag = null; g.classList.remove('glisse'); bulle();
      if (d.mode === 'creer') { const a = Math.min(d.d0, d.d1), b = Math.max(d.d0, d.d1); creerEtape(d.couloir, a, b); return; }
      const t = trouve(d.id); if (!t) return;
      if (d.mode === 'periode') {
        const a = Math.min(d.d0, d.d1), b = Math.max(d.d0, d.d1), nb = t.periodes.length;
        t.periodes.push({ de: a, a: b }); normaliser(t); decaler(t.id, 0);
        toast(t.periodes.length > nb ? 'Nouvelle période pour « ' + t.nom + ' » : ' + plage(a, b) : 'Période collée à une autre : fusionnée');
        change(t.nom + ' : ' + (t.periodes.length > nb ? 'période ajoutée, ' : 'période fusionnée, ') + plage(a, b) + '.');
        return;
      }
      if (d.mode === 'videInterdit') { toast(t.ulyss ? 'Chantier lu dans le Planning : ses jours se changent dans Ulyss' : vueClient ? 'Aperçu client : rien ne se modifie ici' : 'Un jalon n\'a qu\'un jour : glisser le losange pour le déplacer'); return; }
      if (!d.bouge || d.mode === 'clic') { ouvrirPanneau(d.id); return; }
      if (d.mode === 'ulyss') { toast('Chantier lu dans le Planning : il se déplace dans Ulyss'); return; }
      if (JSON.stringify(d.orig) !== JSON.stringify(t.periodes)) {
        const nb = t.periodes.length; normaliser(t); decaler(t.id, 0);
        if (t.periodes.length < nb) toast('Deux périodes se touchaient : fusionnées');
        change(t.nom + ' : ' + (d.mode === 'tout' ? 'toute l\'étape déplacée' : d.mode === 'deplacer' ? 'période déplacée' : 'durée changée') + ', ' + periodesTexte(t) + '.');
      } else tout();
    };
    g.addEventListener('pointerup', fin);
    g.addEventListener('pointercancel', fin);
    g.addEventListener('pointerleave', () => { if (!drag) bulle(); });
    g.addEventListener('keydown', (ev) => {
      if (ev.target.id === 'in-nom') { if (ev.key === 'Enter') { ev.preventDefault(); validerNom(false); } else if (ev.key === 'Escape') { ev.stopPropagation(); validerNom(true); } return; }
      const row = ev.target.dataset && ev.target.dataset.tache;
      if (row && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); ouvrirPanneau(row); return; }
      if (!row || (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight')) return;
      const t = trouve(row); ev.preventDefault(); if (t.ulyss) { toast('Chantier lu dans le Planning : il se déplace dans Ulyss'); return; }
      const n = ev.key === 'ArrowLeft' ? -1 : 1;
      if (ev.shiftKey && !t.jalon) { const L = t.periodes[t.periodes.length - 1]; L.a = Math.max(L.de, Math.min(NB() - 1, L.a + n)); normaliser(t); } else decaler(t.id, n);
      decaler(t.id, 0); change('');
      const el = racine.querySelector('[data-tache="' + t.id + '"]'); if (el) el.focus();
    });
    g.addEventListener('focusout', (ev) => { if (ev.target.id === 'in-nom') setTimeout(() => { const i = racine.getElementById('in-nom'); if (i && racine.activeElement !== i) validerNom(false); }, 0); });
  }

  // Panneau de détail d'une étape
  const optionsJours = (v, min) => { let o = ''; for (let k = min || 0; k < NB(); k++) o += '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + long(J[k]) + '</option>'; return o; };
  function ouvrirPanneau(id, sansRendu) {
    sel = id; const t = trouve(id), p = racine.getElementById('panneau'); if (!t || !p) return;
    const e = etatAffiche(t), cf = conflits(t), col = COUL[t.couloir].c, succ = etapes.filter((s) => s.deps.indexOf(t.id) >= 0);
    let h = '<button class="x" type="button" id="pn-x" aria-label="Fermer">✕</button>';
    h += '<div><span class="pill" style="background:' + col + '1f;color:' + col + '">' + esc(t.couloir) + '</span> <span class="pill p-' + e + '">' + LIB[e] + '</span></div>';
    h += t.ulyss ? '<h2 class="pn-titre">' + esc(t.nom) + '</h2>' : '<label class="champ" style="padding-right:40px"><span>Nom</span><input type="text" id="pn-nom" value="' + esc(t.nom) + '"></label>';
    h += '<div class="discret">' + (t.jalon ? 'Jalon · ' + long(J[t.de]) : periodesTexte(t) + ' · ' + dureeTexte(t)) + (t.info ? '<br>' + esc(t.info) : '') + '</div>';
    if (cf.length) h += '<p class="note rouge">' + cf.map((x) => esc(x.nom) + ' finit le ' + long(J[x.a])).join(' ; ') + ' : l\'étape ne peut pas commencer le ' + long(J[t.de]) + '.</p>';
    if (t.ulyss) h += '<p class="note verte">Chantier lu dans le Planning d\'Ulyss. Pour le déplacer, modifier la pré-planification ou le Planning du dossier, puis « Relire le planning ».</p>';
    else {
      if (t.jalon) h += '<label class="champ"><span>Jour</span><select id="pn-pde-0">' + optionsJours(t.de) + '</select></label>';
      else {
        h += '<div class="champ"><span>Périodes</span>';
        t.periodes.forEach((x, k) => { h += '<div class="rang nowrap"><select id="pn-pde-' + k + '" aria-label="Début de la période ' + (k + 1) + '">' + optionsJours(x.de) + '</select><span class="discret">au</span><select id="pn-pa-' + k + '" aria-label="Fin de la période ' + (k + 1) + '">' + optionsJours(x.a, x.de) + '</select>' + (t.periodes.length > 1 ? '<button type="button" class="btn petit" data-persuppr="' + k + '" aria-label="Retirer la période ' + (k + 1) + '">×</button>' : '') + '</div>'; });
        h += '<button type="button" class="btn petit" id="pn-peradd">+ Ajouter une période</button><span class="discret">Ou cliquer dans le vide de la ligne, sur le Gantt.</span></div>';
      }
      h += '<label class="rang"><input type="checkbox" id="pn-jalon"' + (t.jalon ? ' checked' : '') + '> Jalon (un seul jour, losange)</label>';
      h += '<label class="champ"><span>État</span><select id="pn-etat"><option value="afaire"' + (t.e === 'afaire' ? ' selected' : '') + '>À faire</option><option value="cours"' + (t.e === 'cours' ? ' selected' : '') + '>En cours</option><option value="fait"' + (t.e === 'fait' ? ' selected' : '') + '>Fait</option></select></label>';
      if (!t.jalon) h += '<label class="champ"><span>Avancement : <b id="pn-pv">' + (t.e === 'fait' ? 100 : t.p) + '</b> %</span><input type="range" id="pn-p" min="0" max="100" step="10" value="' + (t.e === 'fait' ? 100 : t.p) + '"></label>';
      h += '<label class="rang"><input type="checkbox" id="pn-avant"' + (t.avant ? ' checked' : '') + '> À finir avant la date cible (compte dans la marge)</label>';
    }
    h += '<div class="champ"><span>Dépend de</span>' + (t.deps.length ? t.deps.map((d) => { const x = trouve(d); return x ? '<div class="dep"><span>' + esc(x.nom) + '</span>' + (t.ulyss ? '' : '<button type="button" data-depsuppr="' + esc(d) + '" aria-label="Retirer la dépendance">×</button>') + '</div>' : ''; }).join('') : '<span class="discret">Rien</span>');
    if (!t.ulyss) { const cand = etapes.filter((x) => x.id !== t.id && t.deps.indexOf(x.id) < 0 && x.deps.indexOf(t.id) < 0); h += '<select id="pn-dep" aria-label="Ajouter une étape préalable"><option value="">+ Ajouter une étape préalable…</option>' + cand.map((x) => '<option value="' + esc(x.id) + '">' + esc(x.nom) + '</option>').join('') + '</select>'; }
    h += '</div><div class="champ"><span>Débloque</span><div>' + (succ.length ? succ.map((x) => esc(x.nom)).join('<br>') : '<span class="discret">Rien</span>') + '</div></div>';
    h += '<p class="note">' + (COUL[t.couloir].interne ? 'Couloir interne : jamais visible du client.' : 'Couloir visible du client si le partage est activé (à venir).') + '</p>';
    if (!t.ulyss) h += '<button type="button" class="btn petit rougeT" id="pn-retirer">Retirer cette étape</button>';
    p.innerHTML = h; p.classList.add('ouvert'); p.setAttribute('aria-hidden', 'false');
    if (!sansRendu) rendreGantt();
  }
  function fermerPanneau() { sel = null; const p = racine.getElementById('panneau'); if (p) { p.classList.remove('ouvert'); p.setAttribute('aria-hidden', 'true'); } rendreGantt(); }

  // Cadrage
  function vueCadrage() {
    const c = P.cadrage, m = marge(), lots = etapes.filter((t) => t.ulyss);
    const niv = { fort: ['Fort', 'p-retard'], moyen: ['Moyen', 'p-vigil'], faible: ['Faible', 'p-fait'] };
    return '<div class="g2">' +
      '<div class="carte"><h2>Objectif et date cible</h2><label class="champ"><span>Objectif</span><textarea id="cd-objectif">' + esc(c.objectif) + '</textarea></label>' +
      '<div class="g2 serre"><label class="champ"><span>Date cible</span><input type="date" id="cd-cible" value="' + esc(c.cible) + '"></label><label class="champ"><span>Début du projet</span><input type="date" id="cd-debut" value="' + esc(c.debut) + '"></label></div>' +
      '<p class="discret">Marge actuelle : <span class="pill ' + (m === null ? 'p-afaire' : m <= 0 ? 'p-retard' : m <= 2 ? 'p-vigil' : 'p-fait') + '">' + (m === null ? '—' : m + ' jour' + (Math.abs(m) > 1 ? 's' : '')) + '</span> · modèle de départ : ' + esc(c.modele || '—') + '</p>' +
      '<h3>Ne peut pas bouger</h3><div class="contraintes">' + (c.contraintes.map((x, i) => '<span>' + esc(x) + '<button type="button" data-csuppr="' + i + '" aria-label="Retirer">×</button></span>').join('') || '<span class="discret neutre">Aucune contrainte notée</span>') + '</div>' +
      '<form class="ajout" id="f-contrainte"><input id="in-contrainte" type="text" placeholder="Ex. : fin du bail le 31 mars" aria-label="Nouvelle contrainte"><button class="btn petit" type="submit">Ajouter</button></form></div>' +
      '<div class="carte"><h2>Périmètre et lots</h2><p class="discret">Phases lues dans le Planning d\'Ulyss</p>' + (lots.map((t, i) => '<div class="lot"><span class="n">' + (i + 1) + '</span><span><strong>' + esc(t.nom) + '</strong><br><span class="discret">' + dureeTexte(t) + '</span></span><span class="v">' + periodesTexte(t) + '</span></div>').join('') || '<p class="discret">' + (P.ulyss.lu ? 'Aucun chantier de ce dossier au Planning sur la période du projet.' : 'Planning pas encore lu (Rétro-planning › « Relire le planning »).') + '</p>') + '</div>' +
      '<div class="carte"><h2>Interlocuteurs côté client</h2>' + c.interlocuteurs.map((x, i) => '<div class="contact"><input type="text" data-inter="' + i + '" data-champ="role" value="' + esc(x.role) + '" placeholder="Rôle" aria-label="Rôle"><input type="text" data-inter="' + i + '" data-champ="nom" value="' + esc(x.nom) + '" placeholder="Nom" aria-label="Nom"><input type="text" data-inter="' + i + '" data-champ="sujet" value="' + esc(x.sujet) + '" placeholder="Sujets" aria-label="Sujets"><button type="button" class="btn petit" data-isuppr="' + i + '" aria-label="Retirer">×</button></div>').join('') + '<button type="button" class="btn petit" id="b-inter">+ Ajouter un interlocuteur</button></div>' +
      '<div class="carte"><h2>Contraintes et risques</h2>' + c.risques.map((x, i) => '<div class="risque"><select data-risque="' + i + '" data-champ="niveau" aria-label="Niveau">' + Object.keys(niv).map((k) => '<option value="' + k + '"' + (x.niveau === k ? ' selected' : '') + '>' + niv[k][0] + '</option>').join('') + '</select><input type="text" data-risque="' + i + '" data-champ="titre" value="' + esc(x.titre) + '" placeholder="Risque" aria-label="Risque"><input type="text" data-risque="' + i + '" data-champ="parade" value="' + esc(x.parade) + '" placeholder="Parade" aria-label="Parade"><button type="button" class="btn petit" data-rsuppr="' + i + '" aria-label="Retirer">×</button></div>').join('') + '<button type="button" class="btn petit" id="b-risque">+ Ajouter un risque</button></div>' +
      '</div>';
  }
  // Suivi
  function vueSuivi() {
    const al = alertes();
    let h = '<div class="g2"><div><div class="entete"><h2>Alertes du projet</h2><span class="bascule"><button class="inter" id="b-traitees" role="switch" aria-checked="' + voirTraitees + '" aria-label="Afficher les alertes traitées"></button>Afficher les traitées</span></div><div class="pile">';
    let n = 0;
    al.forEach((a) => {
      const tr = !!P.traitees[a.id]; if (tr && !voirTraitees) return; n++;
      const c = a.niv === 'fort' ? '#b42318' : a.niv === 'moyen' ? '#b45309' : '#1d4fd7';
      h += '<div class="alerte' + (tr ? ' traitee' : '') + '"><span class="bord" style="background:' + c + '"></span><div><strong>' + esc(a.titre) + '</strong><p>' + esc(a.texte) + '</p></div><div class="rang">' + (a.tache ? '<button class="btn petit" type="button" data-voir="' + esc(a.tache) + '">Voir</button>' : '') + (a.niv !== 'info' ? '<button class="btn petit" type="button" data-traiter="' + esc(a.id) + '">' + (tr ? 'Rouvrir' : 'Traitée') + '</button>' : '') + '</div></div>';
    });
    if (!n) h += '<div class="carte discret">Aucune alerte ouverte.</div>';
    h += '</div><p class="discret">Les alertes se recalculent à chaque changement : retard, échéance sous 3 jours ouvrés, étape pas commencée, conflit d\'enchaînement, marge consommée.</p></div>';
    h += '<div class="carte"><h2>Journal du projet</h2><ul class="journal">' + P.journal.slice(0, 80).map((j) => { const d = new Date(j.q); return '<li><time>' + (isNaN(d) ? esc(j.q) : court(isoDe(d)) + ' ' + d.toTimeString().slice(0, 5)) + '</time><span>' + esc(j.t) + (j.qui ? ' <span class="discret">— ' + esc(j.qui) + '</span>' : '') + '</span></li>'; }).join('') + '</ul></div></div>';
    return h;
  }
  // Comptes rendus
  function vueCR() {
    const l = P.crs.slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (!crSel && l.length) crSel = l[0].id;
    const c = P.crs.find((x) => x.id === crSel);
    let b = '';
    if (c) {
      b += '<div class="entete"><div><h2>' + esc(c.titre) + '</h2><div class="discret">' + long(c.date) + ' ' + (c.date || '').slice(0, 4) + (c.lieu ? ' · ' + esc(c.lieu) : '') + '</div></div><span class="bascule"><button class="inter" id="cr-bascule" role="switch" aria-checked="' + !!c.partage + '" aria-label="Partager avec le client"></button>Partagé avec le client</span></div>';
      b += '<h3>Présents</h3><p>' + (c.presents || []).map(esc).join(' · ') + '</p><h3>Ce qui s\'est dit</h3><p class="texte">' + esc(c.resume) + '</p>';
      b += '<h3>Décisions</h3><ul>' + (c.decisions || []).map((d) => '<li>' + esc(d) + '</li>').join('') + '</ul><h3>Actions</h3>';
      (c.actions || []).forEach((a) => { const t = a.tache ? trouve(a.tache) : null, f = t && t.e === 'fait', ret = !f && a.ech < aujourdhui(); b += '<div class="action-cr"><span>' + esc(a.t) + '<br><span class="discret">' + esc(a.c) + ' · avant le ' + court(a.ech) + '</span></span>' + (t ? '<button class="btn petit" type="button" data-voir="' + esc(t.id) + '">Voir l\'étape</button>' : '<span></span>') + '<span class="pill ' + (f ? 'p-fait' : ret ? 'p-retard' : 'p-afaire') + '">' + (f ? 'Fait' : ret ? 'En retard' : 'À faire') + '</span></div>'; });
      if (c.partage) b += '<p class="note">Marqué « partagé » : visible du client quand le partage du projet sera disponible.</p>';
    } else b = '<div class="vide"><strong>Aucun compte rendu</strong>Notez la réunion de lancement, les points d\'étape… Les actions peuvent devenir des étapes du rétro-planning.</div>';
    return '<div class="g-cr"><div class="pile"><button class="btn prim" type="button" id="b-nouveau-cr">+ Nouveau compte rendu</button>' + l.map((x) => '<button type="button" class="cr-item' + (x.id === crSel ? ' on' : '') + '" data-cr="' + esc(x.id) + '"><b>' + esc(x.titre) + '</b><span class="discret">' + long(x.date) + '</span><span><span class="pill ' + (x.partage ? 'p-fait' : 'p-afaire') + '">' + (x.partage ? 'Partagé' : 'Interne') + '</span></span></button>').join('') + '</div><div class="carte cr-corps">' + b + '</div></div>';
  }
  function fenetreCR() {
    const v = racine.getElementById('voile'), a = aujourdhui();
    const ligne = (i) => '<div class="ligne-action"><input type="text" id="cra-t' + i + '" placeholder="Action (laisser vide pour ignorer)" aria-label="Action ' + (i + 1) + '"><select id="cra-c' + i + '" aria-label="Couloir">' + ORDRE.map((o) => '<option>' + esc(o) + '</option>').join('') + '</select><input type="date" id="cra-e' + i + '" value="' + ajouterOuvres(a, 5) + '" aria-label="Échéance"></div>';
    v.innerHTML = '<form class="fenetre" id="f-cr"><div class="entete"><h2>Nouveau compte rendu</h2><button class="btn petit" type="button" data-fermer>✕</button></div>' +
      '<div class="g2 serre"><label class="champ"><span>Réunion</span><input type="text" id="cr-titre" required value="Point d\'étape"></label><label class="champ"><span>Date</span><input type="date" id="cr-date" value="' + a + '"></label></div>' +
      '<label class="champ"><span>Lieu</span><input type="text" id="cr-lieu" placeholder="Sur site, visioconférence…"></label>' +
      '<label class="champ"><span>Présents (par rôle, séparés par des virgules)</span><input type="text" id="cr-presents"></label>' +
      '<label class="champ"><span>Ce qui s\'est dit</span><textarea id="cr-resume"></textarea></label>' +
      '<label class="champ"><span>Décisions (une par ligne)</span><textarea id="cr-decisions"></textarea></label>' +
      '<div class="champ"><span>Actions à suivre</span>' + ligne(0) + ligne(1) + ligne(2) + '<label class="rang"><input type="checkbox" id="cr-creer" checked> Ajouter ces actions au rétro-planning</label></div>' +
      '<label class="rang"><input type="checkbox" id="cr-partage"> Partager ce compte rendu avec le client</label>' +
      '<div class="pied"><button class="btn" type="button" data-fermer>Annuler</button><button class="btn prim" type="submit">Enregistrer</button></div></form>';
    v.classList.add('ouvert');
    racine.getElementById('f-cr').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const creer = racine.getElementById('cr-creer').checked, acts = [];
      for (let i = 0; i < 3; i++) {
        const tx = propre(racine.getElementById('cra-t' + i).value); if (!tx) continue;
        const c = racine.getElementById('cra-c' + i).value, ech = versOuvre(racine.getElementById('cra-e' + i).value || ajouterOuvres(a, 5), -1);
        let tid = null;
        if (creer) { construireCalSiBesoin(ech); const fe = idx(ech), t = { id: nouvelId('e'), nom: tx, couloir: c, periodes: [{ de: Math.max(0, Math.min(fe, Math.ceil(idxAujourdhui()))), a: fe }], jalon: false, e: 'afaire', p: 0, deps: [], avant: false, ulyss: false, info: '' }; sync(t); etapes.push(t); tid = t.id; }
        acts.push({ t: tx, c, ech, tache: tid });
      }
      const cr = { id: nouvelId('cr'), titre: propre(racine.getElementById('cr-titre').value) || 'Réunion', date: racine.getElementById('cr-date').value || a, lieu: propre(racine.getElementById('cr-lieu').value), partage: racine.getElementById('cr-partage').checked,
        presents: racine.getElementById('cr-presents').value.split(',').map(propre).filter(Boolean), resume: racine.getElementById('cr-resume').value.trim(), decisions: racine.getElementById('cr-decisions').value.split('\n').map(propre).filter(Boolean), actions: acts };
      P.crs.push(cr); crSel = cr.id; v.classList.remove('ouvert');
      toast('Compte rendu enregistré');
      change('Compte rendu « ' + cr.titre + ' » enregistré' + (creer && acts.length ? ', ' + acts.length + ' action' + (acts.length > 1 ? 's' : '') + ' ajoutée' + (acts.length > 1 ? 's' : '') + ' au rétro-planning' : '') + '.');
    });
  }
  function construireCalSiBesoin(iso) { if (iso > J[J.length - 1] || iso < J[0]) { versProjet(); P.etapes.push({ id: '__tmp', nom: '', couloir: 'Client', periodes: [{ de: iso, a: iso }], deps: [] }); chargerEtapes(); P.etapes = P.etapes.filter((x) => x.id !== '__tmp'); etapes = etapes.filter((x) => x.id !== '__tmp'); } }

  // Docs Projet
  async function rendreDocs() {
    const zone = racine.getElementById('docs'); if (!zone) return;
    try { if (!docsUlyss) docsUlyss = await lireDocsUlyss(); }
    catch (e) { zone.innerHTML = '<p class="note rouge">Onglet Documents illisible : ' + esc(e.message) + '</p>'; return; }
    if (!racine.getElementById('docs')) return;
    const projet = docsUlyss.filter((d) => P.docs[d.doc] || /^Projet - /.test(d.fichier)).map((d) => {
      const m = P.docs[d.doc] || {}; const cat = m.cat || ((d.fichier.match(/^Projet - (.+?) - /) || [])[1]) || 'Autres';
      return Object.assign({}, d, { cat: CATS.indexOf(cat) >= 0 ? cat : 'Autres', tache: m.tache || '', client: !!m.client });
    });
    const cats = racine.getElementById('cats');
    cats.innerHTML = ['Toutes'].concat(CATS).map((c) => { const n = c === 'Toutes' ? projet.length : projet.filter((d) => d.cat === c).length; return (c === 'Toutes' || n || c === catSel) ? '<button type="button" class="chip" data-cat="' + esc(c) + '" aria-pressed="' + (c === catSel) + '">' + esc(c) + ' <span class="discret">' + n + '</span></button>' : ''; }).join('');
    const l = projet.filter((d) => catSel === 'Toutes' || d.cat === catSel);
    zone.innerHTML = l.map((d) => {
      const ext = (d.fichier.match(/\.([a-z0-9]{2,4})$/i) || [])[1] || 'doc', t = d.tache ? trouve(d.tache) : null;
      return '<div class="doc"><span class="ext ' + esc(ext.toLowerCase()) + '">' + esc(ext) + '</span><span><strong>' + esc(d.fichier.replace(/^Projet - .+? - /, '')) + '</strong><span class="discret">' + esc(d.cat) + ' · ' + esc(d.date) + (d.qui ? ' · ' + esc(d.qui) : '') + (t ? ' · étape : ' + esc(t.nom) : '') + '</span></span>' +
        '<button type="button" class="btn petit" data-docclient="' + esc(d.doc) + '" aria-pressed="' + d.client + '">' + (d.client ? 'Visible du client' : 'Interne') + '</button>' +
        (d.url ? '<a class="btn petit" href="' + esc(d.url) + '" target="_blank" rel="noopener">Ouvrir</a>' : '<span></span>') + '</div>';
    }).join('') || '<p class="discret">' + (projet.length ? 'Aucun document dans cette catégorie.' : 'Aucun document de projet pour l\'instant.') + '</p>';
  }
  function fenetreDoc() {
    const v = racine.getElementById('voile');
    v.innerHTML = '<form class="fenetre" id="f-doc"><div class="entete"><h2>Ajouter un document au projet</h2><button class="btn petit" type="button" data-fermer>✕</button></div>' +
      '<label class="champ"><span>Fichier (PDF ou image)</span><input type="file" id="nd-fichier" accept="application/pdf,image/bmp,image/jpeg,image/png,image/*" required></label>' +
      '<label class="champ"><span>Nom affiché</span><input type="text" id="nd-nom" placeholder="Repris du fichier si vide"></label>' +
      '<div class="g2 serre"><label class="champ"><span>Catégorie</span><select id="nd-cat">' + CATS.map((c) => '<option' + (c === catSel ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></label>' +
      '<label class="champ"><span>Étape liée</span><select id="nd-tache"><option value="">Aucune</option>' + etapes.filter((t) => !t.ulyss).map((t) => '<option value="' + esc(t.id) + '">' + esc(t.nom) + '</option>').join('') + '</select></label></div>' +
      '<label class="rang"><input type="checkbox" id="nd-client"> Visible du client (quand le partage sera disponible)</label>' +
      '<p class="note">Le fichier est déposé dans l\'onglet <strong>Documents</strong> du dossier Ulyss, type « Autre », et relu après l\'envoi.</p>' +
      '<p class="note rouge" id="nd-erreur" hidden></p>' +
      '<div class="pied"><button class="btn" type="button" data-fermer>Annuler</button><button class="btn prim" type="submit" id="nd-ok">Déposer dans Ulyss</button></div></form>';
    v.classList.add('ouvert');
    racine.getElementById('f-doc').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const f = racine.getElementById('nd-fichier').files[0], err = racine.getElementById('nd-erreur'), ok = racine.getElementById('nd-ok');
      if (!f) return;
      if (!/^(application\/pdf|image\/)/.test(f.type || '')) { err.hidden = false; err.textContent = 'Ulyss n\'accepte que les PDF et les images.'; return; }
      const cat = racine.getElementById('nd-cat').value;
      const base = propre(racine.getElementById('nd-nom').value) || f.name.replace(/\.[^.]+$/, '');
      const ext = (f.name.match(/\.([A-Za-z0-9]{2,5})$/) || [, f.type === 'application/pdf' ? 'pdf' : 'jpg'])[1].toLowerCase();
      const nom = ('Projet - ' + cat + ' - ' + base).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').slice(0, 140) + '.' + ext;
      ok.disabled = true; ok.textContent = 'Dépôt en cours…'; err.hidden = true;
      try {
        const d = await deposerDansUlyss(f, nom);
        P.docs[d.doc] = { cat, tache: racine.getElementById('nd-tache').value || '', client: racine.getElementById('nd-client').checked, nom };
        v.classList.remove('ouvert'); catSel = 'Toutes';
        toast('Déposé dans l\'onglet Documents d\'Ulyss et relu');
        change('Document ajouté : ' + base + ' (' + cat + '), déposé dans l\'onglet Documents d\'Ulyss.');
      } catch (e) { err.hidden = false; err.textContent = 'Dépôt non confirmé : ' + e.message; ok.disabled = false; ok.textContent = 'Déposer dans Ulyss'; }
    });
  }

  // ---------------------------------------------------------------------------
  // Événements (délégués sur la racine)
  // ---------------------------------------------------------------------------
  let minuteurToast = null;
  function toast(t) { const el = racine && racine.getElementById('toast'); if (!el) return; el.textContent = t; el.classList.add('vu'); clearTimeout(minuteurToast); minuteurToast = setTimeout(() => el.classList.remove('vu'), 3200); }
  function brancherRacine() {
    racine.addEventListener('click', (ev) => {
      const t = ev.target, el = t.closest('[data-vue],[data-couloir],[data-voir],[data-traiter],[data-cr],[data-cat],[data-docclient],[data-depsuppr],[data-persuppr],[data-csuppr],[data-isuppr],[data-rsuppr],[data-fermer],button[id]');
      if (!el || !P) return;
      const d = el.dataset;
      if (d.vue) { vue = d.vue; if (vue !== 'retro-planning') sel = null; if (vue === 'docs') docsUlyss = null; tout(); return; }
      if (d.couloir) { visibles[d.couloir] = !visibles[d.couloir]; tout(); return; }
      if (d.voir) { vue = 'retro-planning'; const x = trouve(d.voir); if (x) { visibles[x.couloir] = true; if (vueClient && COUL[x.couloir].interne) vueClient = false; } sel = d.voir; tout(); return; }
      if (d.traiter) { P.traitees[d.traiter] = !P.traitees[d.traiter]; if (!P.traitees[d.traiter]) delete P.traitees[d.traiter]; change(P.traitees[d.traiter] ? 'Alerte marquée traitée.' : ''); return; }
      if (d.cr) { crSel = d.cr; tout(); return; }
      if (d.cat) { catSel = d.cat; rendreDocs(); return; }
      if (d.docclient) { const m = P.docs[d.docclient] = P.docs[d.docclient] || { cat: 'Autres' }; m.client = !m.client; change('Document : ' + (m.client ? 'visible du client' : 'repassé en interne') + '.'); return; }
      if (d.fermer != null) { racine.getElementById('voile').classList.remove('ouvert'); return; }
      const s = sel && trouve(sel);
      if (d.depsuppr && s) { s.deps = s.deps.filter((x) => x !== d.depsuppr); change(''); return; }
      if (d.persuppr && s) { s.periodes.splice(+d.persuppr, 1); sync(s); change(s.nom + ' : période retirée.'); return; }
      if (d.csuppr) { P.cadrage.contraintes.splice(+d.csuppr, 1); change(''); return; }
      if (d.isuppr) { P.cadrage.interlocuteurs.splice(+d.isuppr, 1); change(''); return; }
      if (d.rsuppr) { P.cadrage.risques.splice(+d.rsuppr, 1); change(''); return; }
      switch (el.id) {
        case 'b-planning': lirePlanning(); break;
        case 'b-vue-client': vueClient = !vueClient; if (vueClient && sel && COUL[(trouve(sel) || {}).couloir || 'Client'].interne) sel = null; tout(); break;
        case 'b-traitees': voirTraitees = !voirTraitees; tout(); break;
        case 'b-nouveau-cr': fenetreCR(); break;
        case 'cr-bascule': { const c = P.crs.find((x) => x.id === crSel); if (c) { c.partage = !c.partage; change('Compte rendu « ' + c.titre + ' » : ' + (c.partage ? 'partagé' : 'interne') + '.'); } break; }
        case 'b-doc': fenetreDoc(); break;
        case 'b-inter': P.cadrage.interlocuteurs.push({ role: '', nom: '', sujet: '' }); change(''); break;
        case 'b-risque': P.cadrage.risques.push({ niveau: 'moyen', titre: '', parade: '' }); change(''); break;
        case 'pn-x': fermerPanneau(); break;
        case 'pn-peradd': if (s) { const nd = s.a + 2; if (nd > NB() - 1) { toast('Plus de place après la dernière période : en ajouter une en cliquant dans le vide de la ligne'); break; } s.periodes.push({ de: nd, a: nd }); normaliser(s); change(s.nom + ' : période ajoutée, ' + long(J[nd]) + '.'); } break;
        case 'pn-retirer': if (s) { etapes.splice(etapes.indexOf(s), 1); etapes.forEach((x) => { x.deps = x.deps.filter((y) => y !== s.id); }); sel = null; toast('Étape retirée'); change('Étape retirée : ' + s.nom + '.'); } break;
        default:
      }
    });
    racine.addEventListener('submit', (ev) => {
      if (ev.target.id === 'f-contrainte') { ev.preventDefault(); const v = propre(racine.getElementById('in-contrainte').value); if (v) { P.cadrage.contraintes.push(v); change('Contrainte ajoutée : ' + v + '.'); } }
    });
    racine.addEventListener('input', (ev) => { if (ev.target.id === 'pn-p') { const b = racine.getElementById('pn-pv'); if (b) b.textContent = ev.target.value; } });
    racine.addEventListener('change', (ev) => {
      const t = ev.target, s = sel && trouve(sel);
      if (t.id === 'cd-objectif') { P.cadrage.objectif = t.value.trim(); change(''); return; }
      if (t.id === 'cd-cible' || t.id === 'cd-debut') {
        if (!dateDe(t.value)) return;
        versProjet(); if (t.id === 'cd-cible') P.cadrage.cible = versOuvre(t.value, 1); else P.cadrage.debut = t.value;
        chargerEtapes(); change(t.id === 'cd-cible' ? 'Date cible : ' + long(P.cadrage.cible) + '.' : 'Début du projet : ' + long(P.cadrage.debut) + '.'); return;
      }
      if (t.dataset.inter) { P.cadrage.interlocuteurs[+t.dataset.inter][t.dataset.champ] = propre(t.value); change(''); return; }
      if (t.dataset.risque) { P.cadrage.risques[+t.dataset.risque][t.dataset.champ] = t.tagName === 'SELECT' ? t.value : propre(t.value); change(''); return; }
      if (!s) return;
      if (t.id === 'pn-nom') { const v = propre(t.value); if (v) { s.nom = v; change('Étape renommée : ' + v + '.'); } return; }
      const mp = /^pn-p(de|a)-(\d+)$/.exec(t.id);
      if (mp) {
        const k = +mp[2], x = s.periodes[k], v = +t.value;
        if (s.jalon) s.periodes = [{ de: v, a: v }];
        else if (mp[1] === 'de') { const dur = x.a - x.de; x.de = v; x.a = Math.min(NB() - 1, v + dur); } else x.a = Math.max(x.de, v);
        normaliser(s); decaler(s.id, 0); change(s.nom + ' : ' + periodesTexte(s) + '.'); return;
      }
      if (t.id === 'pn-jalon') { s.jalon = t.checked; if (s.jalon) { s.periodes = [{ de: s.de, a: s.de }]; sync(s); } change(''); return; }
      if (t.id === 'pn-avant') { s.avant = t.checked; change(''); return; }
      if (t.id === 'pn-dep' && t.value) { s.deps.push(t.value); const pr = trouve(t.value); if (pr && pr.a >= s.de) decaler(pr.id, 0); change(s.nom + ' dépend maintenant de ' + (pr ? pr.nom : '') + '.'); return; }
      if (t.id === 'pn-etat') { s.e = t.value; if (s.e === 'fait') s.p = 100; else if (s.p === 100) s.p = 90; change(s.nom + ' : ' + LIB[s.e].toLowerCase() + '.'); return; }
      if (t.id === 'pn-p') { s.p = +t.value; if (s.p === 100) s.e = 'fait'; else if (s.e === 'fait' || (s.p > 0 && s.e === 'afaire')) s.e = 'cours'; change(s.nom + ' : avancement ' + s.p + ' %.'); }
    });
    racine.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      const v = racine.getElementById('voile'); if (v && v.classList.contains('ouvert')) { v.classList.remove('ouvert'); return; }
      if (sel) fermerPanneau();
    });
  }

  // ---------------------------------------------------------------------------
  // Styles (dans l'ombre : rien ne fuit vers Ulyss)
  // ---------------------------------------------------------------------------
  const CSS = `
  :host{display:block}
  .xp{font-family:Manrope,system-ui,-apple-system,'Segoe UI',Arial,sans-serif;color:#1f2a44;font-size:13px;line-height:1.45;padding:4px 0 40px}
  *{box-sizing:border-box} button,input,select,textarea{font:inherit;color:inherit} button{cursor:pointer}
  :focus-visible{outline:2px solid #1d4fd7;outline-offset:2px}
  h2,h3{margin:0;text-wrap:balance;color:#111a66} h2{font-size:15px;font-weight:800} h3{font-size:13px;font-weight:800;margin-top:14px}
  p{margin:6px 0 0}
  .charge{padding:30px;color:#6b7392}
  .tete{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}
  .onglets{display:flex;gap:6px;flex-wrap:wrap}
  .onglets button{border:0;background:transparent;font-size:13px;font-weight:700;color:#6b7392;padding:7px 13px;border-radius:999px;display:inline-flex;gap:6px;align-items:center}
  .onglets button:hover{background:rgba(17,26,102,.06);color:#111a66}
  .onglets button.on{background:#111a66;color:#fff}
  .compte{font-size:11px;background:#b42318;color:#fff;border-radius:999px;padding:1px 7px}
  .onglets button.on .compte{background:#fff;color:#b42318}
  .etat-sauve{font-size:12px;color:#22693a;font-weight:700} .etat-sauve.ko{color:#b42318}
  .carte{background:#fff;border-radius:16px;padding:16px 18px;box-shadow:0 1px 3px rgba(17,26,102,.08);min-width:0}
  .carte.erreur{color:#b42318}
  .corps{display:grid;gap:14px}
  .g2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px} .g2.serre{gap:10px}
  .g-cr{display:grid;grid-template-columns:minmax(200px,280px) minmax(0,1fr);gap:14px}
  .pile{display:grid;gap:8px;align-content:start}
  .discret{font-size:12px;color:#6b7392}
  .entete{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}
  .rang{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:13px} .rang.nowrap{flex-wrap:nowrap}
  .btn{border:0;border-radius:11px;padding:8px 13px;font-weight:700;font-size:13px;background:#fff;color:#111a66;box-shadow:0 1px 3px rgba(17,26,102,.14);display:inline-flex;gap:6px;align-items:center;text-decoration:none}
  .btn:hover{box-shadow:0 2px 8px rgba(17,26,102,.2)} .btn.prim{background:#111a66;color:#fff} .btn.petit{padding:5px 10px;font-size:12px;border-radius:9px}
  .btn[disabled]{opacity:.5;cursor:wait} .btn.rougeT{color:#b42318;align-self:flex-start}
  .pill{display:inline-block;font-size:11px;font-weight:800;border-radius:999px;padding:3px 9px;white-space:nowrap}
  .p-fait{background:#eaf5ec;color:#22693a} .p-cours{background:#e6eeff;color:#1d4fd7} .p-retard{background:#fdebe4;color:#b42318}
  .p-afaire{background:#f1f3f8;color:#56608a} .p-ulyss{background:#e8f4ec;color:#22693a} .p-vigil{background:#fff1dc;color:#b45309}
  .note{font-size:12px;border-radius:10px;padding:8px 12px;background:#f5f7fc;color:#6b7392;margin:8px 0}
  .note.verte{background:#e8f4ec;color:#22693a} .note.rouge{background:#fdebe4;color:#b42318}
  .filtres{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}
  .chip{border:1px solid #dfe4f3;background:#fff;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:700;display:inline-flex;gap:6px;align-items:center}
  .chip i{width:9px;height:9px;border-radius:3px;display:inline-block} .chip[aria-pressed="false"]{opacity:.45}
  .bascule{display:inline-flex;gap:8px;align-items:center;font-size:12px;font-weight:700;color:#111a66}
  .inter{position:relative;width:36px;height:21px;border-radius:999px;background:#c9d3f5;border:0;padding:0;flex:none}
  .inter::after{content:"";position:absolute;top:3px;left:3px;width:15px;height:15px;border-radius:50%;background:#fff;transition:left .15s}
  .inter[aria-checked="true"]{background:#22693a} .inter[aria-checked="true"]::after{left:18px}
  .bandeau-client{background:#f3edff;color:#5b21b6;border-radius:12px;padding:8px 12px;font-size:12.5px;font-weight:700;margin-bottom:8px}
  .gantt-zone{overflow-x:auto;overflow-y:hidden}
  .gantt{position:relative;padding-bottom:16px;user-select:none}
  .ligne{display:grid;align-items:center;min-height:34px}
  .ligne.tete{min-height:0}
  .sem{font-size:11px;font-weight:800;color:#111a66;padding:3px 5px;border-left:1px solid #dfe4f3;white-space:nowrap;overflow:hidden}
  .sem small{display:block;font-weight:600;color:#6b7392}
  .couloir{display:grid;grid-template-columns:${LARG}px 1fr;align-items:center;margin-top:10px;padding:6px 0 3px;border-top:1px solid #dfe4f3}
  .couloir b{font-size:12px;font-weight:800;color:#111a66;display:flex;align-items:center;gap:8px}
  .couloir b i{width:10px;height:10px;border-radius:3px;display:inline-block}
  .couloir em{font-style:normal;font-size:11px;font-weight:700;color:#22693a;border:1px dashed #22693a;border-radius:999px;padding:2px 9px;justify-self:start}
  .tache{cursor:copy;border-radius:9px} .tache:hover{background:rgba(17,26,102,.035)} .tache.sel{background:rgba(29,79,215,.07)} .tache.lu{cursor:default}
  .tache > *{grid-row:1} .tache > .lib{grid-column:1}
  .lib{display:flex;align-items:center;gap:7px;padding:3px 10px 3px 0;min-width:0;cursor:pointer}
  .lib .qui{flex:none;width:23px;height:23px;border-radius:7px;display:grid;place-items:center;font-size:10px;font-weight:800}
  .lib .nom{font-size:12.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .lib .pill{margin-left:auto;font-size:10.5px;padding:2px 7px}
  .lib input{flex:1;min-width:0;border:1px solid #1d4fd7;border-radius:8px;padding:4px 8px;font-size:12.5px;font-weight:700}
  .tache .barre{height:18px;border-radius:6px;overflow:hidden;background:#c9d3f5;position:relative;cursor:grab;touch-action:none;margin:0;display:block}
  .tache .barre:hover{box-shadow:0 0 0 2px rgba(29,79,215,.35)}
  .tache .barre .fait{height:100%;background:#1d4fd7}
  .tache .barre .pg,.tache .barre .pd{position:absolute;top:0;bottom:0;width:min(8px,22%);cursor:ew-resize;z-index:2}
  .tache .barre .pg{left:0} .tache .barre .pd{right:0}
  .tache .barre:hover .pg,.tache .barre:hover .pd{background:rgba(17,26,102,.28)}
  .tache .barre.ulyss{background:#e8f4ec;border:1px dashed #22693a;cursor:not-allowed}
  .tache .barre.ulyss .fait{background:#22693a}
  .tache .barre.retard{box-shadow:0 0 0 2px #f4b4a6} .tache .barre.conflit{box-shadow:0 0 0 2px #b42318}
  .jalon{justify-self:center;width:13px;height:13px;transform:rotate(45deg);border-radius:2px;border:2px solid #111a66;background:#fff;cursor:grab;touch-action:none}
  .jalon.fait{background:#111a66}
  .ajout-l{min-height:30px} .ajout-l .lib{color:#6b7392;font-size:12px;font-weight:700} .ajout-l .lib:hover{color:#1d4fd7}
  .ajout-l > *{grid-row:1} .ajout-l > .lib{grid-column:1}
  .zone-ajout{height:24px;border-radius:8px;cursor:crosshair;border:1px dashed transparent;touch-action:none}
  .ajout-l:hover .zone-ajout{border-color:#c9d3f5;background:rgba(29,79,215,.035)}
  .vide-l{min-height:28px}
  .fantome{height:18px;border-radius:6px;background:rgba(29,79,215,.28);border:1px dashed #1d4fd7;pointer-events:none}
  .gantt.glisse *{cursor:grabbing!important}
  .trait-v{position:absolute;top:0;bottom:0;width:0;pointer-events:none}
  .trait-v.auj{border-left:2px solid #1d4fd7} .trait-v.cible{border-left:2px dashed #b42318}
  .trait-v span{position:absolute;font-size:10.5px;font-weight:800;white-space:nowrap;background:#fff;padding:1px 5px;border-radius:6px}
  .trait-v.auj span{color:#1d4fd7;bottom:-4px;left:4px} .trait-v.cible span{color:#b42318;top:36px;right:4px}
  .legende{display:flex;gap:14px;flex-wrap:wrap;font-size:11.5px;color:#6b7392;font-weight:600;margin-top:8px}
  .legende span{display:inline-flex;gap:6px;align-items:center} .lg{width:22px;height:10px;border-radius:4px;display:inline-block}
  .tuiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
  .tuile{background:#fff;border-radius:14px;padding:12px 15px;box-shadow:0 1px 3px rgba(17,26,102,.07)}
  .tuile .val{font-size:22px;font-weight:800;color:#111a66;font-variant-numeric:tabular-nums} .tuile .val.rouge{color:#b42318}
  .jauge{height:7px;border-radius:999px;background:#e3e8f6;margin:6px 0;overflow:hidden} .jauge i{display:block;height:100%;background:#1d4fd7;border-radius:999px}
  .liste{display:flex;flex-direction:column;gap:9px;margin:10px 0 0;padding:0;list-style:none} .liste li{display:flex;gap:10px;align-items:flex-start}
  .puce{flex:none;width:8px;height:8px;border-radius:50%;margin-top:6px}
  .act .qui{flex:none;width:28px;height:28px;border-radius:9px;display:grid;place-items:center;font-size:11px;font-weight:800}
  .panneau{position:fixed;top:0;right:0;bottom:0;width:min(370px,100%);background:#fff;box-shadow:-8px 0 30px rgba(17,26,102,.18);padding:20px;overflow-y:auto;transform:translateX(105%);transition:transform .2s;z-index:1000;display:flex;flex-direction:column;gap:12px}
  .panneau.ouvert{transform:none}
  .panneau .x{position:absolute;top:12px;right:12px;border:0;background:#f1f3f8;border-radius:9px;width:30px;height:30px;font-weight:800;color:#111a66}
  .pn-titre{font-size:17px;padding-right:40px}
  .champ{display:flex;flex-direction:column;gap:5px}
  .champ > span{font-size:11.5px;font-weight:800;color:#6b7392;text-transform:uppercase;letter-spacing:.03em}
  input[type=text],input[type=date],select,textarea{border:1px solid #dfe4f3;border-radius:9px;padding:7px 9px;background:#fbfcff;min-width:0;width:100%}
  .rang select{width:auto;flex:1} textarea{min-height:70px;resize:vertical}
  .dep{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:3px 0}
  .dep button{border:0;background:#f1f3f8;border-radius:7px;width:24px;height:24px;font-weight:800;color:#111a66}
  #bulle{position:fixed;z-index:1100;pointer-events:none;background:#111a66;color:#fff;font-size:12px;font-weight:700;border-radius:8px;padding:4px 9px;display:none;white-space:nowrap}
  .toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%) translateY(140px);background:#111a66;color:#fff;border-radius:12px;padding:10px 16px;font-weight:700;font-size:13px;transition:transform .2s;z-index:1200;max-width:calc(100% - 32px)}
  .toast.vu{transform:translateX(-50%)}
  .voile{position:fixed;inset:0;background:rgba(17,26,102,.32);display:none;align-items:flex-start;justify-content:center;padding:40px 16px;z-index:1050;overflow:auto}
  .voile.ouvert{display:flex}
  .fenetre{background:#fff;border-radius:18px;padding:20px 22px;width:min(620px,100%);display:flex;flex-direction:column;gap:12px;box-shadow:0 20px 60px rgba(17,26,102,.25)}
  .pied{display:flex;justify-content:flex-end;gap:8px}
  .ligne-action{display:grid;grid-template-columns:minmax(0,1fr) 130px 140px;gap:8px}
  .alerte{display:grid;grid-template-columns:6px 1fr auto;gap:12px;align-items:center;padding:11px 12px 11px 0;border-radius:12px;background:#fff;box-shadow:0 1px 3px rgba(17,26,102,.07)}
  .alerte .bord{align-self:stretch;border-radius:12px 0 0 12px} .alerte p{margin:2px 0 0;font-size:12.5px;color:#6b7392} .alerte.traitee{opacity:.5}
  .journal{list-style:none;margin:10px 0 0;padding:0}
  .journal li{display:grid;grid-template-columns:96px 1fr;gap:10px;padding:8px 0;border-top:1px solid #dfe4f3;font-size:12.5px} .journal li:first-child{border-top:0}
  .journal time{color:#6b7392;font-weight:700;font-variant-numeric:tabular-nums}
  .cr-item{border:0;text-align:left;background:#fff;border-radius:12px;padding:11px 13px;box-shadow:0 1px 3px rgba(17,26,102,.07);display:flex;flex-direction:column;gap:4px}
  .cr-item.on{box-shadow:0 0 0 2px #111a66} .cr-item b{font-size:13.5px;color:#111a66}
  .cr-corps ul{margin:8px 0 0;padding-left:18px} .cr-corps .texte{max-width:70ch;white-space:pre-wrap}
  .action-cr{display:grid;grid-template-columns:1fr auto auto;gap:10px;align-items:center;padding:8px 0;border-top:1px solid #dfe4f3}
  .contraintes{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
  .contraintes span{background:#fdebe4;color:#b42318;font-weight:700;font-size:12px;border-radius:999px;padding:4px 6px 4px 11px;display:inline-flex;gap:4px;align-items:center}
  .contraintes span.neutre{background:transparent;color:#6b7392;padding-left:0}
  .contraintes button{border:0;background:transparent;color:inherit;font-weight:800;cursor:pointer}
  .ajout{display:flex;gap:6px;margin-top:8px} .ajout input{flex:1}
  .lot{display:grid;grid-template-columns:32px 1fr auto;gap:12px;align-items:center;padding:9px 0;border-top:1px solid #dfe4f3}
  .lot .n{width:28px;height:28px;border-radius:9px;background:#e8f4ec;color:#22693a;font-weight:800;display:grid;place-items:center}
  .lot .v{text-align:right;font-weight:700;color:#111a66;font-size:12px}
  .contact,.risque{display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:6px;align-items:center;padding:6px 0;border-top:1px solid #dfe4f3}
  .risque{grid-template-columns:100px 1fr 1fr auto}
  .contact + .btn,.risque + .btn,.carte > .btn{margin-top:8px}
  .cats{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
  .doc{display:grid;grid-template-columns:36px minmax(0,1fr) auto auto;gap:12px;align-items:center;padding:9px 0;border-top:1px solid #dfe4f3}
  .doc:first-child{border-top:0}
  .doc .ext{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;font-size:10px;font-weight:800;background:#f1f3f8;color:#111a66;text-transform:uppercase}
  .doc .ext.pdf{background:#fdebe4;color:#b42318}
  .doc strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .vide{border:2px dashed #dfe4f3;border-radius:16px;padding:34px 22px;text-align:center;color:#6b7392;margin-top:10px}
  .vide strong{display:block;font-size:15px;color:#111a66;margin-bottom:6px}
  .creation{max-width:720px} .creation form{display:grid;gap:12px;margin-top:12px}
  .modeles{display:grid;gap:6px} .choix{display:flex;gap:8px;align-items:center;font-weight:700;font-size:13px} .choix small{color:#6b7392;font-weight:600}
  @media (max-width:1000px){.g2,.g-cr,.tuiles{grid-template-columns:1fr}}
  @media (prefers-reduced-motion:reduce){*{transition:none!important}}
  `;

  // ---------------------------------------------------------------------------
  // Démarrage : pose de l'onglet à chaque changement de page (Turbo)
  // ---------------------------------------------------------------------------
  (window.__extUlyssSurveiller || ((f, o) => new MutationObserver(f).observe(document.documentElement, o && o.attributs ? { childList: true, subtree: true, attributes: true, attributeFilter: o.attributs } : { childList: true, subtree: true })))(() => { if (!document.getElementById(ID_ONGLET) && document.querySelector('.tab-tabs')) poserOnglet(); });
  document.addEventListener('turbo:load', () => { pose = ''; poserOnglet(); });
  poserOnglet();
})();
