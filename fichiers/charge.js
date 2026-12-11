/*
 * Extension Ulyss — « Taux de charge » du Planning (26/11/2026, demande de Guillaume).
 * Bouton dans le Planning : calendrier des semaines à venir, une case par jour ouvré, avec le nombre de déménageurs
 * encore libres (compteur d'Ulyss, toutes sociétés du groupe confondues) et une couleur :
 *   rouge = peu chargé … vert = au plus près de zéro disponible ; violet = négatif, il manque du monde.
 * Rien ne tourne en fond : Ulyss n'est lu qu'à l'ouverture du calendrier, et seulement pour les jours jamais lus,
 * signalés « à relire » ou trop anciens. Les chiffres sont partagés entre les postes d'un même client par
 * ulyss-software.com/extension-ulyss/charge/ (compartiment déduit de la clé ; chiffres seuls, aucun nom).
 * Relevé staging 26/11/2026 :
 *  - /exploitation_requirements?date=X[&structures[]=N] : en-têtes [id^=exploitation_day_header_AAAA-MM-JJ], bloc de
 *    l'icône .icon-demenageur-print = « journée, matin, après-midi » restants ; identiques quelles que soient les structures ;
 *  - 6 colonnes par page : 2 jours avec les 3 sociétés (~2,6 s), 6 jours ouvrés avec une seule (~5-6 s) → une seule société ;
 *  - week-ends sautés par Ulyss ; rien n'est écrit dans Ulyss.
 */
