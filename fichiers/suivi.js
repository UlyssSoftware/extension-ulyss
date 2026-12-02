/*
 * Extension Ulyss — collaborateurs des bureaux proposés d'office dans « Collaborateurs en suivi » (29/11/2026, 18 h 17).
 * Guillaume : « dans la modale où normalement on va choisir… quel collaborateur est en suivi, qu'on ait de base tous les gens
 * qui sont actifs aujourd'hui et qui n'ont pas de statut de déménageur ou d'intérim… des gens des bureaux… ça évitera de taper
 * leur nom, on n'aura plus qu'à les sélectionner. Idéalement avec leurs photos. »
 *
 * Relevé production 29/11/2026, lecture seule :
 *  - Fenêtre « Ajouter » d'un échange (et d'un SAV) : champ select[name="service_request[collaborator_ids][]"] piloté par le
 *    contrôleur Stimulus « multiselect » (recherche au clavier). Ses propositions sont des <a data-value data-label
 *    data-action="click->multiselect#add"> dans .multiselect-dropdown ; une puce choisie porte
 *    .multiselect-unselect-btn[data-value] (click->multiselect#remove). Les valeurs sont les numéros de fiche collaborateur.
 *  - Collaborateurs actifs : /collaborators/filter?scope=job&filter_collaborator[active_status]=active&page=N (≈10 par page) :
 *    cellule 2 = photo + nom (<b>), cellule 3 = poste. Intérimaires : même liste avec filter_collaborator[contract_type]=Interim.
 * Bureaux = actifs dont le poste n'est pas déménageur / chauffeur / compagnon / stagiaire / sorti / supprimé, hors intérim.
 * Liste gardée sur le poste pour l'affichage immédiat, relue dans Ulyss à chaque ouverture (depuis la 1.8.62). Ulyss n'est pas modifié : on ne fait que cliquer pour l'utilisateur dans le formulaire,
 * c'est lui qui l'enregistre.
 */
