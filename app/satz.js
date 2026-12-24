/**
 * Entscheidet, wann das Satzmodell gefragt wird und ob sein Treffer zählt.
 * Das Modell liefert nur die Nummer des ähnlichsten Beispielsatzes aus themen.js und einen Wert bis 1.
 */
(function (global) {
  'use strict';

  var GRENZE = 0.88;          // darunter ist kein Beispiel ähnlich genug
  var GRENZE_ZWEI = 0.92;     // zwei Wörter: wenig Inhalt, da ähnelt schnell alles allem
  var GRENZE_EINS = 0.95;     // ein Wort: nur "Hallo", "Danke", "Hilfe" und Ähnliches
  var GRENZE_BEFEHL = 0.965;  // Wetter und Suche behalten Vorrang, außer der Satz steht fast wörtlich in der Liste

  var ANRUF = /^((kannst|könntest) du |tu )?(ruf|rufe|ruaf) .*\ban$|\b(anrufen|telefonieren|telefonier)\b/;

  // Beispielsatz-Nummer -> Thema, in derselben Reihenfolge wie beispiele.bin: je Thema zuerst themen.js, dann mehr-saetze.js
  var ZU = [];
  global.THEMEN.forEach(function (t) { t.saetze.concat(global.MEHR_SAETZE[t.name] || []).forEach(function () { ZU.push(t); }); });
  var NOTFALL = global.THEMEN.filter(function (t) { return t.name === 'Notfall'; })[0];

  /** Klein und ohne Satzzeichen, so wurden auch die Beispielsätze gerechnet. */
  function putze(text) {
    return String(text).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
      .replace(/^(sepp|bitte) (?=\S)/, '').replace(/(\S) (sepp|bitte)$/, '$1');
  }

  /** Befehle, die nichts mit Alltagssätzen zu tun haben, gehen nie ans Modell. */
  function fragen(r, text) {
    var t = putze(text);
    if (!t || /^(sepp\w*|sep|seb|sap|selb|sept|app)$/.test(t)) return false;
    if (r.kind === 'weather' || r.kind === 'past' || r.kind === 'web') return !r.url;
    if (r.kind !== 'unknown' && r.kind !== 'none') return false;
    return !blaettern(t);
  }

  /** "weiter" oder "fertig" ohne offene Website ist ein Befehl ohne Ziel, keine Müdigkeit. */
  function blaettern(t) {
    return /^(weiter|zurück|runter|rauf|hinauf|hinunter|oben|unten|nach (oben|unten)|schließen|fertig|nächste (seite|treffer)|vorige seite)$/.test(t);
  }

  /** Namen aus den Kontakten kennt das Modell nicht. In den Beispielen heißt jeder Maria, also fragt Sepp auch so. */
  function fuersModell(text) {
    var t = putze(text), p = global.SeppPersonen.genannt(t);
    return p ? t.replace(p.gesagt, 'maria') : t;
  }

  /** Telefonieren, schreiben, Nachrichten, Kontakte: Hier antwortet Sepp nicht, sondern tut etwas. */
  function handle(t, text) {
    var P = global.SeppPersonen, wahl = /wahl$/.test(t.aktion);
    if (wahl && P.keinAuftrag(text)) return null;
    var p = wahl ? P.genannt(putze(text)) : null;
    if (!p) return { befehl: { kind: t.aktion, gesagt: '' } };
    if (t.aktion === 'nachrichtwahl') return { befehl: { kind: 'nachricht', name: p.name, gesagt: p.gesagt } };
    return { antwort: 'Soll ich ' + p.name + ' anrufen?', frage: { kind: 'anruf', name: p.name, gesagt: p.gesagt, unsicher: true } };
  }

  /** treffer = {satz, wert} oder null. Ergebnis: Thema mit Antwort oder null, dann gilt die alte Antwort. */
  function waehle(r, text, treffer) {
    if (!treffer) return null;
    var t = ZU[treffer.satz];
    if (!t || !t.antwort && !t.aktion) return null;
    // Anrufe erkennt intent.js. Was dort niemandem galt, bleibt unbeantwortet. Fürs Modell klingt "Ruf die Maria an" aber wie "Ruf die Rettung".
    // Echte Notrufe hat notfall() schon vorher erkannt.
    if (!t.aktion && ANRUF.test(putze(text))) return null;
    var n = putze(text).split(' ').length;
    var grenze = n === 1 ? GRENZE_EINS : n === 2 ? GRENZE_ZWEI : GRENZE;
    if (r.kind !== 'unknown' && r.kind !== 'none') grenze = Math.max(grenze, GRENZE_BEFEHL);
    if (treffer.wert < grenze) return null;
    return t.aktion ? handle(t, text) : t;
  }

  global.SeppSatz = { putze: putze, fuersModell: fuersModell, fragen: fragen, waehle: waehle, NOTFALL: NOTFALL, ANZAHL: ZU.length };
})(window);