(() => {
  'use strict';

  const ID_BOUTON = 'ext-ulyss-bouton-charge';
  const HOTES = /^(fraisseix\.staging\.unova\.fr|ulyss\.fr)$/;
  const CHEMIN_PLANNING = /^\/exploitation_requirements(\/affectation)?\/?$/;
  const SEMAINES = 8, SEMAINES_EN_PLUS = 4;
  // Seuils sur les déménageurs libres la journée (réglables) : en dessous de 0 violet, puis vert, jaune, orange, rouge.
  const SEUILS = [
    // Rendu adouci le 26/11/2026 (« trop flashy ») : fond pastel, chiffre dans la teinte foncée, liseré de couleur.
    { max: -1, nom: 'Il manque du monde', fond: '#f3e8ff', texte: '#6b21a8', trait: '#9333ea' },
    { max: 2, nom: 'Plein ou presque', fond: '#e3f6ea', texte: '#166534', trait: '#22a35a' },
    { max: 5, nom: 'Bien chargé', fond: '#fdf6d3', texte: '#7a5a05', trait: '#e2b100' },
    { max: 9, nom: 'Moyennement chargé', fond: '#ffeede', texte: '#9a4a12', trait: '#f08a3c' },
    { max: Infinity, nom: 'Peu chargé', fond: '#fdecec', texte: '#a12a2a', trait: '#e25c5c' },
  ];
  const seuil = (n) => SEUILS.find((s) => n <= s.max);
  // Alerte d'équilibrage (demande du 26/11/2026) : 6 déménageurs ou plus libres sur une seule demi-journée → petit panneau
  // sur la case, pour inviter à répartir la charge entre le matin et l'après-midi.
  const ALERTE_DEMI = 6;
  const PANNEAU = '<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2 22 20.5H2z" fill="#f59e0b" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 9.5v5.2" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="17.6" r="1.25" fill="#fff"/></svg>';
  // Relecture de sécurité (changements faits hors extension : absences, postes sans extension)
  const DELAI_PROCHE = 2 * 3600, DELAI_LOIN = 24 * 3600, JOURS_PROCHES = 15;
  // Intérimaires (demande du 26/11/2026) : nombre de temporaires présents dans les effectifs du jour. Relevé production 26/11 :
  // vue d'affectation du jour (non compacte, ~5 s), panneau [data-type=collaborator][data-id] ; la couleur de fond est celle
  // de la société — [Limo Dem] les intérimaires sont rattachés à SAS LIMO DEM, fond gris « #00000050 » ; les fiches EXT n'y
  // figurent pas. « Pris » = bloc intérieur .border-card-grey. Une page d'Ulyss par jour : lu d'office pour les seuls
  // INTERIM_JOURS prochains jours ouvrés, au plus une fois par 24 h ; au-delà, à la demande (clic sur la case).
  const INTERIM_JOURS = 10, INTERIM_DELAI = 24 * 3600;
  const FOND_INTERIM = /background-color:\s*#000000/i;

  const EXT = (() => { try { return typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id ? chrome.runtime : null; } catch (e) { return null; } })();
  function demander(msg) {
    if (window.__extUlyssRdvEssai) return window.__extUlyssRdvEssai(msg);
    return new Promise((ok) => {
      try { EXT.sendMessage(msg, (r) => { void chrome.runtime.lastError; ok(r || { ok: false, motif: "l'extension ne répond pas (recharger la page)" }); }); }
      catch (e) { ok({ ok: false, motif: "l'extension a été mise à jour : recharger la page" }); }
    });
  }
  /** Appel du serveur. silencieux = ne jamais demander le code d'accès (signalements faits en passant). */
  async function serveur(donnees, silencieux) {
    const r = await demander({ type: 'gc-rdv', cible: 'charge', donnees: { instance: location.hostname, ...donnees } });
    if (r && !r.ok && r.motif === 'code') {
      if (silencieux || !window.__gcDemanderCode) throw new Error('code');
      await new Promise((ok) => window.__gcDemanderCode(ok));
      return serveur(donnees, true);
    }
    if (!r || !r.ok) throw new Error((r && r.motif) || 'pas de réponse');
    if (!r.corps || !r.corps.ok) throw new Error((r.corps && r.corps.erreur) || 'réponse illisible (code ' + r.statut + ')');
    return r.corps;
  }

  // ---------------------------------------------------------------------------
  // Dates (tout en AAAA-MM-JJ, sans fuseau)
  // ---------------------------------------------------------------------------
  const iso = (d) => d.toISOString().slice(0, 10);
  const jour = (s) => new Date(s + 'T12:00:00Z');
  const plus = (s, n) => { const d = jour(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const ouvre = (s) => { const n = jour(s).getUTCDay(); return n >= 1 && n <= 5; };
  const lundi = (s) => plus(s, -((jour(s).getUTCDay() + 6) % 7));
  function aujourdhui() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  function plage(debut, fin, plafond = 90) { const l = []; for (let d = debut, i = 0; d <= fin && i < plafond; d = plus(d, 1), i++) l.push(d); return l; }

  // ---------------------------------------------------------------------------
  // Lecture d'Ulyss
  // ---------------------------------------------------------------------------
  /** Compteurs « déménageurs » des en-têtes de jour d'une page du Planning : { 'AAAA-MM-JJ': {j, m, a} } */
  function compteurs(doc) {
    const r = {};
    doc.querySelectorAll('[id^="exploitation_day_header_"]').forEach((e) => {
      const date = e.id.slice(-10), icone = e.querySelector('.icon-demenageur-print');
      const n = icone && icone.parentElement ? (icone.parentElement.textContent.match(/-?\d+/g) || []).map(Number) : [];
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && n.length >= 3) r[date] = { j: n[0], m: n[1], a: n[2] };
    });
    return r;
  }
  /** Une société à afficher : la page montre alors 6 jours au lieu de 2 (les compteurs, eux, valent pour tout le groupe). */
  function uneStructure(doc) {
    const a = doc.querySelector('a[href*="/exploitation_requirements/new"][href*="structure_id="]');
    const m = a && (a.getAttribute('href').match(/structure_id=(\d+)/) || [])[1];
    return m || '';
  }
  // Une seule lecture du Planning à la fois, que la demande vienne de la fenêtre ou du préchargement du matin.
  let chaine = Promise.resolve();
  const enSerie = (f) => { const p = chaine.then(f, f); chaine = p.catch(() => {}); return p; };
  async function lirePage(date, structure) {
    const html = await enSerie(() => fetch(`/exploitation_requirements?date=${date}` + (structure ? `&structures%5B%5D=${structure}` : ''), { credentials: 'same-origin' }).then((r) => { if (!r.ok) throw new Error('Planning : ' + r.status); return r.text(); }));
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return { jours: compteurs(doc), structure: uneStructure(doc) };
  }

  /** Un jour entier par la vue d'affectation : compteurs du jour + intérimaires présents (i) et déjà pris (ip). */
  async function lireJourComplet(date) {
    const html = await enSerie(() => fetch(`/exploitation_requirements/affectation?date=${date}`, { credentials: 'same-origin' }).then((r) => { if (!r.ok) throw new Error('Planning : ' + r.status); return r.text(); }));
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const gens = [...doc.querySelectorAll('[data-type="collaborator"][data-id]')];
    if (!gens.length) return null;   // panneau absent : on ne conclut pas « zéro intérimaire »
    const interim = gens.filter((g) => FOND_INTERIM.test(g.getAttribute('style') || ''));
    return { compteurs: compteurs(doc)[date] || null, i: interim.length, ip: 0 };
  }

  // ---------------------------------------------------------------------------
  // Fenêtre
  // ---------------------------------------------------------------------------
  const CSS = `
    :host{all:initial}
    .voile{position:fixed;inset:0;background:rgba(15,23,42,.38);backdrop-filter:blur(2px);z-index:2147483000;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:40px 12px;font-family:Inter,'Segoe UI',system-ui,-apple-system,Arial,sans-serif}
    .fen{background:#fff;width:min(720px,100%);border-radius:18px;box-shadow:0 24px 60px rgba(15,23,42,.22);color:#1f2a44;font-size:13px;overflow:hidden}
    .tete{display:flex;justify-content:space-between;align-items:center;padding:18px 22px 6px}
    .mode{display:inline-flex;background:#f1f5f9;border-radius:10px;padding:3px;gap:2px;margin-right:10px} .mode button{border:0;background:none;border-radius:8px;padding:6px 11px;font:inherit;font-size:12.5px;font-weight:600;color:#475569;cursor:pointer} .mode button[aria-pressed="true"]{background:#fff;color:#0f172a;box-shadow:0 1px 3px rgba(15,23,42,.12)}
    .case .iq{font-size:10.5px;opacity:.75;margin-top:1px} .case.sansi .n::after{content:'?';font-size:12px;opacity:.6;margin-left:2px;vertical-align:super}
    .tete b{font-size:17px;font-weight:600;letter-spacing:-.2px} .tete small{display:block;font-size:12px;color:#64748b;font-weight:400;margin-top:2px}
    .x{background:none;border:0;font-size:18px;cursor:pointer;color:#94a3b8;border-radius:8px;width:32px;height:32px} .x:hover{background:#f1f5f9;color:#475569}
    .corps{padding:12px 22px 16px;max-height:70vh;overflow:auto}
    .grille{display:grid;grid-template-columns:64px repeat(5,1fr);gap:8px;align-items:stretch}
    .ent{font-size:11px;color:#94a3b8;text-align:center;font-weight:600;letter-spacing:.6px;text-transform:uppercase;padding-bottom:2px}
    .sem{font-size:12px;font-weight:700;color:#64748b;display:flex;align-items:center;font-variant-numeric:tabular-nums}
    .case{border-radius:12px;padding:8px 10px 7px 12px;min-height:60px;display:flex;flex-direction:column;justify-content:space-between;background:#f6f8fb;color:#94a3b8;transition:transform .12s,box-shadow .12s}
    .case .d{font-size:11px;font-weight:500;display:flex;justify-content:space-between;align-items:center;min-height:16px}
    .case .d>span:first-child{opacity:.75}
    .alerte{display:inline-flex;filter:drop-shadow(0 1px 1.5px rgba(120,70,0,.35))}
    .case{position:relative} .case .alerte{position:absolute;top:6px;right:7px} .case .alerte svg{width:30px;height:30px}
    .leg .alerte{vertical-align:-3px;margin-right:5px}
    .case .n{font-size:22px;font-weight:650;line-height:1.05;letter-spacing:-.5px;font-variant-numeric:tabular-nums}
    .case .s{font-size:10.5px;opacity:.8;min-height:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .case.passe{background:transparent;color:#cbd5e1} .case.passe .d{opacity:.6}
    .case.auj{outline:2px solid #1f2a44;outline-offset:2px}
    .case.attente .n{font-size:13px;font-weight:400}
    .leg{display:flex;flex-wrap:wrap;gap:8px 16px;margin-top:16px;padding-top:12px;border-top:1px solid #eef2f7;font-size:11.5px;color:#64748b}
    .leg i{display:inline-block;width:14px;height:12px;border-radius:4px;margin-right:6px;vertical-align:-2px}
    .leg .note{flex-basis:100%;color:#94a3b8}
    .pied{display:flex;gap:10px;align-items:center;padding:12px 22px;border-top:1px solid #eef2f7;background:#fbfcfe}
    .msg{flex:1;font-size:12px;color:#64748b} .err{color:#b91c1c}
    .btn{border:1px solid #dbe2ec;background:#fff;border-radius:10px;padding:8px 14px;cursor:pointer;font-size:12.5px;color:#1f2a44;font-family:inherit} .btn:hover{border-color:#b8c4d6}
    .btn:disabled{opacity:.5;cursor:default}
    .bulle{position:fixed;display:none;z-index:2147483001;pointer-events:none;align-items:center;gap:14px;padding:12px 18px 12px 16px;border-radius:16px;background:linear-gradient(135deg,#1f2a44,#2d7d8a);color:#fff;box-shadow:0 14px 34px rgba(15,23,42,.35);font-family:Inter,'Segoe UI',system-ui,-apple-system,Arial,sans-serif}
    .bulle .bn{font-size:44px;font-weight:700;line-height:1;letter-spacing:-1.5px;font-variant-numeric:tabular-nums;color:#f3d98b;min-width:34px;text-align:center}
    .bulle .bn.att{font-size:30px;opacity:.7}
    .bulle .bt{display:flex;flex-direction:column;gap:2px} .bulle .bt b{font-size:15px;font-weight:600} .bulle .bt span{font-size:11.5px;opacity:.8;white-space:nowrap}
  `;

  function el(tag, attrs = {}, ...enfants) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v;
      else if (k === 'style') n.style.cssText = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== null) n.setAttribute(k, v);
    }
    enfants.flat().forEach((e) => n.append(e instanceof Node ? e : document.createTextNode(String(e))));
    return n;
  }
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  /** Numéro de semaine ISO 8601 (semaine du lundi au dimanche, S1 = celle du premier jeudi de l'année). */
  const numSemaine = (iso) => { const t = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))); const j = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - j); const a = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - a) / 86400000 + 1) / 7); };
  const court = (s) => `${+s.slice(8)} ${MOIS[+s.slice(5, 7) - 1]}`;

  let ouverte = false;
  async function ouvrir() {
    if (ouverte) return;
    ouverte = true;
    const hote = el('div');
    document.body.append(hote);
    const racine = hote.attachShadow({ mode: 'open' });
    let vivant = true, enLecture = false, semaines = SEMAINES;
    const fermer = () => { vivant = false; ouverte = false; hote.remove(); };

    const auj = aujourdhui(), premierLundi = lundi(auj);
    /* 29/11/2026, 20 h 17 (Guillaume) : un bouton pour retirer du chiffre de chaque jour le nombre d'intérimaires présents au
       Planning, sur toute la période affichée — « savoir combien de personnes il reste vraiment de nos équipes non vendues ».
       Chiffre affiché = libres la journée − intérimaires dans les effectifs du jour (pris ou pas). Les intérimaires étant déjà
       relevés chaque matin pour 8 semaines, ce mode ne coûte aucune lecture de plus ; jours sans nombre connu : lus en série.
       20 h 24 (Guillaume) : « par défaut, affiche la vue avec intérimaires ». Choix gardé sur le poste (nouvelle clé, pour que
       tous les postes repartent sur « Avec intérimaires »).
       02/12/2026, 10 h 57 (Guillaume) : « bascule en vue principale, sans les intérimaires et qu'on aille sélectionner avec
       intérimaire si on souhaite en deuxième vue. » → « Sans intérimaires » par défaut et en premier ; nouvelle clé pour que
       tous les postes repartent sur « Sans intérimaires ». */
    const CLE_MODE = 'ext-ulyss-charge-mode-v3';
    let sansInterim = (() => { try { return localStorage.getItem(CLE_MODE) !== 'brut'; } catch (e) { return true; } })();
    const valeur = (c) => (sansInterim && typeof c.i === 'number' ? c.j - c.i : c.j);
    let connus = {}, heureServeur = Math.floor(Date.now() / 1000), partage = true;
    const vides = new Set();        // jours qu'Ulyss n'affiche pas (non retentés dans cette fenêtre)
    const grille = el('div', { class: 'grille' });
    const bulle = el('div', { class: 'bulle' });
    const msg = el('div', { class: 'msg' });
    const bPlus = el('button', { class: 'btn', onclick: () => { semaines += SEMAINES_EN_PLUS; dessiner(); mettreAJour(false); } }, `+ ${SEMAINES_EN_PLUS} semaines`);
    const bActu = el('button', { class: 'btn', title: 'Relire maintenant dans Ulyss tous les jours affichés', onclick: () => mettreAJour(true) }, 'Actualiser');
    const dire = (t, erreur) => { msg.textContent = t; msg.className = 'msg' + (erreur ? ' err' : ''); };
    const note = el('span', { class: 'note' });
    const majNote = () => { note.textContent = sansInterim ? 'Le chiffre : nos équipes encore libres la journée entière, intérimaires présents au Planning retirés (« ? » : nombre d\'intérimaires pas encore lu). Dessous : libres en plus sur une demi-journée.' : 'Le chiffre : libres la journée entière, intérimaires compris. Dessous : libres en plus sur une demi-journée. Au survol : intérimaires dans les effectifs du jour.'; };
    const modeBox = el('div', { class: 'mode', title: 'Retirer ou non les intérimaires présents au Planning du chiffre de chaque jour' });
    const dessinerMode = () => { modeBox.replaceChildren(...[[true, 'Sans intérimaires'], [false, 'Avec intérimaires']].map(([v, t]) => el('button', { 'aria-pressed': String(sansInterim === v), onclick: () => { if (sansInterim === v) return; sansInterim = v; try { localStorage.setItem(CLE_MODE, v ? 'sans' : 'brut'); } catch (e) {} dessinerMode(); majNote(); dessiner(); if (v) completerInterimaires(); } }, t))); };
    dessinerMode(); majNote();
    /** Mode « sans intérimaires » : lit en série les jours affichés dont le nombre d'intérimaires manque (rare : le relevé du
     *  matin couvre 8 semaines ; surtout après « + 4 semaines »). */
    async function completerInterimaires() {
      if (!sansInterim || !vivant) return;
      const manque = joursAffiches().filter((d) => connus[d] && typeof connus[d].i !== 'number' && !vides.has(d));
      if (manque.length) await lireInterimaires(manque);
    }

    const joursAffiches = () => plage(premierLundi, plus(premierLundi, semaines * 7 - 1), 400).filter((d) => ouvre(d) && d >= auj);
    function perime(d, tout) {
      const c = connus[d];
      if (vides.has(d)) return false;
      if (!c || c.sale) return true;
      if (heureServeur - (c.lu || 0) < 90) return false;   // vient d'être lu (page des intérimaires)
      if (tout) return true;
      const age = heureServeur - (c.lu || 0);
      return age > (d <= plus(auj, JOURS_PROCHES) ? DELAI_PROCHE : DELAI_LOIN);
    }

    function dessiner(enAttente = new Set()) {
      grille.replaceChildren(el('div'), ...['Lun', 'Mar', 'Mer', 'Jeu', 'Ven'].map((j) => el('div', { class: 'ent' }, j)));
      for (let s = 0; s < semaines; s++) {
        const l = plus(premierLundi, s * 7);
        // 03/12/2026, 8 h 11 (Guillaume) : « au lieu de marquer le premier jour de la semaine… la semaine que cela concerne… S1, S2, S3 ».
        grille.append(el('div', { class: 'sem' }, 'S' + numSemaine(l)));
        for (let i = 0; i < 5; i++) {
          const d = plus(l, i), c = connus[d];
          if (d < auj) { grille.append(el('div', { class: 'case passe' }, el('div', { class: 'd' }, court(d)))); continue; }
          const k = el('div', { class: 'case' + (d === auj ? ' auj' : ''), 'data-d': d, onmouseenter: () => survoler(d, k), onmouseleave: () => quitter(d) }, el('div', { class: 'd' }, el('span', {}, court(d))));
          if (c) {
            const sl = seuil(valeur(c));
            if (sansInterim && typeof c.i !== 'number') k.classList.add('sansi');
            k.style.background = sl.fond; k.style.color = sl.texte; k.style.boxShadow = 'inset 3px 0 0 ' + sl.trait;
            const demi = [c.m ? `matin ${c.m > 0 ? '+' : ''}${c.m}` : '', c.a ? `ap.-midi ${c.a > 0 ? '+' : ''}${c.a}` : ''].filter(Boolean).join(' · ');
            k.append(el('div', { class: 'n' }, String(valeur(c))), el('div', { class: 's' }, (enAttente.has(d) ? '↻ ' : '') + demi),
              sansInterim ? el('div', { class: 'iq' }, typeof c.i === 'number' ? (c.i ? `${c.j} − ${c.i} intérim.` : 'aucun intérim.') : 'intérim. à lire') : '');
            const desequilibre = [c.m >= ALERTE_DEMI ? `${c.m} libres le matin` : '', c.a >= ALERTE_DEMI ? `${c.a} libres l'après-midi` : ''].filter(Boolean);
            if (desequilibre.length) {
              const al = el('span', { class: 'alerte' }); al.innerHTML = PANNEAU;
              k.firstChild.append(al);
            }
          } else {
            k.classList.add('attente');
            k.append(el('div', { class: 'n' }, vides.has(d) ? '—' : enAttente.has(d) ? '…' : ''), el('div', { class: 's' }));
          }
          grille.append(k);
        }
      }
      rafraichirBulle();
    }

    // Secours local : un serveur pas encore mis à jour ne garde pas i / ip ; sans cela chaque ouverture relirait tout.
    const CLE_LOCALE = 'ext-ulyss-interimaires';
    function memoInterim(d, v) {
      try { const m = JSON.parse(localStorage.getItem(CLE_LOCALE) || '{}'); Object.keys(m).forEach((k) => { if (k < auj) delete m[k]; }); m[d] = { i: v.i, ip: v.ip, ilu: v.ilu }; localStorage.setItem(CLE_LOCALE, JSON.stringify(m)); } catch (e) { /* sans importance */ }
    }
    function reprendreInterim() {
      try { const m = JSON.parse(localStorage.getItem(CLE_LOCALE) || '{}'); Object.keys(m).forEach((d) => { const c = connus[d]; if (c && d >= auj && (typeof c.i !== 'number' || (c.ilu || 0) < (m[d].ilu || 0))) Object.assign(c, m[d]); }); } catch (e) { /* sans importance */ }
    }
    /** Intérimaires : une page d'Ulyss par jour, en série. Met aussi à jour les compteurs du jour (même page). */
    async function lireInterimaires(dates) {
      if (enLecture) return;
      enLecture = true; bActu.disabled = true; bPlus.disabled = true;
      try {
        for (const [n, d] of dates.entries()) {
          if (!vivant) break;
          dire(`Intérimaires : lecture du ${court(d)}` + (dates.length > 1 ? ` (${n + 1}/${dates.length})` : '') + '…');
          const r = await lireJourComplet(d);
          if (!r) continue;
          const maintenant = Math.floor(Date.now() / 1000);
          const base = r.compteurs ? { ...r.compteurs, lu: maintenant } : connus[d];
          if (!base) continue;
          connus[d] = { ...base, i: r.i, ip: r.ip, ilu: maintenant };
          memoInterim(d, connus[d]);
          heureServeur = Math.max(heureServeur, maintenant);
          if (partage) serveur({ action: 'ecrire', jours: { [d]: { j: connus[d].j, m: connus[d].m, a: connus[d].a, i: r.i, ip: r.ip } } }, true).catch(() => { partage = false; });
          dessiner();
        }
        if (vivant) dire('À jour.');
      } catch (e) {
        if (vivant) dire('Lecture interrompue : ' + e.message, true);
      } finally {
        enLecture = false; bActu.disabled = false; bPlus.disabled = false;
      }
    }
    /** Jours proches dont le nombre d'intérimaires manque ou date de plus de 24 h. */
    function interimairesAFaire(tout) {
      return joursAffiches().slice(0, INTERIM_JOURS).filter((d) => {
        const c = connus[d];
        return !vides.has(d) && (!c || typeof c.i !== 'number' || tout || heureServeur - (c.ilu || 0) > INTERIM_DELAI);
      });
    }

    // Survol d'une case (demande du 26/11/2026, 14 h 23) : une seule information, en grand — le nombre d'intérimaires
    // qui composent les effectifs du jour (pris ou non, peu importe). Aucune autre donnée au survol.
    let survol = '', minuterie = 0;
    function montrerBulle(d, k) {
      const c = connus[d], connu = c && typeof c.i === 'number';
      bulle.replaceChildren(
        el('div', { class: 'bn' + (connu ? '' : ' att') }, connu ? String(c.i) : '…'),
        el('div', { class: 'bt' }, el('b', {}, connu && c.i <= 1 ? 'intérimaire' : 'intérimaires'), el('span', {}, connu ? 'dans les effectifs du ' + court(d) : 'lecture dans Ulyss…')));
      const r = k.getBoundingClientRect();
      bulle.style.display = 'flex';
      const l = bulle.offsetWidth, h = bulle.offsetHeight, haut = r.top - h - 10;
      bulle.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - l - 8, r.left + r.width / 2 - l / 2))) + 'px';
      bulle.style.top = Math.round(haut > 8 ? haut : r.bottom + 10) + 'px';
    }
    function survoler(d, k) {
      survol = d; montrerBulle(d, k);
      clearTimeout(minuterie);
      const c = connus[d];
      // Jour lointain pas encore lu : on le lit si la souris s'y arrête (une page d'Ulyss, ~5 s).
      if (c && typeof c.i !== 'number') minuterie = setTimeout(() => { if (survol === d && !enLecture) lireInterimaires([d]); }, 350);
    }
    function quitter(d) { if (survol === d) { survol = ''; bulle.style.display = 'none'; clearTimeout(minuterie); } }
    function rafraichirBulle() {
      const k = survol ? grille.querySelector(`[data-d="${survol}"]`) : null;
      if (k && k.matches(':hover')) montrerBulle(survol, k); else { survol = ''; bulle.style.display = 'none'; }
    }

    /** Relit dans Ulyss, page par page et jamais en parallèle, les seuls jours périmés. */
    async function mettreAJour(tout) {
      if (enLecture) return;
      // D'abord les intérimaires des jours proches : leur page donne aussi les compteurs de ces jours.
      const proches = interimairesAFaire(tout);
      if (proches.length) await lireInterimaires(proches);
      if (enLecture || !vivant) return;
      enLecture = true; bActu.disabled = true; bPlus.disabled = true;
      try {
        let aLire = joursAffiches().filter((d) => perime(d, tout));
        const total = aLire.length;
        if (!total) dire('À jour.');
        let structure = uneStructure(document);
        while (total && aLire.length && vivant) {
          dessiner(new Set(aLire));
          dire(`Lecture du Planning : ${total - aLire.length}/${total} jour(s)…`);
          const d = aLire[0];
          const page = await lirePage(d, structure);
          structure = structure || page.structure;
          const lus = Object.keys(page.jours).filter((x) => x >= auj);
          if (!page.jours[d]) vides.add(d);
          const maintenant = Math.floor(Date.now() / 1000);
          lus.forEach((x) => { const v = connus[x] || {}; connus[x] = { ...(typeof v.i === 'number' ? { i: v.i, ip: v.ip, ilu: v.ilu } : {}), ...page.jours[x], lu: maintenant }; });
          heureServeur = Math.max(heureServeur, maintenant);
          aLire = aLire.filter((x) => x !== d && !lus.includes(x));
          if (lus.length && partage) {
            const envoi = {}; lus.forEach((x) => { envoi[x] = page.jours[x]; });
            serveur({ action: 'ecrire', jours: envoi }, true).catch(() => { partage = false; });
          }
        }
        if (vivant && total) { dessiner(); dire(partage ? 'À jour.' : 'À jour sur ce poste — partage entre postes pas encore en service.'); }
      } catch (e) {
        if (vivant) { dessiner(); dire('Lecture interrompue : ' + e.message, true); }
      } finally {
        enLecture = false; bActu.disabled = false; bPlus.disabled = false;
      }
      if (vivant) completerInterimaires();
    }

    racine.append(el('style', {}, CSS), el('div', { class: 'voile', onclick: (e) => { if (e.target === e.currentTarget) fermer(); } },
      el('div', { class: 'fen' },
        el('div', { class: 'tete' }, el('b', {}, 'Taux de charge', el('small', {}, 'Déménageurs encore libres par jour, tout le groupe')), el('div', {}, modeBox, el('button', { class: 'x', title: 'Fermer', onclick: fermer }, '✕'))),
        el('div', { class: 'corps' }, grille,
          el('div', { class: 'leg' }, SEUILS.slice().reverse().map((s) => el('span', {}, el('i', { style: 'background:' + s.fond + ';box-shadow:inset 3px 0 0 ' + s.trait }), s.nom)),
            (() => { const a = el('span', {}); a.innerHTML = '<span class="alerte">' + PANNEAU + '</span>' + ALERTE_DEMI + ' libres ou plus sur une demi-journée : charge à équilibrer'; return a; })(),
            note)),
        el('div', { class: 'pied' }, msg, bPlus, bActu))), bulle);
    const surJour = (e) => { if (!vivant) { document.removeEventListener('ext-ulyss-charge-jour', surJour); return; } connus[e.detail.d] = e.detail.v; vides.delete(e.detail.d); if (!enLecture) dessiner(); };
    document.addEventListener('ext-ulyss-charge-jour', surJour);
    dessiner();
    dire('Chargement…');
    try {
      const r = await serveur({ action: 'lire' });
      connus = r.jours || {}; heureServeur = r.maintenant || heureServeur;
      reprendreInterim();
    } catch (e) {
      partage = false;
      if (e.message === 'code') { dire("Code d'accès de l'extension nécessaire.", true); return; }
    }
    if (!vivant) return;
    dessiner();
    mettreAJour(false);
  }

  // ---------------------------------------------------------------------------
  // Préchargement du matin (demande du 26/11/2026, 14 h 33) : le premier poste connecté à Ulyss dans la journée lit, en
  // arrière-plan et une page à la fois, compteurs et intérimaires des SEMAINES à venir (~5 s par jour, un peu plus de
  // 3 minutes), sans attendre que quelqu'un ouvre le calendrier. Le serveur dit « déjà fait » ou « en cours ailleurs » ;
  // un changement de page interrompt la lecture, qui reprend à la page suivante, sur ce poste ou sur un autre.
  // ---------------------------------------------------------------------------
  const CLE_PRECHARGE = 'ext-ulyss-precharge';
  const memo = (v) => { try { if (v) localStorage.setItem(CLE_PRECHARGE, JSON.stringify(v)); return JSON.parse(localStorage.getItem(CLE_PRECHARGE) || '{}'); } catch (e) { return {}; } };
  function idPoste() {
    try { let p = localStorage.getItem('ext-ulyss-poste'); if (!p) { p = 'p' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem('ext-ulyss-poste', p); } return p; } catch (e) { return ''; }
  }
  let prechargeLance = false;
  async function precharger() {
    if (prechargeLance || window.top !== window) return;
    if (window.__extUlyssActif && !window.__extUlyssActif('charge')) return;
    if (!HOTES.test(location.hostname) && !window.__extUlyssRdvEssai) return;
    if (!document.getElementById('global-sidebar')) return;          // pas connecté à Ulyss
    const auj = aujourdhui(), m = memo(), poste = idPoste();
    if (!poste || (m.jour === auj && m.fait) || (m.jour === auj && m.attendre > Date.now())) return;
    prechargeLance = true;
    try {
      const etat = await serveur({ action: 'reserver', poste }, true);
      if (etat.precharge && etat.precharge.fait) { memo({ jour: auj, fait: true }); return; }
      if (!etat.accorde) { memo({ jour: auj, attendre: Date.now() + 3 * 60000 }); return; }   // un autre poste s'en charge
      const minuit = new Date(auj + 'T00:00:00').getTime() / 1000, connus = etat.jours || {};
      const jours = plage(auj, plus(lundi(auj), SEMAINES * 7 - 1), 400).filter((d) => ouvre(d) && !(connus[d] && typeof connus[d].i === 'number' && (connus[d].ilu || 0) >= minuit));
      for (const d of jours) {
        const r = await lireJourComplet(d);
        if (!r || !r.compteurs) continue;                             // jour qu'Ulyss n'affiche pas (férié…)
        const v = { ...r.compteurs, i: r.i, ip: 0 };
        await serveur({ action: 'ecrire', poste, jours: { [d]: v } }, true);
        const maintenant = Math.floor(Date.now() / 1000);
        document.dispatchEvent(new CustomEvent('ext-ulyss-charge-jour', { detail: { d, v: { ...v, lu: maintenant, ilu: maintenant } } }));
      }
      await serveur({ action: 'terminer', poste }, true);
      memo({ jour: auj, fait: true });
    } catch (e) {
      // Code d'accès jamais saisi, serveur pas à jour, page quittée en cours de lecture… : on réessaiera plus tard.
      memo({ jour: auj, attendre: Date.now() + 60000, erreur: String((e && e.message) || e).slice(0, 120) });   // motif gardé pour le diagnostic
    } finally {
      prechargeLance = false;
    }
  }
  // 02/12/2026 : passe par la file du matin (modules.js) — jamais en même temps qu'un autre relevé sur ce poste.
  setTimeout(() => (window.__extUlyssFileMatin || ((n, f) => f()))('charge', precharger), 5000);
  document.addEventListener('turbo:load', () => setTimeout(() => (window.__extUlyssFileMatin || ((n, f) => f()))('charge', precharger), 5000));

  // ---------------------------------------------------------------------------
  // Signaler les jours modifiés (pour que les autres postes les relisent)
  // ---------------------------------------------------------------------------
  function salir(dates) {
    const auj = aujourdhui();
    const l = [...new Set(dates)].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= auj).slice(0, 200);
    if (l.length) serveur({ action: 'salir', dates: l }, true).catch(() => {});
  }
  const MOIS_ULYSS = { janv: 1, jan: 1, févr: 2, fevr: 2, fév: 2, mars: 3, mar: 3, avr: 4, mai: 5, juin: 6, juil: 7, août: 8, aout: 8, sept: 9, sep: 9, oct: 10, nov: 11, déc: 12, dec: 12 };
  function datesEnTetePhase() {
    const titre = document.getElementById('phase-title');
    const bloc = titre && titre.parentElement ? titre.parentElement.querySelector('.ml-2') : null;
    const l = bloc ? [...bloc.textContent.toLowerCase().matchAll(/(\d{1,2})\s+([a-zéû]+)\.?\s+(\d{4})/g)] : [];
    const d = l.map((m) => (MOIS_ULYSS[m[2]] ? `${m[3]}-${String(MOIS_ULYSS[m[2]]).padStart(2, '0')}-${m[1].padStart(2, '0')}` : '')).filter(Boolean);
    return d.length >= 2 ? plage(d[0], d[1]) : [];
  }
  function nbJoursPhase() {
    try { const ev = JSON.parse(document.querySelector('[data-events]').getAttribute('data-events') || '[]'); return Math.max(1, new Set(ev.map((e) => String(e.start).slice(0, 10))).size); } catch (e) { return 1; }
  }
  document.addEventListener('submit', (e) => {
    try {
      const f = e.target; if (!f || !f.getAttribute) return;
      const chemin = new URL(f.getAttribute('action') || '', location.href).pathname;
      const valeurs = [...new FormData(f).values()].filter((v) => typeof v === 'string');
      const dates = valeurs.map((v) => (v.match(/^\d{4}-\d{2}-\d{2}/) || [])[0]).filter(Boolean);
      if (/\/phases\/\d+\/exploitation_requirements(\/validate)?\/?$/.test(chemin)) {
        // Mise au planning ou déplacement d'un chantier : nouveaux jours (week-ends sautés → marge) et anciens jours.
        const n = nbJoursPhase();
        salir(dates.flatMap((d) => plage(d, plus(d, Math.ceil(n * 1.5) + 3))).concat(datesEnTetePhase()));
      } else if (/^\/exploitation_requirements(\/|$)/.test(chemin) && (f.method || '').toLowerCase() !== 'get') {
        const vue = new URLSearchParams(location.search).get('date') || aujourdhui();
        salir(dates.length ? dates : plage(vue, plus(vue, 8)));
      }
    } catch (err) { /* un signalement manqué est rattrapé par la relecture de sécurité */ }
  }, true);
  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest ? e.target.closest('a[data-turbo-method="delete"][href*="/exploitation_requirements/"]') : null;
    if (!a) return;
    const vue = new URLSearchParams(location.search).get('date') || aujourdhui();
    salir(plage(vue, plus(vue, 8)));
  }, true);

  // ---------------------------------------------------------------------------
  // Bouton dans le Planning
  // ---------------------------------------------------------------------------
  function insererBouton() {
    if (!HOTES.test(location.hostname) && !window.__extUlyssRdvEssai) return;
    const b = document.getElementById(ID_BOUTON);
    if (!CHEMIN_PLANNING.test(location.pathname)) { if (b) b.remove(); return; }
    if (b) return;
    // Place (demande du 26/11/2026) : à gauche, juste après le choix de date et de semaine du Planning
    // (div.flex.ml-6 : flèches, form avec input#date[name=date], « Semaine-NN », flèches). À défaut, avant « Ressources ».
    const champDate = document.querySelector('form input[type="date"][name="date"]');
    const groupeDate = champDate && champDate.form && champDate.form.parentElement && champDate.form.parentElement.querySelector(':scope > a.btn') ? champDate.form.parentElement : null;
    const voisin = groupeDate || [...document.querySelectorAll('a.btn')].find((x) => ['ressources', 'visualisation', 'affectation'].includes(x.textContent.trim().toLowerCase()));
    if (!voisin) return;
    const bouton = document.createElement('a');
    bouton.id = ID_BOUTON; bouton.href = '#';
    bouton.className = groupeDate ? 'btn btn-outline ml-4' : 'btn btn-outline mr-3.5';
    if (groupeDate) bouton.style.cssText = 'align-self:flex-start;white-space:nowrap';
    bouton.textContent = 'Taux de charge';
    bouton.title = 'Déménageurs libres par jour sur les semaines à venir (Extension Ulyss)';
    bouton.addEventListener('click', (e) => { e.preventDefault(); ouvrir(); });
    voisin.insertAdjacentElement(groupeDate ? 'afterend' : 'beforebegin', bouton);
  }
  /**
   * Raccourci sur tous les écrans d'Ulyss (demande du 26/11/2026) : une entrée de la barre latérale, entre « Dashboard »
   * et « Collaborateurs », bâtie comme les modules d'Ulyss (a.sidebar-link > div icône .text-3xl.mr-3.75 + div.reductible
   * pour le nom, que la barre masque d'elle-même quand elle est repliée). Même fenêtre que le bouton du Planning.
   */
  const ID_RACCOURCI = 'ext-ulyss-raccourci-charge';
  function insererRaccourci() {
    if (!HOTES.test(location.hostname) && !window.__extUlyssRdvEssai) return;
    if (document.getElementById(ID_RACCOURCI)) return;
    const zone = document.querySelector('#global-sidebar .discret-scroll') || document.getElementById('global-sidebar');
    const liens = zone ? [...zone.querySelectorAll(':scope > a.sidebar-link')] : [];
    if (!liens.length) return;
    const r = document.createElement('a');
    r.id = ID_RACCOURCI; r.href = '#'; r.className = 'sidebar-link';
    r.title = 'Taux de charge : déménageurs libres par jour (Extension Ulyss)';
    r.innerHTML = '<div class="text-3xl mr-3.75"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" style="display:block;margin:3px 0"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M8 16.5v-2.5M12 16.5v-4M16 16.5v-1.5" stroke-width="1.9"/></svg></div><div class="reductible">Taux de charge</div>';
    r.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); ouvrir(); });
    liens[0].insertAdjacentElement('afterend', r);   // juste après le premier module (Dashboard)
  }
  const poser = () => { if (window.__extUlyssActif && !window.__extUlyssActif('charge')) return; insererBouton(); insererRaccourci(); };
  document.addEventListener('turbo:load', poser);
  (window.__extUlyssSurveiller || ((f, o) => new MutationObserver(f).observe(document.documentElement, o && o.attributs ? { childList: true, subtree: true, attributes: true, attributeFilter: o.attributs } : { childList: true, subtree: true })))(poser);
  // ---------------------------------------------------------------------------
  // Calendrier de charge dans la fenêtre « Valider l'organisation » (11/12/2026, Guillaume)
  // ---------------------------------------------------------------------------
  // La fenêtre d'Ulyss (turbo-frame #new_exploitation) ne contient qu'un champ input[type=date][name=date] et « Valider ».
  // On AJOUTE au-dessus du champ un calendrier façon taux de charge (moyens du groupe, 8 semaines, chiffres du serveur
  // « charge », aucune lecture d'Ulyss) ; un clic sur un jour remplit SEULEMENT le champ date — jamais d'envoi : c'est
  // toujours l'utilisateur qui clique « Valider ». Besoin du dossier : data-events de la pré-planification (déménageurs par
  // jour relatif, 1970-01-01 = jour 1). Jours 2, 3… = jours ouvrés suivants (Guillaume : « Ulyss saute les week-ends »).
  const ID_VALID = 'ext-ulyss-charge-valider';
  function besoinDossier() {
    let ev = [];
    try { ev = JSON.parse((document.querySelector('[data-events]') || {}).getAttribute?.('data-events') || '[]'); } catch (e) { ev = []; }
    const parJour = {};
    for (const e of ev) {
      const m = String(e.start || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/), f = String(e.end || '').match(/T(\d{2}):(\d{2})/);
      if (!m) continue;
      const n = parseInt(e.nbEmp, 10) || 0;
      // Dates relatives (1970-01-01 = jour 1) avant la mise au planning ; sinon rang du jour dans la phase.
      const cle = m[1] + '-' + m[2] + '-' + m[3];
      const j = parJour[cle] || (parJour[cle] = { hommes: 0, debut: 24, fin: 0 });
      if (n > 0) { j.hommes = Math.max(j.hommes, n); j.debut = Math.min(j.debut, +m[4] + m[5] / 60); if (f) j.fin = Math.max(j.fin, +f[1] + f[2] / 60); }
    }
    return Object.keys(parJour).sort().map((k) => parJour[k]);   // un jour sans déménageur (trajet seul) reste un jour du chantier
  }
  // Libres utilisables pour un jour, selon la demi-journée occupée par le chantier ce jour-là.
  function libresPour(c, b, sans) {
    let base = sans && typeof c.i === 'number' ? c.j - c.i : c.j;
    if (b && b.hommes && b.fin && b.fin <= 13.01) base += c.m || 0;            // chantier du matin seulement
    else if (b && b.hommes && b.debut >= 12.99 && b.debut < 24) base += c.a || 0; // chantier de l'après-midi seulement
    return base;
  }
  function joursOuvresDepuis(d, n) { const l = []; for (let x = d, k = 0; l.length < n && k < 60; x = plus(x, 1), k++) if (ouvre(x)) l.push(x); return l; }
  async function panneauValider(champ) {
    if (document.getElementById(ID_VALID) || !champ.isConnected) return;
    const zone = el('div', { id: ID_VALID, style: 'margin:0 0 12px;font:13px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#1e293b' },
      el('div', { style: 'font-size:12px;color:#64748b' }, 'Taux de charge : lecture…'));
    (champ.closest('div') || champ).insertAdjacentElement('beforebegin', zone);
    let jours = {};
    try { jours = (await serveur({ action: 'lire' }, true)).jours || {}; }
    catch (e) { zone.replaceChildren(el('div', { style: 'font-size:12px;color:#94a3b8' }, 'Taux de charge indisponible (' + e.message + ') — le calendrier ci-dessous fonctionne comme d\'habitude.')); return; }
    const besoin = besoinDossier(), nb = Math.max(1, besoin.length);
    let sans = true; try { sans = localStorage.getItem('ext-ulyss-charge-mode-v3') !== 'brut'; } catch (e) {}
    const auj = aujourdhui(), lundi0 = lundi(auj);
    let survol = '', choix = /^\d{4}-\d{2}-\d{2}$/.test(champ.value) ? champ.value : '';
    const dm = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
    const JS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
    const jdm = (d) => JS[jour(d).getUTCDay()] + ' ' + dm(d);   // « ven. 18/12 » dans le verdict
    let entetes = [];
    const verdict = (depart) => {
      const js = joursOuvresDepuis(depart, nb);
      return js.map((d, k) => {
        const c = jours[d], b = besoin[k] || { hommes: 0 };
        if (!c || typeof c.j !== 'number') return { d, b: b.hommes, libres: null, reste: null, approx: false };
        const libres = libresPour(c, b, sans);
        return { d, b: b.hommes, libres, reste: libres - b.hommes, approx: sans && typeof c.i !== 'number' };
      });
    };
    const cases = {};   // jour → { boite, sous, ombre } : le survol ne reconstruit rien (sinon la case quitte la page sous la souris)
    let ligneVerdict = null;
    const majSelection = () => {
      const actif = survol || choix, sel = actif ? verdict(actif) : [];
      for (const [d, k] of Object.entries(cases)) {
        const v = sel.find((x) => x.d === d);
        k.boite.style.boxShadow = k.ombre + (v ? ',0 0 0 2px ' + (v.reste !== null && v.reste < 0 ? '#dc2626' : '#111a66') : '');
        if (k.sous) k.sous.textContent = v && v.b ? 'besoin ' + v.b : '';
      }
      let txt, coul = '#475569';
      if (!actif) txt = 'Survolez ou cliquez un jour de départ : les ' + nb + ' jour' + (nb > 1 ? 's' : '') + ' du déménagement (besoin ' + besoin.map((b) => b.hommes).join(' / ') + ' déménageur' + (Math.max(0, ...besoin.map((b) => b.hommes)) > 1 ? 's' : '') + ') s\'affichent, week-ends sautés.';
      else {
        const inconnus = sel.filter((x) => x.reste === null), manques = sel.filter((x) => x.reste !== null && x.reste < 0), approx = sel.some((x) => x.approx);
        txt = (survol && survol !== choix ? 'Départ le ' + jdm(actif) + ' : ' : 'Départ choisi le ' + jdm(actif) + ' : ')
          + (manques.length ? '✖ Il manque ' + manques.map((x) => (-x.reste) + ' personne' + (-x.reste > 1 ? 's' : '') + ' le ' + jdm(x.d)).join(', ')
            : inconnus.length ? '… Pas de chiffre pour ' + inconnus.map((x) => jdm(x.d)).join(', ') + ' (au-delà du relevé)'
              : '✔ Faisable sur ' + (nb > 1 ? 'les ' + nb + ' jours' : 'la journée') + ' (reste ' + sel.map((x) => x.reste).join(' / ') + ')')
          + (approx ? ' — chiffre provisoire (intérimaires pas encore lus)' : '');
        coul = manques.length ? '#b91c1c' : inconnus.length ? '#64748b' : '#166534';
      }
      const cols = new Set(sel.map((x) => (jour(x.d).getUTCDay() + 6) % 7));   // lun = 0
      entetes.forEach((e, k) => { const on = cols.has(k); e.style.background = on ? '#e0e7ff' : ''; e.style.color = on ? '#111a66' : '#475569'; });
      if (ligneVerdict) { ligneVerdict.textContent = txt; ligneVerdict.style.color = coul; ligneVerdict.style.fontWeight = actif ? '600' : '400'; }
    };
    const rendre = () => {
      for (const k of Object.keys(cases)) delete cases[k];
      const g = el('div', { style: 'display:grid;grid-template-columns:30px repeat(5,1fr);gap:3px' },
        el('div'), ...(entetes = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven'].map((j) => el('div', { style: 'font-size:11.5px;font-weight:700;color:#475569;text-align:center;border-radius:5px;padding:1px 0' }, j))));
      const brancher = (boite, d) => { boite.addEventListener('mouseenter', () => { survol = d; majSelection(); }); boite.addEventListener('mouseleave', () => { if (survol === d) { survol = ''; majSelection(); } }); boite.addEventListener('click', () => poserDate(d)); };
      for (let w = 0; w < SEMAINES; w++) {
        const l = plus(lundi0, w * 7);
        g.append(el('div', { style: 'font-size:10.5px;font-weight:700;color:#64748b;align-self:center' }, 'S' + numSemaine(l)));
        for (let i = 0; i < 5; i++) {
          const d = plus(l, i), c = jours[d];
          const base = 'position:relative;border-radius:7px;min-height:34px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:9px 2px 2px;';
          const date = el('span', { style: 'position:absolute;top:1px;left:4px;font-size:10px;font-weight:600;opacity:.9' }, dm(d));
          if (d < auj) { g.append(el('div', { style: base + 'background:#f1f5f9;color:#cbd5e1' }, date)); continue; }
          let boite, sous = null, ombre;
          if (!c || typeof c.j !== 'number') {
            ombre = 'none';
            boite = el('div', { style: base + 'border:1px dashed #cbd5e1;color:#94a3b8;cursor:pointer', title: dm(d) + ' — pas encore lu par le taux de charge' }, date);
          } else {
            const n = sans && typeof c.i === 'number' ? c.j - c.i : c.j, s = seuil(n);
            ombre = 'inset 3px 0 0 ' + s.trait; sous = el('span', { style: 'font-size:9px;font-weight:600;min-height:11px' }, '');
            boite = el('div', {
              style: base + 'cursor:pointer;background:' + s.fond + ';color:' + s.texte + ';box-shadow:' + ombre,
              title: dm(d) + ' — ' + s.nom + ' : ' + n + ' libre(s) la journée' + (sans ? (typeof c.i === 'number' ? ', intérimaires retirés' : ', intérimaires pas encore lus') : ', intérimaires compris') + (c.m ? '\nMatin : +' + c.m : '') + (c.a ? '\nAprès-midi : +' + c.a : '') + '\nClic : choisir comme premier jour'
            }, date, el('b', { style: 'font-size:15px;line-height:1' }, String(n) + (sans && typeof c.i !== 'number' ? '?' : '')), sous);
          }
          brancher(boite, d); cases[d] = { boite, sous, ombre }; g.append(boite);
        }
      }
      ligneVerdict = el('div', { style: 'font-size:12.5px' });
      const bascule = el('div', { style: 'display:inline-flex' }, [[true, 'Sans intérim.'], [false, 'Avec intérim.']].map(([v, t], k) => el('button', {
        type: 'button', style: 'font:inherit;font-size:11px;font-weight:600;padding:2px 8px;cursor:pointer;border:1px solid #cbd5e1;' + (k ? 'border-radius:0 6px 6px 0;border-left:0;' : 'border-radius:6px 0 0 6px;') + (sans === v ? 'background:#111a66;color:#fff;border-color:#111a66' : 'background:#fff;color:#334155'),
        onclick: (e) => { e.preventDefault(); if (sans === v) return; sans = v; try { localStorage.setItem('ext-ulyss-charge-mode-v3', v ? 'sans' : 'brut'); } catch (x) {} rendre(); }
      }, t)));
      zone.replaceChildren(
        el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px' }, el('b', { style: 'font-size:12.5px;color:#111a66' }, 'Taux de charge du groupe — déménageurs libres'), bascule),
        g, el('div', { style: 'margin-top:7px' }, ligneVerdict),
        el('div', { style: 'font-size:10.5px;color:#94a3b8;margin-top:3px' }, 'Clic sur un jour = date reportée dans le champ ci-dessous. Rien n\'est envoyé : validez avec « Valider ».'));
      majSelection();
    };
    const poserDate = (d) => {
      choix = d; survol = '';
      champ.value = d;                                          // remplit le champ d'Ulyss, sans envoyer le formulaire
      champ.dispatchEvent(new Event('input', { bubbles: true })); champ.dispatchEvent(new Event('change', { bubbles: true }));
      majSelection();
    };
    champ.addEventListener('input', () => { if (/^\d{4}-\d{2}-\d{2}$/.test(champ.value) && champ.value !== choix) { choix = champ.value; majSelection(); } });
    rendre();
  }
  function guetterValider() {
    if (window.__extUlyssActif && !window.__extUlyssActif('charge')) return;
    const champ = document.querySelector('turbo-frame#new_exploitation form input[type="date"][name="date"], form[action*="/exploitation_requirements"] input[type="date"][name="date"]');
    if (!champ) return;
    const f = champ.form, chemin = f ? new URL(f.getAttribute('action') || '', location.href).pathname : '';
    if (!/\/phases\/\d+\/exploitation_requirements\/?$/.test(chemin)) return;
    panneauValider(champ);
  }
  (window.__extUlyssSurveiller || ((fn) => new MutationObserver(fn).observe(document.documentElement, { childList: true, subtree: true })))(guetterValider);

  poser();
})();
