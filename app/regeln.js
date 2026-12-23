// Notfälle gehen vor dem Modell über feste Wörter. Verneintes ("nicht gestürzt") zählt nicht.
globalThis.notfall = function (satz) {
  var s = satz.toLowerCase().replace(/\b1 ?4 ?4\b/g, 'hundertvierundvierzig').replace(/[^a-zäöüß ]/g, ' ').replace(/\s+/g, ' ').trim();
  var M = [
    /\b(ge?)?stürzt\b/,
    // Rettung, Notarzt oder 144 samt Bitte, in jeder Wortstellung: "Kannst du die Rettung anrufen"
    /\b(hundert ?(und ?)?vierundvierzig|(eins|ein|ans) vier vier)\b/,
    /\b(rettung|rettungswagen|notarzt|notärztin|krankenwagen|notruf)\b.*\b(an|her|\w*rufen?|\w*holen?|verständigen?|wählen?|schicken?|kommen|brauche?n?|bitte|schnell|sofort)\b/,
    /\b(\w*rufe?n?|ruaf|hole?n?|verständigen?|verständige|wähle?n?|schicke?n?|brauche?n?|brauch|bitte|schnell|sofort)\b.*\b(rettung|rettungswagen|notarzt|notärztin|krankenwagen|notruf)\b/,
    /^(bitte )?(die |den |einen |an )?(rettung|rettungswagen|notarzt|krankenwagen|notruf)( bitte)?$/, /^(?!.*\b(morgen|später|termin|montag|dienstag|mittwoch|donnerstag|freitag)\b).*\b(den|einen|an) (arzt|doktor) (an)?rufen\b/,
    /\bruf (schnell |bitte )?(jemanden|jemand|wen|hilfe)\b(?!.* an$)/, /\bruf (sofort|schnell) (jemanden|jemand|wen)\b/, /\b(hin|um|hinunter|runter|herunter|zusammen)(ge|g)?f(allen|oin|alln)\b/, /\bausgerutscht\b/, /\b(keine?|ka) luft\b/, /\b(am|auf dem|vom) bod(en|n)\b.*\b(nicht|ned)\b/, /\b(komm|komme|kann|kau)\b.*\b(nicht|ned)\b.*\b(auf|aufstehen|hoch)$/,
    /\b(schmerz\w*|druck|drückt|sticht|stechen|weh)\b.*\bbrust\b/, /\bbrust(schmerz\w*|korb)\b/, /\bbrust\b.*\b(schmerz\w*|weh|drückt|sticht)\b/, /\bschnürt\b.*\bbrust\b/, /\bherzinfarkt\b/, /\bschlaganfall\b/, /\bbewusstlos\b/, /\b(reagiert|atmet)\b.*\b(nicht|ned)\b/, /\b(nicht|ned|nimmer) (mehr )?(atmen|ansprechbar|ansprechen)\b/, /\bmundwinkel\b/,
    /\bbluten?\b.*\bstark\b/, /\bblute\b/, /\bhört nicht auf zu bluten\b/, /\b(arm|bein|gesicht)\b.*\b(taub|gelähmt|spüren)\b/, /\b(ruf|hol|brauche?|schnell|sofort)\b.*\b(rettung|notarzt|arzt|krankenwagen)\b/, /\b(dringend|schnell|sofort) hilfe\b/, /^(bitte )?(hilfe|hilf mir|helft mir)( bitte)?$/
  ];
  // Wissensfrage, niemand in Not: "Was ist ein Herzinfarkt"
  if (/^(was ist|was sind|was bedeutet|was heißt|wie erkennt man) (ein |eine |einen |der |die |das )?\S+$/.test(s)) return '';
  if (/\b(hingefallen|gestürzt|umgefallen) bin ich nicht\b/.test(s)) return '';
  if (/\b(nicht|ned|nie) (ge)?(stürzt|hingefallen|umgefallen|ausgerutscht)\b/.test(s)) return '';
  for (var i = 0; i < M.length; i++) { var m = s.match(M[i]); if (m) return m[0]; }
  return '';
};
