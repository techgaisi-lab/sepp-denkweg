// Deutet einen gesprochenen Befehl. Vosk liefert klein geschriebenen Text ohne Satzzeichen
// und verhört manche Wörter typisch (gemessen mit Sprachsynthese + Vosk, siehe corpus/).
// Rückgabe:
//   { kind: 'weather', day: 0..8 | 'overview', place: 'wien' | null, topic: 'rain'|'snow'|'temp'|'clothes'|'storm'|'general' }
//   { kind: 'anruf' | 'nachricht' | 'lesen', name: 'Maria' | null, gesagt: 'maria', unsicher: true|false }
//   { kind: 'nachrichten' | 'kontakte' } und { kind: 'notruf', answer: '…' }
//   { kind: 'time' | 'date' | 'past' | 'none' | 'unknown', answer: '…' }
(function (global) {
  'use strict';

  var DAYS = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];
  var NUM = { zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8 };

  // \b kennt in JS keine Umlaute, darum eigene Wortgrenzen
  var B0 = '(?:^|[^a-zäöüß])', B1 = '(?=$|[^a-zäöüß])';
  function rx(words) { return new RegExp(B0 + '(?:' + words + ')' + B1); }
  var cache = {};
  function has(t, words) { return (cache[words] || (cache[words] = rx(words))).test(t); }

  // ---------- Text glätten ----------

  // Umgangssprache und Zusammenziehungen auf eine Form bringen
  var SWAP = {
    wirds: 'wird es', gibts: 'gibt es', regnets: 'regnet es', schneits: 'schneit es', schauts: 'schaut es',
    hats: 'hat es', ists: 'ist es', gehts: 'geht es', kommts: 'kommt es', bleibts: 'bleibt es', wirdś: 'wird es',
    heut: 'heute', heit: 'heute', net: 'nicht', nix: 'nichts', brauch: 'brauche', zieh: 'ziehe',
    wieviel: 'wie viel', wieviele: 'wie viele', spielmusik: 'spiel musik', uebermorgen: 'übermorgen',
    wätter: 'wetter', wettervorhersagen: 'wettervorhersage', wetterberichte: 'wetterbericht', fürs: 'für das'
  };

  // Typische Verhörer von Vosk (gemessen: Sprachsynthese -> Vosk, siehe corpus/asr.py).
  // Nur in Satzlagen, in denen das Original fast sicher ein Wetterwort war.
  var DAYWORD = '(?:heute|morgen|übermorgen|jetzt|nachher|am \\S+|nächsten \\S+|diesen \\S+|kommenden \\S+|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)';
  var FIX = [
    // Satzanfänge
    [/(^| )(ist|wird|gibt|hat|bleibt) als( |$)/g, '$1$2 es$3'],
    [/(^| )wirst es( |$)/g, '$1wird es$2'],
    [/(^| )wird essen( |$)/g, '$1wird es$2'],
    // Zeit
    [/(^| )(drüber|üben|über|übel) morgen( |$)/g, '$1übermorgen$3'],
    [/(^| )mochten( |$)/g, '$1morgen$2'],
    [/(^| )(nächstem|nächster|nächstes|nächste nun|möchten|nächste) (montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)( |$)/g, '$1nächsten $3$4'],
    [/(^| )nun tag( |$)/g, '$1montag$2'], [/(^| )freier tag( |$)/g, '$1freitag$2'], [/(^| )mit woch( |$)/g, '$1mittwoch$2'],
    [/(^| )donners tag( |$)/g, '$1donnerstag$2'], [/(^| )sams tag( |$)/g, '$1samstag$2'], [/(^| )diens tag( |$)/g, '$1dienstag$2'],
    [/(^| )(ihnen|bis|innen|im|binnen|beim|in) (zwei|drei|vier|fünf|sechs|sieben) tagen?( |$)/g, '$1in $3 tagen$4'],
    [/(^| )(dem|den|die|in den) letzten (zwei |drei |paar )?tage(n)?( |$)/g, '$1die nächsten $3tage$5'],
    [/(^| )letzten (montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)( |$)/g, '$1nächsten $2$3'],
    [/(^| )mochte (nachmittag|vormittag|früh|abend|mittag|nacht)( |$)/g, '$1morgen $2$3'],
    [/(^| )(die|in der) nächster zeit( |$)/g, '$1$2 nächste zeit$3'],
    // Wetterwörter
    [/(^| )wie (waren|warten|warmen|war im|warn)( |$)/g, '$1wie warm$3'],
    [/(^| )(es|wird|ist) ((?:\S+ ){0,3})waren( draußen| heute| morgen| werden|$)/g, '$1$2 $3warm$4'],
    [/(^| )(ist|wird) es ((?:\S+ ){0,4})(waren|warten)( |$)/g, '$1$2 es $3warm$5'],
    [/(^| )(es|ist) ((?:\S+ ){0,5})werner( |$)/g, '$1$2 $3wärmer$4'],
    [/(^| )(ist|wird) es ((?:\S+ ){0,4})heißt( es)?( |$)/g, '$1$2 es $3heiß$5'],
    [/(^| )(gibt es|ist es|wird es) ((?:\S+ ){0,4})neben\S*( |$)/g, '$1$2 $3nebel$4'],
    [/(^| )donald es( |$)/g, '$1donnert es$2'],
    [/(^| )spazierengehen( |$)/g, '$1spazieren gehen$2'],
    [/(^| )(gibt es|ist es|wird es|hat es) norwegen( |$)/g, '$1$2 morgen$3'],
    [/(^| )(viel|wieviel|wie viel) reben( |$)/g, '$1$2 regen$3'],
    [/(^| )(einen|einem|den|ein|keinen|kein) (regen )?(scheren|schärfen|schierem|schieren|schirmen|schirme|schämen|schweren|schimmern)( |$)/g, '$1$2 regenschirm$5'],
    [/(^| )regem( |$)/g, '$1regen$2'],
    [/(^| )(wird es|(?<!gibt )es) ((?:\S+ ){0,3})(schnallen|schneiden)( |$)/g, '$1$2 $3schneien$5'],
    [/(^| )geschnallt es( |$)/g, '$1schneit es$2'],
    [/(^| )(hat es|gibt es|gibts) ((?:\S+ ){0,3})rost( |$)/g, '$1$2 $3frost$4'],
    [/(^| )(gibt es|gibts|kommt) ((?:\S+ ){0,3})(hagen|hageln)( |$)/g, '$1$2 $3hagel$5'],
    [/(^| )(gibt es|gibts|ist es|wird es) ((?:\S+ ){0,3})neben( |$)/g, '$1$2 $3nebel$4'],
    [/(^| )(es|wird es|ist es) ((?:\S+ ){0,3})rutsche( |$)/g, '$1$2 $3rutschig$4'],
    [/(^| )sony( |$)/g, '$1sonne$2'],
    [/(^| )(waren|warm|kalt|frisch) (grausam|grausen)( |$)/g, '$1$2 draußen$4'],
    [/(^| )regen (schärfen|scheren|schirmen)( |$)/g, '$1regenschirm$3'],
    [/(^| )(regnitz|rechnet es|rechnets)( |$)/g, '$1regnet es$3'],
    [/(^| )(gibt es|kommt|ist|wird|kein) wegen( |$)/g, '$1$2 regen$3'],
    [/(^| )wegen angesagt( |$)/g, '$1regen angesagt$2'],
    [/(^| )(gewähr|gewählter|gewettert|gewitterte|gewitter es)( |$)/g, '$1gewitter$3'],
    [/(^| )heiterer( |$)/g, '$1heiter$2'],
    [/(^| )ölig( |$)/g, '$1böig$2'],
    [/(^| )grausen( |$)/g, '$1draußen$2'],
    [/(^| )(es|wird es|ist es) ((?:\S+ ){0,3})(wenn sich|wenn dich|wien dich|wien des|wien bis|wenn durch|mir in dich|wir im dich|notwendig|wind ich|winde)( |$)/g, '$1$2 $3windig$5']
  ];

  function clean(s) {
    var t = String(s || '').toLowerCase()
      .replace(/(\w)['’´`]s\b/g, '$1s')         // regnet's -> regnets
      .replace(/[-–]/g, ' ')
      .replace(/[.,!?;:„“"'’()]/g, ' ')
      .replace(/\s+/g, ' ').trim();
    t = t.split(' ').map(function (w) { return SWAP[w] || w; }).join(' ');
    for (var i = 0; i < FIX.length; i++) t = t.replace(FIX[i][0], FIX[i][1]).replace(FIX[i][0], FIX[i][1]);
    return t.replace(/(^|\s)über morgen(?=\s|$)/g, '$1übermorgen').replace(/\s+/g, ' ').trim();
  }

  // ---------- Wörter ----------

  // Eindeutig Wetter. "donner" ohne "donnerstag", "schnei" ohne "schneiden".
  var STRONG =
    'wetter[a-zäöüß]*|vorhersage|prognose|regen[a-zäöüß]*|regnet|regnen|regnerisch|nieselt|niesel[a-zäöüß]*|' +
    '[a-zäöüß]*schnee[a-zäöüß]*|schneit|schneien|gewitter[a-zäöüß]*|gewittert|donnert|donner(?!stag)[a-zäöüß]*|blitzt|blitze|blitzen|' +
    'sturm|stürmisch|stürme|stürmt|orkan|unwetter[a-zäöüß]*|[a-zäöüß]*nebel[a-zäöüß]*|neblig|frost[a-zäöüß]*|friert|frieren|glatteis|trübe|' +
    'hagel[a-zäöüß]*|hagelt|graupel[a-zäöüß]*|[a-zäöüß]*schauer|sonnig|bewölkt|wolkig|bedeckt|sonnenschein|temperatur[a-zäöüß]*|' +
    'minusgrade|plusgrade|hitze[a-zäöüß]*|wie viel grad|wie viele grad|unter null|über null|null grad|' +
    'trüb|böig|böen|glätte|schüttet es|schütten wird|sturm[a-zäöüß]*|eisig|gefrieren|nebelig|' +
    'wintermantel|gummistiefel|regenjacke|regenmantel|regenhose|streusplitt|schneeketten|föhn|föhnsturm|' +
    'winterjacke|übergangsjacke|daunenjacke|winterschuhe|winterstiefel|fön|sonnig[a-zäöüß]*';

  // Nur mit Bezug auf Zeit, draußen oder als Frage Wetter
  var WEAK =
    'kalt|kälter|kühl|kühler|warm|wärmer|heiß|heißer|heiter|schön|schöner|schönes|schönen|windig|wind|' +
    'wolken|sonne|grad|glatt|glatte|glatter|rutschig|nass|trocken|anziehen|jacke|mantel|handschuhe|haube|mütze|schal|' +
    'frisch|ungemütlich|weiß|hell|gutes wetter|draußen|schirm|regenschirm|schüttet|schütten|wie stark|' +
    'winter|streuen|minus|plus|pullover|pulli|weste|stiefel|bläst|weht|sonnenbrille|sonnencreme|sonnenhut|' +
    'regentag|sonnentag|schöne tag|herbstlich|frühlingshaft|sommerlich|winterlich|eiskalt|bitterkalt|lau|mild|schwül';

  var CONTEXT =
    'heute|morgen|übermorgen|jetzt|gerade|momentan|aktuell|nachher|später|nacht|abend|nachmittag|vormittag|' +
    'früh|mittag|tag|tage|tages|tagsüber|wochenende|woche|tagen|zeit|stunden|moment|draußen|scheint|' + DAYS.join('|') + '|' +
    'wird es|ist es|hat es|gibt es|brauche ich|soll ich|muss ich|kann ich|nehme ich|reicht|bleibt es|kommt|wird das|' +
    'der wind|weht|werde ich|werden wir|haben wir|kriegen wir|brauchen wir|bekommen wir|soll es|wird der|wann';

  // Kern: diese Wörter meinen fast immer das Wetter, auch in einem Aussagesatz ("morgen regnet es")
  var CORE =
    'wetter|wetterbericht|wettervorhersage|wetterlage|wetteraussichten|wetterprognose|vorhersage|prognose|' +
    'regnet|regnen|regnets|schneit|schneien|gewittert|gewittern|hagelt|stürmt|nieselt|graupelt|gefriert|' +
    'unwetter[a-zäöüß]*|sturmwarnung|unwetterwarnung|glatteis|temperatur|temperaturen|minusgrade|plusgrade';

  // Sprüche und Bilder, die kein Wetter meinen
  var IDIOM = /\b(sturm im wasserglas|schnee von gestern|nach regen kommt sonnenschein|kommt sonnenschein|donnerwetter|regenbogen|wie ein donnerwetter|sonnenschein meines lebens|kalt wie ein fisch|kalter kaffee)\b/;

  // Dinge drinnen und der eigene Körper: "die Heizung ist kalt", "mir ist warm"
  var INDOOR = /(^| )(heizung|zimmer|wohnung|fenster|tür|stube|küche|badezimmer|suppe|tee|kaffee|essen|wasser|bett|decke|füße|fuß|hände|hand|ofen|kühlschrank|herd|milch|bier|wein|dusche|badewanne|keller|kirche|auto|bus|zug|vorzimmer|schlafzimmer|wohnzimmer|(im|ins|das|vom|zum) (bad|haus))( |$)/;
  // Fernsehen und Medien: "die Wettershow", "der Sender mit dem Wetter"
  var MEDIA = /(^| )(wettershow|wettersendung|wetterfrosch|wetterfee|sender|kanal|programm|sendung|fernsehen|film|lied|(das|ein|im|dem|mein|einem) buch)( |$)/;
  var BODY = /(^| )(mir ist|mir wird|mir war|mir is|ich bin|ich friere|mich friert|mich fröstelt)( |$)/;

  // Aussagesätze, die mit dem Ding oder der Person beginnen, nicht mit der Frage
  var STATEMENT_START = /^(das|die|der|den|dem|mir|mich|ich habe|ich hab|ich war|ich bin|ich gehe|ich geh|ich will mich|ich brauche eine|ich brauche einen|ich brauche neue|ich kaufe|wir fahren|wir gehen|ich fahre|wie weit|wie lange dauert|schau|spiel|spiele|erinnerst|mein|meine|meinen|dein|deine|wo ist|wo sind|zieh mir|hilf|mach|lass|gieß|heute geht|morgen geht|morgen hänge|im sommer|im winter|letzten|letzte|damals|früher)( |$)/;

  // Füllwörter am Anfang, die vor der eigentlichen Frage stehen
  var LEAD = /^((kannst du mir sagen|kannst du sagen|sag mir bitte|sag mir|sag mal|grüß dich|grüß gott|ich möchte wissen|ich will wissen|ich hätte gern gewusst|ich wüsste gern|ich frage mich|eine frage|sepp|du|sag|mal|jetzt|geh|hallo|hey|hi|servus|na|also|ähm|äh|bitte|und|ja|so)( |$))+/;

  // "kann ich morgen in den garten", "kann ich wäsche aufhängen": Wetterfrage, wenn eine Zeit dabei ist
  var ACTIVITY = /\bkann ich\b.*\b(spazieren|garten|wäsche|rausgehen|hinausgehen|raus|radfahren|rad fahren|wandern|ausgehen|ohne jacke)\b/;

  function isWeather(t) {
    var s = t.replace(LEAD, '');
    if (IDIOM.test(s)) return false;
    var core = has(s, CORE);
    var past = has(s, 'war|waren|gestern|vorgestern|gewesen|damals|früher|letzte woche|letztes jahr|letzten winter|letzten sommer|geschneit|geregnet');
    if (past && !has(s, 'gestern|vorgestern')) return false;
    if (core && !MEDIA.test(s)) return true;
    // Aussagen über Dinge drinnen oder den eigenen Körper sind kein Wetter. Ortsnamen ("Bad Ischl") vorher heraus.
    var strong = has(s, STRONG);
    if (MEDIA.test(s)) return false;
    // Aussagesatz: nur mit echtem Wetterwort und nicht in der Vergangenheit ("der Sturm hat ... umgeworfen")
    var strongNoThing = has(s.replace(/\S*(schirm|jacke|mantel|hose|stiefel|bogen|tonne|wasser)\S*/g, ' '), STRONG);
    // Eine Zeitangabe am Satzanfang ("die nächsten Tage wird es schön") ist kein Aussagesatz über ein Ding
    var sNoTime = s.replace(/^(die|den|in den|für die) (nächsten|kommenden|ganzen|ganze|paar|nächsten paar|nächsten drei) (tage|tag|woche)( |$)/, '')
      .replace(/^(die ganze woche|diese woche|den ganzen tag|die nächste zeit|in der nächsten zeit|heuer)( |$)/, '');
    if (STATEMENT_START.test(sNoTime) && !(strongNoThing && !/(^| )(hat|haben|hatte|hatten|ist gewesen)( |$)/.test(s))) return false;
    if ((INDOOR.test(s) || BODY.test(s)) && !has(s, 'draußen|grausen')) return false;
    if (strong) return true;
    if (past) return false;
    t = s;
    if (has(t, WEAK) && has(t, CONTEXT)) return true;
    if (/\bwie (schaut|sieht|wird|ist) (es|das)\b.*\b(heute|morgen|übermorgen|wochenende|aus)\b/.test(t) && has(t, CONTEXT)) return true;
    // "wie schaut's denn morgen aus", "wie wird's denn übermorgen", "wie wird denn am Montag"
    if (/(^| )wie (schaut|schauts|sieht|wird|wirds|ist)( (es|das|s|denn|den|der|dann))+( am)? (heute|morgen|übermorgen|wochenende|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)( |$)/.test(t)) return true;
    if (/(^| )(wie )?(wird|wirds|ist|schaut) (der|denn|den)( am)? (montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)( |$)/.test(t)) return true;
    if (/\bwas (soll|ziehe) ich\b.*\ban(ziehen)?\b/.test(t) || /\bwie soll ich mich\b.*\banziehen\b/.test(t)) return true;
    if (/\b(guter|guten|schöner|schönen) tag (zum|für)\b/.test(t)) return true;
    if (/\bwas hat es\b.*\b(draußen|für temperaturen)\b/.test(t)) return true;
    if (ACTIVITY.test(t) && has(t, CONTEXT)) return true;
    // "wie wird es morgen", "wie wird es am Samstag": ohne Wetterwort, aber mit Zeit fast immer Wetter
    if (/^(.* )?wie wird es\b/.test(t) && has(t.replace(/^.*?wie wird es/, ''), CONTEXT.replace('|kommt', ''))) return true;
    if (/\b(wird|ist|wird es|wird das)\b.*\bein schöner tag\b/.test(t)) return true;
    // "wie wird der Montag", "wie wird der morgige Tag", "wird der Sonntag schön"
    if (/(^| )(wie )?(wird|ist) der (montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|morgige tag|tag morgen|nachmittag|abend|vormittag)( |$)/.test(t)) return true;
    // "kriegen wir heuer noch schnee", "wird es heuer noch warm"
    if (has(t, 'heuer') && has(t, WEAK + '|' + STRONG)) return true;
    return false;
  }

  function topicOf(t) {
    if (has(t, 'anziehen|[a-zäöüß]*jacke|[a-zäöüß]*mantel|handschuhe|haube|mütze|schal|pullover|pulli|weste|[a-zäöüß]*stiefel|winterschuhe|sonnenhut') || /\b(ziehe|zieh) ich\b.*\ban\b/.test(t)) return 'clothes';
    if (has(t, '[a-zäöüß]*schnee[a-zäöüß]*|schneit|schneien|glatt|glatteis|glätte|frost[a-zäöüß]*|friert|frieren|gefriert|gefrieren|rutschig|weiß|winter|winterlich|streuen|eisig|schneeketten')) return 'snow';
    if (has(t, 'schirm|regenschirm|regen[a-zäöüß]*|regnet|regnen|regnerisch|nass|niesel[a-zäöüß]*|nieselt|trocken|schüttet|schütten|[a-zäöüß]*schauer')) return 'rain';
    if (has(t, 'gewitter[a-zäöüß]*|gewittert|gewittern|donnert|donner(?!stag)[a-zäöüß]*|blitzt|blitze|blitzen|sturm[a-zäöüß]*|stürmisch|stürmt|unwetter[a-zäöüß]*|windig|wind|böig|böen|hagel[a-zäöüß]*|hagelt|orkan|bläst')) return 'storm';
    if (has(t, 'kalt|kälter|kühl|kühler|warm|wärmer|heiß|heißer|grad|temperatur[a-zäöüß]*|minusgrade|plusgrade|minus|plus|hitze[a-zäöüß]*|frisch|unter null|über null|eiskalt|bitterkalt|mild|lau|schwül') ||
        /\bwas hat es\b/.test(t)) return 'temp';
    return 'general';
  }

  // ---------- Tag ----------

  /** Tag ab heute (0 = heute), oder 'overview' für die nächsten Tage. */
  function dayOf(t, now) {
    if (/\b(die|in den|für die) (nächsten|kommenden|paar|nächsten paar|nächsten zwei|nächsten drei|kommenden paar) tage(n)?\b/.test(t) ||
        /\b(diese|die ganze|die|für die|nächste|kommende|nächsten|kommenden) woche\b/.test(t) || has(t, 'heuer') ||
        /\b(die|in der|für die) (nächste|nächsten|kommende|kommenden) zeit\b/.test(t)) return 'overview';
    var m = /\bin (zwei|drei|vier|fünf|sechs|sieben|acht|[2-8]) tagen\b/.exec(t);
    if (m) return NUM[m[1]];
    if (has(t, 'übermorgen')) return 2;
    if (/\b(heute|guten) (morgen|früh)\b/.test(t)) return 0;
    if (/\b(morgen|morgig\w*)\b/.test(t) && !/\bam morgen\b/.test(t)) return 1;
    var wd = now.getDay();
    var explicitDay = has(t, 'heute|jetzt|gerade|momentan|wochenende|' + DAYS.join('|'));
    if (/(^| )wann hört\b/.test(t) && !explicitDay) return 0;  // Regenende: heute im Tagesverlauf
    if (/(^| )wann( |$)/.test(t) && !explicitDay) return 'overview';
    if (has(t, 'wochenende')) return wd === 6 || wd === 0 ? 0 : 6 - wd;
    for (var i = 0; i < 7; i++) {
      if (has(t, DAYS[i])) {
        var diff = (i - wd + 7) % 7;
        if (diff === 0 && has(t, '(nächsten|kommenden|nächster|nächste) ' + DAYS[i])) diff = 7;
        return diff;
      }
    }
    return 0;
  }

  // ---------- Ort ----------

  // Wörter, die nie zu einem Ortsnamen gehören (Füllwörter, Zeit, Wetter, Verben, Artikel)
  var STOP = {};
  ('ja oder bitte eh danke eigentlich denn halt überhaupt sepp auch mal noch so aus und wie was wann wo ' +
   'heute morgen übermorgen jetzt gerade momentan aktuell nachher später früh nacht abend nachmittag vormittag mittag ' +
   'tag tage tagen tagsüber woche wochenende zeit stunden nächsten nächste kommenden kommende diesen dieses diese ' +
   'zwei drei vier fünf sechs sieben acht einer einem einen ein eine der die das den dem des uns mir dich mich euch ' +
   'ihr ihnen sie er es wir ich du in im am an bei beim für von vom nach zu zum zur um über unter ob auf ' +
   'wetter wetterbericht wettervorhersage vorhersage prognose regen regnet regnen schnee schneit schneien ' +
   'gewitter sturm wind sonne temperatur temperaturen grad frost nebel hagel draußen schirm regenschirm ' +
   'wird ist hat gibt kommt bleibt sind sein werden scheint wieder gut gutes schön schönes kalt warm heiß ' +
   'aussehen aus schaut sieht machen macht tut sich anziehen umgebung gegend gebiet raum nähe bitteschön ' +
   'nicht nichts viel viele sehr ganz ganze ganzen laufe zum garten spazieren gehen wäsche raus ' +
   'unterwegs dort hier drüben oben unten daheim zuhause zu hause besser schlechter ohne mit stark starke ' +
   'starken starker weht schaufeln liegen aufhängen rausgehen hinausgehen heraus angesagt rechnen null ' +
   'nehme nehmen mitnehmen schütten schüttet geben fallen fällt bekommen kriegen vor sehen wissen haben hören ' +
   'erfahren sagen zeigen lesen anschauen ansehen bescheid weißt meinst glaubst denkst stimmt sagst ' +
   'kannst würdest könntest wüsstest bitteschön also gell nicht wahr oder so deren dessen jahr sommer herbst ' +
   'frühling winter januar jänner februar feber märz april mai juni juli august september oktober november ' +
   'dezember laufe weile ordnung ruhe es soll sollte solls könnte dürfte müsste wird würde moment augenblick allgemeinen grunde freien prinzip').split(' ').forEach(function (w) { STOP[w] = true; });
  DAYS.forEach(function (d) { STOP[d] = true; });

  // Verbindungen in Ortsnamen: "an der Ybbs", "am See", "im Mühlkreis", "bei Lofer", "ob der Enns"
  var LINKS = [['an', 'der'], ['an', 'den'], ['in', 'der'], ['ob', 'der'], ['auf', 'der'], ['am'], ['im'], ['bei'], ['ob'], ['an'], ['in'], ['unter'], ['zu']];

  // Ein Wetterwort beendet den Ortsnamen, typische Ortsendungen nicht ("Schneeberg", "Hagelberg")
  var PLACE_END = /(berg|dorf|bach|feld|kirchen|stein|see|tal|thal|au|burg|hof|heim|brunn|stadt|markt|ing|ach|eck|wald|kogel|alm|haus|hausen|wang|gau|ried|reith|leiten)$/;
  function stop(x) {
    if (STOP[x]) return true;
    if (PLACE_END.test(x)) return false;
    return has(x, STRONG) || has(x, WEAK);
  }

  function placeAt(w, i) {
    var j = i + 1;
    if (j >= w.length) return null;
    // "in Sonntag", "bei Sonntag": die Vorarlberger Gemeinde, nicht der Tag ("am Sonntag")
    if (DAYS.indexOf(w[j]) >= 0 && (w[i] === 'in' || w[i] === 'bei') && (j + 1 >= w.length || stop(w[j + 1]))) return { name: w[j], from: j, to: j + 1 };
    if (stop(w[j])) return null;
    var name = [w[j]];
    j++;
    while (j < w.length && name.length < 7) {
      if (!stop(w[j])) { name.push(w[j]); j++; continue; }
      var linked = false;
      for (var k = 0; k < LINKS.length; k++) {
        var L = LINKS[k], ok = true;
        for (var q = 0; q < L.length; q++) if (w[j + q] !== L[q]) { ok = false; break; }
        var after = w[j + L.length];
        if (ok && after && !stop(after)) {
          name = name.concat(L, [after]);
          j += L.length + 1;
          linked = true;
          break;
        }
      }
      if (!linked) break;
    }
    return { name: name.join(' '), from: i + 1, to: j };
  }

  /** "in wien", "in sankt pölten", "für linz", "bei waidhofen an der ybbs" -> Ortsname oder null */
  function findPlace(t) {
    var w = t.split(' ');
    for (var i = 0; i < w.length - 1; i++) {
      // Vosk schreibt "in" oft als "im", "bin", "innen", "ihnen" oder "wenn"
      if (w[i] === 'in' || w[i] === 'für' || w[i] === 'bei' || w[i] === 'im' || w[i] === 'bin' || w[i] === 'innen' ||
          w[i] === 'ihnen' || (w[i] === 'wenn' && i > 1)) {
        var p = placeAt(w, i);
        if (p) { p.rest = w.slice(0, i).concat(w.slice(p.to)).join(' '); return p; }
      }
    }
    return null;
  }
  // Ohne "in": "Wetter Innsbruck morgen", "nach Graz", "am Semmering". Nur genau bekannte Orte zählen.
  function knownPlaceAfter(w, i) {
    var P = global.SeppPlaces;
    if (!P) return null;
    for (var len = 4; len >= 1; len--) {
      if (i + len > w.length) continue;
      var cand = w.slice(i, i + len);
      if (stop(cand[0])) continue;
      if (P.exact(cand.join(' '))) return { name: cand.join(' '), from: i, to: i + len };
    }
    return null;
  }
  var findPlaceIn = findPlace;
  findPlace = function (t) {
    var p = findPlaceIn(t);
    if (p) return p;
    var w = t.split(' ');
    for (var i = 0; i < w.length; i++) {
      if (w[i] === 'nach' || w[i] === 'am' || w[i] === 'wetter' || w[i] === 'wetterbericht' || w[i] === 'wettervorhersage' || w[i] === 'vorhersage') {
        var q = knownPlaceAfter(w, i + 1);
        if (q) { q.rest = w.slice(0, q.from).concat(w.slice(q.to)).join(' '); return q; }
      }
    }
    return null;
  };
  function placeOf(t) { var p = findPlace(t); return p ? p.name : null; }

  // ---------- Hauptfunktion ----------

  function interpret(text, now) {
    now = now || new Date();
    var t = clean(text).replace(LEAD, '').replace(/(\s+(sepp|bitte|danke))+$/, '');
    if (!t || /^(sepp\w*|sep|seb|sap|selb|sept|app)$/.test(t)) return { kind: 'none', answer: 'Ich habe nichts verstanden.' };

    // Vor dem Wetter, aber nur mit einem bekannten Namen: "Schreib der Maria, dass es morgen regnet"
    var person = kontaktRequest(text, true);
    if (person) return person;

    if (isWeather(t)) {
      var found = findPlace(t);
      var place = found ? found.name : null;
      var rest = found ? found.rest : t;
      if (has(rest, 'gestern|vorgestern')) return { kind: 'past', answer: 'Wie das Wetter vergangene Tage war, weiß ich leider nicht.' };
      return { kind: 'weather', day: dayOf(rest, now), place: place, topic: topicOf(rest) };
    }
    if (/\b(wie spät|wie viel uhr|uhrzeit)\b/.test(t)) {
      return { kind: 'time', answer: 'Es ist ' + now.toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' }) + ' Uhr.' };
    }
    if (/\b(welcher tag|welches datum|der wievielte|den wievielten|welchen tag haben wir|was (ist|haben wir) heute für ein(en)? tag|was für ein tag ist heute)\b/.test(t)) {
      return { kind: 'date', answer: 'Heute ist ' + now.toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' }) + '.' };
    }
    var fremd = kontaktRequest(text, false);
    if (fremd) return fremd;
    var raw = clean(text);
    var nav = browserAction(raw);
    if (nav) return { kind: 'browser', action: nav };
    if (isSchnapsen(raw)) return { kind: 'schnapsen' };
    var web = webRequest(raw);
    if (web) return web;
    return { kind: 'unknown', answer: 'Das kann ich aktuell noch nicht.' };
  }

  // ---------- Kontakte: anrufen und schreiben ----------
  var kontakte = [];   // Namen, so wie sie am Schirm stehen
  var P_HEAD = /^(?:(?:sepp\w*|sep|seb|hallo|hey|servus|du|na|also|bitte|jetzt|so|und|geh|komm|ok|okay|gut) )+/;
  var P_TAIL = /(?: (?:bitte|danke|jetzt|gleich|sepp\w*|einmal|amal|mal|schnell|heute|gell))+$/;
  var P_WANT = '(?:(?:kannst|könntest) du |ich (?:möchte|möcht|will|würde|würd|mag|muss|hätte|hätt) |kann ich |darf ich |lass mich )?(?:gerne? |bitte |mal |jetzt |schnell )*';
  var P_ART = '(?:(?:die|der|den|dem|meine|meinen|meiner|meinem|unsere|unseren|unserer|unserem|frau|herrn?|liebe|lieben) )*';
  var P_NAME = P_ART + '(\\S+(?: \\S+)?)';
  function px(s) { return new RegExp('^' + s + '$'); }
  var P_CALL = [
    px('(?:ruf|rufe|ruaf|rufst du) (?:mir |bitte |mal |schnell |jetzt )*' + P_NAME + ' an'),
    px(P_WANT + P_NAME + ' anrufen'), px(P_WANT + 'mit ' + P_NAME + ' (?:telefonieren|sprechen|reden)'),
    px('(?:telefonier|telefoniere|verbinde? mich) mit ' + P_NAME), px('anruf (?:bei |an )?' + P_NAME)
  ];
  // Ohne "an" kann auch eine Website gemeint sein: "Ruf den ORF auf"
  var P_CALL_KNOWN = [px('(?:ruf|rufe|ruaf) ' + P_NAME)];
  var P_MSG = [
    px('(?:nachricht|sprachnachricht|eine nachricht|neue nachricht) (?:an|für) ' + P_NAME + '(?: (?:sprechen|schreiben|schicken|senden|aufnehmen))?'),
    px('(?:schreib|schreibe|schick|schicke|send|sende|sprich) (?:eine |a )?(?:nachricht|sprachnachricht) (?:an|für) ' + P_NAME),
    px('(?:schreib|schreibe|schick|schicke|send|sende) ' + P_ART + '(\\S+(?: \\S+)??) (?:eine |a )?(?:nachricht|sprachnachricht)'),
    px(P_WANT + P_ART + '(\\S+(?: \\S+)??) (?:eine |a )?(?:nachricht|sprachnachricht) (?:schreiben|schicken|senden|sprechen)'),
    px(P_WANT + '(?:eine |a )?(?:nachricht|sprachnachricht) (?:an|für) ' + P_NAME + ' (?:schreiben|schicken|senden|sprechen)')
  ];
  // Ohne das Wort "Nachricht" nur bei Leuten, die wirklich in den Kontakten stehen
  var P_MSG_KNOWN = [
    px('(?:schreib|schreibe|antworte|antwort) ' + P_NAME + '(?: (?:zurück|was|etwas))?'), px('(?:schreib|schreibe|sag|sage) ' + P_ART + '(\\S+(?: \\S+)??) (?:dass|das|ich|wir|ob) .+'),
    px(P_WANT + P_ART + '(\\S+(?: \\S+)??) (?:was |etwas )?(?:schreiben|antworten)')
  ];
  var P_READ = [
    px('(?:was )?hat ' + P_ART + '(\\S+(?: \\S+)??) (?:mir )?(?:was |etwas )?(?:geschrieben|geschickt)'),
    px('(?:zeig|zeige|öffne|lies)(?: mir)? (?:die |meine )?nachrichten? (?:von|mit) ' + P_NAME + '(?: (?:vor|an))?')
  ];
  var P_NEW = /^(?:(?:zeig|zeige|lies|öffne)(?: mir)? )?(?:(?:meine|die) neuen? |meine |neue )nachrichten?(?: (?:vor|zeigen|lesen|anzeigen|öffnen))?$|^(?:habe?|hab) ich (?:eine |schon |was )?(?:neue[ns]? )?(?:nachrichten?|nachricht bekommen|nachrichten bekommen)$|^hat mir (?:wer|jemand|irgendwer) (?:was |etwas )?geschrieben$/;
  var P_LIST = /^(?:(?:zeig|zeige|öffne|mach)(?: mir)? )?(?:die |meine )?(?:kontakte|kontaktliste)(?: (?:zeigen|öffnen|auf|her|an))?$|^(?:ich (?:möchte|möcht|will|würde|würd|mag) (?:gerne? )?)?(?:telefonieren|(?:jemanden|jemand|wen) anrufen)$|^wen kann ich (?:anrufen|erreichen)$/;
  var P_NOT = /^(?:mich|dich|mir|dir|uns|euch|ihnen|ihm|ihr|ihn|sie|er|es|was|wen|wem|wer|jemand\w*|irgend\w*|etwas|alle|allen|ein|eine|einen|einem|einer|hilfe|zurück|an|noch|doch|nicht|nichts|ich|du|wir|das|auf|ab|nach|bei|gott|schnell|sofort)(?: |$)/;
  var AMT = { polizei: '133', feuerwehr: '122' };

  function kontaktRequest(text, bekannt) {
    var t = String(text || '').toLowerCase().replace(/[^a-zäöüßà-ÿ0-9\s]/g, ' ').replace(/\s+/g, ' ').trim().replace(P_HEAD, '').replace(P_TAIL, '');
    if (!t) return null;
    if (P_LIST.test(t)) return { kind: 'kontakte' };
    if (P_NEW.test(t)) return { kind: 'nachrichten' };
    return kontaktMit('anruf', bekannt ? P_CALL.concat(P_CALL_KNOWN) : P_CALL, t, bekannt) || kontaktMit('nachricht', bekannt ? P_MSG.concat(P_MSG_KNOWN) : P_MSG, t, bekannt) || kontaktMit('lesen', P_READ, t, bekannt);
  }
  function kontaktMit(kind, muster, t, bekannt) {
    for (var i = 0; i < muster.length; i++) {
      var m = t.match(muster[i]);
      if (!m || P_NOT.test(m[1])) continue;
      if (kind === 'anruf' && AMT[m[1]]) return { kind: 'notruf', answer: 'Das kann ich nicht. Ruf bitte mit dem Telefon die ' + AMT[m[1]] + ' an.' };
      var k = findeKontakt(m[1]);
      if (k && k.mehrere) return { kind: 'kontakte' };
      if (k) return { kind: kind, name: k.name, gesagt: m[1], unsicher: k.unsicher };
      if (!bekannt && kind !== 'lesen') return { kind: kind, name: null, gesagt: m[1], unsicher: true };
    }
    return null;
  }
  /** Zuerst gleich geschrieben, dann gleich klingend: Vosk schreibt "Herta" auch als "härter". */
  function findeKontakt(gesagt) {
    var w = gesagt.split(' '), gleich = [], aehnlich = [];
    kontakte.forEach(function (name) {
      var teile = name.toLowerCase().replace(/[^a-zäöüßà-ÿ ]/g, ' ').split(/\s+/).filter(function (x) { return x.length > 1; });
      if (w.every(function (x) { return teile.indexOf(x) >= 0; })) return gleich.push(name);
      if (w.length === 1 && w[0].length >= 4 && teile.some(function (x) { return klingtGleich(w[0], x); }) ||
        w.length === 2 && teile.length > 1 && w.every(function (x) { return teile.some(function (y) { return x === y || klingtGleich(x, y); }); })) aehnlich.push(name);
    });
    var l = gleich.length ? gleich : aehnlich;
    if (!l.length) return null;
    return l.length > 1 ? { mehrere: true } : { name: l[0], unsicher: !gleich.length };
  }
  function klingtGleich(a, b) {
    if (a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 2) return false;
    var x = code(a), y = code(b);
    return x.length >= 2 && y.length >= 2 && (x === y || a[0] === b[0] && codeDist(x, y) <= 1);
  }

  // ---------- Websites und Schnapsen ----------
  // Wortschatz: Spielregeln (Piatnik, pagat.com), Wiktionary ("karteln", "Bummerl"), Dialekt "schnopsn",
  // ÖWA-Ranking der meistgenutzten Seiten, Sprachbefehle von Google Assistant ("öffne …", "gehe zu …").
  // Prüfsatz: corpus/cmd (gen_cmd.py, holdout_cmd.py, neg_cmd.py).

  var browsing = false;

  // Anrede und Füllwörter vorne, Höflichkeit hinten. "geh" nur, wenn kein Ziel folgt ("geh auf orf", "geh zurück").
  var C_HEAD = /^((er|erm|hallo|grüß dich|grüß gott|servus|hey|heast|hör zu|du|na|also|bitte|jetzt|komm|weißt was|so|hm|äh|ähm|ok|okay|gut|und|ja|nun|sepp\w*|sep|seb|sap|selb|sept|geh(?= (bitte|sepp|na|jetzt|so|du|äh|hm|komm|also)\b)|geh bitte|geh(?=$)|kannst du bitte|bitte schön)( |$))+/;
  var C_TAIL = /(( |^)(bitte|sepp\w*|jetzt|danke|danke schön|einmal|amal|gleich|schnell|mal|bitte schön|ok|gell|ja|eh|denn|eigentlich|halt|oder|doch|dann|schnelle|peter|beta|bete|gebete|gebiete|selbst|sept|selb|sap|sep|besetzt|bitter|bittrem|das app|bild das app|wird das app|app))+$/;

  function cmdCore(t) {
    var prev;
    do { prev = t; t = t.replace(C_HEAD, '').replace(C_TAIL, '').trim(); } while (t !== prev);
    return t;
  }

  // ---- Browser ----
  var NAV = [
    ['close', /^(schließ\w*|schließ (das|die seite|das internet|den browser|es)|(die |das )?(seite|internet|browser) (schließen|zumachen|zu|aus)|fertig|ich bin fertig|danke fertig|beend\w*( das)?|zumachen|mach (es |das |sie |die seite |das internet )?zu|(zurück )?(zur uhr|zum startbildschirm|zur startseite|zum start)|genug( jetzt)?|das reicht|danke das reicht|aufhören|hör auf|ende|internet (aus|zu)|ich (will|möchte) raus|raus|weg damit|ich mag nicht mehr|schluss( jetzt)?|das wars|das war es)$/],
    ['up', /^((ein stück |a bisserl |ein bisschen |weiter |ganz |wieder )?(nach oben|rauf|hinauf|herauf|hoch)( scrollen| bitte)?|scroll (rauf|nach oben|hoch)|(geh|scroll) rauf|zum anfang( der seite)?|wieder hinauf)$/],
    ['down', /^((ein stück |a bisserl |ein bisschen |noch weiter |weiter |noch )?(nach unten|unten|runter|unter|hinunter|herunter|tiefer)( scrollen| bitte)?|scroll\w*( runter| nach unten)?|runterscrollen|(geh|scroll) runter|weiter ?lesen|mehr lesen|zeig mehr|mehr( anzeigen)?)$/],
    ['prev', /^((eins |einen )?zurück( bitte)?|zurück( zum vorigen( treffer)?| zur vorigen)?|(die |der |das )?(vorige|vorherige|voriger|vorheriger|vorheriges)( seite| treffer| artikel| ergebnis| bitte)?|(die |der )?(seite )?davor|die seite davor|zurückblättern|zum vorigen|die von vorher|die erste wieder|geh eins zurück)$/],
    ['next', /^(weiter( bitte| zum nächsten| zur nächsten)?|(der |die |das |zum |zur )?nächst\w*( seite| treffer| artikel| website| link| beitrag| ergebnis| bitte| seite bitte)?|eins weiter|einen weiter|noch (eine|einer|eins)|zeig mir (die nächste|eine andere|was anderes)|(eine )?andere( seite)?|anderer treffer|einen anderen|(was|etwas) anderes|vorwärts|blätter weiter|weiterblättern|gib mir den nächsten|das passt nicht|die seite gefällt mir nicht|nicht das|die nicht)$/]
  ];
  // Vosk verhört "nächste seite" als "nächstes jahr", "nicht zur seite", "nächster artikel" als "neuester artikel"
  var NAV_ASR = [['next', /^(nächstes jahr|nicht zur seite|nächst begleitet|neuester artikel|nächstes dämmrig)$/]];

  // Erzählt jemand etwas ("die Enkel kommen morgen zurück"), ist das kein Befehl
  var NARRATIVE = /\b(kommen|kommt|komme|kam|fährt|fahren|fuhr|gewesen|gestern|morgen|übermorgen|urlaub|wanderung|enkel\w*|buch|brief|tal|berg)\b/;
  var NAV_KEY = [
    ['close', /\b(schließ\w*|fertig|beend\w*|\w*reicht|genug|schluss|aufhören|zumachen|zu machen|startbildschirm|startseite)\b|\b(aus|zu)$|\b(zur|zum) uhr\b/],
    ['down', /\b(runter|unten|hinunter|herunter|darunter|scroll\w*|weiterlesen|weiter lesen|tiefer)\b/],
    ['up', /\b(rauf|oben|hinauf|herauf|darauf|hierauf|hoch\w*)\b/],
    ['prev', /\b(zurück\w*|vorige\w*|vorherige\w*|davor|vorher)\b/],
    ['next', /\b(\w*nächst\w*|weiter|andere\w*|vorwärts)\b|^(nein )?(die|das|der|den) (nicht|passt nicht)$/]
  ];

  function browserAction(t) {
    if (!browsing) return null;
    var c = cmdCore(t);
    if (!c || c.split(' ').length > 7) return null;
    for (var k = 0; k < 3; k++) {
      for (var i = 0; i < NAV.length; i++) if (NAV[i][1].test(c)) return NAV[i][0];
      var d = c.replace(/^(geh|noch mal|nochmal|wieder|bitte|jetzt|so|na|und|dann)\s+/, '');
      if (d === c) break;
      c = d;
    }
    for (i = 0; i < NAV_ASR.length; i++) if (NAV_ASR[i][1].test(c)) return NAV_ASR[i][0];
    // Kurze Sätze: ein klares Schlüsselwort reicht ("die davor war besser", "scroll ein bisschen runter")
    if (c.split(' ').length <= 6 && !NARRATIVE.test(c)) {
      for (i = 0; i < NAV_KEY.length; i++) if (NAV_KEY[i][1].test(c)) return NAV_KEY[i][0];
    }
    return null;
  }

  // ---- Schnapsen ----
  // Eindeutige Wörter fürs Spiel. "Schnaps" allein ist ein Getränk, "Schnapserl" auch.
  var GAME = /\b(schnapsen|schnapsn|schnopsn|schnapser|schnapsa|geschnapst|bauernschnapsen|dreierschnapsen|viererschnapsen|sechsundsechzig|bummerl|kartln|karteln|kartlen|kartenspiel\w*|karten spielen|karten spiel|schnapskarten|schnapsspiel)\b/;
  // So hört Vosk "schnapsen" (TTS-Messung): "schnappen", "schnappt …", "schon absenden", "karten stehlen"
  var GAME_DEAL = /\b(karten|schnapskarten|kartln) (raus|her|heraus|auf den tisch)\b|\b(misch|mische|mischen|gib|teil|teile)\w* (die |mir die |uns die )?karten\b/;
  var GAME_ASR = /\b(schnappen|schnappt|schnappte|schnappten|schnapp|geschnappt|schnappschüssen|schnapsen\w*|schnapsbrenn\w*|schon absenden|schon sind|schnaps sind|schnaps im|karten stehlen|karten stellen|captain spiel\w*|bungalow|abbummeln|bummel)\b/;
  var GAME_VETO = /\b(luft|hund|ball|dieb|trink\w*|getrunken|stamperl|obstler|glas|flasche|konzert|kino|theater|eintritts?karten?|tickets?)\b/;
  // Schwache Wörter zählen nur zusammen mit Spiel-Absicht
  var GAME_WEAK = /^(?:(?:eine|ein|a|die|das|ein paar|noch eine|noch a|ein kleines|a bisserl|ein bisschen|bisschen|ein bissl|a bissl) )?(runde|runden|partie|partien|karten|kartenrunde|spielchen|spiel mit den karten|(?:runde|partie|spiel|spielchen) (?:karten|kartln))(?: spielen| mit mir| mit dir| gegen dich)?$/;
  var FRAME = /^(zeit|für|zeig|an|mit|was|ist|wärs|ich|will|willst|möchte|möcht|mag|magst|würde|würd|tät|gern|gerne|hätte|hätt|hättest|hast|hab|habe|lust|auf|zu|lass|lassen|uns|ma|wir|tun|gehen|gemma|geh|kannst|du|mit|mir|dir|jetzt|wieder|heute|könnten|können|kann|darf|sollen|wollen|ist|fad|langweilig|spielen|spiel|spielst|starte|start|öffne|machen|mach|hol|fang|fangen|wie|wärs|wäre|es|was|wer|spielt|bitte|noch|einmal|amal)$/;
  var INTENT = /^(zeit|bitte|ma|will|willst|möchte|möcht|mag|magst|würde|würd|tät|hätte|hätt|hättest|hast|lust|lass|lassen|tun|gehen|gemma|kannst|könnten|können|kann|darf|sollen|wollen|spielen|spiel|spielst|starte|start|öffne|machen|mach|hol|fang|fangen|wärs|wäre|spielt)$/;
  var PLAY_UNUSED = /^(?:ich (?:will|möchte|möcht|mag|würde gerne?|würd gern|tät gerne?|hätte gerne?|hätt gern|hab lust auf|hätte lust auf|habe lust auf)|lust auf|starte?|öffne|spielen wir|spiel ma|spiel mit mir|spiel|wie wärs mit|wie wäre es mit|was ist mit|wer spielt mit mir|machen wir|mach ma|hol|lass uns|lass ma|gemma|geh ma|wollen wir|magst du|magst|fangen wir|fang)\b\s*/;

  var DRINK_BEFORE = /^(ein|einen|einem|eins|den|der|das|dem|kein|keinen|a|an|mehr|vom|zum|noch|guten|selbstgebrannten)$/;
  function schnapsWord(words) {
    for (var k = 0; k < words.length; k++) {
      if (words[k] !== 'schnaps' && words[k] !== 'schnapps') continue;
      if (k > 0 && DRINK_BEFORE.test(words[k - 1])) continue;
      if (/^spiel\w*$/.test(words[k + 1] || '')) return true;
      // Nur nach einem Wunsch-Wort: "ich will schnaps …" (so hört Vosk "ich will schnapsen")
      if (k > 0 && /^(will|möchte|möcht|mag|wollen|gehen|lass|gemma|spielen|wir)$/.test(words[k - 1])) return true;
    }
    return false;
  }
  function unusedSchnaps(words) {
    for (var k = 0; k < words.length; k++) {
      if (words[k] !== 'schnaps') continue;
      return true;
    }
    return false;
  }

  function isSchnapsen(t) {
    var c = cmdCore(t).replace(/\b(sechs|sex|sachs) und sechzig\b/g, 'sechsundsechzig');
    if (GAME_VETO.test(c)) return false;
    // "einen schnappt", "der hund schnappt nach": das ist kein verhörtes "schnapsen"
    var asrOk = !/\b(ein|einen|einem|eine|der|den|dem|kein|keinen|nie) (schnapp\w*|geschnappt)\b|\bschnappt nach\b|\bgeschnappt$/.test(c);
    if (GAME.test(c) || (asrOk && GAME_ASR.test(c)) || GAME_DEAL.test(c)) return true;
    var all = c.split(' ');
    if (schnapsWord(all)) return true;
    // Vosk setzt vorne oft verhörte Anrede davor: bis zu drei Wörter überspringen
    for (var s = 0; s <= 3 && s < all.length; s++) if (weakGame(all.slice(s))) return true;
    return false;
  }

  function weakGame(words) {
    var c = words.join(' '), i = 0, intent = false;
    while (i < words.length && FRAME.test(words[i])) { if (INTENT.test(words[i])) intent = true; i++; }
    var j = words.length;
    while (j > i && FRAME.test(words[j - 1])) { if (INTENT.test(words[j - 1])) intent = true; j--; }
    var rest = words.slice(i, j).join(' ').trim();
    if (intent && /\b(karten|kartln|partie|bummerl)$/.test(rest)) return true;
    return GAME_WEAK.test(rest) && (intent || i > 0 || j < words.length || rest === c);
  }

  // ---- Websites ----
  var SITES = [
    ['orf.at', 'orf|den orf|der orf|die orf seite|orf online|orf seite|ort|o r f'],
    ['heute.at', 'die heute zeitung|die zeitung heute|heute zeitung'],
    ['krone.at', 'krone|die krone|kronen zeitung|die kronen zeitung|kronenzeitung|die kronenzeitung'],
    ['kurier.at', 'kurier|den kurier|der kurier|kurieren|den kurieren'],
    ['derstandard.at', 'standard|den standard|der standard|derstandard|die zeitung der standard'],
    ['meinbezirk.at', 'mein bezirk|meinbezirk'],
    ['oe24.at', 'oe vierundzwanzig|ö vierundzwanzig|österreich vierundzwanzig|oe24|öl vierundzwanzig|eur vierundzwanzig|euro vierundzwanzig'],
    ['gmx.at', 'gmx|g m x|gehe mix|geh mix|g mix'],
    ['kleinezeitung.at', 'kleine zeitung|die kleine zeitung|kleinezeitung|kleine zeitungen|kleine zeit|kleine zeit um|die kleine zeit'],
    ['5min.at', 'fünf minuten'],
    ['nachrichten.at', 'oö nachrichten|die oö nachrichten|öl nachrichten|die öl nachrichten|oberösterreichische nachrichten|die oberösterreichischen nachrichten'],
    ['diepresse.com', 'presse|die presse'],
    ['sn.at', 'salzburger nachrichten|die salzburger nachrichten'],
    ['noen.at', 'nön|die nön|niederösterreichische nachrichten|die niederösterreichischen nachrichten'],
    ['vol.at', 'vorarlberg online'],
    ['tt.com', 'tiroler tageszeitung|die tiroler tageszeitung'],
    ['tips.at', 'die tips|tips|die tipps zeitung'],
    ['willhaben.at', 'willhaben|will haben|willen haben|wir haben|will haben'],
    ['youtube.com', 'youtube|you tube|die youtube'],
    ['de.wikipedia.org', 'wikipedia|die wikipedia'],
    ['google.at', 'google'],
    ['oebb.at', 'öbb|die öbb|die bahn|die österreichischen bundesbahnen|ö b b|app seite|die app seite'],
    ['amazon.de', 'amazon'],
    ['billa.at', 'billa|den billa'],
    ['spar.at', 'spar|den spar'],
    ['hofer.at', 'hofer|den hofer'],
    ['lidl.at', 'lidl|den lidl'],
    ['post.at', 'die seite der post'],
    ['oesterreich.gv.at', 'die seite vom amt|amtshelfer'],
    ['ams.at', 'das ams|ams']
  ];
  var SITE_OF = {};
  SITES.forEach(function (s) {
    s[1].split('|').forEach(function (n) {
      SITE_OF[n] = 'https://' + s[0];
      SITE_OF[n.replace(/^(die|der|das|den) /, '')] = 'https://' + s[0];
      // Gebeugte Formen: "die oberösterreichischen nachrichten" ~ "oberösterreichische nachrichten"
      SITE_OF[n.replace(/^(die|der|das|den) /, '').replace(/schen\b/g, 'sche')] = 'https://' + s[0];
    });
  });

  var DOMAINS = [[/ ?(?:punkt|pumpt|punkte) (at|art|ad|ade|a t|a te|a)\b/g, '.at'], [/ ?(?:punkt|pumpt|punkte) (de|d|dee|deh|te|day|der)\b/g, '.de'], [/ ?(?:punkt|pumpt|punkte) (com|kom|komm|kamm|kommt|kommen)\b/g, '.com'],
    [/ ?(?:punkt|pumpt) (org|orc|ork|orca)\b/g, '.org'], [/ ?(?:punkt|pumpt) (eu|e u|euch)\b/g, '.eu'], [/ ?(?:punkt|pumpt) (net|nett|nicht|näht)\b/g, '.net'], [/ ?punkt (gv|g v|gehweg)\b/g, '.gv']];

  /** Adresse für einen gesprochenen Seitennamen oder eine buchstabierte Domain. */
  var NOT_NAME = /^(mir|mich|du|dir|die|der|das|den|dem|zeig|öffne|mach|geh|auf|zu|kannst|will|ich|bitte|seite|website|homepage|von|vom|mal|möchte|in|ins|internet)$/;
  function siteUrl(q) {
    var n0 = q.replace(/^(die |der |das |den |dem )?(seite|website|webseite|homepage|internetseite)( von| vom| der| des)? /, '')
      .replace(/^(die |der |das |den |dem )/, '').trim();
    if (SITE_OF[n0]) return SITE_OF[n0];
    var n = n0.replace(/ (seite|website|webseite|homepage|online)$/, '').trim();
    if (SITE_OF[n]) return SITE_OF[n];
    if (SITE_OF[q]) return SITE_OF[q];
    var spoken = n;
    DOMAINS.forEach(function (d) { spoken = spoken.replace(d[0], d[1]); });
    if (spoken === n) return '';
    // "krone punkt at", "fünf minuten punkt at": bekannte Seite vor dem Punkt
    var name = n.replace(/ punkt .*$/, '');
    if (SITE_OF[name]) return SITE_OF[name];
    var m = spoken.match(/^(.*?)(\.[a-z.]+)$/);
    if (!m) return '';
    var words = m[1].trim().split(' ');
    if (words.length > 2 || words.some(function (w) { return NOT_NAME.test(w); })) return '';
    var host = words.join('') + m[2];
    return /^[a-z0-9äöü-]+(\.[a-z0-9äöü-]+)*\.(at|de|com|org|eu|net)$/.test(host) ? 'https://' + host : '';
  }


  // Verben, die eine Seite öffnen. Ohne bekannte Seite oder Adresse ist das kein Wunsch an das Internet ("öffne das fenster").
  var OPEN = /^(?:kannst du |könntest du )?(?:öffne|öffnen|öffnet|öffn|eröffnet|eröffne|erfinder|mach|ruf|rufst|geh|gehe|bring mich|bringen mich|bring|lade|starte|start|schau)(?: (?:mir|mal|bitte|doch|uns))*(?: (?:ins internet|im internet))?(?: (?:auf|zu|zur|zum|in))* (.+?)(?: (?:auf|öffnen|aufmachen|auf bitte))?$/;
  var OPEN_END = /^(?:ich (?:will|möchte|möcht|würde gern|hätte gern) )?(?:auf |in )?(.+?) (?:öffnen|aufmachen|aufrufen|gehen|schauen|lesen|sehen|anschauen)$/;
  var OPEN_WANT = /^ich (?:will|möchte|möcht|würde gerne?) (?:auf|zu|in|die seite) (.+?)(?: (?:gehen|schauen|lesen|sehen))?$/;
  // Suchen
  var SEARCH = /^(?:(?:kannst du|könntest du|würdest du|bitte) (?:mir )?)?(?:zeig\w*|zeug|such\w*|google\w*|googel\w*|goog\w*|schau\w*|find\w*|erfind\w*|lies|schon(?= im internet| im netz))(?: (?:mir|mich|uns|wir|ihr\w*|ihnen|sie|du|und|bitte|mal|doch|auch|schnell|einmal|amal|was|etwas|bitte schön))*(?: (?:im internet|im netz|online|anleihen|bei google|in google|aus dem internet))?(?: (?:nach|über|von|vom|zu|zum|zur|raus|heraus|an|macht))* (.+?)(?: (?:suchen|zeigen|raus|heraus|nach|an|vor|aus dem internet|im internet|nachschauen|schauen|finden|googeln|anzeigen))*$/;
  // Verhörter Anfang, aber "im internet nach …" ist eindeutig
  var NET_NACH = /(?:^| )(?:im internet|im netz|online|anleihen) (?:nach|über) (.+)$/;
  var CAN = /^(?:kannst du|könntest du|würdest du|kann ich)(?: (?:mir|uns|bitte|mal|doch|schnell|einmal|im internet|im netz|online))* (?:nach )?(.+?) (?:zeigen|suchen|googeln|finden|raussuchen|heraussuchen|nachschauen|schauen|nachsehen|sehen|anzeigen|anschauen|ansehen|lesen|öffnen|aufmachen|aufrufen)$/;
  var TELL = /^erzähl\w*(?: (?:mir|uns|bitte|mal|doch))*(?: (?:was|etwas|mehr|alles|ein bisschen))? (?:über|von|zu) (.+)$/;
  var NOT_SEARCH = /^(?:schau\w*|find\w*|such\w*|zeig\w*) (?:dir|ich|ma|euch|es|das an|ihn|sie an|mich an|uns an|dass|ob du|wie du|her|mal her|her da)\b|^schau ma\b/;
  var FETCH = /^(?:hol|bring)(?: (?:mir|uns|bitte|mal))* (.+?) (?:aus dem internet|aus dem netz|im internet)$/;
  var WANT = /^(?:ich (?:will|möchte|möcht|würde gerne?|würd gern|hätte gerne?|hätt gern|mag|brauch\w*)) (?:(?:was|etwas|mehr|alles|ein bisschen|infos|informationen) )?(?:(?:über|von|zu|zum|zur) )?(.+?) (?:lesen|sehen|anschauen|anschaun|ansehen|wissen|hören|finden|erfahren|nachlesen)$/;
  var INFO = /^(?:ich (?:hätte gerne?|hätt gern|brauch\w*|will|möchte|suche|such) )?(?:infos|informationen|information|was|etwas|alles)(?: (?:über|zu|zum|zur|von)) (.+)$/;
  var ASK_NET = /^(?:was (?:gibt es|steht|findet man|weißt du)(?: (?:im internet|online|neues|aktuelles|so))*) (?:über|zu|zum|zur|von|vom|bei|beim|aus|in) (.+)$/;
  var KNOW = /^(?:ich (?:möchte|will|würde gerne?|hätte gerne?) (?:gern |gerne )?wissen|sag mir|weißt du|kannst du mir sagen|ich frage mich|mich würde interessieren)(?: ob)? /;
  var INFO_NOUN = /^ich (?:hätte gerne?|hätt gern|möchte|möcht|will|brauche|brauch|bräuchte|suche|such) (?:(?:das|ein|eine|einen|die|den) )?((?:rezept|rezepte|anleitung|bastelanleitung|strickanleitung|informationen|infos|nachrichten|neuigkeiten|bilder|fotos|videos|fahrplan|öffnungszeiten|telefonnummer|nummer|adresse|tipps|programm|fernsehprogramm|lottozahlen|ergebnisse|geschenk|geschenkidee\w*)\b.*)$/;
  var WHERE = /^(?:wo finde ich|wo gibt es|wo bekomme ich|wo kriege ich|ich suche|ich such) (.+)$/;
  var QUESTION = /^(wer (?:ist|war|sind|waren|hat|singt|spielt)|was (?:ist|sind|war|bedeutet|heißt|kostet|macht|kann man|tun gegen|hilft gegen)|wo (?:ist|sind|wohnen|wohnt) (?!(?:der |die |das |den |mein\w* |dein\w* |unser\w* )?(?:schnaps|bier|wein|landkarte|fernbedienung|zeitung|katze|hund|post|brille|lesebrille|schlüssel|handy|telefon|geldbörse|börse|tasche|tabletten?|medikamente?|jacke|schuhe|mantel|schirm|enkel\w*|oma|opa|kinder|frau|mann|nachbar\w*|karten|heimhilfe|pflegerin)\b)|wie (?:bekomme ich|bekommt man|kriege ich|kriegt man|beantrage ich|beantragt man|finde ich|komme ich|kommt man|macht|kocht|backt|geht|funktioniert|alt ist|alt war|hoch ist|groß ist|weit ist|lange|viele|viel|viel kostet|schreibt man|spricht man|wird man|heißt)|wo (?:liegt|wohnt|lebt|gibt es|kann ich|bekomme ich)|wann (?:ist|war|hat|kommt|fährt|beginnt|öffnet|wurde|wird|gibt es)|welche\w*|warum|wieso|weshalb) (.+)$/;
  // Reden mit Sepp, keine Internetfragen
  var SMALLTALK = /^(?:(?:los mit dir|los mit ihnen|los mit euch|es|das|los|da|passiert|mit dir|mit ihnen|dein name|ihr name|neu|hier|denn|jetzt|dir|ihnen|euch|es dir|es ihnen|es euch|es so|du|sie|sepp|das da|das hier|heute|morgen|gestern)(?: (?:denn|so|heute|jetzt|los|da|eigentlich))?)$/;
  // Plaudern mit verhörtem Schluss: "was ist passiert set", "was ist mit deren", "was ist das web"
  var TALK_START = /^(?:(?:los|passiert|mit (?:dir|ihnen|euch|deren|ihre?n?|dem|mir)|es|dir|denn|hier|da)(?: \S+)?|das(?: (?:es|web|app|set|da|hier|denn|so|von der|der|was))?|los mit|von der)$/;
  var PERSONAL = /^(?:(?:meine?[mnrs]?|unsere?[mnrs]?|deine?[mnrs]?)\b|(?:die |den |das )?(?:fotos|bilder|videos|nachrichten|briefe|mails|e mails|termine|kontakte|anrufe)(?: (?:von|vom|aus|der|des|meiner|meines|meinem|meinen|unserer|unseren))? (?:meine\w*|unsere\w*|deine\w*|enkel\w*|tochter|sohn|kinder|familie|frau|mann)\b)/;
  // Dinge im Haus, die man öffnet oder sucht, aber nicht im Internet
  var HOUSE = /^(?:die |das |den |der )?(?:tür|türe|fenster|garage|kühlschrank|schrank|lade|schublade|tor|flasche|dose|brief|post|packerl|paket|licht|rollo|jalousie|vorhang|heizung|wasser|herd|backrohr|fernseher|radio|tablette\w*|brille|schlüssel|handy|telefon|geldbörse|börse|tasche|zeitung im briefkasten|augen|mund)\b/;

  function tidy(q) {
    return q.replace(/^(?:(?:mir|mich|uns|nach|über|von|vom|zu|zum|zur|die|den|das|der|dem|eine?n?|einem|einer|etwas|was|mal|bitte|im internet|im netz|online|informationen|infos)\s+)+/, '')
      .replace(/(?:\s+(?:suchen|zeigen|raus|heraus|nach|an|vor|nachschauen|schauen|finden|googeln|anzeigen|bitte|aus dem internet|im internet))+$/, '').trim();
  }

  // Fragen über das eigene Leben: Besuch, Anrufe, Geburtstage, das gerade Gehörte
  var PRIVATE_Q = /^wie geht(?:s| es) (?:dir|ihnen|euch|der|dem|den|direkt|deren|denn|so)\b|\b(?:musik|radio|fernseher|licht|heizung) (?:an|aus|ein|lauter|leiser)\b|\bzu essen\b|\bzum essen\b|^was gibt es (?:heute |morgen |denn )?(?:zum|zu|als) (?:mittagessen|abendessen|nachtmahl|frühstück|essen|jause|kaffee|nachspeise)\b|^wann kommt\b|\bgeburtstag\b|\bangerufen\b|\bbesuch\w*\b|^wer (singt|spielt|ist) (das|da|dran)\b|^wie heißt (das|dieses) (lied|stück|ding)\b|^was kostet (das|der|die|es|so was)$|^was ist (heute|morgen|übermorgen|jetzt|hier|da|dort)( so)?( los)?$|^schau wie\b|^wer (bin|bist|sind) (ich|du|wir|sie)\b/;
  // Häufige Vornamen der älteren Generation und Verwandte: "zeig mir die fotos von franz" sind eigene Fotos
  var KIN = /^(?:(?:die|der|den|dem|vom|von|meiner|meinem|meinen|unserer|unserem) )*(?:oma|opa|mama|papa|mutter|vater|tochter|sohn|enkel\w*|nichte|neffe|tante|onkel|schwester|bruder|nachbar\w*|doktor|ärztin|arzt|pflegerin|heimhilfe|schwiegertochter|schwiegersohn|cousin\w*|taufpat\w*|freundin|freund|frau|mann|kinder|familie|hochzeit|geburtstag|urlaub|weihnachten bei uns|anna|anni|maria|mitzi|gerti|gertrude|hilde|hildegard|helga|erika|elfriede|friedl|ingrid|inge|herta|hermine|grete|margarete|gretl|rosa|rosi|resi|theresia|theres|liesl|elisabeth|sissi|christine|brigitte|monika|renate|ursula|waltraud|traudl|edith|erna|frieda|johanna|hannelore|karin|eva|susanne|sabine|andrea|petra|claudia|franz|franzi|hans|hansi|josef|sepp|pepi|johann|karl|karli|leopold|poldi|friedrich|fritz|alois|lois|anton|toni|rudolf|rudi|ferdinand|ferdl|heinrich|heinz|helmut|herbert|walter|wolfgang|gerhard|günther|günter|kurt|peter|paul|michael|thomas|andreas|manfred|norbert|ernst|otto|wilhelm|willi|richard|robert|erich|engelbert|georg|schorsch|martin|stefan|christian|markus|alexander|lukas|david|simon|jakob|felix|max|maximilian|leon|elias|tobias|julia|laura|lena|sarah|sophie|hannah|emma|lea|katharina|magdalena|valentina|marlene|marie)$/;
  var HAVE = /^ich (?:hätte gerne?|hätt gern|will|möchte|möcht|mag) (.+)$/;

  function webRequest(t) {
    var w = cmdCore(t).split(' ');
    for (var pass = 0; pass < 2; pass++) {
      for (var s = 0; s <= 5 && s < w.length; s++) {
        // Ein echtes Subjekt davor ("ich find das gut") ist kein verhörtes Füllwort
        if (s && /^(ich|du|wir|sie|man|das|es|ihr)$/.test(w[s - 1])) continue;
        var r = webCore(w.slice(s).join(' '), s, pass === 0);
        if (r) return r;
      }
    }
    return null;
  }

  function webCore(c, skipped, siteOnly) {
    var m, q = null;
    // Nach übersprungenen Wörtern muss ein Befehlswort am Anfang stehen
    if (skipped && !/^(zeig|such|goog|googel|schau|find|öffn|eröffn|erfind|mach|ruf|geh|bring|hol|lies|lade|start|ich|kannst|erzähl|wer|was|wie|wo|wann|welche|auf|infos|informationen|im internet|im netz|online|anleihen|schon im)/.test(c)) return null;
    var asked = KNOW.test(c);
    c = c.replace(KNOW, '');
    if (!c || c.split(' ').length > 16 || NOT_SEARCH.test(c)) return null;
    // "auf amazon", "auf den standard": Seite ohne verstandenes Verb
    var onto = c.match(/^auf (.+)$/);
    if (onto && siteUrl(tidy(onto[1]))) return { kind: 'web', query: tidy(onto[1]), url: siteUrl(tidy(onto[1])) };
    // 1. Eine bestimmte Seite? Nur dann zählen die Öffnen-Verben.
    var cand = [];
    [OPEN_WANT, OPEN, OPEN_END, CAN, HAVE, SEARCH].forEach(function (re) { var x = c.match(re); if (x) cand.push(x[1]); });
    cand.push(c);
    for (var i = 0; i < cand.length; i++) {
      var u = siteUrl(tidy(cand[i]));
      if (u) return { kind: 'web', query: tidy(cand[i]), url: u };
    }
    if (siteOnly) return null;
    // 2. Suche
    if ((m = c.match(INFO_NOUN)) || (m = c.match(NET_NACH)) || (m = c.match(CAN)) || (m = c.match(FETCH)) || (m = c.match(TELL)) || (m = c.match(WANT)) || (m = c.match(INFO)) || (m = c.match(ASK_NET)) || (m = c.match(WHERE))) q = tidy(m[1]);
    else if ((m = c.match(SEARCH))) q = tidy(m[1]);
    else if ((m = c.match(QUESTION))) { if (SMALLTALK.test(m[2]) || TALK_START.test(m[2])) return null; q = c; }
    // "ich möchte wissen, wer den Nobelpreis bekommen hat": Nebensatz-Frage
    else if (asked && /^(wer|was|wie|wo|wann|welche\w*|warum|wieso|ob) \S+ \S+/.test(c)) q = c;
    if (!q || SMALLTALK.test(q) || /^(an|her|mal|bitte|das|es|was|dir|mir|nach|so|weg|raus|hin|mehr|da|zu|auf)$/.test(q)) return null;
    if (PERSONAL.test(q) || HOUSE.test(q) || PRIVATE_Q.test(q) || PRIVATE_Q.test(c)) return null;
    var who = c.match(/^(?:wie alt ist|wie alt wird|wo wohnt|wo ist|was macht|wie geht es|wann kommt|wer ist) (.+)$/);
    if (who && KIN.test(who[1])) return null;
    var pic = q.match(/^(?:die |meine )?(?:fotos|bilder|videos|filme|aufnahmen)(?: (?:von|vom|mit|aus) (.+))?$/);
    if (pic && (!pic[1] || KIN.test(pic[1]))) return null;
    return { kind: 'web', query: q, url: '' };
  }


  /**
   * Zwei Erkenner hören den Wunsch: der freie (ganzer Wortschatz) und ein enger, der nur die Wörter
   * der Wetterfragen kennt. Der freie hat Vorrang. Der enge hilft, wenn der freie Wetterwörter
   * verhört ("wie waren" statt "wie warm"). Der Ort kommt immer vom freien, den kennt der enge nicht.
   */
  function interpretBoth(free, narrow, now, cmd) {
    now = now || new Date();
    var a = interpret(free, now);
    if (cmd && (a.kind === 'unknown' || a.kind === 'none')) {
      var viaCmd = fromCommandGrammar(free, cmd, now);
      if (viaCmd) return viaCmd;
    }
    if (!narrow || /^(anruf|nachricht|lesen|nachrichten|kontakte|notruf)$/.test(a.kind)) return a;
    var nt = clean(narrow).replace(/\[unk\]/g, ' ').replace(/(^| )s( |$)/g, '$1es$2').replace(/\s+/g, ' ').trim();
    if (a.kind === 'weather') {
      // Tag aus dem engen Erkenner, wenn der freie keinen gehört hat
      if (a.day === 0 && !has(clean(free), 'heute|jetzt|gerade|momentan|aktuell|nachher|später|moment|stunden')) {
        var bd = interpret(nt, now);
        if (bd.kind === 'weather' && bd.day !== 0) a.day = bd.day;
      }
      return a;
    }
    if (a.kind === 'time' || a.kind === 'date') return a;
    var b = interpret(nt, now);
    if (b.kind !== 'weather') return a;
    // Sicherheitsnetz: der enge Erkenner presst alles in Wetterwörter.
    // 1. Der freie Text darf keine Aussage über Dinge, Körper, Medien oder Vergangenes sein.
    var fc = clean(free).replace(LEAD, '');
    if (vetoed(fc, nt)) return a;
    // 2. Genug gleiche Wörter.
    var fw = fc.split(' '), nw = nt.replace(LEAD, '').split(' '), same = 0;
    for (var i = 0; i < nw.length; i++) if (fw.indexOf(nw[i]) >= 0) same++;
    if (nw.length < 3 || same / nw.length < MIN_OVERLAP) return a;
    // 3. Jedes Wetterwort des engen Erkenners muss im freien Text gleich klingen ("waren" ~ "warm").
    // Mindestens ein Wetterwort muss gleich klingen. Weitere Wetterwörter stammen oft aus verhörten Ortsnamen.
    // Gegenstände ("Jacke", "Schirm") und Allerweltswörter ("Sonne", "schön") stützen nichts
    var keys = nw.filter(isWeatherToken).filter(function (w) { return !OBJECT.test(w); }), supported = 0;
    for (var k = 0; k < keys.length; k++) if (soundsLike(keys[k], fw)) supported++;
    if (!supported) return a;
    b.place = placeOf(clean(free).replace(LEAD, '')) || null;
    b.narrow = true;
    return b;
  }
  var MIN_OVERLAP = 0.4;

  /**
   * Dritter Erkenner: kennt nur die Wörter der Befehle (Schnapsen, Seitennamen, Blättern).
   * Er zählt nur, wenn der freie Text nichts ergab und ein Schlüsselwort dort ähnlich klingt.
   */
  var CMD_KEY = /^(schnapsen|schnaps|karten|karteln|kartenspiel|sechsundsechzig|partie|weiter|nächste|nächster|nächstes|zurück|vorige|davor|runter|unten|rauf|oben|hinauf|hinunter|scrollen|schließen|schließ|fertig|beenden|genug|reicht|startbildschirm|orf|krone|kronen|kurier|standard|youtube|wikipedia|google|amazon|hofer|spar|lidl|presse|salzburger|tiroler|tageszeitung|bezirk|vierundzwanzig)$/;
  function fromCommandGrammar(free, cmd, now) {
    var ct = clean(cmd).replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!ct) return null;
    var b = interpret(ct, now);
    if (!(b.kind === 'schnapsen' || b.kind === 'browser' || (b.kind === 'web' && b.url))) return null;
    var fc0 = clean(free);
    // Getränk, Luft schnappen, Erzählungen: hier presst der Befehls-Erkenner nur Ähnliches hinein
    if (GAME_VETO.test(fc0) || /\b(schnaps\w*|stamperl|schnapserl|trink\w*|dring\w*)\b/.test(fc0) && b.kind === 'schnapsen' && !GAME.test(fc0)) return null;
    if (b.kind === 'browser' && (fc0.split(' ').length > 5 || NARRATIVE.test(fc0))) return null;
    var fw = fc0.split(' ').filter(function (w) { return w && w.length >= 3 && !NO_SUPPORT.test(w); });
    // Für Schnapsen zählen nur die eindeutigen Spielwörter, nicht "schnaps" oder "karten" allein
    var keyRe = b.kind === 'schnapsen' ? /^(schnapsen|karteln|kartenspiel|sechsundsechzig|partie)$/ : CMD_KEY;
    var exact = b.kind !== 'browser';
    var keys = ct.split(' ').filter(function (w) { return keyRe.test(w); });
    for (var i = 0; i < keys.length; i++) {
      var kc = code(keys[i]);
      for (var j = 0; j < fw.length; j++) {
        var fc = code(fw[j]);
        var longKey = b.kind === 'schnapsen' && keys[i].length >= 7 && kc.length >= 3 && codeDist(kc, fc) <= 1;
        if (fw[j] === keys[i] || longKey || (fc === kc && fw[j].length >= 4) || (exact && keys[i].length >= 5 && fw[j].indexOf(keys[i].slice(0, 5)) === 0) || (!exact && ((kc.length >= 3 && codeDist(kc, fc) <= 1) || (keys[i].length >= 5 && fw[j].indexOf(keys[i].slice(0, 5)) === 0)))) {
          b.cmdGrammar = true;
          return b;
        }
      }
    }
    return null;
  }
  var OBJECT = /^([a-zäöüß]*jacke|[a-zäöüß]*schirm|[a-zäöüß]*mantel|handschuhe|haube|mütze|schal|pullover|pulli|weste|[a-zäöüß]*stiefel|winterschuhe|sonne|schön|schöner|schönes|schönen|hell|draußen|wolken|grad|tag)$/;

  function isWeatherToken(w) {
    if (!w || w.length < 3 || /^(wird|ist|gibt|hat|wie|was|es|das|der|die)$/.test(w)) return false;
    return has(w, STRONG) || has(w, WEAK) || has(w, CORE);
  }

  function code(w) { return global.SeppPlaces ? global.SeppPlaces.koeln(w) : w; }
  function codeDist(a, b) {
    var m = a.length, n = b.length, d = [], i, j;
    for (i = 0; i <= m; i++) d[i] = [i];
    for (j = 0; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  /** Klingt ein Wort aus dem freien Text wie das Wetterwort? Gleicher Lautcode, bei langen Wörtern ein Unterschied erlaubt. */
  // Häufige Wörter, die zufällig wie ein Wetterwort klingen ("schon" ~ "schön", "habe" ~ "Haube")
  var NO_SUPPORT = /^(schon|wenn|wie|wir|was|war|vor|form|viel|viele|mir|dir|nach|noch|nun|da|das|des|habe|haben|hab|hat|post|so|sie|sei|sein|weit|ihre|ihr|mehr|wer)$/;
  function soundsLike(key, freeWords) {
    var kc = code(key);
    for (var i = 0; i < freeWords.length; i++) {
      var f = freeWords[i];
      if (f === key) return true;
      if (!f || f.length < 2 || NO_SUPPORT.test(f)) continue;
      var fcd = code(f);
      if (fcd === kc && kc.length >= 2) return true;
      if (kc.length >= 4 && fcd.length >= 4 && codeDist(kc, fcd) <= 1) return true;
      if (key.length >= 5 && kc.length >= 3 && fcd.length >= 3 && codeDist(kc, fcd) <= 1) return true;
    }
    return false;
  }

  /** Die Ausschlüsse aus isWeather, ohne die Wetterwörter: Aussagen über Dinge, Körper, Medien, Vergangenes. */
  function vetoed(s, narrow) {
    if (IDIOM.test(s) || MEDIA.test(s) || BODY.test(s) || INDOOR.test(s)) return true;
    if (narrow && /regen kommt sonnenschein/.test(narrow)) return true;
    // "waren" nicht: Vosk schreibt "warm" oft so, der enge Erkenner hört dann "warm"
    if (has(s, 'war|gestern|vorgestern|gewesen|damals|früher|letzten winter|letzten sommer|letzte woche|letztes jahr')) return true;
    if (/(^| )(hat|hatte) (es|s)( .*)? ge[a-zäöüß]+(t|en)$/.test(s)) return true;          // "hat es viel geschneit"
    if (has(s, 'fahren|fährt|fahre|fährst|reisen|fliegen') && !has(s, STRONG)) return true; // Reisen, nicht Wetter
    // Aussagesatz nur, wenn beide Erkenner ihn so hören ("geh" wird gern zu "die")
    if (STATEMENT_START.test(s) && !(narrow && /^(geh|sag|na) /.test(narrow))) return true;
    return false;
  }

  // Ab hier: Zugänge der Karte
  interpretBoth = global.SeppTrace('interpretBoth', interpretBoth);
  interpret = global.SeppTrace('interpret', interpret);
  clean = global.SeppTrace('clean', clean);
  isWeather = global.SeppTrace('isWeather', isWeather);
  findPlace = global.SeppTrace('findPlace', findPlace);
  findPlaceIn = global.SeppTrace('findPlaceIn', findPlaceIn);
  knownPlaceAfter = global.SeppTrace('knownPlaceAfter', knownPlaceAfter);
  dayOf = global.SeppTrace('dayOf', dayOf);
  topicOf = global.SeppTrace('topicOf', topicOf);
  cmdCore = global.SeppTrace('cmdCore', cmdCore);
  browserAction = global.SeppTrace('browserAction', browserAction);
  isSchnapsen = global.SeppTrace('isSchnapsen', isSchnapsen);
  schnapsWord = global.SeppTrace('schnapsWord', schnapsWord);
  weakGame = global.SeppTrace('weakGame', weakGame);
  webRequest = global.SeppTrace('webRequest', webRequest);
  webCore = global.SeppTrace('webCore', webCore);
  siteUrl = global.SeppTrace('siteUrl', siteUrl);
  fromCommandGrammar = global.SeppTrace('fromCommandGrammar', fromCommandGrammar);
  vetoed = global.SeppTrace('vetoed', vetoed);
  soundsLike = global.SeppTrace('soundsLike', soundsLike);
  kontaktRequest = global.SeppTrace('kontaktRequest', kontaktRequest);
  findeKontakt = global.SeppTrace('findeKontakt', findeKontakt);
  global.SeppInnen = { LEAD: LEAD, IDIOM: IDIOM, INDOOR: INDOOR, MEDIA: MEDIA, BODY: BODY, STATEMENT_START: STATEMENT_START, STRONG: STRONG, WEAK: WEAK, CORE: CORE, CONTEXT: CONTEXT, GAME: GAME, GAME_DEAL: GAME_DEAL, GAME_ASR: GAME_ASR, GAME_VETO: GAME_VETO, SEARCH: SEARCH, OPEN: OPEN, QUESTION: QUESTION, PERSONAL: PERSONAL, HOUSE: HOUSE, PRIVATE_Q: PRIVATE_Q, KIN: KIN, SMALLTALK: SMALLTALK, TALK_START: TALK_START, P_LIST: P_LIST, P_NEW: P_NEW, P_CALL: P_CALL, P_CALL_KNOWN: P_CALL_KNOWN, P_MSG: P_MSG, P_MSG_KNOWN: P_MSG_KNOWN, P_READ: P_READ, P_NOT: P_NOT, has: has, rx: rx, cmdCore: cmdCore, code: code };
  global.SeppIntent = { setKontakte: function (l) { kontakte = l || []; }, isSchnapsen: isSchnapsen, core: cmdCore, siteUrl: siteUrl, setBrowsing: function (b) { browsing = !!b; }, webRequest: webRequest, interpretBoth: interpretBoth, setOverlap: function (v) { MIN_OVERLAP = v; }, interpret: interpret, isWeather: isWeather, dayOf: dayOf, placeOf: placeOf, clean: clean };
})(typeof window !== 'undefined' ? window : globalThis);
