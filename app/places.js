// Ortsnamen nach Klang zuordnen. Vosk kennt die meisten Gemeindenamen nicht und schreibt
// ähnlich klingende Wörter ("preis baum" statt "Pressbaum"). Vergleich über die Kölner Phonetik
// (Postel 1969), dem gängigen Lautverfahren für Deutsch, plus Buchstaben-Abstand als Feinschliff.
// Namensliste: places-data.js (Gemeinden Österreichs, Statistik Austria, dazu Städte und Urlaubsorte).
(function (global) {
  'use strict';

  function norm(s) {
    return String(s).toLowerCase().replace(/ß/g, 'ss').replace(/[^a-zäöü ]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // Kölner Phonetik
  function koeln(word) {
    var s = norm(word).replace(/ /g, '').replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
    var out = '', prev = '';
    for (var i = 0; i < s.length; i++) {
      var c = s[i], p = s[i - 1] || '', n = s[i + 1] || '', code;
      if ('aeijouy'.indexOf(c) >= 0) code = '0';
      else if (c === 'h') code = '';
      else if (c === 'b') code = '1';
      else if (c === 'p') code = n === 'h' ? '3' : '1';
      else if (c === 'd' || c === 't') code = 'csz'.indexOf(n) >= 0 ? '8' : '2';
      else if (c === 'f' || c === 'v' || c === 'w') code = '3';
      else if (c === 'g' || c === 'k' || c === 'q') code = '4';
      else if (c === 'c') {
        if (i === 0) code = 'ahkloqrux'.indexOf(n) >= 0 ? '4' : '8';
        else code = ('sz'.indexOf(p) < 0 && 'ahkoqux'.indexOf(n) >= 0) ? '4' : '8';
      } else if (c === 'x') code = 'ckq'.indexOf(p) >= 0 ? '8' : '48';
      else if (c === 'l') code = '5';
      else if (c === 'm' || c === 'n') code = '6';
      else if (c === 'r') code = '7';
      else if (c === 's' || c === 'z') code = '8';
      else code = '';
      if (code !== prev) out += code;
      if (code !== '') prev = code; else if (c !== 'h') prev = code;
    }
    return out.charAt(0) + out.slice(1).replace(/0/g, '');
  }

  function lev(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length, d = [];
    for (var i = 0; i <= m; i++) d[i] = [i];
    for (var j = 0; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }

  var index = null;
  function build() {
    var list = global.SEPP_PLACES || [];
    index = list.map(function (name) {
      var n = norm(name);
      return { name: name, n: n, flat: n.replace(/ /g, ''), k: koeln(n) };
    });
  }

  /**
   * Bester Treffer für einen gehörten Ortsnamen, oder null.
   * Gibt { name, score } zurück; score 1 = genau, je kleiner desto unsicherer.
   */
  function match(heard) {
    if (!index) build();
    if (!heard || !index.length) return null;
    var h = norm(heard), flat = h.replace(/ /g, ''), k = koeln(h);
    if (flat.length < 3) return null;
    var best = null;
    for (var i = 0; i < index.length; i++) {
      var e = index[i];
      if (e.flat === flat) return { name: e.name, score: 1 };
      // Grober Vorfilter über die Länge
      if (Math.abs(e.flat.length - flat.length) > Math.max(4, flat.length * 0.5)) continue;
      var dk = lev(e.k, k) / Math.max(e.k.length, k.length, 1);
      if (dk > 0.5) continue;
      var dl = lev(e.flat, flat) / Math.max(e.flat.length, flat.length);
      var score = 1 - (0.65 * dk + 0.35 * dl);
      if (!best || score > best.score) best = { name: e.name, score: score };
    }
    return best && best.score >= 0.62 ? best : null;
  }

  var exactMap = null;
  /** Genau bekannter Ort (ohne Klangvergleich), oder null. Schnell, für die Satzanalyse. */
  function exact(heard) {
    if (!index) build();
    if (!exactMap) { exactMap = {}; index.forEach(function (e) { exactMap[e.flat] = e.name; }); }
    var f = norm(heard).replace(/ /g, '');
    return exactMap[f] ? { name: exactMap[f], score: 1 } : null;
  }

  global.SeppPlaces = { match: match, exact: exact, koeln: koeln };
})(typeof window !== 'undefined' ? window : globalThis);
