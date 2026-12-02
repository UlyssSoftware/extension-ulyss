/*
 * Extension Ulyss — onglet « Documents » du dossier en bibliothèque (29/11/2026, module réservé « documents »).
 * Guillaume, 20 h 27 : « une nouvelle mise en page beaucoup plus moderne avec un style bibliothèque pour les documents de
 * chaque dossier… pas l'aperçu de chaque fichier, mais voir des dossiers différents… plus agréable dans la navigation ».
 * Maquette validée 21 h 01 (« ok go ») : https://claude.ai/artifact/A1X9ufXdfvgdvp2vBDortk
 *
 * Relevé production 29/11/2026, lecture seule : /contracts/<id>/documents → #tab-content : div.flex.w-full (bouton
 * « Ajouter » a#add-document-link, modale chargée dans turbo-frame#add-document), turbo-frame#edit_document_<n> par document,
 * table.datatable (lignes : date · collaborateur · libellé (lien …/documents/<n>/edit, data-open-modal) · fichier
 * (lien /rails/active_storage/…, absent = emplacement vide) · actions (a.icon-mail …/address_send_by_mail, menu Modifier /
 * Supprimer)), div#pagination_link (10 lignes par page, la suite par flux Turbo).
 *
 * Principe : RIEN n'est réimplémenté côté Ulyss. Le tableau d'origine est masqué (pas retiré) ; chaque bouton de la
 * bibliothèque clique le lien d'Ulyss correspondant (Ajouter, Modifier/Déposer, Envoyer par e-mail), ce qui ouvre les
 * fenêtres d'Ulyss. Toutes les pages sont chargées en cliquant le lien de pagination d'Ulyss. Pas de suppression depuis la
 * bibliothèque (elle reste possible dans la vue Ulyss, bouton « Vue Ulyss »). Pas d'aperçu des fichiers.
 */
