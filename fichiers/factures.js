/*
 * Extension Ulyss — facturation visible sur les cartes du Planning (29/11/2026, demandes de Guillaume).
 * Badge de notification « € » sur le coin haut droit de l'icône de lettre de voiture : vert = réglé · moitié vert/orange =
 * partiellement réglé · orange = facturé, pas réglé · rouge = non réglé depuis plus de 30 jours · blanc cerclé d'orange = à
 * facturer · gris pointillé = brouillon · gris « ? » = pas encore relevé.
 * Règles (13 h 25) : état du DOSSIER ; rouge à 30 jours ; badge seulement si la lettre de voiture est faite ou la date du chantier
 * passée ; rien sur les cartes de tâches. 13 h 36 : badge sur l'icône LV, pas une icône à côté.
 * 13 h 51 : « ne pas ralentir le système… une fois le matin, quand le premier poste se connecte… suivi au long cours » :
 *   - RELEVÉ DU MATIN par le premier poste connecté à Ulyss (n'importe quelle page), en arrière-plan : jours du Planning des
 *     3 derniers mois et des 3 semaines à venir (vue des 3 sociétés, 2 jours par page ; les jours passés déjà lus ne sont pas
 *     relus, sauf la dernière semaine), puis factures des dossiers vus, 2 à la fois — sauf les dossiers déjà entièrement
 *     payés, jamais relus. Le résultat est déposé sur ulyss-software.com/extension-ulyss/factures/ ;
 *   - les autres postes lisent ce résumé en UNE requête (gardé 5 min dans l'onglet) : aucune lecture de factures dans la journée ;
 *   - bouton « Actualiser les factures » dans le Planning : relit tout de suite les dossiers affichés.
 * Relevé production 29/11/2026 (lecture seule) : icône LV = a.icon-contract (text-green faite / text-orange à faire) ;
 * factures d'un dossier : /contracts/<id>/invoices (~0,3 s) ; jour d'une carte : colonne de la grille grid-cols-6 alignée sur
 * les en-têtes exploitation_day_header_AAAA-MM-JJ. Rien n'est écrit dans Ulyss.
 */
