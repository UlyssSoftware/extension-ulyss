// Page cachée (offscreen) du module « Fichiers récents » (30/11/2026).
// Le script de fond ne peut pas lire un fichier du disque : il demande ici, avec l'adresse file:// d'un téléchargement qu'il a
// lui-même retrouvé par son numéro. Ne marche que si « Autoriser l'accès aux URL de fichier » est coché pour l'extension.
// Rend soit le contenu en base64 (pour le joindre), soit une petite vignette JPEG (pour l'aperçu d'une image).
'use strict';
var MAX_OCTETS = 25 * 1024 * 1024;

function enBase64(octets) {
  var morceaux = [], pas = 0x8000;
  for (var i = 0; i < octets.length; i += pas) morceaux.push(String.fromCharCode.apply(null, octets.subarray(i, i + pas)));
  return btoa(morceaux.join(''));
}

function vignette(octets, mime) {
  return createImageBitmap(new Blob([octets], { type: mime || 'image/jpeg' })).then(function (bmp) {
    var k = Math.min(1, 160 / Math.max(bmp.width, bmp.height));
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  });
}

chrome.runtime.onMessage.addListener(function (msg, expediteur, repondre) {
  if (!msg || msg.type !== 'gc-off-lire') return;
  var x = new XMLHttpRequest();
  x.open('GET', msg.url);
  x.responseType = 'arraybuffer';
  x.onload = function () {
    var r = x.response;
    if (!r || !r.byteLength) { repondre({ ok: false, motif: 'fichier vide, déplacé ou supprimé' }); return; }
    if (r.byteLength > MAX_OCTETS) { repondre({ ok: false, motif: 'fichier trop lourd (plus de 25 Mo)' }); return; }
    var octets = new Uint8Array(r);
    if (msg.vignette) {
      vignette(octets, msg.mime).then(function (v) { repondre({ ok: true, vignette: v }); }, function () { repondre({ ok: false, motif: 'aperçu impossible' }); });
    } else {
      repondre({ ok: true, b64: enBase64(octets), taille: r.byteLength });
    }
  };
  x.onerror = function () { repondre({ ok: false, motif: 'lecture refusée : « Autoriser l\'accès aux URL de fichier » n\'est pas coché, ou le fichier a été déplacé' }); };
  try { x.send(); } catch (e) { repondre({ ok: false, motif: 'lecture impossible' }); }
  return true;
});
