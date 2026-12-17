/*
 * Extension Ulyss — module « Messages aux collaborateurs » (17/12/2026).
 * Guillaume, 7 h 05 : « Quand on ouvre la fiche d'un collaborateur, qu'on puisse lui faire un message qui après sera repris via
 * l'application terrain Telemak. […] Rien à voir avec l'opérationnel : plutôt un rappel de rendez-vous, de papier. »
 *
 * Fiche d'un collaborateur (/collaborators/<id>) : bouton « ✉ Message » au-dessus de « Modifier » (relevé production 17/12/2026,
 * lecture seule : « Modifier » = a.btn.btn-outline dans div.flex.items-end.flex-col ; nom dans h1#header_title « … - NOM Prénom »).
 * Fenêtre : type (Rendez-vous, Document à fournir, Information, Autre), objet, message, date / heure / lieu facultatifs ;
 * dessous, les messages déjà envoyés à ce collaborateur avec leur état (envoyé, lu, pris en compte) et « Retirer ».
 * Ulyss ne reçoit RIEN : le message est gardé par le serveur de l'extension (messages/index.php, cible « messages »),
 * où Telemak le lira avec sa propre clé. Après chaque envoi ou retrait, la liste est relue sur le serveur avant d'annoncer.
 */
(() => {
  'use strict';
  if (window.top !== window) return;
  const HOTES = /^(fraisseix\.staging\.unova\.fr|ulyss\.fr)$/;
  if (!HOTES.test(location.hostname) && !window.__extUlyssRdvEssai) return;
  if (window.__extUlyssActif && !window.__extUlyssActif('messages')) return;

  const RE_PAGE = /^\/collaborators\/(\d+)\/?$/;
  const ID_BOUTON = 'ext-ulyss-message-collab';
  const ID_HOTE = 'ext-ulyss-message-collab-fenetre';
  const EXT = (() => { try { return typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id ? chrome.runtime : null; } catch (e) { return null; } })();
  const TYPES = [
    ['rdv', '📅', 'Rendez-vous'],
    ['document', '📄', 'Document à fournir'],
    ['info', 'ℹ️', 'Information'],
    ['autre', '✉', 'Autre'],
  ];
  const propre = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  function el(tag, attrs, ...enfants) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (v == null || v === false) return; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v); });
    enfants.flat().forEach((c) => { if (c != null && c !== '') e.append(c.nodeType ? c : String(c)); });
    return e;
  }
  function demander(msg) {
    if (window.__extUlyssRdvEssai) return window.__extUlyssRdvEssai(msg);
    return new Promise((ok) => {
      try { EXT.sendMessage(msg, (r) => { void chrome.runtime.lastError; ok(r || { ok: false, motif: "l'extension ne répond pas (recharger la page)" }); }); }
      catch (e) { ok({ ok: false, motif: "l'extension a été mise à jour : recharger la page" }); }
    });
  }
  /** Appel au serveur ; rend { ok, corps } ou { ok:false, motif }. */
  async function serveur(donnees) {
    const r = await demander({ type: 'gc-rdv', cible: 'messages', donnees: Object.assign({ instance: location.hostname }, donnees) });
    if (!r || !r.ok) return { ok: false, motif: (r && r.motif) || 'serveur injoignable' };
    if (r.statut === 404 && !r.corps) return { ok: false, motif: 'le serveur n\'a pas encore la partie « messages » (paquet à déposer)' };
    if (!r.corps || !r.corps.ok) return { ok: false, motif: (r.corps && r.corps.erreur) || ('réponse inattendue du serveur (' + r.statut + ')') };
    return { ok: true, corps: r.corps };
  }
  function utilisateur() {
    const d = [...document.querySelectorAll('.dropdown')].find((x) => /déconnexion/i.test(x.textContent));
    const a = d && d.querySelector(':scope > a, :scope > button');
    return a ? propre(a.textContent) : '';
  }
  function nomCollaborateur() {
    const h = document.querySelector('h1#header_title') || document.querySelector('h1');
    return propre(h ? h.textContent : '').replace(/^.*?-\s*/, '');
  }
  const dateFr = (iso) => {
    if (!iso) return '';
    const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
    if (isNaN(d)) return iso;
    return d.toLocaleDateString('fr-FR', { weekday: iso.length === 10 ? 'long' : undefined, day: '2-digit', month: '2-digit', year: 'numeric' }) + (iso.length > 10 ? ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '');
  };

  const CSS = `
    :host{all:initial}
    *{box-sizing:border-box}
    .fond{position:fixed;inset:0;z-index:2147482000;background:rgba(15,23,42,.45);display:flex;align-items:flex-start;justify-content:center;padding:5vh 16px;overflow:auto;font-family:Manrope,system-ui,-apple-system,'Segoe UI',Arial,sans-serif;color:#0f172a}
    .boite{width:min(760px,96vw);background:#fff;border-radius:16px;box-shadow:0 24px 60px rgba(15,23,42,.3);overflow:hidden}
    .tete{display:flex;align-items:center;gap:10px;padding:16px 20px;border-bottom:1px solid #e2e8f0}
    .tete h2{margin:0;font-size:17px;flex:1}
    .tete .sous{font-size:12px;color:#64748b;font-weight:500}
    .corps{padding:18px 20px;display:flex;flex-direction:column;gap:12px}
    label.l{font-size:12px;font-weight:700;color:#475569;display:block;margin-bottom:5px}
    input,textarea{width:100%;font:inherit;font-size:14px;padding:9px 11px;border:1px solid #cbd5e1;border-radius:9px;background:#fff;color:#0f172a}
    textarea{min-height:120px;resize:vertical}
    input:focus,textarea:focus{outline:2px solid #c7d2fe;border-color:#6366f1}
    .types{display:flex;flex-wrap:wrap;gap:8px}
    .type{border:1px solid #cbd5e1;background:#fff;border-radius:999px;padding:7px 13px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;color:#334155}
    .type.on{background:#111a66;border-color:#111a66;color:#fff}
    .rang{display:grid;grid-template-columns:170px 120px 1fr;gap:10px}
    .note{font-size:12px;color:#64748b;background:#f8fafc;border:1px solid #e2e8f0;border-radius:9px;padding:8px 11px;line-height:1.4}
    .pied{display:flex;align-items:center;gap:10px;padding:0 20px 18px}
    .btn{border:1px solid #cbd5e1;background:#fff;border-radius:10px;padding:9px 16px;font:inherit;font-size:14px;font-weight:700;cursor:pointer;color:#111a66}
    .btn.principal{background:#111a66;border-color:#111a66;color:#fff}
    .btn:disabled{opacity:.55;cursor:default}
    .etat{font-size:13px;flex:1}
    .etat.ok{color:#15803d}.etat.ko{color:#b91c1c}
    .compte{font-size:11.5px;color:#94a3b8;text-align:right;margin-top:3px}
    .histo{border-top:1px solid #e2e8f0;padding:14px 20px 18px;background:#fafbfc}
    .histo h3{margin:0 0 10px;font-size:14px}
    .msg{background:#fff;border:1px solid #e2e8f0;border-radius:11px;padding:10px 12px;margin-bottom:8px}
    .msg.retire{opacity:.55}
    .ligne1{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .ligne1 b{font-size:14px;flex:1;min-width:0}
    .pastille{font-size:11px;font-weight:700;border-radius:999px;padding:2px 9px;white-space:nowrap}
    .p-envoye{background:#eff6ff;color:#1e3a8a}.p-lu{background:#fef9c3;color:#854d0e}.p-pris_en_compte{background:#dcfce7;color:#166534}.p-retire{background:#f1f5f9;color:#64748b}
    .meta{font-size:12px;color:#64748b;margin-top:3px}
    .texte{font-size:13px;margin-top:6px;white-space:pre-wrap;color:#334155}
    .petit{border:0;background:none;color:#b91c1c;font:inherit;font-size:12px;font-weight:700;cursor:pointer;padding:2px 4px}
    .vide{font-size:13px;color:#64748b}
    .reps{margin-top:8px;border-left:3px solid #c7d2fe;padding-left:10px;display:flex;flex-direction:column;gap:6px}
    .rep{font-size:13px;background:#f5f7ff;border-radius:8px;padding:6px 9px}
    .rep .qui{font-size:11.5px;color:#64748b;font-weight:600;margin-bottom:2px}
    .rep .t{white-space:pre-wrap;color:#1e293b}
    .lien{border:0;background:none;color:#1d4ed8;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;padding:0;margin-top:7px}
    .saisie{margin-top:8px;display:flex;flex-direction:column;gap:7px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:9px;padding:9px}
    .saisie textarea{min-height:60px;font-size:13px}
    .saisie .bas{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:#475569}
    .saisie input[type=datetime-local]{width:auto;font-size:12.5px;padding:5px 8px}
    .saisie .btn{padding:6px 12px;font-size:13px}
  `;

  function ouvrir() {
    const m = location.pathname.match(RE_PAGE);
    if (!m) return;
    const idCollab = +m[1], nom = nomCollaborateur();
    const ancien = document.getElementById(ID_HOTE); if (ancien) ancien.remove();
    const hote = el('div', { id: ID_HOTE });
    const racine = hote.attachShadow({ mode: 'open' });
    racine.append(el('style', {}, CSS));
    let type = 'rdv';
    const objet = el('input', { type: 'text', maxlength: '120', placeholder: 'ex. Visite d\'embauche, Attestation de carte Vitale à rapporter' });
    const texte = el('textarea', { maxlength: '1500', placeholder: 'Votre message' });
    const compte = el('div', { class: 'compte' }, '0 / 1500');
    texte.addEventListener('input', () => { compte.textContent = texte.value.length + ' / 1500'; });
    const date = el('input', { type: 'date' }), heure = el('input', { type: 'time' }), lieu = el('input', { type: 'text', maxlength: '160', placeholder: 'Lieu (facultatif)' });
    const libDate = el('label', { class: 'l' }, 'Date du rendez-vous');
    const zoneTypes = el('div', { class: 'types' });
    const dessinerTypes = () => {
      zoneTypes.replaceChildren(...TYPES.map(([k, ic, lib]) => el('button', { type: 'button', class: 'type' + (k === type ? ' on' : ''), onclick: () => { type = k; dessinerTypes(); } }, ic + ' ' + lib)));
      libDate.textContent = type === 'rdv' ? 'Date du rendez-vous' : type === 'document' ? 'À rendre avant le' : 'Date (facultatif)';
    };
    dessinerTypes();
    const etat = el('div', { class: 'etat' });
    const histo = el('div', {});
    const envoyer = el('button', { type: 'button', class: 'btn principal' }, 'Envoyer vers Telemak');
    const fermer = () => { hote.remove(); document.removeEventListener('keydown', touches, true); };
    const touches = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fermer(); } };
    document.addEventListener('keydown', touches, true);

    const dessinerHisto = (liste, erreur) => {
      if (erreur) { histo.replaceChildren(el('div', { class: 'vide' }, '⚠ Historique illisible : ' + erreur)); return; }
      if (!liste.length) { histo.replaceChildren(el('div', { class: 'vide' }, 'Aucun message envoyé à ce collaborateur pour le moment.')); return; }
      histo.replaceChildren(...liste.map((x) => {
        const t = TYPES.find((y) => y[0] === x.type) || TYPES[3];
        const libEtat = { envoye: 'Envoyé, pas encore lu', lu: 'Lu le ' + dateFr(x.lu_le), pris_en_compte: 'Pris en compte le ' + dateFr(x.pris_le), retire: 'Retiré le ' + dateFr(x.retire_le) + (x.retire_par ? ' par ' + x.retire_par : '') }[x.statut] || x.statut;
        let arme = false;
        const retirer = x.statut === 'retire' ? '' : el('button', { type: 'button', class: 'petit', title: 'Ne plus l\'afficher dans Telemak (le message reste dans l\'historique)',
          onclick: async (e) => {
            const b = e.currentTarget;
            if (!arme) { arme = true; b.textContent = 'Confirmer le retrait ?'; setTimeout(() => { arme = false; if (b.isConnected) b.textContent = 'Retirer'; }, 4000); return; }
            b.disabled = true; b.textContent = 'Retrait…';
            const r = await serveur({ action: 'retirer', collaborateur: { id: idCollab }, id: x.id, qui: utilisateur() });
            const relu = await charger();
            const vu = relu && relu.find((y) => y.id === x.id);
            if (!r.ok || !vu || vu.statut !== 'retire') { etat.className = 'etat ko'; etat.textContent = '⚠ Retrait non confirmé' + (r.ok ? '' : ' : ' + r.motif); }
            else { etat.className = 'etat ok'; etat.textContent = '✓ Message retiré : il n\'apparaîtra plus dans Telemak.'; }
          } }, 'Retirer');
        // Réponses du collaborateur (17/12/2026, 7 h 14) : reçues de Telemak ou notées ici par le bureau (appel, passage au bureau…).
        const reps = (x.reponses || []).map((y) => el('div', { class: 'rep' },
          el('div', { class: 'qui' }, '↩ Réponse ' + (y.source === 'telemak' ? 'reçue de Telemak' : 'notée par ' + (y.saisi_par || 'le bureau')) + ' — ' + dateFr(y.quand)),
          el('div', { class: 't' }, y.texte)));
        const zoneSaisie = el('div', {});
        const ouvrirSaisie = () => {
          const ta = el('textarea', { maxlength: '1500', placeholder: 'Ce que ' + (nom ? nom.split(' ').slice(-1)[0] : 'la personne') + ' a répondu (appel, passage au bureau, SMS…)' });
          const maintenant = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
          const quand = el('input', { type: 'datetime-local', value: maintenant, max: maintenant });
          const info = el('span', {});
          const ok = el('button', { type: 'button', class: 'btn principal', onclick: async () => {
            const tx = ta.value.trim(); if (!tx) { info.textContent = 'Réponse vide.'; return; }
            ok.disabled = true; info.textContent = 'Enregistrement…';
            const q = quand.value ? new Date(quand.value).toISOString() : '';
            const r = await serveur({ action: 'reponse', collaborateur: { id: idCollab }, id: x.id, texte: tx, qui: utilisateur(), quand: q });
            const relu = await charger();
            const vu = relu && relu.find((z) => z.id === x.id);
            const present = vu && (vu.reponses || []).some((z) => z.texte === tx.slice(0, 1500).trim() && z.source === 'bureau');
            if (!r.ok || !present) { etat.className = 'etat ko'; etat.textContent = '⚠ Réponse non enregistrée' + (r.ok ? ' (relecture impossible)' : ' : ' + r.motif) + '.'; ok.disabled = false; info.textContent = ''; return; }
            etat.className = 'etat ok'; etat.textContent = '✓ Réponse enregistrée dans l\'historique.';
          } }, 'Enregistrer la réponse');
          zoneSaisie.replaceChildren(el('div', { class: 'saisie' }, ta,
            el('div', { class: 'bas' }, 'Répondu le', quand, ok, el('button', { type: 'button', class: 'btn', onclick: () => zoneSaisie.replaceChildren(lienSaisie) }, 'Annuler'), info)));
          ta.focus();
        };
        const lienSaisie = el('button', { type: 'button', class: 'lien', onclick: ouvrirSaisie }, '+ Noter une réponse');
        zoneSaisie.append(lienSaisie);
        return el('div', { class: 'msg' + (x.statut === 'retire' ? ' retire' : '') },
          el('div', { class: 'ligne1' }, el('span', {}, t[1]), el('b', {}, x.objet), el('span', { class: 'pastille p-' + x.statut }, libEtat), retirer),
          el('div', { class: 'meta' }, t[2] + (x.echeance ? ' · ' + dateFr(x.echeance) + (x.heure ? ' à ' + x.heure.replace(':', ' h ') : '') : '') + (x.lieu ? ' · ' + x.lieu : '') + ' — envoyé le ' + dateFr(x.cree) + (x.de ? ' par ' + x.de : '')),
          el('div', { class: 'texte' }, x.texte),
          reps.length ? el('div', { class: 'reps' }, reps) : '',
          zoneSaisie);
      }));
    };
    const charger = async () => {
      const r = await serveur({ action: 'liste', collaborateur: { id: idCollab } });
      if (!r.ok) { dessinerHisto([], r.motif); return null; }
      const l = r.corps.messages || [];
      dessinerHisto(l);
      return l;
    };

    envoyer.onclick = async () => {
      const o = propre(objet.value), t = texte.value.trim();
      if (!o || !t) { etat.className = 'etat ko'; etat.textContent = 'Objet et message obligatoires.'; return; }
      if (heure.value && !date.value) { etat.className = 'etat ko'; etat.textContent = 'Une heure sans date : indiquez la date.'; return; }
      envoyer.disabled = true; etat.className = 'etat'; etat.textContent = 'Envoi…';
      const r = await serveur({ action: 'envoyer', collaborateur: { id: idCollab, nom }, type, objet: o, texte: t, echeance: date.value, heure: heure.value, lieu: propre(lieu.value), de: utilisateur() });
      // Relecture : on n'annonce l'envoi que si le message est bien relu sur le serveur.
      const relu = r.ok ? await charger() : null;
      const ok = r.ok && relu && relu.some((y) => y.id === r.corps.message.id);
      envoyer.disabled = false;
      if (!ok) { etat.className = 'etat ko'; etat.textContent = '⚠ Message non enregistré' + (r.ok ? ' (relecture impossible)' : ' : ' + r.motif) + '. Rien n\'a été envoyé.'; return; }
      etat.className = 'etat ok'; etat.textContent = '✓ Message enregistré pour ' + (nom || 'ce collaborateur') + ' : Telemak l\'affichera à sa prochaine lecture.';
      objet.value = ''; texte.value = ''; date.value = ''; heure.value = ''; lieu.value = ''; compte.textContent = '0 / 1500';
    };

    const boite = el('div', { class: 'boite', onclick: (e) => e.stopPropagation() },
      el('div', { class: 'tete' },
        el('div', { style: 'flex:1' }, el('h2', {}, '✉ Message pour ' + (nom || 'ce collaborateur')), el('div', { class: 'sous' }, 'Affiché dans l\'application terrain Telemak — hors opérationnel : rendez-vous, papiers, informations')),
        el('button', { type: 'button', class: 'btn', title: 'Fermer (Échap)', onclick: fermer }, '✕')),
      el('div', { class: 'corps' },
        el('div', {}, el('label', { class: 'l' }, 'Type'), zoneTypes),
        el('div', {}, el('label', { class: 'l' }, 'Objet'), objet),
        el('div', {}, el('label', { class: 'l' }, 'Message'), texte, compte),
        el('div', { class: 'rang' }, el('div', {}, libDate, date), el('div', {}, el('label', { class: 'l' }, 'Heure'), heure), el('div', {}, el('label', { class: 'l' }, 'Lieu'), lieu)),
        el('div', { class: 'note' }, 'Ce message est personnel : seul ce collaborateur le voit dans Telemak. N\'y mettez ni information de santé ni document RH sensible (ils restent dans les Documents de Telemak).')),
      el('div', { class: 'pied' }, envoyer, etat),
      el('div', { class: 'histo' }, el('h3', {}, 'Historique des messages'), histo));
    racine.append(el('div', { class: 'fond', onclick: fermer }, boite));
    document.documentElement.appendChild(hote);
    histo.replaceChildren(el('div', { class: 'vide' }, 'Lecture de l\'historique…'));
    charger();
    setTimeout(() => objet.focus(), 50);
  }

  /* 17/12/2026, 7 h 19 (Guillaume, capture annotée) : le bouton passe dans la carte « Détails collaborateur », sur la ligne du
     nom, à droite (relevé production, lecture seule : carte div.rounded-15.bg-white.grid.grid-cols-3, colonne texte
     div.col-span-2.grid…, première ligne div.col-span-2 > div.text-sub-title = le nom). À défaut, au-dessus de « Modifier ». */
  function emplacement() {
    const lab = [...document.querySelectorAll('div.text-secondary-title')].find((e) => /^matricule$/i.test(propre(e.textContent)));
    const colonne = lab && lab.closest('div.col-span-2.grid');
    const ligne = colonne && [...colonne.children].find((x) => x.classList.contains('col-span-2') && x.querySelector(':scope > .text-sub-title'));
    return ligne || null;
  }
  function poser() {
    if (!RE_PAGE.test(location.pathname)) { const h = document.getElementById(ID_HOTE); if (h) h.remove(); return; }
    if (document.getElementById(ID_BOUTON)) return;
    const b = el('a', { id: ID_BOUTON, href: '#', class: 'btn', title: 'Écrire un message à ce collaborateur, affiché dans l\'application terrain Telemak',
      onclick: (e) => { e.preventDefault(); ouvrir(); } }, '✉ Message');
    const ligne = emplacement();
    if (ligne) {
      ligne.style.display = 'flex'; ligne.style.alignItems = 'flex-start'; ligne.style.justifyContent = 'space-between'; ligne.style.gap = '16px';
      b.style.flex = 'none';
      ligne.appendChild(b);
      return;
    }
    const modifier = [...document.querySelectorAll('a.btn')].find((a) => /^\/collaborators\/\d+\/edit$/.test(a.getAttribute('href') || ''));
    if (!modifier) return;
    b.classList.add('mb-3');
    modifier.parentElement.insertBefore(b, modifier);
  }
  poser();
  document.addEventListener('turbo:load', poser);
  let prevu = false;
  new MutationObserver(() => { if (prevu) return; prevu = true; setTimeout(() => { prevu = false; poser(); }, 300); }).observe(document.documentElement, { childList: true, subtree: true });
  window.__extUlyssMessages = { ouvrir };
})();
