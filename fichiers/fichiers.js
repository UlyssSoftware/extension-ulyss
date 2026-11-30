/*
 * Extension Ulyss — module « Fichiers récents » (30/11/2026).
 * Guillaume, 15 h 55 : « Avant… on passait par Opera… quand on cliquait pour mettre un document, on a une barre en bas…
 * la dernière copie… et les derniers fichiers téléchargés… ça évite d'aller chercher toute une arborescence. Est-ce qu'on ne
 * pourrait pas émuler ça via l'extension ? » — 16 h 16 : « go ».
 *
 * Au-dessus de chaque zone « Charger un document » d'Ulyss (champ fichier) : une barre avec la dernière copie (image du
 * presse-papiers) et les derniers téléchargements de Chrome (30 jours). Un clic dépose le fichier dans le champ d'Ulyss
 * exactement comme son propre glisser-déposer (contrôleur drop-file : DataTransfer → input.files → événement « change »,
 * repris par attach-files#addFile). Rien n'est envoyé : on valide dans Ulyss comme d'habitude.
 * Ctrl+V d'une image (capture d'écran) dans une fenêtre qui a une zone « Charger un document » la joint aussi.
 * Lecture d'un téléchargement : par le script de fond (numéro du téléchargement seulement) et une page cachée ; il faut
 * « Autoriser l'accès aux URL de fichier » sur l'extension (sinon, seul le presse-papiers marche, et la barre le dit).
 */
