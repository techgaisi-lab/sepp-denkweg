// Übertragung von WakeWords.rest(), leise() und fern() aus der App. Die Wortlisten liest der Bau direkt aus dem Java-Code.
self.seppWecken = function (text) {
  var S = self.SEPP, hat = function (l, w) { return l.indexOf(w) >= 0; };
  var ws = text.trim().toLowerCase().split(/\s+/);
  if (!ws[0]) return null;
  for (var i = 0; i < Math.min(3, ws.length); i++) {
    var weak = hat(S.weak, ws[i]) && ws.slice(0, i).every(function (w) { return hat(S.lead, w); });
    if (hat(S.strong, ws[i]) || weak || i > 0 && hat(S.leise, ws[i]) && hat(S.gruss, ws[i - 1])) return { rest: ws.slice(i + 1).join(' '), word: ws[i] };
  }
  if (ws[0] === 'selbst' && ws.length <= 6) return { rest: ws.slice(1).join(' '), word: 'selbst' };
  return null;
};
/** "Sepp" nur undeutlich gehört. Ob es zählt, entscheidet danach der Satz. */
self.seppLeise = function (text) {
  var S = self.SEPP, ws = text.trim().toLowerCase().split(/\s+/);
  if (ws.length < 3) return null;
  var l = S.leise.indexOf(ws[0]) >= 0, f = !l && S.fern.indexOf(ws[0]) >= 0;
  return l || f ? { rest: ws.slice(1).join(' '), word: ws[0], leise: true, fern: f } : null;
};
