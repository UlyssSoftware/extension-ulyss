/*
 * Extension Ulyss — « Dashboard V2 » (28/11/2026, demande de Guillaume). Module RÉSERVÉ pour le moment : il s'allume poste par
 * poste, avec le code d'accès (réglages de l'extension, colonne « Sur ce poste »).
 *  - Une entrée « Dashboard V2 » dans la barre latérale ouvre un ÉCRAN dans la zone de contenu (adresse « …#dashboard-v2 »).
 *    Le tableau de bord d'Ulyss n'est ni modifié ni remplacé : son entrée « Dashboard » reste telle quelle.
 *  - EXACTEMENT les mêmes informations que le tableau de bord d'Ulyss : l'écran lit la page /dashboard de la session ouverte,
 *    y relève les blocs proposés à CE profil (turbo-frame + adresse), puis lit chaque bloc tel qu'Ulyss le sert. Rien n'est
 *    recalculé, rien n'est écrit, rien ne quitte le poste. Un bloc inconnu (autre profil) est affiché quand même, rangé « Autres ».
 *  - Mise en forme : blocs regroupés par thème, compteurs en tête, badge de société sur chaque ligne. Quand Ulyss ne donne pas
 *    la société dans le bloc, elle est déduite du numéro (lettre F, L, B) ou, à défaut, lue une fois sur le dossier et gardée
 *    sur le poste (même mémoire que l'essai du 28/11 : « ext-ulyss-ste »).
 *  - Les six profils d'Ulyss (relevés en production le 28/11/2026) : Assistante, Direction, Commercial, Exploitation,
 *    Comptabilité, Stockage — lus dans les liens « dashboard_scope » du tableau de bord, donc seuls ceux qu'Ulyss propose à
 *    l'utilisateur apparaissent. Le filtre par société est celui d'Ulyss (« structure_id ») : il vaut aussi pour les graphiques.
 *  - Trois sortes de blocs : listes (tableaux), chiffres clés, graphiques (barres empilées, courbes, anneaux) redessinés à
 *    partir des données qu'Ulyss met dans la page. Les menus d'un graphique (semaine / mois, CA / nombre / volume, dépôt, année)
 *    sont repris : ils relisent le bloc avec les mêmes paramètres qu'Ulyss.
 *  - Le bandeau des compteurs reste en haut de l'écran pendant le défilement : un clic mène au bloc.
 */
(() => {
  'use strict';
  if (window.__extUlyssActif && !window.__extUlyssActif('dashboard2')) return;
  const HOTES = /^(fraisseix\.staging\.unova\.fr|ulyss\.fr)$/;
  const essai = () => !!window.__extUlyssRdvEssai;
  if (window.top !== window || (!HOTES.test(location.hostname) && !essai())) return;
  const ID_ENTREE = 'ext-ulyss-raccourci-dashboard2', ID_ECRAN = 'ext-ulyss-ecran-dashboard2', ANCRE = '#dashboard-v2', CLE_STE = 'ext-ulyss-ste-v2';   // -v2 le 03/12/2026 : l'ancienne mémoire contenait des sociétés fausses (voir chercherSocietes)
  const STES = { FRA: '#0039b3', LDL: '#9e1f1f', BD: '#f67904' }, LETTRES = { F: 'FRA', L: 'LDL', B: 'BD' };
  // Thèmes : [titre, couleur, identifiants des blocs d'Ulyss dans l'ordre d'affichage]
  const THEMES = [
    ['Chiffres', '#111a66', ['in-progress-figures', 'sales-figures', 'cumulative-sales-figures', 'cumulative-self-stockage-figures', 'conversion-rate']],
    ['Relation client', '#1d4fd7', ['x-mails', 'communication-requests', 'after_sales-requests', 'x-ressenti']],
    ['Devis et dossiers', '#be185d', ['proposals-list', 'to_be_processed-contracts', 'follow_up-contracts']],
    ['Stationnement', '#7c3aed', ['waiting_authorizations-parking_decrees', 'authorizations_needed-parking_decrees']],
    ['Exploitation', '#0f766e', ['need_planning-contracts', 'movings-to-plan', 'movings-to-store', 'external-needs', 'validated_waiting-contracts', 'validities', 'x-deplacements', 'x-maintenances', 'x-charge']],
    ['Personnel', '#0369a1', ['current-unavailabilities', 'indisponibilities', 'temporary-workers']],
    ['Facturation', '#b45309', ['late_payment-contracts', 'x-impayes', 'manual-invoices']],
    ['Stockage', '#4d7c0f', ['furniture-storage-occupation-rates', 'self-storage-occupation-rates']],
  ];
  const ORDRE_ULYSS = new Set(['communication-requests', 'after_sales-requests']);
  const COURTS = { 'communication-requests': 'Échanges client', 'after_sales-requests': 'SAV', 'waiting_authorizations-parking_decrees': 'Autorisations à demander', 'authorizations_needed-parking_decrees': 'Arrêtés attendus', 'need_planning-contracts': 'Devis à planifier', 'external-needs': 'Besoins externes', 'validated_waiting-contracts': 'Validés en attente', 'late_payment-contracts': 'Règlements en retard', 'manual-invoices': 'Factures à envoyer', 'in-progress-figures': 'En cours', 'sales-figures': 'Chiffre d\'affaires', 'cumulative-sales-figures': 'CA cumulé', 'cumulative-self-stockage-figures': 'CA self-stockage', 'conversion-rate': 'Transformation', 'proposals-list': 'Devis acceptés', 'to_be_processed-contracts': 'Dossiers à traiter', 'follow_up-contracts': 'Dossiers à relancer', 'movings-to-plan': 'À planifier', 'movings-to-store': 'À placer au GM', 'validities': 'Validités', 'current-unavailabilities': 'Arrêts en cours', 'indisponibilities': 'Absences', 'temporary-workers': 'Intérim', 'furniture-storage-occupation-rates': 'Garde-meuble', 'self-storage-occupation-rates': 'Self-stockage' };
  /**
   * Société d'après un numéro de dossier ou de facture (10/12/2026, relevé des préfixes réels de production) :
   *   FRA DGTFF DGTAF GMFF GMAF FLF · LDL DGTFL DGTAL GMFL FLL · BD DGTFB DGTAB GMFB FLB ALB · FLS SLFFF SLFAF FLF · LIM FLS.
   * Les factures de self-stockage (SL…) sont FLS ; « FLS… » est la facture libre de Limo Dem ; « FLF » existe chez Fraisseix ET
   * chez FLS : pas de badge plutôt qu'un badge faux. Avant : la lettre avant la date donnait Fraisseix aux factures SLFFF de FLS.
   */
  const steDuNumero = (t) => {
    if (/^SL[A-Z]*\d{4}-\d{3}/.test(t)) return 'FLS';
    if (/^FLS\d{4}-\d{3}/.test(t)) return 'LIM';
    if (/^FLF\d{4}-\d{3}/.test(t)) return '';
    const n = t.match(/^[A-Z]{2,5}?([FLB])\d{4}-\d{3}/);
    return n ? LETTRES[n[1]] : '';
  };
  const NOMS_STE = { 'fraisseix déménagements': 'FRA', 'les déménageurs limousins': 'LDL', 'bardon déménagements': 'BD', 'fraisseix libre stockage': 'FLS', 'sas limo dem': 'LIM' };
  const MOIS = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
  const CLE_CHOIX = 'ext-ulyss-dashboard2';
  const ICONES = {
    'communication-requests': '<path d="M4 5h16v11H9l-5 4z"/>', 'after_sales-requests': '<path d="M14.5 5.5a4 4 0 0 0-5 5L4 16v4h4l5.5-5.5a4 4 0 0 0 5-5L16 12l-3-3z"/>',
    'waiting_authorizations-parking_decrees': '<path d="M9 3h6l1 2h3v15H5V5h3z"/><path d="M9 13l2 2 4-4"/>', 'authorizations_needed-parking_decrees': '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    'need_planning-contracts': '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>', 'external-needs': '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.7-5 5.500-5s4.900 1.800 5.500 5M17 8v6M14 11h6"/>',
    'validated_waiting-contracts': '<path d="M5 12.500l4.500 4.500L19 7.500"/>', 'late_payment-contracts': '<circle cx="12" cy="12" r="8.5"/><path d="M15 9.500c-.500-1-1.600-1.500-3-1.500-1.700 0-3 .800-3 2s1.300 1.800 3 2 3 .800 3 2-1.300 2-3 2c-1.400 0-2.500-.500-3-1.500M12 6.500v11"/>',
    'manual-invoices': '<path d="M4 6h16v12H4z"/><path d="M4 7l8 6 8-6"/>', '': '<rect x="4" y="4" width="16" height="16" rx="3"/>',
  };
  const propre = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const lireJson = (cle) => { try { return JSON.parse(localStorage.getItem(cle) || '{}') || {}; } catch (e) { return {}; } };
  const societes = lireJson(CLE_STE);
  const garderStes = () => { try { localStorage.setItem(CLE_STE, JSON.stringify(societes)); } catch (e) {} };

  // ---------------------------------------------------------------------------
  // Lecture du tableau de bord d'Ulyss (lecture seule)
  // ---------------------------------------------------------------------------
  async function html(url, cadre) {
    const r = await fetch(url, { credentials: 'same-origin', headers: cadre ? { Accept: 'text/html', 'Turbo-Frame': cadre } : { Accept: 'text/html' } });
    if (r.redirected && /sign_in|login/.test(r.url)) throw new Error('session Ulyss expirée');
    if (!r.ok) throw new Error('Ulyss a répondu ' + r.status);
    return new DOMParser().parseFromString((await r.text()).replace(/<script[\s\S]*?<\/script>/gi, ''), 'text/html');
  }
  /** Personne connectée à Ulyss : texte du menu qui porte « Déconnexion » (en haut à droite du tableau de bord d'Ulyss). */
  function utilisateurDe(doc) {
    const d = [...(doc || document).querySelectorAll('.dropdown')].find((x) => /déconnexion/i.test(x.textContent));
    const a = d && d.querySelector(':scope > a, :scope > button');
    return a ? propre(a.textContent) : '';
  }
  let utilisateur = utilisateurDe(document);
  /** Tableau de bord d'un profil : { scope, profils: [[scope, nom]], structures: [[id, nom]], cadres: [{ id, src, large }] }. */
  async function profilUlyss(scope, structure) {
    const q = new URLSearchParams(); if (scope) q.set('dashboard_scope', scope); if (structure) q.set('structure_id', structure); if (scope || structure) q.set('view_option', 'small');
    const d = await html('/dashboard' + (String(q) ? '?' + q : ''));
    utilisateur = utilisateurDe(d) || utilisateur;
    const liens = [...d.querySelectorAll('a[href*="dashboard_scope"]')].map((a) => [new URL(a.getAttribute('href'), location.origin).searchParams, propre(a.textContent)]);
    const profils = [...new Map(liens.filter((l) => !l[0].get('structure_id') && !/colonnes|^toutes$/i.test(l[1])).map((l) => [l[0].get('dashboard_scope'), l[1]])).entries()];
    const structures = [...new Map(liens.filter((l) => l[0].get('structure_id')).map((l) => [l[0].get('structure_id'), l[1]])).entries()];
    const courant = (liens.find((l) => l[0].get('structure_id')) || liens.find((l) => /^toutes$/i.test(l[1])) || [new URLSearchParams()])[0].get('dashboard_scope') || scope || '';
    const cadres = [...d.querySelectorAll('turbo-frame[id][src]')].filter((f) => /\/dashboards\//.test(f.getAttribute('src'))).map((f) => { const u = new URL(f.getAttribute('src'), location.origin); return { id: f.id, src: u.pathname + u.search, large: /col-span-4/.test(f.className) }; });
    return { scope: courant, profils, structures, cadres };
  }
  /** Un bloc tel qu'Ulyss le sert → { id, titre, total, colonnes: [{nom, genre}], lignes: [{ste, couleur, href, dossier, cellules}] } */
  function lireBloc(id, doc) {
    const f = doc.querySelector('turbo-frame#' + CSS.escape(id)) || doc;
    const h = f.querySelector('h3, .text-sub-title, h2'), brut = propre(h ? h.textContent : id), m = brut.match(/^(.*?)\s*\((\d+)\)\s*$/);
    const table = f.querySelector('table'), noms = table ? [...table.querySelectorAll('thead th')].map((th) => propre(th.textContent)) : [];
    const genre = (n) => { const x = n.toLowerCase(); return /^(structure|strc\.?|ste)$/.test(x) ? 'ste' : /montant|prix|tarif/.test(x) ? 'montant' : /volume/.test(x) ? 'nombre' : /état/.test(x) ? 'etat' : /collaborateurs/.test(x) ? 'suivi' : /^type$/.test(x) ? 'type' : /numéro/.test(x) ? 'numero' : /date/.test(x) ? 'date' : /client/.test(x) ? 'client' : x === '' ? 'lien' : 'texte'; };
    const colonnes = noms.map((n) => ({ nom: n, genre: genre(n) }));
    const lignes = table ? [...table.querySelectorAll('tbody tr')].map((tr) => {
      const a = [...tr.querySelectorAll('a[href]')].pop(), href = a ? a.getAttribute('href') : '', l = { ste: '', couleur: '', href, dossier: (href.match(/\/contracts\/(\d+)/) || [])[1] || '', cellules: [] };
      [...tr.cells].forEach((td, i) => {
        const g = (colonnes[i] || {}).genre || 'texte';
        if (g === 'ste') { const b = td.querySelector('.badge') || td; l.ste = propre(b.textContent).toUpperCase(); l.couleur = (b.getAttribute && (b.getAttribute('style') || '').match(/background(?:-color)?:\s*([^;]+)/) || [])[1] || ''; l.cellules.push(null); return; }
        if (g === 'lien') { l.cellules.push(null); return; }
        if (g === 'suivi') { l.cellules.push({ puces: [...td.querySelectorAll('.tooltip')].map((d) => { const t = d.querySelector('.tooltiptext'); return [propre([...d.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('')), t ? propre(t.textContent) : '']; }).filter((p) => p[0]) }); return; }
        if (g === 'etat') { const b = td.querySelector('.badge'); l.cellules.push({ t: propre(td.textContent), ton: b && /new/.test(b.className) ? 'neuf' : b && /pending|waiting/.test(b.className) ? 'attente' : b && /done|closed|ended/.test(b.className) ? 'fini' : '' }); return; }
        l.cellules.push({ t: propre(td.textContent) });
        if (g === 'numero' && !l.ste) l.ste = steDuNumero(propre(td.textContent));
      });
      if (!l.ste && l.dossier && STES[societes[l.dossier]]) l.ste = societes[l.dossier];
      return l;
    }) : [];
    // Chiffres clés (libellé en capitales + valeur), gros chiffre du bloc, graphiques et menus : lus tels qu'Ulyss les sert.
    const chiffres = [...f.querySelectorAll('.uppercase.font-bold')].map((e) => { const v = e.nextElementSibling, x = v && v.nextElementSibling; return v ? { nom: propre(e.textContent), valeur: propre(v.textContent), rouge: /red/.test(v.className), plus: x ? propre([...x.childNodes].map((n) => n.textContent).join(' ')) : '' } : null; }).filter(Boolean);
    const g = [...f.querySelectorAll('.text-big-title')].filter((e) => !/^H1$/.test(e.tagName))[0];
    let gros = '', note = '';
    if (g) { gros = propre(g.textContent); let n = g.nextSibling; while (n) { note += ' ' + n.textContent; n = n.nextSibling; } note = propre(note); }
    const graphiques = [...f.querySelectorAll('[data-controller~="chart"]')].map((e) => { try { return { type: e.dataset.type || '', pas: e.dataset.timeStep || '', donnees: JSON.parse(e.dataset.data || '{}') }; } catch (x) { return null; } }).filter((x) => x && Array.isArray(x.donnees.datasets));
    const menus = [...f.querySelectorAll('.dropdown')].map((d) => { const b = d.querySelector(':scope > a, :scope > button'); return { courant: propre(b ? b.textContent : ''), choix: [...d.querySelectorAll('.dropdown-content a[href]')].map((a) => [propre(a.textContent), a.getAttribute('href')]) }; }).filter((x) => x.choix.length);
    const figure = !table && (chiffres.length || graphiques.length);
    // 29/11/2026, 18 h 17 (Guillaume) : « remettre également du côté échange les gens qui sont dans la boucle », comme pour
    // les SAV. Ulyss ne donne pas la colonne dans ce bloc : elle est ajoutée ici, vide, puis remplie par suivisEchanges().
    if (id === 'communication-requests' && table && !colonnes.some((c) => c.genre === 'suivi')) {
      const k = colonnes.findIndex((c) => c.genre === 'lien'), pos = k < 0 ? colonnes.length : k;
      colonnes.splice(pos, 0, { nom: 'Collaborateurs en suivi', genre: 'suivi' });
      lignes.forEach((l) => { while (l.cellules.length < pos) l.cellules.push({ t: '' }); l.cellules.splice(pos, 0, { puces: [], aLire: /\/communication_requests\/\d+/.test(l.href) ? l.href.replace(/[?#].*$/, '').replace(/\/$/, '') : '' }); });
    }
    if (id === 'after_sales-requests') lignes.forEach((l) => { const m2 = (l.href || '').match(/^(?:https?:\/\/[^/]+)?(\/contracts\/\d+\/after_sales_requests\/\d+)/); if (m2) l.sav = m2[1]; });
    return { id, titre: m ? m[1] : (h ? brut : COURTS[id] || id), total: m ? +m[2] : (table ? lignes.length : null), colonnes, lignes, chiffres: table ? [] : chiffres, gros, note, graphiques, menus, figure: !!figure, table: !!table };
  }
  /* 30/11/2026, 8 h 58 (Guillaume) : « pour le module SAV du dashboard V2, faire remonter les photos présentes dans le fil du
     SAV au passage de la souris sur la ligne ». Relevé production (lecture seule) : page du SAV → messages
     [id^="service_request_item_"] avec un formulaire GET form.select-form (…/after_sales_request_items/<n>, cadre
     service_request_item_detail) ; dans le détail d'un message, chaque pièce jointe = a[href*="/rails/active_storage/blobs/"]
     contenant une vignette <img>. Lecture : 1 page + 1 par message (~0,5 à 1 s par SAV), 2 SAV à la fois après l'affichage,
     gardée 10 min dans l'onglet. Rien n'est écrit. */
  const CLE_PHOTOS = 'ext-ulyss-dashboard2-photos';
  const absolu = (u) => { try { return new URL(u, location.origin).href; } catch (e) { return u; } };
  async function lirePhotosSav(chemin) {
    const q = new DOMParser().parseFromString(await (await fetch(chemin, { credentials: 'same-origin' })).text(), 'text/html');
    const vues = new Set(), photos = [];
    for (const f of [...q.querySelectorAll('[id^="service_request_item_"] form.select-form')]) {
      const act = f.getAttribute('action'); if (!act) continue;
      const d = new DOMParser().parseFromString(await (await fetch(act, { credentials: 'same-origin', headers: { 'Turbo-Frame': 'service_request_item_detail' } })).text(), 'text/html');
      const zone = d.querySelector('turbo-frame#service_request_item_detail') || d.body;
      zone.querySelectorAll('a[href*="/rails/active_storage/blobs/"]').forEach((a) => {
        const im = a.querySelector('img'), h = absolu(a.getAttribute('href')); if (!im || vues.has(h)) return; vues.add(h);
        let nom = ''; try { nom = decodeURIComponent((h.split('?')[0].split('/').pop()) || ''); } catch (e) {}
        photos.push({ h, t: absolu(im.getAttribute('src')), n: nom });
      });
    }
    return photos;
  }
  async function photosSav(liste) {
    // 02/12/2026 (audit des ressources) : gardé sur le POSTE (localStorage, tous les onglets), 30 min ; ménage au-delà d'un jour.
    let memo = {}; try { memo = JSON.parse(localStorage.getItem(CLE_PHOTOS) || '{}') || {}; } catch (e) { memo = {}; }
    Object.keys(memo).forEach((k) => { if (!memo[k] || Date.now() - memo[k].t > 86400000) delete memo[k]; });
    const lignes = []; (liste || []).filter((b) => b.id === 'after_sales-requests' && !b.erreur).forEach((b) => b.lignes.forEach((l) => { if (l.sav && !l.photos) lignes.push(l); }));
    lignes.forEach((l) => { const m = memo[l.sav]; if (m && Date.now() - m.t < 30 * 60 * 1000) l.photos = m.p; });
    const reste = lignes.filter((l) => !l.photos); let i = 0;
    const ouvrier = async () => { while (i < reste.length) { const l = reste[i++]; try { l.photos = await lirePhotosSav(l.sav); memo[l.sav] = { t: Date.now(), p: l.photos }; } catch (e) { l.photos = []; } } };
    await Promise.all([ouvrier(), ouvrier()]);
    try { localStorage.setItem(CLE_PHOTOS, JSON.stringify(memo)); } catch (e) {}
    if (blocs === liste && ecran && lignes.length) dessiner();
  }
  const APPAREIL = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/></svg>';
  /* 30/11/2026, 9 h 57 (Guillaume) : « place l'icône photos à droite de la ligne de manière alignée et affiche les photos au
     clic sur l'icône plutôt qu'au passage ». Emplacement de largeur fixe à droite de chaque ligne SAV (vide s'il n'y a pas de
     photo), clic = ouvre / referme la fenêtre ; clic ailleurs ou Échap la ferment ; le clic n'ouvre pas le SAV. */
  const nbPhotos = (l) => {
    if (!l.sav) return null;
    const n = l.photos ? l.photos.length : 0;
    if (!n) return el('span', { class: 'photo-place' });
    const b = el('button', { type: 'button', class: 'photo-nb', title: 'Voir les ' + n + ' photo' + (n > 1 ? 's' : '') + ' du fil du SAV', 'aria-label': 'Voir les photos du SAV',
      onclick: (e) => { e.stopPropagation(); e.preventDefault(); if (popPhotos && popPhotos.dataset.sav === l.sav) { fermerPhotos(); return; } montrerPhotos(l, e); } });
    b.innerHTML = APPAREIL; b.append(String(n)); return b;
  };
  let popPhotos = null;
  function fermerPhotos() { if (popPhotos) { popPhotos.remove(); popPhotos = null; } }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && popPhotos) { e.stopPropagation(); fermerPhotos(); } }, true);
  document.addEventListener('click', () => fermerPhotos());
  function montrerPhotos(l, ev) {
    if (!l.sav || !ecran) return;
    fermerPhotos();
    const liste = l.photos;
    if (!liste || !liste.length) return;
    const MAX = 8;
    popPhotos = el('div', { class: 'photos-pop', 'data-sav': l.sav, onclick: (e) => e.stopPropagation() },
      el('div', { class: 'photos-t' }, liste.length + ' photo' + (liste.length > 1 ? 's' : '') + ' dans le fil du SAV', el('button', { type: 'button', class: 'photos-x', 'aria-label': 'Fermer', onclick: fermerPhotos }, '✕')),
      liste ? el('div', { class: 'photos-g' }, liste.slice(0, MAX).map((p, k) => el('a', { href: p.h, target: '_blank', rel: 'noopener', title: p.n || 'Photo', onclick: (e) => e.stopPropagation() },
        el('img', { src: p.t, alt: p.n || 'Photo du SAV', loading: 'lazy' }), k === MAX - 1 && liste.length > MAX ? el('span', { class: 'photos-plus' }, '+' + (liste.length - MAX + 1)) : null))) : null);
    ecran.shadowRoot.append(popPhotos);
    const r = ev.currentTarget.getBoundingClientRect(), w = popPhotos.offsetWidth, h = popPhotos.offsetHeight;
    let x = Math.min(window.innerWidth - w - 12, Math.max(12, r.right - w)), y = r.bottom + 6;
    if (y + h > window.innerHeight - 12) y = Math.max(12, r.top - h - 6);
    popPhotos.style.left = x + 'px'; popPhotos.style.top = y + 'px';
  }
  /** Collaborateurs en suivi des échanges client : lus dans la fiche de modification de chaque échange (~0,2 s), 3 à la fois,
   *  gardés 10 minutes sur le poste (02/12/2026 ; dans l'onglet avant). Puces au format des SAV d'Ulyss : initiales, nom complet au survol. */
  const CLE_SUIVIS = 'ext-ulyss-dashboard2-suivis';
  const pucesDe = (noms) => noms.map((n) => [(n.match(/[A-Za-zÀ-ÿ]+/g) || ['?']).slice(0, 2).map((w) => w[0].toUpperCase() + '.').join(''), n]);
  async function suivisEchanges(liste) {
    // 02/12/2026 (audit des ressources) : gardé sur le POSTE (localStorage, tous les onglets), 10 min ; ménage au-delà d'un jour.
    let memo = {}; try { memo = JSON.parse(localStorage.getItem(CLE_SUIVIS) || '{}') || {}; } catch (e) { memo = {}; }
    Object.keys(memo).forEach((k) => { if (!memo[k] || Date.now() - memo[k].t > 86400000) delete memo[k]; });
    const cellules = []; (liste || []).filter((b) => b.id === 'communication-requests' && !b.erreur).forEach((b) => b.lignes.forEach((l) => l.cellules.forEach((c) => { if (c && c.aLire) cellules.push(c); })));
    if (!cellules.length) return;
    const frais = (m) => m && Date.now() - m.t < 10 * 60 * 1000;
    cellules.forEach((c) => { if (frais(memo[c.aLire])) { c.puces = pucesDe(memo[c.aLire].n); c.aLire = ''; } });
    const reste = cellules.filter((c) => c.aLire); let i = 0;
    const ouvrier = async () => { while (i < reste.length) { const c = reste[i++]; try {
      const r = await fetch(c.aLire + '/edit', { credentials: 'same-origin' }); if (!r.ok) throw new Error(r.status);
      const d = new DOMParser().parseFromString(await r.text(), 'text/html'), sel = d.querySelector('select[name="service_request[collaborator_ids][]"]');
      const noms = sel ? [...sel.selectedOptions].map((o) => propre(o.textContent)).filter(Boolean) : [];
      memo[c.aLire] = { t: Date.now(), n: noms }; c.puces = pucesDe(noms);
    } catch (e) { c.puces = [['?', 'Suivi illisible']]; } c.aLire = ''; } };
    await Promise.all([ouvrier(), ouvrier()]);   // 2 à la fois (3 jusqu'au 02/12/2026)
    try { localStorage.setItem(CLE_SUIVIS, JSON.stringify(memo)); } catch (e) {}
    if (blocs === liste && ecran) dessiner();
  }
  /* 03/12/2026, 11 h 03 (Guillaume, capture « Besoins externes ») : deux dossiers Fraisseix affichés BD. Cause : on prenait le
     PREMIER numéro de dossier de la page, or la page porte aussi les dossiers liés (menu « Dossiers à lier » — ici un dossier
     Bardon). « Je ne veux jamais que tu inventes un badge. Il ne faut pas que tu mettes un badge si tu ne sais pas de quel
     dossier il retourne. » → la société se lit UNIQUEMENT dans le bandeau du dossier (#contract_header_banner, qui ne porte
     que son propre numéro — vérifié en production sur 3 dossiers) ; sinon, pas de badge. */
  const steDuDossier = (html) => { const d = new DOMParser().parseFromString(html, 'text/html'), b = d.querySelector('#contract_header_banner'); const m = b && b.textContent.match(/\b(?:DGT[CD]|GMC)([FLB])\d{4}-\d{3}/); return (m && LETTRES[m[1]]) || '?'; };
  /** Société des lignes qui n'en ont pas : une lecture par dossier, 2 à la fois, gardée sur le poste. */
  let recherche = null;
  function chercherSocietes(liste, redessiner) {
    const manquants = () => [...new Set(liste.flatMap((b) => b.lignes || []).filter((l) => !l.ste && l.dossier && !societes[l.dossier]).map((l) => l.dossier))];
    if (recherche || !manquants().length) return;
    const poser = () => { liste.forEach((b) => b.lignes.forEach((l) => { if (!l.ste && STES[societes[l.dossier]]) l.ste = societes[l.dossier]; })); garderStes(); redessiner(); };
    recherche = (async () => {
      if (manquants().length >= 5 && liste.some((b) => /parking_decrees/.test(b.id))) {
        try { (await html('/parking_decrees')).querySelectorAll('tbody tr').forEach((tr) => { const s = tr.cells[1] ? propre(tr.cells[1].textContent).toUpperCase() : '', id = (tr.innerHTML.match(/contracts\/(\d+)/) || [])[1]; if (id && STES[s]) societes[id] = s; }); poser(); } catch (e) { /* on passera par les dossiers */ }
      }
      const file = manquants().slice(0, 150); let n = 0;
      const ouvrier = async () => { while (file.length && ecran) { const id = file.shift(); try { const r = await fetch('/contracts/' + id + '/documents', { credentials: 'same-origin' }); const t = r.ok ? await r.text() : ''; societes[id] = steDuDossier(t); } catch (e) { return; } if (++n % 6 === 0) poser(); } };
      await Promise.all([ouvrier(), ouvrier()]); poser();
    })().finally(() => { recherche = null; if (ecran && blocs && blocs !== liste) chercherSocietes(blocs, redessiner); });
  }

  // ---------------------------------------------------------------------------
  // Écran
  // ---------------------------------------------------------------------------
  const CSS_ECRAN = `
    :host{all:initial} *{box-sizing:border-box}
    .page{position:fixed;top:0;right:0;bottom:0;background:#eef1fa;overflow:auto;z-index:900;font-family:Manrope,system-ui,-apple-system,'Segoe UI',Arial,sans-serif;color:#1f2a44;font-size:13px;padding:26px 32px 70vh}
    .haut{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;flex-wrap:wrap;margin-bottom:18px}
    h1{margin:0;font-size:24px;font-weight:800;color:#111a66;letter-spacing:-.01em} .sous{color:#6b7392;margin-top:4px}
    .outils{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
    .seg{display:inline-flex;background:#fff;border-radius:12px;padding:3px;box-shadow:0 1px 2px rgba(17,26,102,.06)}
    .seg button{border:0;background:none;font:700 12.5px Manrope,system-ui,sans-serif;color:#4a5578;padding:7px 12px;border-radius:9px;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
    .seg button i{width:8px;height:8px;border-radius:50%} .seg button[aria-pressed=true]{background:#111a66;color:#fff}
    .btn{border:0;background:#fff;color:#111a66;font:700 12.5px Manrope,system-ui,sans-serif;border-radius:12px;padding:10px 14px;cursor:pointer;box-shadow:0 1px 2px rgba(17,26,102,.06)} .btn[disabled]{opacity:.5;cursor:default}
    .onglets{display:inline-flex;background:#fff;border-radius:14px;padding:4px;box-shadow:0 1px 2px rgba(17,26,102,.06);margin-bottom:14px;flex-wrap:wrap}
    .onglets button{border:0;background:none;font:700 13px Manrope,system-ui,sans-serif;color:#4a5578;padding:9px 16px;border-radius:10px;cursor:pointer} .onglets button[aria-selected=true]{background:#111a66;color:#fff}
    select{border:0;background:#fff;border-radius:12px;padding:9px 12px;font:700 12.5px Manrope,system-ui,sans-serif;color:#1f2a44;box-shadow:0 1px 2px rgba(17,26,102,.06);cursor:pointer;max-width:220px}
    .bandeau{position:sticky;top:-26px;z-index:20;background:#eef1fa;margin:0 -32px;padding:10px 32px 10px;transition:box-shadow .15s} .bandeau.colle{box-shadow:0 8px 16px -10px rgba(17,26,102,.28)}
    .tuiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:10px}
    .tuile.ici{background:#111a66} .tuile.ici b,.tuile.ici span{color:#fff}
    .large{grid-column:1/-1}
    .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0;padding:6px 8px 14px} .stat{padding:8px 16px;border-left:1px solid #eef1fa} .stat:first-child{border-left:0}
    .stat .n{font-size:11px;font-weight:800;color:#8088a8;text-transform:uppercase;letter-spacing:.05em} .stat .v{font-size:26px;font-weight:800;color:#111a66;letter-spacing:-.02em;margin:4px 0 2px} .stat .v.rouge{color:#b42318} .stat .p{font-size:12px;color:#6b7392}
    .gros{padding:0 20px 4px;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap} .gros b{font-size:26px;font-weight:800;color:#111a66;letter-spacing:-.02em} .gros span{font-size:12.5px;color:#6b7392}
    .menus{display:flex;gap:6px;flex-wrap:wrap} .menus select{background:#f1f3f8;box-shadow:none;padding:6px 8px;font-size:12px;border-radius:9px}
    .photos-pop{position:fixed;z-index:2147483000;font-family:Manrope,system-ui,-apple-system,'Segoe UI',Arial,sans-serif;font-size:12px;color:#111a66;background:#fff;border:1px solid #dfe4f3;border-radius:14px;box-shadow:0 14px 36px rgba(17,26,102,.18);padding:10px;max-width:440px}
    .photos-t{font-size:11.5px;font-weight:800;color:#56608a;margin:0 2px 8px} .photos-g{display:grid;grid-template-columns:repeat(4,96px);gap:6px}
    .photos-g a{position:relative;display:block;width:96px;height:96px;border-radius:10px;overflow:hidden;background:#eef1fa} .photos-g img{width:100%;height:100%;object-fit:cover;display:block}
    .photos-plus{position:absolute;inset:0;background:rgba(17,26,102,.55);color:#fff;font-weight:800;font-size:18px;display:flex;align-items:center;justify-content:center}
    .photo-nb,.photo-place{flex:none;width:46px;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:3px;vertical-align:middle;margin-right:4px} .photo-nb{height:26px;border:0;font:inherit;font-size:11px;font-weight:800;color:#3949c6;background:#eef1fd;border-radius:999px;cursor:pointer} .photo-nb:hover{background:#dde3fb} .photos-t{display:flex;justify-content:space-between;align-items:center;gap:10px} .photos-x{border:0;background:#f1f3f9;border-radius:8px;width:24px;height:24px;cursor:pointer;color:#56608a}
    .graph{padding:6px 16px 4px} .graph > svg{max-height:300px} .anneau > svg{width:180px;flex:none} .leg{display:flex;align-items:center;gap:6px 16px;flex-wrap:wrap;font-size:12px;color:#4a5578;padding:4px 20px 16px} .leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px} .leg b{color:#111a66}
    .ans{margin-left:auto;position:relative;font-size:12px} .ans summary{cursor:pointer;list-style:none;font-weight:700;color:#4a5578;background:#f1f3f8;border-radius:9px;padding:4px 10px;user-select:none} .ans summary::-webkit-details-marker{display:none} .ans summary::after{content:' ▾'} .ans[open] summary{background:#111a66;color:#fff}
    .ans > div{position:absolute;right:0;bottom:calc(100% + 6px);background:#fff;border-radius:12px;box-shadow:0 10px 28px rgba(17,26,102,.2);padding:8px 12px;display:flex;flex-direction:column;gap:6px;z-index:5;min-width:110px} .ans label{display:flex;align-items:center;gap:8px;font-weight:700;color:#111a66;cursor:pointer;white-space:nowrap}
    .mini th{position:static;padding-left:0} .mini td{padding-left:0} .mini tbody tr{cursor:default} .mini tbody tr:hover td{background:none}
    .detail{display:inline-block;font-weight:800;color:#111a66;text-decoration:none;background:#e9edfb;border-radius:10px;padding:8px 14px} .detail:hover{background:#dbe2fa}
    .mod-tete{display:flex;align-items:flex-end;gap:12px 24px;flex-wrap:wrap;padding:2px 20px 4px}
    .mod-lib{font-size:10.5px;font-weight:800;color:#8088a8;text-transform:uppercase;letter-spacing:.06em}
    .mod-val{font-size:28px;font-weight:800;color:#111a66;letter-spacing:-.02em;line-height:1.15} .mod-val.petit{font-size:17px;color:#56608a}
    .mod-evo{display:flex;flex-direction:column;font-size:14px;font-weight:800;border-radius:12px;padding:6px 12px;background:#f1f3f8;color:#4a5578;line-height:1.3} .mod-evo small{font-size:11px;font-weight:600;opacity:.85}
    .mod-evo.hausse{background:#eaf5ec;color:#22693a} .mod-evo.baisse{background:#fdebe4;color:#a23b1c} .mod-ref{margin-left:auto;text-align:right}
    .mod-graph{position:relative} .mod-bulle{display:none;position:absolute;top:0;pointer-events:none;background:#111a66;color:#fff;border-radius:12px;padding:9px 12px;font-size:12px;box-shadow:0 10px 24px rgba(17,26,102,.28);min-width:150px;z-index:3}
    .mod-bulle .t{font-weight:800;margin-bottom:4px} .mod-bulle .l{display:flex;align-items:center;gap:8px;line-height:1.6} .mod-bulle .l i{width:8px;height:8px;border-radius:50%} .mod-bulle .l b{margin-left:auto;padding-left:12px;font-variant-numeric:tabular-nums} .mod-bulle .e{margin-top:4px;font-weight:800} .mod-bulle .e.hausse{color:#86efac} .mod-bulle .e.baisse{color:#fca5a5}
    .leg i.tiret{background:none;border-top:2px dashed #8f98b8;height:0;width:16px;border-radius:0;vertical-align:3px}
    .mod-bande{display:grid;grid-template-columns:repeat(12,1fr);gap:4px;padding:0 20px 14px} .mod-bande .cel{border-radius:8px;background:#f6f8fe;padding:5px 1px;text-align:center;cursor:default} .mod-bande span{display:block;font-size:9.5px;color:#56608a;font-weight:700} .mod-bande b{font-size:11px;color:#111a66;white-space:nowrap} .mod-bande .futur{opacity:.45}
    .mod-pad{padding:0 20px 16px}
    .barre100{display:flex;height:10px;border-radius:999px;overflow:hidden;background:#eef1fa;margin:8px 0 10px;gap:2px} .barre100 i{display:block;height:100%} .barre100.epais{height:26px;border-radius:10px;margin-top:4px} .barre100.epais i{display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:800;font-style:normal;overflow:hidden}
    .leg2{display:flex;gap:6px 18px;flex-wrap:wrap;font-size:12px;color:#4a5578} .leg2 i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px} .leg2 b{margin-left:6px;color:#111a66} .leg2 em{margin-left:6px;font-style:normal;color:#8088a8}
    .mod-jauge{display:flex;align-items:center;gap:20px;padding:4px 20px 16px;flex-wrap:wrap} .mod-lignes{flex:1;min-width:240px;display:flex;flex-direction:column;gap:9px}
    .lb{display:grid;grid-template-columns:minmax(120px,2.2fr) 1.6fr auto 54px;gap:10px;align-items:center;font-size:12.5px} .lb-n{display:flex;align-items:center;gap:8px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .lb-n i{width:10px;height:10px;border-radius:3px;flex:none}
    .lb-f{height:8px;background:#eef1fa;border-radius:999px;overflow:hidden} .lb-f i{display:block;height:100%;border-radius:999px} .lb b{color:#111a66;font-variant-numeric:tabular-nums;text-align:right} .lb-p{color:#8088a8;text-align:right;font-size:12px}
    .qui{display:inline-flex;align-items:center;gap:6px;margin-left:14px;vertical-align:middle;font-size:12.5px;font-weight:700;color:#4a5578;background:#fff;border-radius:999px;padding:5px 12px 5px 8px;box-shadow:0 1px 2px rgba(17,26,102,.06);letter-spacing:0} .qui::before{content:'';width:8px;height:8px;border-radius:50%;background:#22a05a}
    .haut{position:relative} .droite{display:flex;gap:10px;align-items:flex-start} .hamb{position:relative;align-self:flex-start}
    .profil-sel{position:relative} .profil-sel select{appearance:none;-webkit-appearance:none;height:44px;border:0;border-radius:14px;background:#fff;box-shadow:0 1px 3px rgba(17,26,102,.1);padding:0 40px 0 16px;font:800 13px Manrope,system-ui,sans-serif;color:#111a66;cursor:pointer;max-width:240px}
    .profil-sel::after{content:'';position:absolute;right:16px;top:50%;width:7px;height:7px;border-right:2px solid #111a66;border-bottom:2px solid #111a66;transform:translateY(-70%) rotate(45deg);pointer-events:none} .profil-sel select:hover{background:#f4f6fd}
    .hamb-btn{position:relative;width:44px;height:44px;border:0;border-radius:14px;background:#fff;box-shadow:0 1px 3px rgba(17,26,102,.1);cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;transition:background .15s}
    .hamb-btn i{display:block;width:18px;height:2px;border-radius:2px;background:#111a66;transition:transform .2s,opacity .2s} .hamb-btn:hover{background:#f4f6fd}
    .hamb-btn.ouvert{background:#111a66} .hamb-btn.ouvert i{background:#fff} .hamb-btn.ouvert i:nth-child(1){transform:translateY(6px) rotate(45deg)} .hamb-btn.ouvert i:nth-child(2){opacity:0} .hamb-btn.ouvert i:nth-child(3){transform:translateY(-6px) rotate(-45deg)}
    .hamb-pt{position:absolute;top:8px;right:8px;width:8px;height:8px;border-radius:50%;background:#f67904;box-shadow:0 0 0 2px #fff}
    .hamb-p{position:absolute;right:0;top:52px;z-index:40;width:360px;background:#fff;border-radius:16px;box-shadow:0 18px 44px rgba(17,26,102,.22);padding:14px 16px;display:flex;flex-direction:column;gap:12px}
    .hamb-l{display:flex;flex-direction:column;gap:6px} .hamb-l > span{font-size:10.5px;font-weight:800;color:#8088a8;text-transform:uppercase;letter-spacing:.06em}
    .hamb-p .seg{box-shadow:none;background:#f1f3f8;align-self:flex-start} .hamb-p select,.hamb-p .cherche{width:100%;box-shadow:0 0 0 1px #dfe4f3;max-width:none}
    .hamb-b{display:flex;gap:8px;padding-top:4px;border-top:1px solid #eef1fa} .hamb-b .btn{flex:1;box-shadow:0 0 0 1px #dfe4f3;margin-top:8px}
    .seg-l{font-size:10px;font-weight:800;color:#8088a8;text-transform:uppercase;letter-spacing:.06em;padding:0 6px 0 8px;align-self:center}
    .cherche{border:0;background:#fff;border-radius:12px;padding:9px 12px;font:600 12.5px Manrope,system-ui,sans-serif;color:#1f2a44;box-shadow:0 1px 2px rgba(17,26,102,.06);width:230px;outline:none} .cherche:focus{box-shadow:0 0 0 2px #c9d3f5}
    .fil-res{display:flex;align-items:center;gap:14px;padding:0 20px 8px;flex-wrap:wrap} .fil-repart{display:flex;flex:1;min-width:180px;gap:3px;height:26px}
    .fil-seg{border:0;cursor:pointer;border-radius:8px;background:color-mix(in srgb,var(--s) 13%,#fff);color:var(--s);font:700 11.5px Manrope,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;gap:5px;min-width:58px;white-space:nowrap;padding:0 8px;transition:background .12s} .fil-seg:hover{background:color-mix(in srgb,var(--s) 22%,#fff)} .fil-seg.on{background:var(--s);color:#fff}
    .fil-somme{font-size:12px;color:#6b7392;white-space:nowrap} .fil-somme b{color:#111a66;font-size:14px;margin-left:5px} .fil-nb{font-size:11px;color:#8088a8;margin-left:4px}
    .fil{padding:0 10px 6px}
    .fil-g{display:flex;justify-content:space-between;align-items:center;font-size:10.5px;font-weight:800;color:#8088a8;text-transform:uppercase;letter-spacing:.06em;padding:12px 10px 5px} .fil-g span{background:#eef1fa;border-radius:999px;padding:1px 8px;color:#56608a}
    .fil-l{display:flex;align-items:center;gap:12px;padding:9px 10px;border-radius:12px;cursor:pointer;transition:background .12s} .fil-l:hover,.fil-l:focus{background:#f4f6fd;outline:none}
    .ste.av{width:38px;height:38px;min-width:38px;border-radius:12px;display:grid;place-items:center;padding:0;font-size:10px;flex:none;letter-spacing:.02em} .av.ini{background:color-mix(in srgb,var(--c) 13%,#fff);color:var(--c);font-size:12px}
    .fil-c{flex:1;min-width:0} .fil-t{font-weight:800;color:#111a66;white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .fil-s{font-size:12px;color:#6b7392;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px} .fil-c .puces{margin-top:5px}
    .fil-d{display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex:none} .fil-m{font-weight:800;color:#111a66;font-variant-numeric:tabular-nums;white-space:nowrap} .fil-m.neg{color:#b42318} .fil-tags{display:flex;gap:6px;align-items:center}
    .fil-quand{font-size:11.5px;font-weight:700;color:#56608a;background:#f1f3f8;border-radius:999px;padding:3px 9px;white-space:nowrap} .fil-quand.rouge{background:#fdebe4;color:#b42318} .fil-quand.orange{background:#fff1dc;color:#b45309}
    .fil-va{color:#c3c9dc;font-size:18px;flex:none} .fil-l:hover .fil-va{color:#111a66}
    .fil-plus{display:block;margin:2px 20px 14px;border:0;background:#f1f3f8;color:#111a66;font:800 12.5px Manrope,system-ui,sans-serif;border-radius:10px;padding:9px;width:calc(100% - 40px);cursor:pointer} .fil-plus:hover{background:#e6eafa}
    .compo-voile{font-family:Manrope,system-ui,-apple-system,'Segoe UI',Arial,sans-serif;color:#1f2a44;font-size:13px;position:fixed;inset:0;background:rgba(15,23,42,.38);backdrop-filter:blur(2px);z-index:1000;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:40px 16px}
    .compo{background:#fff;width:min(1040px,100%);border-radius:18px;box-shadow:0 24px 60px rgba(15,23,42,.28);overflow:hidden}
    .compo-tete{display:flex;justify-content:space-between;gap:16px;padding:20px 24px 10px} .compo-tete b{font-size:18px;color:#111a66;display:block} .compo-tete small{color:#6b7392;font-size:12.5px} .x{border:0;background:#f1f3f7;border-radius:10px;width:32px;height:32px;cursor:pointer}
    .compo-pers{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:6px 24px 14px;border-bottom:1px solid #eef1fa} .compo-pers span{font-weight:800;color:#56608a} .compo-pers .cherche,.compo-pers select{box-shadow:0 0 0 1px #dfe4f3}
    .compo-cols{display:grid;grid-template-columns:.75fr 1.45fr;gap:0}
    .plan{background:#eef1fa;border-radius:14px;padding:12px}
    .pl-bandeau{display:grid;grid-template-columns:repeat(auto-fit,minmax(28px,1fr));gap:4px;margin-bottom:10px} .pl-bandeau i{display:block;height:16px;border-radius:5px;background:#fff;border-top:3px solid var(--c)}
    .pl-grille{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:start}
    .pl-b{background:#fff;border-radius:12px;padding:10px 10px 8px;box-shadow:0 1px 2px rgba(17,26,102,.08);cursor:grab;border:2px solid transparent;transition:border-color .12s,opacity .12s;display:flex;flex-direction:column;gap:8px;min-width:0}
    .pl-b.plein{grid-column:1 / -1} .pl-b.tire{opacity:.4} .pl-b.cible{border-color:#1d4fd7} .pl-b:active{cursor:grabbing}
    .pl-t{display:flex;align-items:center;gap:7px;min-width:0} .pl-n{width:20px;height:20px;border-radius:6px;background:color-mix(in srgb,var(--c) 14%,#fff);color:var(--c);display:grid;place-items:center;font-size:10.5px;font-weight:800;flex:none}
    .pl-titre{font-size:12px;font-weight:800;color:#111a66;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .pl-li{display:flex;flex-direction:column;gap:5px} .pl-li i{display:block;height:7px;border-radius:4px;background:#eef1fa} .pl-li i:nth-child(2n){width:85%}
    .pl-ch{display:grid;grid-template-columns:repeat(3,1fr);gap:6px} .pl-ch i{display:block;height:26px;border-radius:7px;background:color-mix(in srgb,var(--c) 10%,#f4f6fd)}
    .pl-gr{display:flex;align-items:flex-end;gap:5px;height:34px} .pl-gr i{display:block;flex:1;border-radius:3px 3px 0 0;background:color-mix(in srgb,var(--c) 35%,#fff)}
    .pl-act{display:flex;gap:4px;justify-content:flex-end} .pl-act button{border:0;background:#f1f3f8;border-radius:7px;height:24px;min-width:24px;padding:0 7px;cursor:pointer;font:800 11.5px Manrope,system-ui,sans-serif;color:#111a66} .pl-act button[disabled]{opacity:.3;cursor:default}
    .pl-act .pl-taille{margin-right:auto;background:color-mix(in srgb,var(--c) 12%,#fff);color:var(--c)} .pl-act .pl-x:hover{background:#fdebe4;color:#b42318} .compo-col{padding:14px 20px;max-height:58vh;overflow:auto} .compo-col+.compo-col{border-left:1px solid #eef1fa;background:#fafbff}
    .compo-h{font-size:11px;font-weight:800;color:#8088a8;text-transform:uppercase;letter-spacing:.06em;margin-bottom:8px}
    .compo-g{margin-bottom:12px} .compo-gt{font-size:12px;font-weight:800;color:var(--c);margin:6px 0 4px}
    .compo-d{display:flex;justify-content:space-between;align-items:center;width:100%;border:0;background:none;text-align:left;font:600 13px Manrope,system-ui,sans-serif;color:#1f2a44;padding:7px 10px;border-radius:9px;cursor:pointer} .compo-d:hover{background:#f1f3fb} .compo-d b{color:#1d4fd7;font-size:16px}
    .compo-s{display:flex;align-items:center;gap:8px;background:#fff;border-radius:10px;padding:7px 8px;margin-bottom:6px;box-shadow:0 1px 2px rgba(17,26,102,.07)} .compo-n{width:22px;height:22px;border-radius:7px;background:#eef1fa;display:grid;place-items:center;font-size:11px;font-weight:800;color:#56608a;flex:none} .compo-t{flex:1;font-weight:700;font-size:13px;color:#111a66;min-width:0}
    .seg.petit button{padding:4px 9px;font-size:11.5px} .compo-b{border:0;background:#f1f3f8;border-radius:8px;width:28px;height:28px;cursor:pointer;color:#111a66;font-weight:800} .compo-b[disabled]{opacity:.35;cursor:default}
    .compo-pied{display:flex;align-items:center;gap:10px;padding:14px 24px;border-top:1px solid #eef1fa} .compo-msg{flex:1;font-size:12.5px;color:#22693a} .compo-msg.err{color:#b42318} .btn.fonce{background:#111a66;color:#fff}
    .anneau{display:flex;align-items:center;gap:24px;padding:4px 20px 18px;flex-wrap:wrap} .anneau table{width:auto;flex:1;min-width:220px} .anneau td{padding:6px 10px 6px 0;border-top:1px solid #eef1fa} .anneau tr:first-child td{border-top:0} .anneau tbody tr{cursor:default} .anneau tbody tr:hover td{background:none}
    .tuile{background:#fff;border:0;border-radius:14px;padding:10px 12px;text-align:left;cursor:pointer;box-shadow:0 1px 3px rgba(17,26,102,.06);font-family:inherit;border-top:3px solid var(--c);display:flex;flex-direction:column;gap:2px;min-width:0}
    .tuile b{font-size:21px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:800;color:#111a66;letter-spacing:-.02em;line-height:1.1} .tuile span{font-size:12px;font-weight:600;color:#56608a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .tuile:hover{box-shadow:0 4px 14px rgba(17,26,102,.12)} .tuile.zero b{color:#b3bad2}
    .theme{display:flex;align-items:center;gap:10px;margin:26px 0 12px;font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#56608a} .theme i{width:22px;height:3px;border-radius:2px;background:var(--c)} .theme::after{content:'';flex:1;height:1px;background:#dfe4f3}
    /* 29/11/2026, 15 h 14 (Guillaume) : « demi-page » = 2 blocs par ligne quelle que soit la largeur de l'écran (auto-fit en
       mettait 3 ou 4 sur un grand écran), et des blocs de même taille les uns par rapport aux autres : hauteur fixe, le contenu
       défile dans le bloc. Seuls les blocs de chiffres seuls (bandeau « En cours ») gardent leur hauteur naturelle. */
    .blocs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:stretch}
    .blocs > .carte{height:560px;display:flex;flex-direction:column;overflow-y:auto}
    .blocs > .carte > *{flex:none}
    .blocs > .carte > .liste,.blocs > .carte > .fil{flex:1 1 auto;min-height:0;max-height:none;overflow:auto}
    .blocs > .carte.chiffres{height:auto;overflow:visible}
    /* 29/11/2026, 15 h 21 (Guillaume) : largeur des blocs au choix — pleine, demi, tiers, quart (menu hamburger, gardé sur le poste). */
    .blocs.l1{grid-template-columns:minmax(0,1fr)} .blocs.l3{grid-template-columns:repeat(3,minmax(0,1fr))} .blocs.l4{grid-template-columns:repeat(4,minmax(0,1fr))}
    @media (max-width:1400px){.blocs.l4{grid-template-columns:repeat(3,minmax(0,1fr))}}
    @media (max-width:1100px){.blocs,.blocs.l3,.blocs.l4{grid-template-columns:repeat(2,minmax(0,1fr))} .blocs.l2{grid-template-columns:minmax(0,1fr)}}
    @media (max-width:800px){.blocs,.blocs.l3,.blocs.l4{grid-template-columns:minmax(0,1fr)}}
    .carte{background:#fff;border-radius:16px;box-shadow:0 1px 3px rgba(17,26,102,.06);min-width:0;overflow:hidden;scroll-margin-top:var(--haut,120px)}
    .tete{display:flex;align-items:center;gap:12px;padding:16px 20px 12px}
    .ico{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;flex:none;color:var(--c);background:color-mix(in srgb,var(--c) 12%,#fff)}
    h2{margin:0;font-size:15px;font-weight:800;color:#111a66;flex:1;min-width:0;line-height:1.3}
    .ordre{display:inline-flex;align-items:center;gap:5px;border:0;background:#f1f3f8;color:#475569;font:600 12px/1 inherit;padding:6px 9px;border-radius:9px;cursor:pointer;white-space:nowrap}.ordre:hover{background:color-mix(in srgb,var(--c) 14%,#fff);color:var(--c)}.ordre svg{display:block}
    /* 28/12/2026, 8 h 33 (Guillaume) : bouton « plein écran » à droite de l'en-tête de chaque bloc. */
    .pe{border:0;background:#f1f3f8;color:#475569;width:30px;height:30px;border-radius:9px;display:grid;place-items:center;cursor:pointer;flex:none;padding:0}.pe:hover{background:color-mix(in srgb,var(--c) 14%,#fff);color:var(--c)}
    .page.avec-plein{z-index:2147482000;overflow:hidden}
    .blocs > .carte.plein{position:fixed;inset:0;z-index:60;height:auto;max-height:none;border-radius:0;box-shadow:none;overflow-y:auto;display:flex;flex-direction:column}
    .blocs > .carte.plein > .tete{position:sticky;top:0;background:#fff;z-index:3;padding:14px 24px;border-bottom:1px solid #eef1fa;flex:none}
    .blocs > .carte.plein > .tete h2{font-size:18px}
    .blocs > .carte.plein .graph > svg{max-height:calc(100vh - 230px)} .blocs > .carte.plein .liste{max-height:none}
    .nb{font-size:13px;font-weight:800;color:var(--c);background:color-mix(in srgb,var(--c) 12%,#fff);border-radius:999px;padding:4px 11px;white-space:nowrap}
    .liste{max-height:372px;overflow:auto;padding:0 8px 8px}
    table{border-collapse:collapse;width:100%;font-size:13px}
    th{position:sticky;top:0;background:#fff;text-align:left;font-size:10.5px;font-weight:800;color:#8088a8;text-transform:uppercase;letter-spacing:.05em;padding:6px 10px 8px;white-space:nowrap;z-index:1}
    td{padding:9px 10px;border-top:1px solid #eef1fa;vertical-align:middle;line-height:1.35}
    tbody tr{cursor:pointer} tbody tr:hover td{background:#f6f8fe} tbody tr:hover td:first-child{border-radius:10px 0 0 10px} tbody tr:hover td:last-child{border-radius:0 10px 10px 0}
    .d{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums} th.d{text-align:right} .date,.numero{white-space:nowrap} .client{font-weight:700;color:#111a66} .numero{font-weight:700;font-variant-numeric:tabular-nums}
    .neg{color:#b42318;font-weight:700} .montant{font-weight:700}
    .ste{display:inline-block;min-width:38px;text-align:center;font-size:10.5px;font-weight:800;color:#fff;border-radius:999px;padding:3px 8px;letter-spacing:.03em} .ste.vide{background:#eef1fa;color:#b3bad2}
    .pil{display:inline-block;font-size:11.5px;font-weight:700;border-radius:999px;padding:3px 10px;background:#f1f3f8;color:#4a5578;white-space:nowrap} .pil.neuf{background:#e6eeff;color:#1d4fd7} .pil.depart{background:#fff1e6;color:#9a3412;font-size:12.5px;font-weight:800} .pil.attente{background:#fff1dc;color:#b45309} .pil.fini{background:#eaf5ec;color:#22693a}
    .puces{display:flex;gap:4px;flex-wrap:wrap} .puces span{font-size:10.5px;font-weight:800;color:#111a66;background:#e9edfb;border-radius:999px;padding:3px 7px;white-space:nowrap}
    .va{width:28px;text-align:right;color:#b3bad2;font-size:16px;white-space:nowrap} .va .photo-nb,.va .photo-place{margin-right:8px;vertical-align:middle} tbody tr:hover .va{color:#111a66} .va a{color:inherit;text-decoration:none}
    .rien{padding:26px 20px 30px;text-align:center;color:#8088a8} .rien b{display:block;color:#22693a;font-size:14px;margin-bottom:2px}
    .pied{padding:8px 20px 12px;font-size:11.5px;color:#8088a8;border-top:1px solid #eef1fa;line-height:1.5}
    .msg{background:#fff;border-radius:16px;padding:40px 20px;text-align:center;color:#6b7392;line-height:1.7} .err{color:#b42318}
  `;
  function el(nom, attrs = {}, ...enfants) {
    const n = document.createElement(nom);
    for (const [k, v] of Object.entries(attrs)) { if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== undefined && v !== null) n.setAttribute(k, v); }
    enfants.flat(Infinity).forEach((e) => { if (e !== null && e !== undefined && e !== false) n.append(e instanceof Node ? e : document.createTextNode(String(e))); });
    return n;
  }
  const icone = (id, b) => { const d = document.createElement('div'); d.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONES[id] || (b && b.graphiques && b.graphiques.length ? (b.graphiques[0].type === 'doughnut' ? '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3.5v5"/>' : '<path d="M4 20h16M7 20v-7M12 20V6M17 20v-10"/>') : b && b.chiffres && b.chiffres.length ? '<path d="M4 17l5-5 4 3 7-8"/><path d="M15 7h5v5"/>' : '<path d="M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01"/>')}</svg>`; return d.firstChild; };

  let menuHamb = false;
  let ecran = null, blocs = null, message = '', quand = null, enCharge = false, profil = { scope: '', profils: [], structures: [], cadres: [] };
  const choix = lireJson(CLE_CHOIX);   // { scope, ste } : dernier profil et dernière société regardés sur ce poste
  const themeDe = (id) => THEMES.find((t) => t[2].indexOf(id) >= 0) || ['Autres', '#56608a', []];
  const fr = (n, dec) => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: dec === undefined ? (Math.abs(n) >= 1000 ? 0 : 2) : dec });
  const court = (n) => { const a = Math.abs(n); return a >= 1e6 ? fr(n / 1e6, 2) + ' M' : a >= 10000 ? fr(n / 1000, 0) + ' k' : fr(n); };
  /** « 350224.65 € » → « 350 225 € » ; tout autre texte est rendu tel quel. */
  /** Nombre en tête d'un texte d'Ulyss (« 350224.65 € », « 123 456,78 € », « 24.5 ») → [nombre, suite] ou null. */
  const nombreDe = (t) => { const x = String(t).trim(); let m = x.match(/^(-?\d+(?:\.\d+)?)\s*(\D*)$/); if (m) return [+m[1], m[2].trim()]; m = x.match(/^(-?\d{1,3}(?:[\s\u00a0\u202f]\d{3})*(?:,\d+)?)\s*(\D*)$/); return m ? [+m[1].replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'), m[2].trim()] : null; };
  const beau = (t) => { const m = nombreDe(t); return m ? fr(m[0]) + (m[1] ? ' ' + m[1] : '') : t; };
  const nomSte = (n) => NOMS_STE[String(n).toLowerCase()] || n;
  const opaque = (c) => (/^#[0-9a-f]{8}$/i.test(c) ? c.slice(0, 7) : c || '#111a66');
  /* 30/11/2026 (Guillaume, écran très large) : un graphique dessiné sur 640 de large et étiré à la largeur du bloc devenait
     énorme (texte géant, bloc de 560 px débordé). Les courbes sont désormais dessinées à la largeur réelle du bloc (mesurée après
     affichage, redessin si elle change, y compris au redimensionnement) : hauteur et taille du texte constantes. Garde-fou :
     hauteur plafonnée (.graph svg). */
  let largeurCarte = 0;
  const largeurGraph = () => Math.max(640, Math.round(largeurCarte - 32));
  const dessin = (code, l, h) => { const d = document.createElement('div'); d.innerHTML = `<svg viewBox="0 0 ${l} ${h}" width="100%" style="display:block" xmlns="http://www.w3.org/2000/svg" font-family="Manrope,system-ui,sans-serif">${code}</svg>`; return d.firstChild; };
  const ech = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const abscisse = (n, i) => (n === 12 ? MOIS[i] : 'S' + (i + 1));

  /** Graphique d'Ulyss redessiné : [élément graphique, légende]. */
  // Années affichées sur les graphiques par année (28/11/2026, Guillaume) : l'année en cours et la précédente ; les années
  // antérieures s'ajoutent par le petit menu « Années antérieures » du graphique. Choix gardé tant que l'écran reste ouvert.
  const anneesVues = {}, menuOuvert = {};
  const anDe = (d) => { const a = d.annee !== undefined ? d.annee : d.label; return /^\d{4}$/.test(String(a)) ? +a : null; };
  function menuAnnees(cle, toutes, vues) {
    const anciennes = toutes.slice(0, -2); if (!anciennes.length) return null;
    const d = el('details', { class: 'ans' }, el('summary', {}, 'Années antérieures' + (vues.length > 2 ? ' (' + (vues.length - 2) + ')' : '')),
      el('div', {}, anciennes.slice().reverse().map((a) => { const c = el('input', { type: 'checkbox', onchange: () => { anneesVues[cle] = toutes.filter((x) => (x === a ? c.checked : vues.indexOf(x) >= 0)); dessiner(); } }); c.checked = vues.indexOf(a) >= 0; return el('label', {}, c, String(a)); })));
    d.open = !!menuOuvert[cle]; d.addEventListener('toggle', () => { menuOuvert[cle] = d.open; });
    return d;
  }
  // ---------------------------------------------------------------------------
  // Affichage « Moderne (essai) » des graphiques (28/11/2026, 19 h 58, Guillaume : « à titre expérimental… quelque chose de
  // plus moderne… avec un bouton pour faire afficher différemment », sans rien perdre de l'existant). Mêmes données qu'Ulyss ;
  // l'affichage « Classique » reste celui par défaut. Choix gardé sur le poste (ext-ulyss-dashboard2-style).
  //  - séries par année : chiffre de l'année à date et évolution contre la même période de l'année précédente, courbe lissée
  //    de l'année en cours avec aire dégradée, année précédente en pointillé, bulle de détail au survol, bande d'évolution
  //    mois par mois, répartition de l'année (professionnels / autres…) en barre 100 % ;
  //  - anneaux : jauge pour les taux d'occupation, barre segmentée et barres de détail pour le reste.
  // ---------------------------------------------------------------------------
  const CLE_STYLE = 'ext-ulyss-dashboard2-style';
  // 28/11/2026, 20 h 15 (Guillaume) : « la vue moderne par défaut sur la V2 ». Classique seulement si le poste l'a choisi.
  let style = (() => { try { return localStorage.getItem(CLE_STYLE) === 'classique' ? 'classique' : 'moderne'; } catch (e) { return 'moderne'; } })();
  const MOIS_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const semaineDuJour = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7)); const j1 = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - j1) / 86400000 - 3 + ((j1.getDay() + 6) % 7)) / 7); };
  /** Courbe lissée (Catmull-Rom → Bézier), sans passer sous la ligne de base. */
  function lisse(pts, B) {
    if (!pts.length) return ''; let d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2, y = (v) => Math.min(B, v).toFixed(1);
      d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ',' + y(p1[1] + (p2[1] - p0[1]) / 6) + ' ' + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ',' + y(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
    }
    return d;
  }
  const ligneBarre = (p, tot) => el('div', { class: 'lb' }, el('div', { class: 'lb-n' }, p.badge ? el('span', { class: 'ste', style: 'background:' + p.c }, p.nom) : [el('i', { style: 'background:' + p.c }), p.nom]), el('div', { class: 'lb-f' }, el('i', { style: 'width:' + Math.max(1, p.v / tot * 100) + '%;background:' + p.c })), el('b', {}, fr(p.v)), el('span', { class: 'lb-p' }, fr(p.v / tot * 100, 1) + ' %'));
  function anneauModerne(g, c) {
    const tous = g.donnees.datasets.map((d) => ({ nom: d.label, v: +(d.values || d.data || [0])[0] || 0, c: opaque(d.color) })), parSte = tous.filter((p) => NOMS_STE[String(p.nom).toLowerCase()]), mixte = parSte.length && parSte.length < tous.length;
    const parts = mixte ? tous.filter((p) => parSte.indexOf(p) < 0) : tous, tot = parts.reduce((t, p) => t + p.v, 0) || 1, occ = parts.find((p) => /^occup/i.test(p.nom)), out = [];
    if (occ) {
      const r = occ.v / tot, a = Math.PI * (1 - r), x = 110 + 86 * Math.cos(a), y = 106 - 86 * Math.sin(a);
      const svg = dessin(`<path d="M24,106 A86,86 0 0 1 196,106" fill="none" stroke="#eef1fa" stroke-width="18" stroke-linecap="round"/>${r > 0.002 ? `<path d="M24,106 A86,86 0 0 1 ${x.toFixed(2)},${y.toFixed(2)}" fill="none" stroke="${c}" stroke-width="18" stroke-linecap="round"/>` : ''}<text x="110" y="94" text-anchor="middle" font-size="30" font-weight="800" fill="#111a66">${fr(r * 100, 0)} %</text><text x="110" y="114" text-anchor="middle" font-size="11" fill="#6b7392">occupé</text>`, 220, 124);
      svg.style.width = '230px'; svg.style.flex = 'none';
      out.push(el('div', { class: 'mod-jauge' }, svg, el('div', { class: 'mod-lignes' }, parts.map((p) => ligneBarre(p, tot)))));
    } else {
      out.push(el('div', { class: 'mod-pad' }, el('div', { class: 'barre100 epais' }, parts.filter((p) => p.v > 0).map((p) => el('i', { style: 'width:' + (p.v / tot * 100) + '%;background:' + p.c, title: p.nom + ' : ' + fr(p.v) }, p.v / tot > 0.08 ? fr(p.v / tot * 100, 0) + ' %' : ''))), el('div', { class: 'mod-lignes' }, parts.map((p) => ligneBarre(p, tot)))));
    }
    if (mixte) { const totS = parSte.reduce((t, p) => t + p.v, 0) || 1; out.push(el('div', { class: 'mod-pad' }, el('div', { class: 'mod-lib' }, 'Occupé par société'), el('div', { class: 'mod-lignes', style: 'margin-top:8px' }, parSte.map((p) => ligneBarre({ ...p, nom: nomSte(p.nom), c: STES[nomSte(p.nom)] || p.c, badge: true }, totS))))); }
    return out;
  }
  function graphiqueModerne(g, cle, b) {
    const c = themeDe(b.id)[1];
    if (g.type === 'doughnut') return anneauModerne(g, c);
    const ser = g.donnees.datasets.map((d) => { let v; if (g.type === 'stack-bars') { const n = Math.max(0, ...(d.sets || []).map((s) => (s.values || []).length)); v = Array.from({ length: n }, (_, i) => (d.sets || []).reduce((t, s) => t + (+(s.values || [])[i] || 0), 0)); } else v = (d.data || []).map((x) => +x || 0); return { an: anDe(d), v, sets: d.sets || null }; });
    if (!ser.length || ser.some((s) => s.an === null)) return graphiqueClassique(g, cle);
    const toutes = [...new Set(ser.map((s) => s.an))].sort((a, z) => a - z), vues = (anneesVues[cle] || toutes.slice(-2)).filter((a) => toutes.indexOf(a) >= 0);
    const cur = ser.find((s) => s.an === toutes[toutes.length - 1]), prev = toutes.length > 1 ? ser.find((s) => s.an === toutes[toutes.length - 2]) : null;
    const autres = ser.filter((s) => s !== cur && s !== prev && vues.indexOf(s.an) >= 0).sort((a, z) => z.an - a.an);
    const n = Math.max(...ser.map((s) => s.v.length)); if (!n) return graphiqueClassique(g, cle);
    const mono = (v) => v.length > 3 && v.every((x, i) => !i || x >= v[i - 1]), cumul = /cumulative/.test(b.id) || ser.every((s) => mono(s.v));
    const maintenant = new Date(), enCours = cur.an === maintenant.getFullYear();
    let k = n - 1;
    if (enCours) { if (n === 12) k = maintenant.getMonth(); else if (n >= 52) k = Math.min(n - 1, semaineDuJour() - 1); else { k = 0; cur.v.forEach((x, i) => { if (x) k = i; }); } }
    const jusqua = (s, j) => (!s ? null : cumul ? (s.v[Math.min(j, s.v.length - 1)] || 0) : s.v.slice(0, j + 1).reduce((t, x) => t + x, 0));
    const totalAn = (s) => (cumul ? Math.max(0, ...s.v) : s.v.reduce((t, x) => t + x, 0));
    const ytd = jusqua(cur, k), ytdP = jusqua(prev, k), evo = ytdP ? ytd / ytdP - 1 : null;
    const unite = ((nombreDe(b.gros || '') || [])[1] || '').trim(), u = unite && !/^ce\b/.test(unite) ? ' ' + unite : '';
    const inverse = /indisponibilities|temporary/.test(b.id), ton = (e) => (e === null ? '' : (e >= 0) !== inverse ? 'hausse' : 'baisse');
    const periode = n === 12 ? (enCours ? 'à fin ' + MOIS_L[k] : 'sur l\'année') : n >= 52 ? (enCours ? 'à la semaine ' + (k + 1) : 'sur l\'année') : '';
    const tete = el('div', { class: 'mod-tete' },
      el('div', {}, el('div', { class: 'mod-lib' }, (cumul ? 'Cumul ' : 'Total ') + cur.an + ' ' + periode), el('div', { class: 'mod-val' }, court(ytd) + u)),
      evo !== null ? el('div', { class: 'mod-evo ' + ton(evo) }, (evo >= 0 ? '▲ +' : '▼ −') + fr(Math.abs(evo * 100), 1) + ' %', el('small', {}, 'vs ' + prev.an + ' à la même date (' + court(ytdP) + u + ')')) : null,
      prev ? el('div', { class: 'mod-ref' }, el('div', { class: 'mod-lib' }, prev.an + ' entier'), el('div', { class: 'mod-val petit' }, court(totalAn(prev)) + u)) : null);
    // courbes
    const L = largeurGraph(), H = 206, G = 40, D2 = 8, B = 174, HT = 150, pas = (L - G - D2) / n;
    const max = Math.max(1, ...[cur, prev, ...autres].filter(Boolean).flatMap((s) => s.v)) * 1.08, m = max / 1.08;
    const X = (i) => G + pas * (i + 0.5), Y = (v) => B - v / max * HT, pts = (s, fin) => s.v.slice(0, fin + 1).map((v, i) => [X(i), Y(v)]);
    const gid = 'dg' + Math.random().toString(36).slice(2, 9);
    let code = `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".32"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs>`;
    code += [0, 0.5, 1].map((r) => `<line x1="${G}" x2="${L - D2}" y1="${Y(m * r).toFixed(1)}" y2="${Y(m * r).toFixed(1)}" stroke="#e6e9f4"${r ? ' stroke-dasharray="3 5"' : ''}/><text x="${G - 7}" y="${(Y(m * r) + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#9aa3c0">${ech(court(m * r))}</text>`).join('');
    autres.forEach((s) => { code += `<path d="${lisse(pts(s, s.v.length - 1), B)}" fill="none" stroke="#cfd5e6" stroke-width="1.3"/>`; });
    if (prev) code += `<path d="${lisse(pts(prev, prev.v.length - 1), B)}" fill="none" stroke="#8f98b8" stroke-width="1.8" stroke-dasharray="5 5"/>`;
    const pc = pts(cur, k);
    if (pc.length) { const ligne = lisse(pc, B), z = pc[pc.length - 1]; code += `<path d="${ligne} L${z[0].toFixed(1)},${B} L${pc[0][0].toFixed(1)},${B} Z" fill="url(#${gid})"/><path d="${ligne}" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${z[0].toFixed(1)}" cy="${z[1].toFixed(1)}" r="4.5" fill="#fff" stroke="${c}" stroke-width="2.4"/>`; }
    code += Array.from({ length: n }, (_, i) => (n <= 12 || i % 4 === 0 ? `<text x="${X(i).toFixed(1)}" y="${B + 19}" text-anchor="middle" font-size="9.5" fill="${enCours && i === k ? '#111a66' : '#9aa3c0'}" font-weight="${enCours && i === k ? 800 : 500}">${abscisse(n, i)}</text>` : '')).join('');
    code += `<line class="guide" x1="0" x2="0" y1="${B - HT - 6}" y2="${B}" stroke="#111a66" stroke-opacity=".22" visibility="hidden"/>`;
    const svg = dessin(code, L, H), bulle = el('div', { class: 'mod-bulle' }), zone = el('div', { class: 'graph mod-graph' }, svg, bulle);
    const nomPer = (i) => (n === 12 ? MOIS_L[i].replace(/^./, (x) => x.toUpperCase()) : n >= 52 ? 'Semaine ' + (i + 1) : 'Période ' + (i + 1));
    svg.addEventListener('mousemove', (e) => {
      const r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width * L - G) / pas))), gl = svg.querySelector('.guide');
      gl.setAttribute('x1', X(i)); gl.setAttribute('x2', X(i)); gl.setAttribute('visibility', 'visible');
      const e2 = prev && i <= k && prev.v[i] ? cur.v[i] / prev.v[i] - 1 : null;
      bulle.replaceChildren(el('div', { class: 't' }, nomPer(i)), ...[cur, prev, ...autres].filter(Boolean).filter((s) => !(s === cur && i > k)).map((s) => el('div', { class: 'l' }, el('i', { style: 'background:' + (s === cur ? c : s === prev ? '#8f98b8' : '#cfd5e6') }), el('span', {}, String(s.an)), el('b', {}, fr(s.v[i] || 0) + u))), e2 !== null ? el('div', { class: 'e ' + ton(e2) }, (e2 >= 0 ? '+' : '−') + fr(Math.abs(e2 * 100), 1) + ' % vs ' + prev.an) : '');
      bulle.style.display = 'block'; const w = bulle.offsetWidth, px = X(i) / L * r.width; bulle.style.left = Math.max(0, Math.min(r.width - w, px - w / 2)) + 'px';
    });
    svg.addEventListener('mouseleave', () => { bulle.style.display = 'none'; const gl = svg.querySelector('.guide'); if (gl) gl.setAttribute('visibility', 'hidden'); });
    const leg = el('div', { class: 'leg' }, el('span', {}, el('i', { style: 'background:' + c }), el('b', {}, String(cur.an))), prev ? el('span', {}, el('i', { class: 'tiret' }), el('b', {}, String(prev.an))) : null, autres.map((s) => el('span', {}, el('i', { style: 'background:#cfd5e6' }), String(s.an))), menuAnnees(cle, toutes, vues));
    // évolution mois par mois
    let bande = null;
    if (prev && n === 12) {
      const mens = (s) => (cumul ? s.v.map((x, i) => x - (i ? s.v[i - 1] : 0)) : s.v), mc = mens(cur), mp = mens(prev);
      bande = el('div', { class: 'mod-bande', title: 'Évolution de chaque mois contre le même mois de ' + prev.an }, Array.from({ length: 12 }, (_, i) => {
        if (i > k) return el('div', { class: 'cel futur' }, el('span', {}, MOIS[i]), el('b', {}, '·'));
        const e3 = mp[i] ? mc[i] / mp[i] - 1 : null, f = e3 === null ? 0 : Math.min(1, Math.abs(e3) / 0.4), bon = ton(e3) === 'hausse';
        return el('div', { class: 'cel', title: MOIS_L[i] + ' ' + cur.an + ' : ' + fr(mc[i]) + u + ' · ' + prev.an + ' : ' + fr(mp[i]) + u, style: e3 === null ? null : 'background:' + (bon ? 'rgba(34,105,58,' : 'rgba(180,35,24,') + (0.08 + f * 0.3).toFixed(2) + ')' }, el('span', {}, MOIS[i]), el('b', {}, e3 === null ? '—' : (e3 >= 0 ? '+' : '−') + Math.round(Math.abs(e3 * 100)) + ' %'));
      }));
    }
    // répartition de l'année en cours
    let rep = null;
    if (cur.sets && cur.sets.length > 1) {
      const parts = cur.sets.map((s) => ({ nom: s.label, c: opaque(s.color), v: cumul ? (+(s.values || [])[Math.min(k, (s.values || []).length - 1)] || 0) : (s.values || []).slice(0, k + 1).reduce((t, x) => t + (+x || 0), 0) })), tot = parts.reduce((t, p) => t + p.v, 0);
      if (tot > 0) rep = el('div', { class: 'mod-pad' }, el('div', { class: 'mod-lib' }, 'Répartition ' + cur.an + ' ' + periode), el('div', { class: 'barre100' }, parts.filter((p) => p.v > 0).map((p) => el('i', { style: 'width:' + (p.v / tot * 100) + '%;background:' + p.c, title: p.nom + ' : ' + fr(p.v) + u }))), el('div', { class: 'leg2' }, parts.map((p) => el('span', {}, el('i', { style: 'background:' + p.c }), p.nom, el('b', {}, fr(p.v / tot * 100, 0) + ' %'), el('em', {}, court(p.v) + u)))));
    }
    return [tete, zone, leg, bande, rep];
  }
  // ---------------------------------------------------------------------------
  // Listes en « Fil (essai) » (29/11/2026, 7 h 54, Guillaume : « une autre approche également moderne… beaucoup plus design,
  // plus contemporain sur la forme ou sur l'ergonomie… c'est juste de la recherche » ; les tableaux restent l'affichage par
  // défaut). Mêmes lignes qu'Ulyss, présentées comme un fil : pastille de société, client en titre, détail en dessous,
  // échéance en clair (« dans 3 j », « il y a 45 j ») colorée selon l'urgence, regroupement par échéance, répartition par
  // société cliquable (filtre du bloc), total des montants, 8 lignes puis « Voir les autres », recherche dans toutes les listes.
  // ---------------------------------------------------------------------------
  const CLE_LARGEUR = 'ext-ulyss-dashboard2-largeur';
  let largeur = (() => { try { const v = localStorage.getItem(CLE_LARGEUR); return ['1', '2', '3', '4'].indexOf(v) >= 0 ? v : '2'; } catch (e) { return '2'; } })();
  const CLE_LISTES = 'ext-ulyss-dashboard2-listes';
  let listes = (() => { try { return localStorage.getItem(CLE_LISTES) === 'fil' ? 'fil' : 'tableau'; } catch (e) { return 'tableau'; } })();
  let rechercheTexte = '';
  const ouverts = new Set(), filtreCarte = {};
  const MOIS_U = { jan: 0, janv: 0, fév: 1, févr: 1, fevr: 1, mars: 2, avr: 3, mai: 4, juin: 5, juil: 6, août: 7, aout: 7, sept: 8, oct: 9, nov: 10, déc: 11, dec: 11 };
  const dateU = (t) => { const m = String(t || '').toLowerCase().match(/(\d{1,2})\s+([a-zéûô]+)\.?\s+(\d{4})/); return m && MOIS_U[m[2]] !== undefined ? new Date(+m[3], MOIS_U[m[2]], +m[1]) : null; };
  const sansAccent = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const montantDe = (t) => { const m = String(t).replace(/[\s  ]/g, '').replace('−', '-').match(/^(-?\d+(?:,\d+)?)€$/); return m ? +m[1].replace(',', '.') : null; };
  const initiales = (t) => (String(t).match(/[A-Za-zÀ-ÿ0-9]+/g) || ['?']).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  function filListe(b, aller) {
    const cols = b.colonnes.map((col, i) => ({ ...col, i })), ci = (g) => cols.filter((x) => x.genre === g);
    const avecSte = b.lignes.some((l) => l.ste || l.dossier), auj = new Date(); auj.setHours(0, 0, 0, 0);
    const tous = b.lignes.map((l) => {
      const v = (col) => (l.cellules[col.i] || {}).t || '', dCol = ci('date')[0], dt = dCol ? v(dCol) : '', parts = dt.split(/\s+-\s+/);
      const client = ci('client')[0], textes = ci('texte'), num = ci('numero')[0], mt = ci('montant')[0], et = ci('etat')[0], ty = ci('type')[0], su = ci('suivi')[0];
      const titre = client ? v(client) : textes.length ? v(textes[0]) : num ? v(num) : '';
      const sous = b.sansDetails ? [] : [num && (client || textes.length) ? v(num) : '', ...textes.filter((x) => client || x !== textes[0]).map(v), ...ci('nombre').map(v)].filter(Boolean);
      return { l, dt, d1: dateU(parts[0]), d2: dateU(parts[1] || parts[0]), titre, sous, montant: mt ? v(mt) : '', mtn: mt ? montantDe(v(mt)) : null, etat: et ? l.cellules[et.i] : null, type: ty ? v(ty) : '', suivi: su ? l.cellules[su.i] : null };
    });
    const fs = filtreCarte[b.id] || '';
    let lignes = fs ? tous.filter((x) => x.l.ste === fs) : tous;
    if (rechercheTexte) { const q = sansAccent(rechercheTexte); lignes = lignes.filter((x) => sansAccent([x.titre, ...x.sous, x.dt, x.montant, x.type, x.etat ? x.etat.t : ''].join(' ')).includes(q)); }
    // en-tête : répartition par société (cliquable) et total des montants
    const cpt = { FRA: 0, LDL: 0, BD: 0 }; tous.forEach((x) => { if (cpt[x.l.ste] !== undefined) cpt[x.l.ste]++; });
    const somme = tous.some((x) => x.mtn !== null) ? lignes.reduce((t, x) => t + (x.mtn || 0), 0) : null;
    const resume = (avecSte && (cpt.FRA + cpt.LDL + cpt.BD)) || somme !== null ? el('div', { class: 'fil-res' },
      avecSte ? el('div', { class: 'fil-repart' }, ['FRA', 'LDL', 'BD'].filter((s) => cpt[s]).map((s) => el('button', { class: 'fil-seg' + (fs === s ? ' on' : ''), style: 'flex:' + cpt[s] + ';--s:' + STES[s], title: fs === s ? 'Revoir toutes les sociétés' : 'N\'afficher que ' + s + ' dans ce bloc', onclick: () => { filtreCarte[b.id] = fs === s ? '' : s; dessiner(); } }, el('b', {}, s), String(cpt[s])))) : el('div', { style: 'flex:1' }),
      somme !== null ? (() => {
        // Montants des deux signes (ex. règlements en attente : 286 négatifs, 107 positifs le 29/11) : un total mélangé ne veut
        // rien dire, on montre les deux sommes séparément, sans interpréter le sens du signe.
        const neg = lignes.filter((x) => x.mtn < 0), pos = lignes.filter((x) => x.mtn > 0);
        if (neg.length && pos.length) return el('div', { class: 'fil-somme' }, 'Négatifs', el('b', {}, court(neg.reduce((t, x) => t + x.mtn, 0)) + ' €'), el('span', { class: 'fil-nb' }, neg.length), ' · Positifs', el('b', {}, court(pos.reduce((t, x) => t + x.mtn, 0)) + ' €'), el('span', { class: 'fil-nb' }, pos.length));
        return el('div', { class: 'fil-somme' }, fs || rechercheTexte ? 'Sélection' : 'Total', el('b', {}, fr(somme) + ' €'));
      })() : null) : null;
    // échéances : à venir (autorisations, besoins…) ou en attente depuis (règlements, échanges…)
    const datees = lignes.filter((x) => x.d1), futur = datees.filter((x) => x.d2 >= auj).length >= datees.length / 2;
    const jours = (x) => Math.round(((futur ? x.d1 : x.d2) - auj) / 86400000);
    // 29/11/2026, 15 h 14 (Guillaume) : échanges client et SAV gardent l'ordre d'Ulyss — le dernier échange du fil en haut —,
    // pour tout le monde : pas de regroupement par ancienneté, qui les remettait dans l'ordre de leur date de création.
    const avecGroupes = datees.length >= 4 && !ORDRE_ULYSS.has(b.id);
    const groupeDe = b.groupes ? (x) => b.groupes.de(x.l) : (x) => { if (!avecGroupes || !x.d1) return ''; const j = jours(x); if (futur) return j < 0 ? 'Date passée' : j <= 7 ? 'Dans les 7 jours' : j <= 15 ? 'Sous quinze jours' : 'Plus tard'; return -j > 60 ? 'Depuis plus de 60 jours' : -j > 30 ? 'Depuis 30 à 60 jours' : 'Depuis moins de 30 jours'; };
    const ordre = b.groupes ? b.groupes.ordre.concat(['']) : !avecGroupes ? [''] : futur ? ['Date passée', 'Dans les 7 jours', 'Sous quinze jours', 'Plus tard', ''] : ['Depuis plus de 60 jours', 'Depuis 30 à 60 jours', 'Depuis moins de 30 jours', ''];
    const quand = (x) => { if (!x.d1) return x.dt ? el('span', { class: 'fil-quand' }, x.dt) : null; const j = jours(x), t = j === 0 ? 'aujourd\'hui' : j === 1 ? 'demain' : j === -1 ? 'hier' : j > 0 ? 'dans ' + j + ' j' : 'il y a ' + (-j) + ' j'; const ton = futur ? (j <= 7 ? 'rouge' : j <= 15 ? 'orange' : '') : (-j > 60 ? 'rouge' : -j > 30 ? 'orange' : ''); return el('span', { class: 'fil-quand ' + ton, title: x.dt }, t); };
    const pastille = (x) => {
      if (!avecSte) return el('span', { class: 'ste av ini' }, initiales(x.titre));
      if (STES[x.l.ste]) return el('span', { class: 'ste av', style: 'background:' + STES[x.l.ste] }, x.l.ste);
      if (x.l.ste) return el('span', { class: 'ste av', style: 'background:' + (x.l.couleur || '#56608a') }, x.l.ste);
      return el('span', { class: 'ste av vide', 'data-dossier': x.l.dossier || null, title: 'Société en cours de lecture' }, '···');
    };
    const ligne = (x) => el('div', { class: 'fil-l', role: 'link', tabindex: '0', title: x.l.href ? 'Ouvrir dans Ulyss' : null, onclick: aller(x.l), onkeydown: (e) => { if (e.key === 'Enter') aller(x.l)(e); } },
      pastille(x),
      el('div', { class: 'fil-c' }, el('div', { class: 'fil-t' }, x.titre || '—'), x.sous.length ? el('div', { class: 'fil-s' }, x.sous.join(' · ')) : null, x.suivi && x.suivi.puces && x.suivi.puces.length ? el('div', { class: 'puces' }, x.suivi.puces.map((p) => el('span', { title: p[1] || null }, p[0]))) : null),
      // 22/12/2026, 07 h 56 (Guillaume) : bloc « Déplacements » — partie droite alignée en colonnes de largeur fixe (départ, dates,
      // équipe jusqu'à 6 portraits, départements jusqu'à 5), quel que soit le contenu de la ligne.
      x.l.depts !== undefined ? el('div', { style: 'flex:none;display:grid;grid-template-columns:215px 160px 196px 172px;align-items:center;column-gap:10px' },
        el('div', { style: 'justify-self:start' }, x.etat && x.etat.t ? el('span', { class: 'pil ' + x.etat.ton }, x.etat.t) : null),
        el('div', { style: 'justify-self:start' }, x.dt ? el('span', { class: 'pil' }, x.dt) : null),
        el('div', { style: 'justify-self:start;overflow:hidden' }, vignettes(x.l.equipe)),
        el('div', { style: 'justify-self:start' }, x.l.depts.length ? pastillesDepts(x.l.depts.slice(0, 5)) : null))
      : el('div', { class: 'fil-d' }, x.montant ? el('div', { class: 'fil-m' + (x.mtn < 0 ? ' neg' : '') }, x.montant) : null, el('div', { class: 'fil-tags' }, x.etat && x.etat.t ? el('span', { class: 'pil ' + x.etat.ton }, x.etat.t) : null, x.type ? el('span', { class: 'pil' }, x.type) : null, quand(x))),
      x.l.equipe !== undefined && x.l.depts === undefined ? el('div', { style: 'flex:none;margin-left:8px' }, vignettes(x.l.equipe)) : null,
      nbPhotos(x.l), el('span', { class: 'fil-va' }, '›'));
    const tout = ouverts.has(b.id) || !!rechercheTexte, limite = tout ? Infinity : 8; let n = 0;
    const contenu = ordre.flatMap((g) => { const xs = lignes.filter((x) => groupeDe(x) === g); if (!xs.length) return []; const vis = xs.filter(() => n++ < limite); if (!vis.length) return []; return [g ? el('div', { class: 'fil-g' }, g, el('span', {}, xs.length)) : null, ...vis.map(ligne)]; });
    const reste = lignes.length - Math.min(lignes.length, limite);
    return [resume,
      lignes.length ? el('div', { class: 'fil' }, contenu) : el('div', { class: 'rien' }, el('b', {}, rechercheTexte ? 'Aucun résultat' : 'Rien pour ' + fs), rechercheTexte ? 'Rien ne correspond à « ' + rechercheTexte + ' » dans ce bloc.' : 'Les autres lignes concernent d\'autres sociétés.'),
      reste > 0 ? el('button', { class: 'fil-plus', onclick: () => { ouverts.add(b.id); dessiner(); } }, reste === 1 ? 'Voir la dernière ligne' : 'Voir les ' + reste + ' autres') : ouverts.has(b.id) && lignes.length > 8 && !rechercheTexte ? el('button', { class: 'fil-plus', onclick: () => { ouverts.delete(b.id); dessiner(); } }, 'Réduire') : null];
  }
  function graphique(g, cle, b) { return style === 'moderne' && b ? graphiqueModerne(g, cle, b) : graphiqueClassique(g, cle); }
  function graphiqueClassique(g, cle) {
    let D = g.donnees.datasets; const L = largeurGraph(), H = 230, G = 44, B = 196;
    let choixAns = null;
    if (g.type !== 'doughnut' && D.length && D.every((d) => anDe(d) !== null)) {
      const toutes = [...new Set(D.map(anDe))].sort((a, b) => a - b), vues = (anneesVues[cle] || toutes.slice(-2)).filter((a) => toutes.indexOf(a) >= 0);
      D = D.filter((d) => vues.indexOf(anDe(d)) >= 0).sort((a, b) => anDe(a) - anDe(b));
      choixAns = menuAnnees(cle, toutes, vues);
    }
    if (g.type === 'doughnut') {
      // Ulyss mêle parfois deux lectures dans le même anneau (libre / occupé, puis l'occupé détaillé par société) : le détail est mis à part.
      const tous = D.map((d) => ({ nom: d.label, v: +(d.values || d.data || [0])[0] || 0, c: opaque(d.color) })), parSte = tous.filter((p) => NOMS_STE[String(p.nom).toLowerCase()]), mixte = parSte.length && parSte.length < tous.length;
      const parts = mixte ? tous.filter((p) => parSte.indexOf(p) < 0) : tous, tot = parts.reduce((s, p) => s + p.v, 0) || 1; let a = -Math.PI / 2;
      const arcs = parts.filter((p) => p.v > 0).map((p) => { const b = a + p.v / tot * Math.PI * 2 - 0.0001, gr = b - a > Math.PI ? 1 : 0, pt = (r, t) => (90 + r * Math.cos(t)).toFixed(2) + ' ' + (90 + r * Math.sin(t)).toFixed(2); const ch = `<path d="M${pt(80, a)}A80 80 0 ${gr} 1 ${pt(80, b)}L${pt(52, b)}A52 52 0 ${gr} 0 ${pt(52, a)}Z" fill="${p.c}"><title>${ech(p.nom)} : ${fr(p.v)} (${fr(p.v / tot * 100, 1)} %)</title></path>`; a = b + 0.0001; return ch; }).join('');
      const svg = dessin(arcs + `<text x="90" y="88" text-anchor="middle" font-size="20" font-weight="800" fill="#111a66">${ech(court(tot))}</text><text x="90" y="106" text-anchor="middle" font-size="10" fill="#6b7392">${ech(g.centre || 'au total')}</text>`, 180, 180); svg.style.width = '170px'; svg.style.flex = 'none';
      return [el('div', { class: 'anneau' }, svg, el('table', {}, el('tbody', {}, parts.map((p) => el('tr', {}, el('td', {}, el('i', { style: 'display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:8px;background:' + p.c }), p.nom), el('td', { class: 'd montant' }, fr(p.v)), el('td', { class: 'd' }, fr(p.v / tot * 100, 1) + ' %'))), mixte ? [el('tr', {}, el('td', { colspan: '3', style: 'font-size:10.5px;font-weight:800;color:#8088a8;text-transform:uppercase;letter-spacing:.05em;padding-top:12px' }, 'Par société')), parSte.map((p) => el('tr', {}, el('td', {}, el('span', { class: 'ste', style: 'background:' + (STES[nomSte(p.nom)] || p.c) + ';margin-right:8px' }, nomSte(p.nom)), p.nom), el('td', { class: 'd montant' }, fr(p.v)), el('td', { class: 'd' }, fr(p.v / tot * 100, 1) + ' %')))] : null))), null];
    }
    const grille = (max) => [0, 0.5, 1].map((k) => `<line x1="${G}" x2="${L}" y1="${B - k * 170}" y2="${B - k * 170}" stroke="#eef1fa"/><text x="${G - 6}" y="${B - k * 170 + 3.5}" text-anchor="end" font-size="9.5" fill="#8088a8">${ech(court(max * k))}</text>`).join('');
    const etiq = (n, pas) => Array.from({ length: n }, (_, i) => (n <= 12 || i % 4 === 0 ? `<text x="${G + pas * (i + 0.5)}" y="${B + 15}" text-anchor="middle" font-size="9.5" fill="#8088a8">${abscisse(n, i)}</text>` : '')).join('');
    if (g.type === 'stack-bars') {
      const n = Math.max(1, ...D.map((d) => Math.max(0, ...(d.sets || []).map((s) => (s.values || []).length)))), pas = (L - G) / n, lb = Math.max(1, (pas * 0.82) / D.length);
      const somme = (d, i) => (d.sets || []).reduce((s, x) => s + Math.max(0, +x.values[i] || 0), 0), max = Math.max(1, ...D.flatMap((d) => Array.from({ length: n }, (_, i) => somme(d, i))));
      const op = (k) => (D.length === 1 ? 1 : 0.28 + 0.72 * k / (D.length - 1));
      let code = grille(max);
      D.forEach((d, k) => { for (let i = 0; i < n; i++) { let y = B; (d.sets || []).forEach((s) => { const v = Math.max(0, +s.values[i] || 0), h = v / max * 170; if (h <= 0) return; y -= h; code += `<rect x="${(G + pas * i + pas * 0.09 + lb * k).toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0.8, lb - (lb > 4 ? 1.2 : 0)).toFixed(1)}" height="${h.toFixed(1)}" fill="${opaque(s.color)}" opacity="${op(k).toFixed(2)}"><title>${abscisse(n, i)} ${ech(d.annee)} · ${ech(s.label)} : ${fr(v)}</title></rect>`; }); } });
      const series = [...new Map(D.flatMap((d) => (d.sets || []).map((s) => [s.label, opaque(s.color)]))).entries()];
      return [el('div', { class: 'graph' }, dessin(code + etiq(n, pas), L, H)), el('div', { class: 'leg' }, series.map((s) => el('span', {}, el('i', { style: 'background:' + s[1] }), s[0])), D.map((d, k) => el('span', {}, el('i', { style: 'background:#111a66;opacity:' + op(k) }), el('b', {}, d.annee), d.header ? ' · ' + d.header : '')), choixAns)];
    }
    // « mixed » : une série par année, en courbe ou en barres
    const n = Math.max(1, ...D.map((d) => (d.data || []).length)), pas = (L - G) / n, max = Math.max(1, ...D.flatMap((d) => (d.data || []).map((v) => +v || 0)));
    const barres = D.filter((d) => d.type === 'bar'); let code = grille(max);
    barres.forEach((d, k) => { const lb = (pas * 0.7) / barres.length; (d.data || []).forEach((v, i) => { const h = (+v || 0) / max * 170; code += `<rect x="${(G + pas * i + pas * 0.15 + lb * k).toFixed(1)}" y="${(B - h).toFixed(1)}" width="${Math.max(1, lb - 1).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${opaque(d.color)}"><title>${abscisse(n, i)} ${ech(d.label)} : ${fr(+v || 0)}</title></rect>`; }); });
    D.filter((d) => d.type !== 'bar').forEach((d) => { const pts = (d.data || []).map((v, i) => [G + pas * (i + 0.5), B - (+v || 0) / max * 170, +v || 0]); code += `<polyline points="${pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="none" stroke="${opaque(d.color)}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>` + pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="#fff" stroke="${opaque(d.color)}" stroke-width="1.8"><title>${abscisse(n, i)} ${ech(d.label)} : ${fr(p[2])}</title></circle>`).join(''); });
    return [el('div', { class: 'graph' }, dessin(code + etiq(n, pas), L, H)), el('div', { class: 'leg' }, D.map((d) => el('span', {}, el('i', { style: 'background:' + opaque(d.color) }), el('b', {}, d.label), d.legendHeader ? ' · ' + beau(d.legendHeader) : '')), choixAns)];
  }
  // ---------------------------------------------------------------------------
  // Taux de transformation : calcul Limo Dem à la place du chiffre d'Ulyss (28/11/2026, 19 h 37, choix de Guillaume).
  // Le bloc d'Ulyss ne compte « validé » que l'état « Dates à programmer » : les dossiers planifiés ou réalisés en sortent
  // (relevé : claude/ulyss-dashboard-taux-transformation.md). Ici : compteur « Dossiers (n) » de la liste des dossiers,
  // déménagements créés dans l'année, une lecture par état (9 lectures, 3 à la fois), avec le filtre de société de l'écran.
  // Règles : claude/ulyss-reporting-commercial-modele.md — signé = Dates à programmer, Attente de groupage, Planning Ok,
  // LV Ok, Réalisé ; perdu = Sans Suite + Devisé de plus de deux mois ; Brouillon, RDV, Annulé, Clôturé hors suivi.
  // ---------------------------------------------------------------------------
  const PEREMPTION_J = 60;
  // 28/11/2026, 19 h 49 (Guillaume, option B) : le taux vient d'abord du RELEVÉ QUOTIDIEN des dossiers (serveur commercial/,
  // fait une fois par jour par le premier poste connecté) : affichage immédiat, taux en nombre et en valeur, re-devis
  // regroupés, détail par société, sans rien relire dans Ulyss. À défaut de relevé (serveur absent, relevé jamais fait,
  // société hors déménagement), on retombe sur le comptage direct de la liste des dossiers (9 lectures).
  const EXT = (() => { try { return typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id ? chrome.runtime : null; } catch (e) { return null; } })();
  function demander(msg) {
    if (window.__extUlyssRdvEssai) return window.__extUlyssRdvEssai(msg);
    if (!EXT) return Promise.resolve({ ok: false });
    // 29/11/2026, 20 h 13 : après une mise à jour automatique, une page restée ouverte n'a plus de lien avec l'extension
    // (le message part dans le vide). On le dit clairement au lieu de « pas de réponse ».
    const RECHARGER = 'l\'extension vient d\'être mise à jour : recharger la page (F5)';
    return new Promise((ok) => { try { if (!chrome.runtime || !chrome.runtime.id) return ok({ ok: false, motif: RECHARGER }); EXT.sendMessage(msg, (r) => { const err = chrome.runtime.lastError; ok(r || { ok: false, motif: err ? RECHARGER : '' }); }); } catch (e) { ok({ ok: false, motif: RECHARGER }); } });
  }
  let alerteTableau = '';
  let releve = null;   // { quand, donnees } : relevé gardé 10 minutes tant que l'écran reste ouvert
  async function lireReleve() {
    if (releve && Date.now() - releve.quand < 600000) return releve.donnees;
    const r = await demander({ type: 'gc-rdv', cible: 'commercial', donnees: { instance: location.hostname, action: 'lire' } });
    const d = r && r.ok && r.corps && r.corps.ok && r.corps.fait && r.corps.dossiers ? r.corps : null;
    releve = { quand: Date.now(), donnees: d }; return d;
  }
  const SIGNES = [3, 10, 4, 5, 6], HORS = [0, 1, 7, 8, 11], LETTRE_STE = { 1: 'F', 2: 'L', 3: 'B' };
  /** Taux d'une année d'après le relevé : { tous, parSte: { F, L, B } } ; un re-devis (_2, _3) = une seule affaire. */
  function tauxDuReleve(d, an, auj) {
    const parRacine = {};
    Object.keys(d.dossiers).forEach((ref) => { const m = ref.match(/^(DGT[CD]([FLB])\d{4}-\d{3})(?:_(\d+))?$/), x = d.dossiers[ref]; if (!m || !x || String(x.c).slice(0, 4) !== String(an)) return; const rang = +(m[3] || 1); if (!parRacine[m[1]] || parRacine[m[1]].rang < rang) parRacine[m[1]] = { rang, s: m[2], c: x.c, t: +x.t || 0, e: +x.e || 0 }; });
    const vide = () => ({ emis: 0, emisHT: 0, signes: 0, signesHT: 0, jeu: 0, muets: 0, ss: 0, realises: 0, hors: 0 }), tous = vide(), parSte = { F: vide(), L: vide(), B: vide() };
    Object.values(parRacine).forEach((a) => [tous, parSte[a.s]].forEach((r) => {
      if (HORS.indexOf(a.e) >= 0) { r.hors++; return; }
      r.emis++; r.emisHT += a.t;
      if (SIGNES.indexOf(a.e) >= 0) { r.signes++; r.signesHT += a.t; if (a.e === 6) r.realises++; }
      else if (a.e === 9) r.ss++;
      else if ((new Date(auj) - new Date(a.c)) / 86400000 > PEREMPTION_J) r.muets++; else r.jeu++;
    }));
    return { tous, parSte };
  }
  const isoJ = (d) => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  async function compterDossiers(an, extra) {
    const q = '/contracts/filter?filter_contract%5Bcontractable_type_models%5D%5B%5D=MovingContract&filter_contract%5Bcreated_after%5D=' + an + '-01-01' + (choix.ste ? '&filter_contract%5Bstructure_ids%5D%5B%5D=' + encodeURIComponent(choix.ste) : '') + extra;
    const r = await fetch(q, { credentials: 'same-origin', headers: { Accept: 'text/html' } });
    if (!r.ok) throw new Error('Ulyss a répondu ' + r.status);
    const m = (await r.text()).replace(/<select[\s\S]*?<\/select>/gi, '').match(/Dossiers\s*\(\s*([\d\s\u00a0\u202f]+)\)/);
    if (!m) throw new Error('compteur de la liste des dossiers introuvable');
    return +m[1].replace(/\D/g, '');
  }
  async function tauxReel(b, an) {
    const auj = new Date(), cetteAnnee = auj.getFullYear(); an = an || cetteAnnee;
    const fin = an === cetteAnnee ? isoJ(auj) : an + '-12-31', lim = new Date(auj); lim.setDate(lim.getDate() - PEREMPTION_J);
    const seuil = isoJ(lim) < fin ? isoJ(lim) : fin, avant = '&filter_contract%5Bcreated_before%5D=', etat = '&filter_contract%5Bstate_ids%5D%5B%5D=';
    const cible = () => (blocs || []).find((x) => x.id === b.id);
    const poser = (o) => { const c = cible(); if (!c) return; Object.assign(c, { titre: 'Taux de transformation', total: null, table: false, figure: true, lignes: [], colonnes: [], chiffres: [], erreur: '', menus: [{ courant: String(an), choix: [0, 1, 2, 3].map((i) => [String(cetteAnnee - i), '#an=' + (cetteAnnee - i)]) }], choisi: {} }, o); dessiner(); };
    poser({ gros: '…', note: 'calcul en cours…', graphiques: [], info: '', tableau: null, lien: null });
    try {
      const d = await lireReleve(), lettre = choix.ste ? LETTRE_STE[choix.ste] : '';
      if (d && (!choix.ste || lettre) && an >= cetteAnnee - 1) {
        const T = tauxDuReleve(d, an, isoJ(auj)), r = lettre ? T.parSte[lettre] : T.tous, tr = r.signes + r.ss + r.muets, pc = (a, b2) => (b2 ? Math.round(a / b2 * 100) + ' %' : '—');
        if (r.emis || r.hors) {
          const noms = { F: 'FRA', L: 'LDL', B: 'BD' };
          poser({
            menus: [{ courant: String(an), choix: [0, 1].map((i) => [String(cetteAnnee - i), '#an=' + (cetteAnnee - i)]) }],
            gros: pc(r.signes, r.emis),
            note: r.emis ? 'des devis émis sont signés (' + fr(r.signes) + ' sur ' + fr(r.emis) + ') · ' + pc(r.signesHT, r.emisHT) + ' en valeur · ' + pc(r.signes, tr) + ' des dossiers tranchés' : 'aucun devis émis en ' + an,
            graphiques: r.emis ? [{ type: 'doughnut', centre: 'devis émis', donnees: { datasets: [{ label: 'Signés', values: [r.signes], color: '#22693a' }, { label: 'En jeu (devisés depuis moins de deux mois)', values: [r.jeu], color: '#1d4fd7' }, { label: 'Sans réponse depuis plus de deux mois', values: [r.muets], color: '#f0b9a6' }, { label: 'Sans suite', values: [r.ss], color: '#8f1d14' }] } }] : [],
            tableau: lettre ? null : { entetes: ['Société', 'Devis émis', 'Signés', 'Taux', 'En valeur', 'Signé HT'], lignes: ['F', 'L', 'B'].map((k) => { const x = T.parSte[k]; return [noms[k], fr(x.emis), fr(x.signes), pc(x.signes, x.emis), pc(x.signesHT, x.emisHT), court(x.signesHT) + ' €']; }) },
            lien: document.getElementById('ext-ulyss-raccourci-commercial') ? ['Voir le détail dans « Activité commerciale »', '#activite-commerciale'] : null,
            info: 'Relevé des dossiers du ' + String(d.fait).split('-').reverse().join('/') + ' : déménagements créés en ' + an + (lettre ? ', ' + noms[lettre] : ', trois sociétés') + ', re-devis regroupés. Réalisés : ' + fr(r.realises) + '. Hors suivi (brouillon, rendez-vous, annulé, clôturé) : ' + fr(r.hors) + '. Ce bloc remplace le chiffre d\'Ulyss, qui ne compte pas les dossiers planifiés ou réalisés.',
          });
          return;
        }
      }
    } catch (e) { /* comptage direct ci-dessous */ }
    try {
      const demandes = [['total', avant + fin], ['devise', avant + fin + etat + 2], ['ancien', seuil < an + '-01-01' ? null : avant + seuil + etat + 2], ['s3', avant + fin + etat + 3], ['s10', avant + fin + etat + 10], ['s4', avant + fin + etat + 4], ['s5', avant + fin + etat + 5], ['s6', avant + fin + etat + 6], ['ss', avant + fin + etat + 9]];
      const n = {}; let i = 0;
      const ouvrier = async () => { while (i < demandes.length) { const d = demandes[i++]; n[d[0]] = d[1] === null ? 0 : await compterDossiers(an, d[1]); } };
      await Promise.all([ouvrier(), ouvrier(), ouvrier()]);
      const signes = n.s3 + n.s10 + n.s4 + n.s5 + n.s6, emis = signes + n.devise + n.ss, jeu = n.devise - n.ancien, tranches = signes + n.ss + n.ancien;
      poser({
        gros: emis ? Math.round(signes / emis * 100) + ' %' : '—',
        note: emis ? 'des devis émis sont signés (' + fr(signes) + ' sur ' + fr(emis) + ') · ' + (tranches ? Math.round(signes / tranches * 100) + ' % des dossiers tranchés' : '') : 'aucun devis émis en ' + an,
        graphiques: emis ? [{ type: 'doughnut', centre: 'devis émis', donnees: { datasets: [{ label: 'Signés', values: [signes], color: '#22693a' }, { label: 'En jeu (devisés depuis moins de deux mois)', values: [jeu], color: '#1d4fd7' }, { label: 'Sans réponse depuis plus de deux mois', values: [n.ancien], color: '#f0b9a6' }, { label: 'Sans suite', values: [n.ss], color: '#8f1d14' }] } }] : [],
        info: 'Calcul Limo Dem sur la liste des dossiers : déménagements créés du 01/01/' + an + ' au ' + fin.split('-').reverse().join('/') + (choix.ste ? ', société filtrée' : ', toutes sociétés') + '. Réalisés : ' + fr(n.s6) + '. Hors suivi (brouillon, rendez-vous, annulé, clôturé) : ' + fr(n.total - emis) + '. Chaque version d\'un re-devis compte. Ce bloc remplace le chiffre d\'Ulyss, qui ne compte pas les dossiers planifiés ou réalisés.',
      });
    } catch (e) { poser({ gros: '', note: '', graphiques: [], erreur: 'calcul du taux impossible (' + (e.message || e) + ')' }); }
  }
  /** Relit un seul bloc avec les paramètres d'un menu d'Ulyss (semaine / mois, CA / nombre, dépôt, année…). */
  async function relireBloc(b, href, rang, libelle) {
    if (/^#an=\d{4}$/.test(href)) { tauxReel(b, +href.slice(4)); return; }
    try {
      const u = new URL(href, location.origin), base = new URL(b.src, location.origin);
      base.searchParams.forEach((v, k) => { if (!u.searchParams.has(k)) u.searchParams.set(k, v); });
      const n = lireBloc(b.id, await html(u.pathname + u.search, b.id)); n.src = b.src; n.large = b.large; n.choisi = { ...(b.choisi || {}), [rang]: libelle };
      blocs[blocs.indexOf(b)] = n;
    } catch (e) { b.erreur = String(e.message || e); }
    dessiner();
  }
  /* 03/12/2026, 17 h 56 (Guillaume, impayés) : « une petite icône avec un filtre pour inverser » l'ordre de la liste. Bloc qui le
     propose : b.ordre = { cle (localStorage), recents (ordre affiché : true = plus récents d'abord) }. Le choix reste sur le poste. */
  /* Plein écran d'un bloc (28/12/2026, 8 h 33, Guillaume : « ajoute sur la droite un bouton icône plein écran pour faire
     apparaître chaque élément du dashboard en plein écran »). Le bloc lui-même passe en position fixe par-dessus tout Ulyss
     (barre latérale comprise) : rien n'est recopié, donc le contenu reste vivant (mail ouvert, bascule du taux de charge…).
     Sortie : même bouton, ou Échap. L'état survit aux redessins du tableau de bord, pas au rechargement de la page. */
  let blocPlein = '';
  const ICONE_PLEIN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/></svg>';
  const ICONE_REDUIRE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5"/></svg>';
  function habillerPlein(bouton, on) {
    bouton.innerHTML = on ? ICONE_REDUIRE : ICONE_PLEIN;
    bouton.title = on ? 'Quitter le plein écran (Échap)' : 'Afficher ce bloc en plein écran';
    bouton.setAttribute('aria-label', bouton.title); bouton.setAttribute('aria-pressed', String(on));
  }
  function appliquerPlein() {
    const zone = ecran && ecran.shadowRoot.querySelector('.page'); if (!zone) return;
    let trouve = false;
    zone.querySelectorAll('.blocs > section.carte').forEach((c) => {
      const on = !!blocPlein && c.id === 'bloc-' + blocPlein; if (on) trouve = true;
      c.classList.toggle('plein', on);
      const b = c.querySelector(':scope > .tete > .pe'); if (b) habillerPlein(b, on);
    });
    if (!trouve) blocPlein = '';
    zone.classList.toggle('avec-plein', trouve);
  }
  function boutonPlein(b) {
    const bouton = el('button', { class: 'pe', type: 'button', onclick: (e) => { e.stopPropagation(); blocPlein = blocPlein === b.id ? '' : b.id; appliquerPlein(); } });
    habillerPlein(bouton, blocPlein === b.id);
    return bouton;
  }
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !blocPlein || popPhotos || window.__extUlyssMailOuvert) return;
    const a = (ecran && ecran.shadowRoot.activeElement) || null;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;      // Échap dans un champ : laissé au champ
    blocPlein = ''; appliquerPlein();
  });
  function boutonOrdre(b) {
    const r = b.ordre.recents;
    return el('button', { class: 'ordre', type: 'button', title: r ? 'Plus récents d\'abord — cliquer pour voir les plus anciens d\'abord' : 'Plus anciens d\'abord — cliquer pour voir les plus récents d\'abord', 'aria-label': 'Inverser l\'ordre de la liste',
      onclick: (e) => { e.stopPropagation(); b.ordre.recents = !r; b.lignes.reverse(); try { localStorage.setItem(b.ordre.cle, b.ordre.recents ? 'recents' : 'anciens'); } catch (x) {} const v = e.currentTarget.closest('section.carte'); if (v) v.replaceWith(carte(b)); } },
      (() => { const i = document.createElement('span'); i.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4v16M4 17l3 3 3-3"/><path d="M17 20V4M14 7l3-3 3 3"/></svg>'; return i.firstChild; })(),
      el('span', {}, r ? 'Récents' : 'Anciens'));
  }
  function carte(b) {
    const c = themeDe(b.id)[1], avecSte = b.lignes.some((l) => l.ste) || b.lignes.some((l) => l.dossier);
    const cols = b.colonnes.map((col, i) => ({ ...col, i })).filter((col) => col.genre !== 'ste' && col.genre !== 'lien');
    const droite = (g) => g === 'montant' || g === 'nombre';
    const cellule = (col, x) => {
      if (!x) return el('td', {});
      if (col.genre === 'suivi') return el('td', {}, el('div', { class: 'puces' }, x.puces.map((p) => el('span', { title: p[1] || null }, p[0]))));
      if (col.genre === 'etat') return el('td', {}, x.t ? el('span', { class: 'pil ' + x.ton }, x.t) : '');
      if (col.genre === 'type') return el('td', {}, x.t ? el('span', { class: 'pil' }, x.t) : '');
      if (col.genre === 'equipe') return el('td', {}, vignettes(x.equipe));
      if (col.genre === 'depts') return el('td', {}, pastillesDepts(x.depts));
      return el('td', { class: (droite(col.genre) ? 'd ' : '') + col.genre + (col.genre === 'montant' && /^\s*[-−]/.test(x.t) ? ' neg' : '') }, x.t);
    };
    const aller = (l) => (e) => { if (!l.href || (e.target.closest && e.target.closest('a'))) return; if (e.ctrlKey || e.metaKey) window.open(l.href, '_blank'); else location.href = l.href; };
    const menus = b.menus && b.menus.length ? el('div', { class: 'menus' }, b.menus.map((m, rang) => { const ici = (b.choisi || {})[rang] || m.courant || 'Choisir'; const s = el('select', { 'aria-label': 'Option du graphique', onchange: () => { s.disabled = true; relireBloc(b, s.value, rang, s.options[s.selectedIndex].textContent); } }, el('option', { value: '' }, ici), m.choix.filter((x) => x[0] !== ici).map((x) => el('option', { value: x[1] }, x[0]))); return s; })) : null;
    let corps;
    if (b.erreur) corps = el('div', { class: 'rien err' }, 'Bloc illisible : ' + b.erreur + '.');
    else if (b.noeud) corps = b.noeud();   // bloc dessiné par l'extension elle-même (taux de charge)
    else if (b.table && listes === 'fil' && b.lignes.length) corps = filListe(b, aller);
    else if (b.table) corps = !b.lignes.length ? el('div', { class: 'rien' }, el('b', {}, b.vide ? b.vide[0] : 'Rien à traiter'), b.vide ? b.vide[1] : 'Ce bloc est vide dans Ulyss.') :
      el('div', { class: 'liste' }, el('table', {},
        el('thead', {}, el('tr', {}, avecSte ? el('th', {}, 'Ste') : null, cols.map((col) => el('th', { class: droite(col.genre) ? 'd' : '' }, col.nom)), el('th', {}))),
        el('tbody', {}, b.lignes.flatMap((l, k) => (b.groupes && (k === 0 || b.groupes.de(b.lignes[k - 1]) !== b.groupes.de(l)) ? [el('tr', { class: 'groupe' }, el('td', { colspan: String(cols.length + (avecSte ? 2 : 1)), style: 'font-weight:700;font-size:12px;color:#0f766e;background:#f0fdfa;padding:6px 10px' }, b.groupes.de(l)))] : []).concat([el('tr', { onclick: aller(l), title: l.href ? 'Ouvrir dans Ulyss' : null },
          avecSte ? el('td', {}, STES[l.ste] ? el('span', { class: 'ste', style: 'background:' + STES[l.ste] }, l.ste) : l.ste ? el('span', { class: 'ste', style: 'background:' + (l.couleur || '#56608a') }, l.ste) : el('span', { class: 'ste vide', 'data-dossier': l.dossier || null, title: 'Société en cours de lecture' }, '···')) : null,
          cols.map((col) => cellule(col, l.cellules[col.i])),
          el('td', { class: 'va' }, nbPhotos(l), l.href ? el('a', { href: l.href, 'aria-label': 'Ouvrir dans Ulyss' }, '›') : ''))])))));
    else corps = [
      b.gros ? el('div', { class: 'gros' }, el('b', {}, beau(b.gros)), el('span', {}, b.note)) : null,
      b.chiffres.length ? el('div', { class: 'stats' }, b.chiffres.map((k) => el('div', { class: 'stat' }, el('div', { class: 'n' }, k.nom), el('div', { class: 'v' + (k.rouge ? ' rouge' : '') }, k.valeur), k.plus ? el('div', { class: 'p' }, k.plus) : null))) : null,
      b.graphiques.flatMap((g, i) => graphique(g, b.id + '/' + i, b)),
      b.tableau ? el('div', { style: 'padding:0 20px 14px' }, el('table', { class: 'mini' }, el('thead', {}, el('tr', {}, b.tableau.entetes.map((t, i) => el('th', { class: i ? 'd' : '' }, t)))), el('tbody', {}, b.tableau.lignes.map((l) => el('tr', {}, l.map((v, i) => el('td', { class: i ? 'd' + (i === 3 ? ' montant' : '') : '' }, i === 0 && STES[v] ? el('span', { class: 'ste', style: 'background:' + STES[v] }, v) : v))))))) : null,
      b.lien ? el('div', { style: 'padding:0 20px 14px' }, el('a', { class: 'detail', href: b.lien[1], onclick: (e) => { e.preventDefault(); const a = document.getElementById('ext-ulyss-raccourci-commercial'); if (a) a.click(); } }, b.lien[0] + ' ›')) : null,
      !b.gros && !b.chiffres.length && !b.graphiques.length ? el('div', { class: 'rien' }, 'Ce bloc ne contient rien que l\'extension sache lire : ouvrez le tableau de bord d\'Ulyss pour le voir.') : null];
    const seulsChiffres = b.chiffres.length && !b.graphiques.length && !(b.lignes && b.lignes.length) && !b.tableau;
    return el('section', { class: 'carte' + (b.large || (!b.demi && b.chiffres.length && !b.graphiques.length) ? ' large' : '') + (seulsChiffres ? ' chiffres' : '') + (blocPlein === b.id ? ' plein' : ''), id: 'bloc-' + b.id, style: '--c:' + c },
      el('div', { class: 'tete' }, el('div', { class: 'ico' }, icone(b.id, b)), el('h2', {}, b.titre), menus, b.actionTete ? b.actionTete() : null, b.ordre && b.lignes && b.lignes.length > 1 ? boutonOrdre(b) : null, b.total !== null && b.total !== undefined ? el('span', { class: 'nb' }, b.total) : null, boutonPlein(b)),
      corps,
      b.table && b.lignes.length !== b.total && !b.erreur ? el('div', { class: 'pied' }, b.lignes.length + ' lignes affichées par Ulyss sur ' + b.total + '.') : null,
      b.info && !b.erreur ? el('div', { class: 'pied' }, b.info) : null);
  }
  /** Ce que montre la tuile du bandeau : le compteur d'une liste, sinon le chiffre principal du bloc. */
  function resume(b) {
    if (b.total !== null && b.total !== undefined) return String(b.total);
    const t = b.gros || (b.chiffres[0] || {}).valeur || '', m = nombreDe(t);
    if (m && !/^[KM]\b/i.test(m[1])) return court(m[0]) + (m[1] ? (/[kM]$/.test(court(m[0])) ? '' : ' ') + m[1] : '');
    if (t) return t;
    const g = b.graphiques[0]; if (g && g.type === 'doughnut') { const p = g.donnees.datasets.map((d) => +(d.values || [0])[0] || 0), tot = p.reduce((s, v) => s + v, 0); const occ = g.donnees.datasets.filter((d) => /^occup/i.test(d.label)).reduce((s, d) => s + (+(d.values || [0])[0] || 0), 0), princ = g.donnees.datasets.filter((d) => !NOMS_STE[String(d.label).toLowerCase()]).reduce((s, d) => s + (+(d.values || [0])[0] || 0), 0); if (princ && occ && /occupation/.test(b.id)) return fr(occ / princ * 100, 0) + ' %'; }
    return '›';
  }
  /** Badges de société renseignés sur place, sans redessiner l'écran (le défilement n'est pas interrompu). */
  function poserBadges() {
    if (!ecran) return;
    ecran.shadowRoot.querySelectorAll('.ste.vide[data-dossier]').forEach((e) => { const s = societes[e.dataset.dossier]; if (!STES[s]) return; e.classList.remove('vide'); e.style.background = STES[s]; e.textContent = s; e.removeAttribute('title'); });
    // En « Fil », la répartition par société de chaque bloc dépend des badges : on redessine une fois les lectures calmées.
    if (listes === 'fil') { clearTimeout(poserBadges.t); poserBadges.t = setTimeout(dessiner, 400); }
  }
  function suivreDefilement() {
    if (!ecran) return; const zone = ecran.shadowRoot.querySelector('.page'), bd = zone && zone.querySelector('.bandeau'); if (!bd) return;
    const seuil = bd.getBoundingClientRect().bottom + 30; let ici = null;
    zone.querySelectorAll('.carte').forEach((c) => { if (c.getBoundingClientRect().top <= seuil) ici = c.id; });
    bd.classList.toggle('colle', zone.scrollTop > 60);
    bd.querySelectorAll('.tuile').forEach((t) => t.classList.toggle('ici', zone.scrollTop > 60 && t.dataset.bloc === ici));
  }
  // ---------------------------------------------------------------------------
  // Tableaux personnels (29/11/2026, 8 h 12, Guillaume) : « créer son propre dashboard en reprenant certains blocs d'Ulyss,
  // en créer d'autres, et reconnaître l'utilisateur ». Choix : gardés sur le serveur (tableaux/), composés par Guillaume seul
  // pour le moment (code d'accès), premiers blocs de l'extension au choix de Claude.
  //  - La personne est reconnue par le nom affiché dans Ulyss (menu « Déconnexion ») : personnalisation, pas sécurité ;
  //    chaque bloc reste lu avec la session de la personne, qui ne voit rien de plus qu'Ulyss ne lui montre.
  //  - Une personne qui a un tableau l'obtient en onglet « Mon tableau », ouvert d'office tant qu'elle n'a pas choisi un profil.
  // ---------------------------------------------------------------------------
  const CATALOGUE = {
    'communication-requests': '/dashboards/service_requests?category=communication', 'after_sales-requests': '/dashboards/service_requests?category=after_sales',
    'waiting_authorizations-parking_decrees': '/dashboards/parking_decrees?scope=waiting_authorizations', 'authorizations_needed-parking_decrees': '/dashboards/parking_decrees?scope=authorizations_needed',
    'external-needs': '/dashboards/external_needs', 'validated_waiting-contracts': '/dashboards/contracts?scope=validated_waiting', 'late_payment-contracts': '/dashboards/contracts?scope=late_payment',
    'need_planning-contracts': '/dashboards/contracts?scope=need_planning', 'manual-invoices': '/dashboards/manual_invoices', 'in-progress-figures': '/dashboards/in_progress_figures',
    'sales-figures': '/dashboards/sales_figures', 'cumulative-sales-figures': '/dashboards/cumulative_sales_figures', 'cumulative-self-stockage-figures': '/dashboards/cumulative_self_storage_figures',
    'temporary-workers': '/dashboards/temporary_workers', 'proposals-list': '/dashboards/proposals', 'to_be_processed-contracts': '/dashboards/contracts?scope=to_be_processed',
    'follow_up-contracts': '/dashboards/contracts?scope=follow_up', 'conversion-rate': '/dashboards/proposals_conversion_rate', 'movings-to-plan': '/dashboards/movings?scope=to_plan',
    'movings-to-store': '/dashboards/movings?scope=to_store', 'validities': '/dashboards/validities', 'current-unavailabilities': '/dashboards/unavailabilities',
    'indisponibilities': '/dashboards/indisponibilities', 'furniture-storage-occupation-rates': '/dashboards/furniture_storage_occupation_rates', 'self-storage-occupation-rates': '/dashboards/self_storage_occupation_rates',
  };
  const PROFILS_ULYSS = {
    assistant: ['communication-requests', 'after_sales-requests', 'waiting_authorizations-parking_decrees', 'authorizations_needed-parking_decrees', 'external-needs', 'validated_waiting-contracts', 'late_payment-contracts', 'need_planning-contracts', 'manual-invoices'],
    direction: ['communication-requests', 'after_sales-requests', 'in-progress-figures', 'sales-figures', 'cumulative-sales-figures', 'cumulative-self-stockage-figures', 'temporary-workers'],
    commercial: ['communication-requests', 'after_sales-requests', 'proposals-list', 'to_be_processed-contracts', 'follow_up-contracts', 'conversion-rate', 'sales-figures', 'cumulative-sales-figures'],
    exploitation: ['communication-requests', 'after_sales-requests', 'movings-to-plan', 'movings-to-store', 'validities'],
    comptability: ['communication-requests', 'after_sales-requests', 'late_payment-contracts', 'manual-invoices', 'current-unavailabilities', 'in-progress-figures', 'indisponibilities', 'temporary-workers'],
    stockage: ['furniture-storage-occupation-rates', 'self-storage-occupation-rates'],
  };
  const NOMS_PROFILS = { assistant: 'Assistante', direction: 'Direction', commercial: 'Commercial', exploitation: 'Exploitation', comptability: 'Comptabilité', stockage: 'Stockage' };
  const TITRES_LONGS = { 'communication-requests': 'Échanges client', 'after_sales-requests': 'Demandes de SAV', 'waiting_authorizations-parking_decrees': 'Demandes d\'autorisation à effectuer', 'authorizations_needed-parking_decrees': 'Arrêtés en attente de réception', 'external-needs': 'Besoins externes < 90 j', 'validated_waiting-contracts': 'Dossiers validés mais en attente', 'late_payment-contracts': 'Règlements en attente depuis plus de 30 jours', 'need_planning-contracts': 'Devis à mettre au planning', 'manual-invoices': 'Factures non envoyées', 'in-progress-figures': 'En cours (encours, paiements)', 'sales-figures': 'Chiffre d\'affaires', 'cumulative-sales-figures': 'Chiffre d\'affaires cumulé', 'cumulative-self-stockage-figures': 'Chiffre d\'affaires cumulé self-stockage', 'temporary-workers': 'Journées d\'intérim', 'proposals-list': 'Devis acceptés', 'to_be_processed-contracts': 'Dossiers à traiter', 'follow_up-contracts': 'Dossiers à relancer (Ulyss)', 'conversion-rate': 'Taux de transformation (calcul Limo Dem)', 'movings-to-plan': 'Déménagements à planifier', 'movings-to-store': 'Déménagements à placer au garde-meuble', 'validities': 'Validités', 'current-unavailabilities': 'Arrêts en cours', 'indisponibilities': 'Journées d\'absence', 'furniture-storage-occupation-rates': 'Taux d\'occupation garde-meuble', 'self-storage-occupation-rates': 'Taux d\'occupation self-stockage',
    'x-relances': 'Devis à relancer (15 à 60 jours)', 'x-activite': 'Activité commerciale du mois', 'x-niveau-prix': 'Niveau de prix (écart à la grille)', 'x-maintenances': 'Maintenances prévues', 'x-impayes': 'Factures impayées depuis plus de 30 jours' };
  const EXTENSION = ['x-relances', 'x-activite', 'x-niveau-prix', 'x-maintenances', 'x-impayes', 'x-charge', 'x-mails', 'x-deplacements'];
  // 21/12/2026 : bloc « Satisfaction client » (réponses des équipes dans Telemak, lues par le serveur ressenti/ →
  // fonction Telemak « ressentis-bureau »). Ouvert le 21/12 à 17 h 18 (Guillaume) ; profils Assistante et Direction.
  EXTENSION.push('x-ressenti');
  TITRES_LONGS['x-ressenti'] = 'Satisfaction client — retour des équipes après livraison';
  COURTS['x-ressenti'] = 'Satisfaction client';
  ICONES['x-ressenti'] = '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14c.9 1.3 2.1 2 3.500 2s2.600-.7 3.500-2"/><path d="M9 9.5v.5M15 9.500v.500"/>';
  TITRES_LONGS['x-deplacements'] = 'Déplacements — semaine en cours et semaine prochaine';
  COURTS['x-deplacements'] = 'Déplacements';
  ICONES['x-deplacements'] = '<path d="M3 17h11V7H3z"/><path d="M14 10h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/><path d="M20 4.5a2.5 2.5 0 1 1-2.6 3.3"/>';
  TITRES_LONGS['x-mails'] = 'Mails des boîtes contact';
  TITRES_LONGS['x-charge'] = 'Taux de charge — déménageurs libres (8 semaines)';
  Object.assign(COURTS, { 'x-mails': 'Mails', 'x-charge': 'Taux de charge', 'x-impayes': 'Impayés + 30 j', 'x-maintenances': 'Maintenances', 'x-relances': 'À relancer', 'x-activite': 'Activité du mois', 'x-niveau-prix': 'Niveau de prix' });
  Object.assign(ICONES, { 'x-mails': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>', 'x-charge': '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M7 13h2M11 13h2M15 13h2M7 17h2M11 17h2"/>', 'x-impayes': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>', 'x-maintenances': '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>', 'x-relances': '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/><path d="M12 8v4l3 2"/>', 'x-activite': '<path d="M4 19V5M4 19h16M8 15v-3M12 15V8M16 15v-5"/>', 'x-niveau-prix': '<path d="M12 3v18M7 8h7.5a3 3 0 0 1 0 6H8"/>' });
  const cleNom = (n) => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  let tableau = null, preuveAdmin = '';
  async function serveurTableaux(donnees) {
    const r = await demander({ type: 'gc-rdv', cible: 'tableaux', donnees: { instance: location.hostname, ...donnees } });
    if (!r || !r.ok) throw new Error(r && r.motif === 'code' ? 'code d\'accès de l\'extension jamais saisi sur ce poste' : (r && r.motif) || 'pas de réponse de l\'extension');
    if (!r.corps) throw new Error('réponse illisible (code ' + r.statut + ') : le dossier « tableaux » est-il déposé sur le serveur ?');
    if (!r.corps.ok) throw new Error(r.corps.erreur || 'refusé');
    return r.corps;
  }
  async function preuveDuCode(code) {   // même dérivation que modules.js : le serveur ne reçoit jamais le code
    const enc = new TextEncoder(), cle = await crypto.subtle.importKey('raw', enc.encode(String(code)), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('extension-ulyss/modules'), iterations: 150000 }, cle, 256);
    return Array.prototype.map.call(new Uint8Array(bits), (o) => ('0' + o.toString(16)).slice(-2)).join('');
  }
  // --- blocs créés par l'extension ---
  let commerciaux = null;   // { cléNom: id } lus dans la liste déroulante du filtre des dossiers, une fois par écran
  async function listeBrute(url) {
    const r = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'text/html' } });
    if (r.redirected && /sign_in|login/.test(r.url)) throw new Error('session Ulyss expirée');
    if (!r.ok) throw new Error('Ulyss a répondu ' + r.status);
    return r.text();
  }
  async function idCommercial(nom) {
    if (!commerciaux) {
      commerciaux = {};
      const h = await listeBrute('/contracts/filter?filter_contract%5Bsearch%5D=zzzzzzzz'), s = (h.match(/<select[^>]*collaborator_ids[\s\S]*?<\/select>/i) || [''])[0];
      (s.match(/<option[^>]*value="(\d+)"[^>]*>[^<]*/gi) || []).forEach((o) => { const m = o.match(/value="(\d+)"[^>]*>([^<]*)/i); if (m) commerciaux[cleNom(m[2]).split(' ').sort().join(' ')] = +m[1]; });
    }
    return commerciaux[cleNom(nom).split(' ').sort().join(' ')] || 0;
  }
  const blocVide = (id, o) => ({ id, titre: TITRES_LONGS[id], total: null, colonnes: [], lignes: [], chiffres: [], graphiques: [], menus: [], gros: '', note: '', table: false, figure: true, ...o });
  async function blocRelances(personne) {
    const id = personne ? await idCommercial(personne) : 0, auj = new Date(), a = new Date(auj), z = new Date(auj); a.setDate(a.getDate() - 60); z.setDate(z.getDate() - 15);
    const base = '/contracts/filter?filter_contract%5Bcontractable_type_models%5D%5B%5D=MovingContract&filter_contract%5Bstate_ids%5D%5B%5D=2&filter_contract%5Bcreated_after%5D=' + isoJ(a) + '&filter_contract%5Bcreated_before%5D=' + isoJ(z) + (id ? '&filter_contract%5Bcollaborator_ids%5D%5B%5D=' + id : '') + (choix.ste ? '&filter_contract%5Bstructure_ids%5D%5B%5D=' + encodeURIComponent(choix.ste) : '') + '&page=';
    const lignes = [];
    for (let p = 1; p <= 10; p++) {
      const d = new DOMParser().parseFromString((await listeBrute(base + p)).replace(/<select[\s\S]*?<\/select>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, ''), 'text/html');
      const t = [...d.querySelectorAll('table')].find((x) => /numéro/i.test((x.querySelector('thead') || {}).textContent || '')); if (!t) break;
      const col = {}; [...t.querySelectorAll('thead th')].forEach((th, i) => { col[propre(th.textContent).toLowerCase()] = i; });
      const rows = [...t.querySelectorAll('tbody tr')]; if (!rows.length) break;
      rows.forEach((tr) => {
        const v = (n) => (col[n] !== undefined && tr.cells[col[n]] ? propre(tr.cells[col[n]].textContent) : ''), num = (v('numéro').match(/DGT[CD]([A-Z])\d{4}-\d{3}(?:_\d+)?/) || ['', '']);
        const a2 = [...tr.querySelectorAll('a[href]')].map((x) => x.getAttribute('href')).find((h) => /^\/contracts\/\d+$/.test(h)) || '';
        lignes.push({ ste: LETTRES[num[1]] || '', couleur: '', href: a2, dossier: (a2.match(/\d+/) || [''])[0], cellules: [{ t: v('date') }, { t: num[0] }, { t: v('nom du client') || v('client') }, { t: v('nom de l\'opération') }, { t: v('tarif') }].concat(id ? [] : [{ t: v('commercial') }]) });
      });
    }
    const colonnes = [{ nom: 'Créé le', genre: 'date' }, { nom: 'Numéro', genre: 'numero' }, { nom: 'Client', genre: 'client' }, { nom: 'Opération', genre: 'texte' }, { nom: 'Tarif HT', genre: 'montant' }].concat(id ? [] : [{ nom: 'Commercial', genre: 'texte' }]);
    return blocVide('x-relances', { titre: 'Devis à relancer' + (id ? '' : ' · tous les commerciaux'), table: true, figure: false, colonnes, lignes, total: lignes.length, info: 'Devis toujours en « Devisé », créés il y a 15 à 60 jours' + (id ? ', suivis par ' + personne : (personne ? ' — ' + personne + ' n\'est pas dans la liste des commerciaux d\'Ulyss : tous les commerciaux sont affichés' : '')) + '. Au-delà de 60 jours, un devis est compté perdu.' });
  }
  /* 02/12/2026, 7 h 36 (Guillaume) : « Ajoute dans dashboard V2 un bloc dans Exploitation pour les maintenances prévues dans
     le futur. » Relevé production (lecture seule) : pas de liste générale des maintenances dans Ulyss ; elles sont rangées
     véhicule par véhicule (/vehicules/<id>/maintenances : Date · Libellé · Coûts · Documents · État — Nouveau, En cours,
     En attente, Effectué ; le filtre de date d'Ulyss ne filtre pas). On lit la liste des véhicules (/vehicules/filter, Str ·
     Immatriculation · Type…) puis les maintenances de chacun (75 véhicules ≈ 3 s, 4 à la fois) et on garde celles dont la
     date est aujourd'hui ou plus tard. Gardé 15 min dans l'onglet. Rien n'est écrit. */
  /* 02/12/2026, 16 h 33 (Guillaume, audit des ressources) : la lecture des 75 véhicules n'est plus faite par chaque poste à
     l'ouverture du Dashboard V2. Le premier poste connecté le matin la fait UNE fois (file du matin de modules.js, une page à
     la fois) et dépose la liste sur le serveur (maintenances/) ; tous les postes lisent cette liste en une requête. Repli si le
     serveur ne répond pas ou n'a encore jamais rien reçu : lecture sur le poste, gardée 1 h sur le poste (localStorage). */
  const CLE_MAINT = 'ext-ulyss-dashboard2-maintenances', CLE_MAINT_MATIN = 'ext-ulyss-maintenances-matin';
  async function serveurMaintenances(donnees) {
    const r = await demander({ type: 'gc-rdv', cible: 'maintenances', donnees: { instance: location.hostname, ...donnees } });
    if (!r || !r.ok) throw new Error((r && r.motif) || 'pas de réponse de l\'extension');
    if (!r.corps || !r.corps.ok) throw new Error((r.corps && r.corps.erreur) || 'dossier « maintenances » absent du serveur ?');
    return r.corps;
  }
  const idPosteMaint = () => { try { let p = localStorage.getItem('ext-ulyss-poste'); if (!p) { p = 'p' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem('ext-ulyss-poste', p); } return p; } catch (e) { return ''; } };
  /** Lit dans Ulyss les maintenances datées d'aujourd'hui ou plus tard. paralleles = nombre de pages lues à la fois. */
  async function lireMaintenancesUlyss(paralleles) {
    const page = async (u) => new DOMParser().parseFromString(await (await fetch(u, { credentials: 'same-origin' })).text(), 'text/html');
    const vehicules = [], vus = new Set();
    for (let p = 1; p <= 30; p++) {
      const d = await page('/vehicules/filter?page=' + p);
      const col = {}; [...d.querySelectorAll('thead th')].forEach((th, i) => { col[propre(th.textContent).toLowerCase()] = i; });
      let neufs = 0;
      d.querySelectorAll('tbody tr').forEach((tr) => {
        const a = [...tr.querySelectorAll('a[href]')].map((x) => x.getAttribute('href')).find((h) => /^\/vehicules\/\d+$/.test(h));
        const id = a && a.match(/\d+/)[0]; if (!id || vus.has(id)) return; vus.add(id); neufs++;
        const v = (n, def) => { const i = col[n] !== undefined ? col[n] : def; return tr.cells[i] ? propre(tr.cells[i].textContent) : ''; };
        vehicules.push({ id, ste: v('str', 0), immat: v('immatriculation', 1), type: v('type', 2) });
      });
      if (!neufs) break;
    }
    const auj = isoJ(new Date()), iso = (t) => { const m = String(t).match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; };
    const lignes = []; let i = 0;
    const ouvrier = async () => {
      while (i < vehicules.length) {
        const v = vehicules[i++];
        for (let p = 1; p <= 5; p++) {
          let d; try { d = await page('/vehicules/' + v.id + '/maintenances' + (p > 1 ? '?page=' + p : '')); } catch (e) { break; }
          const rows = [...d.querySelectorAll('tbody tr')].filter((tr) => tr.cells.length >= 5 && propre(tr.cells[0].textContent));
          rows.forEach((tr) => {
            const c = [...tr.cells].map((td) => propre(td.textContent)), date = iso(c[0]);
            if (!date || date < auj) return;
            const lien = [...tr.querySelectorAll('a[href]')].map((x) => x.getAttribute('href')).find((h) => /\/maintenances\/\d+/.test(h)) || '/vehicules/' + v.id + '/maintenances';
            lignes.push({ date, ste: STES[v.ste] ? v.ste : '', immat: v.immat, type: v.type, libelle: c[1], cout: c[2], etat: c[4], href: lien });
          });
          if (rows.length < 10) break;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, paralleles) }, ouvrier));
    return lignes.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }
  /** Relevé du matin (premier poste connecté) : réservé par le serveur, passé dans la file du matin. */
  async function releveMaintenances() {
    if (window.top !== window || !document.getElementById('global-sidebar')) return;
    const auj = isoJ(new Date()), poste = idPosteMaint();
    let m = {}; try { m = JSON.parse(localStorage.getItem(CLE_MAINT_MATIN) || '{}'); } catch (e) {}
    if (!poste || (m.jour === auj && (m.fait || m.attendre > Date.now()))) return;
    const noter = (v) => { try { localStorage.setItem(CLE_MAINT_MATIN, JSON.stringify({ jour: auj, ...v })); } catch (e) {} };
    try {
      const etat = await serveurMaintenances({ action: 'reserver', poste });
      if (etat.releve && etat.releve.fait) { noter({ fait: true }); return; }
      if (!etat.accorde) { noter({ attendre: Date.now() + 5 * 60000 }); return; }
      const lignes = await lireMaintenancesUlyss(1);
      await serveurMaintenances({ action: 'publier', poste, maintenances: lignes });
      noter({ fait: true });
    } catch (e) { noter({ attendre: Date.now() + 10 * 60000, erreur: String((e && e.message) || e).slice(0, 120) }); }
  }

  /*
   * Bloc « Taux de charge » (11/12/2026, Guillaume : « un bloc pour dashboard V2 reprenant le module taux de charge »).
   * Reprend le calendrier du module (charge.js) en plus compact : 8 semaines, mêmes couleurs, même chiffre (déménageurs libres
   * la journée, intérimaires retirés par défaut — même réglage que le module, clé ext-ulyss-charge-mode-v3). Aucune lecture
   * dans Ulyss : les jours viennent du serveur « charge », rempli chaque matin par le premier poste (8 semaines) et par les
   * ouvertures du module. Un clic sur une case ou sur le lien ouvre le module complet.
   */

  /*
   * Bloc « Mails des boîtes contact » (11/12/2026, Guillaume : ne plus consulter les boîtes contact dans Outlook, tout faire
   * depuis l'outil). Le serveur « mails » lit les boîtes en lecture seule et des tâches Claude analysent chaque mail ; ce bloc
   * liste les mails, montre le texte et l'analyse, et permet de les classer. Il n'écrit RIEN dans Ulyss.
   */
  const VERDICTS_MAIL = {
    nouveau_dossier: ['Nouveau devis', '#0f766e', '#ccfbf1'], prise_rdv: ['Prise de RDV', '#6b21a8', '#f3e8ff'],
    echange_client: ['Échange client', '#1d4ed8', '#dbeafe'], sav: ['SAV', '#b91c1c', '#fee2e2'],
    sans_dossier: ['Sans dossier', '#92400e', '#fef3c7'], demarchage: ['Démarchage', '#475569', '#e2e8f0'],
  };
  let filtreMails = 'a_traiter';
  let menuVues = false, fermeMenuPose = false;   // menu « Autres vues » de l'en-tête des mails (15/12/2026)
  /* Profil Ulyss connecté (menu en haut à droite d'Ulyss) : noté sur chaque mail traité ou envoyé (11/12/2026, Guillaume). */
  const profilConnecte = () => propre((document.querySelector('.dropdown > a.btn.btn-white') || {}).textContent || '');
  async function serveurMails(donnees) {
    if ((donnees.action === 'suivre' || donnees.action === 'envoyer') && !donnees.par) donnees = Object.assign({}, donnees, { par: profilConnecte() });
    const r = await demander({ type: 'gc-rdv', cible: 'mails', donnees });
    if (!r || !r.ok) throw new Error((r && r.motif) || 'pas de réponse de l\'extension');
    if (!r.corps || !r.corps.ok) throw new Error((r.corps && r.corps.erreur) || 'réponse illisible du serveur des mails');
    return r.corps;
  }
  async function blocMails() {
    let d;
    try { d = await serveurMails({ action: 'liste' }); } catch (e) { return blocVide('x-mails', { erreur: e.message }); }
    const n = d.compteurs || {};
    // Le tableau de bord se redessine souvent (redimensionnement, enrichissements) : le bloc garde le même nœud, pour ne pas
    // fermer un mail ouvert ni effacer une fiche en cours de saisie.
    let memo = null;
    const construire = () => {
      const zone = el('div', { style: 'padding:0 16px 12px' });
      let donnees = d, ouvert = '';
      const quand = (iso) => { const t = new Date(iso); if (isNaN(t)) return ''; const auj = new Date(); const memeJour = t.toDateString() === auj.toDateString(); return memeJour ? ('0' + t.getHours()).slice(-2) + ' h ' + ('0' + t.getMinutes()).slice(-2) : ('0' + t.getDate()).slice(-2) + '/' + ('0' + (t.getMonth() + 1)).slice(-2); };
      const traiteLe = (m, avecNom = true) => {
        if (m.suivi !== 'traite' && m.suivi !== 'ignore') return '';
        const t = new Date((m.suivi_le || 0) * 1000), j = isNaN(t) || !m.suivi_le ? '' : t.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) + ' à ' + ('0' + t.getHours()).slice(-2) + ' h ' + ('0' + t.getMinutes()).slice(-2);
        const qui = m.suivi_par === 'ailleurs' ? 'hors de l\'outil (Outlook…)' : !avecNom ? '' : m.suivi_par ? 'par ' + m.suivi_par
          : (m.analyse && m.analyse.source === 'filtre' ? 'par le tri automatique' : 'par une personne non notée (avant le 11/12 à 18 h 30)');
        return (m.suivi === 'ignore' ? 'Classé démarchage' : 'Traité') + (j ? ' le ' + j : '') + (qui ? ' ' + qui : '');
      };
      // Pièce « décor » (logo, signature) : intégrée au corps, pas un PDF, et légère. Une image intégrée de plus de 300 ko est une vraie
      // photo (téléphones qui insèrent les photos dans le corps — 15/12/2026, mail de 5 photos de 2 à 3,6 Mo marquées « intégrées »).
      const estDecor = (p) => !!p.integree && !/pdf/i.test((p.type || '') + ' ' + (p.nom || '')) && !((p.taille || 0) > 300000);
      const aDesPieces = (m) => (m.pieces || []).filter((p) => !estDecor(p)).length;
      const nomDe = (de) => (String(de).match(/^\s*"?([^"<]+?)"?\s*</) || [])[1] || String(de).replace(/[<>]/g, '');
      const pastille = (m) => {
        if (m.etat === 'a_analyser' || m.etat === 'en_analyse') return el('span', { style: 'font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;background:#f1f5f9;color:#64748b;white-space:nowrap' }, m.etat === 'en_analyse' ? 'Analyse en cours' : 'En attente d\'analyse');
        if (m.etat === 'erreur') return el('span', { style: 'font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;background:#fee2e2;color:#b91c1c' }, 'Analyse impossible');
        const v = VERDICTS_MAIL[(m.analyse || {}).verdict] || ['?', '#475569', '#e2e8f0'];
        return el('span', { style: 'font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;white-space:nowrap;color:' + v[1] + ';background:' + v[2] }, v[0]);
      };
      /* Catégories de suivi (14/12/2026, Guillaume) : posées à la main, proposées par l'analyse. Un mail classé dans une catégorie
         sort de « À traiter » et vit dans l'onglet de sa catégorie jusqu'à ce qu'il soit marqué traité. */
      const CATS = {
        attente_client: { lib: 'En attente client', ic: '⏳', c: '#b45309', f: '#fffbeb', b: '#fde68a', aide: 'On attend une réponse ou un document du client' },
        complements: { lib: 'Compléments infos', ic: '➕', c: '#0369a1', f: '#f0f9ff', b: '#bae6fd', aide: 'Le client apporte des informations sur une demande en cours' },
        rdv_visio: { lib: 'Prise RDV ou visio', ic: '📅', c: '#7c3aed', f: '#f5f3ff', b: '#ddd6fe', aide: 'Visite technique ou visio à caler' },
        technique: { lib: 'Technique', ic: '🔧', c: '#334155', f: '#f1f5f9', b: '#cbd5e1', aide: 'Accès, monte-meubles, stationnement, objets particuliers…' },
      };
      const estATraiter = (m) => m.suivi === 'a_traiter' && (m.analyse || {}).verdict !== 'demarchage' && !CATS[m.categorie];
      const garde = (m) => filtreMails === 'tous' ? true : filtreMails === 'a_traiter' ? estATraiter(m)
        : filtreMails.startsWith('cat:') ? m.suivi === 'a_traiter' && m.categorie === filtreMails.slice(4)
        : filtreMails === 'demarchage' ? (m.analyse || {}).verdict === 'demarchage' || m.suivi === 'ignore' : m.suivi === 'traite';
      const pastilleCat = (k, propose) => { const c = CATS[k]; return c ? el('span', { title: propose ? 'Catégorie proposée par l\'analyse' : c.aide, style: 'font-size:11px;font-weight:700;padding:1px 8px;border-radius:999px;white-space:nowrap;color:' + c.c + ';background:' + (propose ? '#fff' : c.f) + ';border:1px ' + (propose ? 'dashed ' : 'solid ') + c.b }, c.ic + ' ' + (propose ? 'Proposé : ' : '') + c.lib) : ''; };
      const changerSuivi = async (m, suivi, extra) => {
        if (suivi === 'a_traiter' && !(extra && 'categorie' in extra)) extra = Object.assign({}, extra || {}, { categorie: '' });
        try { const r = await serveurMails(Object.assign({ action: 'suivre', id: m.id, suivi }, extra || {})); Object.assign(m, r.mail);
          // Traité / démarchage : toute la conversation suit (les autres mails encore « à traiter » du même fil).
          if (suivi === 'traite' || suivi === 'ignore') for (const z of filDe(m)) { if (z.id !== m.id && z.suivi === 'a_traiter') { try { Object.assign(z, (await serveurMails({ action: 'suivre', id: z.id, suivi })).mail); } catch (e) { /* le mail suivant */ } } }
          if (modale && modale.m === m && (suivi === 'traite' || suivi === 'ignore')) { await terminer(suivi === 'traite' ? '✔ Mail marqué « Traité » : ' + (m.objet || '') : '✔ Mail classé « Démarchage / à ignorer » : ' + (m.objet || '')); return; }
          rendre(); if (modale && modale.m === m) modale.afficher(m); }
        catch (e) { alert('Mail non mis à jour : ' + e.message); }
      };
      const ouvrirDossier = async (ref, bouton) => {
        const avant = bouton.textContent; bouton.textContent = 'Recherche…';
        try {
          const id = await idDuNumero(ref);
          if (id) { window.open('/contracts/' + id, '_blank'); bouton.textContent = avant; }
          else bouton.textContent = 'Dossier ' + ref + ' introuvable dans Ulyss';
        } catch (e) { bouton.textContent = 'Recherche impossible'; }
      };
      const telecharger = async (m, bouton) => {
        try { const r = await serveurMails({ action: 'eml', id: m.id }); const a = document.createElement('a'); a.href = 'data:message/rfc822;base64,' + r.base64; a.download = r.nom; document.body.appendChild(a); a.click(); a.remove(); }
        catch (e) { bouton.textContent = 'Téléchargement impossible'; }
      };
      /*
       * Versement d'un mail dans Ulyss (11/12/2026, feu vert de Guillaume) : échange client ou demande de SAV sur un dossier
       * existant, avec le mail joint en .eml. Écrit avec la session Ulyss de la personne connectée, après une fiche modifiable et
       * une confirmation en deux clics ; relit ensuite la liste des demandes du dossier et le détail de la nouvelle demande (Ulyss
       * peut répondre 200 sans rien enregistrer). Rien n'est jamais modifié ni supprimé dans Ulyss.
       */
      const lirePage = async (url) => { const r = await fetch(url, { credentials: 'same-origin' }); if (!r.ok) throw new Error('Ulyss répond ' + r.status + ' sur ' + url); return r.text(); };
      const enDoc = (h) => new DOMParser().parseFromString(h, 'text/html');
      /* Id Ulyss d'un numéro de dossier. La recherche d'Ulyss est approximative et paginée par 10 (DGTDL2612-010 sort en
         page 2, après 024…016) : on parcourt les pages jusqu'au numéro exact. */
      const idDuNumero = async (ref) => {
        for (let p = 1; p <= 10; p++) {
          const doc = enDoc(await lirePage('/contracts/filter?filter_contract%5Bsearch%5D=' + encodeURIComponent(ref) + (p > 1 ? '&page=' + p : '')));
          const lignes = [...doc.querySelectorAll('tbody tr')].filter((x) => x.cells.length > 2);
          const tr = lignes.find((x) => propre(x.cells[1].textContent).toUpperCase() === ref.toUpperCase());
          if (tr) return (tr.innerHTML.match(/\/contracts\/(\d+)/) || [])[1] || '';
          if (lignes.length < 10) return '';
        }
        return '';
      };
      const trouverDossier = async (ref, idConnu) => {
        const id = idConnu || await idDuNumero(ref);
        if (!id) return null;
        const h = await lirePage('/contracts/' + id);
        if (h.toUpperCase().indexOf(ref.toUpperCase()) < 0) return null;
        const d = enDoc(h);
        const lab = [...d.querySelectorAll('.text-secondary-title')].find((e) => propre(e.textContent) === 'Commercial');
        const commercial = lab ? propre(lab.parentElement.textContent.replace(lab.textContent, '')).replace(/^-$/, '') : '';
        const client = propre((d.querySelector('title') || {}).textContent || '').replace(/^Ulyss\s*-\s*/, '');
        return { id, ref: ref.toUpperCase(), commercial, client };
      };
      /* Ranger une pièce jointe dans l'onglet « Documents » du dossier (14/12/2026, 17 h 24, Guillaume : « si c'est un devis
         signé, tu le mets au niveau des devis… déclaration de valeur signée… panneaux ou autre, tu cherches une correspondance,
         tu proposes la correspondance dans l'outil et la personne valide »). Relevé production 14/12 (lecture seule, dossier test
         12705) : emplacements existants = formulaire « Modifier » (…/documents/<doc>/edit, PUT, tag à une option, file) ; ajout =
         …/documents/new → POST /contracts/<id>/documents, tag other | mission_note (Lettre de voiture) | parking_decree (Arrêté de
         stationnement), file ; PDF et images seulement ; pas de champ description (le nom du fichier sert de libellé). Un emplacement
         déjà rempli n'est jamais remplacé. Tout dépôt est relu dans l'onglet Documents avant d'être annoncé. */
      const documentsDuDossier = async (id) => {
        const l = [];
        const lire = (racine) => { let n = 0; racine.querySelectorAll('tr').forEach((tr) => {
          const a = tr.querySelector('a[href*="/documents/"][href$="/edit"]'); if (!a) return;
          const doc = (a.getAttribute('href').match(/documents\/(\d+)\/edit/) || [])[1]; if (!doc || l.some((z) => z.doc === doc)) return;
          const parts = a.innerHTML.split(/<br\s*\/?>/i).map((h) => propre(enDoc(h).body.textContent)).filter(Boolean);
          const f = tr.querySelector('a[href*="active_storage"]');
          l.push({ doc, lib: parts[0] || '', precision: parts.slice(1).join(' '), plein: !!f, fichier: f ? propre(f.textContent) : '' }); n++;
        }); return n; };
        lire(enDoc(await lirePage('/contracts/' + id + '/documents')));
        for (let pg = 2; pg <= 15; pg++) {
          const r = await fetch('/contracts/' + id + '/documents?page=' + pg, { credentials: 'same-origin', headers: { Accept: 'text/vnd.turbo-stream.html, text/html' } });
          const h = await r.text(); const d = enDoc('<table>' + h.replace(/<\/?template>/g, '') + '</table>');
          if (!r.ok || !lire(d)) break;
        }
        return l;
      };
      const minAcc = (t) => propre(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      const EMPL_REGLES = [
        ['Déclaration de valeur signée', /declaration[\s_-]*(de[\s_-]*)?valeur|\bdv\b|valeur[\s_-]*declaree/],
        ['Devis signé', /devis|bon[\s_-]*pour[\s_-]*accord|\bbpa\b/],
        ['Demande d\'arrêté de stationnement', /demande[\s_-]*(d[\s_'-]*)?arrete|accuse[\s_-]*de[\s_-]*reception|\bdodp|occupation[\s_-]*du[\s_-]*domaine/],
        ['Arrêté de stationnement', /arrete|autorisation[\s_-]*de[\s_-]*stationnement/],
        ['Panneau', /panneau/],
        ['Lettre de voiture', /lettre[\s_-]*de[\s_-]*voiture|\blv\b/],
      ];
      /* Emplacements proposés (plusieurs possibles : un même PDF peut contenir le devis signé ET la déclaration de valeur —
         14/12/2026, 17 h 46, Guillaume, mail Pagnoux). Sources : nom du fichier, analyse (champ « documents »), objet et résumé du
         mail (PDF seulement ; ajoutés au nom quand le mail ne porte qu'un PDF, sinon seulement si le nom ne dit rien). */
      const emplacementsProposes = (p, x, a, nbPdf) => {
        const libs = [], pourquoi = [];
        const ajouter = (l, d) => { l.forEach((z) => { if (z && !libs.includes(z)) libs.push(z); }); if (l.length && !pourquoi.includes(d)) pourquoi.push(d); };
        const nom = minAcc(p.nom);
        const surNom = EMPL_REGLES.filter(([lib, re]) => re.test(nom) && !(lib === 'Arrêté de stationnement' && /demande/.test(nom))).map(([l]) => l);
        ajouter(surNom, 'nom du fichier');
        const an = (a.documents || []).find((d) => d && minAcc(d.piece) === nom);
        if (an) ajouter([].concat(an.emplacements || an.emplacement || []).filter((z) => typeof z === 'string'), 'analyse du mail');
        const estPdf = /pdf/i.test((p.type || '') + ' ' + p.nom);
        if (estPdf && (nbPdf <= 1 || !surNom.length)) {
          const t = minAcc([x.objet, a.resume, a.action, (a.echange || {}).message].join(' '));
          if (/sign|accept|bon pour accord|retour|renvo|complet|rempli|ci-joint|joint/.test(t))
            ajouter(EMPL_REGLES.filter(([lib, re]) => re.test(t) && !(lib === 'Arrêté de stationnement' && /demande[\s_-]*(d[\s_'-]*)?arrete/.test(t))).map(([l]) => l), 'texte du mail');
        }
        if (an && an.emplacement === null && !libs.length) return { libs: [], pourquoi: 'l\'analyse juge que cette pièce n\'a pas à aller dans le dossier' };
        // Une photo sans emplacement reconnu n'est pas cochée d'office (15/12/2026 : 5 photos de meubles auraient rempli l'onglet Documents).
        if (!libs.length && !estPdf) return { libs: [], pourquoi: 'photo sans emplacement reconnu : rien de coché, cochez si elle doit aller dans les documents' };
        if (!libs.length) return { libs: ['Autre'], pourquoi: 'aucun emplacement particulier reconnu' };
        return { libs, pourquoi: 'd\'après ' + pourquoi.join(', ') };
      };
      const TAGS_AJOUT = { 'Autre': 'other', 'Lettre de voiture': 'mission_note', 'Arrêté de stationnement': 'parking_decree' };
      /* Sélecteur à cases : emplacements vides du dossier + nouveaux documents ; les emplacements proposés sont cochés. */
      const selecteurRangement = (p, docs, prop) => {
        const notes = [], cochees = new Set();
        prop.libs.forEach((lib) => {
          const c = minAcc(lib);
          const vides = docs.filter((d) => !d.plein && minAcc(d.lib) === c), pleins = docs.filter((d) => d.plein && minAcc(d.lib) === c);
          if (vides.length) { cochees.add('slot:' + vides[0].doc); if (vides.length > 1) notes.push(vides.length + ' emplacements « ' + lib + ' » vides : vérifiez le bon (adresse, date).'); }
          else if (TAGS_AJOUT[lib]) cochees.add('add:' + TAGS_AJOUT[lib]);
          else { cochees.add('add:other'); notes.push(pleins.length ? '« ' + lib + ' » est déjà rempli (jamais remplacé) : proposé en « Autre ».' : 'Pas d\'emplacement « ' + lib + ' » dans ce dossier : proposé en « Autre ».'); }
        });
        const deja = docs.filter((d) => d.plein && minAcc(d.fichier) === minAcc(p.nom));
        if (deja.length) cochees.clear();
        const choix = docs.filter((d) => !d.plein).map((d) => ({ v: 'slot:' + d.doc, t: d.lib + (d.precision ? ' (' + d.precision + ')' : '') }))
          .concat(docs.filter((d) => d.plein && minAcc(d.lib) !== 'autre').map((d) => ({ v: 'slot:' + d.doc, t: d.lib + ' — déjà rempli', off: true })))
          .concat(Object.keys(TAGS_AJOUT).map((k) => ({ v: 'add:' + TAGS_AJOUT[k], t: '➕ Nouveau : ' + k })));
        choix.sort((u, w) => (cochees.has(w.v) ? 1 : 0) - (cochees.has(u.v) ? 1 : 0));
        const cases = new Map();
        const puces = choix.map((o) => {
          const c = el('input', { type: 'checkbox' }); c.disabled = !!o.off; c.checked = cochees.has(o.v); cases.set(o.v, { c, t: o.t });
          return el('label', { style: 'display:inline-flex;gap:4px;align-items:center;padding:2px 8px;border-radius:999px;border:1px solid ' + (c.checked ? '#111a66;background:#eef2ff' : '#e2e8f0;background:#fff') + ';cursor:' + (o.off ? 'default;opacity:.5' : 'pointer') + ';font-size:11.5px', onchange: (e) => { const l = e.currentTarget; l.style.borderColor = c.checked ? '#111a66' : '#e2e8f0'; l.style.background = c.checked ? '#eef2ff' : '#fff'; } }, c, o.t);
        });
        const info = el('div', { style: 'color:' + (deja.length ? '#166534' : '#64748b') + ';font-size:11.5px' }, deja.length ? '✔ Un fichier du même nom est déjà dans le dossier (« ' + deja[0].lib + ' ») : rien de coché.'
          : prop.libs.length ? 'Proposé : ' + prop.libs.map((l) => '« ' + l + ' »').join(' + ') + ' — ' + prop.pourquoi + '.' + (notes.length ? ' ' + notes.join(' ') : '') : 'Proposé : ne pas ranger — ' + prop.pourquoi + '.');
        return { puces: el('div', { style: 'display:flex;flex-wrap:wrap;gap:4px' }, ...puces), info, choix: () => [...cases].filter(([, z]) => z.c.checked && !z.c.disabled).map(([v, z]) => ({ v, t: z.t.replace(/^➕ /, '') })), bloquer: (b) => cases.forEach((z) => { if (!z.c.disabled || b) z.c.disabled = b; }) };
      };
      // Un PDF est toujours une vraie pièce, même envoyé « en ligne » (14/12/2026, mail Pagnoux : PDF marqué intégré) ; seules les images
      // intégrées (logos, signatures) sont écartées.
      const accepteDocuments = (p) => { const g = genrePiece(p); return g.vue === 'pdf' || (!estDecor(p) && g.vue === 'image' && !/heic/i.test(p.nom + ' ' + (p.type || ''))); };
      const fichierPiece = async (mailId, p) => {
        const r = await serveurMails({ action: 'piece', id: mailId, n: p.n });
        const b = atob(r.base64); const o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
        return new File([o], r.nom || p.nom, { type: /pdf/i.test(genrePiece(p).lib) ? 'application/pdf' : (r.type || p.type || 'application/octet-stream') });
      };
      /* Dépose une pièce dans chaque emplacement choisi, l'un après l'autre, chacun relu. Renvoie { ok: [libellés], ko: [messages] }. */
      const rangerPlusieurs = async (dossierId, choix, fichier, etape) => {
        const ok = [], ko = [];
        for (const c of choix) {
          if (etape) etape('Dépôt de « ' + fichier.name + ' » dans « ' + c.t + ' »…');
          try { const r = await rangerDocument(dossierId, c.v, fichier); ok.push(r.lib); } catch (e) { ko.push('« ' + fichier.name + ' » → « ' + c.t + ' » : ' + e.message); }
        }
        return { ok, ko };
      };
      const rangerDocument = async (dossierId, choix, fichier) => {
        const base = '/contracts/' + dossierId + '/documents';
        const avant = await documentsDuDossier(dossierId);
        let form, tag = '';
        if (choix.startsWith('slot:')) {
          const doc = choix.slice(5); const cible = avant.find((d) => d.doc === doc);
          if (!cible) throw new Error('emplacement introuvable dans le dossier');
          if (cible.plein) throw new Error('« ' + cible.lib + ' » est déjà rempli : rien n\'est remplacé');
          form = enDoc(await lirePage(base + '/' + doc + '/edit')).querySelector('form[action$="/documents/' + doc + '"]');
        } else {
          tag = choix.slice(4);
          form = enDoc(await lirePage(base + '/new')).querySelector('form[action$="/documents"]');
          if (form && ![...(form.querySelector('select[name="contract[documents_attributes][0][tag]"]') || { options: [] }).options].some((o) => o.value === tag)) throw new Error('type de document « ' + tag + ' » absent du formulaire d\'Ulyss');
        }
        if (!form) throw new Error('formulaire Ulyss introuvable');
        const fd = new FormData(form);
        if (tag) fd.set('contract[documents_attributes][0][tag]', tag);
        fd.set('contract[documents_attributes][0][file]', fichier);
        if (!fd.has('commit')) fd.append('commit', 'Valider');
        const rep = await fetch(form.getAttribute('action'), { method: 'POST', body: fd, credentials: 'same-origin', headers: { Accept: 'text/vnd.turbo-stream.html, text/html, application/xhtml+xml' } });
        const apres = await documentsDuDossier(dossierId);
        const memeNom = (d) => minAcc(d.fichier) === minAcc(fichier.name) || minAcc(d.fichier).replace(/[^a-z0-9.]/g, '') === minAcc(fichier.name).replace(/[^a-z0-9.]/g, '');
        if (choix.startsWith('slot:')) {
          const d = apres.find((z) => z.doc === choix.slice(5));
          if (d && d.plein) return { lib: d.lib, fichier: d.fichier, nomOk: memeNom(d) };
        } else {
          const nv = apres.filter((z) => !avant.some((w) => w.doc === z.doc) && z.plein);
          if (nv.length) return { lib: nv[0].lib, fichier: nv[0].fichier, nomOk: nv.some(memeNom) };
        }
        throw new Error('Ulyss n\'a rien enregistré (réponse ' + rep.status + ')');
      };
      /* Passe un échange client (ou une demande de SAV) à l'état « Terminé » (11/12/2026, 18 h 36, Guillaume : une simple note
         d'information à garder dans le dossier, sans personne en suivi). Formulaire de modification de la demande
         (service_request[state] : new_request / pending / ended), relu ensuite. Éprouvé en production le 11/12 sur l'échange
         d'essai 14752 du dossier test 12705 : état passé à « ended », sujet et suivi conservés. */
      const passerTermine = async (dossierId, chemin, id) => {
        const url = '/contracts/' + dossierId + '/' + chemin + '/' + id + '/edit';
        const lireF = async () => [...enDoc(await lirePage(url)).querySelectorAll('form')].find((f) => new RegExp('/' + chemin + '/' + id + '$').test(f.getAttribute('action') || ''));
        const f = await lireF();
        if (!f || !f.querySelector('select[name="service_request[state]"]')) throw new Error('formulaire de modification introuvable');
        const fd = new FormData(f); fd.set('service_request[state]', 'ended');
        await fetch(f.getAttribute('action'), { method: 'POST', body: fd, credentials: 'same-origin', headers: { Accept: 'text/vnd.turbo-stream.html, text/html, application/xhtml+xml' } });
        const g = await lireF();
        return !!g && g.querySelector('select[name="service_request[state]"]').value === 'ended';
      };
      const idsDemandes = async (id, chemin) => {
        const h = await lirePage('/contracts/' + id + '/' + chemin);
        const re = new RegExp('/contracts/' + id + '/' + chemin + '/(\\d+)', 'g');
        return [...new Set([...h.matchAll(re)].map((x) => x[1]))];
      };
      /* Crée un échange client ou une demande de SAV et le relit. Renvoie { url, id, sujetOk, docOk, nomEml }. */
      /* Échanges client et demandes de SAV d'un dossier (14/12/2026, point 12) : listes /contracts/<id>/communication_requests et
         /after_sales_requests (colonnes Ste, Numéro, Client, Date, Sujet, Équipe, État dossier, État échange|Coût+État SAV,
         Collaborateurs en suivi ; relevées en production le 14/12). */
      const listeEchanges = async (dossierId) => {
        const l = [];
        for (const t of ['communication_requests', 'after_sales_requests']) {
          const d = enDoc(await lirePage('/contracts/' + dossierId + '/' + t));
          const entetes = [...d.querySelectorAll('th')].map((h) => propre(h.textContent).toLowerCase());
          const col = (nom) => entetes.findIndex((h) => h.startsWith(nom));
          [...d.querySelectorAll('tr')].forEach((tr) => {
            const a2 = [...tr.querySelectorAll('a[href]')].find((z) => new RegExp('^/contracts/' + dossierId + '/' + t + '/\\d+$').test(z.getAttribute('href')));
            if (!a2) return;
            const td = [...tr.querySelectorAll('td')].map((c) => propre(c.textContent));
            const url = a2.getAttribute('href');
            if (l.some((z) => z.url === url)) return;
            l.push({ url, sav: t === 'after_sales_requests', contrat: String(dossierId), date: td[col('date')] || '', sujet: td[col('sujet')] || '', etat: td[col('état é')] !== undefined && col('état é') >= 0 ? td[col('état é')] : (td[col('état s')] || '') });
          });
        }
        return l;
      };
      /* Rubrique « pièces jointes » du message Ulyss (14/12/2026, Guillaume). Les pièces au format refusé par Ulyss (Word, Excel,
         HEIC, ZIP…) sont déposées sur le serveur Ulyss Software (conservées 2 ans) et données en LIEN de téléchargement — un lien
         HTML <a>, qu'Ulyss affiche cliquable (éprouvé le 14/12 sur l'échange d'essai 14752 : une adresse en clair ne l'est pas).
         Elles restent aussi dans le mail .eml joint. */
      const DEPOT_LIENS = false;
      const rubriquePieces = async (mailId, pj, etape) => {
        pj = pj || { choisies: [], autres: [] };
        if (!pj.choisies.length && !(pj.autres || []).length) return '';
        const lignes = pj.choisies.map((p) => '• ' + p.nom + ' (jointe)');
        for (const p of pj.autres || []) {
          const nom = typeof p === 'string' ? p : p.nom;
          // 14/12/2026, 17 h 35 (Guillaume) : liens de téléchargement mis de côté « pour le moment » → la pièce est dans le .eml.
          if (typeof p === 'string' || !DEPOT_LIENS) { lignes.push('• ' + nom + ' (format refusé par Ulyss : dans le mail .eml joint)'); continue; }
          try {
            if (etape) etape('Dépôt de « ' + nom + ' » (format refusé par Ulyss)…');
            const r = await serveurMails({ action: 'deposer', id: mailId, n: p.n });
            const h = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
            lignes.push('• <a href="' + h(r.url) + '">' + h(nom) + '</a> — à télécharger (format non accepté par Ulyss, conservé 2 ans ; aussi dans le mail .eml joint)');
          } catch (e) { lignes.push('• ' + nom + ' (non jointe : format refusé par Ulyss, elle est dans le mail .eml joint)'); }
        }
        return '\n' + VIDE + '\nPIÈCES JOINTES DU MAIL\n' + lignes.join('\n');
      };
      /* Envois lourds (15/12/2026, 7 h 04, Guillaume : versement d'un mail de 5 photos, 12,6 Mo + .eml ≈ 30 Mo en un seul envoi →
         « Ulyss n'a pas enregistré le message »). 1) Photos de plus de 1,2 Mo redimensionnées (2 400 px au plus) et recompressées en
         JPEG ; l'original reste dans le .eml. 2) Envoi découpé en lots de 9 Mo au plus : premier message avec le texte, puis
         « Suite des pièces jointes (k/N) » dans le même échange, chacun relu. */
      const LOT_MAX = 9 * 1048576, EML_MAX = 13 * 1048576;
      const allegerImage = async (f) => {
        if (!/^image\/(jpe?g|png|webp|bmp)$/i.test(f.type || '') && !/\.(jpe?g|png|webp|bmp)$/i.test(f.name)) return f;
        if (f.size <= 1.2 * 1048576) return f;
        try {
          const img = await createImageBitmap(f, { imageOrientation: 'from-image' });
          const k = Math.min(1, 2400 / Math.max(img.width, img.height));
          const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
          const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
          if (!b || b.size >= f.size) return f;
          return new File([b], f.name.replace(/\.(png|webp|bmp|jpeg)$/i, '.jpg'), { type: 'image/jpeg' });
        } catch (e) { return f; }
      };
      const decouperLots = (fichiers) => {
        // Les fichiers plus gros qu'un lot (ex. un .eml qui contient toutes les photos) partent seuls, en dernier : si Ulyss les
        // refuse, le texte et les autres pièces sont déjà enregistrés et le refus est signalé.
        const gros = fichiers.filter((f) => f.size > LOT_MAX);
        const lots = []; let cur = [], t = 0;
        fichiers.filter((f) => f.size <= LOT_MAX).forEach((f) => { if (cur.length && t + f.size > LOT_MAX) { lots.push(cur); cur = []; t = 0; } cur.push(f); t += f.size; });
        if (cur.length) lots.push(cur);
        if (!lots.length && gros.length) lots.push([]);   // le premier message (texte) part toujours sans fichier trop lourd
        gros.forEach((f) => lots.push([f]));
        return lots;
      };
      const noteEmlLourd = (boite) => fichiersDuMail.emlTropLourd ? '\n• Mail d\'origine (.eml, ' + mo(fichiersDuMail.emlTropLourd) + ') trop lourd pour Ulyss : non joint, conservé dans la boîte ' + (boite || 'contact') + '.' : '';
      const mo = (n) => (n / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo';
      // avecEml (15/12/2026) : la case « Joindre le mail d'origine (.eml) » ne commande plus que le .eml ; les pièces cochées partent
      // toujours (avant, la décocher retirait aussi les photos, sans avertissement — dossier CLANET, envois 3 et 4).
      const fichiersDuMail = async (mailId, pj, etape, avecEml = true) => {
        const l = [];
        fichiersDuMail.emlTropLourd = 0;
        if (avecEml) {
          const e = await serveurMails({ action: 'eml', id: mailId });
          const bin = atob(e.base64); const oct = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) oct[i] = bin.charCodeAt(i);
          // Ulyss refuse un .eml trop lourd (15/12/2026 : 13,3 Mo accepté, 17,8 Mo refusé en 422) : au-delà de 13 Mo il n'est pas
          // envoyé (le message le dit, il reste dans la boîte contact) — plus de raison de décocher la case et de perdre les photos.
          if (oct.length > EML_MAX) fichiersDuMail.emlTropLourd = oct.length;
          else l.push(new File([oct], e.nom || 'mail.eml', { type: 'message/rfc822' }));
        }
        for (const p of (pj && pj.choisies) || []) {
          if (etape) etape('Récupération de la pièce jointe « ' + p.nom + ' »…');
          const e2 = await serveurMails({ action: 'piece', id: mailId, n: p.n });
          const b2 = atob(e2.base64); const o2 = new Uint8Array(b2.length); for (let i = 0; i < b2.length; i++) o2[i] = b2.charCodeAt(i);
          l.push(await allegerImage(new File([o2], e2.nom || p.nom, { type: e2.type || 'application/octet-stream' })));
        }
        return l;
      };
      const creerDemande = async (dossierId, chemin, sujetTxt, collabIds, messageTxt, mailId, etape, pj, avecEml = true, fichiersEnPlus = []) => {
        // pj = { choisies: [{ n, nom }], autres: [noms non joints] } : pièces jointes du mail à joindre au message.
        pj = pj || { choisies: [], autres: [] };
        if (mailId) messageTxt += await rubriquePieces(mailId, pj, etape);
        const page = enDoc(await lirePage('/contracts/' + dossierId + '/' + chemin + '/new'));
        const form = page.querySelector('form[action$="/' + chemin + '"]');
        const jeton = (form && (form.querySelector('[name="authenticity_token"]') || {}).value) || ((page.querySelector('meta[name="csrf-token"]') || {}).content) || ((document.querySelector('meta[name="csrf-token"]') || {}).content);
        if (!form || !jeton) throw new Error('formulaire Ulyss introuvable');
        const avant = await idsDemandes(dossierId, chemin);
        const fd = new FormData();
        fd.append('authenticity_token', jeton);
        fd.append('service_request[subject]', propre(sujetTxt));
        fd.append('service_request[collaborator_ids][]', '');
        collabIds.forEach((v) => fd.append('service_request[collaborator_ids][]', v));
        fd.append('service_request[team_collaborator_ids][]', '');
        fd.append('service_request[service_request_items_attributes][0][message]', messageTxt);
        let nomEml = '', lots = [[]];
        if (mailId) {
          if (etape) etape('Récupération du mail d\'origine et des pièces jointes…');
          const fichiers = await fichiersDuMail(mailId, pj, etape, avecEml);
          nomEml = fichiers.length && /\.eml$/i.test(fichiers[0].name) ? fichiers[0].name : '';
          if (fichiersDuMail.emlTropLourd) fd.set('service_request[service_request_items_attributes][0][message]', messageTxt + noteEmlLourd());
          lots = decouperLots(fichiers);
          if (!lots.length) lots = [[]];
          lots[0].forEach((f, k) => fd.append('service_request[service_request_items_attributes][0][documents_attributes][' + k + '][file]', f));
        }
        if (!mailId && fichiersEnPlus.length) {   // Nouveau mail : ses fichiers joints (15/12/2026)
          lots = decouperLots(fichiersEnPlus);
          if (!lots.length) lots = [[]];
          lots[0].forEach((f, k) => fd.append('service_request[service_request_items_attributes][0][documents_attributes][' + k + '][file]', f));
        }
        if (etape) etape('Enregistrement de ' + (chemin === 'after_sales_requests' ? 'la demande de SAV' : 'l\'échange client') + '…');
        const rep = await fetch(form.getAttribute('action'), { method: 'POST', body: fd, credentials: 'same-origin', headers: { Accept: 'text/vnd.turbo-stream.html, text/html, application/xhtml+xml' } });
        if (etape) etape('Relecture dans Ulyss…');
        const apres = await idsDemandes(dossierId, chemin);
        const nouveaux = apres.filter((v) => !avant.includes(v));
        if (nouveaux.length !== 1) throw new Error(nouveaux.length ? 'plusieurs nouvelles demandes trouvées, à vérifier dans le dossier' : 'Ulyss n\'a rien enregistré (réponse ' + rep.status + (rep.status === 422 && pj.choisies.length ? ' — une pièce jointe a peut-être été refusée : décochez-la et réessayez' : '') + ')');
        const url = '/contracts/' + dossierId + '/' + chemin + '/' + nouveaux[0];
        const dDet = enDoc(await lirePage(url)); const det = dDet.body.textContent.replace(/\s+/g, ' ');
        const attendus = mailId ? (nomEml ? 1 : 0) + pj.choisies.length : fichiersEnPlus.length;
        let nbDocs = Math.max(0, ...[...dDet.body.querySelectorAll('*')].map((e) => (propre(e.textContent).match(/^(\d+) documents?$/i) || [])[1]).filter(Boolean).map(Number));
        const manques = [];
        for (let k = 1; k < lots.length; k++) {
          const t2 = 'Suite des pièces jointes (' + (k + 1) + '/' + lots.length + ') — ' + propre(sujetTxt).slice(0, 60) + ' — ' + new Date().toLocaleString('fr-FR');
          if (etape) etape('Envoi des pièces jointes ' + (k + 1) + '/' + lots.length + '…');
          try { nbDocs += await posterMessage(url, t2, t2, lots[k]); } catch (e) { manques.push(lots[k].map((f) => f.name).join(', ') + ' : ' + e.message); }
        }
        return { manques, url, id: nouveaux[0], nomEml, nbDocs, attendus, sujetOk: det.indexOf(propre(sujetTxt).slice(0, 60)) >= 0, docOk: nbDocs >= attendus && !manques.length };
      };
      /*
       * Création complète d'un dossier depuis un mail « Nouveau devis » / « Prise de RDV » (11/12/2026, feu vert de Guillaume) :
       * client (ou client existant), dossier déménagement avec ses deux premiers lieux, lieux suivants, période, instructions,
       * commercial, inventaire (libellés exacts du catalogue Meubles, volume jamais touché), puis échange client « Demande devis
       * <trajet> » avec le mail joint. Chaque étape est relue dans Ulyss ; à la première étape non confirmée, tout s'arrête et le
       * journal dit ce qui a déjà été créé. Rien n'est jamais supprimé.
       */
      /*
       * Mise en forme du message versé dans Ulyss (11/12/2026, Guillaume : « plus propre, avec des retours à la ligne »).
       * Ulyss affiche le texte avec simple_format : un retour = saut de ligne, mais deux retours = nouveau paragraphe SANS
       * espace visible. Une ligne vide s'obtient donc avec une espace insécable seule sur sa ligne (VIDE).
       * Le mail d'origine est nettoyé : lignes recollées (coupures de la messagerie), partie citée retirée (« Le … a écrit : »,
       * lignes « > »), lignes vides en trop supprimées. Le mail complet reste dans le .eml joint.
       */
      const VIDE = ' ';
      const SEP = '────────────────────';
      const nettoyerMail = (texte) => {
        let l = String(texte || '').replace(/\r/g, '').split('\n').map((z) => z.replace(/\s+$/, ''));
        // Coupe à la partie citée : « Le … a écrit : » (parfois sur deux lignes), « -----Original Message----- », « De : … » + « Envoyé : … »
        for (let i = 0; i < l.length; i++) {
          const deux = l[i] + ' ' + (l[i + 1] || '');
          if (/^\s*(Le|On)\s.{4,160}(a écrit|wrote)\s*:?\s*$/i.test(l[i]) || /^\s*(Le|On)\s.{4,200}(a écrit|wrote)\s*:\s*$/i.test(deux)
            || /^\s*-{2,}\s*(Original Message|Message d'origine|Message transféré|Forwarded message)/i.test(l[i])
            || (/^\s*(De|From)\s*:/i.test(l[i]) && /^\s*(Envoyé|Sent|Date)\s*:/i.test(l[i + 1] || ''))
            || (/^\s*>/.test(l[i]) && l.slice(i, i + 3).every((z) => /^\s*>|^\s*$/.test(z)))) { l = l.slice(0, i); break; }
        }
        // Recolle les lignes d'un même paragraphe coupées par la messagerie (ligne longue qui ne finit pas une phrase).
        const out = [];
        l.forEach((z) => {
          const t = z.trim(), prec = out.length ? out[out.length - 1] : '';
          if (t && prec && prec.length >= 45 && !/[.!?:;]$/.test(prec) && /^[a-zà-ÿ0-9(«"']/.test(t)) out[out.length - 1] = prec + ' ' + t;
          else out.push(t);
        });
        // Lignes vides : une seule à la suite, aucune en tête ni en fin.
        const res = [];
        out.forEach((z) => { if (!z && (!res.length || !res[res.length - 1])) return; res.push(z); });
        while (res.length && !res[res.length - 1]) res.pop();
        return res;
      };
      /* Assemble des rubriques { titre, lignes[] } en un texte lisible dans Ulyss. */
      const messageUlyss = (rubriques, limite = 6000) => {
        const lignes = [];
        rubriques.filter((r) => r && r.lignes && r.lignes.filter(Boolean).length).forEach((r, i) => {
          if (i) lignes.push(VIDE);
          if (r.separateur) lignes.push(SEP);
          if (r.titre) lignes.push(r.titre.toUpperCase());
          r.lignes.forEach((z) => lignes.push(z === '' ? VIDE : z));
        });
        let t = lignes.join('\n');
        if (t.length > limite) t = t.slice(0, limite - 60).replace(/\n[^\n]*$/, '') + '\n[…tronqué : le mail complet est dans la pièce jointe]';
        return t;
      };
      /* Retire des actions « consigner / noter / verser l'échange (ou le mail) dans le dossier » : l'échange client est lui-même
         cette trace (Guillaume, 11/12). « Noter l'échange et prévoir une relance » devient « Prévoir une relance ». */
      const actionsUtiles = (actions) => (actions || []).map((z) => String(z || '').replace(/^\s*(consign|not|enregistr|vers|archiv|trac|rattach|ajout|reporter|classer)\S*\s+(l['’]\s*|le |cet |ce )?(échange|mail|message|courriel)\b[^,;]*?((\s+(et|puis)\s+)|[,;]\s*|$)/i, '').trim())
        .filter((z) => z && !/^(dans|au) (le )?dossier/i.test(z)).map((z) => z[0].toUpperCase() + z.slice(1));
      const enteteMail = (x, date) => ['De : ' + (x.de || '').replace(/\s+/g, ' ').trim(), 'Reçu le : ' + date + (x.boite ? ' sur ' + x.boite : ''), 'Objet : ' + (x.objet || '')];
      const STRUCT_ID = { FRA: '1', LDL: '2', BD: '3', FLS: '4' };
      const COMMERCIAL_DEF = { FRA: 'Sylvain CHALARD', LDL: 'Geoffrey JACQUET', BD: 'Geoffrey JACQUET' };
      const CIV = { 'M.': 'male', 'Mme.': 'female', 'Me.': 'other', 'M. et Mme.': 'both' };
      const PIECES_U = ['Entrée/Couloirs', 'Cuisine', 'Buanderie', 'Salon', 'Salle à manger', 'Chambre 1', 'Chambre 2', 'Chambre 3', 'Chambre 4', 'Bureau', 'Salle de bain 1', 'Salle de bain 2', 'WC', 'Cave', 'Grenier', 'Garage', 'Extérieur'];
      const CASES = [['panneaux', 'sign', 'Panneaux'], ['passage_fenetre', 'window', 'Passage fenêtre'], ['ascenseur', 'ascenseur', 'Ascenseur'], ['vehicule_spe', 'special_vehicule', 'Véhicule spé.'], ['dem_stationnement', 'park_agreement', 'Dem. de stationnement'], ['monte_meubles', 'elevator', 'Monte-meubles']];
      const sansAccent = (t) => propre(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
      const oui = (v) => v === true || /^(oui|true|yes|1)$/i.test(String(v == null ? '' : v));
      const telUlyss = (t) => {
        let d = String(t || '').replace(/\D/g, '');
        if (/^(33|0033)/.test(d) && d.length >= 11) d = '0' + d.replace(/^(0033|33)/, '');
        if (d.length > 10) d = '0' + d.slice(-9);
        return d.length === 10 && d[0] === '0' ? d.replace(/(\d\d)(?=\d)/g, '$1 ') : '';
      };
      const enIso = (t) => { const m2 = String(t || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m2 ? m2[3] + '-' + ('0' + m2[2]).slice(-2) + '-' + ('0' + m2[1]).slice(-2) : (/^\d{4}-\d{2}-\d{2}$/.test(t || '') ? t : ''); };
      const posterForm = async (action, fd) => { const r = await fetch(action, { method: 'POST', body: fd, credentials: 'same-origin', headers: { Accept: 'text/vnd.turbo-stream.html, text/html, application/xhtml+xml' } }); return { r, h: await r.text() }; };
      const erreursUlyss = (h) => { const d = enDoc(String(h).replace(/<\/?template>/g, '')); return [...d.querySelectorAll('.field_with_errors + *, .error, .text-red, .invalid-feedback, [id^="flash"] .alert, .alert-danger')].map((e) => propre(e.textContent)).filter((t) => t && t.length < 200).slice(0, 4).join(' · '); };
      const fixer = (fd, nom, val) => { fd.delete(nom); fd.append(nom, val == null ? '' : String(val)); };
      const cocher = (fd, nom, on) => { fd.delete(nom); fd.append(nom, '0'); if (on) fd.append(nom, '1'); };
      const dernierDossier = async () => (( await lirePage('/contracts')).match(/\/contracts\/(\d+)/) || [])[1] || '';
      const creer = (m, x, a, cible) => {
        const d0 = a.dossier || {}, cl = a.client || {};
        const champ = 'box-sizing:border-box;font:inherit;font-size:12.5px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px';
        const inp = (v, w, ph) => el('input', { type: 'text', value: v == null ? '' : String(v), placeholder: ph || '', style: champ + ';width:' + (w || '100%') });
        const sel = (opts, v, w) => { const s2 = el('select', { style: champ + (w ? ';width:' + w : '') }, ...opts.map((o) => Array.isArray(o) ? el('option', { value: o[0] }, o[1]) : el('option', { value: o }, o))); s2.value = v == null ? '' : v; return s2; };
        const coche = (on) => { const c = el('input', { type: 'checkbox' }); c.checked = !!on; return c; };
        const titre = (t) => el('div', { style: 'font-size:12.5px;font-weight:700;color:#111a66;margin:10px 0 4px;text-transform:uppercase;letter-spacing:.03em' }, t);
        const ligneF = (lib, ...enf) => el('div', { style: 'display:grid;grid-template-columns:120px minmax(0,1fr);gap:8px;align-items:center;margin:3px 0' }, el('div', { style: 'font-size:12px;font-weight:600;color:#334155' }, lib), el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:center' }, ...enf));
        const ste = STRUCT_ID[a.societe] ? a.societe : (STRUCT_ID[m.societe] ? m.societe : 'FRA');
        // --- Client
        const fSte = sel([['FRA', 'FRA · Fraisseix'], ['LDL', 'LDL · Déménageurs Limousins'], ['BD', 'BD · Bardon']], ste, '210px');
        const fCiv = sel([['', '—'], 'M.', 'Mme.', 'Me.', 'M. et Mme.'], cl.civilite || '', '110px');
        const fNom = inp(String(cl.nom || '').toUpperCase(), '180px', 'NOM');
        const fPre = inp(cl.prenom || '', '160px', 'Prénom');
        const fMail = inp(cl.email || (a.expediteur || {}).email || '', '240px', 'e-mail');
        const telOk = telUlyss(cl.telephone);
        const fTel = inp(telOk || '06 00 00 00 00', '140px', '06 12 34 56 78');
        const avisTel = el('span', { style: 'font-size:11.5px;color:#b45309' }, telOk ? '' : 'téléphone absent du mail : numéro provisoire');
        const zoneDoublon = el('div', { style: 'font-size:12px;margin:4px 0 0 128px' });
        let clientExistant = '';
        // --- Dossier
        const lieuxA = (a.lieux || []).map((l) => Object.assign({}, l));
        const dep = (l) => String(l.code_postal || '').slice(0, 2);
        const trajetDe = () => { const t = []; lieux.filter((l) => !l.dechet.checked && l.sens.value === 'departure').concat(lieux.filter((l) => !l.dechet.checked && l.sens.value === 'arrival')).forEach((l) => { const v = String(l.cp.value || '').slice(0, 2); if (v && t[t.length - 1] !== v) t.push(v); }); if (fGm.checked && t.length > 1) t.splice(t.length - 1, 0, 'GM'); return t.length === 1 ? t[0] + '>' + t[0] : t.join('>'); };
        const fNomOp = inp(d0.nom_operation || '', '160px', '87>33');
        const fType = sel([['special', 'Spécial'], ['grouping', 'Groupage'], ['without_mileage', 'Urbain']], /group/i.test(d0.type_demenagement || '') ? 'grouping' : /urbain/i.test(d0.type_demenagement || '') ? 'without_mileage' : 'special', '120px');
        const fGm = coche(oui(d0.garde_meuble));
        const fDeb = el('input', { type: 'date', value: enIso(d0.periode_debut), style: champ });
        const fFin = el('input', { type: 'date', value: enIso(d0.periode_fin || d0.periode_debut), style: champ });
        const fCom = inp(COMMERCIAL_DEF[ste] || '', '200px', 'Prénom NOM');
        fSte.onchange = () => { fCom.value = COMMERCIAL_DEF[fSte.value] || fCom.value; if (typeof suiviC !== 'undefined') suiviC.defaut(fCom.value, a.suivi || []); };
        fCom.addEventListener('change', () => { if (typeof suiviC !== 'undefined') suiviC.defaut(propre(fCom.value), a.suivi || []); });
        const rdv = a.rdv || {};
        const fInstr = el('textarea', { rows: 2, style: champ + ';width:100%;resize:vertical' });
        fInstr.value = '';   // (14/12/2026, Guillaume) : rien d'écrit d'office dans Instructions — ni marqueur, ni « VISITE À PLANIFIER ».
        const typeDossier = /self/i.test(d0.type_dossier || '') ? 'self' : /garde/i.test(d0.type_dossier || '') ? 'gm' : 'dem';
        // --- Lieux
        const nomLieu = (l, i) => l.dechet.checked ? 'Déchetterie' : ((l.sens.value === 'departure' ? 'Chargement ' : 'Livraison ') + i + (propre(l.cpl.value) ? ' · ' + propre(l.cpl.value) : propre(l.ville.value) ? ' · ' + propre(l.ville.value) : ''));
        const lieux = [];
        const zoneLieux = el('div');
        const ajouterLieu = (l) => {
          const o = { code: l.id || '', sens: sel([['departure', 'Chargement'], ['arrival', 'Livraison']], l.sens === 'livraison' || l.sens === 'arrival' || l.dechetterie ? 'arrival' : 'departure', '110px'),
            rue: inp(l.rue || ((l.ville || l.code_postal) ? 'à préciser' : ''), '200px', 'Rue'), cpl: inp(l.complement || '', '150px', 'Complément'), cp: inp(l.code_postal || '', '64px', 'CP'), ville: inp(l.ville || '', '130px', 'Ville'),
            etage: inp(l.etage == null ? '' : l.etage, '60px', 'Étage'), com: inp(l.commentaire || '', '220px', 'Commentaire'), dechet: coche(!!l.dechetterie), cases: {} };
          CASES.forEach(([k]) => { o.cases[k] = coche(oui(l[k])); });
          o.ligne = el('div', { style: 'border:1px solid #e2e8f0;border-radius:8px;padding:6px 8px;margin:4px 0;background:#fff' },
            el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:center' }, el('b', { style: 'font-size:12px;min-width:26px' }, o.code || '+'), o.sens, o.rue, o.cpl, o.cp, o.ville, o.etage),
            el('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:4px;font-size:11.5px;color:#334155' }, o.com, ...CASES.map(([k, , lib]) => el('label', { style: 'display:flex;gap:3px;align-items:center' }, o.cases[k], lib)), el('label', { style: 'display:flex;gap:3px;align-items:center' }, o.dechet, 'Déchetterie'),
              el('button', { type: 'button', class: 'btn', style: 'font-size:11px;padding:1px 7px', onclick: () => { lieux.splice(lieux.indexOf(o), 1); o.ligne.remove(); } }, 'Retirer')));
          lieux.push(o); zoneLieux.appendChild(o.ligne); return o;
        };
        lieuxA.forEach(ajouterLieu);
        if (!lieux.some((l) => l.sens.value === 'departure')) ajouterLieu({ id: 'C1', sens: 'chargement' });
        if (!lieux.some((l) => l.sens.value === 'arrival')) ajouterLieu({ id: 'L1', sens: 'livraison' });
        const btnLieu = (t, l) => el('button', { type: 'button', class: 'btn', style: 'font-size:11.5px', onclick: () => ajouterLieu(l) }, t);
        // --- Inventaire
        const inv = [];
        const zoneInv = el('div');
        const codesLieux = () => lieux.map((l, i) => l.code || ('#' + (i + 1)));
        (a.inventaire || []).forEach((it) => {
          const o = { pris: coche(!it.hors_catalogue), dep: inp(it.depart || 'C1', '44px'), arr: inp(it.arrivee || 'L1', '44px'), piece: sel(PIECES_U, PIECES_U.includes(it.piece) ? it.piece : 'Entrée/Couloirs', '130px'),
            des: inp(it.designation || '', '200px'), q: el('input', { type: 'number', min: 1, value: it.quantite || 1, style: champ + ';width:56px' }), dd: coche(oui(it.D != null ? it.D : it.d)), rr: coche(oui(it.R != null ? it.R : it.r)), rem: it.remarque || '' };
          o.ligne = el('div', { style: 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:12px;margin:2px 0' }, o.pris, o.dep, '→', o.arr, o.piece, o.des, 'Qté', o.q, el('label', {}, o.dd, 'D'), el('label', {}, o.rr, 'R'), o.rem ? el('span', { style: 'color:#64748b' }, o.rem) : '', it.hors_catalogue ? el('span', { style: 'color:#b45309' }, 'hors catalogue') : '');
          inv.push(o); zoneInv.appendChild(o.ligne);
        });
        // --- Échange client
        const verbe = a.verdict === 'prise_rdv' ? 'Demande RDV' : 'Demande devis';
        const fSujet = inp('', '100%');
        const majSujet = () => { if (!fSujet.dataset.touche) fSujet.value = verbe + ' ' + (propre(fNomOp.value) || trajetDe()); };
        fSujet.oninput = () => { fSujet.dataset.touche = '1'; };
        const suiviC = choixSuivi(champ);
        suiviC.defaut(COMMERCIAL_DEF[ste] || '', a.suivi || []);
        const date = (() => { const t = new Date(x.recu || m.recu); return isNaN(t) ? '' : t.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }); })();
        const fMsg = el('textarea', { rows: 8, style: champ + ';width:100%;resize:vertical;line-height:1.4' });
        const remarques = (a.inventaire || []).filter((i) => i.remarque).map((i) => i.designation + ' : ' + i.remarque);
        const corps = messageUlyss([
          { titre: 'Synthèse', lignes: [d0.instructions || a.resume || ''] },
          { titre: 'Passage en garde-meuble', lignes: fGm.checked ? [d0.relivraison_debut ? 'Relivraison : ' + d0.relivraison_debut + (d0.relivraison_fin && d0.relivraison_fin !== d0.relivraison_debut ? ' → ' + d0.relivraison_fin : '') : 'Relivraison : date à préciser', d0.duree_gm ? 'Durée annoncée : ' + d0.duree_gm : ''].filter(Boolean) : [] },
          { titre: 'Remarques inventaire', lignes: remarques.map((z) => '• ' + z) },
          { titre: 'À vérifier', lignes: !telOk ? ['• Téléphone absent du mail : 06 00 00 00 00 saisi provisoirement.'] : [] },
          { titre: 'Mail d\'origine', separateur: true, lignes: enteteMail(x, date).concat(['']).concat(nettoyerMail(x.texte)) },
        ]);
        fMsg.value = corps;
        const fJoindre = coche(true);
        const piecesC = choixPieces(m.id);
        // --- Boutons et journal
        const journal = el('div', { style: 'font-size:12.5px;margin-top:8px;line-height:1.5' });
        const noter = (etat, t, lien) => { const l = el('div', { style: 'color:' + (etat === 'ok' ? '#166534' : etat === 'ko' ? '#b91c1c' : etat === 'av' ? '#b45309' : '#475569') }, (etat === 'ok' ? '✔ ' : etat === 'ko' ? '✖ ' : etat === 'av' ? '⚠ ' : '… ') + t); if (lien) l.append(' — ', el('a', { href: lien, target: '_blank', style: 'color:#1d4ed8' }, 'ouvrir')); journal.appendChild(l); return l; };
        const lancer = el('button', { type: 'button', class: 'btn', style: 'background:#111a66;color:#fff;border-color:#111a66' }, 'Créer dans Ulyss');
        const fermer = el('button', { type: 'button', class: 'btn', onclick: () => panneau.remove() }, 'Fermer');
        let arme = false, enCours = false;
        const chercherDoublons = async () => {
          zoneDoublon.replaceChildren('Recherche d\'un client existant…');
          const cles = [telUlyss(fTel.value) !== '06 00 00 00 00' ? telUlyss(fTel.value) : '', propre(fMail.value), propre(fNom.value)].filter(Boolean);
          const vus = new Map();
          for (const k of cles) {
            try {
              const doc = enDoc(await lirePage('/customers/filter?filter_customer%5Bsearch%5D=' + encodeURIComponent(k)));
              [...doc.querySelectorAll('tbody tr')].forEach((tr) => { const id = (tr.innerHTML.match(/\/customers\/(\d+)/) || [])[1]; if (id && !vus.has(id)) vus.set(id, [...tr.cells].map((c) => propre(c.textContent)).filter(Boolean).join(' · ').slice(0, 120) + ' (trouvé par ' + (k === propre(fNom.value) ? 'le nom' : k.indexOf('@') > 0 ? 'l\'e-mail' : 'le téléphone') + ')'); });
            } catch (e) { /* recherche suivante */ }
          }
          const radios = [el('label', { style: 'display:block' }, el('input', { type: 'radio', name: 'cli-' + m.id, value: '', checked: true, onchange: () => { clientExistant = ''; } }), ' Créer un nouveau client')];
          vus.forEach((t, id) => radios.push(el('label', { style: 'display:block' }, el('input', { type: 'radio', name: 'cli-' + m.id, value: id, onchange: () => { clientExistant = id; } }), ' Utiliser le client existant : ' + t, ' ', el('a', { href: '/customers/' + id, target: '_blank', style: 'color:#1d4ed8' }, 'voir'))));
          clientExistant = '';
          zoneDoublon.replaceChildren(vus.size ? el('div', { style: 'color:#b45309;font-weight:600' }, vus.size + ' client(s) existant(s) possible(s) :') : el('div', { style: 'color:#166534' }, 'Aucun client existant trouvé (téléphone, e-mail, nom).'), ...radios);
        };
        const executer = async () => {
          enCours = true; lancer.disabled = true; lancer.textContent = 'Création en cours…'; journal.replaceChildren();
          const fait = [];
          try {
            const steCode = fSte.value;
            if (typeDossier !== 'dem') throw new Error((typeDossier === 'self' ? 'Self-Stockage' : 'Garde-Meuble seul') + ' : création pas encore prise en charge par l\'outil, à saisir à la main');
            const tel = telUlyss(fTel.value); if (!tel) throw new Error('téléphone invalide (format 06 12 34 56 78)');
            if (!propre(fNom.value)) throw new Error('nom du client manquant');
            const L = lieux.slice(); const ch = L.filter((l) => l.sens.value === 'departure' && !l.dechet.checked), lv = L.filter((l) => l.sens.value === 'arrival' && !l.dechet.checked).concat(L.filter((l) => l.dechet.checked));
            if (!ch.length || !lv.length) throw new Error('il faut au moins un lieu de chargement et un lieu de livraison');
            L.forEach((l, i) => { l.nom = nomLieu(l, (l.sens.value === 'departure' ? ch : lv).indexOf(l) + 1); if (l.dechet.checked) { l.rue.value = l.rue.value || 'Déchetterie'; l.cp.value = l.cp.value || '87000'; l.ville.value = l.ville.value || 'LIMOGES'; } if (!propre(l.cp.value)) { l.rue.value = l.rue.value || 'à préciser'; l.cp.value = '87000'; l.ville.value = l.ville.value || 'LIMOGES'; } if (!propre(l.rue.value)) l.rue.value = 'à préciser'; });
            // 1. Client
            let cid = clientExistant;
            if (cid) { noter('ok', 'Client existant utilisé', '/customers/' + cid); }
            else {
              const etp = noter('', 'Création du client…');
              const page = enDoc(await lirePage('/customers/new'));
              const form = page.querySelector('form[action="/customers"]');
              if (!form) throw new Error('formulaire client introuvable');
              const fd = new FormData(form);
              const c1 = ch[0];
              fixer(fd, 'customer[profile_attributes][structure_id]', STRUCT_ID[steCode]); fixer(fd, 'customer[civility]', CIV[fCiv.value] || '');
              fixer(fd, 'customer[profile_attributes][lastname]', propre(fNom.value).toUpperCase()); fixer(fd, 'customer[profile_attributes][firstname]', propre(fPre.value).replace(/(^|[\s-])(\p{L})/gu, (z, s1, l1) => s1 + l1.toUpperCase()));
              fixer(fd, 'customer[profile_attributes][account_attributes][email]', propre(fMail.value)); fixer(fd, 'customer[phone]', tel);
              cocher(fd, 'customer[same_addresses]', true);
              [0, 1].forEach((k) => { const b = 'customer[sites_attributes][' + k + ']'; fixer(fd, b + '[name]', k ? 'Facturation' : 'Domicile'); fixer(fd, b + '[address_attributes][street]', propre(c1.rue.value)); fixer(fd, b + '[address_attributes][complement]', propre(c1.cpl.value)); fixer(fd, b + '[address_attributes][zip_code]', propre(c1.cp.value)); fixer(fd, b + '[address_attributes][city]', propre(c1.ville.value).toUpperCase()); fixer(fd, b + '[address_attributes][stage]', propre(c1.etage.value)); fixer(fd, b + '[address_attributes][country]', 'France'); });
              const { r, h } = await posterForm('/customers', fd);
              cid = (r.url.match(/\/customers\/(\d+)/) || [])[1];
              if (!cid) { const doc = enDoc(await lirePage('/customers/filter?filter_customer%5Bsearch%5D=' + encodeURIComponent(tel))); const tr = [...doc.querySelectorAll('tbody tr')].find((t2) => sansAccent(t2.textContent).indexOf(sansAccent(fNom.value)) >= 0); cid = tr && (tr.innerHTML.match(/\/customers\/(\d+)/) || [])[1]; }
              if (!cid) throw new Error('client non créé' + (erreursUlyss(h) ? ' : ' + erreursUlyss(h) : ' (réponse ' + r.status + ')'));
              const fiche = await lirePage('/customers/' + cid);
              if (sansAccent(fiche).indexOf(sansAccent(fNom.value)) < 0) throw new Error('client créé mais introuvable à la relecture');
              etp.remove(); noter('ok', 'Client créé', '/customers/' + cid); fait.push('client');
            }
            // 2. Dossier (brouillon puis envoi final)
            let etp = noter('', 'Création du dossier…');
            const avant = await dernierDossier();
            const p1 = enDoc(await lirePage('/contracts/new?contract%5Bcustomer_id%5D=' + cid));
            const f1 = p1.querySelector('form[action="/contracts"]'); if (!f1) throw new Error('formulaire de dossier introuvable');
            const fd1 = new FormData(f1); fixer(fd1, 'contract[contractable_type]', 'MovingContract'); fixer(fd1, 'contract[name]', propre(fNomOp.value) || trajetDe());
            const b1 = await posterForm('/contracts', fd1);
            const f2 = enDoc(b1.h.replace(/<\/?template>/g, '')).querySelector('form[action="/contracts"]');
            if (!f2 || !f2.querySelector('[name^="contract[contractable_attributes][places_attributes]"]')) throw new Error('2ᵉ écran du dossier introuvable');
            const fd2 = new FormData(f2);
            fixer(fd2, 'contract[contractable_type]', 'MovingContract'); fixer(fd2, 'contract[name]', propre(fNomOp.value) || trajetDe());
            fixer(fd2, 'contract[contractable_attributes][additional_type]', fType.value); cocher(fd2, 'contract[contractable_attributes][has_furniture_storage]', fGm.checked);
            [ch[0], lv[0]].forEach((l, k) => { const b = 'contract[contractable_attributes][places_attributes][' + k + ']'; fixer(fd2, b + '[site_id]', ''); fixer(fd2, b + '[name]', l.nom); fixer(fd2, b + '[address_attributes][street]', propre(l.rue.value)); fixer(fd2, b + '[address_attributes][complement]', propre(l.cpl.value)); fixer(fd2, b + '[address_attributes][zip_code]', propre(l.cp.value)); fixer(fd2, b + '[address_attributes][city]', propre(l.ville.value).toUpperCase()); fixer(fd2, b + '[address_attributes][stage]', propre(l.etage.value)); fixer(fd2, b + '[address_attributes][country]', 'France'); fixer(fd2, b + '[comment]', propre(l.com.value)); CASES.forEach(([k2, nom]) => cocher(fd2, b + '[' + nom + ']', l.cases[k2].checked)); cocher(fd2, b + '[tsb]', false); });
            fd2.delete('draft');
            const b2 = await posterForm('/contracts', fd2);
            let did = (b2.r.url.match(/\/contracts\/(\d+)/) || [])[1];
            const apres = await dernierDossier();
            if (!did && apres && apres !== avant) did = apres;
            if (!did || did === avant) throw new Error('dossier non créé' + (erreursUlyss(b2.h) ? ' : ' + erreursUlyss(b2.h) : ' (réponse ' + b2.r.status + ')'));
            const pageD = await lirePage('/contracts/' + did);
            const ref = (pageD.match(/DGT[CD][FLB]\d{4}-\d{3}(?:_\d+)?/) || [])[0] || '';
            if (pageD.indexOf('/customers/' + cid) < 0 && sansAccent(pageD).indexOf(sansAccent(fNom.value)) < 0) throw new Error('dossier ' + did + ' créé mais le client n\'y apparaît pas');
            etp.remove(); noter('ok', 'Dossier ' + (ref || did) + ' créé', '/contracts/' + did); fait.push('dossier ' + (ref || did));
            // 3. Lieux suivants
            const autres = ch.slice(1).concat(lv.slice(1));
            for (const l of autres) {
              etp = noter('', 'Ajout du lieu « ' + l.nom + ' »…');
              const pf = enDoc(await lirePage('/contracts/' + did + '/places/new')).querySelector('form[action$="/places"]');
              if (!pf) throw new Error('formulaire de lieu introuvable');
              const fd = new FormData(pf); fd.delete('place[draft]');
              fixer(fd, 'place[sens]', l.sens.value); fixer(fd, 'place[site_id]', ''); fixer(fd, 'place[name]', l.nom); fixer(fd, 'place[address_attributes][street]', propre(l.rue.value)); fixer(fd, 'place[address_attributes][complement]', propre(l.cpl.value)); fixer(fd, 'place[address_attributes][zip_code]', propre(l.cp.value)); fixer(fd, 'place[address_attributes][city]', propre(l.ville.value).toUpperCase()); fixer(fd, 'place[address_attributes][stage]', propre(l.etage.value)); fixer(fd, 'place[comment]', propre(l.com.value));
              CASES.forEach(([k2, nom]) => cocher(fd, 'place[' + nom + ']', l.cases[k2].checked)); cocher(fd, 'place[tsb]', false);
              const avantL = (await lirePage('/contracts/' + did + '/places')).split('edit-place-').length;
              const rl = await posterForm(pf.getAttribute('action'), fd);
              const apresL = (await lirePage('/contracts/' + did + '/places')).split('edit-place-').length;
              const listeL = await lirePage('/contracts/' + did);
              if (listeL.indexOf(l.nom) < 0 && apresL <= avantL) throw new Error('lieu « ' + l.nom + ' » non créé' + (erreursUlyss(rl.h) ? ' : ' + erreursUlyss(rl.h) : ''));
              etp.remove(); noter('ok', 'Lieu « ' + l.nom + ' » ajouté'); fait.push('lieu ' + l.nom);
            }
            // 4. Période et instructions
            const patcher = async (chemin, f) => { const pg2 = enDoc(await lirePage('/contracts/' + did + '/' + chemin)); const fm = [...pg2.querySelectorAll('form')].find((z) => /\/contracts\/\d+(\/[a-z_]+)?$/.test(z.getAttribute('action') || '') && z.querySelector('[name="_method"]')); if (!fm) throw new Error('formulaire ' + chemin + ' introuvable'); const fd = new FormData(fm); f(fd); return posterForm(fm.getAttribute('action'), fd); };
            const iso = (v) => v ? v.split('-').reverse().join('/') : '';
            if (fDeb.value || fFin.value) {
              await patcher('edit_period_date', (fd) => { fixer(fd, 'contract[contractable_attributes][period_start]', fDeb.value || fFin.value); fixer(fd, 'contract[contractable_attributes][period_end]', fFin.value || fDeb.value); });
              const fp = enDoc(await lirePage('/contracts/' + did + '/edit_period_date'));
              const lu = (n) => ((fp.querySelector('[name="contract[contractable_attributes][' + n + ']"]') || {}).value || '');
              if (lu('period_start') !== (fDeb.value || fFin.value) || lu('period_end') !== (fFin.value || fDeb.value)) noter('av', 'Période envoyée mais Ulyss affiche ' + (iso(lu('period_start')) || '—') + ' → ' + (iso(lu('period_end')) || '—')); else noter('ok', 'Période du ' + iso(fDeb.value || fFin.value) + ' au ' + iso(fFin.value || fDeb.value));
            }
            if (propre(fInstr.value)) {
              await patcher('edit_instructions', (fd) => fixer(fd, 'contract[contractable_attributes][instructions]', fInstr.value));
              const t = enDoc(await lirePage('/contracts/' + did)).body.textContent.replace(/\s+/g, ' ');
              if (t.indexOf(propre(fInstr.value).slice(0, 30)) < 0) noter('av', 'Instructions envoyées mais non retrouvées à la relecture'); else noter('ok', 'Instructions enregistrées');
            }
            // 5. Commercial
            if (propre(fCom.value)) {
              const pe = enDoc(await lirePage('/contracts/' + did + '/edit'));
              const fe = [...pe.querySelectorAll('form')].find((z) => z.getAttribute('action') === '/contracts/' + did && z.querySelector('[name="contract[collaborator_id]"]'));
              const opt = fe && [...fe.querySelector('[name="contract[collaborator_id]"]').options].find((o) => sansAccent(o.textContent) === sansAccent(fCom.value));
              if (!opt) noter('av', 'Commercial « ' + propre(fCom.value) + ' » introuvable dans la liste d\'Ulyss : à choisir à la main');
              else {
                const fd = new FormData(fe); fixer(fd, 'contract[collaborator_id]', opt.value); await posterForm(fe.getAttribute('action'), fd);
                const dc = enDoc(await lirePage('/contracts/' + did)); const lab = [...dc.querySelectorAll('.text-secondary-title')].find((e) => propre(e.textContent) === 'Commercial');
                const lu = lab ? propre(lab.parentElement.textContent.replace(lab.textContent, '')) : '';
                if (sansAccent(lu) === sansAccent(opt.textContent)) noter('ok', 'Commercial : ' + lu); else noter('av', 'Commercial envoyé mais Ulyss affiche « ' + (lu || '—') + ' »');
              }
            }
            // 6. Inventaire
            const lignes = inv.filter((o) => o.pris.checked && propre(o.des.value));
            if (lignes.length && fGm.checked) noter('av', 'Passage en garde-meuble : inventaire (' + lignes.length + ' lignes) à saisir à la main en deux temps, l\'outil ne le fait pas encore');
            else if (lignes.length) {
              etp = noter('', 'Inventaire : lecture des lieux…');
              const listeP = await lirePage('/contracts/' + did + '/places');
              const pids = [...new Set([...listeP.matchAll(new RegExp('/contracts/' + did + '/places/(\\d+)(?=["\'])', 'g'))].map((z) => z[1]))];
              const placeDe = {};
              for (const pid of pids) { const fe = enDoc(await lirePage('/contracts/' + did + '/places/' + pid + '/edit')); const n = (fe.querySelector('[name="place[name]"]') || {}).value; if (n) placeDe[propre(n)] = pid; }
              const parCode = {}; L.forEach((l, i) => { parCode[(l.code || ('#' + (i + 1))).toUpperCase()] = l; });
              const meubles = {};
              let okL = 0; const ko = [];
              for (const o of lignes) {
                const ld = parCode[propre(o.dep.value).toUpperCase()] || ch[0], la = parCode[propre(o.arr.value).toUpperCase()] || lv[0];
                const lib = propre(o.des.value) + ' × ' + o.q.value;
                etp.textContent = '… Inventaire : ' + lib + ' (' + (okL + ko.length + 1) + '/' + lignes.length + ')';
                try {
                  const pid = placeDe[ld.nom]; if (!pid) throw new Error('lieu de départ introuvable');
                  if (!meubles[o.des.value]) { const fl = enDoc((await lirePage('/contracts/' + did + '/furnitures/filter?filter_furniture%5Bsearch%5D=' + encodeURIComponent(propre(o.des.value)))).replace(/<\/?template>/g, '')); const e2 = [...fl.querySelectorAll('[id^="furniture-"]')].find((z) => /^furniture-\d+$/.test(z.id) && sansAccent(z.getAttribute('title') || z.textContent) === sansAccent(o.des.value)); meubles[o.des.value] = e2 ? e2.id.slice(10) : ''; }
                  const fid = meubles[o.des.value]; if (!fid) throw new Error('libellé absent du catalogue Meubles');
                  const pp = enDoc(await lirePage('/contracts/' + did + '/places/' + pid));
                  const room = [...pp.querySelectorAll('[id^="room_"]')].find((z) => /^room_\d+$/.test(z.id) && sansAccent(z.textContent).indexOf(sansAccent(o.piece.value)) === 0);
                  if (!room) throw new Error('pièce « ' + o.piece.value + ' » introuvable');
                  const rUrl = '/contracts/' + did + '/places/' + pid + '/rooms/' + room.id.slice(5);
                  const zoneDe = (doc) => { const fs = [...doc.querySelectorAll('form')].filter((z) => /\/inventories(\/\d+)?$/.test(z.getAttribute('action') || '')); return fs.map((f3) => { let c = f3; while (c.parentElement && [...c.parentElement.querySelectorAll('form')].filter((z) => /\/inventories(\/\d+)?$/.test(z.getAttribute('action') || '')).length === 1) c = c.parentElement; return { f: f3, c }; }).find((z) => propre(z.c.textContent).indexOf(la.nom) === 0 || sansAccent(z.c.textContent).indexOf(sansAccent(la.nom)) >= 0); };
                  const items = (c) => [...c.querySelectorAll('form[action*="/inventory_items/"]')].filter((z) => z.querySelector('[name="inventory_item[quantity]"]')).map((z) => { let l2 = z; while (l2.parentElement && l2.parentElement.querySelectorAll('[name="inventory_item[quantity]"]').length === 1) l2 = l2.parentElement; return { id: (z.getAttribute('action').match(/inventory_items\/(\d+)/) || [])[1], action: z.getAttribute('action'), txt: propre(l2.textContent), bloc: l2 }; });
                  const doc1 = enDoc(await lirePage(rUrl)); const z1 = zoneDe(doc1); if (!z1) throw new Error('zone « ' + la.nom + ' » introuvable dans la pièce');
                  const avantI = items(z1.c).map((z) => z.id);
                  const fd = new FormData(z1.f); fixer(fd, 'inventory[inventory_items_attributes][0][furniture_id]', fid);
                  await posterForm(z1.f.getAttribute('action').replace(/^https?:\/\/[^/]+/, ''), fd);
                  const doc2 = enDoc(await lirePage(rUrl)); const z2 = zoneDe(doc2); const nv = z2 ? items(z2.c).filter((z) => !avantI.includes(z.id)) : [];
                  if (nv.length !== 1 || sansAccent(nv[0].txt).indexOf(sansAccent(o.des.value)) < 0) throw new Error('meuble non retrouvé après ajout');
                  // Chaque formulaire d'Ulyss a son propre jeton : on reprend le formulaire de la ligne (quantité, D/R) tel quel.
                  const it = nv[0];
                  const formDe = (doc, champ) => { const z = zoneDe(doc); const f5 = z && [...z.c.querySelectorAll('form[action*="/inventory_items/' + it.id + '"]')].find((f6) => f6.querySelector('[name="' + champ + '"]')); return f5; };
                  if (Number(o.q.value) > 1) {
                    const fq = formDe(doc2, 'inventory_item[quantity]'); if (!fq) throw new Error('champ quantité introuvable');
                    const fd3 = new FormData(fq); fixer(fd3, 'inventory_item[quantity]', String(Number(o.q.value))); await posterForm(fq.getAttribute('action').replace(/^https?:\/\/[^/]+/, ''), fd3);
                  }
                  if (o.dd.checked || o.rr.checked) {
                    const doc4 = Number(o.q.value) > 1 ? enDoc(await lirePage(rUrl)) : doc2;
                    const fr = formDe(doc4, 'inventory_item[assembly]'); if (!fr) throw new Error('cases D/R introuvables');
                    const fd4 = new FormData(fr); cocher(fd4, 'inventory_item[disassembly]', o.dd.checked); cocher(fd4, 'inventory_item[assembly]', o.rr.checked); await posterForm(fr.getAttribute('action').replace(/^https?:\/\/[^/]+/, ''), fd4);
                  }
                  if (Number(o.q.value) > 1 || o.dd.checked || o.rr.checked) {
                    const doc5 = enDoc(await lirePage(rUrl));
                    const q5 = formDe(doc5, 'inventory_item[quantity]'), r5 = formDe(doc5, 'inventory_item[assembly]');
                    const qLu = q5 ? q5.querySelector('[name="inventory_item[quantity]"]').value : '?';
                    if (String(qLu) !== String(Math.max(1, Number(o.q.value)))) throw new Error('quantité non confirmée (Ulyss affiche ' + qLu + ')');
                    const dLu = r5 && r5.querySelector('input[type=checkbox][name="inventory_item[disassembly]"]'), rLu = r5 && r5.querySelector('input[type=checkbox][name="inventory_item[assembly]"]');
                    if ((o.dd.checked && !(dLu && dLu.checked)) || (o.rr.checked && !(rLu && rLu.checked))) throw new Error('D/R non confirmés');
                  }
                  okL++;
                } catch (e) { ko.push(lib + ' : ' + e.message); }
              }
              etp.remove();
              noter(ko.length ? 'av' : 'ok', 'Inventaire : ' + okL + '/' + lignes.length + ' ligne(s) saisie(s)' + (ko.length ? ' — à reprendre à la main : ' + ko.join(' ; ') : ''), '/contracts/' + did + '/places');
              if (okL) fait.push(okL + ' ligne(s) d\'inventaire');
            }
            // 7. Échange client avec le mail joint
            const collabs = [];
            if (suiviC.noms().length) {
              const fn = enDoc(await lirePage('/contracts/' + did + '/communication_requests/new')).querySelector('select[name="service_request[collaborator_ids][]"]');
              const opts = fn ? [...fn.options].map((o) => ({ v: o.value, n: propre(o.textContent) })) : [];
              const r3 = suiviC.ids(opts); collabs.push(...r3.ok); r3.ko.forEach((nom) => noter('av', 'Collaborateur « ' + nom + ' » introuvable : non ajouté au suivi'));
            }
            etp = noter('', 'Échange client…');
            const res = await creerDemande(did, 'communication_requests', fSujet.value, collabs, fMsg.value, fJoindre.checked ? m.id : '', (t) => { etp.textContent = '… ' + t; }, fJoindre.checked ? piecesC.valeur() : null);
            etp.remove();
            const manque = [!res.sujetOk ? 'sujet non retrouvé' : '', !res.docOk ? 'documents joints non retrouvés (' + res.nbDocs + ' sur ' + res.attendus + ')' : ''].filter(Boolean);
            noter(manque.length ? 'av' : 'ok', 'Échange client « ' + propre(fSujet.value) + ' » créé' + (res.nomEml ? ', mail joint' : '') + (manque.length ? ' — à vérifier : ' + manque.join(', ') : ''), res.url);
            fait.push('échange client');
            const avert = journal.querySelectorAll('div').length && [...journal.children].some((z) => /^⚠/.test(z.textContent));
            await serveurMails({ action: 'suivre', id: m.id, suivi: avert ? 'a_traiter' : 'traite', dossier: { ref: ref || String(did), id: Number(did) }, note: (avert ? 'À VÉRIFIER (voir le dossier) — ' : '') + 'Dossier ' + (ref || did) + ' créé le ' + new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) + ' : ' + fait.join(', ') + ' (' + location.origin + '/contracts/' + did + ')' }).then((r2) => Object.assign(m, r2.mail)).catch(() => {});
            noter(avert ? 'av' : 'ok', avert ? 'Mail laissé « À traiter » : points à vérifier ci-dessus.' : 'Mail classé « Traité ».');
            lancer.textContent = 'Terminé';
            if (!avert) await terminer('✔ Dossier ' + (ref || did) + ' créé dans Ulyss (' + fait.join(', ') + ') — mail passé en « Traité »', '/contracts/' + did);
          } catch (e) {
            noter('ko', 'Arrêt : ' + e.message + (fait.length ? '. Déjà créé dans Ulyss : ' + fait.join(', ') + ' — à compléter à la main, ne pas relancer.' : '. Rien n\'a été créé.'));
            if (!fait.length) { lancer.disabled = false; lancer.textContent = 'Créer dans Ulyss'; lancer.style.background = lancer.style.borderColor = '#111a66'; } else lancer.textContent = 'Arrêté';
          }
          enCours = false;
        };
        lancer.onclick = () => {
          if (enCours) return;
          majSujet();
          if (!arme) { arme = true; lancer.textContent = 'Confirmer : créer ' + (clientExistant ? 'le dossier' : 'le client et le dossier') + ' dans Ulyss'; lancer.style.background = lancer.style.borderColor = '#b45309'; setTimeout(() => { if (arme && !enCours) { arme = false; lancer.textContent = 'Créer dans Ulyss'; lancer.style.background = lancer.style.borderColor = '#111a66'; } }, 8000); return; }
          arme = false; executer();
        };
        [fNomOp].forEach((z) => z.addEventListener('input', majSujet));
        const panneau = el('div', { style: 'margin-top:10px;padding:10px 12px;border:1px solid #99f6e4;border-radius:10px;background:#f7fffd' },
          el('div', { style: 'font-size:13px;font-weight:700;color:#0f766e' }, 'Créer le dossier dans Ulyss'),
          typeDossier !== 'dem' ? el('div', { style: 'font-size:12.5px;color:#b45309;margin:4px 0' }, (typeDossier === 'self' ? 'Self-Stockage' : 'Garde-Meuble seul') + ' : l\'outil ne crée pas encore ce type de dossier, à saisir à la main.') : '',
          titre('Client'), ligneF('Société', fSte), ligneF('Identité', fCiv, fNom, fPre), ligneF('Contact', fTel, avisTel, fMail), zoneDoublon,
          titre('Dossier'), ligneF('Intitulé', fNomOp, fType, el('label', { style: 'font-size:12px;display:flex;gap:4px;align-items:center' }, fGm, 'Passage en garde-meuble')), ligneF('Période', fDeb, '→', fFin), ligneF('Commercial', fCom), ligneF('Instructions', fInstr),
          titre('Lieux'), zoneLieux, el('div', { style: 'display:flex;gap:6px;margin:4px 0' }, btnLieu('+ Chargement', { sens: 'chargement' }), btnLieu('+ Livraison', { sens: 'livraison' }), btnLieu('+ Déchetterie', { sens: 'livraison', dechetterie: true, rue: 'Déchetterie', code_postal: '87000', ville: 'LIMOGES' })),
          titre('Inventaire (libellés exacts du catalogue Meubles)'), inv.length ? zoneInv : el('div', { style: 'font-size:12px;color:#64748b' }, 'Aucun meuble dans l\'analyse.'),
          titre('Échange client'), ligneF('Sujet', fSujet), ligneF('Suivi', suiviC.noeud), ligneF('Message', fMsg), ligneF('Pièces jointes', el('div', {}, el('label', { style: 'font-size:12px;display:flex;gap:4px;align-items:center' }, fJoindre, 'Joindre le mail d\'origine (.eml)'), piecesC.noeud)),
          el('div', { style: 'display:flex;gap:6px;margin-top:10px' }, lancer, fermer), journal);
        majSujet();
        cible.appendChild(panneau);
        chercherDoublons();
      };
      /* Personnes des bureaux proposées en suivi (liste validée par Guillaume pour l'outil Tri mails), triées par nom. */
      const BUREAU = ['Sylvain CHALARD', 'Isabelle COUDERT', 'David COURTIN', 'Caroline DARTHOUT', 'Guillaume DOITEAU', 'Sébastien FRAISSEIX', 'Audrey GIBOUT', 'Geoffrey JACQUET', 'Cédric NOILHETAS', 'Emmanuelle TALLET'];
      const nomNorm = (t) => propre(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
      /* Cases à cocher « Collaborateurs en suivi » : les bureaux, plus toute autre personne ajoutée par la liste. */
      const choixSuivi = (champ) => {
        const coches = new Set(); let noms = BUREAU.slice(), commercial = '', touche = false, options = [];
        const grille = el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:2px 10px' });
        const autre = el('select', { style: champ + ';width:auto;font-size:12px;margin-top:4px' }, el('option', { value: '' }, 'Ajouter une autre personne…'));
        const dessiner = () => grille.replaceChildren(...noms.map((n) => { const c = el('input', { type: 'checkbox' }); c.checked = [...coches].some((z) => nomNorm(z) === nomNorm(n)); c.onchange = () => { touche = true; [...coches].filter((z) => nomNorm(z) === nomNorm(n)).forEach((z) => coches.delete(z)); if (c.checked) coches.add(n); }; return el('label', { style: 'font-size:12.5px;display:flex;gap:5px;align-items:center;cursor:pointer' }, c, n, nomNorm(n) === nomNorm(commercial) ? el('span', { style: 'font-size:11px;color:#0f766e' }, '(commercial du dossier)') : ''); }));
        autre.onchange = () => { const n = autre.value; if (n) { if (!noms.some((z) => nomNorm(z) === nomNorm(n))) noms.push(n); coches.add(n); touche = true; dessiner(); } autre.value = ''; };
        dessiner();
        return {
          noeud: el('div', {}, grille, autre),
          // Par défaut : le commercial du dossier ; sans commercial, les personnes proposées par l'analyse.
          defaut: (com, proposes) => { commercial = com || ''; if (commercial && !noms.some((z) => nomNorm(z) === nomNorm(commercial))) noms.push(commercial); if (!touche) { coches.clear(); (commercial ? [commercial] : (proposes || [])).forEach((n) => { const z = noms.find((y) => nomNorm(y) === nomNorm(n)); if (z) coches.add(z); else if (n) { noms.push(n); coches.add(n); } }); } dessiner(); },
          options: (liste) => { options = liste; autre.replaceChildren(el('option', { value: '' }, 'Ajouter une autre personne…'), ...liste.filter((o) => !noms.some((z) => nomNorm(z) === nomNorm(o.n))).map((o) => el('option', { value: o.n }, o.n))); },
          noms: () => [...coches],
          ids: (liste) => { const l = liste || options; const ok = [], ko = []; coches.forEach((n) => { const o = l.find((z) => nomNorm(z.n) === nomNorm(n)); if (o) ok.push(o.v); else ko.push(n); }); return { ok, ko }; },
        };
      };
      /* Dossiers Ulyss du client d'un mail, quand le mail ne cite pas de numéro : par e-mail, puis téléphone, puis nom. */
      const dossiersDuClient = async (email, tel, nom) => {
        const vus = new Map();
        const lire = async (q, filtreNom) => {
          const doc = enDoc(await lirePage('/contracts/filter?' + q));
          [...doc.querySelectorAll('tbody tr')].forEach((tr) => {
            const c = [...tr.cells].map((z) => propre(z.textContent)); const ref = c[1] || '';
            if (!/^(DGT|SLF|GM)/i.test(ref) || vus.has(ref)) return;
            if (filtreNom && nomNorm(c[2] || '').indexOf(nomNorm(filtreNom)) < 0) return;
            vus.set(ref, { ref, id: (tr.innerHTML.match(/\/contracts\/(\d+)/) || [])[1] || '', client: c[2] || '', date: c[3] || '', operation: c[6] || '', commercial: (c[8] || '').replace(/^-$/, ''), etat: c[9] || '' });
          });
        };
        if (email) await lire('filter_contract%5Bcustomer_email%5D=' + encodeURIComponent(email));
        if (!vus.size && tel) await lire('filter_contract%5Bcustomer_phone%5D=' + encodeURIComponent(tel));
        if (!vus.size && nom && nom.length >= 3) await lire('filter_contract%5Bsearch%5D=' + encodeURIComponent(nom), nom);
        const jour = (d) => { const z = String(d).match(/(\d\d)\/(\d\d)\/(\d{4})/); return z ? z[3] + z[2] + z[1] : ''; };
        return [...vus.values()].sort((u, v) => jour(v.date).localeCompare(jour(u.date)));
      };
      /* (15/12/2026, 10 h 22, Guillaume : « vu que le client est trouvé, que ça propose au moins les dossiers de ce client ») :
         une seule recherche par mail, partagée par la carte d'analyse, le panneau « Verser » et Répondre / Transférer. Dossiers
         de la société de la boîte d'abord (lettre F/L/B du numéro) ; s'il n'y en a aucun, tous ceux du client. */
      const memoDosCli = new Map();
      const dossiersClientMail = (m, x, a) => {
        if (memoDosCli.has(m.id)) return memoDosCli.get(m.id);
        const cl2 = a.client || {}, ex = a.expediteur || {};
        const email = propre(cl2.email || ex.email || ((x.de || '').match(/<([^>]+)>/) || [])[1] || (/@/.test(x.de || '') ? x.de : ''));
        const tel = String(cl2.telephone || ex.telephone || '').replace(/\D/g, '').replace(/^(33|0033)/, '0').replace(/(\d\d)(?=\d)/g, '$1 ');
        const lettre = { FRA: 'F', LDL: 'L', BD: 'B' }[m.societe] || { FRA: 'F', LDL: 'L', BD: 'B' }[a.societe] || '';
        const pr = dossiersDuClient(email, tel, propre(cl2.nom || '')).then((tous) => {
          const memeSte = lettre ? tous.filter((r) => new RegExp('^DGT[CD]' + lettre, 'i').test(r.ref)) : tous;
          return (memeSte.length ? memeSte : tous).map((r) => Object.assign({ ste: ({ F: 'FRA', L: 'LDL', B: 'BD' })[(String(r.ref).match(/^DGT[CD]([FLB])/i) || [])[1]] || (/^(GM|SL)/i.test(r.ref) ? 'FLS' : '') }, r));
        });
        pr.catch(() => memoDosCli.delete(m.id));
        memoDosCli.set(m.id, pr);
        return pr;
      };
      /* Téléphone de la fiche client Ulyss quand le mail n'en donne pas (15/12/2026). Recherche /customers/filter par e-mail, puis
         par nom ; un seul client trouvé, sinon rien (pas de devinette). Numéro lu dans sa ligne de la liste, sinon dans sa fiche. */
      /* Fiche client Ulyss du mail (15/12/2026, 10 h 48) : la recherche d'Ulyss est approchée (l'e-mail « lorene-1405@… » ramène
         5 clients). On ne garde que la ligne dont la colonne Mail est EXACTEMENT l'e-mail du mail (ou le téléphone exact), puis
         par nom (tous les mots dans la colonne Nom) ; sinon, client du dossier connu (lien /customers/ de la fiche dossier).
         Un seul client retenu, sinon rien. Colonnes relevées le 15/12 : Structure · Nom · Civilité · Mail · Téléphone · Type. */
      const memoCli = new Map();
      const clientUlyss = (m, x, a) => {
        if (memoCli.has(m.id)) return memoCli.get(m.id);
        const cl2 = a.client || {}, ex = a.expediteur || {};
        const email = propre(cl2.email || ex.email || ((x.de || '').match(/<([^>]+)>/) || [])[1] || (/@/.test(x.de || '') ? x.de : '')).toLowerCase();
        const chiffres = (t) => String(t || '').replace(/\D/g, '').replace(/^33/, '0');
        const tel = chiffres(cl2.telephone);
        const mots = nomNorm([cl2.nom, cl2.prenom].filter(Boolean).join(' ')).split(/\s+/).filter(Boolean);
        const lireLignes = async (q) => {
          const d = enDoc(await lirePage('/customers/filter?filter_customer%5Bsearch%5D=' + encodeURIComponent(q)));
          return [...d.querySelectorAll('tbody tr')].filter((tr) => /\/customers\/\d+/.test(tr.innerHTML)).map((tr) => {
            const c = [...tr.cells].map((z) => propre(z.textContent));
            return { id: tr.innerHTML.match(/\/customers\/(\d+)/)[1], nom: c[1] || '', mail: (c[3] || '').toLowerCase(), tel: c[4] || '', cellules: c };
          });
        };
        const unique = (l) => { const ids = [...new Set(l.map((r) => r.id))]; return ids.length === 1 ? l.find((r) => r.id === ids[0]) : null; };
        const pr = (async () => {
          if (email) { const r = unique((await lireLignes(email)).filter((z) => z.mail === email || z.cellules.some((c) => c.toLowerCase() === email))); if (r) return r; }
          if (tel.length >= 9) { const r = unique((await lireLignes(cl2.telephone)).filter((z) => chiffres(z.tel) === tel)); if (r) return r; }
          if (mots.length) { const r = unique((await lireLignes(mots.join(' '))).filter((z) => mots.every((w) => nomNorm(z.nom).indexOf(w) >= 0))); if (r) return r; }
          const idDos = (x.dossier && x.dossier.id) || (x.dossierPropose && x.dossierPropose.id);
          if (idDos) {
            const f = enDoc(await lirePage('/contracts/' + idDos));
            const ids = [...new Set([...f.querySelectorAll('a[href]')].map((z) => (z.getAttribute('href').match(/^\/customers\/(\d+)$/) || [])[1]).filter(Boolean))];
            if (ids.length === 1) return { id: ids[0], nom: '', mail: '', tel: '' };
          }
          return null;
        })();
        pr.catch(() => memoCli.delete(m.id));
        memoCli.set(m.id, pr);
        return pr;
      };
      const RE_TEL = /(?:\+33[\s.]?|\b0)[1-9](?:[\s.-]?\d{2}){4}\b/;
      const memoTel = new Map();
      const telephoneUlyss = (m, x, a) => {
        if (memoTel.has(m.id)) return memoTel.get(m.id);
        const forme = (t) => t.replace(/[\s.-]/g, '').replace(/^\+33/, '0').replace(/(\d\d)(?=\d)/g, '$1 ');
        const pr = (async () => {
          const r = await clientUlyss(m, x, a);
          if (!r) return '';
          const t = (String(r.tel).match(RE_TEL) || [])[0];
          if (t) return forme(t);
          const fiche = enDoc(await lirePage('/customers/' + r.id));
          const z = fiche.querySelector('main') || fiche.body;
          const t2 = [...z.querySelectorAll('*')].map((e) => e.childNodes.length === 1 ? e.textContent : '').join('  ').match(RE_TEL);
          return t2 ? forme(t2[0]) : '';
        })();
        pr.catch(() => memoTel.delete(m.id));
        memoTel.set(m.id, pr);
        return pr;
      };
      /* Pièces jointes du mail : cochées d'office si Ulyss les accepte (PDF, JPG, PNG — relevé le 11/12/2026 : Word, Excel,
         HEIC et texte font refuser TOUT le message) et si ce ne sont pas des images intégrées au corps (logos de signature). */
      const PJ_ULYSS = /^(application\/pdf|image\/(jpe?g|png))$/i, PJ_EXT = /\.(pdf|jpe?g|png)$/i;
      const choixPieces = (mailId) => {
        const zone = el('div', { style: 'font-size:12.5px' }, el('span', { style: 'color:#64748b' }, 'Lecture des pièces jointes…'));
        let liste = [];
        const cases = new Map();
        const pret = serveurMails({ action: 'pieces', id: mailId }).then((r) => {
          liste = r.pieces || [];
          if (!liste.length) { zone.replaceChildren(el('span', { style: 'color:#64748b' }, 'Aucune pièce jointe dans ce mail.')); return; }
          zone.replaceChildren(...liste.map((p) => {
            const ok = PJ_ULYSS.test(p.type) || PJ_EXT.test(p.nom);
            const c = el('input', { type: 'checkbox' }); c.checked = ok; c.disabled = !ok; cases.set(p.n, c);   // (14/12) tout coché d'office, images intégrées comprises
            const ko = (p.taille / 1024 > 1024 ? (p.taille / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(p.taille / 1024)) + ' ko');
            return el('label', { style: 'display:flex;gap:6px;align-items:center;margin:1px 0;' + (ok ? '' : 'color:#94a3b8') }, c, '📎 ' + p.nom + ' · ' + ko,
              !ok ? el('span', { style: 'color:#b45309;font-size:11.5px' }, '— format refusé par Ulyss : reste dans le mail .eml joint') : estDecor(p) ? el('span', { style: 'color:#64748b;font-size:11.5px' }, '— image intégrée au mail (logo, signature…)') : '');
          }));
        }).catch((e) => zone.replaceChildren(el('span', { style: 'color:#b91c1c' }, 'Pièces jointes illisibles : ' + e.message)));
        return { noeud: zone, pret: pret.catch(() => {}), liste: () => liste, valeur: () => ({ choisies: liste.filter((p) => cases.get(p.n) && cases.get(p.n).checked && !cases.get(p.n).disabled).map((p) => ({ n: p.n, nom: p.nom })),
          autres: liste.filter((p) => cases.get(p.n) && cases.get(p.n).disabled).map((p) => ({ n: p.n, nom: p.nom })) }) };
      };
      // Tuiles « Verser en échange client » / « Créer un SAV » : celle du type choisi dans le panneau est mise en avant.
      const marquerTuiles = (t, racine) => (racine || document).querySelectorAll('[data-tuile-verser]').forEach((b) => {
        const fort = b.dataset.tuileVerser === t;
        b.style.background = fort ? '#111a66' : '#fff'; b.style.borderColor = fort ? '#111a66' : '#dbe2ec'; b.style.color = fort ? '#fff' : '#0f172a';
        const ic = b.firstElementChild; if (ic) ic.style.background = fort ? 'rgba(255,255,255,.14)' : '#eef2ff';
      });
      /* Note du bureau versée À PART (15/12/2026, 9 h 47, Guillaume : « que la note de bureau ne vienne pas se mettre dans l'historique
         du mail… que tu ajoutes un message dans le même échange client, mais vraiment à part, beaucoup plus lisible »). Ajoutée en
         message séparé juste après le mail du client, si elle n'a pas déjà été reportée. Renvoie true si elle est dans l'échange. */
      const verserNote = async (url, x) => {
        if (!x.note_bureau || x.note_bureau_versee) return false;
        // (15/12/2026, 9 h 59, Guillaume) : le texte de la note seul, sans « Note du bureau du … (auteur) » ; il sert aussi de repère de relecture.
        await ajouterMessage(url, x.note_bureau, propre(x.note_bureau).slice(0, 80), []);
        return true;
      };
      // Premier message d'un échange versé depuis un mail (commun à Verser et à Répondre / Transférer).
      const corpsDuMail = (m, x, a) => {
        const ech = a.echange || {};
        const date = (() => { const t = new Date(x.recu || m.recu); return isNaN(t) ? '' : t.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }); })();
        return messageUlyss([
          { titre: 'Résumé', lignes: [ech.message || a.resume || ''] },
          { titre: 'À faire', lignes: actionsUtiles(ech.actions).map((z) => '• ' + z) },
          { titre: 'Mail d\'origine', separateur: true, lignes: enteteMail(x, date).concat(['']).concat(nettoyerMail(x.texte)) },
        ]);
      };
      // Pièces du mail à joindre d'office (formats acceptés par Ulyss, hors logos et signatures) ; les autres sont citées.
      const piecesPourUlyss = async (mailId) => {
        const l = ((await serveurMails({ action: 'pieces', id: mailId })) || {}).pieces || [];
        const ok = (p) => PJ_ULYSS.test(p.type) || PJ_EXT.test(p.nom);
        return { choisies: l.filter((p) => ok(p) && !estDecor(p)).map((p) => ({ n: p.n, nom: p.nom })), autres: l.filter((p) => !ok(p)).map((p) => ({ n: p.n, nom: p.nom })) };
      };
      const verser = (m, x, a, cible, typeChoisi) => {
        const ech = a.echange || {};
        // typeChoisi : 'sav' ou 'echange' quand la personne choisit elle-même (15/12/2026), sinon la proposition de l'analyse.
        const estSav = typeChoisi ? typeChoisi === 'sav' : a.verdict === 'sav';
        const date = (() => { const t = new Date(x.recu || m.recu); return isNaN(t) ? '' : t.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }); })();
        const corps = messageUlyss([
          { titre: 'Résumé', lignes: [ech.message || a.resume || ''] },
          // L'échange client est lui-même la trace dans le dossier : pas d'action « consigner l'échange » (Guillaume, 11/12).
          { titre: 'À faire', lignes: actionsUtiles(ech.actions).map((z) => '• ' + z) },
          { titre: 'Mail d\'origine', separateur: true, lignes: enteteMail(x, date).concat(['']).concat(nettoyerMail(x.texte)) },
        ]);
        const champ = 'width:100%;box-sizing:border-box;font:inherit;font-size:13px;padding:6px 8px;border:1px solid #cbd5e1;border-radius:7px';
        const type = el('select', { 'data-type-verser': '1', style: champ + ';width:auto' }, el('option', { value: 'communication_requests' }, 'Échange client'), el('option', { value: 'after_sales_requests' }, 'Demande de SAV'));
        type.value = estSav ? 'after_sales_requests' : 'communication_requests';
        const refIn = el('input', { type: 'text', 'data-ref-dossier': '1', value: a.reference_dossier || (x.dossier && x.dossier.ref) || '', placeholder: 'DGT…', style: champ + ';width:170px;text-transform:uppercase' });
        const infoDossier = el('span', { style: 'font-size:12.5px;color:#64748b' }, '');
        const sujetBase = (ech.sujet || x.objet || '').slice(0, 120);
        const sujet = el('input', { type: 'text', value: estSav && !/^SAV/i.test(sujetBase) ? 'SAV — ' + sujetBase : sujetBase, style: champ });
        type.onchange = () => { marquerTuiles(type.value === 'after_sales_requests' ? 'sav' : 'echange', cible.getRootNode()); setTimeout(() => majTermine && majTermine(), 0); if (type.value === 'after_sales_requests' && !/^SAV/i.test(sujet.value)) sujet.value = 'SAV — ' + sujet.value; if (type.value === 'communication_requests') sujet.value = sujet.value.replace(/^SAV\s*[—-]\s*/i, ''); };
        const message = el('textarea', { rows: 9, style: champ + ';resize:vertical;line-height:1.4' }); message.value = corps;
        const joindre = el('input', { type: 'checkbox', checked: true });
        const pieces = choixPieces(m.id);
        const suivi = choixSuivi(champ);
        // Conversation déjà versée : ajouter ce mail au même échange (ou SAV) plutôt que d'en créer un nouveau (Guillaume, 18 h 58).
        // (14/12/2026, point 12) : choix parmi les échanges client et SAV du dossier identifié, lus dans Ulyss, ou nouvel échange.
        const lie = echangeDuFil(m, x);
        let exist = null, echanges = [];
        const choixEch = el('select', { style: champ });
        const ajoutCase = { get checked() { return !!exist; } };
        const optFil = el('div', { style: 'display:none;gap:5px;padding:9px 11px;border-radius:10px;border:1px solid #c7d2fe;background:#eef2ff;font-size:12.5px;color:#1e1b4b' },
          el('div', { style: 'font-weight:700' }, 'Où mettre ce mail ?'), choixEch);
        const remplirEchanges = () => {
          choixEch.replaceChildren(el('option', { value: '' }, '➕ Créer un nouvel échange'), ...echanges.map((z) => el('option', { value: z.url }, (z.sav ? '🛠️ SAV' : '💬 Échange') + ' du ' + (z.date || '?') + ' — ' + (z.sujet || '(sans sujet)') + (z.etat ? ' · ' + z.etat : ''))));
          const def = lie && echanges.find((z) => z.url === lie.url);
          choixEch.value = def ? def.url : '';
          optFil.style.display = 'grid';
          choixEch.onchange();
        };
        choixEch.onchange = () => { const z = echanges.find((w) => w.url === choixEch.value); exist = z ? Object.assign({}, z, { ref: dossier && dossier.ref }) : null; majFil(); };
        const majFil = () => { const aj = exist && ajoutCase.checked; [type, sujet].forEach((z) => { z.disabled = aj; z.style.opacity = aj ? '.5' : ''; }); suivi.noeud.style.display = aj ? 'none' : ''; };
        // Simple note d'information : échange versé directement « Terminé », personne en suivi.
        const termine = el('input', { type: 'checkbox' });
        const optTermine = el('label', { style: 'display:flex;gap:8px;align-items:flex-start;cursor:pointer;padding:9px 11px;border-radius:10px;border:1px solid #bbf7d0;background:#f0fdf4;font-size:12.5px;line-height:1.35;color:#14532d' }, termine,
          el('span', {}, el('b', {}, 'Simple information à garder : passer l\'échange directement en « Terminé »'), el('br'), 'Le mail est bien versé dans le dossier, mais personne n\'est mis en suivi.'));
        const majTermine = () => { const on = termine.checked && type.value === 'communication_requests'; suivi.noeud.style.opacity = on ? '.35' : ''; suivi.noeud.style.pointerEvents = on ? 'none' : ''; optTermine.style.display = type.value === 'communication_requests' ? 'flex' : 'none'; };
        termine.onchange = majTermine;
        majTermine();
        // Rangement des pièces dans l'onglet Documents du dossier, fait juste après la création de l'échange (14/12/2026, 17 h 46,
        // Guillaume : « il aurait fallu mettre le document dans les deux demandes de dépôt correspondantes… devis signé et déclaration de valeur »).
        const zoneDocs = el('div', { style: 'font-size:12.5px;display:grid;gap:8px;padding-top:4px' }, el('span', { style: 'color:#64748b' }, 'Dès que le dossier est vérifié.'));
        let selDocs = [];
        const remplirDocs = async () => {
          selDocs = []; zoneDocs.replaceChildren(el('span', { style: 'color:#64748b' }, 'Lecture des documents du dossier…'));
          try {
            await pieces.pret; const docs = await documentsDuDossier(dossier.id);
            const l = pieces.liste().filter(accepteDocuments), nb = l.filter((p) => /pdf/i.test((p.type || '') + ' ' + p.nom)).length;
            if (!l.length) { zoneDocs.replaceChildren(el('span', { style: 'color:#64748b' }, 'Aucune pièce PDF ou image à ranger.')); return; }
            selDocs = l.map((p) => ({ p, sel: selecteurRangement(p, docs, emplacementsProposes(p, x, a, nb)) }));
            zoneDocs.replaceChildren(...selDocs.map(({ p, sel }) => el('div', { style: 'display:grid;gap:4px;padding:7px 9px;border:1px solid #e2e8f0;border-radius:9px;background:#fff' }, el('b', { style: 'font-size:12px' }, '📎 ' + p.nom), sel.puces, sel.info)),
              el('span', { style: 'color:#64748b;font-size:11.5px' }, 'Les cases cochées sont déposées dans l\'onglet Documents de ' + dossier.ref + ' juste après la création de l\'échange, puis relues. Décochez tout pour ne rien ranger.'));
          } catch (e) { zoneDocs.replaceChildren(el('span', { style: 'color:#b91c1c' }, 'Documents du dossier illisibles : ' + e.message)); }
        };
        const rangerApres = async (etape) => {
          const res = { ok: [], ko: [] };
          for (const { p, sel } of selDocs) {
            const ch = sel.choix(); if (!ch.length) continue;
            try { const f = await fichierPiece(m.id, p); const r = await rangerPlusieurs(dossier.id, ch, f, etape); r.ok.forEach((l) => res.ok.push(p.nom + ' → ' + l)); res.ko.push(...r.ko); }
            catch (e) { res.ko.push('« ' + p.nom + ' » : ' + e.message); }
          }
          return res;
        };
        let noteOk = false;
        const texteRange = (r) => r.ok.length ? ' ; documents rangés : ' + r.ok.join(', ') : '';
        const zoneCandidats = el('div', { style: 'font-size:12.5px;margin-top:4px' });
        /* Recherche par nom de client (14/12/2026, 18 h 18, Guillaume : « pouvoir faire une recherche par nom de client en plus de la
           référence du devis et afficher les différents devis/contrats de la personne »). Recherche des Dossiers d'Ulyss
           (filter_contract[search], 10 lignes par page, 3 pages lues), lignes gardées si le nom du client contient tous les mots tapés. */
        const nomIn = el('input', { type: 'search', placeholder: 'ou nom du client…', style: 'width:220px;box-sizing:border-box;font:inherit;font-size:13px;padding:6px 8px;border:1px solid #cbd5e1;border-radius:7px' });
        const afficherCandidats = (liste, titre) => {
          const choisir = (r) => { refIn.value = r.ref; idConnu = { ref: r.ref, id: r.id }; charger(); };
          zoneCandidats.replaceChildren(el('div', { style: 'color:#475569;font-weight:600;margin:4px 0 2px' }, titre),
            el('div', { style: 'display:grid;gap:2px;max-height:260px;overflow:auto;padding-right:4px' }, ...liste.map((r) => el('label', { style: 'display:flex;gap:6px;align-items:center;cursor:pointer;padding:3px 6px;border-radius:6px;border:1px solid #eef2f7;background:#fff' },
              el('input', { type: 'radio', name: 'dos-' + m.id, onchange: () => choisir(r) }),
              r.ste ? el('span', { style: 'font-size:10.5px;font-weight:700;color:#fff;border-radius:4px;padding:1px 5px;background:' + ({ FRA: '#1e3a8a', LDL: '#b91c1c', BD: '#ea580c', FLS: '#0f766e' }[r.ste] || '#56608a') }, r.ste) : '',
              el('b', {}, r.ref), el('span', { style: 'color:#334155' }, ' · ' + [r.client, r.date, r.operation, r.tarif, r.etat, r.commercial ? 'commercial : ' + r.commercial : ''].filter(Boolean).join(' · '))))));
        };
        const chercherNom = async () => {
          const nom = propre(nomIn.value);
          if (nom.length < 2) { zoneCandidats.replaceChildren(el('div', { style: 'color:#b45309' }, 'Tapez au moins 2 lettres du nom.')); return; }
          zoneCandidats.replaceChildren(el('div', { style: 'color:#64748b' }, 'Recherche des dossiers de « ' + nom + ' »…'));
          try {
            const mots = nomNorm(nom).split(/\s+/).filter(Boolean), vus = new Map();
            for (let pg = 1; pg <= 3; pg++) {
              const doc = enDoc(await lirePage('/contracts/filter?filter_contract%5Bsearch%5D=' + encodeURIComponent(nom) + (pg > 1 ? '&page=' + pg : '')));
              const lignes = [...doc.querySelectorAll('tbody tr')].filter((tr) => tr.cells.length > 2);
              lignes.forEach((tr) => {
                const c = [...tr.cells].map((z) => propre(z.textContent)); const ref = c[1] || '';
                if (!/^(DGT|SLF|GM)/i.test(ref) || vus.has(ref)) return;
                if (!mots.every((w) => nomNorm(c[2] || '').indexOf(w) >= 0)) return;
                vus.set(ref, { ref, id: (tr.innerHTML.match(/\/contracts\/(\d+)/) || [])[1] || '', ste: c[0] || '', client: c[2] || '', date: c[3] || '', operation: c[6] || '', tarif: c[7] || '', commercial: (c[8] || '').replace(/^-$/, ''), etat: c[9] || '' });
              });
              if (lignes.length < 10) break;
            }
            const jour = (d) => { const z = String(d).match(/(\d\d)\/(\d\d)\/(\d{4})/); return z ? z[3] + z[2] + z[1] : ''; };
            const liste = [...vus.values()].sort((u, v) => jour(v.date).localeCompare(jour(u.date)));
            if (!liste.length) { zoneCandidats.replaceChildren(el('div', { style: 'color:#b45309' }, 'Aucun dossier trouvé pour « ' + nom + ' » (vérifiez l\'orthographe, ou essayez le nom seul).')); return; }
            afficherCandidats(liste, liste.length + ' dossier' + (liste.length > 1 ? 's' : '') + ' pour « ' + nom + ' » (du plus récent au plus ancien) : choisissez le bon.');
          } catch (e) { zoneCandidats.replaceChildren(el('div', { style: 'color:#b91c1c' }, 'Recherche impossible : ' + e.message)); }
        };
        nomIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); chercherNom(); } });
        const rechercheNom = el('div', { style: 'display:flex;gap:8px;align-items:center;margin-top:6px' }, nomIn, el('button', { type: 'button', class: 'btn', onclick: chercherNom }, '🔎 Chercher'));
        const retour = el('div', { style: 'font-size:12.5px;margin-top:8px' });
        let options = [], dossier = null, arme = false, idConnu = null;
        const normal = (t) => propre(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
        const charger = async () => {
          dossier = null; infoDossier.textContent = 'Recherche du dossier…'; infoDossier.style.color = '#64748b';
          const ref = propre(refIn.value).toUpperCase();
          // (15/12/2026) : numéros de garde-meuble (GMC…) et de self-stockage (SL…) acceptés aussi.
          if (!/^((DGT|GM|SL)[A-Z]{1,4}\d{4}-\d{3}(_\d+)?|SLF\S+)$/.test(ref)) { infoDossier.textContent = 'Indiquez le numéro du dossier (DGT…, GMC…) ou cherchez par nom.'; infoDossier.style.color = '#b45309'; return; }
          try {
            dossier = await trouverDossier(ref, idConnu && idConnu.ref === ref ? idConnu.id : '');
            if (!dossier) { infoDossier.textContent = 'Dossier ' + ref + ' introuvable dans Ulyss.'; infoDossier.style.color = '#b91c1c'; return; }
            const f = enDoc(await lirePage('/contracts/' + dossier.id + '/' + type.value + '/new')).querySelector('select[name="service_request[collaborator_ids][]"]');
            options = f ? [...f.options].filter((o) => o.value && !/^(Unova|Test)\b/.test(propre(o.textContent))).map((o) => ({ v: o.value, n: propre(o.textContent) })) : [];
            suivi.options(options); suivi.defaut(dossier.commercial, a.suivi || []);
            // Règle Limo Dem (15/12/2026, Guillaume) : pas de SAV pour un garde-meuble (ni un self-stockage) → échange client imposé.
            const stockage = /^(GM|SL)/.test(dossier.ref);
            const optSav = [...type.options].find((o) => o.value === 'after_sales_requests');
            if (optSav) optSav.disabled = stockage;
            if (stockage && type.value === 'after_sales_requests') { type.value = 'communication_requests'; type.dispatchEvent(new Event('change')); }
            infoDossier.textContent = '✔ ' + dossier.ref + ' — ' + (dossier.client || 'client ?') + (dossier.commercial ? ' — commercial : ' + dossier.commercial : '') + (stockage ? ' — dossier de stockage : pas de SAV, versé en échange client' : '');
            infoDossier.style.color = '#166534';
            try { echanges = await listeEchanges(dossier.id); } catch (e) { echanges = []; }
            remplirEchanges();
            remplirDocs();
          } catch (e) { infoDossier.textContent = 'Lecture du dossier impossible : ' + e.message; infoDossier.style.color = '#b91c1c'; }
        };
        refIn.onchange = charger;
        const envoyer = el('button', { type: 'button', class: 'btn', style: 'background:#111a66;color:#fff;border-color:#111a66' }, 'Envoyer dans Ulyss');
        const annuler = el('button', { type: 'button', class: 'btn' }, 'Fermer');
        annuler.onclick = () => panneau.remove();
        envoyer.onclick = async () => {
          // Le dossier vérifié doit être celui du champ (numéro effacé ou changé depuis → nouvelle vérification).
          if (!dossier || dossier.ref !== propre(refIn.value).toUpperCase()) { await charger(); if (!dossier) { retour.replaceChildren(el('span', { style: 'color:#b91c1c;font-weight:600' }, '✖ Rien n\'est parti : dossier non vérifié — ' + (infoDossier.textContent || 'indiquez le dossier') + '')); return; } }
          if (!propre(sujet.value) || !propre(message.value)) { retour.textContent = 'Le sujet et le message sont obligatoires.'; retour.style.color = '#b91c1c'; return; }
          const ajout = !!(exist && ajoutCase.checked);
          const lib = ajout ? 'ce mail au fil existant' : type.value === 'after_sales_requests' ? 'la demande de SAV' : 'l\'échange client';
          if (!arme) { arme = true; envoyer.textContent = 'Confirmer : ' + (ajout ? 'ajouter ' : 'créer ') + lib + ' dans ' + dossier.ref; envoyer.style.background = '#b45309'; envoyer.style.borderColor = '#b45309'; retour.textContent = ''; setTimeout(() => { if (arme && envoyer.isConnected && !envoyer.disabled) { arme = false; envoyer.textContent = 'Envoyer dans Ulyss'; envoyer.style.background = envoyer.style.borderColor = '#111a66'; } }, 8000); return; }
          arme = false; envoyer.disabled = true; envoyer.textContent = 'Envoi dans Ulyss…'; retour.style.color = '#64748b'; retour.textContent = 'Préparation…';
          const chemin = type.value;
          try {
            const noteSeule = termine.checked && chemin === 'communication_requests';
            if (ajout) {
              const quand = new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' });
              const temoin = 'Nouveau mail versé le ' + quand;
              const fichiers = await fichiersDuMail(m.id, pieces.valeur(), (t) => { retour.textContent = t; }, joindre.checked);
              retour.textContent = 'Ajout au fil dans Ulyss…';
              const rub = await rubriquePieces(m.id, pieces.valeur(), (t) => { retour.textContent = t; }) + noteEmlLourd(x.boite);
              const url = await ajouterMessage(exist.url, temoin + '\n' + message.value + rub, temoin, fichiers, (t) => { retour.textContent = t; });
              const docsOk = ajouterMessage.docs >= fichiers.length && !ajouterMessage.manques.length;
              try { noteOk = await verserNote(exist.url, x); } catch (e) { /* signalé par l'état de la note */ }
              const rg = await rangerApres((t) => { retour.textContent = t; });
              let termineOk = docsOk && !rg.ko.length;
              if (docsOk && noteSeule && !exist.sav) { try { termineOk = await passerTermine(exist.contrat, 'communication_requests', exist.url.split('/').pop()); } catch (e) { termineOk = false; } }
              const quoi = 'Mail ajouté ' + (exist.sav ? 'à la demande de SAV' : 'à l\'échange client') + ' « ' + (exist.sujet || '') + ' » de ' + dossier.ref + (noteSeule && termineOk ? ' (échange passé en « Terminé »)' : '') + texteRange(rg) + (rg.ko.length ? ' ; NON RANGÉ : ' + rg.ko.join(' ; ') : '');
              await serveurMails({ action: 'suivre', id: m.id, suivi: termineOk ? 'traite' : 'a_traiter', dossier: { ref: dossier.ref, id: Number(dossier.id) }, echange: exist.url, note_bureau_versee: noteOk ? 1 : undefined,
                note: (termineOk ? '' : 'À VÉRIFIER : ' + (docsOk ? 'échange pas passé en « Terminé »' : 'pièces retrouvées ' + ajouterMessage.docs + ' sur ' + fichiers.length + (ajouterMessage.manques.length ? ' — refusées par Ulyss : ' + ajouterMessage.manques.join(' ; ') : '')) + ' — ') + quoi + ' le ' + new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) + ' (' + location.origin + url + ')' }).then((r) => Object.assign(m, r.mail)).catch(() => {});
              envoyer.textContent = 'Envoyé';
              if (termineOk) { await traiterFil(m); await terminer('✔ ' + quoi + (fichiers.length ? ', mail joint' + (fichiers.length > 1 ? ' + ' + (fichiers.length - 1) + ' pièce(s)' : '') : '') + ' — mail passé en « Traité »', url); }
              else retour.replaceChildren(el('span', { style: 'color:#b45309;font-weight:600' }, '⚠ ' + quoi + ' — ' + (docsOk ? 'échange pas passé en « Terminé », à faire à la main' : 'pièces jointes retrouvées : ' + ajouterMessage.docs + ' sur ' + fichiers.length + ', à vérifier') + ' — '), el('a', { href: url, target: '_blank', style: 'color:#1d4ed8' }, 'ouvrir dans Ulyss'));
              return;
            }
            const ids = noteSeule ? { ok: [], ko: [] } : suivi.ids(options);
            if (ids.ko.length) throw new Error('personne introuvable dans Ulyss pour le suivi : ' + ids.ko.join(', '));
            const res = await creerDemande(dossier.id, chemin, sujet.value, ids.ok, message.value, m.id, (t) => { retour.textContent = t; }, pieces.valeur(), joindre.checked);
            const url = res.url, nomEml = res.nomEml, sujetOk = res.sujetOk, docOk = res.docOk;
            try { noteOk = await verserNote(url, x); } catch (e) { /* signalé par l'état de la note */ }
            const rg = await rangerApres((t) => { retour.textContent = t; });
            let termineOk = true;
            if (noteSeule) { retour.textContent = 'Passage de l\'échange en « Terminé »…'; try { termineOk = await passerTermine(dossier.id, chemin, res.id); } catch (e) { termineOk = false; } }
            const quoi = (chemin === 'after_sales_requests' ? 'Demande de SAV' : 'Échange client') + ' créé' + (chemin === 'after_sales_requests' ? 'e' : '') + ' dans ' + dossier.ref + (noteSeule && termineOk ? ' et passé en « Terminé »' : '') + texteRange(rg);
            const manque = [!sujetOk ? 'sujet non retrouvé à la relecture' : '', !docOk ? 'documents joints non retrouvés (' + res.nbDocs + ' sur ' + res.attendus + ')' + ((res.manques || []).length ? ' — refusés par Ulyss : ' + res.manques.join(' ; ') : '') : '', !termineOk ? 'échange créé mais pas passé en « Terminé » (à faire à la main)' : '', rg.ko.length ? 'documents non rangés : ' + rg.ko.join(' ; ') : ''].filter(Boolean);
            await serveurMails({ action: 'suivre', id: m.id, suivi: manque.length ? 'a_traiter' : 'traite', dossier: { ref: dossier.ref, id: Number(dossier.id) }, echange: url, note_bureau_versee: noteOk ? 1 : undefined,
              note: (manque.length ? 'À VÉRIFIER : ' + manque.join(', ') + ' — ' : '') + quoi + ' le ' + new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) + ' (' + location.origin + url + ')' }).then((r) => Object.assign(m, r.mail)).catch(() => {});
            retour.replaceChildren(el('span', { style: 'color:' + (manque.length ? '#b45309' : '#166534') + ';font-weight:600' }, (manque.length ? '⚠ ' + quoi + ', à vérifier : ' + manque.join(', ') : '✔ ' + quoi + (nomEml ? ', mail joint' + (res.attendus > 1 ? ' + ' + (res.attendus - 1) + ' pièce(s)' : '') : '')) + ' — '), el('a', { href: url, target: '_blank', style: 'color:#1d4ed8' }, 'ouvrir dans Ulyss'));
            envoyer.textContent = 'Envoyé';
            if (!manque.length) await traiterFil(m);
            if (!manque.length) await terminer('✔ ' + quoi + (nomEml ? ', mail joint' + (res.attendus > 1 ? ' + ' + (res.attendus - 1) + ' pièce(s)' : '') : '') + ' — mail passé en « Traité »', url);
          } catch (e) {
            retour.textContent = '✖ Rien de confirmé dans Ulyss : ' + e.message + '. Vérifiez le dossier avant de réessayer.'; retour.style.color = '#b91c1c';
            envoyer.disabled = false; envoyer.textContent = 'Envoyer dans Ulyss'; envoyer.style.background = envoyer.style.borderColor = '#111a66';
          }
        };
        const ligneF = (lib, ...enfants) => el('div', { style: 'display:grid;grid-template-columns:130px minmax(0,1fr);gap:8px;align-items:start;margin:6px 0' }, el('div', { style: 'font-size:12.5px;font-weight:600;color:#334155;padding-top:6px' }, lib), el('div', {}, ...enfants));
        const panneau = el('div', { style: 'margin-top:10px;padding:10px 12px;border:1px solid #c7d2fe;border-radius:10px;background:#f8faff' },
          el('div', { style: 'font-size:13px;font-weight:700;color:#111a66;margin-bottom:4px' }, 'Verser ce mail dans Ulyss'),
          ligneF('Type', type), ligneF('Dossier', el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, refIn, el('button', { type: 'button', class: 'btn', onclick: charger }, 'Vérifier'), infoDossier), rechercheNom, zoneCandidats),
          ligneF('Échange', optFil), ligneF('Sujet', sujet), ligneF('', optTermine), ligneF('Collaborateurs en suivi', suivi.noeud), ligneF('Message', message),
          ligneF('Pièces jointes', el('label', { style: 'font-size:12.5px;display:flex;gap:6px;align-items:center;padding-top:5px' }, joindre, 'Joindre le mail d\'origine (.eml)'), pieces.noeud),
          ligneF('Documents du dossier', zoneDocs),
          el('div', { style: 'display:flex;gap:6px;margin-top:8px' }, envoyer, annuler), retour);
        suivi.defaut('', a.suivi || []);
        cible.appendChild(panneau);
        if (lie && !refIn.value && lie.ref) refIn.value = lie.ref;
        if (!propre(refIn.value) && x.dossierPropose) { refIn.value = x.dossierPropose.ref; idConnu = { ref: x.dossierPropose.ref, id: x.dossierPropose.id }; }
        if (propre(refIn.value)) charger();
        else {
          // Pas de numéro dans le mail : recherche des dossiers du client (e-mail de l'expéditeur, téléphone, nom).
          infoDossier.textContent = 'Recherche des dossiers du client…';
          dossiersClientMail(m, x, a).then((liste) => {
            if (!liste.length) { infoDossier.textContent = 'Aucun dossier trouvé pour ce client : indiquez le numéro.'; infoDossier.style.color = '#b45309'; return; }
            const choisir = (r) => { refIn.value = r.ref; idConnu = { ref: r.ref, id: r.id }; charger(); };
            if (liste.length === 1) { infoDossier.textContent = ''; choisir(liste[0]); zoneCandidats.replaceChildren(el('div', { style: 'color:#64748b' }, 'Seul dossier trouvé pour ce client.')); return; }
            infoDossier.textContent = liste.length + ' dossiers trouvés pour ce client : choisissez le bon.'; infoDossier.style.color = '#b45309';
            zoneCandidats.replaceChildren(...liste.slice(0, 8).map((r) => el('label', { style: 'display:flex;gap:6px;align-items:center;cursor:pointer;margin:2px 0' }, el('input', { type: 'radio', name: 'dos-' + m.id, onchange: () => choisir(r) }), el('b', {}, r.ref), ' · ' + [r.client, r.date, r.operation, r.etat, r.commercial ? 'commercial : ' + r.commercial : 'sans commercial'].filter(Boolean).join(' · '))));
          }).catch((e) => { infoDossier.textContent = 'Recherche impossible : ' + e.message; });
        }
      };
      /*
       * Répondre / transférer un mail depuis l'outil (11/12/2026, Guillaume : « sans passer par la boîte mail »). Le serveur
       * envoie par Brevo depuis l'adresse de la boîte qui a reçu le mail, au nom de la société, avec la signature HTML de la
       * société et le message d'origine cité ; il en dépose une copie dans « Envoyés » de la boîte. Ici : la fiche (À, Cc, Objet,
       * message, pièces du mail pour un transfert), l'envoi en deux clics, puis — si un dossier est connu — la réponse versée dans
       * Ulyss : ajoutée à l'échange client déjà créé pour ce mail, sinon dans un nouvel échange client. Relu dans les deux cas.
       */
      const FAVORIS = [
        { nom: 'David COURTIN', adresse: 'david.courtin.exploitation@gmail.com' },
        { nom: 'Audrey GIBOUT', adresse: 'comptabilite.gibout@gmail.com' },
        { nom: 'Caroline DARTHOUT', adresse: 'caroline.darthout@limodem.fr' },
        { nom: 'Isabelle COUDERT', adresse: 'coudert.isabelle@gmail.com' },   // 15/12/2026, Guillaume
      ];
      const adresseDe = (t) => ((String(t || '').match(/<([^>]+@[^>]+)>/) || [])[1] || (String(t || '').match(/[^\s<>"',;]+@[^\s<>"',;]+/) || [])[0] || '').toLowerCase();
      const posterMessage = async (urlDemande, texte, temoin, fichiers) => {
        const page = enDoc(await lirePage(urlDemande));
        const form = [...page.querySelectorAll('form')].find((f) => /request_items$/.test(f.getAttribute('action') || '') && f.querySelector('textarea'));
        if (!form) throw new Error('formulaire de réponse introuvable dans la demande Ulyss');
        const fd = new FormData(form);
        fd.set(form.querySelector('textarea').name, texte);
        [...fd.keys()].filter((k) => /\[file\]$/.test(k)).forEach((k) => fd.delete(k));
        // Pièces (.eml du mail, pièces jointes) : documents_attributes[n][file], comme à la création.
        const champFichier = (form.querySelector('input[type=file]') || {}).name || 'service_request_item[documents_attributes][0][file]';
        (fichiers || []).forEach((f, i) => fd.append(champFichier.replace(/\[\d+\]\[file\]$/, '[' + i + '][file]'), f));
        let statut = 0;
        try { statut = (await fetch(form.getAttribute('action'), { method: 'POST', body: fd, credentials: 'same-origin', headers: { Accept: 'text/vnd.turbo-stream.html, text/html, application/xhtml+xml' } })).status; } catch (e) { statut = 'réseau'; }
        const dd = enDoc(await lirePage(urlDemande));
        const poids = (fichiers || []).reduce((t, f) => t + f.size, 0);
        if (dd.body.textContent.replace(/\s+/g, ' ').indexOf(temoin) < 0) throw new Error('Ulyss n\'a pas enregistré le message (relecture ; réponse ' + statut + (statut === 413 ? ' : envoi trop lourd' : '') + (poids ? ', ' + (fichiers || []).length + ' fichier(s), ' + mo(poids) : '') + ')');
        // Pièces relues : liens « active_storage » du message ajouté (relevé en production le 11/12/2026 : 2 pièces → 2 liens).
        const cadre = [...dd.querySelectorAll('turbo-frame')].find((f) => f.textContent.replace(/\s+/g, ' ').indexOf(temoin) >= 0);
        return cadre ? cadre.querySelectorAll('a[href*="active_storage/blobs"]').length : 0;
      };
      // Ajoute un message à une demande ; pièces en lots de 9 Mo (messages « Suite des pièces jointes » au-delà du premier).
      // ajouterMessage.docs = pièces relues en tout ; ajouterMessage.manques = lots non enregistrés (après le premier).
      const ajouterMessage = async (urlDemande, texte, temoin, fichiers, etape) => {
        const lots = decouperLots(fichiers || []);
        if (!lots.length) lots.push([]);
        ajouterMessage.manques = [];
        if (etape && lots.length > 1) etape('Envoi en ' + lots.length + ' messages (pièces lourdes)…');
        let docs = await posterMessage(urlDemande, texte, temoin, lots[0]);
        for (let k = 1; k < lots.length; k++) {
          const t2 = 'Suite des pièces jointes (' + (k + 1) + '/' + lots.length + ') — ' + temoin;
          if (etape) etape('Envoi des pièces jointes ' + (k + 1) + '/' + lots.length + '…');
          try { docs += await posterMessage(urlDemande, t2, t2, lots[k]); } catch (e) { ajouterMessage.manques.push(lots[k].map((f) => f.name).join(', ') + ' : ' + e.message); }
        }
        ajouterMessage.docs = docs;
        return urlDemande;
      };
      const boutonsRedaction = (zone, off) => zone.querySelectorAll('button[data-redac]').forEach((b) => { b.disabled = off; b.style.opacity = off ? '.55' : ''; });
      /* Annuaire (11/12/2026, Guillaume) : dès les premières lettres d'une adresse (ou d'un nom), propose les contacts déjà
         rencontrés dans les boîtes contact ou déjà écrits depuis l'outil. Plusieurs adresses par champ (séparées par des
         virgules) : la proposition porte sur celle en cours de frappe. ↑ ↓ pour choisir, Entrée ou Tab pour prendre. */
      let annuaire = null;
      const chargerAnnuaire = (forcer) => { if (!annuaire || forcer) annuaire = serveurMails({ action: 'annuaire' }).then((r) => r.contacts || []).catch(() => []); return annuaire; };
      const plat = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const completer = (champ) => {
        const boite = el('div', { style: 'position:absolute;z-index:50;left:0;right:0;top:100%;margin-top:2px;background:#fff;border:1px solid #cbd5e1;border-radius:8px;box-shadow:0 6px 18px rgba(15,23,42,.12);display:none;max-height:240px;overflow:auto' });
        const enveloppe = el('div', { style: 'position:relative;flex:1;min-width:0' }, champ, boite);
        let props = [], choix = 0;
        const morceau = () => { const v = champ.value, i = Math.max(v.lastIndexOf(','), v.lastIndexOf(';')); return { debut: v.slice(0, i + 1), mot: v.slice(i + 1).trim() }; };
        const fermer = () => { boite.style.display = 'none'; props = []; };
        const prendre = (c) => { const { debut } = morceau(); champ.value = (debut ? debut.replace(/\s*$/, ' ') : '') + c.email + ', '; fermer(); champ.focus(); champ.dispatchEvent(new Event('change')); };
        const montrer = async () => {
          const { debut, mot } = morceau();
          const q = plat(mot);
          if (q.length < 2) return fermer();
          const deja = new Set(debut.toLowerCase().match(/[^\s,;<>"]+@[^\s,;<>"]+/g) || []);
          const tous = await chargerAnnuaire();
          const score = (c) => { const e = c.email, n = plat(c.nom); if (e.startsWith(q)) return 0; if (n.startsWith(q) || n.split(/\s+/).some((z) => z.startsWith(q))) return 1; if (e.split(/[@._-]/).some((z) => z.startsWith(q))) return 2; if (e.includes(q) || n.includes(q)) return 3; return 9; };
          props = tous.filter((c) => !deja.has(c.email)).map((c) => [score(c), c]).filter(([k]) => k < 9).sort((u, v) => u[0] - v[0]).slice(0, 8).map(([, c]) => c);
          if (!props.length) return fermer();
          choix = 0;
          const dessiner = () => boite.replaceChildren(...props.map((c, i) => el('div', { style: 'display:flex;align-items:center;gap:8px;padding:5px 9px;cursor:pointer;font-size:12.5px;' + (i === choix ? 'background:#eef2ff' : ''),
              onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); prendre(c); }, onclick: (e) => e.stopPropagation(),
              onmouseenter: (e) => { choix = i; [...boite.children].forEach((z, j) => { z.style.background = j === i ? '#eef2ff' : ''; }); } },
            el('div', { style: 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, c.nom ? el('b', {}, c.nom + ' ') : '', el('span', { style: 'color:#475569' }, c.email)),
            c.envoye ? el('span', { style: 'font-size:11px;color:#166534' }, 'déjà écrit') : '',
            el('span', { title: 'Ne plus proposer cette adresse', style: 'color:#94a3b8;font-size:13px;padding:0 3px', onmousedown: async (e) => { e.preventDefault(); e.stopPropagation(); await serveurMails({ action: 'annuaire', oublier: c.email }).catch(() => {}); chargerAnnuaire(true); montrer(); } }, '×'))));
          boite.dessiner = dessiner; dessiner(); boite.style.display = 'block';
        };
        champ.setAttribute('autocomplete', 'off');
        champ.addEventListener('input', montrer);
        champ.addEventListener('blur', () => setTimeout(fermer, 150));
        champ.addEventListener('keydown', (e) => {
          if (!props.length || boite.style.display === 'none') return;
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); choix = (choix + (e.key === 'ArrowDown' ? 1 : props.length - 1)) % props.length; boite.dessiner(); }
          else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); prendre(props[choix]); }
          else if (e.key === 'Escape') fermer();
        });
        return enveloppe;
      };
      /* Fichiers joints depuis le poste (15/12/2026, 16 h 42, Guillaume : « mettre une pièce jointe dans tout envoi de mail, aussi
         bien en réponse, transfert, mais également nouveau mail »). Bouton « 📎 Joindre des fichiers » (ou glisser-déposer sur la
         zone), une étiquette par fichier avec sa taille et ✕. Les photos lourdes sont allégées comme pour Ulyss. Total plafonné à
         9 Mo (limite d'envoi, pièces du mail d'origine comprises côté serveur). Mêmes fichiers joints au message versé dans Ulyss. */
      const PJ_MAX = 9 * 1048576;
      const joindreFichiers = () => {
        let liste = [];
        const entree = el('input', { type: 'file', multiple: true, style: 'display:none' });
        const etiquettes = el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:center' });
        const total = el('span', { style: 'font-size:11.5px;color:#64748b' });
        const ajouter = async (fs) => {
          for (const f0 of fs) {
            let f = f0; try { f = await allegerImage(f0); } catch (e) { f = f0; }
            if (!liste.some((z) => z.name === f.name && z.size === f.size)) liste.push(f);
          }
          dessiner();
        };
        const dessiner = () => {
          const t = liste.reduce((n, f) => n + f.size, 0);
          etiquettes.replaceChildren(...liste.map((f) => el('span', { style: 'display:inline-flex;align-items:center;gap:6px;font-size:12px;padding:3px 6px 3px 10px;border-radius:999px;background:#f1f5f9;border:1px solid #e2e8f0;color:#0f172a;max-width:320px' },
            el('span', { style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, '📎 ' + f.name), el('span', { style: 'color:#64748b;flex:none' }, f.size < 1048576 ? Math.max(1, Math.round(f.size / 1024)) + ' ko' : mo(f.size)),
            el('button', { type: 'button', title: 'Retirer ce fichier', style: 'border:0;background:none;cursor:pointer;color:#64748b;font-size:13px;padding:0 2px', onclick: () => { liste = liste.filter((z) => z !== f); dessiner(); } }, '✕'))),
            el('button', { type: 'button', class: 'btn', style: 'font-size:12px;padding:3px 10px', onclick: () => entree.click() }, '📎 Joindre des fichiers'));
          total.textContent = liste.length ? liste.length + ' fichier' + (liste.length > 1 ? 's' : '') + ' · ' + mo(t) + (t > PJ_MAX ? ' — trop lourd : 9 Mo au plus en tout' : '') + ' · vous pouvez aussi glisser des fichiers ici' : 'Vous pouvez aussi glisser des fichiers ici.';
          total.style.color = t > PJ_MAX ? '#b91c1c' : '#64748b';
        };
        entree.onchange = () => { ajouter([...entree.files]); entree.value = ''; };
        const noeud = el('div', { style: 'display:grid;gap:4px;padding:6px 8px;border:1px dashed #cbd5e1;border-radius:9px' }, etiquettes, total, entree);
        noeud.addEventListener('dragover', (e) => { e.preventDefault(); noeud.style.background = '#eef2ff'; });
        noeud.addEventListener('dragleave', () => { noeud.style.background = ''; });
        noeud.addEventListener('drop', (e) => { e.preventDefault(); noeud.style.background = ''; ajouter([...(e.dataTransfer.files || [])]); });
        dessiner();
        const b64 = (f) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => ko(new Error('lecture de ' + f.name + ' impossible')); r.readAsDataURL(f); });
        return {
          noeud,
          fichiers: () => liste.slice(),
          poids: () => liste.reduce((n, f) => n + f.size, 0),
          pourEnvoi: async () => Promise.all(liste.map(async (f) => ({ nom: f.name, type: f.type || 'application/octet-stream', contenu: await b64(f) }))),
        };
      };
      /* Destination dans Ulyss, commune à Répondre / Transférer (15/12/2026, 8 h 58, Guillaume : « il faut vraiment que les usages
         soient exactement pareils quand on fait une réponse et à verser dans un échange client par la suite, ou quand on fait simplement
         verser un échange client ou SAV »). Mêmes règles que le panneau « Verser » : numéro vérifié (DGT…, GMC…, SL…) avec le client
         affiché, recherche par nom avec la liste des dossiers, type Échange client / SAV (pas de SAV pour un dossier de stockage),
         « Où mettre » = nouvel échange ou un échange / SAV existant du dossier. */
      const dossiersParNom = async (nom) => {
        const mots = nomNorm(nom).split(/\s+/).filter(Boolean), vus = new Map();
        for (let pg = 1; pg <= 3; pg++) {
          const doc = enDoc(await lirePage('/contracts/filter?filter_contract%5Bsearch%5D=' + encodeURIComponent(nom) + (pg > 1 ? '&page=' + pg : '')));
          const lignes = [...doc.querySelectorAll('tbody tr')].filter((tr) => tr.cells.length > 2);
          lignes.forEach((tr) => {
            const c = [...tr.cells].map((z) => propre(z.textContent)); const r = c[1] || '';
            if (!/^(DGT|SLF|GM)/i.test(r) || vus.has(r)) return;
            if (!mots.every((w) => nomNorm(c[2] || '').indexOf(w) >= 0)) return;
            vus.set(r, { ref: r, id: (tr.innerHTML.match(/\/contracts\/(\d+)/) || [])[1] || '', ste: c[0] || '', client: c[2] || '', date: c[3] || '', operation: c[6] || '', tarif: c[7] || '', commercial: (c[8] || '').replace(/^-$/, ''), etat: c[9] || '' });
          });
          if (lignes.length < 10) break;
        }
        const jour = (d) => { const z = String(d).match(/(\d\d)\/(\d\d)\/(\d{4})/); return z ? z[3] + z[2] + z[1] : ''; };
        return [...vus.values()].sort((u, v) => jour(v.date).localeCompare(jour(u.date)));
      };
      const destinationUlyss = (m, x, a, opts = {}) => {
        const champ = 'font:inherit;font-size:12.5px;padding:5px 8px;border:1px solid #cbd5e1;border-radius:7px;background:#fff';
        const exist0 = opts.exist || null, dosFil = dossierDuFil(m);
        const dp = x.dossierPropose || null;
        const ref0 = (exist0 && exist0.ref) || (x.dossier && x.dossier.ref) || (dosFil && dosFil.ref) || a.reference_dossier || (dp && dp.ref) || '';
        let idConnu = x.dossier && x.dossier.ref ? { ref: String(x.dossier.ref).toUpperCase(), id: x.dossier.id } : dosFil && dosFil.id ? { ref: String(dosFil.ref).toUpperCase(), id: dosFil.id } : dp ? { ref: dp.ref, id: dp.id } : null;
        let dossier = null, echanges = [];
        const type = el('select', { 'data-type-dest': '1', style: champ + ';width:auto' }, el('option', { value: 'communication_requests' }, 'Échange client'), el('option', { value: 'after_sales_requests' }, 'Demande de SAV'));
        type.value = exist0 && exist0.sav ? 'after_sales_requests' : (opts.sav || a.verdict === 'sav') ? 'after_sales_requests' : 'communication_requests';
        const refIn = el('input', { type: 'text', 'data-ref-dossier': '1', value: ref0, placeholder: 'N° de dossier (DGT…, GMC…)', style: champ + ';width:170px;text-transform:uppercase' });
        const info = el('span', { style: 'font-size:12px;color:#64748b' });
        const nomIn = el('input', { type: 'search', placeholder: 'ou nom du client…', style: champ + ';width:200px' });
        const zoneCand = el('div', { style: 'font-size:12px' });
        const choixEch = el('select', { style: champ + ';max-width:100%' });
        const ligneEch = el('div', { style: 'display:none;gap:8px;align-items:center;flex-wrap:wrap' }, el('span', { style: 'font-weight:600' }, 'Où mettre :'), choixEch);
        /* Personnes en suivi et « Terminé » (15/12/2026, 16 h 37, Guillaume : « comme les autres fois où il y a des échanges
           clients… les gens que l'on veut en suivi, et la possibilité que l'échange client soit terminé derrière, option à cocher…
           Je veux une harmonie, une cohérence, une constance »). Mêmes outils et mêmes règles que le panneau « Verser » :
           suivi = commercial du dossier par défaut (sinon personnes proposées par l'analyse), liste lue dans le formulaire Ulyss ;
           « Terminé » seulement pour un échange client (pas un SAV), personne en suivi dans ce cas ; échange existant : le suivi ne
           change pas (masqué). */
        /* Sujet du nouvel échange / SAV, affiché et modifiable (15/12/2026, 17 h 41, Guillaume : « afficher le titre que tu
           prévois pour cet échange ou ce SAV et qu'on puisse le modifier »), comme dans « Verser ». Proposé : sujet de l'analyse,
           sinon objet du mail ; « SAV — » ajouté / retiré avec le type tant qu'il n'a pas été retouché. Caché quand on ajoute
           à un échange existant (son sujet ne change pas). */
        const sujetPropose = () => { const b = String((typeof opts.sujet === 'function' ? opts.sujet() : opts.sujet) || (a.echange || {}).sujet || x.objet || '').replace(/^(SAV\s*[—-]\s*)/i, '').slice(0, 120); return type.value === 'after_sales_requests' ? 'SAV — ' + b : b; };
        const sujetIn = el('input', { type: 'text', 'data-sujet-echange': '1', placeholder: 'Sujet de l\'échange dans Ulyss', style: champ + ';width:100%;max-width:520px;box-sizing:border-box' });
        let sujetTouche = false;
        sujetIn.addEventListener('input', () => { sujetTouche = true; });
        const majSujet = () => { if (!sujetTouche) sujetIn.value = sujetPropose(); };
        const ligneSujet = el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, el('span', { style: 'font-weight:600;width:52px' }, 'Sujet'), sujetIn);
        const suivi = choixSuivi(champ);
        let optionsSuivi = [];
        const termine = el('input', { type: 'checkbox' });
        const optTermine = el('label', { style: 'display:flex;gap:8px;align-items:flex-start;cursor:pointer;padding:9px 11px;border-radius:10px;border:1px solid #bbf7d0;background:#f0fdf4;font-size:12.5px;line-height:1.35;color:#14532d' }, termine,
          el('span', {}, el('b', {}, 'Simple information à garder : passer l\'échange directement en « Terminé »'), el('br'), 'Le mail est bien versé dans le dossier, mais personne n\'est mis en suivi.'));
        const ligneSuivi = el('div', { style: 'display:none;gap:8px;align-items:flex-start' }, el('span', { style: 'font-weight:600;width:52px;flex:none;padding-top:2px' }, 'Suivi'), el('div', { style: 'flex:1;min-width:0' }, suivi.noeud));
        const majOptions = () => {
          const ex = echanges.find((z) => z.url === choixEch.value);
          const echClient = type.value === 'communication_requests';
          optTermine.style.display = dossier && echClient ? 'flex' : 'none';
          if (!echClient) termine.checked = false;
          ligneSuivi.style.display = dossier && !ex ? 'flex' : 'none';
          ligneSujet.style.display = ex ? 'none' : 'flex';
          if (sujetTouche && !ex) { const v = sujetIn.value; if (type.value === 'after_sales_requests' && !/^SAV/i.test(v)) sujetIn.value = 'SAV — ' + v; if (type.value !== 'after_sales_requests') sujetIn.value = v.replace(/^SAV\s*[—-]\s*/i, ''); }
          majSujet();
          const on = termine.checked && echClient; suivi.noeud.style.opacity = on ? '.35' : ''; suivi.noeud.style.pointerEvents = on ? 'none' : '';
        };
        termine.onchange = majOptions;
        const chargerSuivi = async () => {
          if (!dossier) return;
          try {
            const f = enDoc(await lirePage('/contracts/' + dossier.id + '/' + type.value + '/new')).querySelector('select[name="service_request[collaborator_ids][]"]');
            optionsSuivi = f ? [...f.options].filter((o) => o.value && !/^(Unova|Test)\b/.test(propre(o.textContent))).map((o) => ({ v: o.value, n: propre(o.textContent) })) : [];
          } catch (e) { optionsSuivi = []; }
          suivi.options(optionsSuivi); suivi.defaut(dossier.commercial, opts.proposes || a.suivi || []);
          majOptions();
        };
        type.addEventListener('change', () => { majOptions(); chargerSuivi(); });
        const majType = () => { const ex = echanges.find((z) => z.url === choixEch.value); type.disabled = !!ex; type.style.opacity = ex ? '.5' : ''; if (ex) type.value = ex.sav ? 'after_sales_requests' : 'communication_requests'; majOptions(); };
        choixEch.onchange = majType;
        const verifier = async () => {
          dossier = null; echanges = []; ligneEch.style.display = 'none'; majOptions();
          const r = propre(refIn.value).toUpperCase();
          if (!/^((DGT|GM|SL)[A-Z]{1,4}\d{4}-\d{3}(_\d+)?|SLF\S+)$/.test(r)) { info.textContent = 'Indiquez le numéro du dossier (DGT…, GMC…) ou cherchez par nom.'; info.style.color = '#b45309'; return; }
          info.textContent = 'Recherche du dossier…'; info.style.color = '#64748b';
          try {
            const d = await trouverDossier(r, idConnu && idConnu.ref === r ? idConnu.id : '');
            if (!d) { info.textContent = 'Dossier ' + r + ' introuvable dans Ulyss' + (/^GM/.test(r) ? ' (un garde-meuble se trouve par le nom du client)' : '') + '.'; info.style.color = '#b91c1c'; return; }
            dossier = d;
            const stockage = /^(GM|SL)/.test(d.ref);
            const optSav = [...type.options].find((o) => o.value === 'after_sales_requests'); optSav.disabled = stockage;
            if (stockage) type.value = 'communication_requests';
            info.textContent = '✔ ' + d.ref + ' — ' + (d.client || 'client ?') + (d.commercial ? ' — commercial : ' + d.commercial : '') + (stockage ? ' — dossier de stockage : pas de SAV, échange client' : '');
            info.style.color = '#166534';
            try { echanges = await listeEchanges(d.id); } catch (e) { echanges = []; }
            // L'échange déjà lié à ce mail reste proposé (et choisi d'office) même s'il manque à la liste lue.
            if (exist0 && exist0.url && !echanges.some((z) => z.url === exist0.url) && (!exist0.contrat || String(exist0.contrat) === String(d.id) || new RegExp('^/contracts/' + d.id + '/').test(exist0.url)))
              echanges.unshift({ url: exist0.url, sav: !!exist0.sav, contrat: String(d.id), date: '', sujet: exist0.sujet || 'échange déjà lié à ce mail', etat: '' });
            choixEch.replaceChildren(el('option', { value: '' }, '➕ Créer un nouvel échange'), ...echanges.map((z) => el('option', { value: z.url }, (z.sav ? '🛠️ SAV' : '💬 Échange') + ' du ' + (z.date || '?') + ' — ' + (z.sujet || '(sans sujet)') + (z.etat ? ' · ' + z.etat : ''))));
            const def = exist0 && echanges.find((z) => z.url === exist0.url);
            choixEch.value = def ? def.url : '';
            ligneEch.style.display = 'flex'; majType();
            chargerSuivi();
          } catch (e) { info.textContent = 'Lecture du dossier impossible : ' + e.message; info.style.color = '#b91c1c'; }
        };
        refIn.onchange = verifier;
        const chercher = async () => {
          const nom = propre(nomIn.value);
          if (nom.length < 2) { zoneCand.replaceChildren(el('div', { style: 'color:#b45309' }, 'Tapez au moins 2 lettres du nom.')); return; }
          zoneCand.replaceChildren(el('div', { style: 'color:#64748b' }, 'Recherche des dossiers de « ' + nom + ' »…'));
          try {
            const liste = await dossiersParNom(nom);
            if (!liste.length) { zoneCand.replaceChildren(el('div', { style: 'color:#b45309' }, 'Aucun dossier trouvé pour « ' + nom + ' ».')); return; }
            montrerCand(liste, liste.length + ' dossier' + (liste.length > 1 ? 's' : '') + ' pour « ' + nom + ' » : choisissez le bon.');
          } catch (e) { zoneCand.replaceChildren(el('div', { style: 'color:#b91c1c' }, 'Recherche impossible : ' + e.message)); }
        };
        const montrerCand = (liste, titre) => zoneCand.replaceChildren(el('div', { style: 'color:#475569;font-weight:600;margin:4px 0 2px' }, titre),
          el('div', { style: 'display:grid;gap:2px;max-height:200px;overflow:auto' }, ...liste.map((r) => el('label', { style: 'display:flex;gap:6px;align-items:center;cursor:pointer;padding:3px 6px;border-radius:6px;border:1px solid #eef2f7;background:#fff' },
            el('input', { type: 'radio', name: 'dest-' + m.id, onchange: () => { refIn.value = r.ref; idConnu = { ref: r.ref, id: r.id }; verifier(); } }),
            r.ste ? el('span', { style: 'font-size:10.5px;font-weight:700;color:#fff;border-radius:4px;padding:1px 5px;background:' + ({ FRA: '#1e3a8a', LDL: '#b91c1c', BD: '#ea580c', FLS: '#0f766e' }[r.ste] || '#56608a') }, r.ste) : '',
            el('b', {}, r.ref), el('span', { style: 'color:#334155' }, ' · ' + [r.client, r.date, r.operation, r.tarif, r.etat].filter(Boolean).join(' · '))))));
        nomIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); chercher(); } });
        const noeud = el('div', { style: 'display:grid;gap:6px' },
          el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, el('span', { style: 'font-weight:600;width:52px' }, 'Type'), type),
          ligneSujet,
          el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, el('span', { style: 'font-weight:600;width:52px' }, 'Dossier'), refIn, el('button', { type: 'button', class: 'btn', onclick: verifier }, 'Vérifier'), info),
          el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding-left:60px' }, nomIn, el('button', { type: 'button', class: 'btn', onclick: chercher }, '🔎 Chercher')),
          el('div', { style: 'padding-left:60px' }, zoneCand), ligneEch, ligneSuivi, optTermine);
        majOptions();
        if (ref0) setTimeout(verifier, 0);
        else if (opts.sansRecherche) { info.textContent = 'Indiquez le numéro du dossier ou cherchez par nom.'; info.style.color = '#64748b'; }
        else {
          // Client reconnu, pas de numéro : ses dossiers sont proposés d'office (15/12/2026).
          info.textContent = 'Recherche des dossiers du client…';
          dossiersClientMail(m, x, a).then((liste) => {
            if (!liste.length) { info.textContent = 'Aucun dossier trouvé pour ce client : indiquez le numéro ou cherchez par nom.'; info.style.color = '#b45309'; return; }
            info.textContent = liste.length > 1 ? 'Choisissez le dossier ci-dessous.' : ''; info.style.color = '#b45309';
            montrerCand(liste, liste.length + ' dossier' + (liste.length > 1 ? 's' : '') + ' de ce client' + (liste.length > 1 ? ' : choisissez le bon.' : ' :'));
            if (liste.length === 1) { const r = liste[0]; refIn.value = r.ref; idConnu = { ref: r.ref, id: r.id }; const rd = zoneCand.querySelector('input[type=radio]'); if (rd) rd.checked = true; verifier(); }
          }).catch((e) => { info.textContent = 'Recherche impossible : ' + e.message + ' — indiquez le numéro ou cherchez par nom.'; info.style.color = '#b91c1c'; });
        }
        return {
          noeud,
          // Dossiers trouvés ailleurs (Nouveau mail : par l'adresse du destinataire) ; un seul → choisi et vérifié.
          rafraichirSujet: majSujet,   // Nouveau mail : suit l'objet tant que le sujet n'a pas été retouché
          proposer: (liste, titre) => {
            if (propre(refIn.value) || !liste.length) return;
            montrerCand(liste, titre);
            if (liste.length === 1) { const r = liste[0]; refIn.value = r.ref; idConnu = { ref: r.ref, id: r.id }; const rd = zoneCand.querySelector('input[type=radio]'); if (rd) rd.checked = true; verifier(); }
          },
          // Renvoie { dossier, chemin, existant } ou lève une erreur claire (numéro changé depuis la vérification → nouvelle vérification).
          valider: async () => {
            if (!dossier || dossier.ref !== propre(refIn.value).toUpperCase()) await verifier();
            if (!dossier) throw new Error('dossier non vérifié — ' + info.textContent);
            const ex = echanges.find((z) => z.url === choixEch.value) || null;
            const chemin = ex ? (ex.sav ? 'after_sales_requests' : 'communication_requests') : type.value;
            const fin = termine.checked && chemin === 'communication_requests';
            // collab : ids Ulyss des personnes cochées (ko = noms absents de la liste Ulyss) ; termine : passer en « Terminé » ensuite.
            if (!ex && !propre(sujetIn.value)) throw new Error('sujet de l\'échange vide');
            return { dossier, chemin, existant: ex, sujet: propre(sujetIn.value).slice(0, 150), termine: fin, collab: fin || ex ? { ok: [], ko: [] } : suivi.ids(optionsSuivi), suiviNoms: fin || ex ? [] : suivi.noms() };
          },
        };
      };
      /* Nouveau mail (15/12/2026, 16 h 06, Guillaume : « choisir depuis quelle boîte mail on envoie un mail, ensuite à quelle
         adresse… la signature s'adapte en fonction de l'adresse mail d'envoi sélectionnée »). Fenêtre à part : De (boîtes contact,
         dernier choix gardé sur le poste), À / Cc / Cci avec favoris et annuaire, objet, message ; aperçu de la signature de la
         société de la boîte choisie (le serveur ajoute la vraie, avec le logo). Envoi par l'action « envoyer », mode « nouveau ». */
      const STE_DOMAINE = (adr) => /bardon/i.test(adr) ? 'BD' : /limousin/i.test(adr) ? 'LDL' : /fraisseix/i.test(adr) ? 'FRA' : '';
      const NOMS_STE = { FRA: 'Fraisseix Déménagements', LDL: 'Les Déménageurs Limousins', BD: 'Bardon Déménagements' };
      // Logos pour fond blanc : les mêmes que ceux de la signature envoyée (serveur, photos/…), 15/12/2026 16 h 25.
      const LOGOS_SIG = { FRA: 'photos/fraisseix/logo.png', LDL: 'photos/ldl/logo-signature.png', BD: 'photos/bardon/logo-marine.png' };
      const logoSig = (z) => z.logo || (LOGOS_SIG[z.societe] ? 'https://www.ulyss-software.com/extension-ulyss/' + LOGOS_SIG[z.societe] : '');
      /* Nouveau mail réduit (16/12/2026, 16 h 42, Guillaume : « comme le reste du module mail, un nouveau mail en envoi doit
         pouvoir se réduire sous la forme d'un bouton flottant en bas à droite pour naviguer dans Ulyss en parallèle »).
         Même principe que le mail reçu réduit : la fenêtre est déplacée dans un support fixé à <html> (hors du <body> qu'Ulyss
         remplace en naviguant), elle garde tout (champs, pièces jointes, bloc Ulyss) ; pastille « ✎ » en bas à droite.
         Le brouillon (De, À, Cc, Cci, objet, message) est aussi mémorisé sur le poste : après un rechargement complet (F5),
         une pastille de secours le rouvre, sans les pièces jointes (à rejoindre). */
      let nouveauVivant = null;   // { restaurer } tant qu'une fenêtre « Nouveau mail » existe
      const pastilleMailPresente = () => { const h = document.getElementById('ext-ulyss-mail-flottant'); return !!document.getElementById('ext-ulyss-mail-secours') || !!(h && h.shadowRoot && [...h.shadowRoot.children].some((z) => z.title === 'Rouvrir le mail')); };
      // Pastille de secours (après F5) : rouvre le brouillon mémorisé.
      window.__extUlyssRouvrirNouveau = () => {
        const v = window.__extUlyssNouveauReduit.lire(); if (!v || !zone.isConnected) return false;
        window.__extUlyssNouveauReduit.ecrire(null); nouveauMail(v); return true;
      };
      const nouveauMail = (brouillon) => {
        if (nouveauVivant) { nouveauVivant.restaurer(); return; }
        const exps = (donnees.expediteurs && donnees.expediteurs.length ? donnees.expediteurs : Object.keys(donnees.boites || {}).map((adr) => ({ adresse: adr, societe: STE_DOMAINE(adr), nom: '' })))
          .map((z) => Object.assign({}, z, { nom: z.nom || NOMS_STE[z.societe] || '' }));
        const racine = zone.getRootNode() instanceof ShadowRoot ? zone.getRootNode() : document.body;
        const champ = (v, ph) => el('input', { type: 'text', value: v || '', placeholder: ph || '', style: 'width:100%;box-sizing:border-box;font:inherit;font-size:13px;padding:7px 9px;border:1px solid #cbd5e1;border-radius:8px' });
        let dernier = ''; try { dernier = localStorage.getItem('ext-ulyss-mail-nouveau-de') || ''; } catch (e) { /* */ }
        // Liste « De » réelle (gardée cachée : sa valeur et son événement change servent au reste de la fenêtre).
        const de = el('select', { style: 'display:none' }, ...exps.map((z) => el('option', { value: z.adresse }, (z.societe || '—') + ' · ' + (z.nom || '') + ' — ' + z.adresse)));
        if (exps.some((z) => z.adresse === dernier)) de.value = dernier;
        if (brouillon && exps.some((z) => z.adresse === brouillon.de)) de.value = brouillon.de;
        /* 16/12/2026, 16 h 42 (Guillaume) : sélecteur « De » en cartouches aux couleurs des sociétés, dans la liste comme dans
           le champ. Chaque cartouche a deux parties : à gauche, en marine, la société ; à droite, l'adresse sur la couleur
           d'accent — orange pour Bardon, rouge pour LDL, or pour Fraisseix. Remplace la liste native, qui ne savait pas afficher
           deux couleurs. */
        // 16 h 58 (Guillaume) : seulement l'adresse mail, sur une couleur par société — bleu marine Fraisseix, rouge LDL,
        // orange Bardon. Plus de sigle ni de nom de société.
        const COUL_DE = { FRA: '#1A2D4B', LDL: '#DA291C', BD: '#FF4A01' };
        const cartouche = (z, ouvrable) => el('span', { style: 'display:flex;align-items:center;gap:10px;border-radius:9px;padding:9px 13px;font-size:13px;font-weight:700;line-height:1.2;min-width:0;color:#fff;box-shadow:0 1px 2px rgba(15,23,42,.15);background:' + (COUL_DE[z.societe] || '#475569') },
          el('span', { style: 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, z.adresse || ''),
          ouvrable ? el('span', { style: 'font-size:11px' }, '▼') : '');
        const choixDe = el('div', { style: 'position:relative;max-width:420px' });
        const champDe = el('button', { type: 'button', title: 'Choisir la boîte d\'envoi', style: 'display:block;width:100%;padding:0;border:0;background:none;cursor:pointer;font:inherit;text-align:left;border-radius:9px' });
        const listeDe = el('div', { style: 'display:none;position:absolute;left:0;right:0;top:calc(100% + 5px);z-index:20;background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 14px 34px rgba(15,23,42,.22);padding:6px;flex-direction:column;gap:6px' });
        const ouvrirDe = (v) => { listeDe.style.display = v ? 'flex' : 'none'; };
        const choisirDe = (adr) => { if (adr && adr !== de.value) { de.value = adr; de.dispatchEvent(new Event('change')); } ouvrirDe(false); dessinerDe(); };
        const dessinerDe = () => {
          const z = exps.find((y) => y.adresse === de.value) || exps[0] || {};
          champDe.replaceChildren(cartouche(z, true));
          listeDe.replaceChildren(...exps.map((y) => el('button', { type: 'button', style: 'display:block;width:100%;padding:3px;border-radius:12px;cursor:pointer;font:inherit;text-align:left;background:' + (y.adresse === de.value ? '#eef2ff' : '#fff') + ';border:2px solid ' + (y.adresse === de.value ? '#111a66' : 'transparent'),
            onclick: (e) => { e.stopPropagation(); choisirDe(y.adresse); } }, cartouche(y, false))));
        };
        champDe.onclick = (e) => { e.stopPropagation(); ouvrirDe(listeDe.style.display === 'none'); };
        champDe.onkeydown = (e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const i = exps.findIndex((y) => y.adresse === de.value); const n = exps[(i + (e.key === 'ArrowDown' ? 1 : exps.length - 1)) % exps.length]; if (n) choisirDe(n.adresse); }
          else if (e.key === 'Escape' && listeDe.style.display !== 'none') { e.preventDefault(); e.stopPropagation(); ouvrirDe(false); }
        };
        choixDe.append(champDe, listeDe, de);
        dessinerDe();
        const aIn = champ('', 'adresse du destinataire'), ccIn = champ('', 'facultatif — plusieurs adresses séparées par des virgules'), cciIn = champ('', 'copie cachée, facultatif');
        let champActif = aIn;
        [aIn, ccIn, cciIn].forEach((z) => z.addEventListener('focus', () => { champActif = z; }));
        const ajouter = (adr) => { const z = champActif; if ((z.value.toLowerCase().match(/[^\s,;<>"]+@[^\s,;<>"]+/g) || []).includes(adr)) return; z.value = (z.value.replace(/[\s,;]*$/, '') ? z.value.replace(/[\s,;]*$/, '') + ', ' : '') + adr + ', '; z.focus(); };
        const favoris = el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:center' }, el('span', { style: 'font-size:11.5px;color:#64748b' }, 'Favoris :'),
          ...FAVORIS.map((f) => el('button', { type: 'button', title: f.adresse, style: 'font:inherit;font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px;cursor:pointer;border:1px solid #c7d2fe;background:#eef2ff;color:#1e3a8a',
            onmousedown: (e) => e.preventDefault(), onclick: () => ajouter(f.adresse) }, '★ ' + f.nom)));
        const objet = champ('', 'objet du mail');
        const message = el('textarea', { rows: 10, style: 'width:100%;box-sizing:border-box;font:inherit;font-size:13px;padding:8px 9px;border:1px solid #cbd5e1;border-radius:8px;resize:vertical' });
        message.value = 'Bonjour,\n\n\n\nBien cordialement,';
        if (brouillon) { aIn.value = brouillon.a || ''; ccIn.value = brouillon.cc || ''; cciIn.value = brouillon.cci || ''; objet.value = brouillon.objet || ''; if (brouillon.message) message.value = brouillon.message; }
        const joints = joindreFichiers();
        const sig = el('div', {});
        const dessinerSig = () => {
          const z = exps.find((y) => y.adresse === de.value) || {}; const coul = STES[z.societe] || '#56608a';
          const site = String(z.site || '').replace(/^https?:\/\//, '');
          sig.replaceChildren(el('div', { style: 'display:flex;align-items:center;gap:12px;padding:10px 12px;border:1px dashed #cbd5e1;border-radius:10px;background:#f8fafc' },
            (() => {
              const badge = el('span', { style: 'font-size:11px;font-weight:700;color:#fff;border-radius:5px;padding:3px 8px;background:' + coul }, z.societe || '—');
              const u = logoSig(z); if (!u) return badge;
              // Logo comme dans le mail reçu ; badge si l'image ne se charge pas.
              const img = el('img', { src: u, alt: z.nom || z.societe || '', style: 'height:56px;width:auto;max-width:170px;display:block' });
              img.onerror = () => img.replaceWith(badge);
              return img;
            })(),
            el('div', { style: 'border-left:2px solid #d8dee8;padding-left:12px;line-height:1.5;font-size:12.5px;color:#334155' },
              el('b', { style: 'color:#111a66;font-size:13px' }, z.nom || z.adresse || ''), z.telephone ? el('div', {}, 'Tél. ' + z.telephone) : '', el('div', { style: 'color:#1d4ed8' }, z.adresse || ''), site ? el('div', { style: 'color:#1d4ed8' }, site) : ''),
            el('span', { style: 'margin-left:auto;font-size:11.5px;color:#64748b;max-width:220px;text-align:right' }, 'Signature ajoutée sous votre texte')));
        };
        de.addEventListener('change', () => { dessinerSig(); try { localStorage.setItem('ext-ulyss-mail-nouveau-de', de.value); } catch (e) { /* */ } });
        dessinerSig();
        /* Mettre le mail dans Ulyss (15/12/2026, 16 h 25, Guillaume : « intégrer également l'outil d'envoi en échange client…
           dans le cas où on souhaiterait que ce mail soit rattaché à la chronologie d'un dossier »). Même bloc que Répondre : type
           Échange client / SAV, numéro vérifié ou recherche par nom, « Où mettre » (nouvel échange ou existant). Décoché d'office.
           Les dossiers de l'adresse saisie en « À » sont proposés. Destination vérifiée AVANT l'envoi. */
        const pseudo = { id: 'nouveau-' + Date.now() };
        const destN = destinationUlyss(pseudo, {}, {}, { sansRecherche: true, sujet: () => objet.value });
        objet.addEventListener('input', () => destN.rafraichirSujet());
        const verserN = el('input', { type: 'checkbox' });
        verserN.onchange = () => { destN.noeud.style.display = verserN.checked ? 'grid' : 'none'; if (verserN.checked) proposerDossiers(); };
        destN.noeud.style.display = 'none';
        let dejaCherche = '';
        const proposerDossiers = () => {
          const adr = ((aIn.value.match(/[^\s,;<>"]+@[^\s,;<>"]+\.[a-z]{2,}/gi) || [])[0] || '').toLowerCase();
          if (!verserN.checked || !adr || adr === dejaCherche) return;
          dejaCherche = adr;
          dossiersDuClient(adr, '', '').then((l) => destN.proposer(l.map((r) => Object.assign({ ste: ({ F: 'FRA', L: 'LDL', B: 'BD' })[(String(r.ref).match(/^DGT[CD]([FLB])/i) || [])[1]] || '' }, r)), l.length + ' dossier' + (l.length > 1 ? 's' : '') + ' pour ' + adr + (l.length > 1 ? ' : choisissez le bon.' : ' :'))).catch(() => {});
        };
        aIn.addEventListener('blur', () => setTimeout(proposerDossiers, 200));
        aIn.addEventListener('change', () => setTimeout(proposerDossiers, 200));
        const blocUlyss = el('div', { style: 'display:grid;gap:8px;padding:10px 12px;border:1px solid #c7d2fe;border-radius:10px;background:#f8faff' },
          el('label', { style: 'display:flex;gap:8px;align-items:center;cursor:pointer;font-weight:700' }, verserN, 'Mettre ce mail dans Ulyss (échange client ou SAV)'), destN.noeud);
        const info = el('div', { style: 'font-size:12.5px;min-height:18px' });
        const ligne = (lib, ...c) => el('div', { style: 'display:grid;grid-template-columns:92px 1fr;gap:10px;align-items:center;margin:7px 0' }, el('span', { style: 'font-size:12.5px;font-weight:600;color:#475569' }, lib), el('div', { style: 'min-width:0' }, ...c));
        const envoyer = el('button', { type: 'button', style: 'font:inherit;font-size:13.5px;font-weight:700;padding:9px 20px;border-radius:10px;border:0;cursor:pointer;background:#111a66;color:#fff' }, 'Envoyer');
        let pastilleN = null, hoteN = null, reduit = false;
        const otterPastilleN = () => { if (pastilleN) { pastilleN.remove(); pastilleN = null; } };
        const brouillonN = () => ({ de: de.value, a: aIn.value, cc: ccIn.value, cci: cciIn.value, objet: objet.value, message: message.value, pj: joints.fichiers().length, quand: Date.now() });
        const fermer = () => { fond.remove(); otterPastilleN(); if (hoteN) hoteN.remove(); document.removeEventListener('keydown', touches, true); nouveauVivant = null; window.__extUlyssNouveauReduit.ecrire(null); const sec = document.getElementById('ext-ulyss-nouveau-secours'); if (sec) sec.remove(); };
        const restaurer = () => {
          if (!reduit) return; reduit = false; otterPastilleN();
          fond.style.display = 'flex'; document.addEventListener('keydown', touches, true);
          window.__extUlyssNouveauReduit.ecrire(null); const sec = document.getElementById('ext-ulyss-nouveau-secours'); if (sec) sec.remove();
        };
        const reduire = () => {
          if (reduit) return; reduit = true; ouvrirDe(false);
          if (!hoteN || !hoteN.isConnected) {
            hoteN = document.createElement('div'); hoteN.id = 'ext-ulyss-nouveau-flottant';
            hoteN.attachShadow({ mode: 'open' }).append(el('style', {}, CSS_ECRAN));
            document.documentElement.appendChild(hoteN);
          }
          if (fond.getRootNode() !== hoteN.shadowRoot) hoteN.shadowRoot.appendChild(fond);
          fond.style.display = 'none'; document.removeEventListener('keydown', touches, true);
          otterPastilleN();
          let arme = false;
          const croix = el('button', { type: 'button', title: 'Fermer ce mail (rien n\'est envoyé, ce qui a été saisi sera perdu)', style: 'border:0;background:rgba(255,255,255,.16);color:#fff;border-radius:8px;cursor:pointer;padding:3px 9px;font:inherit;font-size:12px;white-space:nowrap',
            onclick: (e) => { e.stopPropagation(); if (!arme) { arme = true; croix.textContent = 'Fermer sans garder ?'; croix.style.background = '#b91c1c'; setTimeout(() => { arme = false; croix.textContent = '✕'; croix.style.background = 'rgba(255,255,255,.16)'; }, 4000); return; } fermer(); } }, '✕');
          pastilleN = el('div', { title: 'Rouvrir le nouveau mail', style: 'position:fixed;right:18px;bottom:' + (pastilleMailPresente() ? 82 : 18) + 'px;z-index:2147483000;display:flex;align-items:center;gap:9px;max-width:440px;background:#111a66;color:#fff;border-radius:14px;padding:10px 12px;box-shadow:0 10px 30px rgba(15,23,42,.35);font-family:Manrope,system-ui,-apple-system,\'Segoe UI\',Arial,sans-serif;cursor:pointer',
            onclick: () => restaurer() },
            el('span', { style: 'font-size:16px' }, '✎'),
            el('span', { style: 'min-width:0;display:flex;flex-direction:column' },
              el('span', { style: 'font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, objet.value.trim() || 'Nouveau mail (sans objet)'),
              el('span', { style: 'font-size:11.5px;opacity:.75' }, 'Nouveau mail réduit — ' + de.value)),
            croix);
          hoteN.shadowRoot.appendChild(pastilleN);
          window.__extUlyssNouveauReduit.ecrire(brouillonN());
        };
        nouveauVivant = { restaurer };
        const touches = (e) => { if (e.key === 'Escape' && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.composedPath()[0] || {}).tagName || '')) { e.preventDefault(); e.stopPropagation(); fermer(); } };
        const boite = el('div', { onclick: (e) => { e.stopPropagation(); ouvrirDe(false); }, style: 'width:min(860px,94vw);max-height:92vh;overflow:auto;background:#fff;border-radius:14px;box-shadow:0 24px 60px rgba(15,23,42,.35);font-family:Manrope,system-ui,-apple-system,\'Segoe UI\',Arial,sans-serif;font-size:14px;color:#0f172a' },
          el('div', { style: 'display:flex;align-items:center;gap:10px;padding:14px 22px 10px;border-bottom:1px solid #e2e8f0' },
            el('span', { style: 'font-size:17px' }, '✎'), el('div', { style: 'flex:1;font-size:16px;font-weight:700' }, 'Nouveau mail'),
            el('button', { type: 'button', class: 'btn', title: 'Réduire : le mail reste prêt dans un bouton en bas à droite, vous pouvez naviguer dans Ulyss', style: 'font-size:16px;line-height:1;padding:4px 10px', onclick: reduire }, '—'),
            el('button', { type: 'button', class: 'btn', title: 'Fermer (Échap) — rien n\'est envoyé', style: 'font-size:16px;line-height:1;padding:4px 10px', onclick: fermer }, '✕')),
          el('div', { style: 'padding:10px 22px 18px' },
            ligne('De', choixDe), ligne('', favoris), ligne('À', completer(aIn)), ligne('Cc', completer(ccIn)), ligne('Cci', completer(cciIn)), ligne('Objet', objet),
            ligne('Message', message), ligne('Pièces jointes', joints.noeud), ligne('Signature', sig), ligne('Après l\'envoi', blocUlyss),
            el('div', { style: 'display:flex;align-items:center;gap:12px;margin-top:12px' }, envoyer, el('button', { type: 'button', class: 'btn', onclick: fermer }, 'Annuler'), info)));
        const fond = el('div', { style: 'position:fixed;inset:0;z-index:2147483001;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center', onclick: () => {} }, boite);
        envoyer.onclick = async () => {
          const adrs = (v) => (v.match(/[^\s,;<>"]+@[^\s,;<>"]+\.[a-z]{2,}/gi) || []);
          if (!adrs(aIn.value).length) { info.style.color = '#b91c1c'; info.textContent = 'Indiquez au moins un destinataire (À).'; return; }
          if (!objet.value.trim()) { info.style.color = '#b91c1c'; info.textContent = 'L\'objet est obligatoire.'; return; }
          if (!message.value.trim()) { info.style.color = '#b91c1c'; info.textContent = 'Le message est vide.'; return; }
          if (joints.poids() > PJ_MAX) { info.style.color = '#b91c1c'; info.textContent = 'Pièces jointes trop lourdes : ' + mo(joints.poids()) + ' (9 Mo au plus en tout).'; return; }
          let dest = null;
          if (verserN.checked) { try { dest = await destN.valider(); } catch (e) { info.style.color = '#b91c1c'; info.textContent = '✖ ' + e.message.replace(/^./, (c) => c.toUpperCase()) + ' (ou décochez « Mettre ce mail dans Ulyss »).'; return; } }
          envoyer.disabled = true; envoyer.textContent = 'Envoi…'; info.style.color = '#475569'; info.textContent = 'Envoi depuis ' + de.value + '…';
          let r;
          try { r = await serveurMails({ action: 'envoyer', mode: 'nouveau', boite: de.value, a: aIn.value, cc: ccIn.value, cci: cciIn.value, objet: objet.value, texte: message.value, fichiers: await joints.pourEnvoi() }); }
          catch (e) { envoyer.disabled = false; envoyer.textContent = 'Envoyer'; info.style.color = '#b91c1c'; info.textContent = '✖ Non envoyé : ' + (/Mail inconnu/.test(e.message) ? 'le serveur n\'a pas encore la mise à jour « Nouveau mail » (paquet à déposer).' : e.message); return; }
          // Rien n'est annoncé sans l'accusé du serveur (identifiant Brevo ou destinataires relus).
          if (!r || !r.envoi || !(r.envoi.a || []).length) { envoyer.disabled = false; envoyer.textContent = 'Envoyer'; info.style.color = '#b91c1c'; info.textContent = '✖ Le serveur n\'a pas confirmé l\'envoi : vérifiez dans la boîte avant de réessayer.'; return; }
          chargerAnnuaire(true);
          const resumeN = '✉ Mail envoyé depuis ' + de.value + ' à ' + r.envoi.a.join(', ');
          let urlU = '', alerteU = '', termineU = false;
          if (dest) {
            const zSte = (exps.find((y) => y.adresse === de.value) || {}).societe || '';
            const temoin = 'Mail envoyé le ' + new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' });
            const texteU = messageUlyss([
              { titre: '', lignes: [temoin, 'De : ' + de.value + (zSte ? ' (' + zSte + ')' : ''), 'À : ' + r.envoi.a.join(', ') + (r.envoi.cc && r.envoi.cc.length ? ' · Cc : ' + r.envoi.cc.join(', ') : '') + (r.envoi.cci && r.envoi.cci.length ? ' · Cci : ' + r.envoi.cci.join(', ') : ''), 'Objet : ' + objet.value]
                .concat(r.envoi.pieces && r.envoi.pieces.length ? ['Pièces jointes : ' + r.envoi.pieces.join(', ')] : []) },
              { titre: 'Message', lignes: String(message.value).replace(/\r/g, '').split('\n').map((z) => z.trimEnd()) },
            ]);
            try {
              if (dest.existant) {
                info.textContent = 'Mail envoyé. Ajout à l\'échange dans Ulyss…';
                await ajouterMessage(dest.existant.url, texteU, temoin, joints.fichiers());   // relu : lève une erreur si Ulyss n'a rien enregistré
                urlU = dest.existant.url;
              } else {
                info.textContent = 'Mail envoyé. Création de l\'échange dans Ulyss…';
                const res = await creerDemande(dest.dossier.id, dest.chemin, dest.sujet, dest.collab.ok, texteU, null, (t) => { info.textContent = 'Mail envoyé. ' + t; }, null, false, joints.fichiers());
                if (!res.sujetOk) throw new Error('échange créé mais sujet non retrouvé à la relecture — à vérifier');
                if (!res.docOk) alerteU = 'pièces jointes retrouvées dans Ulyss : ' + res.nbDocs + ' sur ' + res.attendus + ((res.manques || []).length ? ' — refusées : ' + res.manques.join(' ; ') : '');
                urlU = res.url;
              }
              // Suivi et « Terminé » : mêmes règles que « Verser » et « Répondre ».
              if (dest.collab.ko.length) alerteU = (alerteU ? alerteU + ' · ' : '') + 'pas mis en suivi (absent de la liste Ulyss) : ' + dest.collab.ko.join(', ');
              if (dest.termine) {
                info.textContent = 'Mail envoyé. Passage de l\'échange en « Terminé »…';
                let ok = false; try { ok = await passerTermine(dest.dossier.id, 'communication_requests', urlU.split('/').pop()); } catch (e) { ok = false; }
                if (ok) termineU = true; else alerteU = (alerteU ? alerteU + ' · ' : '') + 'échange pas passé en « Terminé » (à faire à la main)';
              }
            } catch (e) { alerteU = '⚠ rien n\'est confirmé dans Ulyss : ' + e.message + ' — à ajouter à la main dans ' + dest.dossier.ref; }
          }
          fermer();
          if (dest) { terminer(resumeN + (urlU ? ', versé dans Ulyss (' + dest.dossier.ref + ')' + (termineU ? ', échange passé en « Terminé »' : '') : '') + (alerteU ? ' · ' + alerteU : '') + (r.envoi.copie ? '' : ' · pas de copie dans « Envoyés »'), urlU, alerteU || !r.envoi.copie ? 'av' : 'ok', true); return; }
          terminer('✉ Mail envoyé depuis ' + de.value + ' à ' + r.envoi.a.join(', ') + (r.envoi.cc && r.envoi.cc.length ? ' (Cc ' + r.envoi.cc.join(', ') + ')' : '') + (r.envoi.copie ? ' · copie dans « Envoyés »' : ' · pas de copie dans « Envoyés »'), '', r.envoi.copie ? 'ok' : 'av', true);
        };
        racine.appendChild(fond);
        document.addEventListener('keydown', touches, true);
        setTimeout(() => aIn.focus(), 50);
      };
      blocMails.nouveau = nouveauMail;
      const rediger = (m, x, a, mode, cible) => {
        const transfert = mode === 'transferer';
        const champ = (v, ph) => el('input', { type: 'text', value: v || '', placeholder: ph || '', style: 'width:100%;box-sizing:border-box;font:inherit;font-size:13px;padding:5px 8px;border:1px solid #cbd5e1;border-radius:7px' });
        const expediteur = adresseDe(x.de);
        // (14/12/2026, point 6) Formulaires des sites : l'expéditeur est une adresse technique (smtp@lunioncom.com, noreply…).
        // La réponse va au client : e-mail lu par l'analyse, sinon ligne « E-mail : … » du formulaire. L'adresse technique n'est
        // jamais proposée.
        const technique = (adr) => /lunioncom|no-?reply|ne-?pas-?r[eé]pondre|donotreply|wordpress|webmaster|formulaire|mailer|notification/i.test(adr || '');
        const nos = [String(x.boite || '').toLowerCase()];
        const emailClient = (() => {
          const c = (a.client && a.client.email) || '';
          if (c && !technique(c)) return c.toLowerCase();
          const e2 = (a.expediteur && a.expediteur.email) || '';
          if (e2 && !technique(e2) && !nos.includes(e2.toLowerCase())) return e2.toLowerCase();
          const t = String(x.texte || '');
          const lu = (t.match(/(?:e-?mail|courriel|adresse\s+mail)\s*[:：]?\s*([^\s<>"';,]+@[^\s<>"';,]+\.[a-z]{2,})/i) || [])[1]
            || (t.match(/[^\s<>"';,:]+@[^\s<>"';,]+\.[a-z]{2,}/gi) || []).find((z) => !technique(z) && !nos.includes(z.toLowerCase()));
          return lu ? lu.toLowerCase().replace(/[.)]+$/, '') : '';
        })();
        const versClient = technique(expediteur);
        const aIn = champ(transfert ? '' : (versClient ? emailClient : expediteur), transfert ? 'adresse du destinataire' : (versClient ? 'e-mail du client introuvable dans le formulaire : à saisir' : ''));
        const ccIn = champ('', 'facultatif — plusieurs adresses séparées par des virgules');
        const cciIn = champ('', 'copie cachée, facultatif — invisible des autres destinataires');
        // Destinataires favoris (14/12/2026, Guillaume) : un clic ajoute l'adresse au dernier champ utilisé (À par défaut).
        let champActif = aIn;
        [aIn, ccIn, cciIn].forEach((z) => z.addEventListener('focus', () => { champActif = z; }));
        const ajouterAdresse = (adr) => { const z = champActif; const deja = (z.value.toLowerCase().match(/[^\s,;<>"]+@[^\s,;<>"]+/g) || []); if (deja.includes(adr)) return; z.value = (z.value.replace(/[\s,;]*$/, '') ? z.value.replace(/[\s,;]*$/, '') + ', ' : '') + adr + ', '; z.focus(); z.dispatchEvent(new Event('change')); };
        const favoris = el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:center' },
          el('span', { style: 'font-size:11.5px;color:#64748b' }, 'Favoris :'),
          ...FAVORIS.map((f) => el('button', { type: 'button', title: f.adresse, style: 'font:inherit;font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px;cursor:pointer;border:1px solid #c7d2fe;background:#eef2ff;color:#1e3a8a',
            onmousedown: (e) => e.preventDefault(), onclick: (e) => { e.stopPropagation(); ajouterAdresse(f.adresse); } }, '★ ' + f.nom)));
        const autresCc = [...new Set(String(x.cc || '').split(/[,;]/).map(adresseDe).filter((z) => z && z !== expediteur && !technique(z) && z !== String(x.boite).toLowerCase()))];
        const tous = !transfert && autresCc.length ? el('button', { type: 'button', class: 'btn', style: 'font-size:12px;padding:2px 8px', onclick: (e) => { ccIn.value = [ccIn.value].concat(autresCc).filter(Boolean).join(', '); e.currentTarget.remove(); } }, 'Répondre à tous (+' + autresCc.length + ')') : '';
        const brut = String(x.objet || '');
        const objet = champ(transfert ? (/^(tr|fwd?)\s*:/i.test(brut) ? brut : 'TR : ' + brut) : (/^(re|rép)\s*:/i.test(brut) ? brut : 'RE : ' + brut));
        const message = el('textarea', { rows: 9, style: 'width:100%;box-sizing:border-box;font:inherit;font-size:13px;padding:6px 8px;border:1px solid #cbd5e1;border-radius:7px;resize:vertical' });
        message.value = transfert ? 'Bonjour,\n\nJe vous transfère le message ci-dessous.\n\nBien cordialement,' : 'Bonjour,\n\n\n\nBien cordialement,';
        /* Transfert entre collègues (15/12/2026, 9 h 06, Guillaume : « quand on transfère un mail et qu'il n'y a que des adresses
           présentes dans les favoris, marque simplement pour info dans le corps du message »). Le texte n'est remplacé que s'il est
           encore l'un des deux textes d'office (jamais un texte retouché à la main). */
        const TXT_TR = 'Bonjour,\n\nJe vous transfère le message ci-dessous.\n\nBien cordialement,', TXT_INFO = 'Pour info.';
        const majTransfert = () => {
          if (!transfert) return;
          const adr = [aIn, ccIn].flatMap(   // destinataires visibles (une copie cachée à soi-même ne compte pas)
(z) => (z.value.toLowerCase().match(/[^\s,;<>"]+@[^\s,;<>"]+/g) || []));
          const favs = FAVORIS.map((f) => f.adresse.toLowerCase());
          const voulu = adr.length && adr.every((z) => favs.includes(z)) ? TXT_INFO : TXT_TR;
          if ([TXT_TR, TXT_INFO].includes(message.value.trim()) && message.value.trim() !== voulu) message.value = voulu;
        };
        [aIn, ccIn, cciIn].forEach((z) => ['input', 'change', 'blur'].forEach((ev) => z.addEventListener(ev, majTransfert)));
        /* Éléments manquants (14/12/2026, Guillaume : « tu adaptes directement les réponses à ce que tu vois manquant…
           généralement les coordonnées ou les adresses ; le reste, tu ne peux pas juger »). Seuls les coordonnées (nom,
           téléphone, e-mail) et les adresses de départ / d'arrivée (rue, code postal, ville) sont contrôlées, d'après l'analyse ;
           s'il en manque, la réponse est préparée d'office, avec un lien pour repartir d'un message vide. */
        const manquants = (() => {
          // (15/12/2026, 10 h 30, Guillaume) : seulement pour un nouveau client. Un client d'échange / SAV a déjà sa fiche Ulyss
          // (le téléphone y est obligatoire) : on ne lui redemande pas ses coordonnées.
          if (transfert || !['nouveau_dossier', 'prise_rdv'].includes(a.verdict)) return [];
          const cl2 = a.client || {}, l = [];
          if (!propre(cl2.nom) && !propre(cl2.entreprise)) l.push('vos nom et prénom');
          if (!propre(cl2.telephone) && !propre(cl2.autre_telephone)) l.push('un numéro de téléphone où vous joindre');
          if (!propre(cl2.email) && !emailClient && technique(expediteur)) l.push('votre adresse e-mail');
          if (['nouveau_dossier', 'prise_rdv'].includes(a.verdict)) {
            const lieux = a.lieux || [];
            const verif = (sens, lib) => {
              const ls = lieux.filter((z) => z.sens === sens);
              if (!ls.length) { l.push('l\'adresse complète ' + lib + ' (numéro et rue, code postal, ville)'); return; }
              ls.forEach((z, i) => {
                const manque = [!propre(z.rue) ? 'numéro et rue' : '', !propre(z.code_postal) ? 'code postal' : '', !propre(z.ville) ? 'ville' : ''].filter(Boolean);
                if (manque.length) l.push((manque.length === 3 ? 'l\'adresse complète ' : 'pour l\'adresse ') + lib + (ls.length > 1 ? ' n° ' + (i + 1) : '') + (manque.length === 3 ? ' (numéro et rue, code postal, ville)' : ' : ' + manque.join(', ')));
              });
            };
            verif('departure', 'de départ'); verif('arrival', 'd\'arrivée');
          }
          return l;
        })();
        const cl3 = a.client || {};
        const civ = { 'M.': 'Monsieur', M: 'Monsieur', Mme: 'Madame', 'Mme.': 'Madame', 'Me.': '', 'M. et Mme': 'Madame, Monsieur', 'M. et Mme.': 'Madame, Monsieur' }[propre(cl3.civilite)];
        const salut = !propre(cl3.nom) ? 'Bonjour,' : /,/.test(civ || '') ? 'Bonjour ' + civ + ',' : 'Bonjour ' + (civ ? civ + ' ' : '') + propre(cl3.nom) + ',';
        /* Réponse à la question du client (15/12/2026, 10 h 30, Guillaume : « tu ne réponds pas à la question de la cliente…
           une réponse liée à sa déclaration de valeur, ou si tu ne sais pas y répondre, tu n'y réponds pas »). L'analyse propose
           « reponse » (corps seul) uniquement quand une règle connue y répond ; sinon null et le message reste vide. */
        const reponseIA = transfert ? '' : String(a.reponse || '').trim();
        const demande = manquants.length ? (reponseIA ? 'Afin de pouvoir donner suite à votre demande, pourriez-vous également nous communiquer :\n' : 'Nous vous remercions pour votre message. Afin de pouvoir y donner suite, pourriez-vous nous communiquer :\n') + manquants.map((z) => '- ' + z).join(' ;\n') + '.\n\nDès réception de ces éléments, nous reviendrons vers vous.' : '';
        const texteManquants = (reponseIA || demande) ? salut + '\n\n' + [reponseIA, demande].filter(Boolean).join('\n\n') + '\n\nBien cordialement,' : '';
        if (texteManquants) message.value = texteManquants;
        const ste = { FRA: 'Fraisseix Déménagements', LDL: 'Les Déménageurs Limousins', BD: 'Bardon Déménagements' }[m.societe] || m.societe || '';
        // Pièces du mail d'origine (transfert) : toutes cochées, sauf les images intégrées au corps (logos de signature).
        let pieces = [];
        const cases = new Map();
        const zonePj = el('div', { style: 'font-size:12.5px;padding-top:5px' }, transfert ? el('span', { style: 'color:#64748b' }, 'Lecture des pièces jointes…') : el('span', { style: 'color:#64748b' }, 'Pièces du mail reçu : aucune (une réponse ne les renvoie pas).'));
        const joints = joindreFichiers();
        if (transfert) serveurMails({ action: 'pieces', id: m.id }).then((r) => {
          pieces = r.pieces || [];
          if (!pieces.length) { zonePj.replaceChildren(el('span', { style: 'color:#64748b' }, 'Aucune pièce jointe dans ce mail.')); return; }
          zonePj.replaceChildren(...pieces.map((p) => {
            const c = el('input', { type: 'checkbox' }); c.checked = true; cases.set(p.n, c);   // (14/12) transfert : tout coché
            const ko = (p.taille / 1024 > 1024 ? (p.taille / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(p.taille / 1024)) + ' ko');
            return el('label', { style: 'display:flex;gap:6px;align-items:center;margin:1px 0' }, c, '📎 ' + p.nom + ' · ' + ko, estDecor(p) ? el('span', { style: 'color:#64748b;font-size:11.5px' }, '— image intégrée au mail (logo, signature…)') : '');
          }));
        }).catch((e) => zonePj.replaceChildren(el('span', { style: 'color:#b91c1c' }, 'Pièces jointes illisibles : ' + e.message)));
        // Après l'envoi
        // Versement de la réponse dans Ulyss (Guillaume, 18 h 58 : « cocher quelque chose pour mettre cela dans un échange client ») :
        // ajoutée au fil de l'échange déjà créé pour la conversation, sinon nouvel échange dans le dossier connu ou saisi ici.
        const exist = echangeDuFil(m, x);
        const dosFil = dossierDuFil(m);
        let ref = (exist && exist.ref) || (x.dossier && x.dossier.ref) || (dosFil && dosFil.ref) || a.reference_dossier || '';
        const demandeExistante = exist ? [exist.url, exist.contrat, exist.sav ? 'after_sales_requests' : 'communication_requests'] : [];
        // (15/12/2026, 9 h 16, Guillaume) : mail classé « Sans dossier » (ou démarchage) → case non cochée d'office, sauf si la
        // conversation a déjà un échange dans Ulyss.
        const verserCase = el('input', { type: 'checkbox' }); verserCase.checked = !!exist || !['sans_dossier', 'demarchage'].includes(a.verdict);
        const traiterCase = el('input', { type: 'checkbox' }); traiterCase.checked = x.suivi !== 'traite';
        const destU = destinationUlyss(m, x, a, { exist: exist ? Object.assign({}, exist, { ref: exist.ref || ref }) : null });
        const optVerser = el('div', { style: 'display:grid;gap:7px;padding:9px 11px;border-radius:10px;border:1px solid #c7d2fe;background:#eef2ff;font-size:12.5px;color:#1e1b4b' },
          el('label', { style: 'display:flex;gap:8px;align-items:center;cursor:pointer;font-weight:700' }, verserCase, 'Mettre ' + (transfert ? 'ce transfert' : 'cette réponse') + ' dans Ulyss (échange client ou SAV)'),
          destU.noeud);
        verserCase.onchange = () => { destU.noeud.style.display = verserCase.checked ? 'grid' : 'none'; };
        verserCase.onchange();
        const optTraiter = x.suivi !== 'traite' ? el('label', { style: 'display:flex;gap:6px;align-items:center;font-size:12.5px' }, traiterCase, 'Marquer le mail « traité » et le ranger dans « Traités Ulyss »') : '';
        const retour = el('div', { style: 'font-size:12.5px;margin-top:6px' });
        const envoyer = el('button', { type: 'button', class: 'btn', style: 'background:#111a66;color:#fff;border-color:#111a66' }, transfert ? 'Transférer' : 'Envoyer la réponse');
        const annuler = el('button', { type: 'button', class: 'btn', onclick: () => { panneau.remove(); boutonsRedaction(cible.parentElement || cible, false); } }, 'Annuler');
        let arme = false;
        envoyer.onclick = async () => {
          const dest = aIn.value.split(/[,;\s]+/).filter((z) => /@/.test(z));
          if (!dest.length) { retour.textContent = 'Indiquez au moins un destinataire.'; retour.style.color = '#b91c1c'; return; }
          if (!propre(message.value)) { retour.textContent = 'Le message est vide.'; retour.style.color = '#b91c1c'; return; }
          const choisies = pieces.filter((p) => cases.get(p.n) && cases.get(p.n).checked).map((p) => p.n);
          const poidsOrig = pieces.filter((p) => choisies.includes(p.n)).reduce((t, p) => t + (p.taille || 0), 0);
          if (joints.poids() + poidsOrig > PJ_MAX) { retour.textContent = '✖ Pièces jointes trop lourdes : ' + mo(joints.poids() + poidsOrig) + ' (9 Mo au plus en tout). Retirez un fichier.'; retour.style.color = '#b91c1c'; return; }
          const nbPj = choisies.length + joints.fichiers().length;
          if (!arme) {
            // La destination Ulyss est vérifiée AVANT l'envoi du mail (plus de « mail parti mais pas versé » faute de dossier).
            if (verserCase.checked) { try { await destU.valider(); } catch (e) { retour.textContent = '✖ ' + e.message.replace(/^./, (c) => c.toUpperCase()) + ' (ou décochez « Mettre … dans Ulyss »).'; retour.style.color = '#b91c1c'; return; } }
            arme = true; envoyer.style.background = envoyer.style.borderColor = '#b45309';
            envoyer.textContent = 'Confirmer l\'envoi à ' + dest.join(', ') + (nbPj ? ' (' + nbPj + ' pièce' + (nbPj > 1 ? 's' : '') + ')' : '');
            retour.style.color = '#64748b'; retour.textContent = 'Le mail partira de ' + x.boite + ' au nom de ' + ste + '. Cliquez à nouveau pour confirmer.';
            return;
          }
          arme = false; envoyer.disabled = true; envoyer.textContent = 'Envoi…'; retour.style.color = '#64748b'; retour.textContent = 'Envoi du mail…';
          let r;
          try {
            r = await serveurMails({ action: 'envoyer', id: m.id, mode, a: aIn.value, cc: ccIn.value, cci: cciIn.value, objet: objet.value, texte: message.value, pieces: choisies, fichiers: await joints.pourEnvoi(), traiter: traiterCase.checked && x.suivi !== 'traite' });
          } catch (e) {
            retour.textContent = '✖ Mail non envoyé : ' + e.message; retour.style.color = '#b91c1c';
            envoyer.disabled = false; envoyer.textContent = transfert ? 'Transférer' : 'Envoyer la réponse'; envoyer.style.background = envoyer.style.borderColor = '#111a66';
            return;
          }
          Object.assign(m, r.mail);
          chargerAnnuaire(true);
          const ev = r.envoi || {};
          const bilan = ['✔ ' + (transfert ? 'Transféré' : 'Réponse envoyée') + ' à ' + ev.a.concat(ev.cc || []).join(', ') + (ev.cci && ev.cci.length ? ' (+ ' + ev.cci.length + ' en Cci)' : '') + (ev.pieces && ev.pieces.length ? ' avec ' + ev.pieces.length + ' pièce(s)' : ''),
            ev.copie ? 'copie dans « ' + ev.copie.replace(/^INBOX[./]/, '') + ' »' : '⚠ copie dans « Envoyés » non déposée',
            ev.fil === false ? '⚠ Brevo a refusé les en-têtes de fil : la réponse arrivera comme un nouveau fil chez le client' : '',
            r.mail.suivi === 'traite' ? 'mail marqué traité' + (r.mail.rangement === 'fait' ? ' et rangé' : r.mail.rangement === 'a_faire' ? ' (rangement au prochain relevé)' : '') : ''].filter(Boolean);
          retour.replaceChildren(el('div', { style: 'color:#166534;font-weight:600' }, bilan.join(' · ')));
          envoyer.textContent = 'Envoyé';
          const alertes = bilan.filter((z) => /^⚠/.test(z));
          let resume = (transfert ? '✔ Transféré à ' : '✔ Réponse envoyée à ') + ev.a.concat(ev.cc || []).join(', ') + (ev.cci && ev.cci.length ? ' (+ ' + ev.cci.length + ' en Cci)' : '') + (r.mail.suivi === 'traite' ? ' — mail passé en « Traité »' : '');
          if (!verserCase.checked) { if (r.mail.suivi === 'traite') await traiterFil(m); await terminer(resume + (alertes.length ? ' · ' + alertes.join(' · ') : ''), '', alertes.length ? 'av' : ''); return; }
          const ligneU = el('div', { style: 'color:#64748b' }, 'Versement dans Ulyss…');
          retour.appendChild(ligneU);
          try {
            const quand = new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' });
            const temoin = (transfert ? 'Transfert envoyé le ' : 'Réponse envoyée le ') + quand;
            const texteU = messageUlyss([
              { titre: '', lignes: [temoin, 'De : ' + x.boite + ' (' + ste + ')', 'À : ' + ev.a.join(', ') + (ev.cc && ev.cc.length ? ' · Cc : ' + ev.cc.join(', ') : '') + (ev.cci && ev.cci.length ? ' · Cci : ' + ev.cci.join(', ') : ''), 'Objet : ' + objet.value]
                .concat(ev.pieces && ev.pieces.length ? ['Pièces jointes : ' + ev.pieces.join(', ')] : []) },
              { titre: 'Message', lignes: String(message.value).replace(/\r/g, '').split('\n').map((z) => z.trimEnd()) },
            ]);
            let url;
            const d = await destU.valider(); ref = d.dossier.ref;
            /* (15/12/2026, 9 h 36, Guillaume) : « il faudrait que l'échange client se crée d'abord avec le mail du client et que ma
               réponse vienne comme si on ajoutait un message, qu'on puisse bien voir l'historique de l'échange ». Nouvel échange →
               créé avec le mail du client (résumé, mail d'origine, .eml, pièces), puis la réponse en message suivant. Échange existant
               qui ne contient pas encore ce mail → le mail du client y est ajouté d'abord. */
            const etapeU = (t) => { ligneU.textContent = t; };
            const urlDe = (u) => String(u || '').replace(location.origin, '');
            // Ce mail est-il déjà dans l'échange ? Son champ « échange » ou son journal (« … versé … (https://…/communication_requests/n) »).
            const mailDejaDedans = d.existant && (urlDe(x.echange || m.echange) === urlDe(d.existant.url) || String((x.note || '') + ' ' + (m.note || '')).indexOf(urlDe(d.existant.url)) >= 0);
            if (d.existant) {
              url = d.existant.url;
              if (!mailDejaDedans) {
                etapeU('Ajout du mail du client à l\'échange…');
                const pj = await piecesPourUlyss(m.id);
                const temoinMail = 'Mail du client reçu le ' + (() => { const t = new Date(x.recu || m.recu); return isNaN(t) ? '' : t.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }); })() + ' — versé le ' + new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' });
                const fichiers = await fichiersDuMail(m.id, pj, etapeU, true);
                const rub = await rubriquePieces(m.id, pj, etapeU) + noteEmlLourd(x.boite);
                await ajouterMessage(url, temoinMail + '\n' + corpsDuMail(m, x, a) + rub, temoinMail, fichiers, etapeU);
              }
              if (await verserNote(url, x).catch(() => false)) await serveurMails({ action: 'suivre', id: m.id, suivi: m.suivi, note_bureau_versee: 1 }).then((z) => { Object.assign(m, z.mail); Object.assign(x, z.mail); }).catch(() => {});
              etapeU('Ajout de ' + (transfert ? 'votre transfert' : 'votre réponse') + '…');
              await ajouterMessage(url, texteU, temoin, joints.fichiers());
            } else {
              etapeU('Création de l\'échange avec le mail du client…');
              const res = await creerDemande(d.dossier.id, d.chemin, d.sujet, d.collab.ok, corpsDuMail(m, x, a), m.id, etapeU, await piecesPourUlyss(m.id), true);
              if (!res.sujetOk) throw new Error('échange créé mais sujet non retrouvé à la relecture — à vérifier');
              url = res.url;
              if (await verserNote(url, x).catch(() => false)) await serveurMails({ action: 'suivre', id: m.id, suivi: m.suivi, note_bureau_versee: 1 }).then((z) => { Object.assign(m, z.mail); Object.assign(x, z.mail); }).catch(() => {});
              etapeU('Ajout de ' + (transfert ? 'votre transfert' : 'votre réponse') + '…');
              await ajouterMessage(url, texteU, temoin, joints.fichiers());
            }
            // Suivi et « Terminé » (15/12/2026, 16 h 37) : mêmes règles que « Verser ».
            if (d.collab.ko.length) alertes.push('pas mis en suivi (absent de la liste Ulyss) : ' + d.collab.ko.join(', '));
            if (d.termine) {
              etapeU('Passage de l\'échange en « Terminé »…');
              let ok = false; try { ok = await passerTermine(d.dossier.id, 'communication_requests', url.split('/').pop()); } catch (e) { ok = false; }
              if (ok) resume += ', échange passé en « Terminé »'; else alertes.push('échange pas passé en « Terminé » (à faire à la main)');
            }
            ligneU.replaceChildren(el('span', { style: 'color:#166534;font-weight:600' }, '✔ Versé dans Ulyss (' + ref + ') — '), el('a', { href: url, target: '_blank', style: 'color:#1d4ed8' }, 'ouvrir'));
            await serveurMails({ action: 'suivre', id: m.id, suivi: m.suivi, echange: url.replace(location.origin, ''), note: (x.note ? x.note + ' · ' : '') + temoin + ', versé dans Ulyss (' + location.origin + url + ')' }).then((z) => Object.assign(m, z.mail)).catch(() => {});
            if (m.suivi === 'traite') await traiterFil(m);
            await terminer(resume + ', versé dans Ulyss (' + ref + ')' + (alertes.length ? ' · ' + alertes.join(' · ') : ''), url, alertes.length ? 'av' : '');
          } catch (e) {
            ligneU.textContent = '⚠ Le mail est bien parti, mais rien n\'est confirmé dans Ulyss : ' + e.message + '. Ajoutez-le à la main dans ' + ref + '.'; ligneU.style.color = '#b45309';
          }
        };
        const ligneF = (lib, ...enfants) => el('div', { style: 'display:grid;grid-template-columns:110px minmax(0,1fr);gap:8px;align-items:start;margin:6px 0' }, el('div', { style: 'font-size:12.5px;font-weight:600;color:#334155;padding-top:6px' }, lib), el('div', {}, ...enfants));
        const panneau = el('div', { style: 'margin-top:10px;padding:10px 12px;border:1px solid #c7d2fe;border-radius:10px;background:#f8faff' },
          el('div', { style: 'font-size:13px;font-weight:700;color:#111a66;margin-bottom:4px' }, (transfert ? 'Transférer' : 'Répondre') + ' — depuis ' + x.boite + ' (' + ste + ')'),
          ligneF('', favoris), ligneF('À', completer(aIn), !transfert && versClient ? el('div', { style: 'font-size:11.5px;color:#0369a1;margin-top:3px' }, 'Formulaire du site : la réponse part au client' + (emailClient ? '' : ' — son adresse n\'a pas été trouvée, saisissez-la') + ' (pas à ' + expediteur + ').') : ''), ligneF('Cc', el('div', { style: 'display:flex;gap:6px;align-items:center' }, completer(ccIn), tous)), ligneF('Cci', completer(cciIn)), ligneF('Objet', objet), ligneF('Message', texteManquants ? el('div', { style: 'font-size:12px;color:#1e3a8a;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:6px 10px;margin-bottom:5px' },
              'Réponse préparée' + (reponseIA ? ' à la question du client' : '') + (manquants.length ? (reponseIA ? ' + ' : ' : ') + 'il manque ' + manquants.length + ' élément' + (manquants.length > 1 ? 's' : '') + ' (coordonnées ou adresses)' : '') + ' — relisez avant d\'envoyer. ',
              el('a', { href: '#', style: 'color:#1d4ed8', onclick: (e) => { e.preventDefault(); message.value = 'Bonjour,\n\n\n\nBien cordialement,'; message.focus(); message.setSelectionRange(9, 9); e.currentTarget.parentElement.remove(); } }, 'Repartir d\'un message vide')) : '', message,
            el('div', { style: 'font-size:11.5px;color:#64748b;margin-top:3px' }, 'Ajoutés automatiquement sous votre texte : signature ' + ste + ' (logo, téléphone, adresse) puis le message d\'origine ' + (transfert ? 'transféré' : 'cité') + '.')),
          ligneF('Pièces jointes', el('div', { style: 'display:grid;gap:6px' }, zonePj, joints.noeud)), ligneF('Après l\'envoi', el('div', { style: 'padding-top:4px;display:grid;gap:3px' }, optVerser, optTraiter)),
          el('div', { style: 'display:flex;gap:6px;margin-top:8px' }, envoyer, annuler), retour);
        cible.appendChild(panneau);
        chargerAnnuaire();
        (transfert ? aIn : message).focus();
        if (!transfert && !texteManquants) message.setSelectionRange(9, 9);
      };
      /* Pièces jointes visibles et ouvrables dans la fiche du mail (11/12/2026, 17 h 58, Guillaume : « il faudrait vraiment
         qu'on reçoive les pièces jointes dans cet outil »). Liste relue dans le .eml conservé (action « pieces ») : elle profite
         des corrections d'analyse même pour un mail relevé avant. Clic : PDF, images et texte s'ouvrent dans un onglet, le reste
         se télécharge. Les images du corps (logos de signature) sont repliées à part. */
      /* Aperçu des pièces jointes dans la fenêtre du mail (11/12/2026, 18 h 16, Guillaume : « un aperçu très visible… qu'on
         puisse lire le contenu du document sans avoir à l'ouvrir en pleine page »). Une carte par pièce : PDF lisible dans la
         carte (lecteur de Chrome), image affichée, texte affiché ; Word, Excel et autres : carte reconnaissable + Télécharger. */
      const genrePiece = (p) => {
        const n = String(p.nom || '').toLowerCase(), t = String(p.type || '').toLowerCase();
        if (/pdf/.test(t) || /\.pdf$/.test(n)) return { lib: 'PDF', c: '#dc2626', f: '#fef2f2', vue: 'pdf' };
        if (/^image\/(png|jpe?g|gif|webp)/.test(t) || /\.(png|jpe?g|gif|webp)$/.test(n)) return { lib: (n.match(/\.(\w+)$/) || [, 'IMG'])[1].toUpperCase(), c: '#7c3aed', f: '#f5f3ff', vue: 'image' };
        if (/heic/.test(t + n)) return { lib: 'HEIC', c: '#7c3aed', f: '#f5f3ff', vue: '' };
        if (/word|\.docx?$/.test(t + ' ' + n)) return { lib: 'WORD', c: '#2563eb', f: '#eff6ff', vue: '' };
        if (/excel|spreadsheet|\.xlsx?$|\.csv$/.test(t + ' ' + n)) return { lib: 'EXCEL', c: '#16a34a', f: '#f0fdf4', vue: '' };
        if (/^text\/plain/.test(t) || /\.txt$/.test(n)) return { lib: 'TXT', c: '#475569', f: '#f8fafc', vue: 'texte' };
        if (/calendar|\.ics$/.test(t + ' ' + n)) return { lib: 'AGENDA', c: '#0891b2', f: '#ecfeff', vue: 'texte' };
        return { lib: ((n.match(/\.(\w{1,5})$/) || [, 'FICHIER'])[1]).toUpperCase(), c: '#475569', f: '#f8fafc', vue: '' };
      };
      const lirePiece = async (m, p) => {
        const r = await serveurMails({ action: 'piece', id: m.id, n: p.n });
        const bin = atob(r.base64); const oct = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) oct[i] = bin.charCodeAt(i);
        const type = /pdf/i.test(genrePiece(p).lib) ? 'application/pdf' : (r.type || p.type || 'application/octet-stream');
        return { oct, type, url: URL.createObjectURL(new Blob([oct], { type })), nom: r.nom || p.nom };
      };
      /* Note du bureau (14/12/2026, 18 h 11, Guillaume : « ajouter une note, bien visible, quand on ouvre un mail, qu'il soit traité ou
         en attente, et que cette information, si on a versé un échange client, vienne également se mettre dans l'échange client »).
         Gardée sur le serveur (note_bureau, auteur, date) ; l'enregistrer ne change pas le suivi du mail. Si le mail a été versé
         (x.echange), la note est ajoutée en message à l'échange Ulyss puis relue ; sinon elle partira avec le versement. */
      const blocNote = (m, x) => {
        const zone = el('div');
        const date = (t) => t ? new Date(t * 1000).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '';
        const maj = (r) => { if (r && r.mail) { Object.assign(x, r.mail); ['note_bureau', 'note_bureau_le', 'note_bureau_par', 'note_bureau_versee'].forEach((k) => { m[k] = r.mail[k]; }); } };
        const reporter = async () => {
          await ajouterMessage(x.echange, x.note_bureau, propre(x.note_bureau).slice(0, 80), []);   // texte seul (15/12/2026)
          maj(await serveurMails({ action: 'suivre', id: m.id, suivi: x.suivi, note_bureau_versee: 1 }));
        };
        const bouton = (t, f, fort) => el('button', { type: 'button', style: 'font:inherit;font-size:12px;font-weight:700;padding:4px 11px;border-radius:7px;cursor:pointer;border:1px solid ' + (fort ? '#854d0e;background:#854d0e;color:#fff' : '#d6b85a;background:#fff;color:#854d0e'), onclick: (e) => { e.stopPropagation(); f(e.currentTarget); } }, t);
        const dessiner = (message) => {
          const t = x.note_bureau || '';
          if (!t) { zone.replaceChildren(el('button', { type: 'button', style: 'width:100%;font:inherit;font-size:13px;font-weight:600;color:#854d0e;background:#fffbeb;border:1.5px dashed #e7c75a;border-radius:12px;padding:10px;cursor:pointer;text-align:left', onclick: (e) => { e.stopPropagation(); editer(); } }, '📝 Ajouter une note du bureau'), message || ''); return; }
          const etat = !x.echange ? el('span', { style: 'color:#92400e' }, 'Partira avec le mail s\'il est versé dans Ulyss.')
            : x.note_bureau_versee ? el('span', { style: 'color:#166534' }, '✔ Reportée dans l\'échange client Ulyss le ' + date(x.note_bureau_versee) + '.')
            : el('span', { style: 'color:#b45309' }, '⚠ Pas encore reportée dans l\'échange client. ', el('a', { href: '#', style: 'color:#854d0e;font-weight:700', onclick: async (e) => { e.preventDefault(); e.stopPropagation(); const a2 = e.currentTarget; a2.textContent = 'Report en cours…'; try { await reporter(); dessiner(); } catch (er) { dessiner(el('div', { style: 'color:#b91c1c;font-size:12px;margin-top:4px' }, '✖ Non reportée : ' + er.message + '.')); } } }, 'Reporter maintenant'));
          zone.replaceChildren(el('div', { style: 'border:2px solid #facc15;background:#fefce8;border-radius:14px;padding:12px 14px;box-shadow:0 2px 10px rgba(202,138,4,.15)' },
            el('div', { style: 'display:flex;align-items:center;gap:8px;margin-bottom:6px' },
              el('span', { style: 'font-size:11px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;color:#854d0e' }, '📝 Note du bureau'),
              el('span', { style: 'font-size:11.5px;color:#a16207;flex:1' }, [x.note_bureau_par, date(x.note_bureau_le)].filter(Boolean).join(' · ')),
              bouton('Modifier', () => editer())),
            el('div', { style: 'white-space:pre-wrap;font-size:14.5px;font-weight:600;line-height:1.45;color:#422006' }, t),
            el('div', { style: 'font-size:12px;margin-top:7px' }, etat)), message || '');
        };
        const editer = () => {
          const champ = el('textarea', { rows: 4, placeholder: 'Ce que l\'équipe doit savoir sur ce mail…', style: 'width:100%;box-sizing:border-box;font:inherit;font-size:14px;padding:8px 10px;border:1px solid #e7c75a;border-radius:9px;resize:vertical;background:#fff' });
          champ.value = x.note_bureau || '';
          const report = el('input', { type: 'checkbox' }); report.checked = !!x.echange;
          const retourN = el('div', { style: 'font-size:12px' });
          const enregistrer = bouton('Enregistrer', async (b) => {
            b.disabled = true; b.textContent = 'Enregistrement…';
            try {
              const r = await serveurMails({ action: 'suivre', id: m.id, suivi: x.suivi, note_bureau: champ.value });
              if (!r.mail || (r.mail.note_bureau || '') !== champ.value.trim().slice(0, 2000)) throw new Error('le serveur n\'a pas enregistré la note (serveur à mettre à jour ?)');
              maj(r);
              let msg = '';
              if (report.checked && x.echange && x.note_bureau && !x.note_bureau_versee) {
                b.textContent = 'Report dans Ulyss…';
                try { await reporter(); } catch (er) { msg = el('div', { style: 'color:#b91c1c;font-size:12px;margin-top:4px' }, '✖ Note enregistrée, mais non reportée dans l\'échange client : ' + er.message + '.'); }
              }
              dessiner(msg);
            } catch (er) { b.disabled = false; b.textContent = 'Enregistrer'; retourN.textContent = '✖ ' + er.message + '.'; retourN.style.color = '#b91c1c'; }
          }, true);
          zone.replaceChildren(el('div', { style: 'border:2px solid #facc15;background:#fefce8;border-radius:14px;padding:12px 14px;display:grid;gap:8px', onclick: (e) => e.stopPropagation() },
            el('span', { style: 'font-size:11px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;color:#854d0e' }, '📝 Note du bureau'), champ,
            x.echange ? el('label', { style: 'display:flex;gap:6px;align-items:center;font-size:12.5px;color:#713f12;cursor:pointer' }, report, 'Ajouter aussi cette note à l\'échange client dans Ulyss') : el('div', { style: 'font-size:12px;color:#92400e' }, 'Mail pas encore versé : la note partira avec lui dans l\'échange client.'),
            el('div', { style: 'display:flex;gap:6px' }, enregistrer, bouton('Annuler', () => dessiner())), retourN));
          champ.focus();
        };
        dessiner();
        return zone;
      };
      const piecesDuMail = (m, x) => {
        // Bande « Ranger dans le dossier » sous chaque pièce (14/12/2026) : seulement si le mail est rattaché à un dossier.
        const a = x.analyse || {};
        const refDos = (a.reference_dossier || (x.dossier && x.dossier.ref) || '').toUpperCase();
        let infos = null;   // une lecture du dossier et de son onglet Documents pour toutes les pièces du mail
        const lireInfos = () => infos || (infos = (async () => { const d = await trouverDossier(refDos, x.dossier && x.dossier.ref === refDos ? x.dossier.id : ''); if (!d) throw new Error('dossier ' + refDos + ' introuvable dans Ulyss'); return { dossier: d, docs: await documentsDuDossier(d.id) }; })());
        let nbPdf = 1;
        const rangement = refDos ? (p, g, charger) => {
          const bande = el('div', { 'data-rangement': p.nom, style: 'border-top:1px solid #eef2f7;padding:8px 12px;background:#fafbff;font-size:12px;color:#334155;display:grid;gap:5px' }, '📁 Lecture des documents du dossier ' + refDos + '…');
          if (!accepteDocuments(p)) { bande.textContent = '📁 Format non accepté par l\'onglet Documents d\'Ulyss (PDF et images seulement) : la pièce reste dans le mail .eml versé.'; bande.style.color = '#64748b'; return bande; }
          lireInfos().then(({ dossier, docs }) => {
            const sel = selecteurRangement(p, docs, emplacementsProposes(p, x, a, nbPdf));
            const btn = el('button', { type: 'button', style: 'font:inherit;font-size:12px;font-weight:700;padding:4px 12px;border-radius:7px;cursor:pointer;border:1px solid #111a66;background:#111a66;color:#fff;justify-self:start' }, 'Ranger');
            const retourR = el('div', { style: 'font-size:12px' });
            let arme = false;
            const desarmer = () => { arme = false; btn.textContent = 'Ranger'; btn.style.background = btn.style.borderColor = '#111a66'; };
            sel.puces.addEventListener('change', desarmer);
            btn.onclick = async () => {
              const ch = sel.choix();
              if (!ch.length) { retourR.textContent = 'Cochez au moins un emplacement.'; retourR.style.color = '#b45309'; return; }
              if (!arme) { arme = true; btn.textContent = 'Confirmer : ranger dans ' + ch.map((c) => '« ' + c.t + ' »').join(' + '); btn.style.background = btn.style.borderColor = '#b45309'; setTimeout(() => { if (arme) desarmer(); }, 6000); return; }
              arme = false; btn.disabled = true; sel.bloquer(true); retourR.style.color = '#64748b'; retourR.textContent = 'Récupération de la pièce…';
              try {
                const d = await charger();
                const r = await rangerPlusieurs(dossier.id, ch, new File([d.oct], d.nom || p.nom, { type: d.type }), (t) => { retourR.textContent = t; });
                infos = null;
                const lien = el('a', { href: '/contracts/' + dossier.id + '/documents', target: '_blank', style: 'color:#1d4ed8' }, 'Ouvrir les documents du dossier ↗');
                if (!r.ko.length) bande.replaceChildren(el('div', { style: 'color:#166534;font-weight:600' }, '✔ Rangé dans ' + r.ok.map((l) => '« ' + l + ' »').join(' + ') + ' du dossier ' + dossier.ref + ' (relu dans Ulyss).'), lien);
                else { retourR.replaceChildren(el('div', { style: 'color:' + (r.ok.length ? '#b45309' : '#b91c1c') }, (r.ok.length ? '⚠ Rangé dans ' + r.ok.map((l) => '« ' + l + ' »').join(' + ') + ' ; ' : '✖ ') + 'non rangé : ' + r.ko.join(' ; ') + '.'), lien); btn.disabled = false; sel.bloquer(false); desarmer(); }
              } catch (e) { btn.disabled = false; sel.bloquer(false); desarmer(); retourR.textContent = '✖ Non rangé : ' + e.message + '.'; retourR.style.color = '#b91c1c'; }
            };
            bande.replaceChildren(el('b', {}, '📁 Ranger dans les documents de ' + dossier.ref + ' :'), sel.puces, sel.info, btn, retourR);
          }).catch((e) => { bande.textContent = '📁 Rangement impossible : ' + e.message; bande.style.color = '#b45309'; });
          return bande;
        } : null;
        const zone = el('div', { style: 'margin-top:12px;font-size:12.5px;color:#64748b' }, (x.pieces || []).length ? 'Lecture des pièces jointes…' : '');
        const taille = (t) => t / 1024 > 1024 ? (t / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(t / 1024)) + ' ko';
        const bouton = (t, f, fort) => el('button', { type: 'button', style: 'font:inherit;font-size:12px;font-weight:600;padding:4px 10px;border-radius:7px;cursor:pointer;border:1px solid ' + (fort ? '#111a66;background:#111a66;color:#fff' : '#cbd5e1;background:#fff;color:#1e293b'), onclick: (e) => { e.stopPropagation(); f(e.currentTarget); } }, t);
        const carte = (p, seule) => {
          const g = genrePiece(p);
          let donnee = null;
          const charger = async () => { donnee = donnee || await lirePiece(m, p); return donnee; };
          const ouvrir = async (b) => { const t = b.textContent; b.textContent = '…'; try { const d = await charger(); const a = document.createElement('a'); a.href = d.url; if (g.vue) a.target = '_blank'; else a.download = d.nom; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { b.title = e.message; } b.textContent = t; };
          const telecharger = async (b) => { const t = b.textContent; b.textContent = '…'; try { const d = await charger(); const a = document.createElement('a'); a.href = d.url; a.download = d.nom; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { b.title = e.message; } b.textContent = t; };
          const vue = el('div', { style: 'position:relative;background:' + g.f + ';display:flex;align-items:center;justify-content:center;' + (g.vue === 'pdf' ? 'height:' + (seule ? '62vh' : '460px') : g.vue ? 'min-height:220px;max-height:' + (seule ? '62vh' : '460px') : 'height:150px') },
            el('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:8px;color:' + g.c },
              el('div', { style: 'width:58px;height:72px;border-radius:8px;background:#fff;border:2px solid ' + g.c + ';display:flex;align-items:flex-end;justify-content:center;padding-bottom:8px;box-sizing:border-box;font-size:12px;font-weight:800;letter-spacing:.5px;box-shadow:0 4px 10px rgba(15,23,42,.08)' }, g.lib),
              el('div', { style: 'font-size:12px;color:#64748b' }, g.vue ? 'Chargement de l\'aperçu…' : 'Pas d\'aperçu pour ce format — téléchargez le fichier pour le lire')));
          const c = el('div', { style: 'border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;background:#fff;box-shadow:0 2px 8px rgba(15,23,42,.06);display:flex;flex-direction:column;' + (seule ? 'grid-column:1/-1' : '') },
            el('div', { style: 'display:flex;align-items:center;gap:10px;padding:9px 12px;border-bottom:1px solid #eef2f7' },
              el('span', { style: 'font-size:10.5px;font-weight:800;color:#fff;background:' + g.c + ';border-radius:5px;padding:3px 7px;letter-spacing:.4px' }, g.lib),
              el('div', { style: 'flex:1;min-width:0' }, el('div', { style: 'font-size:13px;font-weight:700;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap', title: p.nom }, p.nom), el('div', { style: 'font-size:11.5px;color:#64748b' }, taille(p.taille))),
              g.vue ? bouton('Ouvrir en grand', ouvrir) : '', bouton('Télécharger', telecharger, !g.vue)),
            vue);
          if (rangement && !estDecor(p)) c.appendChild(rangement(p, g, charger));
          if (g.vue && p.taille < 15 * 1048576) charger().then((d) => {
            if (g.vue === 'pdf') vue.replaceChildren(el('iframe', { src: d.url + '#view=FitH&toolbar=1&navpanes=0', title: p.nom, style: 'width:100%;height:100%;border:0;background:#fff' }));
            else if (g.vue === 'image') vue.replaceChildren(el('img', { src: d.url, alt: p.nom, style: 'max-width:100%;max-height:' + (seule ? '62vh' : '460px') + ';object-fit:contain;display:block;cursor:zoom-in', onclick: (e) => ouvrir(e.currentTarget) }));
            else { const txt = new TextDecoder('utf-8').decode(d.oct.slice(0, 20000)); vue.style.alignItems = 'stretch'; vue.replaceChildren(el('pre', { style: 'margin:0;padding:12px;width:100%;overflow:auto;white-space:pre-wrap;font-size:12px;color:#1e293b;max-height:460px' }, txt)); }
          }).catch((e) => { vue.lastChild && (vue.firstChild.lastChild.textContent = 'Aperçu impossible : ' + e.message); });
          return c;
        };
        serveurMails({ action: 'pieces', id: m.id }).then((r) => {
          const l = r.pieces || [];
          const vraies = l.filter((p) => !estDecor(p)), corps = l.filter((p) => !vraies.includes(p));
          nbPdf = vraies.filter((p) => /pdf/i.test((p.type || '') + ' ' + p.nom)).length;
          if (!l.length) { zone.replaceChildren(); return; }
          if (vraies.length && zone.previousElementSibling) zone.previousElementSibling.style.maxHeight = '30vh';
          zone.replaceChildren(
            vraies.length ? el('div', { style: 'display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:#0f172a;margin-bottom:8px' }, '📎 ' + vraies.length + ' pièce' + (vraies.length > 1 ? 's' : '') + ' jointe' + (vraies.length > 1 ? 's' : '')) : '',
            vraies.length ? el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px' }, ...vraies.map((p) => carte(p, vraies.length === 1))) : '',
            corps.length ? el('details', { style: 'margin-top:8px' }, el('summary', { style: 'cursor:pointer' }, corps.length + ' image(s) intégrée(s) au mail (logos, signature…)'),
              el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;margin-top:6px' }, ...corps.map((p) => carte(p, false)))) : '');
        }).catch((e) => {
          zone.replaceChildren(el('span', { style: 'color:#b45309' }, (x.pieces || []).length ? '📎 ' + x.pieces.map((p) => p.nom).join(', ') + ' — ' : '', 'pièces jointes non lisibles : ' + e.message + (/inconnue|Action/i.test(e.message) ? ' (déposez le dernier paquet serveur)' : '')));
        });
        return zone;
      };
      /* Conversation : les autres mails du même fil et les réponses envoyées depuis l'outil, du plus ancien au plus récent,
         repliés (expéditeur, date, résumé) ; un clic déplie le texte. Le mail ouvert reste affiché en entier dessous. */
      const conversation = (m, x) => {
        const autres = filDe(m).filter((z) => z.id !== m.id).map((z) => ({ genre: 'recu', t: Date.parse(z.recu) || 0, m: z }));
        const envois = filDe(m).flatMap((z) => ((z.id === m.id ? x.envois : z.envois) || []).map((e) => ({ genre: 'envoi', t: (e.le || 0) * 1000, e })));
        const l = autres.concat(envois).sort((u, v) => u.t - v.t);
        if (!l.length) return '';
        const jour = (t) => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(' ', ' à '); };
        const carte = (it) => {
          const envoi = it.genre === 'envoi';
          const corps = el('div', { style: 'display:none;white-space:pre-wrap;font-size:12.5px;line-height:1.45;color:#1e293b;margin-top:8px;max-height:260px;overflow:auto' });
          const titre = envoi ? '↩ ' + (it.e.mode === 'transferer' ? 'Transfert' : 'Réponse') + (it.e.par ? ' de ' + it.e.par : '') + ' → ' + (it.e.a || []).join(', ') : nomDe(it.m.de);
          const sous = envoi ? (it.e.objet || '') : ((it.m.analyse && it.m.analyse.resume) || it.m.extrait || it.m.objet || '');
          let ouvert2 = false;
          const c = el('div', { style: 'border:1px solid ' + (envoi ? '#bbf7d0' : '#e2e8f0') + ';background:' + (envoi ? '#f0fdf4' : '#fff') + ';border-radius:10px;padding:8px 12px;cursor:pointer', onclick: async () => {
              ouvert2 = !ouvert2; corps.style.display = ouvert2 ? 'block' : 'none';
              if (ouvert2 && !corps.textContent) {
                if (envoi) corps.textContent = it.e.texte || '(texte non conservé pour cette réponse)';
                else { corps.textContent = 'Lecture…'; try { corps.textContent = nettoyerMail((await serveurMails({ action: 'lire', id: it.m.id })).mail.texte).join('\n') || '(mail sans texte)'; } catch (e) { corps.textContent = e.message; } }
              } } },
            el('div', { style: 'display:flex;gap:8px;align-items:baseline' },
              el('span', { style: 'font-size:12.5px;font-weight:700;color:' + (envoi ? '#166534' : '#0f172a') + ';overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0' }, titre),
              el('span', { style: 'font-size:11.5px;color:#64748b;white-space:nowrap' }, jour(it.t))),
            el('div', { style: 'font-size:12px;color:#64748b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px' }, sous), corps);
          return c;
        };
        return el('div', { style: 'margin-bottom:12px' },
          el('div', { style: 'font-size:11px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;color:#64748b;margin-bottom:7px' }, l.length > 1 ? l.length + ' réponses envoyées depuis l\'outil' : 'Réponse envoyée depuis l\'outil'),
          el('div', { style: 'display:flex;flex-direction:column;gap:6px' }, ...l.map(carte)),
          el('div', { style: 'font-size:11px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;color:#64748b;margin:12px 0 6px' }, 'Mail reçu'));
      };
      // Une action réussie sur un mail vaut pour toute la conversation : les autres mails « à traiter » du fil passent traités.
      const classerCategorie = async (m, k) => {
        try {
          const vise = m.categorie === k ? '' : k;
          for (const z of filDe(m)) { if (z.id === m.id || (z.suivi === 'a_traiter' && z.categorie !== vise)) Object.assign(z, (await serveurMails({ action: 'suivre', id: z.id, suivi: 'a_traiter', categorie: vise })).mail); }
          // Relecture : un serveur pas encore à jour (avant le paquet v10) ignore la catégorie sans erreur.
          if ((m.categorie || '') !== vise) throw new Error('le serveur n\'a pas enregistré la catégorie — le paquet serveur v10 n\'est probablement pas encore déposé');
          if (modale && modale.m === m) await terminer(vise ? CATS[vise].ic + ' Classé dans « ' + CATS[vise].lib + ' » : ' + (m.objet || '') : '↺ Catégorie retirée, mail revenu dans « À traiter › Non classés » : ' + (m.objet || ''));
          else rendre();
        } catch (e) { alert('Mail non classé : ' + e.message); }
      };
      const traiterFil = async (m) => { for (const z of filDe(m)) { if (z.id !== m.id && z.suivi === 'a_traiter') { try { Object.assign(z, (await serveurMails({ action: 'suivre', id: z.id, suivi: 'traite' })).mail); } catch (e) { /* suivant */ } } } };
      /* Fiche client Ulyss (14/12/2026) : recherche exacte dans /customers/filter par e-mail, puis téléphone, puis nom ; un seul
         résultat → sa fiche s'ouvre ; plusieurs ou aucun → la page de recherche s'ouvre, rien n'est deviné. */
      const ouvrirClient = async (m, x, a, lien) => {
        const avant = lien.textContent; lien.textContent = 'Recherche…';
        let r = null; try { r = await clientUlyss(m, x, a); } catch (e) { r = null; }
        lien.textContent = avant;
        if (r) { window.open('/customers/' + r.id, '_blank'); return; }
        // Pas de fiche certaine : la recherche s'ouvre (e-mail du mail), rien n'est deviné.
        const cl = a.client || {};
        const q = cl.email || ((x.de || '').match(/[^\s<>"]+@[^\s<>"]+/) || [])[0] || [cl.nom, cl.prenom].filter(Boolean).join(' ');
        if (!q) { lien.textContent = avant + ' — introuvable dans Ulyss'; return; }
        window.open('/customers/filter?filter_customer[search]=' + encodeURIComponent(q), '_blank');
      };
      const detail = (m, cible) => {
        cible.replaceChildren(el('div', { style: 'font-size:12px;color:#64748b;padding:8px 0' }, 'Lecture du mail…'));
        cible.dataset.mail = m.id;
        serveurMails({ action: 'lire', id: m.id }).then((r) => {
          if (cible.dataset.mail !== m.id) return;   // on est passé à un autre mail entre-temps
          const x = r.mail, a = x.analyse || {}, cl = a.client || {}, ech = a.echange || {};
          const ligne = (lib, val) => val ? el('div', { style: 'font-size:12.5px;margin:2px 0' }, el('b', { style: 'color:#334155' }, lib + ' : '), String(val)) : '';
          const btn = (t, f, fort) => el('button', { type: 'button', class: 'btn', style: fort ? 'background:#111a66;color:#fff;border-color:#111a66' : '', onclick: (e) => { e.stopPropagation(); f(e.currentTarget); } }, t);
          const ref = a.reference_dossier || (x.dossier && x.dossier.ref) || '';
          /* Colonne de droite (11/12/2026, 18 h 36, Guillaume : « plus design, boutons mieux organisés, plus compréhensibles ») :
             une carte « Analyse » aérée (résumé, à faire, fiche en deux colonnes), puis les actions en trois familles — Dans
             Ulyss, Répondre, Classer — en grandes tuiles avec une ligne d'explication. Les fiches s'ouvrent sous les tuiles. */
          const lienFait = (lib, val, f) => val ? el('div', { style: 'min-width:0' },
            el('div', { style: 'font-size:10.5px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#94a3b8;margin-bottom:2px' }, lib),
            el('a', { href: '#', title: 'Ouvrir dans Ulyss', style: 'font-size:13px;color:#1d4ed8;font-weight:600;text-decoration:none;overflow-wrap:anywhere', onclick: (e) => { e.preventDefault(); e.stopPropagation(); f(e.currentTarget); } }, String(val) + ' ↗')) : '';
          const fait = (lib, val, large) => val ? el('div', { style: 'min-width:0;' + (large ? 'grid-column:1/-1' : '') },
            el('div', { style: 'font-size:10.5px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#94a3b8;margin-bottom:2px' }, lib),
            el('div', { style: 'font-size:13px;color:#0f172a;line-height:1.4;overflow-wrap:anywhere' }, String(val))) : '';
          const carteA = (titre, ...enf) => el('div', { style: 'border:1px solid #e2e8f0;border-radius:14px;background:#fff;padding:14px 16px;box-shadow:0 1px 3px rgba(15,23,42,.05)' },
            titre ? el('div', { style: 'font-size:11px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;color:#64748b;margin-bottom:10px' }, titre) : '', ...enf);
          const zoneFiches = el('div', {});
          const tuile = (icone, titre, sous, f, opts = {}) => {
            const t = el('button', { type: 'button', 'data-redac': opts.redac ? '1' : undefined, 'data-tuile-verser': opts.cle || undefined, style: 'display:flex;align-items:center;gap:9px;width:auto;min-width:0;white-space:nowrap;text-align:left;font:inherit;cursor:pointer;padding:7px 12px;border-radius:12px;transition:box-shadow .15s,transform .15s;' +
              (opts.fort ? 'background:#111a66;border:1px solid #111a66;color:#fff' : 'background:#fff;border:1px solid #dbe2ec;color:#0f172a'),
              onmouseenter: (e) => { e.currentTarget.style.boxShadow = '0 4px 14px rgba(17,26,102,.14)'; }, onmouseleave: (e) => { e.currentTarget.style.boxShadow = 'none'; },
              title: sous || undefined,
              onclick: (e) => { e.stopPropagation(); f(e.currentTarget); } },
              el('span', { style: 'flex:none;width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:15px;background:' + (opts.fort ? 'rgba(255,255,255,.14)' : (opts.fond || '#eef2ff')) }, icone),
              el('span', { style: 'min-width:0;display:flex;flex-direction:column;gap:1px' },
                // (15/12/2026, Guillaume : « enlève toutes les légendes sous les boutons ») : légende en info-bulle seulement.
                el('span', { style: 'font-size:13.5px;font-weight:700' }, titre)));
            return t;
          };
          const famille = (titre, ...tuiles) => { const l = tuiles.filter(Boolean); return l.length ? el('div', { style: 'min-width:0' },
            el('div', { style: 'font-size:11px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;color:#64748b;margin:0 0 7px 2px' }, titre),
            el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px' }, ...l)) : ''; };
          // Une fiche par sorte : un 2ᵉ clic sur la tuile ramène à la fiche déjà ouverte au lieu d'en ouvrir une autre.
          const ouvrirFiche = (clef, fn) => {
            let f = zoneFiches.querySelector('[data-fiche="' + clef + '"]');
            if (!f) { const avant = zoneFiches.childElementCount; fn(); f = zoneFiches.childElementCount > avant ? zoneFiches.lastElementChild : null; if (f) f.dataset.fiche = clef; }
            if (f) setTimeout(() => f.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
          };
          // Panneau « Verser » déjà ouvert : le bouton choisi bascule son type (échange client ↔ SAV).
          const ouvrirVerser = (t) => {
            const f = zoneFiches.querySelector('[data-fiche="verser"]'), sel = f && f.querySelector('select[data-type-verser]');
            if (sel) { const v = t === 'sav' ? 'after_sales_requests' : 'communication_requests'; if (sel.value !== v) { sel.value = v; sel.dispatchEvent(new Event('change')); } }
            ouvrirFiche('verser', () => verser(m, x, a, zoneFiches, t));
            const sel2 = zoneFiches.querySelector('select[data-type-verser]');
            marquerTuiles(sel2 && sel2.value === 'after_sales_requests' ? 'sav' : 'echange', zoneFiches.getRootNode());
          };
          const client = [cl.civilite, cl.nom, cl.prenom].filter(Boolean).join(' ') + (cl.entreprise ? ' (' + cl.entreprise + ')' : '');
          /* Dossiers du client (15/12/2026, 10 h 22, Guillaume : « pourquoi ça identifie un client mais pas un numéro de dossier ?
             … vu que le client est trouvé, que ça propose au moins les dossiers de ce client »). Le mail ne cite pas de numéro :
             l'analyse ne lit pas Ulyss, l'outil cherche donc les dossiers du client (e-mail, puis téléphone, puis nom). Un clic choisit
             le dossier : il est repris par « Verser », « Créer un SAV », « Répondre » et « Transférer » (et par une fiche déjà ouverte).
             Un seul dossier → choisi d'office, affiché comme tel. Rien n'est écrit dans Ulyss à ce stade. */
          /* Téléphone toujours affiché (15/12/2026, 10 h 30, Guillaume : « fais bien toujours ressortir le numéro de téléphone ») :
             celui du mail, sinon celui de la fiche client Ulyss (relu, signalé « fiche Ulyss »). */
          const lienTel = (t, src) => [el('a', { href: 'tel:' + String(t).replace(/[^\d+]/g, ''), title: 'Appeler', style: 'font-size:13px;color:#1d4ed8;font-weight:600;text-decoration:none' }, '📞 ' + t), src ? el('span', { style: 'font-size:11px;color:#64748b' }, ' (' + src + ')') : ''];
          const corpsTel = el('div', { style: 'font-size:12.5px;color:#64748b' }, ...(cl.telephone ? lienTel(cl.telephone) : ['Recherche dans Ulyss…']));
          const zoneTel = (cl.telephone || ['echange_client', 'sav', 'nouveau_dossier', 'prise_rdv'].includes(a.verdict)) ? el('div', { style: 'min-width:0' },
            el('div', { style: 'font-size:10.5px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#94a3b8;margin-bottom:2px' }, 'Téléphone'), corpsTel) : '';
          if (zoneTel && !cl.telephone) telephoneUlyss(m, x, a).then((t) => {
            if (cible.dataset.mail !== m.id) return;
            if (t) { cl.telephone = t; corpsTel.replaceChildren(...lienTel(t, 'fiche Ulyss')); }
            else corpsTel.textContent = 'non trouvé (ni dans le mail, ni dans Ulyss)';
          }).catch(() => { corpsTel.textContent = 'non trouvé dans le mail ; fiche Ulyss illisible'; });
          const refCitee = a.reference_dossier || (x.dossier && x.dossier.ref) || '';
          const zoneDosClient = (!refCitee && (cl.nom || cl.email || cl.telephone || /@/.test(x.de || ''))) ? el('div', { style: 'min-width:0;grid-column:1/-1' },
            el('div', { style: 'font-size:10.5px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#94a3b8;margin-bottom:2px' }, 'Dossiers du client'),
            el('div', { 'data-dossiers-client': '1', style: 'font-size:12.5px;color:#64748b' }, 'Recherche dans Ulyss…')) : '';
          if (zoneDosClient) {
            const corps = zoneDosClient.lastElementChild;
            const choisirDos = (r, ligne) => {
              x.dossierPropose = { ref: r.ref, id: r.id };
              corps.querySelectorAll('[data-dos]').forEach((z) => { const on = z === ligne; z.style.borderColor = on ? '#111a66' : '#e2e8f0'; z.style.background = on ? '#eef2ff' : '#fff'; z.querySelector('[data-coche]').textContent = on ? '●' : '○'; });
              // Fiche déjà ouverte (Verser, Répondre…) sans numéro ou avec un autre : elle prend ce dossier.
              zoneFiches.querySelectorAll('input[data-ref-dossier]').forEach((i) => { if (propre(i.value).toUpperCase() !== r.ref) { i.value = r.ref; i.dispatchEvent(new Event('change')); } });
            };
            dossiersClientMail(m, x, a).then((liste) => {
              if (cible.dataset.mail !== m.id) return;
              if (!liste.length) { corps.textContent = 'Aucun dossier trouvé dans Ulyss pour ce client (e-mail, téléphone, nom).'; corps.style.color = '#b45309'; return; }
              corps.style.color = '';
              const lignes = liste.slice(0, 8).map((r) => {
                const ligne = el('div', { 'data-dos': r.ref, title: 'Choisir ce dossier', style: 'display:flex;gap:7px;align-items:center;cursor:pointer;padding:4px 8px;border-radius:8px;border:1px solid #e2e8f0;background:#fff;margin:2px 0;font-size:12.5px;color:#0f172a' },
                  el('span', { 'data-coche': '1', style: 'color:#111a66;width:10px' }, '○'),
                  r.ste ? el('span', { style: 'font-size:10.5px;font-weight:700;color:#fff;border-radius:4px;padding:1px 5px;background:' + ({ FRA: '#1e3a8a', LDL: '#b91c1c', BD: '#ea580c', FLS: '#0f766e' }[r.ste] || '#56608a') }, r.ste) : '',
                  el('b', {}, r.ref), el('span', { style: 'color:#475569;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, [r.date, r.operation, r.etat, r.commercial].filter(Boolean).join(' · ')),
                  r.id ? el('a', { href: '/contracts/' + r.id, target: '_blank', title: 'Ouvrir le dossier dans Ulyss', style: 'margin-left:auto;color:#1d4ed8;text-decoration:none', onclick: (e) => e.stopPropagation() }, '↗') : '');
                ligne.onclick = (e) => { e.stopPropagation(); choisirDos(r, ligne); };
                return ligne;
              });
              corps.replaceChildren(el('div', { style: 'color:#64748b;margin-bottom:2px' }, liste.length === 1 ? 'Un seul dossier pour ce client : retenu pour Verser / Répondre.' : liste.length + ' dossiers (du plus récent au plus ancien) : cliquez le bon, il sera repris pour Verser / Répondre.' + (liste.length > 8 ? ' Les 8 premiers sont affichés.' : '')), ...lignes);
              const deja = x.dossierPropose && lignes.find((z) => z.dataset.dos === x.dossierPropose.ref);
              if (deja) choisirDos(liste.find((r) => r.ref === deja.dataset.dos), deja);
              else if (liste.length === 1) choisirDos(liste[0], lignes[0]);
            }).catch((e) => { if (cible.dataset.mail === m.id) { corps.textContent = 'Recherche impossible : ' + e.message; corps.style.color = '#b91c1c'; } });
          }
          const estCreation = ['nouveau_dossier', 'prise_rdv'].includes(a.verdict);
          function bulleAFaire(texte) {
            const info = el('div', { style: 'display:none;position:absolute;top:calc(100% + 6px);left:0;z-index:30;width:340px;max-width:60vw;padding:9px 12px;border-radius:10px;background:#0f172a;color:#f8fafc;font-size:12.5px;font-weight:500;line-height:1.45;box-shadow:0 8px 24px rgba(15,23,42,.25);white-space:normal' }, texte);
            const b = el('span', { 'aria-label': 'À faire : ' + texte, tabindex: '0', style: 'position:relative;display:inline-flex;align-items:center;gap:4px;cursor:help;font-size:11px;font-weight:700;color:#1e3a8a;background:#eff6ff;border:1px solid #bfdbfe;border-radius:999px;padding:2px 9px' }, 'À faire', el('span', { style: 'font-weight:800;opacity:.7' }, 'ⓘ'), info);
            const voir = (v) => { info.style.display = v ? 'block' : 'none'; };
            b.onmouseenter = () => voir(true); b.onmouseleave = () => voir(false); b.onfocus = () => voir(true); b.onblur = () => voir(false);
            return b;
          }
          const droite = el('div', { style: 'display:flex;flex-direction:column;gap:14px;min-width:0' },
            blocNote(m, x),
            carteA('',
              // 16/12/2026, 10 h 41 (Guillaume) : volet de droite allégé — plus de résumé en gras ni de « Journal de l'outil » ;
              // le « À faire » devient une petite bulle dans l'en-tête, son détail s'affiche au survol.
              el('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, pastille(x), a.societe ? el('span', { style: 'font-size:11px;font-weight:700;color:#334155;background:#f1f5f9;border-radius:999px;padding:2px 8px' }, a.societe) : '',
                a.action ? bulleAFaire(a.action) : '',
                !a.resume && !a.action ? el('span', { style: 'font-size:12px;color:#64748b' }, 'Pas encore d\'analyse.') : ''),
              (a.doutes || []).length ? el('div', { style: 'margin-top:8px;padding:9px 12px;border-radius:10px;background:#fffbeb;border:1px solid #fde68a;color:#92400e;font-size:13px' }, '❓ ' + a.doutes.map((q) => q.question).join(' · ')) : '',
              el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:12px 18px;margin-top:14px' },
                lienFait('Dossier cité', a.reference_dossier || (x.dossier && x.dossier.ref), (z) => ouvrirDossier(a.reference_dossier || x.dossier.ref, z)),
                lienFait('Client', client, (z) => ouvrirClient(m, x, a, z)),
                zoneDosClient,
                zoneTel, fait('Opération', a.dossier && a.dossier.nom_operation),
                fait('Période', a.dossier && [a.dossier.periode_debut, a.dossier.periode_fin].filter(Boolean).join(' → ')),
                fait('Visite', a.rdv && a.rdv.a_planifier ? 'à planifier' + (a.rdv.disponibilites ? ' — ' + a.rdv.disponibilites : '') : ''),
                fait('Lieux', (a.lieux || []).map((l) => l.id + ' ' + [l.code_postal, l.ville].filter(Boolean).join(' ')).join(' · '), true),
                fait('Inventaire', (a.inventaire || []).length ? a.inventaire.length + ' ligne(s) : ' + a.inventaire.slice(0, 6).map((i) => i.quantite + ' × ' + i.designation).join(', ') + (a.inventaire.length > 6 ? '…' : '') : '', true),
                fait('Sujet de l\'échange proposé', ech.sujet), fait('Suivi proposé', (a.suivi || []).join(', ')),
                x.rangement === 'fait' ? fait('Boîte mail', 'rangé dans « ' + (x.imap_dossier === 'demarchage' ? 'Démarchage' : 'Traités Ulyss') + ' »') : x.rangement === 'a_faire' ? fait('Boîte mail', '⚠ pas encore rangé' + (x.rangement_erreur ? ' (' + x.rangement_erreur + ')' : '') + ' — nouvel essai au prochain relevé', true) : '')),
            el('div', { style: 'display:flex;flex-direction:column;gap:14px' },
              el('div', { style: 'display:flex;flex-wrap:nowrap;align-items:flex-start;gap:24px' },
              famille('Dans Ulyss',
                ref ? tuile('📂', 'Ouvrir le dossier', ref + ' dans un nouvel onglet', (b) => ouvrirDossier(ref, b.querySelector('span:last-child > span:last-child'))) : '',
                // (15/12/2026, 7 h 16, Guillaume) : deux boutons distincts sur tous les mails, quelle que soit la proposition de l'analyse
                // (échange client, SAV ou sans dossier) ; la proposition est seulement mise en avant.
                tuile('💬', 'Verser en échange client', '', () => ouvrirVerser('echange'), { cle: 'echange', fort: !estCreation && (a.verdict === 'echange_client' || (!!ref && a.verdict !== 'sav')) }),
                tuile('🛠️', 'Créer un SAV', '', () => ouvrirVerser('sav'), { cle: 'sav', fort: !estCreation && a.verdict === 'sav' }),
                estCreation ? tuile('✨', 'Créer le dossier', 'Client, lieux, inventaire et échange en une fois', () => ouvrirFiche('creer', () => creer(m, x, a, zoneFiches)), { fort: true }) : ''),
              famille('Répondre',
                tuile('↩️', 'Répondre', 'Depuis ' + x.boite, () => { boutonsRedaction(droite, true); ouvrirFiche('repondre', () => rediger(m, x, a, 'repondre', zoneFiches)); }, { redac: true, fond: '#ecfdf5' }),
                tuile('↪️', 'Transférer', 'À un collègue ou un partenaire', () => { boutonsRedaction(droite, true); ouvrirFiche('transferer', () => rediger(m, x, a, 'transferer', zoneFiches)); }, { redac: true, fond: '#ecfdf5' }))),
              el('div', { style: 'display:flex;flex-wrap:nowrap;align-items:flex-start;gap:24px' },
              el('div', {},
                el('div', { style: 'font-size:11px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;color:#64748b;margin:0 0 7px 2px' }, 'Catégorie de suivi'),
                el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px' }, ...Object.keys(CATS).map((k) => {
                  const c = CATS[k], actif = x.categorie === k && x.suivi === 'a_traiter', propose = !actif && (a.categorie === k);
                  return el('button', { type: 'button', title: c.aide + (actif ? ' — classé ici, cliquer pour retirer' : propose ? ' — proposé par l\'analyse' : ''), onclick: (e) => { e.stopPropagation(); classerCategorie(m, k); },
                    style: 'font:inherit;cursor:pointer;text-align:left;padding:8px 11px;border-radius:12px;display:flex;flex-direction:column;gap:2px;white-space:nowrap;border:' + (actif ? '2px solid ' + c.c : propose ? '1.5px dashed ' + c.c : '1px solid #dbe2ec') + ';background:' + (actif ? c.f : '#fff') + ';color:' + c.c },
                    el('span', { style: 'font-size:13px;font-weight:700' }, c.ic + ' ' + c.lib + (actif ? ' ✓' : '')),
                    '');
                }))),
              famille('Classer',
                // (15/12/2026, 6 h 51, Guillaume) : sortir un mail de sa catégorie pour le remettre dans les « À traiter » non classés.
                x.suivi === 'a_traiter' && CATS[x.categorie] ? tuile('↺', 'Remettre dans « À traiter »', 'Retire la catégorie « ' + CATS[x.categorie].lib + ' » : le mail revient dans « Non classés »', () => classerCategorie(m, x.categorie), { fond: '#eef2ff' }) : '',
                x.suivi !== 'traite' ? tuile('✅', 'Marquer traité', 'Rien d\'autre à faire sur ce mail', () => changerSuivi(m, 'traite', ref ? { dossier: { ref } } : null), { fond: '#f0fdf4' }) : tuile('↺', 'Remettre à traiter', 'Le mail revient dans « À traiter »', () => changerSuivi(m, 'a_traiter'), { fond: '#f0fdf4' }),
                x.suivi !== 'ignore' ? tuile('🚫', 'Démarchage', 'Publicité, sollicitation : à ignorer', () => changerSuivi(m, 'ignore'), { fond: '#f1f5f9' }) : tuile('↺', 'Pas du démarchage', 'Le mail revient dans « À traiter »', () => changerSuivi(m, 'a_traiter'), { fond: '#f1f5f9' }))),
              el('div', { style: 'display:flex;gap:14px;flex-wrap:wrap;font-size:12px' },
                el('a', { href: '#', style: 'color:#475569', onclick: (e) => { e.preventDefault(); telecharger(m, e.currentTarget); } }, '⬇ Télécharger le mail (.eml)'),
                x.etat === 'analyse' || x.etat === 'erreur' ? el('a', { href: '#', style: 'color:#475569', onclick: async (e) => { e.preventDefault(); const z = e.currentTarget; try { await serveurMails({ action: 'reanalyser', id: m.id }); m.etat = 'a_analyser'; z.textContent = '✔ Réanalyse demandée'; rendre(); } catch (er) { z.textContent = er.message; } } }, '⟳ Réanalyser') : '')),
            zoneFiches);
          cible.replaceChildren(el('div', { style: 'border-top:1px solid #e2e8f0;padding:14px 0 4px;display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:22px' },
            el('div', { style: 'min-width:0' },
              conversation(m, x),
              el('div', { style: 'font-size:12px;color:#64748b;margin-bottom:6px' }, 'De : ' + x.de + (x.cc ? ' · Cc : ' + x.cc : '') + ' — reçu sur ' + x.boite),
              el('div', { style: 'white-space:pre-wrap;font-size:13px;line-height:1.5;max-height:calc(90vh - 190px);overflow:auto;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px' }, x.texte || '(mail sans texte)'),
              piecesDuMail(m, x)),
            droite));
        }).catch((e) => cible.replaceChildren(el('div', { class: 'rien err' }, e.message)));
      };
      /* Mail ouvert dans une fenêtre sur 90 % de l'écran (11/12/2026, Guillaume) au lieu d'un dépliement dans la liste.
         Échap ou clic hors de la fenêtre pour fermer ; ← → (ou les flèches de l'en-tête) pour passer au mail voisin de la liste. */
      let modale = null;
      /* Champ de recherche en haut à droite (11/12/2026, 18 h 37, Guillaume). Cherche dans TOUS les mails (quel que soit
         l'onglet) : expéditeur, objet, résumé, société, numéro de dossier, client. Tous les mots doivent être trouvés. */
      let recherche = '';
      const minus = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const visibles = () => {
        const mots = minus(recherche).split(/\s+/).filter(Boolean);
        if (!mots.length) return (donnees.mails || []).filter(garde);
        return (donnees.mails || []).filter((m) => { const a = m.analyse || {}, cl = a.client || {}; const t = minus([m.de, m.objet, a.resume, m.extrait, m.societe, a.societe, a.reference_dossier, m.dossier && m.dossier.ref, cl.nom, cl.prenom, cl.entreprise, cl.email, m.note].join(' ')); return mots.every((w) => t.includes(w)); });
      };
      /* Fils de discussion « à la Gmail » (11/12/2026, 18 h 58, Guillaume) : même boîte de la société + même objet une fois
         retirés les RE :, TR :, Fwd :… = même conversation. La liste montre une ligne par conversation (le mail le plus récent),
         la fenêtre montre toute la conversation, réponses envoyées depuis l'outil comprises. */
      const sujetNorm = (o) => minus(o).replace(/^\s*((re|tr|fw|fwd|rep|aw|wg|ref)\s*(\[\d+\])?\s*:\s*)+/i, '').replace(/\s+/g, ' ').trim();
      // (14/12/2026, point 8 — Guillaume : « arrêter le système de conversation ») : chaque mail est seul dans son « fil » :
      // une ligne par mail, et chaque action ne porte que sur le mail ouvert. Le lien mail → échange Ulyss reste gardé.
      const cleFil = (m) => 'id|' + m.id;
      const parDate = (u, v) => String(u.recu || '').localeCompare(String(v.recu || ''));
      const filDe = (m) => (donnees.mails || []).filter((z) => cleFil(z) === cleFil(m)).sort(parDate);
      // Ordre de la liste (14/12/2026, Guillaume) : plus récents ou plus anciens d'abord, mémorisé sur le poste ; « Traités » trié
      // par heure de traitement.
      let ordreAncien = false; try { ordreAncien = localStorage.getItem('ext-ulyss-mails-ordre') === 'ancien'; } catch (e) { /* */ }
      const cleTri = (m) => filtreMails === 'traite' && m.suivi_le ? new Date(m.suivi_le * 1000).toISOString() : String(m.recu || '');
      const groupes = () => { const vus = new Map(); visibles().slice().sort((u, v) => cleTri(v).localeCompare(cleTri(u))).forEach((m) => { const k = cleFil(m); if (!vus.has(k)) vus.set(k, m); }); const l = [...vus.values()]; return ordreAncien ? l.reverse() : l; };
      // Échange Ulyss (client ou SAV) déjà créé pour un mail de la conversation : le plus récent.
      const echangeDuFil = (m, x) => {
        const l = filDe(m).map((z) => z.id === m.id && x ? Object.assign({}, z, x) : z).reverse();
        for (const z of l) { const u = z.echange || (String(z.note || '').match(/\/contracts\/\d+\/(?:communication|after_sales)_requests\/\d+/) || [])[0]; if (u) return { url: u, ref: (z.dossier && z.dossier.ref) || '', sav: /after_sales/.test(u), contrat: (u.match(/\/contracts\/(\d+)/) || [])[1] }; }
        return null;
      };
      const dossierDuFil = (m) => { for (const z of filDe(m).reverse()) { if (z.dossier && z.dossier.ref) return z.dossier; } return null; };
      const champRecherche = el('input', { type: 'search', placeholder: '🔍 Rechercher…', title: 'Nom, objet, dossier, client, société — dans tous les mails', style: 'font:inherit;font-size:12.5px;height:30px;box-sizing:border-box;padding:0 12px;border:1px solid #e2e8f0;border-radius:999px;width:190px;outline:none;background:#f8fafc;transition:width .15s' });
      champRecherche.addEventListener('focus', () => { champRecherche.style.width = '280px'; champRecherche.style.background = '#fff'; champRecherche.style.borderColor = '#94a3b8'; });
      champRecherche.addEventListener('blur', () => { if (!champRecherche.value) { champRecherche.style.width = '190px'; champRecherche.style.background = '#f8fafc'; } champRecherche.style.borderColor = '#e2e8f0'; });
      champRecherche.addEventListener('input', () => { const pos = champRecherche.selectionStart; recherche = champRecherche.value; rendre(); champRecherche.focus(); try { champRecherche.setSelectionRange(pos, pos); } catch (e) { /* */ } });
      champRecherche.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); champRecherche.value = ''; recherche = ''; rendre(); } });
      /* Action réussie (11/12/2026, 18 h 03, Guillaume) : la fenêtre se ferme d'elle-même, la liste est relue (le mail traité
         quitte « À traiter ») et un bandeau dit ce qui a été fait, avec le lien Ulyss. Si un point est à vérifier, la fenêtre reste
         ouverte avec l'avertissement. */
      let bandeau = null, minuteBandeau = 0;
      // garder : l'envoi d'un nouveau mail ne ferme pas un mail reçu ouvert ou réduit à côté (16/12/2026).
      const terminer = async (texte, url, ton, garder) => {
        try { donnees = await serveurMails({ action: 'liste' }); } catch (e) { /* liste gardée */ }
        const coul = ton === 'av' ? ['#92400e', '#fef3c7', '#fcd34d'] : ['#166534', '#dcfce7', '#86efac'];
        bandeau = el('div', { style: 'display:flex;align-items:center;gap:8px;margin:0 0 8px;padding:8px 12px;border-radius:9px;font-size:13px;font-weight:600;color:' + coul[0] + ';background:' + coul[1] + ';border:1px solid ' + coul[2] },
          el('span', { style: 'flex:1' }, texte), url ? el('a', { href: url, target: '_blank', style: 'color:#1d4ed8;white-space:nowrap' }, 'ouvrir dans Ulyss') : '',
          el('button', { type: 'button', style: 'border:0;background:none;cursor:pointer;color:inherit;font-size:14px', onclick: () => { bandeau = null; rendre(); } }, '✕'));
        clearTimeout(minuteBandeau); minuteBandeau = setTimeout(() => { bandeau = null; rendre(); }, 15000);
        // Envoi fait depuis une autre page d'Ulyss (nouveau mail réduit puis rouvert ailleurs) : le bandeau du tableau de bord
        // n'est pas visible, on affiche le même message en bas à droite pendant 15 s.
        if (!zone.isConnected) {
          const t = document.createElement('div'); t.id = 'ext-ulyss-mail-avis-envoi';
          t.attachShadow({ mode: 'open' }).append(el('div', { style: 'position:fixed;right:18px;bottom:18px;z-index:2147483001;max-width:520px;display:flex;gap:10px;align-items:center;padding:10px 14px;border-radius:12px;font:600 13px Manrope,system-ui,-apple-system,\'Segoe UI\',Arial,sans-serif;box-shadow:0 10px 30px rgba(15,23,42,.25);color:' + coul[0] + ';background:' + coul[1] + ';border:1px solid ' + coul[2] },
            el('span', { style: 'flex:1' }, texte), url ? el('a', { href: url, target: '_blank', style: 'color:#1d4ed8;white-space:nowrap' }, 'ouvrir dans Ulyss') : '',
            el('button', { type: 'button', style: 'border:0;background:none;cursor:pointer;color:inherit;font-size:14px', onclick: () => t.remove() }, '✕')));
          document.documentElement.appendChild(t); setTimeout(() => t.remove(), 15000);
        }
        if (modale && !garder) fermerModale(); else rendre();
      };
      /* Réduire la fenêtre du mail (15/12/2026, 8 h 51, Guillaume : « réduire la modale… dans un coin de l'écran… aller dans d'autres
         modules, faire une action et revenir sur le mail sans perdre tout ce qu'on aura pu indiquer »). La fenêtre est déplacée dans un
         support fixé à la racine de la page (<html>, hors du <body> qu'Ulyss remplace en naviguant) : elle survit au changement de
         module (navigation Turbo), avec ses champs, ses panneaux ouverts et ses brouillons. Pastille en bas à droite pour la rouvrir.
         Limite : un rechargement complet de la page (F5) la perd. */
      let hoteMail = null, pastilleMail = null;
      const supportFlottant = () => {
        if (!hoteMail || !hoteMail.isConnected) {
          hoteMail = document.createElement('div'); hoteMail.id = 'ext-ulyss-mail-flottant';
          hoteMail.attachShadow({ mode: 'open' }).append(el('style', {}, CSS_ECRAN));
          document.documentElement.appendChild(hoteMail);
        }
        return hoteMail.shadowRoot;
      };
      const ottePastille = () => { if (pastilleMail) { pastilleMail.remove(); pastilleMail = null; } };
      // Champs saisis dans les fiches ouvertes (Répondre, Transférer, Verser…), dans l'ordre du document : relus à la réouverture.
      const CHAMPS = 'input:not([type=radio]):not([type=file]):not([type=hidden]):not([type=button]), textarea, select';
      const memoriserReduit = () => {
        if (!modale || !modale.m) return;
        const fiches = [...modale.corps.querySelectorAll('[data-fiche]')].map((f) => ({ clef: f.dataset.fiche,
          champs: [...f.querySelectorAll(CHAMPS)].map((c) => c.type === 'checkbox' ? { c: c.checked } : { v: c.value }) }));
        window.__extUlyssMailReduit.ecrire({ id: modale.m.id, objet: modale.m.objet || '', quand: Date.now(), fiches });
      };
      const oublierReduit = () => { const v = window.__extUlyssMailReduit.lire(); if (v && (!modale || !modale.m || v.id === modale.m.id)) window.__extUlyssMailReduit.ecrire(null); const s2 = document.getElementById('ext-ulyss-mail-secours'); if (s2) s2.remove(); };
      const restaurerModale = () => {
        if (!modale) return;
        oublierReduit();
        modale.fond.style.display = 'flex'; modale.reduite = false; ottePastille();
        document.addEventListener('keydown', modale.touches, true);
      };
      const reduireModale = () => {
        if (!modale) return;
        const r = supportFlottant();
        if (modale.fond.getRootNode() !== r) r.appendChild(modale.fond);
        modale.fond.style.display = 'none'; modale.reduite = true;
        document.removeEventListener('keydown', modale.touches, true);
        ottePastille();
        let arme = false;
        const fermer = el('button', { type: 'button', title: 'Fermer le mail (ce qui a été saisi sera perdu)', style: 'border:0;background:rgba(255,255,255,.16);color:#fff;border-radius:8px;cursor:pointer;padding:3px 9px;font:inherit;font-size:12px;white-space:nowrap',
          onclick: (e) => { e.stopPropagation(); if (!arme) { arme = true; fermer.textContent = 'Fermer sans garder ?'; fermer.style.background = '#b91c1c'; setTimeout(() => { arme = false; fermer.textContent = '✕'; fermer.style.background = 'rgba(255,255,255,.16)'; }, 4000); return; } ottePastille(); fermerModale(); } }, '✕');
        pastilleMail = el('div', { title: 'Rouvrir le mail', style: 'position:fixed;right:18px;bottom:' + (window.__extUlyssPastilleNouveau && window.__extUlyssPastilleNouveau() ? 82 : 18) + 'px;z-index:2147483000;display:flex;align-items:center;gap:9px;max-width:440px;background:#111a66;color:#fff;border-radius:14px;padding:10px 12px;box-shadow:0 10px 30px rgba(15,23,42,.35);font-family:Manrope,system-ui,-apple-system,\'Segoe UI\',Arial,sans-serif;cursor:pointer', onclick: restaurerModale },
          el('span', { style: 'font-size:16px' }, '📧'),
          el('span', { style: 'min-width:0;display:flex;flex-direction:column' },
            el('span', { style: 'font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, (modale.m && modale.m.objet) || '(sans objet)'),
            el('span', { style: 'font-size:11.5px;opacity:.75' }, 'Mail réduit — cliquer pour le rouvrir')),
          fermer);
        r.appendChild(pastilleMail);
        memoriserReduit();
      };
      const fermerModale = () => { if (!modale) return; window.__extUlyssMailOuvert = false; oublierReduit(); ottePastille(); modale.fond.remove(); document.removeEventListener('keydown', modale.touches, true); modale = null; ouvert = ''; rendre(); };
      const ouvrirModale = (m) => {
        // Un mail réduit avec un panneau en cours (verser, répondre…) : on le rouvre au lieu de l'écraser.
        if (modale && modale.reduite && modale.m && modale.m.id !== m.id && modale.corps.querySelector('[data-fiche]')) {
          restaurerModale();
          const av = el('div', { style: 'margin:8px 0;padding:8px 12px;border-radius:9px;font-size:13px;font-weight:600;color:#92400e;background:#fef3c7;border:1px solid #fcd34d' }, '⚠ Ce mail réduit a un traitement en cours : terminez-le ou fermez-le (✕) avant d\'ouvrir « ' + (m.objet || 'un autre mail') + ' ».');
          modale.corps.prepend(av); setTimeout(() => av.remove(), 8000);
          return;
        }
        if (modale && modale.reduite) restaurerModale();
        if (!modale) {
          const corps = el('div', { style: 'flex:1;min-height:0;overflow:auto;padding:4px 22px 18px' });
          const tete = el('div', { style: 'display:flex;align-items:center;gap:10px;padding:14px 22px 10px;border-bottom:1px solid #e2e8f0' });
          const boite = el('div', { style: 'width:90vw;height:90vh;background:#fff;border-radius:14px;box-shadow:0 24px 60px rgba(15,23,42,.35);display:flex;flex-direction:column;overflow:hidden;font-family:Manrope,system-ui,-apple-system,\'Segoe UI\',Arial,sans-serif;font-size:14px;color:#0f172a', onclick: (e) => e.stopPropagation() }, tete, corps);
          const fond = el('div', { style: 'position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center', onclick: fermerModale }, boite);
          modale = { fond, tete, corps, m: null }; window.__extUlyssMailOuvert = true;
          modale.voisin = (pas) => { const l = groupes(); const i = l.findIndex((z) => z.id === modale.m.id); const v = l[i + pas]; if (v) modale.afficher(v); };
          modale.touches = (e) => {
            if (!modale) return;
            const saisie = /^(INPUT|TEXTAREA|SELECT)$/.test((e.composedPath()[0] || {}).tagName || '');
            if (e.key === 'Escape' && !saisie) { e.preventDefault(); e.stopPropagation(); fermerModale(); }
            else if (!saisie && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); modale.voisin(e.key === 'ArrowRight' ? 1 : -1); }
          };
          modale.afficher = (mm) => {
            modale.m = mm; ouvert = mm.id;
            const l = groupes(); const i = l.findIndex((z) => cleFil(z) === cleFil(mm));
            const ste = (mm.analyse && mm.analyse.societe && STES[mm.analyse.societe]) ? mm.analyse.societe : mm.societe;
            const coul = STES[ste] ? STES[ste].c || STES[ste] : '#56608a';
            const nav = (t, pas, ok) => el('button', { type: 'button', class: 'btn', title: pas < 0 ? 'Mail précédent (←)' : 'Mail suivant (→)', disabled: ok ? undefined : 'disabled', onclick: () => modale.voisin(pas) }, t);
            modale.tete.replaceChildren(
              el('span', { style: 'font-size:11px;font-weight:700;color:#fff;border-radius:5px;padding:3px 8px;background:' + (typeof coul === 'string' ? coul : '#56608a') }, ste || '—'),
              el('div', { style: 'flex:1;min-width:0' }, el('div', { style: 'font-size:16px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, mm.objet || '(sans objet)'),
                el('div', { style: 'font-size:12.5px;color:#64748b' }, nomDe(mm.de) + ' · ' + (() => { const t = new Date(mm.recu); return isNaN(t) ? '' : t.toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' }); })(),
                  traiteLe(mm) ? el('span', { style: 'margin-left:8px;color:' + (mm.suivi_par === 'ailleurs' ? '#9a3412' : '#166534') + ';font-weight:600' }, '✔ ' + traiteLe(mm)) : '')),
              pastille(mm),
              i >= 0 ? el('span', { style: 'font-size:12px;color:#64748b;white-space:nowrap' }, (i + 1) + ' / ' + l.length) : '',
              nav('‹', -1, i > 0), nav('›', 1, i >= 0 && i < l.length - 1),
              el('button', { type: 'button', class: 'btn', title: 'Réduire dans un coin de l\'écran : vous pouvez aller dans un autre module et revenir, rien n\'est perdu', style: 'font-size:16px;line-height:1;padding:4px 10px', onclick: reduireModale }, '▁'),
              el('button', { type: 'button', class: 'btn', title: 'Fermer (Échap)', style: 'font-size:16px;line-height:1;padding:4px 10px', onclick: fermerModale }, '✕'));
            modale.corps.scrollTop = 0;
            detail(mm, modale.corps);
            rendre();
          };
          (zone.getRootNode() instanceof ShadowRoot ? zone.getRootNode() : document.body).appendChild(fond);
          document.addEventListener('keydown', modale.touches, true);
        }
        modale.afficher(m);
      };
      const rendre = () => {
        const mails = groupes();
        const enRecherche = !!recherche.trim();
        const compter = (f) => (donnees.mails || []).filter(f).length;
        const listePuces = [['a_traiter', 'À traiter', compter(estATraiter)], ...Object.keys(CATS).map((k) => ['cat:' + k, CATS[k].ic + ' ' + CATS[k].lib, compter((m) => m.suivi === 'a_traiter' && m.categorie === k)]), ['traite', 'Traités', compter((m) => m.suivi === 'traite')], ['demarchage', 'Démarchage', compter((m) => (m.analyse || {}).verdict === 'demarchage' || m.suivi === 'ignore')], ['tous', 'Tous', (donnees.mails || []).length]]
        const boutons = listePuces.map(([k, t, c]) => el('button', { type: 'button', style: 'font:inherit;font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px;cursor:pointer;border:1px solid ' + (filtreMails === k && !enRecherche ? '#111a66;background:#111a66;color:#fff' : '#cbd5e1;background:#fff;color:#334155'), onclick: () => { filtreMails = k; recherche = ''; champRecherche.value = ''; rendre(); } }, t + ' ' + c));
        /* En-tête allégé (15/12/2026, 15 h 44, Guillaume : « la ligne est trop chargée… les catégories, traités, démarchage / tous
           peuvent être rassemblées en un bouton… peu besoin d'y aller »). Une seule ligne :
           [À traiter n] [Autres vues ▾ (badge = mails en suivi)] ……… [🔍 recherche] [⇅] [↻ 15 h 04].
           Le menu « Autres vues » regroupe les 4 catégories de suivi (sous-familles d'« À traiter »), puis Traités, Démarchage, Tous.
           Quand une de ces vues est choisie, le bouton prend son nom et sa couleur. Filtres inchangés. */
        const nCat = Object.keys(CATS).length;
        const nSuivi = listePuces.slice(1, nCat + 1).reduce((t, z) => t + z[2], 0);
        const actif = (k) => filtreMails === k && !enRecherche;
        const choisir = (k) => { filtreMails = k; recherche = ''; champRecherche.value = ''; menuVues = false; rendre(); };
        const btnATraiter = el('button', { type: 'button', title: 'Mails à traiter sans catégorie de suivi', onclick: () => choisir('a_traiter'),
          style: 'font:inherit;font-size:13px;font-weight:700;display:inline-flex;align-items:center;gap:7px;padding:5px 7px 5px 13px;border-radius:999px;cursor:pointer;border:1.5px solid ' + (actif('a_traiter') ? '#111a66;background:#111a66;color:#fff' : '#c7d2fe;background:#f5f7ff;color:#111a66') },
          'À traiter', el('span', { style: 'min-width:20px;text-align:center;font-size:12px;font-weight:800;border-radius:999px;padding:1px 7px;' + (actif('a_traiter') ? 'background:#fff;color:#111a66' : 'background:#111a66;color:#fff') }, String(listePuces[0][2])));
        const vueMenu = listePuces.slice(1).find(([k]) => actif(k));
        const btnVues = el('button', { type: 'button', title: 'Catégories de suivi, Traités, Démarchage, Tous', onclick: (e) => { e.stopPropagation(); menuVues = !menuVues; rendre(); },
          style: 'font:inherit;font-size:12.5px;font-weight:600;display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;cursor:pointer;white-space:nowrap;border:1px solid ' + (vueMenu ? '#111a66;background:#111a66;color:#fff' : '#cbd5e1;background:#fff;color:#334155') },
          vueMenu ? vueMenu[1] + ' · ' + vueMenu[2] : 'Autres vues',
          !vueMenu && nSuivi ? el('span', { title: nSuivi + ' mail(s) à traiter rangés dans une catégorie de suivi', style: 'font-size:11px;font-weight:800;border-radius:999px;padding:0 6px;background:#ede9fe;color:#5b21b6' }, nSuivi + ' en suivi') : '',
          el('span', { style: 'font-size:10px;opacity:.7' }, menuVues ? '▲' : '▼'));
        const ligneMenu = ([k, t, c]) => el('button', { type: 'button', onclick: (e) => { e.stopPropagation(); choisir(k); },
          style: 'font:inherit;font-size:13px;display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:7px 12px;border:0;border-radius:8px;cursor:pointer;background:' + (actif(k) ? '#eef2ff' : 'transparent') + ';color:#0f172a;font-weight:' + (actif(k) ? '700' : '500'),
          onmouseenter: (e) => { if (!actif(k)) e.currentTarget.style.background = '#f8fafc'; }, onmouseleave: (e) => { if (!actif(k)) e.currentTarget.style.background = 'transparent'; } },
          el('span', { style: 'flex:1' }, t), el('span', { style: 'font-size:12px;font-variant-numeric:tabular-nums;color:' + (c ? '#334155' : '#cbd5e1') }, String(c)), el('span', { style: 'width:12px;color:#111a66' }, actif(k) ? '✓' : ''));
        const titreMenu = (t) => el('div', { style: 'font-size:10.5px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#94a3b8;padding:8px 12px 3px' }, t);
        const menu = menuVues ? el('div', { onclick: (e) => e.stopPropagation(), style: 'position:absolute;top:calc(100% + 6px);left:0;z-index:20;min-width:250px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 14px 34px rgba(15,23,42,.16);padding:4px' },
          titreMenu('En suivi (à traiter)'), ...listePuces.slice(1, nCat + 1).map(ligneMenu),
          el('div', { style: 'height:1px;background:#e2e8f0;margin:5px 8px' }),
          titreMenu('Classés'), ...listePuces.slice(nCat + 1).map(ligneMenu)) : '';
        if (menuVues && !fermeMenuPose) {   // clic ailleurs : le menu se ferme
          fermeMenuPose = true;
          const fermer = () => { fermeMenuPose = false; document.removeEventListener('click', fermer, true); if (menuVues) { menuVues = false; rendre(); } };
          setTimeout(() => document.addEventListener('click', fermer, true), 0);
        }
        const etatBoites = Object.entries(donnees.boites || {}).filter(([, b]) => b.erreur).map(([adr, b]) => adr + ' : ' + b.erreur);
        const comptes = Object.entries(donnees.comptes || {}).map(([c, x]) => c + ' ' + quand(new Date(x.dernier * 1000).toISOString())).join(' · ');
        const heureReleve = donnees.releve && donnees.releve.dernier ? quand(new Date(donnees.releve.dernier * 1000).toISOString()) : '';
        const enAttente = (donnees.compteurs || {}).a_analyser || 0;
        const icone = (t, titre, f, extra) => el('button', { type: 'button', title: titre, onclick: f, style: 'font:inherit;display:inline-flex;align-items:center;gap:5px;height:30px;min-width:30px;justify-content:center;padding:0 9px;border-radius:999px;cursor:pointer;border:1px solid #e2e8f0;background:#fff;color:#334155;font-size:12px;white-space:nowrap' + (extra || '') }, ...[].concat(t));
        const btnTri = icone(el('span', { style: 'font-size:14px' }, ordreAncien ? '↑' : '↓'), (ordreAncien ? 'Plus anciens d\'abord' : 'Plus récents d\'abord') + ' — cliquer pour inverser' + (filtreMails === 'traite' ? ' (Traités : selon l\'heure de traitement)' : ''),
          () => { ordreAncien = !ordreAncien; try { localStorage.setItem('ext-ulyss-mails-ordre', ordreAncien ? 'ancien' : 'recent'); } catch (e) { /* */ } rendre(); });
        const btnReleve = icone([el('span', { style: 'font-size:14px' }, '↻'), el('span', { style: 'color:#64748b' }, heureReleve || 'jamais'), enAttente ? el('span', { style: 'font-size:11px;font-weight:700;color:#92400e' }, '· ' + enAttente + ' en analyse') : ''],
          (heureReleve ? 'Boîtes relevées à ' + heureReleve : 'Boîtes jamais relevées') + (enAttente ? ' · ' + enAttente + ' mail(s) en attente d\'analyse' : '') + (comptes ? '\nDerniers passages des comptes d\'analyse : ' + comptes : '') + '\nCliquer pour relever les boîtes maintenant',
          async (e) => { const b = e.currentTarget; b.replaceChildren('Relevé…'); b.disabled = true; try { await serveurMails({ action: 'relever' }); donnees = await serveurMails({ action: 'liste' }); rendre(); } catch (x) { b.replaceChildren(x.message); } });
        const tete = el('div', { style: 'display:flex;align-items:center;gap:8px;margin:2px 0 10px;flex-wrap:wrap' },
          btnATraiter, el('span', { style: 'position:relative;display:inline-flex' }, btnVues, menu),
          el('span', { style: 'margin-left:auto;display:flex;gap:6px;align-items:center' }, champRecherche, btnTri, btnReleve));
        const alerte = etatBoites.length ? el('div', { style: 'font-size:12px;color:#b91c1c;margin-bottom:6px' }, '⚠ ' + etatBoites.join(' · ')) : '';
        const liste = el('div', {}, mails.length ? mails.map((m) => {
          const ste = (m.analyse && m.analyse.societe && STES[m.analyse.societe]) ? m.analyse.societe : m.societe;
          const coul = STES[ste] ? STES[ste].c || STES[ste] : '#56608a';
          // Ligne d'un mail (11/12/2026, 18 h 29, Guillaume : « aligner les sujets », résumé « sous le début du titre ») : une seule
          // grille à colonnes fixes, 2 rangées. Rangée 1 : société, heure, expéditeur, objet, pastilles. Rangée 2 : le résumé
          // démarre sous l'objet ; « traité le … » à droite (le nom de la personne n'est montré que dans la fenêtre du mail).
          const tl = traiteLe(m, false);
          const cell = (txt, st, titre) => el('span', { style: 'min-width:0;text-align:left;justify-self:stretch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;' + st, title: titre || '' }, txt);
          return el('div', { style: 'display:grid;grid-template-columns:44px 56px 210px minmax(0,1fr) 330px;column-gap:12px;row-gap:3px;align-items:center;padding:8px 4px;border-top:1px solid #eef2f7;cursor:pointer;' + (ouvert === m.id ? 'background:#f8fafc' : ''), onclick: () => ouvrirModale(m) },
            el('span', { style: 'font-size:10.5px;font-weight:700;color:#fff;text-align:center;border-radius:5px;padding:2px 0;background:' + (typeof coul === 'string' ? coul : '#56608a') }, ste || '—'),
            cell(quand(m.recu), 'font-size:12px;color:#64748b;font-variant-numeric:tabular-nums'),
            (() => { const n = filDe(m).length; return el('span', { style: 'min-width:0;display:flex;align-items:center;gap:6px' },
              el('span', { style: 'min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:600;color:#0f172a', title: m.de }, nomDe(m.de)),
              n > 1 ? el('span', { title: n + ' mails dans cette conversation', style: 'flex:none;font-size:11px;font-weight:700;color:#475569;background:#e2e8f0;border-radius:999px;padding:1px 7px' }, String(n)) : ''); })(),
            el('span', { style: 'min-width:0;display:flex;align-items:center;gap:5px;text-align:left;font-size:13px;font-weight:600;color:#0f172a', title: m.objet },
              m.note_bureau ? el('span', { title: 'Note du bureau : ' + m.note_bureau, style: 'flex:none;font-size:11px;font-weight:700;color:#854d0e;background:#fef9c3;border:1px solid #fde047;border-radius:6px;padding:0 5px' }, '📝 Note') : '',
              aDesPieces(m) ? el('span', { title: aDesPieces(m) + ' pièce(s) jointe(s)', style: 'flex:none' }, '📎') : '',
              el('span', { style: 'min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, m.objet || '(sans objet)')),
            el('span', { style: 'display:flex;gap:4px;align-items:center;justify-content:flex-end;min-width:0' },
              CATS[m.categorie] && m.suivi === 'a_traiter' ? el('span', { style: 'display:inline-flex;gap:3px;align-items:center;flex:none' }, pastilleCat(m.categorie),
                el('button', { type: 'button', title: 'Remettre dans « À traiter » (retirer la catégorie)', style: 'font:inherit;font-size:11px;line-height:1;padding:2px 5px;border-radius:6px;cursor:pointer;border:1px solid #cbd5e1;background:#fff;color:#475569', onclick: (e) => { e.stopPropagation(); e.currentTarget.textContent = '…'; classerCategorie(m, m.categorie); } }, '↺')) : '', pastille(m)),   // (15/12/2026, Guillaume) : plus de pastille « Proposé : … » dans la liste
            el('div', { style: 'grid-column:4;align-self:start;min-width:0;text-align:left;font-size:12.5px;line-height:1.4;color:#64748b;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden' }, (m.analyse && m.analyse.resume) || m.extrait || ''),
            el('div', { style: 'grid-column:5;align-self:start;text-align:right;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:' + (m.suivi_par === 'ailleurs' ? '#9a3412' : '#166534') }, tl ? '✔ ' + tl : ''));
        }) : el('div', { style: 'font-size:13px;color:#64748b;padding:14px 4px' }, enRecherche ? 'Aucun mail ne correspond à « ' + recherche.trim() + ' ».' : filtreMails === 'a_traiter' ? 'Aucun mail à traiter.' : 'Aucun mail ici.'));
        const infoRecherche = enRecherche ? el('div', { style: 'font-size:12px;color:#475569;margin:0 0 6px 2px' }, '🔍 ' + mails.length + ' mail' + (mails.length > 1 ? 's' : '') + ' trouvé' + (mails.length > 1 ? 's' : '') + ' dans tous les onglets pour « ' + recherche.trim() + ' » — Échap pour effacer') : '';
        zone.replaceChildren(tete, alerte, bandeau || '', infoRecherche, liste);
      };
      rendre();
      /* Réouverture d'un mail réduit après un rechargement (pastille de secours, 15/12/2026). */
      const TUILES = { repondre: /Répondre/, transferer: /Transférer/, verser: /Verser en échange/, creer: /Créer le dossier/ };
      const attendre = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 150) { const r = f(); if (r) return r; await new Promise((ok) => setTimeout(ok, 150)); } return null; };
      const rouvrirMemorise = () => {
        const v = window.__extUlyssMailReduit && window.__extUlyssMailReduit.lire();
        if (!v || !v.rouvrir || !zone.isConnected) return false;
        const mm = (donnees.mails || []).find((z) => z.id === v.id) || { id: v.id, objet: v.objet, de: '', recu: '' };
        ouvrirModale(mm);
        (async () => {
          for (const f of v.fiches || []) {
            const t = TUILES[f.clef] && await attendre(() => [...modale.corps.querySelectorAll('button')].find((b) => TUILES[f.clef].test(b.textContent)));
            if (!t) continue;
            if (!modale.corps.querySelector('[data-fiche="' + f.clef + '"]')) t.click();
            const fiche = await attendre(() => modale && modale.corps.querySelector('[data-fiche="' + f.clef + '"]'));
            if (!fiche) continue;
            await new Promise((ok) => setTimeout(ok, 400));   // champs créés après lecture (destinataires, dossier…)
            const champs = [...fiche.querySelectorAll(CHAMPS)];
            (f.champs || []).forEach((val, i) => {
              const c = champs[i]; if (!c) return;
              if ('c' in val) { if (c.type === 'checkbox' && c.checked !== val.c && !c.disabled) { c.checked = val.c; c.dispatchEvent(new Event('change', { bubbles: true })); } return; }
              if (c.type === 'checkbox' || c.value === val.v) return;
              if (c.tagName === 'SELECT' && ![...c.options].some((o) => o.value === val.v)) return;
              c.value = val.v; c.dispatchEvent(new Event('input', { bubbles: true })); c.dispatchEvent(new Event('change', { bubbles: true }));
            });
          }
          window.__extUlyssMailReduit.ecrire(null);
        })();
        return true;
      };
      window.__extUlyssRouvrirMail = rouvrirMemorise;
      (async () => { for (let t = 0; t < 30; t++) { if (zone.isConnected) { rouvrirMemorise(); const vn = window.__extUlyssNouveauReduit.lire(); if (vn && vn.rouvrir) window.__extUlyssRouvrirNouveau(); return; } await new Promise((ok) => setTimeout(ok, 300)); } })();   // le bloc est inséré dans la page après sa construction
      return zone;
    };
    const noeud = () => memo || (memo = construire());
    // Bouton « Nouveau » en haut à droite de la carte (15/12/2026, 16 h 06, Guillaume).
    const actionTete = () => el('button', { type: 'button', class: 'btn', title: 'Écrire un nouveau mail depuis une boîte contact',
      style: 'margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-weight:700;padding:6px 14px;border-radius:999px;background:#111a66;color:#fff;border:0;cursor:pointer',
      onclick: (e) => { e.stopPropagation(); noeud(); if (blocMails.nouveau) blocMails.nouveau(); } }, el('span', { style: 'font-size:15px;line-height:1' }, '✎'), 'Nouveau');
    return blocVide('x-mails', { titre: TITRES_LONGS['x-mails'], figure: false, gros: String(n.a_traiter || 0), note: '', noeud, actionTete });
  }
  const SEUILS_CHARGE = [
    { max: -1, nom: 'Il manque du monde', fond: '#f3e8ff', texte: '#6b21a8', trait: '#9333ea' },
    { max: 2, nom: 'Plein ou presque', fond: '#e3f6ea', texte: '#166534', trait: '#22a35a' },
    { max: 5, nom: 'Bien chargé', fond: '#fdf6d3', texte: '#7a5a05', trait: '#e2b100' },
    { max: 9, nom: 'Moyennement chargé', fond: '#ffeede', texte: '#9a4a12', trait: '#f08a3c' },
    { max: Infinity, nom: 'Peu chargé', fond: '#fdecec', texte: '#a12a2a', trait: '#e25c5c' },
  ];
  async function blocCharge() {
    const r = await demander({ type: 'gc-rdv', cible: 'charge', donnees: { instance: location.hostname, action: 'lire' } });
    if (!r || !r.ok) return blocVide('x-charge', { erreur: (r && r.motif) || 'pas de réponse de l\'extension' });
    if (!r.corps || !r.corps.ok) return blocVide('x-charge', { erreur: (r.corps && r.corps.erreur) || 'serveur du taux de charge illisible' });
    const jours = r.corps.jours || {};
    let sansInterim = true; try { sansInterim = localStorage.getItem('ext-ulyss-charge-mode-v3') !== 'brut'; } catch (e) {}
    const valeur = (c) => (sansInterim && typeof c.i === 'number' ? c.j - c.i : c.j);
    const seuilC = (n) => SEUILS_CHARGE.find((x) => n <= x.max);
    const jr = (s) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
    const isoU = (d) => d.toISOString().slice(0, 10), plusJ = (s, n) => { const d = jr(s); d.setUTCDate(d.getUTCDate() + n); return isoU(d); };
    const auj = isoJ(new Date()), lundi0 = plusJ(auj, -(((jr(auj).getUTCDay() + 6) % 7)));
    const numSem = (s) => { const t = jr(s), j = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - j); const a = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - a) / 86400000 + 1) / 7); };
    // Chiffre du bandeau : aujourd'hui, ou le prochain jour ouvré connu.
    let prochain = ''; for (let k = 0; k < 10 && !prochain; k++) { const d = plusJ(auj, k), n = jr(d).getUTCDay(); if (n >= 1 && n <= 5 && jours[d]) prochain = d; }
    const ouvrirModule = (e) => { if (e) e.preventDefault(); const a = document.getElementById('ext-ulyss-raccourci-charge'); if (a) a.click(); };
    const noeud = () => {
      const zone = el('div');
      // 11/12/2026, 8 h 52 (Guillaume) : choix Sans / Avec intérimaires comme dans le module (même réglage, partagé avec lui).
      const bascule = () => el('div', { style: 'display:flex;justify-content:flex-end;gap:0;padding:0 16px 6px' },
        [[true, 'Sans intérimaires'], [false, 'Avec intérimaires']].map(([v, t], k) => el('button', {
          type: 'button', 'aria-pressed': String(sansInterim === v), title: v ? 'Chiffre : nos équipes libres, intérimaires présents au Planning retirés' : 'Chiffre : tous les déménageurs libres, intérimaires compris',
          style: 'font:inherit;font-size:11.5px;font-weight:600;padding:4px 10px;cursor:pointer;border:1px solid #cbd5e1;' + (k ? 'border-radius:0 7px 7px 0;border-left:0;' : 'border-radius:7px 0 0 7px;') + (sansInterim === v ? 'background:#111a66;color:#fff;border-color:#111a66' : 'background:#fff;color:#334155'),
          onclick: (e) => { e.stopPropagation(); if (sansInterim === v) return; sansInterim = v; try { localStorage.setItem('ext-ulyss-charge-mode-v3', v ? 'sans' : 'brut'); } catch (x) {} rendre(); }
        }, t)));
      const caseBase = 'position:relative;border-radius:8px;min-height:40px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px 4px 3px;';
      const petitDate = (dm, coul) => el('span', { style: 'position:absolute;top:2px;left:6px;font-size:9.5px;opacity:.8;color:' + coul }, dm);
      const rendre = () => {
        const g = el('div', { style: 'display:grid;grid-template-columns:34px repeat(5,1fr);gap:3px;padding:2px 16px 6px' },
          el('div'), ...['Lun', 'Mar', 'Mer', 'Jeu', 'Ven'].map((j) => el('div', { style: 'font-size:11px;font-weight:600;color:#64748b;text-align:center' }, j)));
        for (let w = 0; w < 8; w++) {   // 11/12/2026, 8 h 45 (Guillaume) : « pars sur 8 semaines » (autant que le relevé du matin)
          const l = plusJ(lundi0, w * 7);
          g.append(el('div', { style: 'font-size:11px;font-weight:700;color:#64748b;align-self:center' }, 'S' + numSem(l)));
          for (let i = 0; i < 5; i++) {
            const d = plusJ(l, i), c = jours[d], dm = d.slice(8, 10) + '/' + d.slice(5, 7);
            if (d < auj) { g.append(el('div', { style: caseBase + 'background:#f1f5f9' }, petitDate(dm, '#cbd5e1'))); continue; }
            if (!c || typeof c.j !== 'number') { g.append(el('div', { style: caseBase + 'border:1px dashed #cbd5e1', title: 'Pas encore lu : ouvrez le module Taux de charge' }, petitDate(dm, '#94a3b8'))); continue; }
            const v = valeur(c), sl = seuilC(v), demi = [c.m ? 'm ' + (c.m > 0 ? '+' : '') + c.m : '', c.a ? 'a ' + (c.a > 0 ? '+' : '') + c.a : ''].filter(Boolean).join(' · ');
            const alerte = c.m >= 6 || c.a >= 6;
            const titre = dm + ' — ' + sl.nom + ' : ' + v + ' déménageur' + (Math.abs(v) > 1 ? 's' : '') + ' libre' + (Math.abs(v) > 1 ? 's' : '') + ' la journée'
              + (sansInterim ? (typeof c.i === 'number' ? ' (intérimaires retirés : ' + c.i + ')' : ' (intérimaires pas encore lus)') : ' (intérimaires compris)')
              + (c.m ? '\nMatin : ' + c.m : '') + (c.a ? '\nAprès-midi : ' + c.a : '') + (alerte ? '\n⚠ 6 libres ou plus sur une demi-journée : à équilibrer' : '');
            g.append(el('div', { title: titre, onclick: ouvrirModule, style: caseBase + 'cursor:pointer;background:' + sl.fond + ';color:' + sl.texte + ';box-shadow:inset 3px 0 0 ' + sl.trait + (d === auj ? ',0 0 0 2px #111a66' : '') },
              petitDate(dm, sl.texte), alerte ? el('span', { style: 'position:absolute;top:1px;right:5px;font-size:10px' }, '⚠') : '',
              el('div', { style: 'font-size:18px;font-weight:700;line-height:1.05;text-align:center' }, String(v) + (sansInterim && typeof c.i !== 'number' ? '?' : '')),
              demi ? el('div', { style: 'font-size:9.5px;opacity:.85;white-space:nowrap;text-align:center;max-width:100%;overflow:hidden;text-overflow:ellipsis' }, demi) : ''));
          }
        }
        const leg = el('div', { style: 'display:flex;flex-wrap:wrap;gap:4px 12px;padding:0 16px 6px;font-size:11px;color:#475569' },
          SEUILS_CHARGE.slice().reverse().map((x) => el('span', { style: 'display:inline-flex;align-items:center;gap:5px' }, el('i', { style: 'display:inline-block;width:11px;height:11px;border-radius:3px;background:' + x.fond + ';box-shadow:inset 3px 0 0 ' + x.trait }), x.nom)));
        const pied = el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;padding:2px 16px 12px;font-size:11.5px;color:#64748b' },
          el('span', {}, sansInterim ? 'Chiffre : nos équipes libres la journée, intérimaires retirés (« ? » : intérimaires pas encore lus).' : 'Chiffre : déménageurs libres la journée, intérimaires compris.'),
          el('a', { class: 'detail', href: '#', onclick: ouvrirModule, style: 'white-space:nowrap' }, 'Ouvrir le taux de charge ›'));
        zone.replaceChildren(bascule(), g, leg, pied);
      };
      rendre();
      return zone;
    };
    return blocVide('x-charge', { titre: TITRES_LONGS['x-charge'], figure: false, gros: prochain ? String(valeur(jours[prochain])) : '', note: '', noeud });
  }
  async function blocMaintenances() {
    const auj = isoJ(new Date());
    let lignes = null, source = '';
    try {
      const r = await serveurMaintenances({ action: 'lire' });
      if (r.releve && r.releve.dernier) { lignes = (r.maintenances || []).filter((x) => x.date >= auj); source = r.releve.fait ? 'serveur' : 'serveur-ancien'; }
    } catch (e) { /* serveur absent : repli sur le poste */ }
    if (!lignes) {
      try { const c = JSON.parse(localStorage.getItem(CLE_MAINT) || 'null'); if (c && Date.now() - c.t < 3600000) lignes = c.lignes; } catch (e) {}
      if (!lignes) { lignes = await lireMaintenancesUlyss(2); try { localStorage.setItem(CLE_MAINT, JSON.stringify({ t: Date.now(), lignes })); } catch (e) {} }
      source = 'poste';
    }
    const ton = (e) => (/effectu/i.test(e) ? 'fini' : /cours/i.test(e) ? 'attente' : /attente/i.test(e) ? 'attente' : 'neuf');
    const colonnes = [{ nom: 'Date', genre: 'date' }, { nom: 'Véhicule', genre: 'texte' }, { nom: 'Type', genre: 'type' }, { nom: 'Libellé', genre: 'texte' }, { nom: 'Coût', genre: 'montant' }, { nom: 'État', genre: 'etat' }];
    return blocVide('x-maintenances', {
      titre: 'Maintenances prévues', table: true, figure: false, colonnes, total: lignes.length,
      lignes: lignes.map((m) => ({ ste: STES[m.ste] ? m.ste : '', couleur: '', href: m.href, dossier: '', cellules: [{ t: m.date.split('-').reverse().join('/') }, { t: m.immat }, { t: m.type }, { t: m.libelle }, { t: m.cout }, { t: m.etat, ton: ton(m.etat) }] })),
      info: (lignes.length ? 'Maintenances des véhicules datées d\'aujourd\'hui ou plus tard (fiches véhicules d\'Ulyss)' : 'Aucune maintenance datée d\'aujourd\'hui ou plus tard dans les fiches véhicules d\'Ulyss') + (source === 'serveur-ancien' ? ' — relevé du jour pas encore fait, liste de la veille' : source === 'poste' ? ' — lu sur ce poste' : ' — relevé du matin')
    });
  }
  if (!window.__extUlyssActif || window.__extUlyssActif('dashboard2')) setTimeout(() => (window.__extUlyssFileMatin ? window.__extUlyssFileMatin('maintenances', releveMaintenances) : releveMaintenances()), 12000);
  /* 03/12/2026, 17 h 22 (Guillaume) : « un module pour le dashboard V2 concernant des factures non réglées en attente de
     paiement de plus de 30 jours… faire le point simplement une fois par jour… quand le premier poste se connecte… toutes les
     factures pour toutes les sociétés… Bardon, Fraisseix, les Déménageurs Limousins et Fraisseix Libre Stockage… jamais pour
     Limo Dem… tu exclus tout ce qui est facture à zéro et les avoirs. »
     Relevé (production, lecture seule, 03/12) : /invoices/filter avec structure_ids 1 FRA, 2 LDL, 3 BD, 4 FLS (5 LIM exclue),
     state_ids 1 Validée, 3 Facturée, 6 Partiellement payée, end_validated_at = aujourd'hui − 30 j ; 10 lignes par page, ~62 pages
     (~33 s, une page à la fois). Le filtre « avoir » d'Ulyss ne trie pas : avoirs (état « Avoir », montant négatif) et factures
     à 0 écartés ici et par le serveur. Colonnes : Structure · Numéro · Client · Période · Date · Date de paiement · État ·
     Montant TTC · Envoyée · Exportée. Liste partagée par le serveur impayes/ ; relevé dans la file du matin. */
  const CLE_IMP_MATIN = 'ext-ulyss-impayes-matin';
  async function serveurImpayes(donnees) {
    const r = await demander({ type: 'gc-rdv', cible: 'impayes', donnees: { instance: location.hostname, ...donnees } });
    if (!r || !r.ok) throw new Error((r && r.motif) || 'pas de réponse de l\'extension');
    if (!r.corps || !r.corps.ok) throw new Error((r.corps && r.corps.erreur) || 'dossier « impayes » absent du serveur ?');
    return r.corps;
  }
  async function lireImpayesUlyss() {
    const lim = isoJ(new Date(Date.now() - 30 * 86400000));
    const base = '/invoices/filter?' + [1, 2, 3, 4].map((s) => 'filter_invoice[structure_ids][]=' + s).join('&') + '&filter_invoice[state_ids][]=1&filter_invoice[state_ids][]=3&filter_invoice[state_ids][]=6&filter_invoice[end_validated_at]=' + lim + '&page=';
    const vus = new Map(), montant = (t) => { const v = parseFloat(String(t).replace(/\s/g, '').replace(/[^\d,.-]/g, '').replace(',', '.')); return isNaN(v) ? 0 : v; };
    for (let p = 1; p <= 400; p++) {
      const d = new DOMParser().parseFromString(await (await fetch(base + p, { credentials: 'same-origin' })).text(), 'text/html');
      const col = {}; [...d.querySelectorAll('thead th')].forEach((th, i) => { col[propre(th.textContent).toLowerCase()] = i; });
      const c = (tr, n, def) => { const i = col[n] !== undefined ? col[n] : def; return tr.cells[i] ? propre(tr.cells[i].textContent) : ''; };
      let neufs = 0;
      d.querySelectorAll('tbody tr').forEach((tr) => {
        const num = c(tr, 'numéro', 1); if (!num || vus.has(num)) return; neufs++;
        const iso = (c(tr, 'date', 4).match(/(\d{2})\/(\d{2})\/(\d{4})/) || []).slice(1).reverse().join('-');
        const a = [...tr.querySelectorAll('a[href]')].map((x) => x.getAttribute('href')).find((h) => /^\/invoices\/\d+$/.test(h)) || '';
        vus.set(num, { ste: c(tr, 'structure', 0), numero: num, client: c(tr, 'client', 2), date: iso, etat: c(tr, 'état', 6), montant: montant(c(tr, 'montant ttc', 7)), href: a });
      });
      if (!neufs) break;
    }
    return [...vus.values()].filter((f) => f.date && f.date <= lim && f.montant > 0 && !/avoir/i.test(f.etat) && ['FRA', 'LDL', 'BD', 'FLS'].includes(f.ste));
  }
  async function releveImpayes() {
    if (window.top !== window || !document.getElementById('global-sidebar')) return;
    const auj = isoJ(new Date()), poste = idPosteMaint();
    let m = {}; try { m = JSON.parse(localStorage.getItem(CLE_IMP_MATIN) || '{}'); } catch (e) {}
    if (!poste || (m.jour === auj && (m.fait || m.attendre > Date.now()))) return;
    const noter = (v) => { try { localStorage.setItem(CLE_IMP_MATIN, JSON.stringify({ jour: auj, ...v })); } catch (e) {} };
    try {
      const etat = await serveurImpayes({ action: 'reserver', poste });
      if (etat.releve && etat.releve.fait) { noter({ fait: true }); return; }
      if (!etat.accorde) { noter({ attendre: Date.now() + 5 * 60000 }); return; }
      const factures = await lireImpayesUlyss();
      await serveurImpayes({ action: 'publier', poste, factures });
      noter({ fait: true });
    } catch (e) { noter({ attendre: Date.now() + 10 * 60000, erreur: String((e && e.message) || e).slice(0, 120) }); }
  }
  async function blocImpayes() {
    let r = null, erreur = '';
    try { r = await serveurImpayes({ action: 'lire' }); } catch (e) { erreur = String((e && e.message) || e); }
    if (!r || !r.releve || !r.releve.dernier) {
      return blocVide('x-impayes', { titre: TITRES_LONGS['x-impayes'], table: true, figure: false, total: 0,
        info: erreur ? 'Liste partagée indisponible (' + erreur + ').' : 'Premier relevé pas encore fait : il sera lancé par le premier poste connecté (une fois par jour).' });
    }
    const auj = new Date(isoJ(new Date())), jours = (iso) => Math.round((auj - new Date(iso)) / 86400000);
    // 03/12/2026, 17 h 56 (Guillaume) : « en premier les impayés des 30 derniers jours et en dernier ceux de plus loin » — plus
    // récents d'abord par défaut ; bouton d'en-tête pour inverser (choix gardé sur le poste).
    let recents = true; try { recents = localStorage.getItem('ext-ulyss-impayes-ordre') !== 'anciens'; } catch (e) {}
    const l = (r.factures || []).slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0) * (recents ? 1 : -1));
    const somme = l.reduce((a, f) => a + f.montant, 0), eur = (v) => v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
    const parSte = {}; l.forEach((f) => { parSte[f.ste] = (parSte[f.ste] || 0) + f.montant; });
    const colonnes = [{ nom: 'Date', genre: 'date' }, { nom: 'Retard', genre: 'texte' }, { nom: 'Numéro', genre: 'texte' }, { nom: 'Client', genre: 'texte' }, { nom: 'État', genre: 'etat' }, { nom: 'Montant TTC', genre: 'montant' }];
    return blocVide('x-impayes', {
      titre: TITRES_LONGS['x-impayes'], table: true, figure: false, colonnes, total: l.length, ordre: { cle: 'ext-ulyss-impayes-ordre', recents },
      lignes: l.map((f) => ({ ste: f.ste, couleur: '', href: f.href, dossier: '', cellules: [{ t: f.date.split('-').reverse().join('/') }, { t: jours(f.date) + ' j' }, { t: f.numero }, { t: f.client }, { t: f.etat, ton: /partiel/i.test(f.etat) ? 'attente' : 'neuf' }, { t: eur(f.montant) }] })),
      info: 'Total ' + eur(somme) + ' TTC (' + ['FRA', 'LDL', 'BD', 'FLS'].filter((x) => parSte[x]).map((x) => x + ' ' + eur(parSte[x])).join(' · ') + ') — Fraisseix, LDL, Bardon, FLS · Validées, Facturées, Partiellement payées (montant total de la facture) · hors avoirs et factures à 0 · relevé du ' + r.releve.dernier.split('-').reverse().join('/') + (r.releve.fait ? '' : ' (celui du jour n\'est pas encore fait)')
    });
  }
  if (!window.__extUlyssActif || window.__extUlyssActif('dashboard2')) setTimeout(() => (window.__extUlyssFileMatin ? window.__extUlyssFileMatin('impayes', releveImpayes) : releveImpayes()), 15000);
  async function blocActivite(personne) {
    const d = await lireReleve();
    if (!d) return blocVide('x-activite', { erreur: 'relevé des dossiers pas encore disponible (module « Relevé des dossiers »)' });
    const id = personne ? await idCommercial(personne) : 0, auj = new Date(), mois = isoJ(auj).slice(0, 7), lettre = choix.ste ? LETTRE_STE[choix.ste] : '';
    const par = {}; Object.keys(d.dossiers).forEach((ref) => { const m = ref.match(/^(DGT[CD]([FLB])\d{4}-\d{3})(?:_(\d+))?$/), x = d.dossiers[ref]; if (!m || (lettre && m[2] !== lettre) || (id && +x.k !== id)) return; const r = +(m[3] || 1); if (!par[m[1]] || par[m[1]].r < r) par[m[1]] = { r, c: x.c, t: +x.t || 0, e: +x.e || 0 }; });
    const tous = Object.values(par), ceMois = tous.filter((a) => String(a.c).slice(0, 7) === mois && HORS.indexOf(a.e) < 0), sig = ceMois.filter((a) => SIGNES.indexOf(a.e) >= 0);
    const jeu = tous.filter((a) => a.e === 2 && (auj - new Date(a.c)) / 86400000 <= PEREMPTION_J), bientot = jeu.filter((a) => (auj - new Date(a.c)) / 86400000 > PEREMPTION_J - 20);
    const ht = (l) => l.reduce((t, a) => t + a.t, 0), nomMois = MOIS_L[auj.getMonth()];
    return blocVide('x-activite', {
      titre: 'Activité commerciale de ' + nomMois + (id ? '' : ' · toutes les affaires'),
      chiffres: [{ nom: 'Devis émis en ' + nomMois, valeur: fr(ceMois.length), plus: court(ht(ceMois)) + ' € HT' }, { nom: 'Signés', valeur: fr(sig.length), plus: court(ht(sig)) + ' € HT' }, { nom: 'Taux de transformation', valeur: ceMois.length ? Math.round(sig.length / ceMois.length * 100) + ' %' : '—', plus: 'signés sur devis émis du mois' }, { nom: 'En jeu', valeur: fr(jeu.length), plus: court(ht(jeu)) + ' € HT · ' + bientot.length + ' perdus sous 20 j sans relance', rouge: bientot.length > 0 }],
      lien: document.getElementById('ext-ulyss-raccourci-commercial') ? ['Voir le détail dans « Activité commerciale »', '#activite-commerciale'] : null,
      info: 'Relevé des dossiers du ' + String(d.fait).split('-').reverse().join('/') + (id ? ' · affaires suivies par ' + personne : (personne ? ' · ' + personne + ' n\'est pas dans la liste des commerciaux : toutes les affaires' : '')) + ' · re-devis regroupés · déménagements créés dans le mois.',
    });
  }
  async function blocNiveauPrix(personne) {
    const r = await demander({ type: 'gc-rdv', cible: 'prix', donnees: { instance: location.hostname, action: 'tout' } }), px = r && r.ok && r.corps && r.corps.ok ? r.corps : null;
    if (!px) return blocVide('x-niveau-prix', { erreur: 'données « Niveau de prix » indisponibles (dossier « prix » à déposer sur le serveur ?)' });
    const d = await lireReleve(), id = personne && d ? await idCommercial(personne) : 0, lettre = choix.ste ? LETTRE_STE[choix.ste] : '';
    const lignes = [];
    Object.keys(px.dossiers || {}).forEach((ref) => {
      const x = (d && d.dossiers[ref]) || null, ph = Object.values(px.dossiers[ref].phases || {}), g = ph.filter((p) => p.m === 'g').reduce((t, p) => t + (+p.v || 0), 0), f = ph.filter((p) => p.m === 'f').reduce((t, p) => t + (+p.v || 0), 0), m = ref.match(/^DGT[CD]([FLB])/);
      if (!x || !(g > 0) || !(x.t > 0) || HORS.indexOf(+x.e) >= 0 || (lettre && (!m || m[1] !== lettre)) || (id && +x.k !== id)) return;
      lignes.push({ ref, ste: m ? LETTRES[m[1]] : '', g, vendu: x.t - f, e: (x.t - f - g) / g });
    });
    const cat = { haut: 0, egal: 0, bas: 0, tresbas: 0 }; lignes.forEach((l) => { cat[l.e > 0.03 ? 'haut' : l.e >= -0.03 ? 'egal' : l.e >= -0.10 ? 'bas' : 'tresbas']++; });
    const pires = lignes.filter((l) => l.e < -0.03).sort((a, z) => a.e - z.e).slice(0, 6), moy = lignes.length ? lignes.reduce((t, l) => t + l.e, 0) / lignes.length : null;
    return blocVide('x-niveau-prix', {
      chiffres: [{ nom: 'Au-dessus (> +3 %)', valeur: fr(cat.haut) }, { nom: 'À la grille (± 3 %)', valeur: fr(cat.egal) }, { nom: 'En dessous (−3 à −10 %)', valeur: fr(cat.bas), rouge: cat.bas > 0 }, { nom: 'Très en dessous (< −10 %)', valeur: fr(cat.tresbas), rouge: cat.tresbas > 0 }],
      tableau: pires.length ? { entetes: ['Ste', 'Dossier', 'Grille', 'Vendu', 'Écart'], lignes: pires.map((l) => [l.ste, l.ref, fr(l.g) + ' €', fr(l.vendu) + ' €', '−' + fr(Math.abs(l.e * 100), 1) + ' %']) } : null,
      info: lignes.length ? fr(lignes.length) + ' devis chiffrés à la grille depuis le ' + String(px.depuis || '').split('-').reverse().join('/') + ', écart moyen ' + (moy >= 0 ? '+' : '−') + fr(Math.abs(moy * 100), 1) + ' %' + (id ? ', suivis par ' + personne : '') + '. Les plus en dessous de la grille sont listés.' : 'Aucun devis chiffré à la grille depuis la mise en service du module' + (px.depuis ? ' (' + String(px.depuis).split('-').reverse().join('/') + ')' : '') + '.',
    });
  }
  /* 21/12/2026, 12 h 42 (Guillaume) : « une nouvelle carte de dashboard qui indique les déplacements de la semaine en cours et
     de la semaine suivante ». 17 h 41 : miniatures des membres de l'équipe partante seulement (ni le chargement seul, ni la
     livraison seule). 17 h 56 - 17 h 58 : les découchés se lisent dans la PRÉ-PLANIFICATION (dernière étape de chaque jour : ni
     87, ni L, ni GM = l'équipe ne rentre pas), seulement pour la semaine en cours et la suivante.
     Calcul par decouchers.js (window.__extUlyssDecouchers) : cartes des deux semaines au Planning (vue semaine filtrée par
     société, 6 jours ouvrés par page, ≈ 6 s, 6 pages), pré-planification de chaque dossier (≈ 0,7 s), panneau d'affectation des
     jours de découcher (intérimaires, n° de fiche). Équipe partante = personnes des cartes d'un jour où l'équipe découche (hors
     intérimaires, EXT et « matin seulement »). Photos de fiche réduites à 96 px. Mémoire du poste 4 h (ext-ulyss-depl-dash-v3),
     photos 30 jours (ext-ulyss-photos-v1). Lecture seule. La coche « Déplacement » ne sert plus à ce bloc. */
  const CLE_DEPL2 = 'ext-ulyss-depl-dash-v3', CLE_PH = 'ext-ulyss-photos-v1';
  const lireLS = (k) => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } };
  const ecrireLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let calculDepl = null;
  async function photoFiche(id) {
    try {
      const doc = new DOMParser().parseFromString(await fetch('/collaborators/' + id, { credentials: 'same-origin' }).then((r) => r.text()), 'text/html');
      const img = [...doc.querySelectorAll('img')].find((i) => /active_storage/.test(i.getAttribute('src') || '') && !/logotype|logo/i.test(decodeURIComponent(i.getAttribute('src'))));
      if (!img) return '';
      const blob = await fetch(img.getAttribute('src'), { credentials: 'same-origin' }).then((r) => (r.ok ? r.blob() : null));
      if (!blob) return '';
      const bmp = await createImageBitmap(blob), cote = Math.min(bmp.width, bmp.height), sx = (bmp.width - cote) / 2, sy = bmp.height > bmp.width ? (bmp.height - cote) * 0.12 : 0;
      const c = document.createElement('canvas'); c.width = c.height = 96; c.getContext('2d').drawImage(bmp, sx, sy, cote, cote, 0, 0, 96, 96);
      return c.toDataURL('image/jpeg', 0.8);
    } catch (e) { return ''; }
  }
  async function calculerDeplacements() {
    const D = window.__extUlyssDecouchers;
    const { L1, D2, lundi } = D.fenetre();
    // 6 pages : chaque société, à partir du lundi et du mardi suivant (6 jours ouvrés chacune = 2 semaines).
    const mardi2 = isoJ(new Date(lundi.getTime() + 8 * 86400000)), pages = [];
    [1, 2, 3].forEach((st) => [L1, mardi2].forEach((j) => pages.push({ st, j })));
    const cartes = []; let k = 0, erreurs = 0;
    const ouv = async () => { while (k < pages.length) { const x = pages[k++]; try { cartes.push(...D.cartesDuPlanning(await D.html('/exploitation_requirements?date=' + x.j + '&structures%5B%5D=' + x.st)).filter((c) => c.dossier && c.jour >= L1 && c.jour <= D2).map((c) => { delete c.el; return c; })); } catch (e) { erreurs++; } } };
    await Promise.all([ouv(), ouv(), ouv()]);
    const dossiers = [...new Set(cartes.map((c) => c.dossier))], infos = {}; let q = 0;
    const ouvD = async () => { while (q < dossiers.length) { const d = dossiers[q++]; try { infos[d] = await D.lireDossier(d); } catch (e) { infos[d] = null; erreurs++; } } };
    await Promise.all([ouvD(), ouvD(), ouvD()]);
    const groupes = {};
    cartes.forEach((c) => {
      const r = D.nuitDeCarte(infos[c.dossier], c.jour, c.compteur); if (!r || !r.phase) return;
      const cle = c.dossier + '|' + (r.phase.id || ''), g = groupes[cle] = groupes[cle] || { d: c.dossier, ph: r.phase, nb: infos[c.dossier].phases.length, titre: c.titre, nuits: new Set(), cartesNuit: [], aVoir: false, departs: {} };
      const jj = (r.phase.jours || [])[(+(String(c.compteur).split('/')[0]) || 0) - 1];
      if (r.nuit) { g.nuits.add(c.jour); g.cartesNuit.push(c); if (jj) g.departs[c.jour] = jj.depart || ''; } else if (r.nuit === null) g.aVoir = true;
    });
    const avec = Object.values(groupes).filter((g) => g.nuits.size);
    const f = await D.fiches([...new Set(avec.flatMap((g) => [...g.nuits]))]);
    const photos = lireLS(CLE_PH), maint = Date.now();
    const lignes = avec.map((g) => {
      const noms = [...new Set(g.cartesNuit.flatMap((c) => D.personnes(c, f)))];
      return { d: g.d, p: g.ph.id, nb: g.nb, titre: g.titre, num: g.ph.num, op: g.ph.op, etat: g.ph.etat, client: g.ph.client, vol: g.ph.vol, km: g.ph.km, debut: g.ph.debut, fin: g.ph.fin, titrePhase: g.ph.titre,
        nuits: [...g.nuits].sort(), aVoir: g.aVoir, equipe: noms.map((n) => ({ nom: n, id: (f[n] || {}).id || '' })),
        // Départ = premier jour de découcher : heure de la première étape hors 87 / L / GM de ce jour-là.
        depart: (() => { const j = [...g.nuits].sort()[0]; return { jour: j, heure: g.departs[j] || '' }; })(),
        depts: [...new Set((g.ph.jours || []).flatMap((x) => x.depts || []))] };
    });
    const ids = [...new Set(lignes.flatMap((l) => l.equipe.map((m) => m.id)).filter(Boolean))].filter((id) => !photos[id] || maint - photos[id].lu > 30 * 86400000);
    let z = 0; const ouvP = async () => { while (z < ids.length) { const id = ids[z++]; photos[id] = { lu: maint, src: await photoFiche(id) }; } };
    await Promise.all([ouvP(), ouvP(), ouvP()]);
    ecrireLS(CLE_PH, photos);
    const r = { lu: maint, L1, lignes, erreurs };
    ecrireLS(CLE_DEPL2, r);
    return r;
  }
  async function blocDeplacements() {
    if (!window.__extUlyssDecouchers) return blocVide('x-deplacements', { erreur: 'module « Déplacement » coupé sur ce poste, ou extension à recharger (F5)' });
    const { L1 } = window.__extUlyssDecouchers.fenetre();
    const memo = lireLS(CLE_DEPL2), frais = memo.lu && memo.L1 === L1 && Date.now() - memo.lu < 4 * 3600000;
    if (frais) return carteDeplacements(memo, false);
    if (!memo.lu || memo.L1 !== L1) { try { return carteDeplacements(await (calculDepl || (calculDepl = calculerDeplacements().finally(() => { calculDepl = null; }))), false); } catch (e) { return blocVide('x-deplacements', { erreur: String((e && e.message) || e) }); } }
    if (!calculDepl) {
      calculDepl = calculerDeplacements().then((r) => {
        const n = blocs ? blocs.findIndex((b) => b && b.id === 'x-deplacements') : -1;
        if (n >= 0) { blocs[n] = carteDeplacements(r, false); if (ecran) dessiner(); }
      }).catch(() => {}).finally(() => { calculDepl = null; });
    }
    return carteDeplacements(memo, true);
  }
  function pastillesDepts(ds) {
    if (!ds || !ds.length) return el('span');
    return el('span', { style: 'flex:none;display:inline-flex;gap:3px;align-items:center;margin-right:2px', title: 'Département' + (ds.length > 1 ? 's' : '') + ' du chantier (hors 87)' },
      ds.map((d) => el('span', { style: 'min-width:30px;padding:4px 7px;border-radius:8px;background:#111a66;color:#fff;font-weight:800;font-size:13.5px;text-align:center;letter-spacing:.3px' }, d)));
  }
  function vignettes(eq) {
    if (!eq) return el('span', { style: 'font-size:11px;color:#94a3b8' }, '…');
    if (!eq.length) return el('span', { style: 'font-size:11px;color:#b45309;font-weight:700', title: 'Personne d\'affecté les jours de découcher' }, 'À affecter');
    const ph = lireLS(CLE_PH);
    // Au plus 6 pastilles sur une ligne : au-delà, 5 portraits et « +n » (liste complète au survol).
    const vus = eq.length > 6 ? eq.slice(0, 5) : eq, reste = eq.length - vus.length;
    return el('span', { style: 'display:inline-flex;gap:3px;flex-wrap:nowrap;align-items:center', title: eq.map((m) => m.nom).join(', ') }, vus.map((m) => { const src = (ph[m.id] || {}).src || '';
      return src ? el('img', { src, alt: m.nom, title: m.nom, style: 'width:28px;height:28px;border-radius:50%;object-fit:cover;border:2px solid #fff;box-shadow:0 0 0 1px #cbd5e1' })
        : el('span', { title: m.nom, style: 'width:28px;height:28px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;background:#e2e8f0;color:#334155;box-shadow:0 0 0 1px #cbd5e1' }, m.nom.slice(0, 2).toUpperCase()); }),
      reste ? el('span', { style: 'width:28px;height:28px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:800;background:#111a66;color:#fff' }, '+' + reste) : null);
  }
  function carteDeplacements(memo, enCours) {
    const { lundi } = window.__extUlyssDecouchers.fenetre();
    const lundi2 = new Date(lundi); lundi2.setDate(lundi2.getDate() + 7);
    const L1 = isoJ(lundi), L2 = isoJ(lundi2), D2 = isoJ(new Date(lundi.getTime() + 13 * 86400000));
    const numSem = (d) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), j = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - j); const a = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - a) / 86400000 + 1) / 7); };
    const jm = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
    const JS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
    const court2 = (iso) => JS[new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)).getDay()] + ' ' + jm(iso);
    const S1 = 'Cette semaine · S' + numSem(lundi) + ' (' + jm(L1) + ' – ' + jm(isoJ(new Date(lundi2.getTime() - 86400000))) + ')';
    const S2 = 'Semaine prochaine · S' + numSem(lundi2) + ' (' + jm(L2) + ' – ' + jm(D2) + ')';
    const lignes = (memo.lignes || []).filter((x) => !/^(annulé|sans suite)$/i.test(x.etat || '')).sort((a, b) => (a.nuits[0] < b.nuits[0] ? -1 : 1));
    // 22/12/2026, 07 h 36 (Guillaume) : pas de légende, pas d'état Ulyss ; départements visités (hors 87) en tête de ligne ;
    // heure de départ (« à quelle heure ils quittent Limoges ») = première étape hors 87 / L / GM du premier jour de découcher.
    const hhmm = (h) => (h ? h.replace(/^0/, '').replace(/:00$/, ' h').replace(':', ' h ') : '');
    // 07 h 50 : sans les détails sous le nom (vue Fil), départements tout à droite, après les portraits.
    const colonnes = [{ nom: 'Chantier', genre: 'client' }, { nom: 'Numéro', genre: 'numero' }, { nom: 'Opération', genre: 'texte' }, { nom: 'Découchent', genre: 'texte' }, { nom: 'Volume', genre: 'nombre' }, { nom: 'Départ', genre: 'etat' }, { nom: 'Dates', genre: 'date' }, { nom: 'Équipe partante', genre: 'equipe' }, { nom: 'Dép.', genre: 'depts' }];
    return blocVide('x-deplacements', {
      titre: TITRES_LONGS['x-deplacements'], table: true, figure: false, colonnes, total: lignes.length, sansDetails: true,
      groupes: { de: (l) => (l.nuit1 < L2 ? S1 : S2), ordre: [S1, S2] },
      vide: ['Aucun déplacement', 'Aucune étape de pré-planification ne fait découcher une équipe du ' + jm(L1) + ' au ' + jm(D2) + '.'],
      lignes: lignes.map((x) => ({ ste: steDuNumero(x.num), couleur: '', href: '/contracts/' + x.d + '/phases' + (x.p ? '/' + x.p : ''), dossier: String(x.d), nuit1: x.nuits[0], equipe: x.equipe, depts: x.depts || [],
        cellules: [{ t: x.client || x.titre || '—' }, { t: x.num }, { t: x.op + (x.nb > 1 && x.titrePhase ? ' · ' + x.titrePhase : '') },
          { t: x.nuits.length + ' nuit' + (x.nuits.length > 1 ? 's' : '') + ' : ' + x.nuits.map(court2).join(', ') + (x.aVoir ? ' ⚠' : '') }, { t: [x.vol, x.km].filter(Boolean).join(' · ') },
          { t: x.depart && x.depart.jour ? '🚚 Départ ' + court2(x.depart.jour) + (x.depart.heure ? ' à ' + hhmm(x.depart.heure) : '') : '', ton: 'depart' },
          { t: x.debut ? court2(x.debut) + (x.fin !== x.debut ? ' → ' + court2(x.fin) : '') : '' }, { t: '', equipe: x.equipe }, { t: (x.depts || []).join(' · '), depts: x.depts || [] }] })),
      info: memo.erreurs ? memo.erreurs + ' lecture(s) en échec, réessayée(s) au prochain calcul.' : '',
    });
  }
  /* 21/12/2026, 13 h 14 (Guillaume) : bloc « Ressenti client » (dossier claude/extension-ressenti-client.md). À la fin d'une
     livraison, le déménageur dit sur le téléphone (module Terrain de Telemak) si le client est content, « difficile à dire » ou
     pas content ; le bureau voit ici le niveau de satisfaction des clients. 🔴 Correction de Guillaume, 21/12/2026, 13 h 17 :
     le bloc ne parle pas de demande d'avis (« il est aussi important d'appeler les clients pas contents que ceux qui sont
     contents ») : ni vue ni tuile « à solliciter », aucune mention d'avis. Aucune lecture dans Ulyss : une
     requête au serveur (cible « ressenti », action « lire », jours 7 / 30 / 90). Contrat de données : § 5 du dossier. */
  const TONS_RESSENTI = { content: ['Satisfait', '#157F47', '#E4F6EC'], neutre: ['Difficile à dire', '#B27A00', '#FFF3D6'], mecontent: ['Pas satisfait', '#C4281C', '#FDE8E6'] };
  const CLE_RESSENTI = 'ext-ulyss-ressenti-v2';
  async function lireRessentis(jours) {
    const r = await demander({ type: 'gc-rdv', cible: 'ressenti', donnees: { instance: location.hostname, action: 'lire', jours } });
    if (!r || !r.ok) throw new Error((r && r.motif) || 'pas de réponse de l\'extension');
    if (!r.corps || !r.corps.ok) throw new Error((r.corps && r.corps.erreur) || (r.statut === 404 ? 'dossier « ressenti » pas encore déposé sur le serveur' : 'serveur « ressenti » illisible'));
    return r.corps;
  }
  async function blocRessenti() {
    let reg = {}; try { reg = JSON.parse(localStorage.getItem(CLE_RESSENTI) || '{}') || {}; } catch (e) {}
    let jours = [7, 30, 90].indexOf(+reg.jours) >= 0 ? +reg.jours : 30, vue = ['satisfaits', 'mecontents', 'tout'].indexOf(reg.vue) >= 0 ? reg.vue : 'tout';
    let corps; try { corps = await lireRessentis(jours); } catch (e) { return blocVide('x-ressenti', { erreur: String((e && e.message) || e) }); }
    const steChoisie = { 1: 'FRA', 2: 'LDL', 3: 'BD' }[choix.ste] || '';
    const duFiltre = (c) => (c.ressentis || []).filter((x) => !steChoisie || x.societe === steChoisie).sort((a, b) => (a.le < b.le ? 1 : a.le > b.le ? -1 : 0));
    const garder = () => { try { localStorage.setItem(CLE_RESSENTI, JSON.stringify({ jours, vue })); } catch (e) {} };
    const jma = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); };
    const noeud = () => {
      const zone = el('div');
      let attente = false, panne = '';
      const bouton = (actif, texte, titre, clic) => el('button', { type: 'button', 'aria-pressed': String(actif), title: titre || null, onclick: (e) => { e.stopPropagation(); clic(); },
        style: 'font:inherit;font-size:12px;font-weight:700;padding:5px 12px;border-radius:999px;cursor:pointer;border:1px solid ' + (actif ? '#111a66;background:#111a66;color:#fff' : '#cbd5e1;background:#fff;color:#334155') }, texte);
      const rendre = () => {
        const l = duFiltre(corps), n = { content: 0, neutre: 0, mecontent: 0 }; l.forEach((x) => { if (n[x.ressenti] !== undefined) n[x.ressenti]++; });
        const lignes = vue === 'satisfaits' ? l.filter((x) => x.ressenti === 'content') : vue === 'mecontents' ? l.filter((x) => x.ressenti === 'mecontent') : l;
        const compteurs = el('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;padding:2px 16px 10px' }, ['content', 'neutre', 'mecontent'].map((k) => el('div', { style: 'flex:1 1 120px;border-radius:10px;padding:8px 12px;background:' + TONS_RESSENTI[k][2] + ';color:' + TONS_RESSENTI[k][1] },
          el('div', { style: 'font-size:22px;font-weight:800;line-height:1.1' }, String(n[k])), el('div', { style: 'font-size:11.5px;font-weight:700' }, TONS_RESSENTI[k][0]))));
        const barre = el('div', { style: 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:0 16px 8px' },
          bouton(vue === 'tout', 'Tout · ' + l.length, 'Les trois réponses', () => { vue = 'tout'; garder(); rendre(); }),
          bouton(vue === 'satisfaits', 'Satisfaits · ' + n.content, 'Clients satisfaits', () => { vue = 'satisfaits'; garder(); rendre(); }),
          bouton(vue === 'mecontents', 'Pas satisfaits · ' + n.mecontent, 'Clients pas satisfaits, avec le commentaire de l\'équipe', () => { vue = 'mecontents'; garder(); rendre(); }),
          el('span', { style: 'margin-left:auto;display:inline-flex;gap:4px;align-items:center;font-size:11.5px;color:#64748b' }, attente ? 'Lecture… ' : '', [7, 30, 90].map((j) => bouton(jours === j, j + ' j', 'Réponses des ' + j + ' derniers jours', async () => {
            if (jours === j || attente) return; attente = true; rendre();
            try { corps = await lireRessentis(j); jours = j; panne = ''; garder(); } catch (e) { panne = String((e && e.message) || e); }
            attente = false; rendre();
          }))));
        const ligne = (x) => {
          const ton = TONS_RESSENTI[x.ressenti] || ['?', '#4a5578', '#f1f3f8'], equipe = (x.equipe || []).filter((a) => !x.auteur || a !== x.auteur.alias);
          // 21/12/2026, 17 h 12 (Guillaume) : bouton « Demander un avis » sur chaque ligne, sans ouvrir le dossier ; le mail part
          // au nom de la société du dossier (fenêtre de demande-avis.js). Sur toutes les lignes, quel que soit le niveau de
          // satisfaction (règle du 21/12, 13 h 17 : ne pas réserver les sollicitations aux clients satisfaits).
          const bAvis = el('button', { type: 'button', title: 'Préparer la demande d\'avis Google pour ce client (aperçu avant envoi), sans ouvrir le dossier',
            style: 'font:inherit;font-size:11.5px;font-weight:700;padding:4px 10px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;color:#111a66;cursor:pointer;white-space:nowrap;align-self:center',
            onclick: async (e) => {
              e.preventDefault(); e.stopPropagation();
              if (!window.__extUlyssDemanderAvis) { bAvis.textContent = 'Indisponible'; bAvis.title = 'Module « Demande d\'avis » absent : rechargez la page (F5).'; return; }
              const t = bAvis.textContent; bAvis.disabled = true; bAvis.textContent = '…';
              const r = await window.__extUlyssDemanderAvis(x.contrat).catch((er) => ({ ok: false, raison: String(er && er.message || er) }));
              bAvis.disabled = false; bAvis.textContent = t;
              if (!r || !r.ok) { bAvis.style.borderColor = '#C4281C'; bAvis.style.color = '#C4281C'; bAvis.title = (r && r.raison) || 'Demande impossible.'; bAvis.textContent = 'Pas possible'; }
            } }, '★ Demander un avis');
          return el('div', { role: 'link', tabindex: '0', title: 'Ouvrir le dossier dans Ulyss', onclick: () => { location.href = '/contracts/' + encodeURIComponent(x.contrat); },
            style: 'display:flex;gap:10px;align-items:flex-start;padding:9px 16px;border-top:1px solid #eef1fa;cursor:pointer;color:inherit' },
            STES[x.societe] ? el('span', { class: 'ste', style: 'background:' + STES[x.societe] + ';margin-top:1px' }, x.societe) : el('span', { class: 'ste vide' }, x.societe || '?'),
            el('div', { style: 'flex:1 1 auto;min-width:0' },
              el('div', { style: 'display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline' }, el('b', { style: 'color:#111a66' }, x.client || '—'), el('span', { style: 'font-weight:700;font-size:12.5px' }, x.numero || ''),
                vue === 'tout' ? el('span', { style: 'font-size:11px;font-weight:700;border-radius:999px;padding:2px 9px;background:' + ton[2] + ';color:' + ton[1] }, ton[0]) : null),
              el('div', { style: 'font-size:12px;color:#64748b;margin-top:2px' }, 'Livré le ' + jma(x.le) + (x.auteur && x.auteur.alias ? ' · réponse de ' + x.auteur.alias : '') + (equipe.length ? ' · avec ' + equipe.join(', ') : '')),
              x.commentaire ? el('div', { style: 'margin-top:5px;padding:6px 10px;border-radius:8px;font-size:12.5px;white-space:pre-wrap;background:' + ton[2] + ';color:' + ton[1] }, x.commentaire) : null),
            bAvis, el('span', { style: 'color:#94a3b8;font-size:18px;align-self:center' }, '›'));
        };
        const rien = { satisfaits: ['Aucun client satisfait', 'Aucune réponse « satisfait » sur les ' + jours + ' derniers jours.'], mecontents: ['Aucun client pas satisfait', 'Aucune réponse « pas satisfait » sur les ' + jours + ' derniers jours.'], tout: ['Aucune réponse', 'Les équipes n\'ont rien répondu sur les ' + jours + ' derniers jours.'] }[vue];
        const liste = lignes.length ? el('div', { style: 'max-height:420px;overflow:auto' }, lignes.map(ligne)) : el('div', { class: 'rien' }, el('b', {}, rien[0]), rien[1]);
        const pied = el('div', { style: 'padding:8px 16px 12px;font-size:11.5px;color:#64748b;border-top:1px solid #eef1fa' },
          panne ? el('span', { style: 'color:#C4281C;font-weight:700' }, 'Lecture impossible (' + panne + ') : période inchangée. ') : '',
          'Réponse donnée par l\'équipe sur le téléphone à la fin de la livraison (module Terrain de Telemak)' + (steChoisie ? ' · ' + steChoisie + ' seulement' : '') + (corps.lu_le ? ' · lu le ' + jma(corps.lu_le) : '') + '. Un clic ouvre le dossier ; « Demander un avis » prépare le mail au nom de la société du dossier, sans l\'ouvrir.');
        zone.replaceChildren(compteurs, barre, liste, pied);
      };
      rendre();
      return zone;
    };
    return blocVide('x-ressenti', { titre: TITRES_LONGS['x-ressenti'], figure: false, gros: String(duFiltre(corps).length), note: '', noeud });
  }
  function blocExtension(id, personne) { if (id === 'x-ressenti') return blocRessenti(); if (id === 'x-deplacements') return blocDeplacements(); if (id === 'x-mails') return blocMails(); if (id === 'x-charge') return blocCharge(); if (id === 'x-impayes') return blocImpayes(); if (id === 'x-maintenances') return blocMaintenances(); return id === 'x-relances' ? blocRelances(personne) : id === 'x-activite' ? blocActivite(personne) : id === 'x-niveau-prix' ? blocNiveauPrix(personne) : Promise.resolve(blocVide(id, { erreur: 'bloc inconnu' })); }
  // --- composition (Guillaume, avec le code d'accès) ---
  function ouvrirComposeur() {
    const racine = ecran && ecran.shadowRoot; if (!racine || racine.querySelector('.compo-voile')) return;
    let personne = (tableau && tableau.nom) || utilisateur || '', sel = tableau ? tableau.blocs.map((x) => ({ ...x })) : [], noms = [], attente = false;
    const fermer = () => voile.remove();
    const voile = el('div', { class: 'compo-voile', onclick: (e) => { if (e.target === voile) fermer(); } }), fen = el('div', { class: 'compo' }), msg = el('div', { class: 'compo-msg' });
    voile.append(fen); racine.append(voile);
    const dire = (t, err) => { msg.textContent = t || ''; msg.className = 'compo-msg' + (err ? ' err' : ''); };
    async function charge(n) { personne = propre(n); if (!personne) return; dire('Lecture du tableau de ' + personne + '…'); try { const t = await serveurTableaux({ action: 'lire', personne }); sel = t.tableau ? t.tableau.blocs.map((x) => ({ ...x })) : []; dire(t.tableau ? 'Tableau de ' + t.tableau.nom + ' chargé.' : 'Aucun tableau pour ' + personne + ' : partez d\'un profil ou ajoutez des blocs.'); } catch (e) { dire('Lecture impossible : ' + e.message + '.', true); } rendre(); }
    async function enregistrer(code) {
      try {
        // 30/11/2026, 9 h 07 (Guillaume) : plus de code d'accès pour enregistrer un tableau. Le champ du code ne revient que si le
        // serveur, pas encore remplacé, le demande encore.
        if (!preuveAdmin && code) { const r = await demander({ type: 'gc-code', code }); if (!r || !r.ok) { dire(r && r.motif === 'code' ? 'Code incorrect.' : 'Contrôle du code impossible.', true); return; } preuveAdmin = await preuveDuCode(code); }
        dire('Enregistrement…');
        let t;
        try { t = await serveurTableaux({ action: 'ecrire', personne, blocs: sel, ...(preuveAdmin ? { preuve: preuveAdmin } : {}) }); }
        catch (e) { if (!preuveAdmin && /code d.accès attendu/i.test(e.message)) { attente = true; rendre(); dire('Le serveur demande encore le code d\'accès (fichier tableaux/index.php à remplacer) : saisissez-le pour cette fois.', true); return; } throw e; }
        dire('Tableau de ' + personne + ' enregistré (' + sel.length + ' blocs).'); attente = false;
        if (cleNom(personne) === cleNom(utilisateur)) { tableau = t.tableau && t.tableau.blocs.length ? t.tableau : null; choix.scope = tableau ? 'perso' : ''; fermer(); charger(); return; }
        rendre();
      } catch (e) { if (/refus/i.test(e.message)) preuveAdmin = ''; dire('Non enregistré : ' + e.message + '.', true); }
    }
    function rendre() {
      const choisis = new Set(sel.map((x) => x.id)), champ = el('input', { class: 'cherche', list: 'compo-noms', value: personne, placeholder: 'Prénom NOM, tel qu\'affiché dans Ulyss', style: 'width:260px' });
      champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') charge(champ.value); });
      const groupes = THEMES.map((t) => [t[0], t[1], t[2].filter((id) => CATALOGUE[id])]).concat([['Créés par l\'extension', '#111a66', EXTENSION]]);
      const dispo = groupes.map((g) => { const l = g[2].filter((id) => !choisis.has(id)); return l.length ? el('div', { class: 'compo-g' }, el('div', { class: 'compo-gt', style: '--c:' + g[1] }, g[0]), l.map((id) => el('button', { class: 'compo-d', onclick: () => { sel.push({ id, t: 'demi' }); rendre(); } }, el('span', {}, TITRES_LONGS[id] || id), el('b', {}, '+')))) : null; });
      // 29/11/2026, 8 h 46 (Guillaume) : voir la page comme une maquette — chaque bloc à sa place et à sa taille (demi ou pleine
      // largeur), sur deux colonnes comme l'écran ; glisser-déposer pour ranger, clic sur ↔ pour changer la largeur.
      const genre = (id) => (/^(in-progress-figures|x-activite|x-niveau-prix)$/.test(id) ? 'chiffres' : /figures|workers|indisponibilities|conversion-rate|occupation/.test(id) ? 'graphique' : 'liste');
      const fauxContenu = (g) => g === 'chiffres' ? el('div', { class: 'pl-ch' }, [0, 1, 2].map(() => el('i', {}))) : g === 'graphique' ? el('div', { class: 'pl-gr' }, [5, 8, 6, 9, 7, 10, 8].map((h) => el('i', { style: 'height:' + h * 3 + 'px' }))) : el('div', { class: 'pl-li' }, [0, 1, 2, 3].map(() => el('i', {})));
      let tire = null;
      const liste = el('div', { class: 'plan' },
        el('div', { class: 'pl-bandeau' }, sel.map((x) => el('i', { title: COURTS[x.id] || TITRES_LONGS[x.id] || x.id, style: '--c:' + (themeDe(x.id)[1] || '#111a66') }))),
        el('div', { class: 'pl-grille' }, sel.map((x, i) => {
          const g = genre(x.id), c = /^x-/.test(x.id) ? '#111a66' : themeDe(x.id)[1];
          const b = el('div', { class: 'pl-b ' + g + (x.t === 'plein' ? ' plein' : ''), draggable: 'true', style: '--c:' + c, title: 'Glisser pour déplacer' },
            el('div', { class: 'pl-t' }, el('span', { class: 'pl-n' }, i + 1), el('span', { class: 'pl-titre' }, TITRES_LONGS[x.id] || x.id)),
            fauxContenu(g),
            el('div', { class: 'pl-act' },
              el('button', { title: 'Déplacer avant', disabled: i ? null : '', onclick: () => { sel.splice(i - 1, 0, sel.splice(i, 1)[0]); rendre(); } }, '‹'),
              el('button', { class: 'pl-taille', title: x.t === 'plein' ? 'Passer en demi-largeur' : 'Passer en pleine largeur', onclick: () => { x.t = x.t === 'plein' ? 'demi' : 'plein'; rendre(); } }, x.t === 'plein' ? '↔ Pleine' : '↔ ½'),
              el('button', { title: 'Déplacer après', disabled: i < sel.length - 1 ? null : '', onclick: () => { sel.splice(i + 1, 0, sel.splice(i, 1)[0]); rendre(); } }, '›'),
              el('button', { class: 'pl-x', title: 'Retirer', onclick: () => { sel.splice(i, 1); rendre(); } }, '✕')));
          b.addEventListener('dragstart', (e) => { tire = i; b.classList.add('tire'); try { e.dataTransfer.setData('text/plain', String(i)); e.dataTransfer.effectAllowed = 'move'; } catch (er) {} });
          b.addEventListener('dragend', () => b.classList.remove('tire'));
          b.addEventListener('dragover', (e) => { e.preventDefault(); b.classList.add('cible'); });
          b.addEventListener('dragleave', () => b.classList.remove('cible'));
          b.addEventListener('drop', (e) => { e.preventDefault(); const de = tire !== null ? tire : +(e.dataTransfer.getData('text/plain') || -1); tire = null; if (de < 0 || de === i) { b.classList.remove('cible'); return; } sel.splice(i, 0, sel.splice(de, 1)[0]); rendre(); });
          return b;
        })));
      const depuis = el('select', { onchange: () => { if (!depuis.value) return; sel = PROFILS_ULYSS[depuis.value].map((id) => ({ id, t: 'demi' })); rendre(); } }, el('option', { value: '' }, 'Partir d\'un profil d\'Ulyss…'), Object.keys(PROFILS_ULYSS).map((k) => el('option', { value: k }, NOMS_PROFILS[k])));
      const code = el('input', { type: 'password', class: 'cherche', placeholder: 'Code d\'accès', autocomplete: 'off', style: 'width:150px' });
      const bOk = el('button', { class: 'btn fonce', onclick: () => { if (!personne) { dire('Indiquez la personne.', true); return; } enregistrer(attente ? code.value : ''); } }, 'Enregistrer');
      code.addEventListener('keydown', (e) => { if (e.key === 'Enter') bOk.click(); });
      fen.replaceChildren(
        el('div', { class: 'compo-tete' }, el('div', {}, el('b', {}, 'Composer un tableau de bord'), el('small', {}, 'Le tableau s\'ouvre pour la personne dont le nom est affiché en haut à droite d\'Ulyss. Chaque bloc est lu avec ses propres droits.')), el('button', { class: 'x', onclick: fermer }, '✕')),
        el('div', { class: 'compo-pers' }, el('span', {}, 'Pour'), champ, el('datalist', { id: 'compo-noms' }, [...new Set([utilisateur, ...noms].filter(Boolean))].map((n) => el('option', { value: n }))), el('button', { class: 'btn', onclick: () => charge(champ.value) }, 'Charger'), depuis),
        el('div', { class: 'compo-cols' },
          el('div', { class: 'compo-col' }, el('div', { class: 'compo-h' }, 'Blocs disponibles'), dispo),
          el('div', { class: 'compo-col' }, el('div', { class: 'compo-h' }, 'Plan de la page de ' + (personne || '…') + ' · ' + sel.length + ' bloc' + (sel.length > 1 ? 's' : '') + ' · glisser pour ranger'), sel.length ? liste : el('div', { class: 'rien' }, 'Aucun bloc : ajoutez-en depuis la colonne de gauche.'))),
        el('div', { class: 'compo-pied' }, msg, attente && !preuveAdmin ? code : null, el('button', { class: 'btn', onclick: fermer }, 'Fermer'), bOk));
      if (attente && !preuveAdmin) code.focus();
    }
    rendre();
    serveurTableaux({ action: 'liste' }).then((r) => { noms = (r.personnes || []).map((p) => p.nom); rendre(); }).catch((e) => dire('Serveur des tableaux : ' + e.message + '.', true));
  }
  // 03/12/2026 (Guillaume, 18 h 52) : le badge « ext x.y.z » de l'extension se place dans l'en-tête, à gauche du choix de profil.
  function dessiner() { dessinerCorps(); if (window.__extUlyssPlacerVersion) window.__extUlyssPlacerVersion(); }
  function dessinerCorps() {
    if (!ecran) return;
    const zone = ecran.shadowRoot.querySelector('.page'); if (!zone) return;
    const haut = zone.scrollTop, defil = {}; zone.querySelectorAll('.carte').forEach((c) => { const l = c.querySelector('.liste'); if (l) defil[c.id] = l.scrollTop; });
    const champ = listes === 'fil' ? el('input', { class: 'cherche', type: 'search', placeholder: 'Rechercher dans les listes…', 'aria-label': 'Rechercher un client, une adresse, un numéro dans toutes les listes', value: rechercheTexte }) : null;
    if (champ) champ.addEventListener('input', () => { rechercheTexte = champ.value; clearTimeout(champ.t); champ.t = setTimeout(() => { dessiner(); const c = ecran && ecran.shadowRoot.querySelector('.hamb-p .cherche'); if (c) { c.focus(); c.setSelectionRange(c.value.length, c.value.length); } }, 220); });
    const bPerso = el('button', { class: 'btn', title: 'Composer le tableau de bord d\'une personne', onclick: () => ouvrirComposeur() }, 'Personnaliser');
    const bMaj = el('button', { class: 'btn', onclick: () => charger(), title: 'Relire le tableau de bord d\'Ulyss' }, enCharge ? 'Lecture…' : 'Actualiser'); bMaj.disabled = enCharge;
    const sSte = el('select', { 'aria-label': 'Société', title: 'Filtre par société d\'Ulyss', onchange: () => { choix.ste = sSte.value; charger(); } }, el('option', { value: '' }, 'Toutes les sociétés'), profil.structures.map((x) => el('option', { value: x[0] }, x[1]))); sSte.value = choix.ste || '';
    // 29/11/2026, 8 h 39 (Guillaume) : plus de sous-titre « Mêmes informations… · lu à … » ; l'heure de lecture n'apparaît
    // qu'au survol du nom de la personne. Les profils (Mon tableau, Direction, Commercial…) passent dans une liste
    // déroulante à gauche du menu hamburger.
    const infoLecture = quand ? 'Tableau de bord d\'Ulyss lu à ' + ('0' + quand.getHours()).slice(-2) + ' h ' + ('0' + quand.getMinutes()).slice(-2) + ' (mêmes informations qu\'Ulyss)' : 'Lecture du tableau de bord d\'Ulyss en cours';
    const selProfil = profil.profils.length > 1 ? el('div', { class: 'profil-sel' }, el('select', { 'aria-label': 'Profil du tableau de bord', title: 'Changer de tableau de bord', onchange: (e) => { const v = e.target.value; if (v === profil.scope || enCharge) { e.target.value = profil.scope; return; } choix.scope = v; choix.vu = v !== 'perso'; blocs = null; zone.scrollTop = 0; charger(); } }, profil.profils.map((p) => { const o = el('option', { value: p[0] }, p[1]); if (p[0] === profil.scope) o.selected = true; return o; }))) : null;
    // 29/11/2026, 8 h 28 (Guillaume) : toute la barre du haut (recherche, listes, graphiques, société, personnaliser,
    // actualiser) dans un menu hamburger en haut à droite. Le menu reste ouvert pendant les réglages ; clic dehors ou Échap le ferme.
    const actif = !!(choix.ste || rechercheTexte);
    const panneau = menuHamb ? el('div', { class: 'hamb-p', role: 'menu' },
      champ ? el('div', { class: 'hamb-l' }, el('span', {}, 'Rechercher'), champ) : null,
      el('div', { class: 'hamb-l' }, el('span', {}, 'Listes'), el('div', { class: 'seg', title: 'Présentation des listes' }, [['tableau', 'Tableaux'], ['fil', 'Fil (essai)']].map(([v, t]) => el('button', { 'aria-pressed': String(listes === v), onclick: () => { if (listes === v) return; listes = v; if (v !== 'fil') rechercheTexte = ''; try { localStorage.setItem(CLE_LISTES, v); } catch (e) {} dessiner(); } }, t)))),
      el('div', { class: 'hamb-l' }, el('span', {}, 'Graphiques'), el('div', { class: 'seg', title: 'Style des graphiques' }, [['moderne', 'Moderne'], ['classique', 'Classique']].map(([v, t]) => el('button', { 'aria-pressed': String(style === v), onclick: () => { if (style === v) return; style = v; try { localStorage.setItem(CLE_STYLE, v); } catch (e) {} dessiner(); } }, t)))),
      el('div', { class: 'hamb-l' }, el('span', {}, 'Largeur des blocs'), el('div', { class: 'seg', title: 'Largeur de chaque bloc' }, [['1', 'Pleine', 'Un bloc par ligne'], ['2', '½', 'Deux blocs par ligne'], ['3', '⅓', 'Trois blocs par ligne'], ['4', '¼', 'Quatre blocs par ligne']].map(([v, t, info]) => el('button', { 'aria-pressed': String(largeur === v), title: info, onclick: () => { if (largeur === v) return; largeur = v; try { localStorage.setItem(CLE_LARGEUR, v); } catch (e) {} dessiner(); } }, t)))),
      profil.structures.length ? el('div', { class: 'hamb-l' }, el('span', {}, 'Société'), sSte) : null,
      el('div', { class: 'hamb-b' }, bPerso, bMaj),
      // 11/12/2026 : le V2 remplace le tableau de bord d'Ulyss ; l'ancien reste accessible ici, pour une consultation.
      el('div', { class: 'hamb-b' }, el('button', { class: 'btn', title: 'Afficher une fois le tableau de bord d\'origine d\'Ulyss', onclick: () => { try { sessionStorage.setItem(CLE_ANCIEN, '1'); } catch (x) {} location.href = '/dashboard'; } }, 'Tableau de bord d\'origine d\'Ulyss'))) : null;
    const hamb = el('div', { class: 'hamb' }, el('button', { class: 'hamb-btn' + (menuHamb ? ' ouvert' : ''), 'aria-label': 'Réglages du tableau de bord', 'aria-expanded': String(menuHamb), title: 'Réglages : recherche, affichage, société, personnaliser, actualiser', onclick: (e) => { e.stopPropagation(); menuHamb = !menuHamb; dessiner(); if (menuHamb) { const c = ecran.shadowRoot.querySelector('.hamb-p .cherche'); if (c) c.focus(); } } }, el('i', {}), el('i', {}), el('i', {}), actif ? el('b', { class: 'hamb-pt', title: choix.ste ? 'Société filtrée' : 'Recherche en cours' }) : null), panneau);
    const tete = el('div', { class: 'haut' },
      el('div', {}, el('h1', { title: infoLecture }, 'Tableau de bord', utilisateur ? el('span', { class: 'qui', title: 'Connecté à Ulyss : ' + utilisateur + '\n' + infoLecture }, utilisateur) : null), alerteTableau ? el('div', { style: 'color:#b42318;font-size:12.5px;font-weight:600;margin-top:4px' }, alerteTableau) : null),
      el('div', { class: 'droite' }, el('span', { class: 'slot-ext' }), selProfil, hamb));
    const onglets = null;
    if (!blocs || !blocs.length) { zone.replaceChildren(tete, ...(onglets ? [onglets] : []), el('div', { class: 'msg' + (message ? ' err' : '') }, message || (blocs ? 'Ulyss ne propose aucun bloc à ce profil.' : 'Lecture du tableau de bord d\'Ulyss…'))); return; }
    const ordre = [], reste = profil.scope === 'perso' ? [] : blocs.filter((b) => !THEMES.some((t) => t[2].indexOf(b.id) >= 0));
    if (profil.scope === 'perso') ordre.push(['Tableau de ' + (tableau ? tableau.nom : utilisateur), '#111a66', blocs]);
    else THEMES.forEach((t) => { const l = t[2].map((id) => blocs.find((b) => b.id === id)).filter(Boolean); if (l.length) ordre.push([t[0], t[1], l]); });
    if (reste.length) ordre.push(['Autres', '#56608a', reste]);
    const bandeau = el('div', { class: 'bandeau' }, el('div', { class: 'tuiles' }, ordre.flatMap((t) => t[2].map((b) => el('button', { class: 'tuile' + (resume(b) === '0' ? ' zero' : ''), 'data-bloc': 'bloc-' + b.id, style: '--c:' + t[1], title: b.titre, onclick: () => { const c = zone.querySelector('#' + CSS.escape('bloc-' + b.id)); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, el('b', {}, resume(b)), el('span', {}, COURTS[b.id] || b.titre))))));
    zone.replaceChildren(tete, ...(onglets ? [onglets] : []), bandeau,
      ...ordre.flatMap((t) => [el('div', { class: 'theme', style: '--c:' + t[1] }, el('i', {}), t[0]), el('div', { class: 'blocs l' + largeur }, t[2].map(carte))]));
    appliquerPlein();
    zone.style.setProperty('--haut', (bandeau.offsetHeight + 12) + 'px');
    { const c = zone.querySelector('.blocs > .carte:not(.large):not(.chiffres)'), w = c ? c.clientWidth : 0; if (w && Math.abs(w - largeurCarte) > 24) { largeurCarte = w; requestAnimationFrame(() => dessiner()); } }
    zone.scrollTop = haut; Object.keys(defil).forEach((id) => { const l = zone.querySelector('#' + CSS.escape(id) + ' .liste'); if (l) l.scrollTop = defil[id]; });
    suivreDefilement();
  }
  async function charger() {
    if (enCharge) return; enCharge = true; message = ''; releve = null; dessiner();
    try {
      const perso = choix.scope === 'perso';
      let p = await profilUlyss(perso ? '' : choix.scope || '', choix.ste || '');
      // Tableau personnel de la personne connectée (serveur tableaux/) ; sans serveur ou sans tableau : profils d'Ulyss.
      try { const t = utilisateur ? await serveurTableaux({ action: 'lire', personne: utilisateur }) : null; tableau = t && t.tableau && t.tableau.blocs && t.tableau.blocs.length ? t.tableau : null; alerteTableau = ''; } catch (e) { tableau = null; alerteTableau = 'Votre tableau personnel n\'a pas pu être lu (' + e.message + ') : profil d\'Ulyss affiché à la place.'; }
      if (tableau && !choix.scope && !choix.vu) choix.scope = 'perso';
      if (choix.scope === 'perso' && !tableau) choix.scope = '';
      // Profil ou société gardés sur le poste mais plus proposés par Ulyss : retour au tableau de bord par défaut.
      if ((choix.scope && choix.scope !== 'perso' && !p.profils.some((x) => x[0] === choix.scope)) || (choix.ste && !p.structures.some((x) => x[0] === choix.ste))) { choix.scope = ''; choix.ste = ''; p = await profilUlyss('', ''); }
      profil = { ...p, structures: p.structures.map((x) => [x[0], nomSte(x[1])]), profils: (tableau ? [['perso', 'Mon tableau']] : []).concat(p.profils), scope: choix.scope === 'perso' ? 'perso' : p.scope };
      try { localStorage.setItem(CLE_CHOIX, JSON.stringify({ scope: choix.scope || '', ste: choix.ste || '', vu: !!choix.vu })); } catch (e) {}
      const sid = (u) => (choix.ste ? u + (u.indexOf('?') >= 0 ? '&' : '?') + 'structure_id=' + encodeURIComponent(choix.ste) : u);
      // 02/12/2026 : bloc « Maintenances prévues » (extension) ajouté au profil Exploitation d'Ulyss.
      // 03/12/2026 : bloc « Factures impayées + 30 jours » ajouté aux profils Comptabilité et Assistante (ceux qui portent le
      // bloc « Règlement en attente » d'Ulyss).
      let cadresProfil = p.scope === 'exploitation' && !p.cadres.some((c) => c.id === 'x-maintenances') ? p.cadres.concat([{ id: 'x-maintenances', src: '', large: false }]) : p.cadres;
      // 11/12/2026 : bloc « Mails des boîtes contact » en tête du profil Assistante (le bureau traite les mails).
      if (p.scope === 'assistant' && !cadresProfil.some((c) => c.id === 'x-mails')) cadresProfil = [{ id: 'x-mails', src: '', large: true }].concat(cadresProfil);
      // 21/12/2026 : bloc « Déplacements » (phases cochées « Déplacement ») ajouté aux profils Exploitation et Direction.
      if ((p.scope === 'exploitation' || p.scope === 'direction') && !cadresProfil.some((c) => c.id === 'x-deplacements')) cadresProfil = cadresProfil.concat([{ id: 'x-deplacements', src: '', large: true }]);
      if ((p.scope === 'assistant' || p.scope === 'direction') && !cadresProfil.some((c) => c.id === 'x-ressenti')) cadresProfil = cadresProfil.concat([{ id: 'x-ressenti', src: '', large: true }]);
      if (p.scope === 'exploitation' && !cadresProfil.some((c) => c.id === 'x-charge')) cadresProfil = cadresProfil.concat([{ id: 'x-charge', src: '', large: false }]);
      if ((p.scope === 'comptability' || p.scope === 'assistant') && !cadresProfil.some((c) => c.id === 'x-impayes')) cadresProfil = cadresProfil.concat([{ id: 'x-impayes', src: '', large: false }]);
      const liste = profil.scope === 'perso' ? tableau.blocs.map((x) => ({ id: x.id, src: CATALOGUE[x.id] ? sid(CATALOGUE[x.id]) : '', large: x.t === 'plein', perso: true })) : cadresProfil, lus = new Array(liste.length); let i = 0;
      const ouvrier = async () => { while (i < liste.length) { const n = i++, b = liste[n]; try { if (/^x-/.test(b.id)) lus[n] = await blocExtension(b.id, utilisateur); else if (!b.src) throw new Error('bloc inconnu d\'Ulyss'); else lus[n] = lireBloc(b.id, await html(b.src, b.id)); } catch (e) { lus[n] = { id: b.id, titre: COURTS[b.id] || b.id, total: null, colonnes: [], lignes: [], chiffres: [], graphiques: [], menus: [], gros: '', note: '', erreur: String(e.message || e) }; } lus[n].src = b.src; lus[n].large = b.large; if (b.perso) lus[n].demi = !b.large; } };
      await Promise.all([ouvrier(), ouvrier(), ouvrier()]);
      lus.forEach((b) => { if (b.id === 'conversion-rate' && !b.erreur) Object.assign(b, { gros: '…', note: 'calcul en cours…', graphiques: [], menus: [] }); });
      blocs = lus; quand = new Date();
    } catch (e) { message = 'Tableau de bord d\'Ulyss illisible : ' + (e.message || e) + '.'; }
    enCharge = false; dessiner();
    if (blocs) { chercherSocietes(blocs, poserBadges); suivisEchanges(blocs); photosSav(blocs); const t = blocs.find((b) => b.id === 'conversion-rate' && !b.erreur); if (t) tauxReel(t); }
  }
  function caler() { if (!ecran) return; const sb = document.getElementById('global-sidebar'), zone = ecran.shadowRoot.querySelector('.page'); if (zone) zone.style.left = (sb ? Math.round(sb.getBoundingClientRect().right) : 0) + 'px'; }
  let veille = null;
  function monter() {
    if (ecran && ecran.isConnected) return;
    ecran = el('div', { id: ID_ECRAN }); document.body.append(ecran);
    ecran.attachShadow({ mode: 'open' }).append(el('style', {}, CSS_ECRAN), el('div', { class: 'page', role: 'main', 'aria-label': 'Dashboard V2' }));
    caler(); window.addEventListener('resize', caler); window.addEventListener('resize', reDessin);
    const sb = document.getElementById('global-sidebar'); if (sb && window.ResizeObserver) { veille = new ResizeObserver(caler); veille.observe(sb); }
    let attente = false; ecran.shadowRoot.querySelector('.page').addEventListener('scroll', () => { if (attente) return; attente = true; requestAnimationFrame(() => { attente = false; suivreDefilement(); }); }, { passive: true });
    ecran.shadowRoot.addEventListener('click', (e) => { if (menuHamb && !(e.composedPath && e.composedPath().some((n) => n.classList && n.classList.contains('hamb')))) { menuHamb = false; dessiner(); } });
    ecran.shadowRoot.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menuHamb) { menuHamb = false; dessiner(); } });
    dessiner(); charger();
  }
  let attenteResize = null;
  function reDessin() { clearTimeout(attenteResize); attenteResize = setTimeout(() => { if (ecran) dessiner(); }, 250); }
  function demonter() { if (veille) { veille.disconnect(); veille = null; } window.removeEventListener('resize', caler); window.removeEventListener('resize', reDessin); if (ecran) { ecran.remove(); ecran = null; if (window.__extUlyssPlacerVersion) setTimeout(window.__extUlyssPlacerVersion, 0); } const e = document.getElementById(ID_ENTREE); if (e) e.classList.remove('active'); if (window.__extUlyssEcranQuitte) window.__extUlyssEcranQuitte(); }
  /*
   * 11/12/2026, 11 h 39 (Guillaume) : « le bouton dashboard V2 vienne remplacer le dashboard initial d'Ulyss… quand les gens
   * ouvrent Ulyss, ils tombent directement sur le dashboard V2 ». Sur /dashboard (page d'accueil d'Ulyss), le V2 s'ouvre
   * d'office ; le lien « Dashboard » de la barre latérale ouvre le V2 ; l'entrée « Dashboard V2 » séparée est masquée.
   * Ancien tableau de bord : menu ☰ du V2 → « Tableau de bord d'origine d'Ulyss » (une fois, mémoire de l'onglet).
   * Uniquement pour les postes où le module Dashboard V2 est actif (le script s'arrête avant sinon).
   */
  const CLE_ANCIEN = 'ext-ulyss-dashboard-ancien';
  const estAccueil = () => /^\/(dashboard\/?)?$/.test(location.pathname);
  function remplacerAccueil() {
    if (!estAccueil() || location.hash === ANCRE) return;
    let ancien = false; try { ancien = sessionStorage.getItem(CLE_ANCIEN) === '1'; if (ancien) sessionStorage.removeItem(CLE_ANCIEN); } catch (x) {}
    if (ancien) { vuAncien = location.pathname + location.search; return; }
    if (vuAncien === location.pathname + location.search) return;   // ancien demandé : on le laisse tant qu'on reste sur cette page
    history.replaceState(history.state, '', location.pathname + location.search + ANCRE);
  }
  let vuAncien = '';
  function brancherLienDashboard() {
    const zone = document.querySelector('#global-sidebar .discret-scroll') || document.getElementById('global-sidebar');
    const lien = zone && [...zone.querySelectorAll(':scope > a.sidebar-link')].find((a) => /^\/dashboard\/?(\?|$)/.test(a.getAttribute('href') || ''));
    if (!lien || lien.dataset.extV2) return;
    lien.dataset.extV2 = '1'; lien.title = 'Dashboard (Dashboard V2 de l\'Extension Ulyss)';
    lien.addEventListener('click', (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; e.preventDefault(); e.stopPropagation(); vuAncien = ''; if (location.hash !== ANCRE) history.pushState(history.state, '', location.pathname + location.search + ANCRE); suivreAdresse(); }, true);
    const v2 = document.getElementById(ID_ENTREE); if (v2) v2.style.display = 'none';
  }
  function lienDuModule() {
    const zone = document.querySelector('#global-sidebar .discret-scroll') || document.getElementById('global-sidebar');
    const dash = zone && [...zone.querySelectorAll(':scope > a.sidebar-link')].find((a) => a.dataset.extV2);
    return dash || document.getElementById(ID_ENTREE);   // le lien « Dashboard » d'Ulyss quand le V2 le remplace, sinon l'entrée V2
  }
  function suivreAdresse() {
    if (location.hash === ANCRE) {
      monter(); const e = document.getElementById(ID_ENTREE), l = lienDuModule();
      if (e && e !== l) e.classList.remove('active');
      if (window.__extUlyssEcranActif) window.__extUlyssEcranActif(l, 'Ulyss - Tableau de bord'); else if (l) l.classList.add('active');
    } else if (ecran) demonter();
  }
  /** Entrée de la barre latérale, juste sous « Dashboard ». */
  function insererEntree() {
    if (document.getElementById(ID_ENTREE)) return;
    const zone = document.querySelector('#global-sidebar .discret-scroll') || document.getElementById('global-sidebar');
    const liens = zone ? [...zone.querySelectorAll(':scope > a.sidebar-link')] : [];
    if (!liens.length) return;
    const r = document.createElement('a');
    r.id = ID_ENTREE; r.href = ANCRE; r.className = 'sidebar-link';
    r.title = 'Dashboard V2 : le tableau de bord d\'Ulyss, remis en forme (Extension Ulyss)';
    r.innerHTML = '<div class="text-3xl mr-3.75"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" style="display:block;margin:3px 0"><rect x="4" y="4" width="7" height="9" rx="1.5"/><rect x="13" y="4" width="7" height="5" rx="1.5"/><rect x="13" y="11" width="7" height="9" rx="1.5"/><rect x="4" y="15" width="7" height="5" rx="1.5"/></svg></div><div class="reductible">Dashboard V2</div>';
    r.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (location.hash !== ANCRE) history.pushState(history.state, '', location.pathname + location.search + ANCRE); suivreAdresse(); });
    liens[0].insertAdjacentElement('afterend', r);
    zone.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a.sidebar-link'); if (a && a.id !== ID_ENTREE && ecran) { if (!/^ext-ulyss-/.test(a.id)) history.replaceState(history.state, '', location.pathname + location.search); demonter(); } }, true);
  }
  if (window.__extUlyssDashboard2Essai) Object.assign(window.__extUlyssDashboard2Essai, { lireBloc });
  /* Pastille du mail réduit sur TOUT Ulyss (15/12/2026, 10 h 58, Guillaume : « il faut vraiment que ce soit un bouton flottant et
     peu importe où on se dirige dans l'outil Ulyss, ça reste flottant en bas à droite »). Dans un même onglet, la navigation
     d'Ulyss (Turbo) garde la fenêtre réduite telle quelle. Mais un rechargement complet (F5, lien qui recharge la page, nouvel
     onglet) la perdait. Le mail réduit est donc mémorisé (localStorage : id, objet, fiches ouvertes et champs saisis). Si la
     fenêtre vivante n'existe plus, une pastille de secours est posée à la racine de la page, en bas à droite. Un clic affiche
     Dashboard V2 sans recharger, rouvre le mail, rouvre les fiches et remet les champs. */
  const CLE_REDUIT = 'ext-ulyss-mail-reduit', ID_SECOURS = 'ext-ulyss-mail-secours';
  /* Nouveau mail réduit (16/12/2026, 16 h 42) : brouillon mémorisé et pastille de secours après un rechargement complet.
     Les deux pastilles (mail reçu, nouveau mail) se rangent l'une au-dessus de l'autre. */
  const CLE_NOUVEAU = 'ext-ulyss-nouveau-reduit', ID_SECOURS_N = 'ext-ulyss-nouveau-secours';
  const lireNouveau = () => { try { const v = JSON.parse(localStorage.getItem(CLE_NOUVEAU) || 'null'); return v && Date.now() - (v.quand || 0) < 12 * 3600e3 ? v : null; } catch (e) { return null; } };
  const ecrireNouveau = (v) => { try { if (v) localStorage.setItem(CLE_NOUVEAU, JSON.stringify(v)); else localStorage.removeItem(CLE_NOUVEAU); } catch (e) { /* stockage indisponible */ } };
  window.__extUlyssNouveauReduit = { lire: lireNouveau, ecrire: ecrireNouveau };
  const nouveauVisible = () => { const h = document.getElementById('ext-ulyss-nouveau-flottant'); return !!(h && h.shadowRoot && [...h.shadowRoot.children].some((z) => z.title === 'Rouvrir le nouveau mail')) || !!document.getElementById(ID_SECOURS_N); };
  window.__extUlyssPastilleNouveau = nouveauVisible;
  const poserSecoursNouveau = () => {
    const v = lireNouveau(), vieux = document.getElementById(ID_SECOURS_N);
    const vivant = (() => { const h = document.getElementById('ext-ulyss-nouveau-flottant'); return !!(h && h.isConnected); })();
    if (!v || v.rouvrir || vivant) { if (vieux) vieux.remove(); return; }
    if (vieux && vieux.isConnected) return;
    const h = document.createElement('div'); h.id = ID_SECOURS_N;
    const r = h.attachShadow({ mode: 'open' });
    let arme = false;
    const fermer = el('button', { type: 'button', title: 'Oublier ce nouveau mail (rien n\'est envoyé, ce qui a été saisi sera perdu)', style: 'border:0;background:rgba(255,255,255,.16);color:#fff;border-radius:8px;cursor:pointer;padding:3px 9px;font:inherit;font-size:12px;white-space:nowrap',
      onclick: (e) => { e.stopPropagation(); if (!arme) { arme = true; fermer.textContent = 'Fermer sans garder ?'; fermer.style.background = '#b91c1c'; setTimeout(() => { arme = false; fermer.textContent = '✕'; fermer.style.background = 'rgba(255,255,255,.16)'; }, 4000); return; } ecrireNouveau(null); h.remove(); } }, '✕');
    const mailPresent = !!document.getElementById(ID_SECOURS) || pastilleVivante();
    r.append(el('div', { title: 'Rouvrir le nouveau mail', style: 'position:fixed;right:18px;bottom:' + (mailPresent ? 82 : 18) + 'px;z-index:2147483000;display:flex;align-items:center;gap:9px;max-width:440px;background:#111a66;color:#fff;border-radius:14px;padding:10px 12px;box-shadow:0 10px 30px rgba(15,23,42,.35);font-family:Manrope,system-ui,-apple-system,\'Segoe UI\',Arial,sans-serif;cursor:pointer',
      onclick: () => {
        const w = lireNouveau(); if (!w) { h.remove(); return; }
        w.rouvrir = true; ecrireNouveau(w); h.remove();
        setTimeout(() => { const z = lireNouveau(); if (z && z.rouvrir) { z.rouvrir = false; ecrireNouveau(z); poserSecoursNouveau(); } }, 20000);
        if (window.__extUlyssRouvrirNouveau && window.__extUlyssRouvrirNouveau()) return;
        if (location.hash !== ANCRE) history.pushState(history.state, '', location.pathname + location.search + ANCRE);
        suivreAdresse();
      } },
      el('span', { style: 'font-size:16px' }, '✎'),
      el('span', { style: 'min-width:0;display:flex;flex-direction:column' },
        el('span', { style: 'font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, (v.objet || '').trim() || 'Nouveau mail (sans objet)'),
        el('span', { style: 'font-size:11.5px;opacity:.75' }, 'Nouveau mail réduit — cliquer pour le rouvrir' + (v.pj ? ' (pièces jointes à rejoindre)' : ''))),
      fermer));
    document.documentElement.appendChild(h);
  };
  const lireReduit = () => { try { const v = JSON.parse(localStorage.getItem(CLE_REDUIT) || 'null'); return v && v.id && Date.now() - (v.quand || 0) < 12 * 3600e3 ? v : null; } catch (e) { return null; } };
  const ecrireReduit = (v) => { try { if (v) localStorage.setItem(CLE_REDUIT, JSON.stringify(v)); else localStorage.removeItem(CLE_REDUIT); } catch (e) { /* stockage indisponible */ } };
  const pastilleVivante = () => { const h = document.getElementById('ext-ulyss-mail-flottant'); return !!(h && h.shadowRoot && [...h.shadowRoot.children].some((z) => z.title === 'Rouvrir le mail')); };
  window.__extUlyssMailReduit = { lire: lireReduit, ecrire: ecrireReduit };
  const poserSecours = () => {
    const v = lireReduit(), vieux = document.getElementById(ID_SECOURS);
    if (!v || v.rouvrir || pastilleVivante() || window.__extUlyssMailOuvert) { if (vieux) vieux.remove(); return; }
    if (vieux && vieux.isConnected) return;
    const h = document.createElement('div'); h.id = ID_SECOURS;
    const r = h.attachShadow({ mode: 'open' });
    let arme = false;
    const fermer = el('button', { type: 'button', title: 'Oublier ce mail réduit (ce qui a été saisi sera perdu)', style: 'border:0;background:rgba(255,255,255,.16);color:#fff;border-radius:8px;cursor:pointer;padding:3px 9px;font:inherit;font-size:12px;white-space:nowrap',
      onclick: (e) => { e.stopPropagation(); if (!arme) { arme = true; fermer.textContent = 'Fermer sans garder ?'; fermer.style.background = '#b91c1c'; setTimeout(() => { arme = false; fermer.textContent = '✕'; fermer.style.background = 'rgba(255,255,255,.16)'; }, 4000); return; } ecrireReduit(null); h.remove(); } }, '✕');
    r.append(el('div', { title: 'Rouvrir le mail', style: 'position:fixed;right:18px;bottom:' + (nouveauVisible() ? 82 : 18) + 'px;z-index:2147483000;display:flex;align-items:center;gap:9px;max-width:440px;background:#111a66;color:#fff;border-radius:14px;padding:10px 12px;box-shadow:0 10px 30px rgba(15,23,42,.35);font-family:Manrope,system-ui,-apple-system,\'Segoe UI\',Arial,sans-serif;cursor:pointer',
      onclick: () => {
        const w = lireReduit(); if (!w) { h.remove(); return; }
        w.rouvrir = true; ecrireReduit(w); h.remove();
        // Garde-fou : si le mail ne s'est pas rouvert (Dashboard V2 indisponible…), la pastille revient au bout de 20 s.
        setTimeout(() => { const z = lireReduit(); if (z && z.rouvrir && !window.__extUlyssMailOuvert) { z.rouvrir = false; ecrireReduit(z); poserSecours(); } }, 20000);
        if (window.__extUlyssRouvrirMail && window.__extUlyssRouvrirMail()) return;   // Dashboard V2 déjà affiché, bloc des mails prêt
        if (location.hash !== ANCRE) history.pushState(history.state, '', location.pathname + location.search + ANCRE);
        suivreAdresse();
      } },
      el('span', { style: 'font-size:16px' }, '📧'),
      el('span', { style: 'min-width:0;display:flex;flex-direction:column' },
        el('span', { style: 'font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, v.objet || '(sans objet)'),
        el('span', { style: 'font-size:11.5px;opacity:.75' }, 'Mail réduit — cliquer pour le rouvrir')),
      fermer));
    document.documentElement.appendChild(h);
  };
  const poser = () => { insererEntree(); brancherLienDashboard(); remplacerAccueil(); suivreAdresse(); poserSecours(); poserSecoursNouveau(); };
  document.addEventListener('turbo:load', poser);
  window.addEventListener('hashchange', suivreAdresse); window.addEventListener('popstate', suivreAdresse);
  let prevu = false;
  (window.__extUlyssSurveiller || ((f, o) => new MutationObserver(f).observe(document.documentElement, o && o.attributs ? { childList: true, subtree: true, attributes: true, attributeFilter: o.attributs } : { childList: true, subtree: true })))(() => { if (prevu) return; prevu = true; requestAnimationFrame(() => { prevu = false; insererEntree(); brancherLienDashboard(); poserSecours(); }); });
  window.addEventListener('storage', (e) => { if (e.key === CLE_REDUIT) poserSecours(); if (e.key === CLE_NOUVEAU) poserSecoursNouveau(); });
  poser();
})();
