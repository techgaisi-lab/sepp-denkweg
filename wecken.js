// Übertragung von WakeWords.rest() aus der App. Die Wortlisten liest der Bau direkt aus dem Java-Code.
self.seppWecken = function (text) {
  var S = self.SEPP;
  var ws = text.trim().toLowerCase().split(/\s+/);
  if (!ws[0]) return null;
  for (var i = 0; i < Math.min(3, ws.length); i++) {
    var weak = S.weak.indexOf(ws[i]) >= 0 && ws.slice(0, i).every(function (w) { return S.lead.indexOf(w) >= 0; });
    if (S.strong.indexOf(ws[i]) >= 0 || weak) return { rest: ws.slice(i + 1).join(' '), word: ws[i] };
  }
  if (ws[0] === 'selbst' && ws.length <= 6) return { rest: ws.slice(1).join(' '), word: 'selbst' };
  return null;
};