(() => {
  'use strict';
  const HOTES = /^(fraisseix\.staging\.unova\.fr|ulyss\.fr)$/;
  const CHAMP = 'select[name="service_request[collaborator_ids][]"]';
  const CLE = 'ext-ulyss-bureaux';
  const DUREE = 12 * 3600 * 1000;
  const TERRAIN = /d[ée]m[ée]n|chauffeur|compagnon|stagiaire|sorti|supprim/i;
  const propre = (t) => String(t || '').replace(/\s+/g, ' ').trim();

  async function lireListe(extra) {
    const out = [];
    for (let p = 1; p < 40; p++) {
      const r = await fetch('/collaborators/filter?scope=job&filter_collaborator[active_status]=active' + extra + '&page=' + p, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('liste des collaborateurs (' + r.status + ')');
      const d = new DOMParser().parseFromString(await r.text(), 'text/html');
      [...d.querySelectorAll('table tbody tr')].filter((tr) => tr.cells.length >= 3).forEach((tr) => {
        const a = tr.querySelector('a[href^="/collaborators/"]'), id = a && (a.getAttribute('href').match(/\/collaborators\/(\d+)/) || [])[1];
        if (!id) return;
        const img = tr.cells[1].querySelector('img'), src = img ? img.getAttribute('src') || '' : '';
        out.push({ id, nom: propre((tr.cells[1].querySelector('b') || tr.cells[1]).textContent), poste: propre(tr.cells[2].textContent), photo: /placeholder/.test(src) ? '' : src });
      });
      if (!d.querySelector('a[href*="page=' + (p + 1) + '"]')) break;
    }
    return out;
  }
  /* 29/11/2026, 19 h 54 (Guillaume) : deux personnes sorties des effectifs restaient proposées — la liste était gardée 12 h.
     Désormais : la liste gardée s'affiche tout de suite, puis Ulyss est relu à CHAQUE ouverture et les vignettes sont
     remplacées si la liste a changé (un départ ou une arrivée se voit donc dès la fenêtre suivante, voire la même). */
  let enCours = null;
  function relire() {
    if (!enCours) enCours = (async () => {
      const [tous, interims] = await Promise.all([lireListe(''), lireListe('&filter_collaborator[contract_type]=Interim')]);
      const exclus = new Set(interims.map((x) => x.id));
      const liste = tous.filter((x) => !exclus.has(x.id) && !TERRAIN.test(x.poste)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
      try { localStorage.setItem(CLE, JSON.stringify({ t: Date.now(), hote: location.host, liste })); } catch (e) {}
      return liste;
    })().finally(() => { enCours = null; });
    return enCours;
  }
  /** Liste des bureaux : celle gardée sur le poste tout de suite (si elle existe), puis la liste relue dans Ulyss via maj(). */
  function bureaux(maj) {
    let garde = null;
    try { const m = JSON.parse(localStorage.getItem(CLE) || 'null'); if (m && m.hote === location.host && Date.now() - m.t < DUREE && Array.isArray(m.liste)) garde = m.liste; } catch (e) {}
    const frais = relire();
    if (!garde) return frais;
    frais.then((l) => { if (maj && JSON.stringify(l) !== JSON.stringify(garde)) maj(l); }).catch(() => {});
    return Promise.resolve(garde);
  }

  const STYLE = `.ext-bx{margin:10px 0 4px;padding:10px 12px;border-radius:12px;background:#f6f8fe;border:1px solid #e3e8f6}
.ext-bx-t{font-size:11px;font-weight:800;color:#8088a8;text-transform:uppercase;letter-spacing:.05em;margin-bottom:8px;display:flex;justify-content:space-between;gap:8px}
.ext-bx-t button{all:unset;cursor:pointer;color:#5a6cf0;font-weight:700;text-transform:none;letter-spacing:0}
.ext-bx-l{display:flex;flex-wrap:wrap;gap:8px}
.ext-bx-p{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;width:74px;padding:6px 2px;border-radius:10px;border:2px solid transparent;text-align:center}
.ext-bx-p:hover{background:#fff}
.ext-bx-p img,.ext-bx-p .ini{width:40px;height:40px;border-radius:50%;object-fit:cover;background:#dfe5f7;display:flex;align-items:center;justify-content:center;font-weight:800;color:#111a66;font-size:13px}
.ext-bx-p span{font-size:11px;line-height:1.15;color:#111a66;font-weight:600;word-break:break-word}
.ext-bx-p.oui{border-color:#2a9d8f;background:#e7f6f3}.ext-bx-p.oui span{color:#1f6f65}
.ext-bx-m{font-size:12px;color:#6b7392}`;
  function poserStyle() { if (document.getElementById('ext-bx-style')) return; const s = document.createElement('style'); s.id = 'ext-bx-style'; s.textContent = STYLE; document.head.appendChild(s); }

  const choisis = (sel) => new Set([...sel.options].filter((o) => o.selected).map((o) => o.value));
  function ajouter(w, p) {
    const dd = w.querySelector('.multiselect-dropdown'); if (!dd) return false;
    const a = document.createElement('a'); a.className = 'btn'; a.dataset.value = p.id; a.dataset.label = p.nom; a.setAttribute('data-action', 'click->multiselect#add'); a.style.display = 'none';
    dd.appendChild(a);
    // Stimulus branche l'action à l'élément ajouté au tour suivant.
    return new Promise((ok) => setTimeout(() => { a.click(); if (a.isConnected) a.remove(); ok(true); }, 30));
  }
  function retirer(w, id) { const b = w.querySelector('.multiselect-unselect-btn[data-value="' + CSS.escape(id) + '"]'); if (b) b.click(); }

  /* 02/12/2026, 6 h 43 (Guillaume) : « les encadrés sont fixes, on dirait que c'est juste à titre d'information » — cause
     trouvée : Turbo (Ulyss) réaffiche une page déjà vue depuis sa copie en mémoire ; nos vignettes y sont recopiées SANS leurs
     réactions au clic, et l'ancien repère (attribut) faisait croire qu'elles étaient déjà en place. Désormais : les boîtes
     vivantes sont connues en mémoire (WeakSet, perdu par une copie) ; une boîte recopiée est retirée et refaite, et nos
     boîtes sont retirées avant que Turbo ne mette la page en mémoire. */
  const vivantes = new WeakSet();
  document.addEventListener('turbo:before-cache', () => {
    document.querySelectorAll('.ext-bx').forEach((b) => b.remove());
    document.querySelectorAll('[data-ext-bureaux]').forEach((w) => { delete w.dataset.extBureaux; });
  });
  function equiper(sel) {
    const w = sel.closest('[data-controller~="multiselect"]');
    if (!w) return;
    const vieille = w.querySelector(':scope .ext-bx');
    if (w.dataset.extBureaux && vieille && vivantes.has(vieille)) return;
    if (vieille) vieille.remove();
    w.dataset.extBureaux = '1'; poserStyle();
    const boite = document.createElement('div'); boite.className = 'ext-bx'; vivantes.add(boite);
    boite.innerHTML = '<div class="ext-bx-t"><span>Bureaux — un clic pour ajouter ou retirer</span><button type="button" title="Relire la liste des collaborateurs dans Ulyss">Actualiser</button></div><div class="ext-bx-l"><span class="ext-bx-m">Chargement des collaborateurs…</span></div>';
    const cont = w.querySelector('.multiselect-container');
    (cont || sel).insertAdjacentElement('afterend', boite);
    const zone = boite.querySelector('.ext-bx-l');
    const peindre = () => { const c = choisis(sel); zone.querySelectorAll('.ext-bx-p').forEach((b) => b.classList.toggle('oui', c.has(b.dataset.id))); };
    const remplir = (liste) => {
      zone.replaceChildren();
      if (!liste.length) { zone.innerHTML = '<span class="ext-bx-m">Aucun collaborateur des bureaux trouvé.</span>'; return; }
      liste.forEach((p) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ext-bx-p'; b.dataset.id = p.id; b.title = p.nom + (p.poste ? ' — ' + p.poste : '');
        if (p.photo) { const im = document.createElement('img'); im.src = p.photo; im.alt = ''; im.loading = 'lazy'; im.onerror = () => { const i = document.createElement('div'); i.className = 'ini'; i.textContent = initiales(p.nom); im.replaceWith(i); }; b.appendChild(im); }
        else { const i = document.createElement('div'); i.className = 'ini'; i.textContent = initiales(p.nom); b.appendChild(i); }
        const n = document.createElement('span'); n.textContent = p.nom; b.appendChild(n);
        b.addEventListener('click', async (e) => { e.preventDefault(); e.stopPropagation(); if (choisis(sel).has(p.id)) retirer(w, p.id); else await ajouter(w, p); peindre(); });
        zone.appendChild(b);
      });
      peindre();
    };
    const charger = () => bureaux(remplir).then(remplir).catch((e) => { zone.innerHTML = '<span class="ext-bx-m">Liste illisible : ' + propre(e.message) + '.</span>'; });
    boite.querySelector('.ext-bx-t button').addEventListener('click', (e) => { e.preventDefault(); try { localStorage.removeItem(CLE); } catch (x) {} zone.innerHTML = '<span class="ext-bx-m">Relecture…</span>'; charger(); });
    new MutationObserver(peindre).observe(w, { childList: true, subtree: true });
    charger();
  }
  const initiales = (t) => (String(t).match(/[A-Za-zÀ-ÿ]+/g) || ['?']).slice(0, 2).map((x) => x[0].toUpperCase()).join('');

  // ---------------------------------------------------------------------------
  // Fenêtre « Ajouter un message » d'un échange (29/11/2026, 18 h 38, Guillaume) : « quand on y répond, on voit au-dessus qui
  // sont les personnes en suivi et on peut en cocher d'autres ou en retirer sans passer par le bouton Modifier. »
  // Page /contracts/<id>/communication_requests/<n> : modale #add-service-request-item-modal (formulaire du message).
  // Un clic ENREGISTRE aussitôt dans Ulyss : le formulaire de « Modifier » (…/<n>/edit, PATCH, sujet et état inchangés) est
  // relu, seule la liste des suivis change, puis la fiche est relue pour vérifier (Ulyss peut répondre 200 sans rien garder).
  // ---------------------------------------------------------------------------
  const PAGE_ECHANGE = /^\/contracts\/(\d+)\/communication_requests\/(\d+)\/?$/;
  async function lireEdition(base) {
    const r = await fetch(base + '/edit', { credentials: 'same-origin' });
    if (!r.ok) throw new Error('fiche de l\'échange (' + r.status + ')');
    const d = new DOMParser().parseFromString(await r.text(), 'text/html');
    const f = d.querySelector('form[action*="communication_requests"]'), sel = f && f.querySelector(CHAMP);
    if (!f || !sel) throw new Error('formulaire de modification introuvable');
    return { f, suivis: [...sel.options].filter((o) => o.selected).map((o) => ({ id: o.value, nom: propre(o.textContent) })) };
  }
  let derniereEdition = null;   // formulaire relu à la dernière vérification : évite une lecture avant chaque envoi
  async function enregistrerSuivis(base, ids) {
    const { f } = derniereEdition && derniereEdition.base === base ? derniereEdition : await lireEdition(base);
    const fd = new FormData(f), cle = 'service_request[collaborator_ids][]';
    fd.delete(cle); fd.append(cle, ''); ids.forEach((id) => fd.append(cle, id));
    const r = await fetch(f.getAttribute('action'), { method: 'POST', body: fd, credentials: 'same-origin', headers: { Accept: 'text/vnd.turbo-stream.html, text/html' } });
    const relu = await lireEdition(base);   // relecture obligatoire : seul l'état relu fait foi
    derniereEdition = { base, f: relu.f };
    const voulu = [...ids].sort().join(','), obtenu = relu.suivis.map((x) => x.id).sort().join(',');
    if (voulu !== obtenu) throw new Error('Ulyss n\'a pas gardé la modification (réponse ' + r.status + ')');
    return relu.suivis;
  }
  async function rafraichirAvatars(base) {
    try {
      const d = new DOMParser().parseFromString(await (await fetch(base, { credentials: 'same-origin' })).text(), 'text/html');
      const neuf = d.querySelector('turbo-frame#collaborators-avatars'), ici = document.querySelector('turbo-frame#collaborators-avatars');
      if (neuf && ici) ici.innerHTML = neuf.innerHTML;
    } catch (e) {}
  }
  function equiperReponse() {
    const m = location.pathname.match(PAGE_ECHANGE), modale = document.getElementById('add-service-request-item-modal');
    if (!m || !modale) return;
    const vieille = modale.querySelector('.ext-bx');
    if (vieille && vivantes.has(vieille)) return;
    if (vieille) vieille.remove();   // boîte recopiée par Turbo, sans réaction au clic : on la refait
    const base = '/contracts/' + m[1] + '/communication_requests/' + m[2];
    poserStyle();
    const boite = document.createElement('div'); boite.className = 'ext-bx'; vivantes.add(boite);
    boite.innerHTML = '<div class="ext-bx-t"><span>En suivi — un clic ajoute ou retire, enregistré aussitôt</span><span class="ext-bx-etat"></span></div><div class="ext-bx-l"><span class="ext-bx-m">Lecture des personnes en suivi…</span></div>';
    const titre = modale.querySelector('h2'); (titre || modale.firstElementChild || modale).insertAdjacentElement(titre ? 'afterend' : 'afterbegin', boite);
    const zone = boite.querySelector('.ext-bx-l'), etat = boite.querySelector('.ext-bx-etat');
    /* 02/12/2026, 6 h 51 (Guillaume) : « c'est vraiment super long quand je sélectionne une personne avant de pouvoir en
       sélectionner ou désélectionner une autre ». Avant : chaque clic attendait trois échanges avec Ulyss (lecture, envoi,
       relecture). Désormais le clic change la vignette tout de suite (choix « voulu ») ; l'enregistrement part UNE fois,
       0,9 s après le dernier clic, avec la liste finale (envoi + relecture de vérification), ou aussitôt si le message est
       envoyé. Clics pendant un enregistrement : un nouvel envoi suit, avec le dernier choix. */
    let suivis = [], liste = [], voulu = null, minuteur = null, enCours = null;
    const dire = (t, rouge) => { etat.textContent = t; etat.style.color = rouge ? '#b42318' : '#2a9d8f'; };
    const noms = (ids) => ids.map((id) => ((liste.find((p) => p.id === id) || suivis.find((p) => p.id === id) || {}).nom || id)).join(', ');
    const enregistrer = async () => {
      clearTimeout(minuteur); minuteur = null;
      if (enCours) { await enCours; if (!minuteur && voulu) return enregistrer(); return; }
      if (!voulu) return;
      const cible = [...voulu], avant = suivis.map((x) => x.id);
      if (cible.slice().sort().join() === avant.slice().sort().join()) { voulu = null; peindre(); dire('Rien à changer.'); return; }
      dire('Enregistrement…');
      enCours = (async () => {
        try {
          suivis = await enregistrerSuivis(base, cible);
          const plus = cible.filter((x) => !avant.includes(x)), moins = avant.filter((x) => !cible.includes(x));
          dire('Enregistré' + (plus.length ? ' · en suivi : ' + noms(plus) : '') + (moins.length ? ' · retiré : ' + noms(moins) : '') + '.');
          rafraichirAvatars(base);
        } catch (x) {
          dire(x.message + '.', true);
          try { const e = await lireEdition(base); suivis = e.suivis; derniereEdition = { base, f: e.f }; } catch (y) {}
        }
        if (voulu && voulu.slice().sort().join() === cible.slice().sort().join()) voulu = null;
        enCours = null; peindre();
      })();
      await enCours;
      if (voulu && !minuteur) return enregistrer();   // clics faits pendant l'envoi
    };
    // Message envoyé avant la fin du délai : on enregistre tout de suite.
    modale.addEventListener('submit', () => { if (minuteur || voulu) enregistrer(); }, true);
    const peindre = () => {
      const ids = new Set(voulu || suivis.map((x) => x.id));
      const tous = liste.concat(suivis.filter((x) => !liste.some((p) => p.id === x.id)).map((x) => ({ id: x.id, nom: x.nom, poste: 'hors bureaux', photo: '' })));
      zone.replaceChildren();
      tous.forEach((p) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ext-bx-p' + (ids.has(p.id) ? ' oui' : ''); b.dataset.id = p.id;
        b.title = p.nom + (p.poste ? ' — ' + p.poste : '') + (ids.has(p.id) ? ' (en suivi : clic pour retirer)' : ' (clic pour mettre en suivi)');
        if (p.photo) { const im = document.createElement('img'); im.src = p.photo; im.alt = ''; b.appendChild(im); }
        else { const i = document.createElement('div'); i.className = 'ini'; i.textContent = initiales(p.nom); b.appendChild(i); }
        const n = document.createElement('span'); n.textContent = p.nom; b.appendChild(n);
        b.addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          const actuel = voulu || suivis.map((x) => x.id);
          voulu = actuel.includes(p.id) ? actuel.filter((x) => x !== p.id) : actuel.concat(p.id);
          peindre(); dire('Modification à enregistrer…');
          clearTimeout(minuteur); minuteur = setTimeout(enregistrer, 900);
        });
        zone.appendChild(b);
      });
      if (!tous.length) zone.innerHTML = '<span class="ext-bx-m">Personne en suivi.</span>';
    };
    let relue = false;
    Promise.all([lireEdition(base), bureaux((l) => { liste = l; relue = true; peindre(); }).catch(() => [])]).then(([e, l]) => { suivis = e.suivis; derniereEdition = { base, f: e.f }; if (!relue) liste = l; peindre(); })
      .catch((x) => { zone.innerHTML = '<span class="ext-bx-m">Suivi illisible : ' + propre(x.message) + '.</span>'; });
  }

  function balayer() {
    if (window.__extUlyssActif && !window.__extUlyssActif('suivi')) return;
    if (!HOTES.test(location.hostname) && !window.__extUlyssRdvEssai) return;
    document.querySelectorAll(CHAMP).forEach(equiper);
    equiperReponse();
  }
  (window.__extUlyssSurveiller || ((f, o) => new MutationObserver(f).observe(document.documentElement, o && o.attributs ? { childList: true, subtree: true, attributes: true, attributeFilter: o.attributs } : { childList: true, subtree: true })))(balayer);
  document.addEventListener('turbo:load', balayer);
  balayer();
})();