(() => {
  'use strict';
  if (window.__extUlyssActif && !window.__extUlyssActif('documents')) return;
  const HOTES = /^(fraisseix\.staging\.unova\.fr|ulyss\.fr)$/;
  if (!HOTES.test(location.hostname) && !window.__extUlyssRdvEssai) return;
  const PAGE = /^\/contracts\/(\d+)\/documents\/?$/;
  const ID_HOTE = 'ext-ulyss-bibliotheque';
  const CLE_VUE = 'ext-ulyss-bibliotheque-vue';   // 'grille' | 'liste' | 'ulyss'
  const propre = (t) => String(t || '').replace(/\s+/g, ' ').trim();

  const CLASSEURS = [
    { id: 'tous', nom: 'Tout le dossier', sous: 'Vue d\'ensemble', c: '#3949c6', f: '#e8ebfb' },
    { id: 'com', nom: 'Commercial', sous: 'Devis, confirmation', c: '#2754c5', f: '#e4ecfd', re: /^devis|lettre de confirmation|bon de commande|contrat/i },
    { id: 'con', nom: 'Contrat et assurance', sous: 'Déclaration de valeur', c: '#7a3fc1', f: '#f0e8fb', re: /déclaration de valeur|assurance|sinistre/i },
    { id: 'exp', nom: 'Exploitation', sous: 'Inventaire, lettre de voiture', c: '#13795b', f: '#e1f4ec', re: /inventaire|lettre de voiture|bon de livraison|mission/i },
    { id: 'sta', nom: 'Stationnement', sous: 'Arrêtés, panneaux', c: '#b4530a', f: '#fdeedd', re: /panneau|arrêté|stationnement/i },
    { id: 'fac', nom: 'Facturation', sous: 'Factures, règlements', c: '#0e7490', f: '#e0f3f7', re: /factur|avoir|règlement|acompte|arrhes/i },
    { id: 'pro', nom: 'Docs Projet', sous: 'Clients Pro', c: '#be185d', f: '#fce7f1', re: /^projet\s*-/i },
    { id: 'aut', nom: 'Autres', sous: 'Tout le reste', c: '#4b5563', f: '#eceef2' }
  ];
  const classeurDe = (nom) => (CLASSEURS.find((k) => k.re && k.re.test(nom)) || CLASSEURS[CLASSEURS.length - 1]).id;
  const initiales = (t) => (String(t).match(/[A-Za-zÀ-ÿ]+/g) || ['?']).slice(0, 2).map((x) => x[0].toUpperCase()).join('');

  /** Lignes du tableau d'Ulyss → documents. */
  function lire() {
    const table = document.querySelector('#tab-content table.datatable');
    if (!table) return null;
    return [...table.querySelectorAll('tbody tr')].filter((tr) => tr.id !== 'more_results' && tr.cells.length >= 4).map((tr) => {
      const c = [...tr.cells];
      const edit = c[2] && c[2].querySelector('a[href*="/documents/"]');
      // Le tableau est masqué : innerText n'y rend plus les retours à la ligne. Les <br> du libellé sont donc remplacés à la main.
      const copie = c[2] ? c[2].cloneNode(true) : null;
      if (copie) copie.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
      copie && copie.querySelectorAll('p, div').forEach((x) => x.append('\n'));
      const lignes = (copie ? copie.textContent : '').split('\n').map(propre).filter(Boolean);
      const blob = tr.querySelector('a[href*="/rails/active_storage/"]');
      const fichier = blob ? propre(blob.textContent) : '';
      const nom = lignes[0] || 'Document';
      return {
        id: ((edit && edit.getAttribute('href')) || '').match(/\/documents\/(\d+)\//)?.[1] || '',
        tr, edit, blob, mail: tr.querySelector('a[href*="address_send_by_mail"]'),
        // 30/11/2026 (Guillaume) : bouton d'Ulyss « générer » (icône export, à gauche de l'enveloppe) — form.button_to POST
        // …/documents/<id>/generate_contract_file, data-turbo=false. Ulyss ne le met que sur certaines lignes (lettre de
        // confirmation, déclaration de valeur, inventaire) et seulement à partir de l'état « Planning Ok ».
        gen: tr.querySelector('form[action*="generate_contract_file"] button, form[action*="generate_contract_file"] [type=submit]'),
        nom, detail: lignes.slice(1).join(' · '), fichier,
        ext: (fichier.match(/\.([a-z0-9]{2,4})$/i) || ['', blob ? 'FICH' : ''])[1].toUpperCase(),
        date: propre(c[0].textContent), qui: propre(c[1].textContent),
        classeur: classeurDe(nom), signe: /signé/i.test(nom), vide: !blob
      };
    });
  }

  /** Charge toutes les pages en cliquant le lien de pagination d'Ulyss (flux Turbo, 10 lignes par page). */
  async function toutCharger() {
    for (let i = 0; i < 20; i++) {
      const a = document.querySelector('#pagination_link a[href*="page="]');
      const avant = (lire() || []).length;
      if (!a) return;
      a.click();
      let n = 0; while (n++ < 30) { await new Promise((ok) => setTimeout(ok, 150)); if ((lire() || []).length !== avant) break; }
      if ((lire() || []).length === avant) return;   // page vide : tout est chargé
    }
  }

  const CSS = `:host{all:initial}
.b{font-family:Inter,'Segoe UI',system-ui,sans-serif;color:#111a66;display:flex;flex-direction:column;gap:18px;padding:6px 0 20px}
.haut{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.titre{flex:1 1 300px;min-width:0}.titre small{display:block;font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#8a92b4}
.titre b{display:block;font-size:24px;font-weight:800;letter-spacing:-.02em}.titre b i{font-style:normal;color:#b4bad3;font-weight:600}
.cherche{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid #dfe4f1;border-radius:12px;padding:0 12px;height:42px;flex:0 1 280px}
.cherche input{border:0;outline:none;font:inherit;font-size:14px;color:#111a66;width:100%;background:transparent}
.seg{display:flex;background:#e9ecf6;border-radius:12px;padding:4px;gap:4px}
.seg button{width:40px;height:34px;border:0;border-radius:9px;background:transparent;color:#7a82a6;cursor:pointer;display:flex;align-items:center;justify-content:center}
.seg button[aria-pressed="true"]{background:#fff;color:#111a66;box-shadow:0 1px 3px rgba(17,26,102,.15)}
.ulyss{height:42px;padding:0 14px;border-radius:12px;border:1px solid #dfe4f1;background:#fff;color:#4d5583;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.ajout{height:42px;padding:0 16px;border:0;border-radius:12px;background:#111a66;color:#fff;font:inherit;font-size:14px;font-weight:700;display:flex;align-items:center;gap:8px;cursor:pointer}
.attente{display:flex;flex-wrap:wrap;gap:10px;align-items:stretch}
.attente .lib{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:#8a5a00}
.att{display:flex;align-items:center;gap:12px;background:#fff8e8;border:1px dashed #e6b84d;border-radius:14px;padding:9px 10px 9px 14px;flex:1 1 260px;max-width:420px}
.att div{flex:1;min-width:0}.att b{display:block;font-size:13.5px}.att span{display:block;font-size:12px;color:#7d6431}
.regen{align-self:flex-start;height:30px;padding:0 11px;border-radius:9px;border:1px solid #c9d1f2;background:#f3f5fd;color:#3949c6;font:inherit;font-size:12px;font-weight:700;cursor:pointer} .regen:hover{background:#e7ebfb} .regen.arme{background:#fff4e5;border-color:#e6a23c;color:#8a5a00} .regen[disabled]{opacity:.6;cursor:progress} .annonce{position:fixed;right:24px;bottom:24px;z-index:2147483000;background:#111a66;color:#fff;border-radius:12px;padding:12px 16px;font:600 13px Inter,'Segoe UI',system-ui,sans-serif;box-shadow:0 10px 30px rgba(17,26,102,.25);max-width:420px} .annonce.err{background:#b42318} .att button.generer{background:#3949c6;border-color:#3949c6;color:#fff} .att button + button{margin-left:-6px} .att button{height:34px;padding:0 12px;border-radius:10px;border:1px solid #e0b54a;background:#fff;color:#7a5300;font:inherit;font-weight:700;font-size:12.5px;cursor:pointer}
.corps{display:flex;flex-wrap:wrap;gap:22px;align-items:flex-start}
nav{flex:1 1 240px;max-width:270px;display:flex;flex-direction:column;gap:3px;background:#fff;border:1px solid #e3e7f2;border-radius:18px;padding:10px}
nav .t{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#8a92b4;padding:6px 10px 6px}
nav button{width:100%;display:flex;align-items:center;gap:11px;padding:8px 9px;border-radius:12px;border:1px solid transparent;background:transparent;cursor:pointer;color:#111a66;font:inherit;text-align:left}
nav button[aria-current="true"]{background:#eef1fd;border-color:#cdd5f7}
nav button:disabled{opacity:.45;cursor:default}
.ic{width:32px;height:32px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex:none}
nav .n{flex:1;min-width:0}nav .n b{display:block;font-size:13.5px}nav .n span{display:block;font-size:11.5px;color:#7a82a6}
.nb{font-size:11.5px;font-weight:800;color:#4d5583;background:#eef1f9;border-radius:999px;padding:2px 8px}
main{flex:999 1 520px;min-width:0;display:flex;flex-direction:column;gap:14px}
.st{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}.st b{font-size:17px}.st span{font-size:12.5px;color:#7a82a6}
.grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
.carte{background:#fff;border:1px solid #e3e7f2;border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px;min-height:160px;box-sizing:border-box}
.carte:hover{border-color:#cdd5f7;box-shadow:0 6px 18px rgba(17,26,102,.07)}
.l1{display:flex;gap:11px;align-items:flex-start}
.fic{width:42px;height:52px;border-radius:7px 13px 7px 7px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:6px;box-sizing:border-box;flex:none;font-size:10px;font-weight:800;letter-spacing:.04em}
.nom{font-size:14px;font-weight:700;line-height:1.3;word-break:break-word}.det{font-size:12px;color:#7a82a6;margin-top:3px;word-break:break-word}
.pills{display:flex;flex-wrap:wrap;gap:6px}.pill{font-size:11px;font-weight:700;border-radius:999px;padding:3px 9px}
.pied .boutons{margin-left:auto;display:flex;gap:6px;flex:none} .pied{flex-wrap:wrap;row-gap:8px;margin-top:auto;display:flex;align-items:center;gap:7px;border-top:1px solid #eef1f8;padding-top:9px}
.qui{width:26px;height:26px;border-radius:50%;background:#e3e8fb;color:#2d3a9c;font-size:10.5px;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none}
.date{font-size:12px;color:#7a82a6;flex:1}
.act{width:32px;height:32px;border:0;border-radius:9px;background:#f2f4fa;color:#3949c6;display:flex;align-items:center;justify-content:center;cursor:pointer;flex:none}
.act:hover{background:#e6eaf8}
.liste{background:#fff;border:1px solid #e3e7f2;border-radius:16px;overflow-x:auto}
.lg{display:grid;grid-template-columns:minmax(240px,2.4fr) minmax(130px,1fr) 100px minmax(110px,.8fr) 150px;gap:12px;align-items:center;padding:9px 16px;border-bottom:1px solid #f1f3f9;min-width:740px}
.lg.th{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#8a92b4}
.lg .acts{display:flex;gap:6px;justify-content:flex-end}
.vide{background:#fff;border:1px dashed #cfd5e8;border-radius:16px;padding:40px 20px;text-align:center;color:#7a82a6;font-size:13.5px}
.note{font-size:12px;color:#7a82a6}`;

  const SVG = {
    dossier: (c) => `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.3l2 2.2h8.7A1.5 1.5 0 0 1 21 9.7v8.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/></svg>`,
    dl: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
    gen: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    mail: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6 8.5-6"/></svg>',
    edit: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
    loupe: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#7a82a6" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    grille: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
    liste: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
    plus: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    horloge: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b7791f" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
  };
  function el(tag, attrs = {}, ...enfants) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v; else if (k === 'html') n.innerHTML = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? '' : v);
    }
    enfants.flat().forEach((e) => { if (e !== null && e !== undefined && e !== '') n.append(e instanceof Node ? e : document.createTextNode(String(e))); });
    return n;
  }
  const cliquer = (a) => { if (a) a.click(); };
  /* 30/11/2026, 17 h 05 (Guillaume) : « au lieu d'avoir le bouton Déposer pour lettre de confirmation et déclaration de valeur,
     ce soit Générer. Et quand on appuie dessus, ça génère le document et ça l'envoie au client » — « fais en sorte qu'il y ait
     un aperçu du mail avant envoi » — « comme sur Ulyss actuellement ».
     Générer = le bouton d'Ulyss (POST generate_contract_file, page rechargée). Au retour sur l'onglet Documents, la fenêtre
     « Envoyer par e-mail » d'Ulyss est ouverte pour ce document : c'est l'aperçu, rien ne part sans « Valider ». Si Ulyss
     l'a déjà ouverte lui-même, on ne la rouvre pas. Repère gardé 2 minutes dans l'onglet (sessionStorage). */
  const CLE_GEN = 'ext-ulyss-apres-generer';
  /* 30/11/2026, 17 h 13 (Guillaume) : « prévoir la possibilité de régénérer la lettre de confirmation… les gens changent la
     date du déménagement, il faut qu'on leur envoie une nouvelle lettre de confirmation. » Bouton visible sur la carte ;
     premier clic = demande de confirmation (le fichier actuel est remplacé par Ulyss), second clic = génération puis aperçu
     du mail, comme « Générer ». */
  function boutonRegenerer(d) {
    let arme = null;
    const b = el('button', { type: 'button', class: 'regen', title: 'Après un changement de date ou de prestation : Ulyss refait le document à partir du dossier, puis la fenêtre d\'envoi par e-mail s\'ouvre pour vérification' }, '↻ Regénérer et renvoyer');
    b.addEventListener('click', () => {
      if (!arme) {
        b.classList.add('arme'); b.textContent = 'Confirmer le remplacement'; b.title = 'Le fichier actuel sera remplacé par une nouvelle version générée par Ulyss. Cliquer à nouveau pour confirmer.';
        arme = setTimeout(() => { arme = null; b.classList.remove('arme'); b.textContent = '↻ Regénérer et renvoyer'; }, 5000);
        return;
      }
      clearTimeout(arme); b.disabled = true; b.textContent = 'Génération…'; generer(d);
    });
    return b;
  }
  function generer(d) {
    const f = d.gen && (d.gen.form || d.gen.closest('form'));
    const m = f && (f.getAttribute('action') || '').match(/\/contracts\/(\d+)\/documents\/(\d+)\//);
    try { if (m) sessionStorage.setItem(CLE_GEN, JSON.stringify({ c: m[1], doc: m[2], nom: d.nom, t: Date.now() })); } catch (e) {}
    cliquer(d.gen);
  }
  const lireGen = () => { try { const g = JSON.parse(sessionStorage.getItem(CLE_GEN) || 'null'); if (g && Date.now() - g.t < 120000) return g; sessionStorage.removeItem(CLE_GEN); } catch (e) {} return null; };
  // Ulyss a renvoyé ailleurs que l'onglet Documents après la génération : on y revient.
  (() => { const g = lireGen(), m = location.pathname.match(/^\/contracts\/(\d+)(\/|$)/); if (g && m && m[1] === g.c && !PAGE.test(location.pathname)) location.assign('/contracts/' + g.c + '/documents'); })();
  const fenetreMailOuverte = () => [...document.querySelectorAll('turbo-frame#address_send_by_mail_document, [id^="address_send_by_mail_document_modal"]')].some((x) => x.querySelector('form') && (x.offsetWidth || x.getClientRects().length));
  let genTraite = false;
  function suiteGeneration(docs) {
    const g = lireGen();
    if (!g || genTraite || dossierPose !== g.c) return;
    const d = docs.find((x) => x.id === g.doc);
    if (!d) return;                                  // ligne pas encore chargée (pagination)
    genTraite = true;
    try { sessionStorage.removeItem(CLE_GEN); } catch (e) {}
    if (!d.blob) { annonce('« ' + g.nom + ' » : Ulyss n\'a pas produit de fichier. Vérifier l\'état du dossier (au moins « Planning Ok »).', true); return; }
    annonce('« ' + g.nom + ' » généré. Vérifiez le mail avant de cliquer « Valider ».');
    setTimeout(() => { if (!fenetreMailOuverte() && d.mail) cliquer(d.mail); }, 1200);
  }
  function annonce(texte, erreur) {
    // hors de la bibliothèque (elle se redessine) : petit message fixe en bas à droite, 9 s
    const a = el('div', { style: `position:fixed;right:24px;bottom:24px;z-index:2147483000;background:${erreur ? '#b42318' : '#111a66'};color:#fff;border-radius:12px;padding:12px 16px;font:600 13px Inter,'Segoe UI',system-ui,sans-serif;box-shadow:0 10px 30px rgba(17,26,102,.25);max-width:420px` }, texte);
    a.className = 'ext-ulyss-annonce';
    document.body.append(a); setTimeout(() => a.remove(), 9000);
  }
  /* « Envoyer par e-mail » : Ulyss charge sa fenêtre dans le PREMIER turbo-frame#address_send_by_mail_document de la page,
     qui est dans la première ligne du tableau — masqué avec lui. Ce cadre est sorti du tableau (déplacé, pas copié) pour que la
     fenêtre reste visible ; Ulyss continue de s'en servir de la même façon, dans les deux vues. Vérifié en production le 29/11. */
  function sortirCadreMail() {
    const tc = document.querySelector('#tab-content'), premier = document.querySelector('turbo-frame#address_send_by_mail_document');
    const table = tc && tc.querySelector(':scope > table.datatable');
    if (tc && premier && table && premier.closest('table')) tc.insertBefore(premier, table);
  }

  let etat = { sel: 'tous', q: '', vue: (() => { try { return localStorage.getItem(CLE_VUE) || 'grille'; } catch (e) { return 'grille'; } })() };
  let racine = null, observateur = null, dossierPose = '';

  function masquerUlyss(oui) {
    const tc = document.querySelector('#tab-content'); if (!tc) return;
    [tc.querySelector(':scope > div.flex.w-full'), tc.querySelector(':scope > table.datatable')].forEach((x) => { if (x) x.style.display = oui ? 'none' : ''; });
    const h = document.getElementById(ID_HOTE); if (h) h.style.display = oui ? '' : 'none';
  }

  function dessiner() {
    if (!racine) return;
    sortirCadreMail();
    const docs = lire() || [];
    suiteGeneration(docs);
    if (etat.vue === 'ulyss') {
      masquerUlyss(false);
      return;
    }
    masquerUlyss(true);
    const pleins = docs.filter((d) => !d.vide), attendus = docs.filter((d) => d.vide);
    const q = etat.q.toLowerCase();
    const garde = pleins.filter((d) => (etat.sel === 'tous' || d.classeur === etat.sel) && (!q || (d.nom + ' ' + d.detail + ' ' + d.fichier).toLowerCase().includes(q)));
    const cur = CLASSEURS.find((k) => k.id === etat.sel) || CLASSEURS[0];
    const coul = (id) => CLASSEURS.find((k) => k.id === id) || CLASSEURS[0];
    const ajout = document.querySelector('#add-document-link');

    const champ = el('input', { type: 'search', placeholder: 'Rechercher un document', 'aria-label': 'Rechercher un document', value: etat.q, oninput: (e) => { etat.q = e.target.value; dessiner(); const i = racine.querySelector('.cherche input'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } } });
    const vue = (v) => { etat.vue = v; try { localStorage.setItem(CLE_VUE, v); } catch (e) {} dessiner(); };
    const vueCartes = etat.vue !== 'liste';
    const actions = (d) => [
      d.blob ? el('button', { class: 'act', type: 'button', title: 'Ouvrir / télécharger', 'aria-label': 'Ouvrir ou télécharger', html: SVG.dl, onclick: () => window.open(d.blob.href, '_blank', 'noopener') }) : null,
      d.gen && !(d.blob && vueCartes) ? el('button', { class: 'act gen', type: 'button', title: d.blob ? 'Regénérer le document à partir du dossier (bouton d\'Ulyss), avant de l\'envoyer' : 'Générer le document à partir du dossier (bouton d\'Ulyss)', 'aria-label': 'Générer le document', html: SVG.gen, onclick: () => generer(d) }) : null,
      d.mail ? el('button', { class: 'act', type: 'button', title: 'Envoyer par e-mail', 'aria-label': 'Envoyer par e-mail', html: SVG.mail, onclick: () => cliquer(d.mail) }) : null,
      d.edit ? el('button', { class: 'act', type: 'button', title: 'Modifier ou remplacer le fichier', 'aria-label': 'Modifier', html: SVG.edit, onclick: () => cliquer(d.edit) }) : null
    ];
    const fic = (d, k) => el('div', { class: 'fic', style: `background:${k.f};color:${k.c}` }, d.ext || '—');

    let contenu;
    if (!garde.length) contenu = el('div', { class: 'vide' }, q ? 'Aucun document ne correspond à « ' + etat.q + ' ».' : 'Aucun document dans ce classeur. Utilisez « Ajouter un document ».');
    else if (etat.vue === 'liste') contenu = el('div', { class: 'liste' }, el('div', { class: 'lg th' }, el('span', {}, 'Document'), el('span', {}, 'Classeur'), el('span', {}, 'Ajouté le'), el('span', {}, 'Par'), el('span', {})),
      garde.map((d) => { const k = coul(d.classeur); return el('div', { class: 'lg' },
        el('div', { style: 'display:flex;align-items:center;gap:11px;min-width:0' }, el('div', { class: 'fic', style: `width:30px;height:36px;font-size:8px;padding-bottom:4px;background:${k.f};color:${k.c}` }, d.ext || '—'), el('div', { style: 'min-width:0' }, el('div', { class: 'nom' }, d.nom), el('div', { class: 'det' }, [d.detail, d.fichier].filter(Boolean).join(' · ')))),
        el('span', {}, el('span', { class: 'pill', style: `background:${k.f};color:${k.c}` }, k.nom)),
        el('span', { style: 'font-size:12.5px;color:#4d5583' }, d.date),
        el('span', { style: 'font-size:12.5px;color:#4d5583' }, d.qui),
        el('span', { class: 'acts' }, actions(d))); }));
    else contenu = el('div', { class: 'grille' }, garde.map((d) => { const k = coul(d.classeur); return el('div', { class: 'carte' },
      el('div', { class: 'l1' }, fic(d, k), el('div', { style: 'flex:1;min-width:0' }, el('div', { class: 'nom' }, d.nom), el('div', { class: 'det' }, [d.detail, d.fichier].filter(Boolean).join(' · ')))),
      el('div', { class: 'pills' }, el('span', { class: 'pill', style: `background:${k.f};color:${k.c}` }, k.nom), d.signe ? el('span', { class: 'pill', style: 'background:#e5f4ea;color:#1f6b3a' }, 'Signé') : null),
      d.gen && d.blob ? boutonRegenerer(d) : null,
      el('div', { class: 'pied' }, el('span', { class: 'qui', title: 'Ajouté par ' + d.qui }, initiales(d.qui)), el('span', { class: 'date' }, d.date), el('span', { class: 'boutons' }, actions(d)))); }));

    racine.replaceChildren(el('style', {}, CSS), el('div', { class: 'b' },
      el('div', { class: 'haut' },
        el('div', { class: 'titre' }, el('small', {}, 'Bibliothèque du dossier'), el('b', {}, 'Documents ', el('i', {}, '›'), ' ' + cur.nom)),
        el('label', { class: 'cherche', html: SVG.loupe }, champ),
        el('div', { class: 'seg' }, el('button', { type: 'button', 'aria-label': 'Vignettes', title: 'Vignettes', 'aria-pressed': String(etat.vue === 'grille'), html: SVG.grille, onclick: () => vue('grille') }), el('button', { type: 'button', 'aria-label': 'Liste', title: 'Liste', 'aria-pressed': String(etat.vue === 'liste'), html: SVG.liste, onclick: () => vue('liste') })),
        el('button', { class: 'ulyss', type: 'button', title: 'Revenir au tableau d\'origine d\'Ulyss (suppression comprise)', onclick: () => vue('ulyss') }, 'Vue Ulyss'),
        ajout ? el('button', { class: 'ajout', type: 'button', html: SVG.plus, onclick: () => cliquer(ajout) }, 'Ajouter un document') : null),
      attendus.length ? el('div', { class: 'attente' }, el('div', { class: 'lib', html: SVG.horloge }, 'À recevoir · ' + attendus.length),
        attendus.map((d) => el('div', { class: 'att' }, el('div', {}, el('b', {}, d.nom), el('span', {}, coul(d.classeur).nom + (d.detail ? ' · ' + d.detail : ''))), d.gen ? el('button', { type: 'button', class: 'generer', title: 'Générer le document à partir du dossier (bouton d\'Ulyss), puis ouvrir l\'envoi par e-mail pour vérifier avant d\'envoyer', onclick: (e) => { e.currentTarget.textContent = 'Génération…'; e.currentTarget.disabled = true; generer(d); } }, 'Générer') : d.edit ? el('button', { type: 'button', onclick: () => cliquer(d.edit) }, 'Déposer') : null))) : null,
      el('div', { class: 'corps' },
        el('nav', { 'aria-label': 'Classeurs du dossier' }, el('div', { class: 't' }, 'Classeurs'),
          CLASSEURS.map((k) => { const nb = k.id === 'tous' ? pleins.length : pleins.filter((d) => d.classeur === k.id).length;
            if (!nb && k.id !== 'tous' && etat.sel !== k.id) return null;
            return el('button', { type: 'button', 'aria-current': String(etat.sel === k.id), onclick: () => { etat.sel = k.id; dessiner(); } },
              el('span', { class: 'ic', style: 'background:' + k.f, html: SVG.dossier(k.c) }), el('span', { class: 'n' }, el('b', {}, k.nom), el('span', {}, k.sous)), el('span', { class: 'nb' }, String(nb))); })),
        el('main', {}, el('div', { class: 'st' }, el('b', {}, cur.nom), el('span', {}, garde.length + ' document' + (garde.length > 1 ? 's' : '') + ' · ordre d\'Ulyss')), contenu,
          el('div', { class: 'note' }, 'Les fenêtres « Ajouter », « Modifier » et « Envoyer par e-mail » sont celles d\'Ulyss. Supprimer un document : « Vue Ulyss ».')))));
  }

  /** La vue Ulyss garde un bouton pour revenir à la bibliothèque. */
  function boutonRetour() {
    const zone = document.querySelector('#tab-content > div.flex.w-full');
    if (!zone || zone.querySelector('#ext-ulyss-biblio-retour')) return;
    const b = el('button', { id: 'ext-ulyss-biblio-retour', type: 'button', class: 'btn ml-4', onclick: () => { etat.vue = 'grille'; try { localStorage.setItem(CLE_VUE, 'grille'); } catch (e) {} dessiner(); } }, 'Vue bibliothèque');
    (zone.querySelector('.flex') || zone).appendChild(b);
  }

  async function poser() {
    const m = location.pathname.match(PAGE);
    const tc = document.querySelector('#tab-content');
    if (!m || !tc || !tc.querySelector('table.datatable')) return;
    let hote = document.getElementById(ID_HOTE);
    if (hote && dossierPose === m[1] && racine) { boutonRetour(); return; }
    dossierPose = m[1]; etat.sel = 'tous'; etat.q = '';
    if (!hote) { hote = el('div', { id: ID_HOTE }); tc.insertBefore(hote, tc.firstChild); }
    racine = hote.shadowRoot || hote.attachShadow({ mode: 'open' });
    boutonRetour();
    dessiner();
    if (observateur) observateur.disconnect();
    let attente = null;
    observateur = new MutationObserver(() => { clearTimeout(attente); attente = setTimeout(dessiner, 120); });
    observateur.observe(tc.querySelector('table.datatable'), { childList: true, subtree: true, characterData: true });
    await toutCharger();
    dessiner();
  }

  document.addEventListener('turbo:load', () => { dossierPose = ''; poser(); });
  (window.__extUlyssSurveiller || ((f, o) => new MutationObserver(f).observe(document.documentElement, o && o.attributs ? { childList: true, subtree: true, attributes: true, attributeFilter: o.attributs } : { childList: true, subtree: true })))(() => { if (location.pathname.match(PAGE) && !document.getElementById(ID_HOTE) && document.querySelector('#tab-content table.datatable')) { dossierPose = ''; poser(); } });
  poser();
})();