(() => {
  'use strict';
  if (window.__extUlyssActif && !window.__extUlyssActif('factures')) return;
  const HOTES = /^(fraisseix\.staging\.unova\.fr|ulyss\.fr)$/;
  const essai = () => !!window.__extUlyssRdvEssai;
  if (window.top !== window || (!HOTES.test(location.hostname) && !essai())) return;
  const CHEMIN = /^\/exploitation_requirements(\/affectation)?\/?$/;
  const CLASSE = 'ext-ulyss-fact', ID_BOUTON = 'ext-ulyss-bouton-factures', CLE_RESUME = 'ext-ulyss-factures-resume', CLE_MATIN = 'ext-ulyss-factures-matin';
  const DELAI_ROUGE = 30, MOIS_FENETRE = 3, JOURS_AVENIR = 15;

  const propre = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const isoDe = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const dateDe = (iso) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const aujourdhui = () => isoDe(new Date());
  const ouvre = (d) => d.getDay() !== 0 && d.getDay() !== 6;
  function ajouterOuvres(iso, n) { const d = dateDe(iso); let k = Math.abs(n); const s = n < 0 ? -1 : 1; while (k > 0) { d.setDate(d.getDate() + s); if (ouvre(d)) k--; } return isoDe(d); }
  const versIso = (fr) => { const m = String(fr || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; };
  const montant = (t) => { const n = parseFloat(String(t || '').replace(/[^\d,.-]/g, '').replace(',', '.')); return isNaN(n) ? 0 : n; };
  const euros = (n) => n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const minuit = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return Math.floor(d.getTime() / 1000); };

  // ---------------------------------------------------------------------------
  // Serveur
  // ---------------------------------------------------------------------------
  const EXT = (() => { try { return typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id ? chrome.runtime : null; } catch (e) { return null; } })();
  function demander(msg) {
    if (window.__extUlyssRdvEssai) return window.__extUlyssRdvEssai(msg);
    return new Promise((ok) => {
      try { EXT.sendMessage(msg, (r) => { void chrome.runtime.lastError; ok(r || { ok: false, motif: "l'extension ne répond pas" }); }); }
      catch (e) { ok({ ok: false, motif: "l'extension a été mise à jour : recharger la page" }); }
    });
  }
  let resume = null;
  async function serveur(donnees) {
    const r = await demander({ type: 'gc-rdv', cible: 'factures', donnees: { instance: location.hostname, ...donnees } });
    if (!r || !r.ok) throw new Error(r && r.motif === 'code' ? 'code d\'accès de l\'extension jamais saisi sur ce poste' : (r && r.motif) || 'pas de réponse de l\'extension');
    if (!r.corps) throw new Error('réponse illisible (code ' + r.statut + ') : le dossier « factures » est-il déposé sur le serveur ?');
    if (!r.corps.ok) throw new Error(r.corps.erreur || 'refusé');
    if (r.corps.dossiers) { resume = { dossiers: r.corps.dossiers, jours: r.corps.jours || {}, releve: r.corps.releve || {}, lu: Date.now() }; try { sessionStorage.setItem(CLE_RESUME, JSON.stringify(resume)); } catch (e) {} }
    return r.corps;
  }
  try { const s = JSON.parse(sessionStorage.getItem(CLE_RESUME) || 'null'); if (s && Date.now() - s.lu < 5 * 60000) resume = s; } catch (e) {}
  let chargement = null;
  function chargerResume() {
    if (resume && Date.now() - resume.lu < 5 * 60000) return Promise.resolve(resume);
    if (!chargement) chargement = serveur({ action: 'lire' }).then(() => resume).catch(() => resume).finally(() => { chargement = null; });
    return chargement;
  }
  function idPoste() {
    try { let p = localStorage.getItem('ext-ulyss-poste'); if (!p) { p = 'p' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem('ext-ulyss-poste', p); } return p; } catch (e) { return ''; }
  }

  // ---------------------------------------------------------------------------
  // Lectures dans Ulyss
  // ---------------------------------------------------------------------------
  async function page(url) {
    const r = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'text/html' } });
    if (r.redirected && /sign_in|login/.test(r.url)) throw new Error('session Ulyss expirée');
    if (!r.ok) throw new Error('Ulyss a répondu ' + r.status);
    return new DOMParser().parseFromString(await r.text(), 'text/html');
  }
  async function lireFactures(id) {
    const d = await page('/contracts/' + id + '/invoices');
    const tetes = [...d.querySelectorAll('thead th')].map((x) => propre(x.textContent).toLowerCase());
    const col = (nom, defaut) => { const i = tetes.findIndex((t) => t === nom); return i >= 0 ? i : defaut; };
    const cN = col('numéro', 1), cD = col('date', 4), cP = col('date de paiement', 5), cE = col('état', 6), cM = col('montant ttc', 7);
    const l = [];
    d.querySelectorAll('tbody tr').forEach((tr) => {
      const td = tr.querySelectorAll('td'); if (td.length < 7) return;
      const v = (i) => (td[i] ? propre(td[i].textContent) : '');
      l.push({ n: v(cN), d: versIso(v(cD)), p: versIso(v(cP)), e: v(cE), m: montant(v(cM)) });
    });
    return resumer(l);
  }
  function resumer(l) {
    const ignore = (f) => /annul|avoir/i.test(f.e) || f.m < 0;
    const vraies = l.filter((f) => !ignore(f) && !/brouillon/i.test(f.e));
    const lim = new Date(); lim.setDate(lim.getDate() - DELAI_ROUGE); const limite = isoDe(lim);
    if (!vraies.length) return { etat: l.some((f) => !ignore(f) && /brouillon/i.test(f.e)) ? 'brouillon' : 'afacturer', l: l.slice(0, 8) };
    const payee = (f) => /^pay/i.test(f.e) && !/partiel/i.test(f.e);
    const toutes = vraies.every(payee), partielle = vraies.some((f) => /partiel/i.test(f.e)) || (vraies.some(payee) && !toutes);
    const vieille = vraies.some((f) => !payee(f) && f.d && f.d < limite);
    return { etat: toutes ? 'payee' : vieille ? 'retard' : partielle ? 'partielle' : 'facturee', l: l.slice(0, 8) };
  }
  /* Dossier de la carte (corrigé le 01/12/2026, Guillaume : dossier Boutarel — déménagement facturé, garde-meuble lié sans
     facture, pastille « à facturer » à tort ; « on veut juste vérifier la partie déménagement »).
     Relevé production : la carte porte la lettre de voiture `a.icon-contract` → /contracts/<déménagement>/documents, puis
     l'icône `icon-garde-meubles` → /contracts/<dossier GM lié>. L'ancien repérage prenait le premier lien /contracts/<id>
     nu, donc le garde-meuble. On prend désormais le dossier de la lettre de voiture ; à défaut, un lien qui n'est pas
     l'icône garde-meuble. */
  const dossierDe = (c) => {
    const lv = c.querySelector('a[class*="icon-contract"], a:has(> [class*="icon-contract"])');
    const m = lv && (lv.getAttribute('href') || '').match(/^\/contracts\/(\d+)(?:\/|$)/);
    if (m) return m[1];
    return [...c.querySelectorAll('a[href^="/contracts/"]')].filter((a) => !a.matches('[class*="icon-garde-meubles"]') && !a.querySelector('[class*="icon-garde-meubles"]'))
      .map((a) => (a.getAttribute('href').match(/^\/contracts\/(\d+)$/) || [])[1]).find(Boolean) || '';
  };
  function jourDeCarte(c, tetesConnues) {
    let col = c; while (col && col.parentElement && !String(col.parentElement.className || '').includes('grid-cols-6')) col = col.parentElement;
    if (col && col.parentElement) {
      const grille = col.parentElement, colonnes = [...grille.children].filter((x) => !/\babsolute\b/.test(x.className || ''));
      const i = colonnes.indexOf(col);
      let tetes = tetesConnues || [];
      if (!tetes.length) { let r = grille.parentElement; for (let k = 0; k < 4 && r && !tetes.length; k++) { tetes = [...r.querySelectorAll('[id^="exploitation_day_header_"]')].map((x) => x.id.slice(-10)); r = r.parentElement; } }
      if (i >= 0 && tetes.length) return tetes[Math.min(tetes.length - 1, Math.floor(i * tetes.length / Math.max(colonnes.length, 1)))];
    }
    const q = new URLSearchParams(location.search).get('date');
    return /^\d{4}-\d{2}-\d{2}$/.test(q || '') ? q : aujourdhui();
  }
  // Une page du Planning → { jours: [AAAA-MM-JJ], parJour: {jour: [ids de dossiers]} }
  function cartesDe(doc) {
    const tetes = [...doc.querySelectorAll('[id^="exploitation_day_header_"]')].map((x) => x.id.slice(-10));
    const parJour = {}; tetes.forEach((t) => { parJour[t] = []; });
    doc.querySelectorAll('[id^="card_exploitation_requirement_"]').forEach((c) => {
      const id = dossierDe(c); if (!id || !c.querySelector('a[class*="icon-contract"]')) return;
      const j = jourDeCarte(c, tetes); if (j && parJour[j] && parJour[j].indexOf(id) < 0) parJour[j].push(id);
    });
    return { jours: tetes, parJour };
  }

  // ---------------------------------------------------------------------------
  // Relevé du matin (premier poste connecté)
  // ---------------------------------------------------------------------------
  const memo = (v) => { try { if (v) localStorage.setItem(CLE_MATIN, JSON.stringify(v)); return JSON.parse(localStorage.getItem(CLE_MATIN) || '{}'); } catch (e) { return {}; } };
  let releveLance = false;
  async function releveDuMatin() {
    if (releveLance || !document.getElementById('global-sidebar')) return;
    const auj = aujourdhui(), m = memo(), poste = idPoste();
    if (!poste || (m.jour === auj && m.fait) || (m.jour === auj && m.attendre > Date.now())) return;
    releveLance = true;
    try {
      const etat = await serveur({ action: 'reserver', poste });
      if (etat.releve && etat.releve.fait) { memo({ jour: auj, fait: true }); return; }
      if (!etat.accorde) { memo({ jour: auj, attendre: Date.now() + 3 * 60000 }); return; }
      const debut = (() => { const d = new Date(); d.setMonth(d.getMonth() - MOIS_FENETRE); return isoDe(d); })();
      const fin = ajouterOuvres(auj, JOURS_AVENIR), recents = ajouterOuvres(auj, -5), m0 = minuit();
      // 1. Jours du Planning à lire : jamais lus, ou de la dernière semaine et à venir (et pas déjà lus aujourd'hui)
      const aLire = [], d = dateDe(debut);
      while (isoDe(d) <= fin) { const x = isoDe(d); if (ouvre(d)) { const lu = (resume.jours || {})[x] || 0; if (!(lu >= m0) && (!lu || x >= recents)) aLire.push(x); } d.setDate(d.getDate() + 1); }
      const faits = new Set();
      for (const x of aLire) {
        if (faits.has(x)) continue;
        const r = cartesDe(await page('/exploitation_requirements?date=' + x));
        faits.add(x);
        if (!r.jours.length) continue;
        r.jours.forEach((j) => faits.add(j));
        await serveur({ action: 'ecrire', poste, jours: r.parJour });
        await pause(300);
      }
      // 2. Factures des dossiers vus dans la fenêtre : pas les dossiers entièrement payés, pas ceux déjà lus aujourd'hui
      const ids = Object.keys(resume.dossiers || {}).filter((id) => { const v = resume.dossiers[id]; return (v.j || '') >= debut && v.etat !== 'payee' && !((v.t || 0) >= m0); });
      let lot = {};
      const envoyer = async () => { if (Object.keys(lot).length) { const l = lot; lot = {}; await serveur({ action: 'ecrire', poste, dossiers: l }); } };
      for (let i = 0; i < ids.length; i += 1) {
        const r = await Promise.all(ids.slice(i, i + 1).map((id) => lireFactures(id).then((x) => [id, x]).catch(() => null)));   // une à la fois (02/12/2026)
        r.forEach((x) => { if (x) lot[x[0]] = x[1]; });
        if (Object.keys(lot).length >= 10) await envoyer();
      }
      await envoyer();
      await serveur({ action: 'terminer', poste });
      memo({ jour: auj, fait: true });
      if (CHEMIN.test(location.pathname)) decorer();
    } catch (e) {
      memo({ jour: auj, attendre: Date.now() + 60000, erreur: String((e && e.message) || e).slice(0, 120) });
    } finally { releveLance = false; }
  }

  // ---------------------------------------------------------------------------
  // Badges sur les cartes
  // ---------------------------------------------------------------------------
  const LIB = {
    payee: 'Facture réglée', partielle: 'Facture partiellement réglée', facturee: 'Facturé, pas encore réglé',
    retard: 'Facture non réglée depuis plus de ' + DELAI_ROUGE + ' jours', afacturer: 'À facturer : aucune facture dans le dossier',
    brouillon: 'Facture en brouillon (pas encore émise)', inconnu: 'Pas encore relevé (relevé du matin) — « Actualiser les factures » pour le lire maintenant',
  };
  function bulle(v) {
    const lignes = (v.l || []).filter((f) => f.n).map((f) => f.n + ' · ' + euros(+f.m || 0) + ' · ' + f.e + (f.d ? ' le ' + f.d.split('-').reverse().join('/') : '') + (f.p ? ' · payée le ' + f.p.split('-').reverse().join('/') : ''));
    const quand = v.t ? '\nRelevé le ' + new Date(v.t * 1000).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    return (LIB[v.etat] || '') + (lignes.length ? '\n' + lignes.join('\n') : '') + quand;
  }
  function poser(c, v) {
    const lv = c.querySelector('a[class*="icon-contract"]'); if (!lv) return;
    let p = c.querySelector('.' + CLASSE);
    if (!p) { p = document.createElement('span'); p.setAttribute('role', 'img'); lv.insertAdjacentElement('afterend', p); }
    const etat = v && v.etat ? v.etat : 'inconnu';
    p.className = CLASSE + ' ' + CLASSE + '-' + etat;
    p.textContent = etat === 'inconnu' ? '?' : '€';
    p.title = bulle(Object.assign({}, v || {}, { etat })); p.setAttribute('aria-label', LIB[etat]);
  }
  function cartesAffichees() {
    const auj = aujourdhui(), l = [];
    document.querySelectorAll('[id^="card_exploitation_requirement_"]').forEach((c) => {
      const lv = c.querySelector('a[class*="icon-contract"]'), id = dossierDe(c), vieux = c.querySelector('.' + CLASSE);
      if (!lv || !id) { if (vieux) vieux.remove(); return; }                                   // carte de tâche
      if (!/\btext-green\b/.test(lv.getAttribute('class') || '') && !(jourDeCarte(c) < auj)) { if (vieux) vieux.remove(); return; }   // à venir, LV pas faite
      l.push([c, id]);
    });
    return l;
  }
  async function decorer() {
    if (!CHEMIN.test(location.pathname)) return;
    poserBouton();
    const l = cartesAffichees(); if (!l.length) return;
    const r = await chargerResume();
    cartesAffichees().forEach(([c, id]) => poser(c, r && r.dossiers ? r.dossiers[id] : null));
  }
  // Bouton « Actualiser les factures » : relit les dossiers affichés et partage le résultat
  function poserBouton() {
    if (document.getElementById(ID_BOUTON)) return;
    const voisin = document.getElementById('ext-ulyss-bouton-charge');
    const champDate = document.querySelector('form input[type="date"][name="date"]');
    const groupe = champDate && champDate.form && champDate.form.parentElement;
    if (!voisin && !groupe) return;
    const b = document.createElement('a'); b.id = ID_BOUTON; b.href = '#'; b.className = 'btn btn-outline ml-4';
    b.style.cssText = 'align-self:flex-start;white-space:nowrap';
    b.textContent = 'Actualiser les factures'; b.title = 'Relit maintenant les factures des dossiers affichés (sinon : relevé chaque matin) — Extension Ulyss';
    b.addEventListener('click', (e) => { e.preventDefault(); actualiser(b); });
    (voisin || groupe).insertAdjacentElement('afterend', b);
  }
  let actualisation = false;
  async function actualiser(b) {
    if (actualisation) return; actualisation = true;
    const cartes = cartesAffichees(), ids = [...new Set(cartes.map(([, id]) => id))], lot = {};
    try {
      for (let i = 0; i < ids.length; i += 4) {
        b.textContent = 'Factures… ' + Math.min(i + 4, ids.length) + ' / ' + ids.length;
        const r = await Promise.all(ids.slice(i, i + 4).map((id) => lireFactures(id).then((x) => [id, x]).catch(() => null)));
        r.forEach((x) => { if (x) lot[x[0]] = x[1]; });
      }
      const j = {}; cartes.forEach(([c, id]) => { const d = jourDeCarte(c); if (!j[id] || d > j[id]) j[id] = d; });
      Object.keys(lot).forEach((id) => { lot[id].j = j[id] || ''; });
      await serveur({ action: 'ecrire', dossiers: lot });
      b.textContent = 'Factures à jour';
    } catch (e) { b.textContent = 'Échec : ' + String(e.message).slice(0, 40); }
    finally { actualisation = false; decorer(); setTimeout(() => { b.textContent = 'Actualiser les factures'; }, 4000); }
  }

  // 29/11/2026, 13 h 36 : badge de notification sur le coin haut droit de l'icône LV (marges négatives : le nom ne bouge pas).
  const style = document.createElement('style');
  style.textContent = `
  .${CLASSE}{flex:none;align-self:flex-start;position:relative;z-index:2;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;margin:-5px 0 0 -18px;margin-right:2px;border-radius:999px;font:800 10px/1 system-ui,-apple-system,'Segoe UI',Arial,sans-serif;cursor:help;box-sizing:border-box;box-shadow:0 0 0 2px #fff;color:#fff}
  .${CLASSE}-payee{background:#16a34a}
  .${CLASSE}-partielle{background:linear-gradient(90deg,#16a34a 50%,#f59e0b 50%)}
  .${CLASSE}-facturee{background:#f59e0b}
  .${CLASSE}-retard{background:#dc2626}
  .${CLASSE}-afacturer{background:#fff;color:#c2410c;border:1.5px solid #f08a3c}
  .${CLASSE}-brouillon{background:#fff;color:#6b7392;border:1.5px dashed #9aa3c0}
  .${CLASSE}-inconnu{background:#e3e8f6;color:#6b7392}
  `;
  (document.head || document.documentElement).appendChild(style);

  let minuteur = null;
  const plusTard = () => { clearTimeout(minuteur); minuteur = setTimeout(decorer, 250); };
  (window.__extUlyssSurveiller || ((f, o) => new MutationObserver(f).observe(document.documentElement, o && o.attributs ? { childList: true, subtree: true, attributes: true, attributeFilter: o.attributs } : { childList: true, subtree: true })))((l) => { if (CHEMIN.test(location.pathname) && l.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && !(n.classList && n.classList.contains(CLASSE)) && n.id !== ID_BOUTON))) plusTard(); });
  // 02/12/2026 : relevé passé par la file du matin (modules.js) — jamais en même temps qu'un autre relevé sur ce poste.
  const lancerReleve = () => setTimeout(() => chargerResume().then((r) => { if (r) return (window.__extUlyssFileMatin || ((n, f) => f()))('factures', releveDuMatin); }), 8000);
  document.addEventListener('turbo:load', () => { plusTard(); lancerReleve(); });
  decorer();
  lancerReleve();
})();