(() => {
  'use strict';
  if (window.top !== window) return;
  const HOTES = /^(fraisseix\.staging\.unova\.fr|ulyss\.fr)$/;
  if (!HOTES.test(location.hostname) && !window.__extUlyssRdvEssai) return;
  if (window.__extUlyssActif && !window.__extUlyssActif('fichiers')) return;

  const EXT = (() => { try { return typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id ? chrome.runtime : null; } catch (e) { return null; } })();
  function demander(msg) {
    if (window.__extUlyssRdvEssai) return window.__extUlyssRdvEssai(msg);
    return new Promise((ok) => {
      try { EXT.sendMessage(msg, (r) => { void chrome.runtime.lastError; ok(r || { ok: false, motif: 'l\'extension ne répond pas (recharger la page)' }); }); }
      catch (e) { ok({ ok: false, motif: 'l\'extension vient d\'être mise à jour : recharger la page (F5)' }); }
    });
  }

  const PAR_DEFAUT = 8, AU_PLUS = 30;
  const MIMES = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', heic: 'image/heic', eml: 'message/rfc822', msg: 'application/vnd.ms-outlook', html: 'text/html', htm: 'text/html', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', txt: 'text/plain', csv: 'text/csv', zip: 'application/zip' };
  const ext = (nom) => (String(nom).match(/\.([a-z0-9]{1,5})$/i) || [])[1]?.toLowerCase() || '';
  const mimeDe = (f) => f.mime || MIMES[ext(f.nom)] || 'application/octet-stream';
  const estImage = (f) => /^image\//.test(mimeDe(f));
  /** Le fichier est-il accepté par le champ (attribut accept d'Ulyss) ? */
  function accepte(input, nom, mime) {
    const a = (input.getAttribute('accept') || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!a.length) return true;
    const e = '.' + ext(nom);
    return a.some((t) => t === e || t === mime || (t.endsWith('/*') && mime.startsWith(t.slice(0, -1))));
  }
  const ilYa = (iso) => {
    const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (m < 1) return 'à l\'instant';
    if (m < 60) return 'il y a ' + m + ' min';
    const h = Math.round(m / 60);
    if (h < 24) return 'il y a ' + h + ' h';
    const j = Math.round(h / 24);
    return j === 1 ? 'hier' : 'il y a ' + j + ' j';
  };
  const nomCopie = (type) => { const d = new Date(), z = (n) => String(n).padStart(2, '0'); return `Copie du ${z(d.getDate())}-${z(d.getMonth() + 1)}-${d.getFullYear()} ${z(d.getHours())}h${z(d.getMinutes())}.${(type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`; };

  function el(tag, attrs, ...enfants) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'class') n.className = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    enfants.flat().forEach((e) => { if (e != null && e !== false) n.append(e instanceof Node ? e : document.createTextNode(String(e))); });
    return n;
  }

  /** Dépose le fichier dans le champ d'Ulyss, comme son glisser-déposer. */
  function joindre(zone, fichier) {
    // Relevé sur ulyss.fr le 30/11/2026 : après un ajout, attach-files garde le champ rempli dans la zone et y ajoute un champ
    // vide (documents_attributes[1]…) : on vise toujours le dernier champ vide.
    const champs = [...zone.querySelectorAll('input[type=file]')];
    const input = champs.filter((i) => !i.files || !i.files.length).pop() || champs.pop();
    if (!input) throw new Error('zone « Charger un document » introuvable');
    if (!accepte(input, fichier.name, fichier.type)) throw new Error('type de fichier refusé par Ulyss ici (' + (input.getAttribute('accept') || '') + ')');
    const dt = new DataTransfer();
    dt.items.add(fichier);
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const versFichier = (b64, nom, mime) => {
    const bin = atob(b64), oct = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) oct[i] = bin.charCodeAt(i);
    return new File([oct], nom, { type: mime, lastModified: Date.now() });
  };

  // --- Données communes à toutes les barres de la page --------------------------------------------------------------
  let liste = null, listeQuand = 0, listeEnCours = null;
  function telechargements(force) {
    if (!force && liste && Date.now() - listeQuand < 8000) return Promise.resolve(liste);
    if (!listeEnCours) listeEnCours = demander({ type: 'gc-fichiers' }).then((r) => { liste = r; listeQuand = Date.now(); return r; }).finally(() => { listeEnCours = null; });
    return listeEnCours;
  }
  const vignettes = new Map();   // n° de téléchargement → promesse de vignette
  function vignetteDe(f) {
    if (!vignettes.has(f.id)) vignettes.set(f.id, demander({ type: 'gc-fichier-lire', id: f.id, vignette: true }).then((r) => (r && r.ok ? r.vignette : '')));
    return vignettes.get(f.id);
  }
  /** Dernière copie : une image du presse-papiers (rien pour du texte). */
  async function presse(demande) {
    if (!demande) {
      try { const p = await navigator.permissions.query({ name: 'clipboard-read' }); if (p.state !== 'granted') return { etat: 'a-demander' }; } catch (e) { return { etat: 'a-demander' }; }
      if (!document.hasFocus()) return { etat: 'a-demander' };
    }
    try {
      const items = await navigator.clipboard.read();
      for (const it of items) {
        const type = it.types.find((t) => /^image\//.test(t));
        if (type) return { etat: 'image', blob: await it.getType(type), type };
      }
      return { etat: 'vide' };
    } catch (e) { return { etat: demande ? 'refuse' : 'a-demander' }; }
  }

  const CSS = `
    :host{all:initial}
    .barre{font-family:inherit;font-family:'Plus Jakarta Sans',Inter,system-ui,-apple-system,'Segoe UI',Arial,sans-serif;background:#f6f8fd;border:1px solid #e2e7f3;border-radius:12px;padding:8px 10px 9px;margin:6px 0 8px;color:#1c2459;box-sizing:border-box}
    .tete{display:flex;align-items:center;gap:8px;font-size:9.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#6b7394;margin-bottom:6px}
    .tete .msg{flex:1;text-transform:none;letter-spacing:0;font-weight:600;font-size:11px;color:#56608a;text-align:right}
    .tete .msg.err{color:#c0392b} .tete .msg.ok{color:#1d8a52}
    .tete button{border:0;background:none;color:#3949c6;font:inherit;font-size:11px;text-transform:none;letter-spacing:0;cursor:pointer;padding:0}
    .rang{display:flex;gap:8px;overflow-x:auto;padding-bottom:2px;scrollbar-width:thin}
    .t{flex:none;width:92px;border:1.5px solid #e2e7f3;background:#fff;border-radius:10px;padding:5px 5px 6px;cursor:pointer;display:flex;flex-direction:column;gap:4px;text-align:left;font:inherit;color:inherit;position:relative}
    .t:hover{border-color:#3949c6;box-shadow:0 2px 8px rgba(57,73,198,.15)}
    .t[disabled]{cursor:default;opacity:.55;box-shadow:none;border-color:#e2e7f3}
    .t.joint{border-color:#1d8a52;background:#effaf3}
    .t.joint::after{content:'✓';position:absolute;top:3px;right:5px;color:#1d8a52;font-weight:800;font-size:13px}
    .t.charge{opacity:.6;cursor:progress}
    .apercu{height:54px;border-radius:7px;background:#eef1fa center/cover no-repeat;display:flex;align-items:center;justify-content:center;overflow:hidden}
    .apercu img.ic{width:28px;height:28px}
    .apercu b{font-size:10px;font-weight:800;color:#3949c6;background:#fff;border-radius:5px;padding:2px 5px;letter-spacing:.03em}
    .nom{font-size:10.5px;font-weight:600;line-height:12.5px;max-height:25px;overflow:hidden;word-break:break-word}
    .quand{font-size:9.5px;color:#8a91ad}
    .presse .apercu{background-color:#e8ecfb}
    .presse .apercu svg{width:26px;height:26px;color:#3949c6}
    .plus{flex:none;width:60px;border:1.5px dashed #cdd5ec;background:none;border-radius:10px;color:#3949c6;font:inherit;font-size:11px;font-weight:700;cursor:pointer}
    .acces{font-size:11px;line-height:15px;color:#56608a;background:#fff;border:1px dashed #cdd5ec;border-radius:10px;padding:6px 9px;flex:none;max-width:300px;display:flex;flex-direction:column;justify-content:center;gap:4px}
    .acces button{align-self:flex-start;border:0;background:#3949c6;color:#fff;border-radius:7px;font:inherit;font-size:11px;font-weight:700;padding:4px 9px;cursor:pointer}
  `;
  const PRESSE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4.5V3h6v1.5"/><path d="M9 10h6M9 14h6M9 18h3"/></svg>';

  /** Une barre pour une zone « Charger un document ». */
  function poserBarre(zone) {
    const hote = el('div', { class: 'ext-ulyss-fichiers' });
    hote.__zone = zone;
    zone.before(hote);
    const racine = hote.attachShadow({ mode: 'open' });
    const msg = el('span', { class: 'msg' });
    const rang = el('div', { class: 'rang' });
    let tout = false, copie = null;
    const dire = (t, sorte) => { msg.textContent = t || ''; msg.className = 'msg' + (sorte ? ' ' + sorte : ''); };
    const bRelire = el('button', { type: 'button', title: 'Relire la dernière copie et les téléchargements', onclick: (e) => { e.preventDefault(); dessiner(true); } }, '↻ Actualiser');
    racine.append(el('style', {}, CSS), el('div', { class: 'barre' }, el('div', { class: 'tete' }, 'Fichiers récents — un clic joint le fichier', msg, bRelire), rang));

    async function cliquer(tuile, faire) {
      if (tuile.classList.contains('charge')) return;
      tuile.classList.add('charge'); dire('Lecture…');
      try { const nom = await faire(); tuile.classList.add('joint'); dire('« ' + nom + ' » joint : valider dans Ulyss pour l\'enregistrer.', 'ok'); }
      catch (e) { dire(e.message, 'err'); }
      tuile.classList.remove('charge');
    }
    function tuilePresse(input) {
      const ap = el('div', { class: 'apercu' });
      const t = el('button', { type: 'button', class: 't presse', title: 'Dernière copie (capture d\'écran, image copiée). Astuce : Ctrl+V dans la fenêtre fait la même chose.' }, ap, el('div', { class: 'nom' }, 'Dernière copie'), el('div', { class: 'quand' }, 'presse-papiers'));
      const montrer = () => {
        if (copie && copie.etat === 'image') { ap.innerHTML = ''; ap.style.backgroundImage = `url("${URL.createObjectURL(copie.blob)}")`; t.querySelector('.quand').textContent = 'image copiée'; }
        else { ap.style.backgroundImage = ''; ap.innerHTML = PRESSE_SVG; t.querySelector('.quand').textContent = copie && copie.etat === 'vide' ? 'pas d\'image copiée' : 'cliquer pour lire'; }
      };
      montrer();
      t.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); cliquer(t, async () => {
        copie = await presse(true); montrer();
        if (copie.etat === 'refuse') throw new Error('Chrome n\'a pas autorisé la lecture du presse-papiers (icône dans la barre d\'adresse) — Ctrl+V dans la fenêtre marche aussi.');
        if (copie.etat !== 'image') throw new Error('Le presse-papiers ne contient pas d\'image (copier une capture ou une image, puis recliquer).');
        const f = new File([copie.blob], nomCopie(copie.type), { type: copie.type, lastModified: Date.now() });
        joindre(hote.__zone, f); return f.name;
      }); });
      presse(false).then((c) => { if (c.etat !== 'a-demander') { copie = c; montrer(); } });
      return t;
    }
    function tuileFichier(f, input, acces) {
      const mime = mimeDe(f), ok = accepte(input, f.nom, mime);
      const ap = el('div', { class: 'apercu' }, f.icone ? el('img', { class: 'ic', alt: '', src: f.icone }) : el('b', {}, (ext(f.nom) || '?').toUpperCase()));
      const t = el('button', { type: 'button', class: 't', disabled: !ok || !acces, title: f.nom + (ok ? '' : ' — type refusé par Ulyss ici') + (acces ? '' : ' — accès aux fichiers à autoriser') }, ap, el('div', { class: 'nom' }, f.nom), el('div', { class: 'quand' }, ilYa(f.quand)));
      if (acces && ok && estImage(f) && f.taille < 15e6) vignetteDe(f).then((v) => { if (v) { ap.innerHTML = ''; ap.style.backgroundImage = `url("${v}")`; } });
      t.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); cliquer(t, async () => {
        const r = await demander({ type: 'gc-fichier-lire', id: f.id });
        if (!r || !r.ok) throw new Error(r && r.motif === 'acces' ? 'Accès aux fichiers non autorisé pour l\'extension.' : 'Fichier illisible : ' + ((r && r.motif) || 'pas de réponse'));
        joindre(hote.__zone, versFichier(r.b64, r.nom || f.nom, mimeDe({ nom: r.nom || f.nom, mime: r.mime || f.mime })));
        return r.nom || f.nom;
      }); });
      return t;
    }
    async function dessiner(force) {
      const input = zone.querySelector('input[type=file]');
      if (!input) return;
      if (force) { vignettes.clear(); copie = null; dire(''); }
      const r = await telechargements(force);
      const morceaux = [tuilePresse(input)];
      if (!r || !r.ok) { dire('Téléchargements illisibles : ' + ((r && r.motif) || 'pas de réponse'), 'err'); rang.replaceChildren(...morceaux); return; }
      if (!r.acces) morceaux.push(el('div', { class: 'acces' }, 'Pour joindre un téléchargement en un clic, cocher « Autoriser l\'accès aux URL de fichier » dans les détails de l\'extension, puis recharger cette page.', el('button', { type: 'button', onclick: (e) => { e.preventDefault(); demander({ type: 'gc-fichiers-reglage' }); } }, 'Ouvrir le réglage')));
      const fs = r.fichiers || [];
      fs.slice(0, tout ? AU_PLUS : PAR_DEFAUT).forEach((f) => morceaux.push(tuileFichier(f, input, r.acces)));
      if (fs.length > PAR_DEFAUT) morceaux.push(el('button', { type: 'button', class: 'plus', onclick: (e) => { e.preventDefault(); tout = !tout; dessiner(false); } }, tout ? 'Moins' : '+' + (Math.min(fs.length, AU_PLUS) - PAR_DEFAUT)));
      if (!fs.length && r.acces) morceaux.push(el('div', { class: 'acces' }, 'Aucun fichier téléchargé dans Chrome ces 30 derniers jours.'));
      rang.replaceChildren(...morceaux);
    }
    hote.__dessiner = dessiner;
    return hote;
  }

  // --- Repérage des zones « Charger un document » (fenêtres d'Ulyss ouvertes et fermées sans rechargement) --------------
  const zoneDe = (input) => input.closest('[data-controller~="drop-file"]') || input.closest('[data-controller~="attach-files"]') || input.parentElement;
  const visible = (n) => !!(n && (n.offsetWidth || n.offsetHeight || n.getClientRects().length));
  function balayer() {
    for (const input of document.querySelectorAll('input[type=file]')) {
      if (input.closest('.ext-ulyss-fichiers')) continue;
      const zone = zoneDe(input);
      if (!zone || zone.previousElementSibling?.classList?.contains('ext-ulyss-fichiers')) continue;
      if (!visible(zone)) continue;
      poserBarre(zone).__dessiner(false);
    }
    // Une barre redevenue visible (fenêtre rouverte) est relue : nouvelle copie, nouveaux téléchargements.
    for (const h of document.querySelectorAll('.ext-ulyss-fichiers')) {
      const vu = visible(h);
      if (vu && !h.__vu) h.__dessiner(true);
      h.__vu = vu;
      if (!h.__zone.isConnected) h.remove();
    }
  }
  setInterval(balayer, 700);
  document.addEventListener('turbo:load', balayer);

  // --- Ctrl+V d'une image dans une fenêtre qui a une zone « Charger un document » -------------------------------------
  document.addEventListener('paste', (e) => {
    const cd = e.clipboardData;
    const fichiers = cd ? [...cd.files] : [];
    if (!fichiers.length || cd.types.includes('text/plain')) return;   // texte : collage normal
    const h = [...document.querySelectorAll('.ext-ulyss-fichiers')].find(visible);
    if (!h) return;
    e.preventDefault(); e.stopPropagation();
    const f0 = fichiers[0];
    const f = /^image\.\w+$/i.test(f0.name) || !f0.name ? new File([f0], nomCopie(f0.type || 'image/png'), { type: f0.type || 'image/png', lastModified: Date.now() }) : f0;
    const msg = h.shadowRoot.querySelector('.msg');
    try { joindre(h.__zone, f); msg.textContent = '« ' + f.name + ' » collé et joint : valider dans Ulyss pour l\'enregistrer.'; msg.className = 'msg ok'; }
    catch (err) { msg.textContent = err.message; msg.className = 'msg err'; }
  }, true);
})();
