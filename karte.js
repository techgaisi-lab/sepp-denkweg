(function () {
  'use strict';
  var S = window.SEPP, W = window.seppWeg, $ = function (id) { return document.getElementById(id); };
  var satz = $('satz'), feld = $('karte'), welt = $('welt'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function evid(e) { return '<b>„' + esc(e.hit) + '“</b> in ' + esc(e.rule) + (e.line ? ' (' + (e.file || 'intent.js') + ', Zeile ' + e.line + ')' : ''); }

  // ---------- Bauplan: jeder Knoten mit Platz, jede Verbindung ----------
  var K = {}, L = {}, BREIT = 2080, HOCH = 1200;
  function knoten(id, x, y, w, titel, fach, art) { K[id] = { id: id, x: x, y: y, w: w, titel: titel, fach: fach, art: art || '' }; }
  function linie(a, b, art) { L[a + '>' + b] = { a: a, b: b, art: art }; }
  // links: der Satz kommt herein
  knoten('satz', 240, 130, 230, 'Dein Satz', '', 'satz');
  knoten('hoeren', 240, 290, 230, '1 Hören', 'Speech Recognition');
  knoten('wecken', 240, 450, 230, '2 Weckwort', 'Wake Word Detection');
  knoten('notfall', 240, 610, 230, '3 Notfall', 'Emergency Rules');
  knoten('rein', 240, 770, 230, '4 Bereinigen', 'Normalizer');
  linie('satz', 'hoeren', 'stamm'); linie('hoeren', 'wecken', 'stamm'); linie('wecken', 'notfall', 'stamm'); linie('notfall', 'rein', 'stamm');
  [['free', 226, 'FREE frei'], ['narrow', 282, 'WEATHER Wetter'], ['cmd', 338, 'COMMAND Befehl']].forEach(function (x) { knoten(x[0], 0, x[1], 180, x[2], '', 'klein'); linie('hoeren', x[0], 'links'); });
  [['still', 420, 'ohne „Sepp“: still'], ['warten', 476, 'nur „Sepp“: wartet']].forEach(function (x) { knoten(x[0], 0, x[1], 180, x[2], '', 'klein'); linie('wecken', x[0], 'links'); });
  knoten('rettung', 0, 610, 180, 'Notfall: Rettung', '', 'klein'); linie('notfall', 'rettung', 'links');
  knoten('leer', 0, 770, 180, 'nichts übrig', '', 'klein'); linie('rein', 'leer', 'links');
  // Mitte: Entscheidung mit allen Abzweigungen
  knoten('wahl', 540, 470, 170, '5 Entscheiden', 'Intent Classifier'); linie('rein', 'wahl');
  var NAMEN = [['KONTAKTE', 'Liste'], ['NEUE', 'neue Post'], ['LESEN', 'lesen'], ['SCHREIB', 'schreiben'], ['ANRUF', 'anrufen'], ['NAME', 'Person'], ['VETO', 'kein Auftrag']];
  var KLASSEN = [
    ['person', 'Kontakt?', 'CONTACT', 'Anruf, Nachricht', NAMEN],
    ['weather', 'Wetter?', 'WEATHER', 'Wetter zeigen', [['CORE', 'klares Wort'], ['STRONG', 'starkes Wort'], ['WEAK', 'schwaches Wort'], ['CONTEXT', 'Zeit, Frage'], ['IDIOM', 'Redewendung'], ['MEDIA', 'Medien'], ['INDOOR', 'im Haus'], ['BODY', 'Befinden'], ['STATEMENT_START', 'Aussage'], ['MUSTER', 'Satzbau']]],
    ['time', 'Uhrzeit?', 'TIME', 'Uhrzeit zeigen', [['TIME', 'Uhrzeit-Muster']]],
    ['date', 'Datum?', 'DATE', 'Datum zeigen', [['DATE', 'Datums-Muster']]],
    ['fremd', 'Fremder Name?', 'CONTACT_NEW', 'Name unbekannt', []],
    ['browser', 'Steuern?', 'BROWSER_NAV', 'Seite steuern', [['NAV', 'weiter, zu, rauf']]],
    ['schnapsen', 'Schnapsen?', 'GAME', 'Schnapsen starten', [['GAME', 'Spielwort'], ['GAME_ASR', 'Verhörer'], ['GAME_VETO', 'Veto'], ['MUSTER', 'Satzbau']]],
    ['web', 'Internet?', 'WEB', 'Website, Suche', [['OPEN', 'öffnen'], ['SEARCH', 'suchen'], ['QUESTION', 'Wissensfrage'], ['PERSONAL', 'Persönliches'], ['PRIVATE_Q', 'Privates'], ['HOUSE', 'im Haus'], ['MUSTER', 'Adresse']]],
    ['unknown', 'Sonst', 'FALLBACK', 'Kein Befehl', []]
  ];
  var BEDEUTET = { KONTAKTE: 'Wörter und Satzmuster, um die Kontakte zu öffnen.', NEUE: 'Fragen nach neuen Nachrichten.', LESEN: 'Wunsch, eine Nachricht von jemandem zu sehen.', SCHREIB: 'Zeitwörter für eine Nachricht: schreib, schick, richte aus, gib Bescheid.', ANRUF: 'Zeitwörter für einen Anruf: ruf an, läute, verbinde, hol ans Telefon, telefonieren, reden.', NAME: 'Sucht im ganzen Satz nach einem Kontakt. Es zählen auch Kosenamen (Mitzi für Maria) und ähnlicher Klang.', VETO: 'Verneint, erzählt oder für später, dann ist es kein Auftrag.', CORE: 'Eindeutige Wetterwörter. Eines genügt.', STRONG: 'Starke Wetterwörter. Eines genügt, wenn kein Veto greift.', WEAK: 'Schwache Wetterwörter. Sie zählen nur zusammen mit CONTEXT.', CONTEXT: 'Zeitangabe oder Frageform.', IDIOM: 'Veto: Redewendungen, die nur nach Wetter klingen.', MEDIA: 'Veto: Filme, Lieder und andere Medien.', INDOOR: 'Veto: Dinge im Haus oder am Körper.', BODY: 'Veto: eigenes Befinden.', STATEMENT_START: 'Veto: Der Satz beginnt wie eine Aussage, nicht wie eine Frage.',
    MUSTER: 'Weitere Satzmuster ohne eigene Wortliste.', TIME: 'Muster für die Frage nach der Uhrzeit.', DATE: 'Muster für die Frage nach Tag oder Datum.', NAV: 'Befehle für die offene Website. Nur aktiv, wenn eine offen ist.', GAME: 'Wörter für das Kartenspiel.', GAME_ASR: 'Bekannte Verhörer für „schnapsen“.', GAME_VETO: 'Veto: Es geht nicht ums Kartenspiel.', OPEN: 'Wunsch, eine Seite zu öffnen.', SEARCH: 'Wunsch, etwas zu suchen.', QUESTION: 'Allgemeine Wissensfrage.', PERSONAL: 'Veto: persönliche Dinge gehen nicht ins Internet.', PRIVATE_Q: 'Veto: private Fragen gehen nicht ins Internet.', HOUSE: 'Veto: Dinge im Haus.' };
  var y = 34;
  KLASSEN.forEach(function (k) {
    var n = Math.max(1, k[4].length), mitte = y + (n - 1) * 27 / 2 + 6, h = n < 2 ? 60 : n * 27 + 24;
    knoten(k[0], 770, mitte, 184, k[1], k[2]); linie('wahl', k[0]);
    knoten('tun-' + k[0], 1262, mitte, 176, k[3], '', 'tun');
    k[4].forEach(function (r, i) { var id = k[0] + '-' + r[0]; knoten(id, 1000, n < 2 ? mitte : y + i * 27, 212, r[0] + ' ' + r[1], '', 'regel'); linie(k[0], id); linie(id, 'tun-' + k[0]); });
    if (!k[4].length) linie(k[0], 'tun-' + k[0]);
    linie('tun-' + k[0], 'angaben');
    y += h;
  });
  // rechts: aus der Entscheidung wird eine Handlung
  knoten('angaben', 1520, 120, 280, '6 Angaben', 'Slot Filling');
  knoten('abgleich', 1520, 290, 280, '7 Abgleich', 'Hypothesis Fusion');
  knoten('verstehen', 1520, 450, 280, '8 Verstehen', 'Sentence Embedding');
  knoten('tun', 1520, 610, 280, '9 Ausführen', 'Dispatch');
  knoten('ende', 1520, 810, 280, 'Ergebnis', '', 'ende');
  knoten('ja', 1540, 850, 260, 'Ja: Schnapsen starten', '', 'klein'); knoten('nein', 1540, 885, 260, 'Nein: zurück zur Uhr', '', 'klein');
  linie('angaben', 'abgleich', 'stamm'); linie('abgleich', 'verstehen', 'stamm'); linie('verstehen', 'tun', 'stamm'); linie('tun', 'ende', 'stamm');
  linie('ende', 'ja', 'stamm'); linie('ende', 'nein', 'stamm');
  // Abkürzungen: Ein Notfall überspringt alles, ein leerer Satz überspringt die Entscheidung
  linie('rein', 'verstehen', 'unten'); L['rein>verstehen'].tief = 1175; linie('notfall', 'ende', 'unten'); L['notfall>ende'].tief = 1195;
  // Die Themen, die das Satzmodell kennt
  window.THEMEN.forEach(function (t, i) { knoten('thema-' + i, 1890, 36 + i * 28, 190, t.name, '', 'regel'); linie('verstehen', 'thema-' + i); });

  // ---------- Zeichnen ----------
  function pfad(l) {
    var a = K[l.a], b = K[l.b];
    if (l.art === 'stamm') return 'M' + (a.x + a.w) + ' ' + a.y + 'H' + a.x + 'C' + (a.x - 26) + ' ' + a.y + ' ' + (b.x - 26) + ' ' + b.y + ' ' + b.x + ' ' + b.y + 'H' + (b.x + b.w);
    if (l.art === 'unten') { var r = a.x + a.w; return 'M' + r + ' ' + a.y + 'C' + (r + 40) + ' ' + a.y + ' ' + (r + 10) + ' ' + l.tief + ' ' + (r + 60) + ' ' + l.tief + 'H' + (b.x - 70) + 'C' + (b.x - 20) + ' ' + l.tief + ' ' + (b.x - 50) + ' ' + b.y + ' ' + b.x + ' ' + b.y + 'H' + (b.x + b.w); }
    var x1 = l.art === 'links' ? a.x : a.x + a.w, x2 = l.art === 'links' ? b.x + b.w : b.x, m = (x1 + x2) / 2;
    return 'M' + x1 + ' ' + a.y + 'C' + m + ' ' + a.y + ' ' + m + ' ' + b.y + ' ' + x2 + ' ' + b.y + 'H' + (l.art === 'links' ? b.x : b.x + b.w);
  }
  var alle = Object.keys(L).map(function (id) { return [id, pfad(L[id])]; });
  $('linien').innerHTML = '<path d="M240 160H470"/>' + alle.map(function (x) { return '<path d="' + x[1] + '"/>'; }).join('') + alle.map(function (x) { return '<path class="l" pathLength="1" data-l="' + x[0] + '" d="' + x[1] + '"/>'; }).join('');
  $('linien').querySelectorAll('[data-l]').forEach(function (p) { L[p.dataset.l].el = p; });
  Object.keys(K).forEach(function (id) {
    var k = K[id], b = document.createElement('button');
    b.type = 'button'; b.style.cssText = 'left:' + k.x + 'px;top:' + k.y + 'px;--w:' + k.w + 'px';
    b.addEventListener('click', function () { if (!gezogen) { halt(); $('text').innerHTML = info[id] || allgemein(k); } });
    welt.appendChild(b); k.el = b;
  });
  function male(k, art, inhalt, wert) {
    k.el.className = 'k ' + k.art + ' ' + (art || '');
    var gross = !k.art || k.art === 'satz' || k.art === 'ende';
    k.el.innerHTML = (gross ? (k.fach ? '<small>' + k.fach + '</small>' : '') + '<b>' + esc(inhalt || k.titel) + '</b>' : esc(inhalt || k.titel)) + (wert ? '<span class="wert">' + wert + '</span>' : '');
  }
  function allgemein(k) {
    var r = k.id.split('-');
    if (r[0] === 'thema') { var t = window.THEMEN[r[1]]; return '<b>Thema ' + esc(t.name) + '.</b> ' + (t.aktion ? 'Hier antwortet Sepp nicht, sondern öffnet die passende Seite. ' : t.antwort ? 'Sepp antwortet: „' + esc(t.antwort) + '“ ' : 'Gegenbeispiele ohne Antwort. ') + (t.saetze.length + (window.MEHR_SAETZE[t.name] || []).length) + ' Beispielsätze, zum Beispiel ' + t.saetze.slice(0, 3).map(function (s) { return '„' + esc(s) + '“'; }).join(', ') + '.'; }
    if (k.id === 'ja' || k.id === 'nein') return '<b>' + esc(k.titel) + '.</b> Diese Antworten zählen, wenn sie höchstens fünf Wörter haben: ' + esc(S[k.id].split('(')[1].replace(/^\?:/, '').split(')')[0].replace(/\|/g, ', ').replace(/aa\?/g, 'a, naa').replace(/e\?/g, 'e')) + '.';
    if (k.art === 'regel') return '<b>' + r[1] + '</b> ' + BEDEUTET[r[1]];
    return '<b>' + esc(k.titel) + '</b> ' + (k.fach ? k.fach + '. ' : '') + 'In diesem Lauf nicht erreicht.';
  }

  // ---------- Aus dem Lauf werden Schritte ----------
  var schritte = [], pos = -1, info = {}, asr = null, eng = '', uhr = 0;
  function worte(l) { return l.map(function (w) { return w.word; }).join(' ').replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function kurz(t, n) { return t.length > n ? t.slice(0, n - 1) + '…' : t; }
  function plane() {
    var o = { seite: $('seite').checked, wecken: $('wecken').checked, eng: asr ? worte(asr.narrow) : eng, bef: asr ? worte(asr.cmd) : '' };
    var e = W.lauf(satz.value, o), sm = W.satz(e, werte), end = W.ende(sm.r, o), out = [];
    info = {};
    function schritt(text, haupt) { var s = { text: text, haupt: haupt, k: [], l: [] }; out.push(s); return s; }
    function k(s, id, art, inhalt, wert, detail) { s.k.push([id, art, inhalt, wert]); info[id] = detail || s.text; }
    function schluss(von) { // Der Weg endet vorzeitig
      var s = schritt('<b>' + esc(end.was) + '</b> ' + esc(end.then), 'ende'); s.schluss = true;
      if (L['tun>' + von]) s.l.push(['tun>ende', 'an']);
      k(s, 'ende', /FALLBACK|NO_|EMPTY/.test(end.cls) ? 'nein' : 'an', end.was);
    }
    if (e.r.kind === 'leer') return [];
    var s = schritt('<b>Du sagst:</b> ' + esc(e.heard), 'satz'); k(s, 'satz', 'an', kurz(satz.value.trim(), 60));

    s = schritt(asr ? '<b>Schritt 1, Hören.</b> Drei Erkenner hören gleichzeitig zu: einer frei, einer nur auf Wetter, einer nur auf Befehle.' + (asr.log.length ? ' ' + esc(asr.log.join('. ')) + '.' : '')
      : '<b>Schritt 1, Hören.</b> Du hast getippt, also gibt es nichts zu verhören. Der Text gilt als freie Erkennung.', 'hoeren');
    s.l.push(['satz>hoeren', 'an']); k(s, 'hoeren', 'an', '', asr ? 'drei Erkenner' : 'getippt');
    [['free', e.heard, asr && asr.free], ['narrow', o.eng, asr && asr.narrow], ['cmd', o.bef, asr && asr.cmd]].forEach(function (h) {
      if (!h[1]) return;
      s.l.push(['hoeren>' + h[0], h[0] === 'free' ? 'an' : 'matt']);
      k(s, h[0], h[0] === 'free' ? 'an' : 'matt', kurz(h[1], 20), '', '<b>' + K[h[0]].titel + '</b> ' + (h[2] ? h[2].map(function (w) { return esc(w.word) + (w.conf === undefined ? '' : ' ' + Math.round(w.conf * 100) + ' %'); }).join(', ') : esc(h[1])));
    });

    var kind = e.r.kind;
    s = schritt('<b>Schritt 2, Weckwort.</b> ' + (e.wake && e.wake.leise ? 'Sepp hört <b>„' + esc(e.wake.word) + '“</b>. So schreibt die Erkennung „Sepp“ oft, wenn der Wunsch im selben Atemzug kommt. Das zählt nur, weil danach ein klarer Wunsch steht' + (e.r.kind === 'anruf' ? ', und vor dem Anruf fragt Sepp nach.' : '.') : e.wake ? 'Sepp erkennt <b>„' + esc(e.wake.word) + '“</b> und nimmt den Rest des Satzes.' : kind === 'still' ? 'In den ersten drei Wörtern kommt kein Weckwort vor. Der Satz wird verworfen.' : 'Kein Weckwort im Satz. Sepp hört hier schon zu, darum geht es weiter.'), 'wecken');
    s.l.push(['hoeren>wecken', 'an']); k(s, 'wecken', kind === 'still' ? 'nein' : 'an', '', e.wake ? '„' + esc(e.wake.word) + '“ gefunden' : 'keines gefunden');
    if (kind === 'still' || kind === 'warten') { s.l.push(['wecken>' + kind, kind === 'still' ? 'nein' : 'an']); k(s, kind, kind === 'still' ? 'nein' : 'an'); schluss(kind); return out; }

    s = schritt('<b>Schritt 3, Notfall.</b> ' + (e.notfall ? '<b>„' + esc(e.notfall) + '“</b> ist ein Notfallwort. Sepp überspringt alles andere, auch das Satzmodell.' : 'Feste Regeln prüfen zuerst, ob jemand Hilfe braucht. Kein Treffer.'), 'notfall');
    s.l.push(['wecken>notfall', 'an']); k(s, 'notfall', 'an', '', e.notfall ? '„' + esc(kurz(e.notfall, 40)) + '“' : 'kein Notfall');
    if (e.notfall) {
      s.l.push(['notfall>rettung', 'an']); k(s, 'rettung', 'an');
      schluss(''); out[out.length - 1].l.push(['notfall>ende', 'an']); return out;
    }

    s = schritt('<b>Schritt 4, Bereinigen.</b> ' + (e.norm.fixes.length ? 'Verhörer korrigiert: ' + e.norm.fixes.map(evid).join(', ') + '. ' : '') + (e.norm.t === e.text ? 'Nichts zu ändern.' : 'Aus „' + esc(e.text) + '“ wird <b>„' + esc(e.norm.t) + '“</b>.'), 'rein');
    s.l.push(['notfall>rein', 'an']); k(s, 'rein', 'an', '', esc(kurz(e.norm.t || '(leer)', 74)));

    var m = W.matrix(e), zeilen = {}; m.rows.forEach(function (r) { zeilen[r.name] = r; });
    var dran = e.gates.filter(function (g) { return g.state !== 'skip'; });
    if (!dran.length) { s.l.push(['rein>leer', 'matt']); k(s, 'leer', 'matt'); }
    else {
      s = schritt('<b>Schritt 5, Entscheiden.</b> Sepp prüft die Abzweigungen von oben nach unten. Die erste, die passt, gewinnt.', 'wahl');
      s.l.push(['rein>wahl', 'an']); k(s, 'wahl', 'an', '', 'erste passende gewinnt');
    }
    dran.forEach(function (g) {
      var ja = g.state === 'match', plan = KLASSEN.filter(function (x) { return x[0] === g.id; })[0], treffer = 0, art = ja ? 'an' : g.state === 'na' ? 'matt' : 'nein';
      s = schritt('<b>' + plan[1] + ' ' + (ja ? 'Ja.' : 'Nein.') + '</b> ' + (g.ev.length ? g.ev.map(evid).join(' + ') + '. ' : '') + esc(g.note), g.id);
      s.l.push(['wahl>' + g.id, art]);
      k(s, g.id, art, plan[1].replace('?', '') + (ja ? ': ja' : ': nein'));
      function regel(name, art, wort, detail) {
        var id = g.id + '-' + name;
        s.l.push([g.id + '>' + id, art]); k(s, id, art, wort ? name + ' „' + wort + '“' : '', '', '<b>' + name + '</b> ' + BEDEUTET[name] + ' ' + detail);
        if (ja && art === 'an') { treffer++; s.l.push([id + '>tun-' + g.id, 'an']); }
      }
      (g.id === 'person' ? g.regeln : []).forEach(function (r) { regel(r.name, r.hit ? ja && !r.veto ? 'an' : 'nein' : 'matt', kurz(r.hit, 16), r.hit ? 'Treffer: <b>„' + esc(r.hit) + '“</b>.' : 'Geprüft, kein Treffer.'); });
      plan[4].forEach(function (r) {
        var z = zeilen[r[0]];
        if (r[0] === 'MUSTER' || r[0] === 'NAV') return;
        if (!z || !z.seen) return;
        var w = m.tok.filter(function (t, i) { return z.hits[i]; }).join(' ');
        // Ein Veto-Wort, das trotz Zusage vorkommt, hat hier nichts verhindert
        regel(r[0], w ? z.veto ? ja ? 'matt' : 'nein' : ja ? 'an' : 'matt' : 'matt', w, w ? 'Treffer: <b>„' + esc(w) + '“</b>.' : 'Geprüft, kein Treffer.');
      });
      var rest = g.id === 'person' ? '' : g.id === 'browser' ? 'NAV' : plan[4].length > 1 ? 'MUSTER' : '';
      if (rest && g.state !== 'na') regel(rest, ja && !treffer ? 'an' : 'matt', ja && !treffer && g.ev.length ? g.ev[0].hit : '', ja && !treffer ? 'Das hat entschieden.' : 'Geprüft.');
      if (ja) {
        if (!plan[4].length) s.l.push([g.id + '>tun-' + g.id, 'an']);
        else if (!treffer) { var id = g.id + '-' + plan[4][0][0]; s.l.push([g.id + '>' + id, 'an'], [id + '>tun-' + g.id, 'an']); k(s, id, 'an'); }
        k(s, 'tun-' + g.id, 'an');
        s.sieger = g.id;
      }
    });

    var sieger = dran.length && dran[dran.length - 1].state === 'match' ? dran[dran.length - 1].id : '';
    if (sieger) {
      var NAME = { place: 'Ort', day: 'Tag', topic: 'Thema', past: 'vergangen', action: 'Befehl', query: 'Suche', url: 'Adresse', contact: 'Name' }, WERT = { 'null': 'keiner', 'true': 'ja' };
      s = schritt('<b>Schritt 6, Angaben.</b> ' + (e.slots.length ? e.slots.map(function (x) { return NAME[x.k] + ': <b>' + esc(WERT[x.v] || x.v) + '</b> ' + (x.ev ? 'aus ' + evid(x.ev) + '. ' : '') + esc(x.note || ''); }).join(' ') : 'Dieser Weg braucht keine Angaben aus dem Satz.'), 'angaben');
      s.l.push(['tun-' + sieger + '>angaben', 'an']);
      k(s, 'angaben', 'an', '', e.slots.map(function (x) { return NAME[x.k] + ' ' + esc(x.k === 'day' ? x.note.split(', Standard')[0].replace(/^.*\. (?=\S)/, '') : x.k === 'place' && x.v === 'null' ? 'Standort' : WERT[x.v] || kurz(x.v, 28)); }).join('<br>') || 'keine nötig');
      s = schritt('<b>Schritt 7, Abgleich.</b> ' + (e.fusion ? esc(e.fusion.note) : 'Beim Tippen gibt es nur eine Hypothese. Nichts abzugleichen.'), 'abgleich');
      s.l.push(['angaben>abgleich', 'an']); k(s, 'abgleich', 'an', '', e.fusion ? e.fusion.who + ' zählt' : 'nur eine Hypothese');
    }
    if (e.nachhoeren && dran.length) { // zweites Hören, gibt es nur am Tablet
      s.text += ' <b>Der Name ist unklar.</b> Am Tablet hört Sepp den Satz jetzt ein zweites Mal und lässt dabei nur die Namen aus den Kontakten zu. Hier bleibt es beim ersten Ergebnis.';
      if (sieger) { s.k[s.k.length - 1][3] += '<br>am Tablet: zweites Hören'; info.abgleich = s.text; }
    }
    if (!sieger && !sm.gefragt) { schluss('leer'); return out; }

    // Satzmodell: gefragt wird nur, wenn kein klarer Befehl erkannt wurde
    var da = sm.wert !== undefined, zahl = function (w) { return w.toFixed(3).replace('.', ','); }, gilt = sm.r !== e.r;
    s = schritt('<b>Schritt 8, Verstehen.</b> ' + (!sm.gefragt ? 'Der Befehl ist klar, das Satzmodell wird nicht gefragt.'
      : !da ? 'Hier fragt Sepp in der App das Satzmodell nach dem ähnlichsten Beispielsatz. ' + (S.satzModell ? 'Drück auf <b>Satzmodell laden</b>, dann rechnet die Karte mit. Bis dahin kann das Ergebnis anders sein als in der App.' : 'In dieser Fassung fehlt es, auf der <a href="https://techgaisi-lab.github.io/sepp-denkweg/" target="_blank" rel="noopener">Website</a> rechnet es mit.')
      : (sm.frage !== e.text ? 'Namen kennt das Modell nicht, darum fragt Sepp mit Maria: „' + esc(sm.frage) + '“. ' : '') + 'EmbeddingGemma 2 vergleicht mit ' + window.SeppSatz.ANZAHL + ' Beispielsätzen. Am ähnlichsten: <b>„' + esc(sm.satz) + '“</b> (' + esc(window.THEMEN[sm.thema].name) + ') mit <b>' + zahl(sm.wert) + '</b>. ' + (sm.anruf && window.THEMEN[sm.thema].aktion ? 'Der Satz ist verneint, erzählt etwas oder ist für später gedacht. Darum zählt der Treffer nicht.' : sm.anruf ? 'Der Satz klingt nach einem Anruf. Den darf nur eine feste Regel auslösen, darum zählt der Treffer nicht.' : 'Nötig sind ' + zahl(sm.grenze) + '. ' +
        (gilt ? 'Das reicht, die Antwort kommt vom Satzmodell.' : sm.wert >= sm.grenze ? 'Dieses Thema löst hier nichts aus, es bleibt beim Ergebnis der Regeln.' : 'Das reicht nicht, es bleibt beim Ergebnis der Regeln.'))), 'verstehen');
    s.l.push([sieger ? 'abgleich>verstehen' : 'rein>verstehen', 'an']);
    k(s, 'verstehen', sm.gefragt && da ? 'an' : 'matt', '', !sm.gefragt ? 'nicht gefragt' : !da ? 'Modell nicht geladen' : zahl(sm.wert) + (sm.anruf ? ', zählt nicht' : (gilt ? ' reicht, nötig ' : ', nötig ') + zahl(sm.grenze)) + '<br>„' + esc(kurz(sm.satz, 30)) + '“');
    if (da) sm.themen.forEach(function (w, i) {
      var id = 'thema-' + i, art = i !== sm.thema ? 'matt' : gilt ? 'an' : 'nein';
      s.l.push(['verstehen>' + id, art]); k(s, id, art, window.THEMEN[i].name + ' ' + w.toFixed(2).replace('.', ','), '', '<b>Ähnlichkeit ' + zahl(w) + '.</b> ' + allgemein(K[id]));
    });

    s = schritt('<b>Schritt 9, Ausführen.</b> <b>' + esc(end.call) + '</b> ' + esc(end.then), 'tun');
    s.l.push(['verstehen>tun', 'an']); k(s, 'tun', 'an', '', esc(kurz(end.call.replace(/\\u0001/g, ' | '), 90)));
    var offen = sm.gefragt && !da;
    s = schritt('<b>' + (offen ? 'Ergebnis ohne Satzmodell: ' : 'Ergebnis: ') + esc(end.was) + '</b> ' + (offen ? 'Mit Satzmodell kann Sepp hier anders antworten.' : end.cls === 'QUESTION' ? esc(end.then) : 'Der Weg leuchtet grün. Tipp auf einen Knoten, um zu sehen, was dort passiert ist.'), 'ende');
    s.l.push(['tun>ende', 'an']); k(s, 'ende', /FALLBACK|EMPTY/.test(end.cls) ? 'nein' : 'an', end.was);
    if (end.cls === 'QUESTION') ['ja', 'nein'].forEach(function (x) { s.l.push(['ende>' + x, 'an']); k(s, x, 'an', x === 'ja' && sm.r.name ? 'Ja: ' + sm.r.name + ' anrufen' : '', '', allgemein(K[x])); });
    return out;
  }

  // ---------- Schritte anzeigen ----------
  function zeige(n) {
    pos = Math.max(-1, Math.min(n, schritte.length - 1));
    var kn = {}, li = {};
    for (var i = 0; i <= pos; i++) { schritte[i].k.forEach(function (x) { kn[x[0]] = x; }); schritte[i].l.forEach(function (x) { if (li[x[0]] !== 'an') li[x[0]] = x[1]; }); }
    Object.keys(K).forEach(function (id) { var x = kn[id]; male(K[id], x && x[1], x && x[2], x && x[3]); });
    Object.keys(L).forEach(function (id) { L[id].el.setAttribute('class', 'l ' + (li[id] || '')); });
    var s = schritte[pos];
    if (s) { K[s.haupt].el.classList.add('jetzt'); $('text').innerHTML = s.text; }
    else $('text').innerHTML = satz.value.trim() ? 'Drück auf <b>Los</b>, dann läuft der Satz durch die Karte.' : 'Schreib oder sprich einen Satz, dann läuft er durch die Karte.';
    $('zurueck').disabled = pos <= 0; $('weiter').disabled = pos >= schritte.length - 1;
    if (s) folge(s);
  }
  function halt() { clearTimeout(uhr); uhr = 0; $('spielen').textContent = 'Abspielen'; regen(false); }
  function takt() {
    if (pos >= schritte.length - 1) { halt(); return; }
    zeige(pos + 1);
    uhr = setTimeout(takt, pos === 0 ? 900 : 1500);
  }
  function spiele() { halt(); if (!schritte.length) return zeige(-1); if (pos >= schritte.length - 1) zeige(-1); $('spielen').textContent = 'Pause'; regen(true); takt(); }
  // ---------- Satzmodell ----------
  var werte = null, rechner = null, bereit = false, warten = {}, nr = 0, lauf = 0;
  function modellInfo(t, bad) { $('pegel').textContent = t; $('pegel').className = bad ? 'fehler' : ''; }
  function ladeModell() {
    if (rechner) return;
    $('modell').disabled = true;
    rechner = new Worker('satz-arbeiter.js', { type: 'module' });
    rechner.onerror = function (e) { rechner.terminate(); rechner = null; $('modell').disabled = false; modellInfo('Satzmodell startet nicht: ' + (e.message || 'Der Browser unterstützt es nicht.'), true); };
    rechner.onmessage = function (e) {
      var m = e.data;
      if (m.typ === 'stand') modellInfo('Lade Satzmodell, ' + Math.round(m.da / 1e6) + ' von ' + Math.round(m.alle / 1e6) + ' MB (nur beim ersten Mal)');
      if (m.typ === 'startet') modellInfo('Starte Satzmodell');
      if (m.typ === 'bereit') { bereit = true; $('modell').hidden = true; modellInfo(''); if (schritte.length && !window.seppMikrofon.an()) los(); }
      if (m.typ === 'werte' && warten[m.nr]) { warten[m.nr](m.werte); delete warten[m.nr]; }
      if (m.typ === 'fehler') {
        rechner.terminate(); rechner = null; bereit = false; $('modell').hidden = $('modell').disabled = false; modellInfo('Satzmodell: ' + m.text, true);
        Object.keys(warten).forEach(function (n) { warten[n](null); }); warten = {};
      }
    };
    rechner.postMessage({ plan: S.satzModell });
  }
  /** Ähnlichkeiten zum Satz: aus dem Modell, bei den Beispielen der Karte auch vorgerechnet. */
  function vergleiche() {
    var e = W.lauf(satz.value, { seite: $('seite').checked, wecken: $('wecken').checked, eng: asr ? worte(asr.narrow) : eng, bef: asr ? worte(asr.cmd) : '' });
    if (!W.satz(e).gefragt) return Promise.resolve(null);
    var t = window.SeppSatz.fuersModell(e.text);
    if (window.SATZ_TREFFER[t]) return Promise.resolve(window.SATZ_TREFFER[t]);
    if (!bereit) return Promise.resolve(null);
    return new Promise(function (ok) { warten[++nr] = ok; rechner.postMessage({ nr: nr, satz: t }); });
  }
  if (S.satzModell) {
    $('modell').hidden = false; $('modell').textContent = 'Satzmodell laden (' + Math.round(S.satzModell.dateien.reduce(function (n, d) { return n + d.bytes; }, 0) / 1e6) + ' MB)';
    $('modell').addEventListener('click', ladeModell);
    // Schon einmal geladen: von selbst starten, alte Fassungen wegräumen
    if (window.caches) caches.keys().then(function (l) {
      l.forEach(function (n) { if (/^sepp-satz-/.test(n) && n !== S.satzModell.lager) caches.delete(n); });
      if (l.indexOf(S.satzModell.lager) >= 0) return caches.open(S.satzModell.lager).then(function (c) { return c.keys(); }).then(function (k) { if (k.length === S.satzModell.dateien.length) ladeModell(); });
    }).catch(function () {});
  }

  function los() { var l = ++lauf; halt(); vergleiche().then(function (w) { if (l === lauf) { werte = w; starte(); } }); }
  function starte() { schritte = plane(); pos = -1; if (calm.matches) { zeige(schritte.length - 1); return; } zeige(-1); spiele(); }

  // ---------- Ausschnitt: ziehen, zoomen, mitlaufen ----------
  var cam = { x: 0, y: 0, s: 1 }, eigen = false, gezogen = false, finger = {};
  function setze(sanft) { welt.classList.toggle('gleiten', !!sanft && !calm.matches); welt.style.transform = 'translate(' + cam.x + 'px,' + cam.y + 'px) scale(' + cam.s + ')'; }
  function passt() { return Math.min((feld.clientWidth - 40) / BREIT, (feld.clientHeight - 16) / HOCH); }
  function ganz(sanft) { var s = passt(); cam = { s: s, x: (feld.clientWidth - BREIT * s) / 2, y: (feld.clientHeight - HOCH * s) / 2 }; setze(sanft); }
  function folge(s) {
    if (eigen) return;
    // Am Ende immer die ganze Karte zeigen, wenn sie noch erkennbar ist
    if (passt() >= .6 || s.haupt === 'ende' && passt() >= .33) { ganz(true); return; }
    // Kleine Fläche: der Ausschnitt läuft mit dem Schritt mit
    var k = K[s.haupt], z = Math.min(1, Math.max(.72, feld.clientWidth / 620)), mitte = s.sieger ? 'tun-' + s.sieger : '';
    var x = k.x + k.w / 2, w = KLASSEN.some(function (c) { return c[0] === s.haupt; }) ? 420 : 0;
    if (w && feld.clientWidth / z > 640) x += w / 2; else if (mitte) x += 170; else if (s.haupt === 'verstehen' && feld.clientWidth / z > 640) x += 170;
    cam = { s: z, x: feld.clientWidth / 2 - x * z, y: feld.clientHeight / 2 - k.y * z }; setze(true);
  }
  function zoom(f, px, py) { var s = Math.max(.2, Math.min(2.5, cam.s * f)); f = s / cam.s; cam.x = px - (px - cam.x) * f; cam.y = py - (py - cam.y) * f; cam.s = s; eigen = true; setze(); }
  feld.addEventListener('pointerdown', function (e) { finger[e.pointerId] = [e.clientX, e.clientY]; gezogen = false; });
  addEventListener('pointermove', function (e) {
    var f = finger[e.pointerId]; if (!f) return;
    var ids = Object.keys(finger), dx = e.clientX - f[0], dy = e.clientY - f[1];
    if (!gezogen && Math.abs(dx) + Math.abs(dy) < 6 && ids.length < 2) return;
    gezogen = eigen = true;
    if (ids.length === 2) {
      var a = finger[ids[0]], b = finger[ids[1]], vor = Math.hypot(a[0] - b[0], a[1] - b[1]);
      f[0] = e.clientX; f[1] = e.clientY;
      var r = feld.getBoundingClientRect(); zoom(Math.hypot(a[0] - b[0], a[1] - b[1]) / (vor || 1), (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
    } else { cam.x += dx; cam.y += dy; f[0] = e.clientX; f[1] = e.clientY; setze(); }
  });
  ['pointerup', 'pointercancel'].forEach(function (t) { addEventListener(t, function (e) { delete finger[e.pointerId]; }); });
  feld.addEventListener('wheel', function (e) {
    e.preventDefault(); var r = feld.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey || !e.deltaX && Math.abs(e.deltaY) >= 100) zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .002)), e.clientX - r.left, e.clientY - r.top);
    else { cam.x -= e.deltaX; cam.y -= e.deltaY; eigen = true; setze(); }
  }, { passive: false });
  // Mit der Tastatur erreichte Knoten ins Bild holen, der Browser darf die Fläche nicht selbst verschieben
  feld.addEventListener('scroll', function () { feld.scrollTop = feld.scrollLeft = 0; });
  welt.addEventListener('focusin', function (e) {
    if (!e.target.matches(':focus-visible')) return;
    var r = e.target.getBoundingClientRect(), f = feld.getBoundingClientRect();
    if (r.left < f.left || r.right > f.right || r.top < f.top || r.bottom > f.bottom) { cam.x += f.left + f.width / 2 - r.left - r.width / 2; cam.y += f.top + f.height / 2 - r.top; eigen = true; setze(true); }
  });

  // ---------- Regen im Hintergrund, nur während der Satz läuft ----------
  var c = $('regen'), g = c.getContext('2d'), tropfen = [], regnet = 0, Z = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜ0123456789';
  function flaeche() { c.width = feld.clientWidth; c.height = feld.clientHeight; tropfen = []; for (var i = 0; i < c.width / 22; i++) tropfen.push(-Math.random() * 60); }
  function regen(an) {
    clearInterval(regnet); if (!an || calm.matches) return;
    regnet = setInterval(function () {
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.09)'; g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-over'; g.fillStyle = '#00E564'; g.font = '15px monospace';
      tropfen.forEach(function (t, i) { g.fillText(Z[Math.random() * Z.length | 0], i * 22, t * 18); tropfen[i] = t * 18 > c.height && Math.random() > .96 ? 0 : t + 1; });
    }, 70);
  }

  // ---------- Bedienung ----------
  var BEISPIELE = window.BEISPIELE;
  $('beispiel').innerHTML = '<option value="">Beispiele</option>' + BEISPIELE.map(function (b, i) { return '<option value="' + i + '">' + b[0] + (b[1] ? ' (Website offen)' : b[2] ? ' (Verhörer)' : '') + '</option>'; }).join('');
  $('beispiel').addEventListener('change', function () {
    var b = BEISPIELE[this.value]; this.value = ''; if (!b) return;
    window.seppMikrofon.stop(''); asr = null; satz.value = b[0]; $('seite').checked = !!b[1]; $('wecken').checked = false; eng = b[2] || ''; eigen = false; los();
  });
  $('form').addEventListener('submit', function (e) { e.preventDefault(); window.seppMikrofon.stop(''); eigen = false; satz.blur(); los(); });
  satz.addEventListener('input', function () { lauf++; asr = null; eng = ''; halt(); schritte = []; zeige(-1); });
  ['seite', 'wecken'].forEach(function (i) { $(i).addEventListener('change', function () { if (!window.seppMikrofon.an()) los(); }); });
  $('weiter').addEventListener('click', function () { halt(); eigen = false; zeige(pos + 1); });
  $('zurueck').addEventListener('click', function () { halt(); eigen = false; zeige(pos - 1); });
  $('spielen').addEventListener('click', function () { if (uhr) halt(); else { eigen = false; if (schritte.length) spiele(); else los(); } });
  $('ganz').addEventListener('click', function () { eigen = true; ganz(true); });
  window.seppMikrofon.beginn = function () { lauf++; halt(); asr = null; eng = ''; schritte = []; zeige(-1); $('text').innerHTML = 'Sprich jetzt. Danach läuft der Satz durch die Karte.'; };
  window.seppMikrofon.fertig = function (h) { asr = h; eng = ''; eigen = false; los(); };
  new ResizeObserver(function () { flaeche(); if (!eigen) { if (schritte[pos]) folge(schritte[pos]); else ganz(); } }).observe(feld);

  // ---------- Start ----------
  $('version').textContent = S.version;
  function start(st) {
    if (st && st.satz !== undefined) { satz.value = st.satz; eng = st.eng || ''; ['seite', 'wecken'].forEach(function (i) { $(i).checked = !!st[i]; }); }
    fetch('app/intent.js').then(function (r) { return r.text(); }).then(W.setCode).catch(function () {}).then(los);
  }
  zeige(-1);
  var hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(function () { return { satz: satz.value, eng: eng, seite: $('seite').checked, wecken: $('wecken').checked }; });
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
