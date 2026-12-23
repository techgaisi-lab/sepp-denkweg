// Aus dem Quellcode von Sepp 0.10.0 gelesen, nicht von Hand ändern
window.SEPP = {"zeit":"\\b(wie spät|wie viel uhr|uhrzeit)\\b","datum":"\\b(welcher tag|welches datum|der wievielte|den wievielten|welchen tag haben wir|was (ist|haben wir) heute für ein(en)? tag|was für ein tag ist heute)\\b","modell":"vosk-model-small-de-0.15","version":"0.10.0","strong":["sap","selb","sept","sep","seppel","sepp","seb","zepp","sepps"],"weak":["app"],"lead":["hallo","hey","he","hi","servus","heise","heiße","heiß","diese","das","ja","du","geh","grüß","gott"],"warten":9,"wetter":25,"antwort":7,"nichts":3.2,"modellDateien":["vosk/modell-1.zip","vosk/modell-2.zip"]};
window.ortsAnfrage = function (r) {
    var guess = r.place ? SeppPlaces.match(r.place) : null;
    // Sicherer Klangtreffer zuerst (Vosk kennt die meisten Ortsnamen nicht), sonst erst das Gehörte
    var query = !r.place ? ''
      : guess && guess.score >= 0.85 ? guess.name + '\u0001' + r.place
      : r.place + (guess && guess.score >= 0.7 ? '\u0001' + guess.name : '');
    return { guess: guess, query: query };
};
