/*
 * Extension Ulyss — facturation visible sur les cartes du Planning (29/11/2026, demande de Guillaume).
 * À côté de l'icône de la lettre de voiture (en haut à gauche de chaque carte de déménagement), une pastille « € » :
 *   badge de notification sur le coin haut droit de l'icône LV : vert = réglé · moitié vert/orange = partiellement réglé ·
 *   orange = facturé, pas réglé · rouge = non réglé depuis plus de 30 jours · blanc cerclé d'orange = à facturer · gris pointillé = brouillon.
 * Règles de Guillaume (29/11, 13 h 25) :
 *   - état lu pour le DOSSIER (« s'il y a une facture dans le dossier ») : les factures par phase viendront plus tard dans Ulyss ;
 *   - rouge si pas réglé 30 jours après la date de la facture ;
 *   - pastille seulement quand la lettre de voiture est faite (icône verte) OU que la date du chantier est passée ;
 *     rien pour les chantiers à venir ; rien sur les cartes de tâches (cartes sans dossier ni icône de lettre de voiture).
 * Relevé production 29/11/2026, lecture seule :
 *   - carte card_exploitation_requirement_<er> ; icône LV = a.icon-contract, text-green (faite) / text-orange (à faire),
 *     première du bandeau « div.flex.items-center.mb-1 » ; dossier = a[href="/contracts/<id>"] ;
 *   - jour de la carte : colonne de la grille grid-cols-6 alignée sur les en-têtes exploitation_day_header_AAAA-MM-JJ ;
 *   - factures du dossier : /contracts/<id>/invoices (~0,3 s), colonnes Structure · Numéro · Client · Période · Date ·
 *     Date de paiement · État · Montant TTC · Envoyée · Exportée.
 * Lecture : dossiers des cartes affichées seulement, 4 à la fois ; mémoire du poste (payé : relu au plus une fois par semaine ;
 * le reste : au plus une fois par heure). Rien n'est écrit dans Ulyss.
 */
(() => {
  'use strict';
  if (window.__extUlyssActif && !window.__extUlyssActif('factures')) return;
  const HOTES = /^(fraisseix\.staging\.unova\.fr|ulyss\.fr)$/;
  const essai = () => !!window.__extUlyssRdvEssai;
  if (window.top !== window || (!HOTES.test(location.hostname) && !essai())) return;
  const CHEMIN = /^\/exploitation_requirements(\/affectation)?\/?$/;
  const CLE = 'ext-ulyss-factures', CLASSE = 'ext-ulyss-fact', DELAI_ROUGE = 30;
  const FRAIS_PAYE = 7 * 864e5, FRAIS_AUTRE = 3600e3;

  const propre = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const isoDe = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const aujourdhui = () => isoDe(new Date());
  const versIso = (fr) => { const m = String(fr || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; };
  const montant = (t) => { const n = parseFloat(String(t || '').replace(/[^\d,.-]/g, '').replace(/\s/g, '').replace(',', '.')); return isNaN(n) ? 0 : n; };
  const euros = (n) => n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

  let memoire = {};
  try { memoire = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch (e) { memoire = {}; }
  const garder = () => { try { const l = Object.keys(memoire); if (l.length > 1500) l.sort((a, b) => memoire[a].t - memoire[b].t).slice(0, l.length - 1500).forEach((k) => delete memoire[k]); localStorage.setItem(CLE, JSON.stringify(memoire)); } catch (e) {} };

  // ---------------------------------------------------------------------------
  // Lecture des factures d'un dossier
  // ---------------------------------------------------------------------------
  async function lireFactures(id) {
    const r = await fetch('/contracts/' + id + '/invoices', { credentials: 'same-origin', headers: { Accept: 'text/html' } });
    if (r.redirected && /sign_in|login/.test(r.url)) throw new Error('session Ulyss expirée');
    if (!r.ok) throw new Error('Ulyss a répondu ' + r.status);
    const d = new DOMParser().parseFromString(await r.text(), 'text/html');
    const tetes = [...d.querySelectorAll('thead th')].map((x) => propre(x.textContent).toLowerCase());
    const col = (nom, defaut) => { const i = tetes.findIndex((t) => t === nom); return i >= 0 ? i : defaut; };
    const cN = col('numéro', 1), cD = col('date', 4), cP = col('date de paiement', 5), cE = col('état', 6), cM = col('montant ttc', 7);
    const l = [];
    d.querySelectorAll('tbody tr').forEach((tr) => {
      const td = tr.querySelectorAll('td'); if (td.length < 7) return;
      const v = (i) => (td[i] ? propre(td[i].textContent) : '');
      l.push({ n: v(cN), d: versIso(v(cD)), p: versIso(v(cP)), e: v(cE), m: montant(v(cM)) });
    });
    return l;
  }
  // État résumé du dossier
  function resumer(l) {
    const ignore = (f) => /annul|avoir/i.test(f.e) || f.m < 0;
    const vraies = l.filter((f) => !ignore(f) && !/brouillon/i.test(f.e));
    const lim = new Date(); lim.setDate(lim.getDate() - DELAI_ROUGE); const limite = isoDe(lim);
    if (!vraies.length) return { etat: l.some((f) => !ignore(f) && /brouillon/i.test(f.e)) ? 'brouillon' : 'afacturer', l };
    const payee = (f) => /^pay/i.test(f.e) && !/partiel/i.test(f.e);
    const toutes = vraies.every(payee), partielle = vraies.some((f) => /partiel/i.test(f.e)) || (vraies.some(payee) && !toutes);
    const vieille = vraies.some((f) => !payee(f) && f.d && f.d < limite);
    return { etat: toutes ? 'payee' : vieille ? 'retard' : partielle ? 'partielle' : 'facturee', l };
  }
  const LIB = {
    payee: 'Facture réglée', partielle: 'Facture partiellement réglée', facturee: 'Facturé, pas encore réglé',
    retard: 'Facture non réglée depuis plus de ' + DELAI_ROUGE + ' jours', afacturer: 'À facturer : aucune facture dans le dossier',
    brouillon: 'Facture en brouillon (pas encore émise)', erreur: 'Factures illisibles',
    attente: 'Lecture des factures…',
  };
  function bulle(r) {
    const lignes = (r.l || []).filter((f) => f.n).map((f) => f.n + ' · ' + euros(f.m) + ' · ' + f.e + (f.d ? ' le ' + f.d.split('-').reverse().join('/') : '') + (f.p ? ' · payée le ' + f.p.split('-').reverse().join('/') : ''));
    return LIB[r.etat] + (lignes.length ? '\n' + lignes.join('\n') : '') + (r.etat === 'erreur' && r.msg ? '\n' + r.msg : '');
  }

  // File de lecture : 4 dossiers à la fois
  const enAttente = new Map(); let actifs = 0;
  function demander(id) {
    if (enAttente.has(id)) return enAttente.get(id);
    const p = new Promise((ok) => { file.push([id, ok]); pomper(); });
    enAttente.set(id, p); return p;
  }
  const file = [];
  function pomper() {
    while (actifs < 4 && file.length) {
      const [id, ok] = file.shift(); actifs++;
      lireFactures(id).then((l) => { const r = resumer(l); memoire[id] = { t: Date.now(), etat: r.etat, l: r.l.slice(0, 8) }; garder(); ok(memoire[id]); })
        .catch((e) => ok({ etat: 'erreur', msg: e.message, l: [] }))
        .finally(() => { actifs--; enAttente.delete(id); pomper(); });
    }
  }
  function frais(m) { return m && Date.now() - m.t < (m.etat === 'payee' ? FRAIS_PAYE : FRAIS_AUTRE); }

  // ---------------------------------------------------------------------------
  // Cartes du Planning
  // ---------------------------------------------------------------------------
  function jourDeCarte(c) {
    let col = c; while (col && col.parentElement && !String(col.parentElement.className || '').includes('grid-cols-6')) col = col.parentElement;
    if (col && col.parentElement) {
      const grille = col.parentElement, colonnes = [...grille.children].filter((x) => !/\babsolute\b/.test(x.className || ''));
      const i = colonnes.indexOf(col);
      let racine = grille.parentElement, tetes = [];
      for (let k = 0; k < 4 && racine && !tetes.length; k++) { tetes = [...racine.querySelectorAll('[id^="exploitation_day_header_"]')]; racine = racine.parentElement; }
      if (i >= 0 && tetes[i]) return tetes[i].id.slice(-10);
    }
    const q = new URLSearchParams(location.search).get('date');
    return /^\d{4}-\d{2}-\d{2}$/.test(q || '') ? q : aujourdhui();
  }
  function poser(c, r) {
    let p = c.querySelector('.' + CLASSE);
    const lv = c.querySelector('a[class*="icon-contract"]');
    if (!p) { p = document.createElement('span'); p.className = CLASSE; p.setAttribute('role', 'img'); lv.insertAdjacentElement('afterend', p); }
    p.className = CLASSE + ' ' + CLASSE + '-' + r.etat;
    p.textContent = '€';
    p.title = bulle(r); p.setAttribute('aria-label', LIB[r.etat] || '');
  }
  function decorer() {
    if (!CHEMIN.test(location.pathname)) return;
    const auj = aujourdhui();
    document.querySelectorAll('[id^="card_exploitation_requirement_"]').forEach((c) => {
      const lv = c.querySelector('a[class*="icon-contract"]');
      const lien = [...c.querySelectorAll('a[href^="/contracts/"]')].map((a) => (a.getAttribute('href').match(/^\/contracts\/(\d+)$/) || [])[1]).find(Boolean);
      const vieux = c.querySelector('.' + CLASSE);
      if (!lv || !lien) { if (vieux) vieux.remove(); return; }   // carte de tâche : rien
      const lvFaite = /\btext-green\b/.test(lv.getAttribute('class') || '');
      if (!lvFaite && !(jourDeCarte(c) < auj)) { if (vieux) vieux.remove(); return; }   // chantier à venir, LV pas faite
      if (c.getAttribute('data-ext-fact') === lien && vieux && !vieux.classList.contains(CLASSE + '-attente')) return;
      c.setAttribute('data-ext-fact', lien);
      const m = memoire[lien];
      if (m) poser(c, m); else poser(c, { etat: 'attente', l: [] });
      if (!frais(m)) demander(lien).then((r) => { document.querySelectorAll('[data-ext-fact="' + lien + '"]').forEach((x) => { if (x.querySelector('a[class*="icon-contract"]')) poser(x, r); }); });
    });
  }

  const style = document.createElement('style');
  // 29/11/2026, 13 h 36 (Guillaume) : la pastille ne prend plus de place à côté de l'icône de lettre de voiture ; c'est un
  // petit badge de notification posé sur son coin haut droit. Marges négatives : le nom du client ne bouge pas.
  style.textContent = `
  .${CLASSE}{flex:none;align-self:flex-start;position:relative;z-index:2;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;margin:-5px 0 0 -18px;margin-right:2px;border-radius:999px;font:800 10px/1 system-ui,-apple-system,'Segoe UI',Arial,sans-serif;cursor:help;box-sizing:border-box;box-shadow:0 0 0 2px #fff;color:#fff}
  .${CLASSE}-payee{background:#16a34a}
  .${CLASSE}-partielle{background:linear-gradient(90deg,#16a34a 50%,#f59e0b 50%)}
  .${CLASSE}-facturee{background:#f59e0b}
  .${CLASSE}-retard{background:#dc2626}
  .${CLASSE}-afacturer{background:#fff;color:#c2410c;border:1.5px solid #f08a3c}
  .${CLASSE}-brouillon{background:#fff;color:#6b7392;border:1.5px dashed #9aa3c0}
  .${CLASSE}-attente{background:#e3e8f6;color:#9aa3c0}
  .${CLASSE}-erreur{background:#9aa3c0}
  `;
  (document.head || document.documentElement).appendChild(style);

  let minuteur = null;
  const plusTard = () => { clearTimeout(minuteur); minuteur = setTimeout(decorer, 250); };
  new MutationObserver((l) => { if (l.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && !(n.classList && n.classList.contains(CLASSE))))) plusTard(); })
    .observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('turbo:load', plusTard);
  decorer();
})();
