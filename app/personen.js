/**
 * Liest aus einem gesprochenen Satz, wen man anrufen, wem man schreiben oder wessen Nachricht man sehen will.
 * Geht nicht nach festen Sätzen vor, sondern sucht zuerst das Vorhaben ("telefonieren", "läute ... an", "schick ...")
 * und dann die Person in dem, was übrig bleibt. Liefert dasselbe Ergebnis wie interpret() in intent.js oder null.
 */
(function (global) {
  'use strict';

  function liste(s) { var o = Object.create(null); s.split(' ').forEach(function (w) { if (w) o[w] = true; }); return o; }
  function wort(s) { return new RegExp('(?:^| )(?:' + s + ')(?= |$)'); }

  // ---------- Glätten: Mundart und typische Verhörer auf eine Form ----------
  var GLEICH = {};
  ('ich:i|möchte:mecht möcht mechat mechert mechte mächte möchat möchert|will:wü wui wüll|würde:würd dad tät tät\' tarat dadat|hätte:hätt hed hädat|nicht:ned net nit nimmer|einmal:amal amoi amol moi ' +
   '|an:au aun|anrufen:auruafn anruafn oruafn aunruafn auruafen anrufn anruafen aurufen aurufn ohrufen orufen antelefonieren antelefonian anzurufen|ruf:ruaf rufs ruafs|rufen:ruafn|telefonieren:telefoniern telefonian telefonirn telefonier telefoniere telefonieres telefoniert\' tölefonieren döfonian zutelefonieren' +
   '|schreiben:schreibn schreim schreibm schreiberl|schicken:schickn|reden:redn|was:wos|mir:ma mia|wieder:wida|jemanden:jemandn jemaunden wean wen\' irgendwen irgendjemanden irgendjemand irgendeinen|jemandem:irgendwem irgendjemandem|jemand:wer\' irgendwer' +
   '|nachricht:nochricht nochrichtn nachrichtl nachrichterl|sprachnachricht:sprachmemo sprachnachrichten voicemail voice sprachaufnahme sprachmitteilung|kontakte:kontakten kontaktn|telefon:telefonl telephon tölefon döfon handy|eine:a ane|die:de d|der:da|den:dn' +
   '|kannst:kaunst konnst kannsd|könntest:kenntest kenntast könntast kunntst|bitte:bittschön bitteschön biddscheen bidde|schnell:gschwind geschwind|bissl:bisserl bissal').split('|').forEach(function (z) {
    var p = z.split(':'); p[1].split(' ').forEach(function (w) { if (w) GLEICH[w] = p[0]; });
  });

  // Buchstaben, die im Deutschen fehlen, so wie man sie spricht. Der Rest verliert nur sein Zeichen (René bleibt René).
  var FREMD = { 'ş': 'sch', 'š': 'sch', 'č': 'tsch', 'ć': 'tsch', 'ž': 'sch', 'ż': 'sch', 'ź': 's', 'ś': 'sch', 'ł': 'l', 'ı': 'i', 'ğ': '', 'đ': 'dj', 'ř': 'rsch', 'ő': 'ö', 'ű': 'ü', 'ń': 'n', 'ě': 'e', 'ą': 'a', 'ę': 'e', 'ă': 'a', 'ț': 'z', 'ţ': 'z', 'ș': 'sch' };
  function putze(text) {
    return String(text || '').toLowerCase().replace(/i\u0307/g, 'i').replace(/[\u0100-\u024f]/g, function (z) { return FREMD[z] !== undefined ? FREMD[z] : z.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }).replace(/[^a-zäöüßà-ÿ0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function glatt(text, namen) {
    return putze(text).split(' ').map(function (w) { return namen[w] ? w : GLEICH[w] || w; }).join(' ')
      .replace(/\ban ?zu ?rufen\b/g, 'anrufen').replace(/\ban rufen\b/g, 'anrufen')
      // Verhörer der Spracherkennung, nur in Satzlagen, in denen sonst nichts Sinnvolles stünde
      .replace(/^leute (?=(?:\S+ )?bei )/, 'läute ').replace(/^(?:will|weil|wenn|wäre|wer) die nummer von /, 'wähle die nummer von ').replace(/^(?:klinge|klingen|klingeln|blinde) (?=(?:\S+ )?bei )/, 'klingel ')
      .replace(/^(?:cool|hohl|hol|holt|wohl) (mir|nie) (?=.* (?:ans|hans|als) telefon)/, 'hol mir ').replace(/^(?:ge ?)?(?:rufen|rufe|ruft|gerufen|berufen) (?=(?:mir |schnell |bitte |die |den |bei )+\S+ an$)/, 'ruf ')
      .replace(/^(?:sagt|sagte) (?=.* dass )/, 'sag ').replace(/^(?:schreibern|schreibe|schreibt|schreiben|schreit) (?=\S+$|(?:\S+ ){1,3}(?:nachricht|sprachnachricht))/, 'schreib ').replace(/^(?:ließ|las|lies|wies) (?:mir|mit) /, 'lies mir ').replace(/^(?:zeigt|zeige|zeigen) /, 'zeig ').replace(/^(?:macht|mache) /, 'mach ')
      .replace(/^((?:\S+ )?ruf .*) (?:o|oh|a|on|ann|ahnen|ein)$/, '$1 an').replace(/\bsprach nachricht\b/g, 'sprachnachricht').replace(/\btelefon buch\b/g, 'telefonbuch')
      .replace(/\birgend (wen|jemand|jemanden|wem|jemandem)\b/g, '$1').replace(/\bwhats ?(app|ab)\b/g, 'nachricht').replace(/\b(sms|e ?mail|email|botschaft|mitteilung|memo|kurznachricht|textnachricht)\b/g, 'nachricht');
  }

  // ---------- Klang (gleich wie Namen.java) ----------
  function klang(wort) {
    var w = wort.toLowerCase().replace(/(ov|ev|ow|ew|v|w)i[cć]$/, '$1itsch')
      .replace(/ß/g, 's').replace(/sch/g, 'S').replace(/chs/g, 'ks').replace(/ch/g, 'X').replace(/ph/g, 'f').replace(/th/g, 't').replace(/dt/g, 't').replace(/tz/g, 'z').replace(/ck/g, 'k').replace(/qu/g, 'kw').replace(/x/g, 'ks')
      .replace(/^s([tp])/, 'S$1').replace(/ai|ei|ey|ay/g, 'A').replace(/äu|eu/g, 'O').replace(/au/g, 'U').replace(/ie/g, 'i').replace(/[yj]/g, 'i').replace(/([aeiouäöüAOU])h(?![aeiouäöü])/g, '$1')
      .replace(/c/g, 'k').replace(/v/g, 'f').replace(/w/g, 'v').replace(/ä/g, 'e').replace(/[éèê]/g, 'e').replace(/[áà]/g, 'a').replace(/(.)\1+/g, '$1');
    return w.replace(/b$/, 'p').replace(/d$/, 't').replace(/g$/, 'k').replace(/er$/, 'a');
  }
  var VOKAL = liste('a e i o u ö ü A O U');
  var NAH = liste('bp pb dt td gk kg sz zs fv vf ei ie ou uo eö öe iü üi Uo oU ae ea mn nm AO OA Xk kX SX XS Ss sS');
  function weg(c) { return VOKAL[c] || c === 'h' ? .7 : 1; }
  function abstand(a, b) {
    var d = [0], i, j;
    for (j = 0; j < b.length; j++) d.push(d[j] + weg(b[j]));
    for (i = 0; i < a.length; i++) {
      var n = [d[0] + weg(a[i])];
      for (j = 0; j < b.length; j++) n.push(Math.min(d[j] + (a[i] === b[j] ? 0 : NAH[a[i] + b[j]] ? .35 : VOKAL[a[i]] && VOKAL[b[j]] ? .8 : 1.2), d[j + 1] + weg(a[i]), n[j] + weg(b[j])));
      d = n;
    }
    return d[b.length];
  }

  // ---------- Kosenamen ----------
  // Je Gruppe die Formen eines Namens. Heißt der Kontakt Theresia, geht auch "ruf die Resi an".
  var KOSE = {};
  ('theresia theresa teresa therese resi resl reserl thesi|maria marie mitzi mizzi mariandl mariedl marianderl midi mia moidl|gertrude gertraud gertrud gerti gerta traude trude trudi traudi traudl|elisabeth lisi lisl liesl sissi sisi elli lisbeth lisa liesi betti elsbeth|johanna hanna hannah hanni hannerl hansi johanne' +
   '|johann johannes hans hansi hannes hansl hansel jo|josef joseph sepp seppi pepi peppi joschi pepperl beppo jupp|josefa josefine pepi fini finni josefin josephine|franz franzi franzl ferenc|franziska franzi fanni fanny ziska sissy|leopold poldi poldl leo|leopoldine poldi poldl dini|katharina kathi kati käthe kathl kathrin katrin katharine trinerl' +
   '|margarete margarethe margareta gretl grete greti gretel margit marga gitti|brigitte gitti gitta britta birgit|hildegard hilde hilda hildi|waltraud traude traudi waltraut traudl walli|edeltraud traude traudi edel edeltraut traudl|friederike friedl frieda rike fritzi|elfriede friedl elfi elfie|rosa rosi resi roserl rosina rosl|rosemarie romy rosi rosmarie roswitha' +
   '|anna anni annerl annie nannerl ann|annemarie annemie anni|christine christl christa tina christina christiane|christian chris christl christoph|christoph christopher chris stoffl stoffi|michael michi michl mike michel mischa|michaela michi michaele ela|karl karli karl karlheinz charly carl|karoline lina caroline karolina karo lini|ferdinand ferdl ferdi fredl' +
   '|alfred fredl fredi fred ali|friedrich fritz fritzl friedl fritzi|rudolf rudi rudl rolf|anton toni tonl|antonia toni tonerl|alois loisl luis loisi aloys|aloisia loisi luise loisl luisi|ludwig wickerl luggi lutz|wilhelm willi willy helmi|wilhelmine minna helmi mina willi|heinrich heinz heini heinzi|heinz heinzi heini|manfred fredl fredi mandi manni|wolfgang wolfi wolf' +
   '|gerhard gerd gerry geri hartl|gerald gerry geri|robert robi bertl rob bob|herbert bertl herbie bert|hubert bertl hubsi hubi bert|norbert bertl nori|berta bertl bertha|eva evi everl ev|eveline evi evelyn|ingeborg inge ingrid|ingrid inge|susanne susi sanni susanna susan|ursula uschi ulli uli|ulrike ulli uli rike ulla|gabriele gabi gaby gabriela|monika moni mona' +
   '|helene helena leni lena heli helen|magdalena leni lena magda lenerl|veronika vroni vroneli verona|walburga burgi wally|notburga burgi|stefanie steffi stefani fanni stephanie steffl|stefan steffl stephan steff steve|matthias hias hiasl matthäus mathias matti matz|andreas andi anderl andy|alexander alex sascha xandl lex|alexandra alex sandra xandi sandi|thomas tom tommy tomerl' +
   '|martin martl tini|martina tina martini|sebastian wastl basti bastian|georg schorsch schurl schurli girgl jörg|maximilian max maxl maxi|dominik domi nick|dominika domi|florian flo flori|philipp lipp phil|daniel dani dan|daniela dani|nikolaus klaus niki nick|klaus klausi|elfriede elfi|angelika geli angie angela|barbara babsi wetti bärbel babette betti|sabine bine sabinchen' +
   '|claudia claudi|cornelia conny nelly|manuela manu ela|manuel manu|jakob jackl jaki|simon simmerl|kurt kurti|otto ottl|walter walti|werner werni|peter peterl pezi|paul pauli|paula pauli paulerl|pauline pauli lini|emma emmi|emilie emmi milli|hermine mina herma mini hermi|hermann mandl hermi|leonhard hartl leo|gottfried friedl gottl|siegfried sigi siggi friedl|sieglinde sigi linde' +
   '|gerlinde linde linda gerli|helga helgi|erika eri|erich eri|ernst ernstl|adelheid heidi|heidemarie heidi|veronika vroni|cäcilia cilli zilli cäcilie|agnes nesi|juliane juli julie|julia juli jule|benjamin ben benni|raphael rafi raffael rafael|lorenz lenz lori enzo|lukas luki luggi|tobias tobi|fabian fabi|patrick pat|vinzenz vinz zenz|valentin valtl|kaspar kasperl|natalie nati|viktoria vicky viki|sophie sofie sopherl')
    .split('|').forEach(function (g, i) { g.split(' ').forEach(function (n) { (KOSE[n] = KOSE[n] || {})[i] = true; }); });
  function kose(a, b) { for (var g in KOSE[a] || {}) if (KOSE[b] && KOSE[b][g]) return true; return false; }
  /** Rufnamen, die zu einem Kontaktnamen passen. Kommen mit in die Namensliste der Spracherkennung. */
  function kosenamen(n) { return Object.keys(KOSE).filter(function (k) { return k !== n && kose(k, n); }); }

  // ---------- Wörter, die nie ein Name sind ----------
  var FUELL = liste('sepp sep sap selb sept seb hallo hey he hi servus grüß gott na ja jo so und oder also du sie er es wir ihr ich mir mich dir dich uns euch ihm ihn ihnen sich man der die das den dem des ein eine einen einem einer eins ' +
    'mein meine meinen meiner meinem unser unsere unseren unserer unserem dein deine deinen deiner deinem lieber liebe lieben liebes alter alte alten kleine kleinen kleiner große großen frau herr herrn fräulein ' +
    'bitte danke jetzt gleich sofort schnell dann nun mal einmal noch nochmal nochmals wieder heute abend bald endlich vielleicht eventuell gern gerne lieber doch halt eben eh ganz kurz bissl bisschen wenig gerade grad unbedingt dringend auch nur ' +
    'kannst könntest würdest willst magst sollst kann könnte will wollte wollen möchte möchten mag mögen würde würden hätte hätten muss müsste müssen soll sollte sollten darf dürfte werde werden wird brauch brauche bräuchte habe hab haben hat hast sei sein bin bist ist sind wäre wär ' +
    'geh geht gehen komm lass lassen tu tun tue mach mache machen macht hilf helfen hol hole holen gib geben gibt bring bringen nimm nehmen zeig zeige zeigen öffne öffnen lies lesen schau schauen probier probiere probieren versuch versuche versuchen starte starten stell stelle herstellen ' +
    'ruf rufe rufen ruft rufst anrufen anruf anrufe durchrufen zurückrufen ruf\' an ans am bei beim zu zum zur mit für von vom auf aus in im ins ab durch nach um über her hin heran rüber drüben dort da hier los zurück ' +
    'telefon telefonat telefonieren telefongespräch telefonisch telefonnummer apparat leitung strippe hörer nummer handynummer nummern verbind verbinde verbinden verbindung wähl wähle wählen läut läute läuten anläuten klingel klingle klingeln durchklingeln anklingeln bimmel bimmeln bimmle ' +
    'reden rede sprechen sprich sprech spreche plaudern plauder plausch plauschen quatschen tratschen ratschen unterhalten unterhaltung schwatzen gespräch stimme hören hör erreichen erreiche erreichst erreichbar erreicht ' +
    'schreib schreibe schreiben schreibst schreibt schrieb schick schicke schicken schickst send sende senden antwort antworte antworten zurückschreiben nachricht nachrichten sprachnachricht aufnehmen aufsprechen diktieren diktat chat verlauf zeilen worte text ' +
    'sag sage sagen richte ausrichten teil teile mitteilen bescheid wissen bestell bestelle melde melden erzähl erzähle neue neues neuen neuer was wen wem wer wo wie ob dass wenn weil damit liebe grüße gruß bussi bussl schöne schönen lust zeit bock ' +
    'jemand jemanden jemandem niemand anderen andere anderer leute personen person familie verwandte verwandten freunde freund freundin bekannte bekannten kontakt kontakte kontaktliste telefonbuch adressbuch menschen mensch alle allen drauf dran geschrieben geschickt gesendet gesagt gemeldet angerufen lang ewig wichtig wichtiges ok okay ne gell fein super funktioniert funktionieren');
  var ALLGEMEIN = wort('jemand|jemanden|jemandem|wen|wem|wer|leute|personen|person|familie|verwandte|verwandten|freunde|bekannte|bekannten|menschen|mensch|anderen|andere|kontakt|kontakte|wo');
  // Verwandtschaft und Berufe: Sepp fragt einmal nach, wer gemeint ist, und merkt es sich
  var ROLLE = liste('oma omi großmutter opa opi großvater uroma uropa mama mami mutti mutter papa papi vati vater tochter töchter sohn sohnemann bub buam dirndl mädl mädchen enkel enkerl enkelin enkelkind enkelsohn enkeltochter urenkel urenkelin urenkerl schwester schwesterherz bruder tante tant onkel nichte neffe cousin cousine ' +
    'schwager schwägerin schwiegertochter schwiegersohn schwiegermutter schwiegervater mann gatte frau gattin gemahl gemahlin partner partnerin lebensgefährte lebensgefährtin nachbar nachbarin nachbarn freund freundin schatz schatzi pate patin taufpate godl göd ' +
    'pflegerin pfleger betreuerin betreuer heimhilfe krankenschwester schwester hausarzt hausärztin arzt ärztin doktor hausmeister hausbesorger friseurin friseur pfarrer kollegin kollege chef putzfrau bedienerin installateur elektriker taxi apotheke');

  // ---------- Vorhaben ----------
  var WUNSCH = wort('will|möchte|möchten|mag|würde|hätte|muss|müsste|soll|sollte|kann|könnte|kannst|könntest|würdest|lass|lust|bitte|brauch|brauche|bräuchte|wollen|gern|gerne|darf|hilf');
  var ANRUF = [
    wort('anrufen|telefonieren|durchrufen|zurückrufen|telefonat|telefongespräch|anläuten|durchklingeln|anklingeln|anbimmeln'),
    /(?:^| )(?:ruf|rufe|rufen|rufst|ruft)(?: \S+){0,12} (?:an|zurück|durch|hin)(?: |$)/,
    /(?:^| )(?:läut|läute|klingel|klingle|bimmel|bimmle)(?: \S+){0,6} (?:an|durch|bei|beim)(?: |$)/, /^(?:läut|läute|klingel|klingle|bimmel) /,
    /(?:^| )(?:verbind|verbinde|verbinden)(?: \S+){0,3} (?:mit|zu|zur|zum)(?: |$)/, /(?:^| )(?:verbindung|leitung) (?:mit|zu|zur|zum) /, /^(?:telefon|anruf) (?:zu |zur |bei |an |mit )?(?:der |die |dem )?\S+$/, /(?:^| )mit(?: \S+){1,4} verbinden(?: |$)/,
    /(?:^| )(?:ans|am|zum|an das|an den|auf den|an die|in die) (?:telefon|apparat|strippe|leitung|hörer)(?: |$)/,
    /(?:^| )(?:wähl|wähle)(?: |$)/, /(?:^| )nummer (?:von|vom|der|des|meiner|meines)(?: \S+){1,4} wählen(?: |$)/, /(?:^| )(?:einen|den|neuer|neuen) anruf(?: |$)/, /^(?:bitte )?anruf(?: |$)/
  ];
  var REDEN = /(?:^| )mit(?: \S+){0,9} (?:reden|sprechen|plaudern|plauschen|quatschen|tratschen|ratschen|schwatzen|unterhalten)(?: |$)|(?:^| )(?:reden|sprechen|plaudern|quatschen|tratschen) mit /;
  var LASS = /^lass mich(?: \S+)? (?:mit|zu)(?: \S+){1,3} (?:reden|sprechen|plaudern)/;
  var ERREICHEN = /(?:^| )(?:erreichen|erreichst|erreiche|erreichbar)(?: |$)/;
  var STIMME = /(?:^| )stimme(?: \S+){1,6} hören(?: |$)/;
  var PROBIER = /^(?:probier|probiere|probiers|versuch|versuche|versuchs)(?: es)?(?: \S+){0,3} bei(?:m)? /;
  var TELEFON_ALLEIN = /^(?:(?:ich|das|ein|mein|einen|bitte|jetzt|schnell|noch|muss|würde|gern|brauch|brauche|bräuchte|will|möchte|zum|ans|mach|auf|öffne|zeig|mir|gib|starte|lust|hätte|aufmachen|öffnen|haben) )*(?:telefon|telefonieren|anrufen|anruf|telefonat|telefongespräch|gespräch)(?: (?:bitte|führen|tätigen|auf|öffnen|aufmachen|starten|machen|her|haben|jetzt|gehen))*$/;

  var BRIEF = wort('nachricht|sprachnachricht|zeilen|bussi|bussl|grüße|gruß|bild');
  var SCHREIB = wort('schreib|schreibe|schreiben|schreibt|schreit|schreibst|schick|schicke|schicken|schickt|schickst|send|sende|senden|antwort|antworte|antworten|zurückschreiben|diktieren|diktier');
  var AUSRICHTEN = /^(?:sag|sage|richte|teil|teile|gib|lass|bestell|bestelle|sprich|melde|erzähl|erzähle|frag|frage|erinner|erinnere|gratulier|gratuliere|wünsch|wünsche|danke)(?: |$)/;
  var AUSRICHTEN_ENDE = /(?:^| )(?:sagen|ausrichten|mitteilen|bescheid geben|bescheid sagen|fragen|erzählen|wissen lassen|gratulieren|was sagen|draufsprechen|band sprechen|aufnehmen)(?: |$)/;
  var NACHRICHT_NEU = /^(?:(?:ich|will|möchte|mag|mir|noch|nimm|kannst|könntest|darf|kann|du|eine|neue|bitte|kurz|kurze|schnell|gern|gerne|würde|muss|lass|uns|mach|mache|aufnahme|von|jemandem|wem|was|etwas|gerade|jetzt) )*(?:nachricht|sprachnachricht)(?: (?:schreiben|schicken|senden|aufnehmen|sprechen|diktieren|aufsprechen|verfassen|machen|auf|bitte|an jemanden|an wen|für jemanden))*$/;

  var LESEN = /(?:^| )(?:nachricht(?:en)?|sprachnachricht|chat|verlauf|gespräch|unterhaltung|neues|was neues|antwort) (?:von|vom|mit|bei|beim)(?: |$)/;
  var HAT = /^(?:zeig(?: \S+){0,2} )?(?:was |ob |schau ob )?(?:hat|ob)(?: \S+){1,6} (?:geschrieben|geschickt|gesendet|gemeldet|gerührt|angerufen|geantwortet|gesagt|gewollt|zurückgeschrieben)$|^was (?:schreibt|wollte|will|sagt|schickt) (?:mir )?(?:die |der |denn )*\S+$|^ist (?:schon )?(?:was|etwas|eine nachricht) von (?:\S+ ){1,3}(?:gekommen|da)$|^(?:zeig|lies|sag)(?: mir)? (?:vor )?was(?: \S+){1,4} (?:geschrieben|geschickt|gesendet|gesagt) hat$/;
  var LESEN_VETO = /(?:^| )(?:orf|krone|kurier|standard|welt|österreich|wien|internet|fernsehen|zeitung|heute|sport)(?: |$)/;
  var NEUE = /^(?:(?:zeig|lies|öffne|spiel|gibt es|habe ich|hab ich|sind|ist|schau|ob|ich|möchte|will|kann|bitte|mir|mal|einmal|da) )*(?:(?:schon |irgendwelche |eine |was |die |meine |alle )*(?:neue|neuen|neues|ungelesene|ungelesenen|letzte|letzten)|meine|eine)(?: neuen?)? (?:nachricht(?:en)?|sprachnachricht|post)(?: (?:für mich|gekommen|gekommen für mich|da|vor|vorlesen|zeigen|lesen|anzeigen|öffnen|an|bekommen|sehen|hören|anhören|eingegangen|von jemandem|ab|abhören))*$|^ist (?:schon |heute |da )*(?:eine |was |etwas |post)(?:neue |neues )?(?:nachricht )?(?:für mich )?(?:gekommen|da|komme|bekommen|reingekommen)$|^(?:habe|hab) ich (?:post|nachricht(?:en)?|was bekommen|anrufe|einen anruf|anrufe versäumt|wen verpasst)(?: (?:bekommen|verpasst|versäumt|gekriegt))?$|^(?:verpasste|versäumte|entgangene) anrufe?$|^(?:wer|hat (?:wer|jemand|mir jemand|mir wer|mich wer|mich jemand|sich wer|sich jemand|mir irgendwer|heute wer|heute jemand|schon wer))(?: hat)?(?: (?:mir|mich|sich|da|denn|was|etwas|heute|schon|bei mir|alles|versucht mich zu))* (?:geschrieben|angerufen|gemeldet|geschickt|geantwortet|erreichen)$/;
  // Dasselbe in freier Wortstellung: Jedes Wort muss auf der Liste stehen und eines aus jeder Gruppe vorkommen
  var NEUE_WORTE = liste('hat haben habe hab ich mir mich sich bei schon heute denn da der was etwas eine neue neuen neues ungelesene irgendwelche nachricht nachrichten sprachnachricht post jemand jemanden jemandem wer irgendwer wen für bekommen gekriegt geschrieben geschickt gemeldet gerührt angerufen geantwortet gekommen gibt es sind ist einen anruf anrufe verpasst versäumt inzwischen gerade eben noch');
  function neue(t, w) {
    return w.length > 1 && w.every(function (x) { return NEUE_WORTE[x]; }) && /^(?:hat|haben|habe|hab|gibt|sind|ist|wer)(?: |$)/.test(t) &&
      (/(?:^| )(?:jemand|jemanden|jemandem|wer)(?: .*)? (?:geschrieben|geschickt|gemeldet|gerührt|angerufen|geantwortet)$/.test(t) || /(?:^| )ich (?:.* )?(?:bekommen|gekriegt|verpasst|versäumt)$/.test(t) || /(?:^| )(?:neue|neuen|ungelesene) (?:.* )?nachricht(?:en)?(?: |$)/.test(t));
  }
  var KONTAKTE = /^(?:(?:zeig|zeige|öffne|mach|geh|gehe|starte|ich|will|möchte|bring|mich|kann|bitte|mir|uns|mal|einmal|jetzt|noch|mag|zu|zum|zur|in|ins|die|der|den|das|dem|meine|meinen|mein|meinem|alle|liste|von|aller|bei|gerne|gern|würde|sehen|schau|wo|sind|ist|auf) )*(?:kontakte|kontaktliste|telefonbuch|adressbuch|telefonliste|adressen|telefonnummern)(?: (?:zeigen|öffnen|aufmachen|auf|her|an|bitte|sehen|ansehen|anschauen|anzeigen|aufrufen|gehen))*$|^(?:wer|wie viele|welche leute)(?: \S+){0,3} (?:in|bei) (?:meinen|den) kontakten?(?: \S+)?$|^zeig (?:mir )?(?:alle|meine|alle meine) (?:leute|personen|menschen|freunde|bekannten|verwandten|nummern|läute)$|^welche (?:nummern|kontakte|leute|personen)(?: \S+){0,3} (?:habe ich|hab ich|gespeichert|eingespeichert)(?: (?:gespeichert|eingespeichert|da|der|hier))?$|^wer (?:ist|steht) (?:alles )?(?:gespeichert|eingespeichert|da drin)$/;

  // ---------- Kein Auftrag ----------
  var VERNEINT = wort('nicht|nie|niemals|kein|keine|keinen|keiner|niemand|niemanden|niemandem|nichts');
  var ERZAEHLT = wort('angerufen|telefoniert|geredet|gesprochen|geschrieben|geschickt|getratscht|geplaudert|verbunden|gewählt|erreicht|gestern|vorgestern|damals|früher|immer|manchmal|oft|dauernd|ständig|jeden|läutet|klingelt|kaputt|besetzt|leer|geantwortet|erinnere');
  var SPAETER = wort('morgen|übermorgen|später|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|nächste|nächsten|wochenende|nachher|erinner|erinnere|termin');
  var FRAGE = /^(?:wann|warum|wieso|weshalb|woher|wie (?!kann|ruf|rufe|erreiche|schreib|schicke)|wo |was (?:kostet|ist|macht|heißt|bedeutet)|wer ist|wie viel)/;
  var LISTE = /(?:^| )(?:auf (?:die|meine|den|meinen) (?:\S*liste|\S*zettel)|(?:einkaufs|merk)\S*|notiz\S*|aufschreiben|brief|gedicht|buch|tagebuch)(?: |$)/;
  var DRITTE = /^(?:(?!(?:sepp|bitte|du|geh|hallo|hey|so|na|jetzt|ja|also|mir|die|der|und|schnell)(?: |$))\S+ )(?:\S+ )?(?:ruft|telefoniert|redet|spricht|schreibt|läutet|schickt)(?: |$)|^(?:die|der|mein|meine|unsere?) \S+ (?:ruft|telefoniert|redet|spricht|schreibt|schickt|hat|ist|war|will|möchte|kommt|kann|soll)(?: |$)/;
  // Ab hier steht der Inhalt der Nachricht, nicht mehr die Person
  var INHALT = / (?:dass|das ich|ob|wann|weil|wenn|ich bin|ich komme|ich habe|ich hab|wir sind|wir kommen|es geht|alles gute|guten|danke|doppelpunkt)(?: |$)/;

  var AMT = [[/polizei|polizisten?|gendarmerie/, '133'], [/feuerwehr/, '122'], [/bergrettung/, '140'], [/telefonseelsorge|seelsorge/, '142'], [/ärztefunkdienst|ärztenotdienst|ärztedienst|notdienst|bereitschaftsdienst/, '141'], [/gesundheitsberatung|gesundheitshotline|gesundheitsnummer/, '1450']];

  // ---------- Person ----------
  var kontakte = [], namen = Object.create(null), gelernt = {}, seppen = false;

  function setKontakte(l) {
    kontakte = (l || []).map(function (n) { return { name: n, teile: putze(n).split(' ').filter(function (x) { return x.length > 1; }) }; });
    namen = Object.create(null);
    kontakte.forEach(function (k) { k.teile.forEach(function (t) { if (!/^(von|van|de|der|frau|herr|dr|mag|ing)$/.test(t)) namen[t] = true; }); });
    seppen = Object.keys(namen).some(function (n) { return /^sepp/.test(n); }); // Heißt ein Kontakt Seppi, ist das am Satzende keine Anrede
  }
  /** {gehörtes Wort: {name, mal}}: was jemand nach einer Rückfrage ausgewählt hat. */
  function setGelernt(g) { gelernt = g || {}; }

  function wert(w, t) {
    if (w === t || w === t + 's') return 1;
    var a = klang(w), b = klang(t);
    if (a === b) return .97;
    if (kose(w, t)) return .95;
    if (Math.min(a.length, b.length) < 3) return 0;
    var d = abstand(a, b), l = Math.max(a.length, b.length), v = 1 - d / l * 1.15;
    if (a[0] !== b[0] && !NAH[a[0] + b[0]]) v -= .08;
    return Math.min(.9, v);
  }

  /** Wer ist mit diesen Wörtern gemeint? {liste: [Namen], wert, gesagt} oder null */
  function finde(w) {
    var best = null;
    for (var n = Math.min(3, w.length); n >= 1; n--) for (var i = 0; i + n <= w.length; i++) {
      var teil = w.slice(i, i + n), text = teil.join(' ');
      if (n === 1 && FUELL[text] && !namen[text]) continue;
      if (teil.some(function (x) { return FUELL[x] && !namen[x]; })) continue;
      var g = gelernt[text];
      if (g && kontakte.some(function (k) { return k.name === g.name; })) nimm([g.name], g.mal > 1 || ROLLE[text] ? 1 : .8, text, n);
      kontakte.forEach(function (k) {
        // Jedes gesagte Wort muss zu einem anderen Teil des Namens passen
        var frei = k.teile.slice(), s = 1;
        teil.forEach(function (x) {
          var b = 0, wo = -1;
          frei.forEach(function (t, q) { var v = wert(x, t); if (v > b) { b = v; wo = q; } });
          s = Math.min(s, b);
          if (wo >= 0) frei.splice(wo, 1);
        });
        if (s >= .66) nimm([k.name], s, text, n);
        // Zusammengezogen oder zerrissen gehört: "mari anne"
        if (n > 1) k.teile.forEach(function (t) { var v = wert(teil.join(''), t); if (v >= .8) nimm([k.name], v, text, 1); });
      });
    }
    function nimm(l, s, text, n) {
      var r = s + (n - 1) * .05;
      if (!best || r > best.rang + .025) best = { liste: l, wert: s, rang: r, gesagt: text };
      else if (Math.abs(r - best.rang) <= .025) l.forEach(function (x) { if (best.liste.indexOf(x) < 0) best.liste.push(x); });
    }
    return best;
  }
  /** Was nach allen Füllwörtern übrig bleibt, oder ''. */
  function rest(w) {
    var l = w.filter(function (x) { return !FUELL[x] || ROLLE[x] && !/^(frau|schwester|freund|freundin)$/.test(x); });
    return l.length <= 4 ? l.slice(0, 3).join(' ') : null;
  }

  // ---------- Hauptfunktion ----------
  /** bekannt = nur antworten, wenn der Satz sicher den Kontakten gilt (läuft vor dem Wetter). */
  function lies(text, bekannt) {
    var t = glatt(text, namen).replace(/^(?:(?:sepp\w*|sep|seb|sap|selb|sept|hallo|hey|he|hi|servus|na|also|so|ok|okay|gut|ja|du|geh|komm|bitte|und|sag einmal|horch|pass auf|jetzt) )+(?=\S+ |\S+$)/, '')
      .replace(seppen ? /(?: (?:bitte|danke|gell|ok|okay|ja))+$/ : /(?: (?:bitte|danke|sepp\w*|gell|ok|okay|ja))+$/, '');
    if (!t) return null;
    var w = t.split(' '), p, r;
    // Zwei Sätze in einem: "Ich hab die Maria so lang nicht gehört, ruf sie bitte an"
    if (/(?:^| )(?:ruf|rufe) (?:sie|ihn|dort|da|der)(?: \S+)? an$/.test(t) || /(?:^| )ich (?:will|möchte|muss) (?:sie|ihn) (?:\S+ )?anrufen$/.test(t)) {
      p = finde(w);
      if (p && p.wert >= .8) return fertig('anruf', p);
    }
    if (KONTAKTE.test(t)) return { kind: 'kontakte' };
    if (/^(?:eine |bitte )*(?:neue )?(?:nachricht|sprachnachricht)$/.test(t) || /^(?:an )?we[mn] (?:kann|soll|könnte|darf|möchte|will) ich (?:\S+ ){0,2}(?:schreiben|schicken)$/.test(t)) return { kind: 'nachrichtwahl', gesagt: '' };
    if (NEUE.test(t) || neue(t, w)) return { kind: 'nachrichten' };

    var frage = /^(?:kannst|könntest|würdest|magst|willst)(?: |$)/.test(t);
    // Lesen: "Was hat die Maria geschrieben", "zeig mir die Nachrichten von Franz"
    if ((HAT.test(t) || LESEN.test(t)) && (/^was schreibt /.test(t) || !SCHREIB.test(' ' + t.replace(/ (?:geschrieben|geschickt)\b.*/, '')))) {
      p = finde(w);
      if (p && p.wert >= .72) return fertig('lesen', p);
      if (ALLGEMEIN.test(t) && !LESEN_VETO.test(t) && !/^wer /.test(t)) return { kind: 'nachrichten' };
      return null;
    }
    if (VERNEINT.test(t) && !frage) return null;
    if (LISTE.test(t)) return null;

    if (LASS.test(t) && (p = finde(w)) && p.wert >= .8) return fertig('anruf', p);
    // Nachricht: das Zeitwort steht vor dem Inhalt
    var schnitt = t.search(INHALT), kopf = schnitt > 0 ? t.slice(0, schnitt) : t, kw = kopf.split(' ');
    var schreiben = SCHREIB.test(kopf) && !/(?:^| )(?:(?:wie|wer|wo|zeitung)(?: \S+){0,3}|was(?: \S+){1,3}) (?:schreibt|schreiben)(?: |$)/.test(kopf);
    if (!DRITTE.test(t) || /^(?:schreibt|schreit|schickt) /.test(t)) {
      if (schreiben || AUSRICHTEN.test(t) || AUSRICHTEN_ENDE.test(kopf) || /(?:^| )(?:nachricht|sprachnachricht) (?:an|für)(?: |$)/.test(kopf)) {
        p = finde(schreiben || kw.length > 6 ? kw : kw.slice(0, 6));
        var deutlich = schreiben && BRIEF.test(kopf) || /(?:^| )(?:nachricht|sprachnachricht) (?:an|für)(?: |$)/.test(kopf);
        if (p && (p.wert >= .93 || deutlich && p.wert >= .7 || schreiben && p.wert >= .8) && !/^(?:sag|sage|gib|lass|erzähl|erzähle)(?: mir| uns)(?: |$)/.test(t)) return fertig('nachricht', p);
        r = rest(kw);
        if (deutlich && !ERZAEHLT.test(kopf)) {
          if (r === '' || r && ALLGEMEIN.test(kopf)) return { kind: 'nachrichtwahl', gesagt: '' };
          if (r) return bekannt && !ROLLE[r] ? null : { kind: 'nachrichtwahl', gesagt: r };
        }
        if ((schreiben || AUSRICHTEN_ENDE.test(kopf)) && /(?:^| )(?:wem|wen|jemand|jemandem|jemanden)(?: |$)/.test(kopf) && WUNSCH.test(kopf) && (r === '' || /^(?:etwas|was)$/.test(r))) return { kind: 'nachrichtwahl', gesagt: '' };
        if (r && ROLLE[r] && !/^(?:sag|sage|gib|lass|erzähl|erzähle)(?: mir| uns)(?: |$)/.test(t)) return { kind: 'nachrichtwahl', gesagt: r };
        if (schreiben && /^(?:ich |bitte )?(?:schreib|schreiben|schreib (?:wem|jemandem|jemanden|wen)|will was schicken|möchte was schicken|möchte schreiben|will schreiben|möchte was schreiben|will was schreiben)$/.test(t)) return { kind: 'nachrichtwahl', gesagt: '' };
      }
      if (NACHRICHT_NEU.test(t)) return { kind: 'nachrichtwahl', gesagt: '' };
    }

    // Anruf
    if (ERZAEHLT.test(t) || SPAETER.test(t) || FRAGE.test(t) || DRITTE.test(t) && !/^ruft /.test(t)) return null;
    if (TELEFON_ALLEIN.test(t)) return { kind: 'anrufwahl', gesagt: '' };
    var anruf = ANRUF.some(function (m) { return m.test(t); }) || REDEN.test(t) && WUNSCH.test(t) || STIMME.test(t) || PROBIER.test(t) ||
      ERREICHEN.test(t) && /(?:^| )(?:ist|schau|versuch|versuche|probier|will|möchte|muss|kannst|bitte|ob|wie|wen)(?: |$)/.test(t);
    p = finde(w);
    if (anruf) {
      for (var a = 0; a < AMT.length; a++) if (AMT[a][0].test(t)) return { kind: 'notruf', answer: 'Das kann ich nicht. Ruf bitte mit dem Telefon die ' + AMT[a][1] + ' an.' };
      if (p && p.wert >= .7) return fertig('anruf', p);
      r = rest(w);
      if (r === null) return null;
      if (r === '' || ALLGEMEIN.test(t) && !ROLLE[r]) return { kind: 'anrufwahl', gesagt: '' };
      return bekannt && !ROLLE[r] ? null : { kind: 'anrufwahl', gesagt: r };
    }
    // "hof die Maria an", "of bitte Franz an": verhörtes "ruf", aber ein klarer Name davor und "an" am Schluss
    if (p && p.wert >= .93 && w.length <= 7 && /^(?:\S+ )?(?:ruf|hof|of|proof|beruf|ruhe|rufer|auf|hol|gib|ruft|rufs|ich)(?: |$)/.test(t) && / an$/.test(t)) return fertig('anruf', p);
    // "gib mir die Maria", "Maria bitte", "Franz"
    if (p && p.wert >= .95 && (/^(?:(?:gib|hol|bring)(?: mir| uns)|ruf(?: mir)?(?: einmal| mal| bitte| schnell| jetzt)?)(?: \S+){1,3}$/.test(t) || w.every(function (x) { return p.gesagt.split(' ').indexOf(x) >= 0 || /^(?:die|der|den|dem|zur|zum|mit|bei|an|bitte|meine|meinen|frau|herr|herrn|jetzt|nochmal|einmal)$/.test(x); }))) {
      r = fertig('anruf', p);
      r.unsicher = true;
      return r;
    }
    return null;
  }
  /** Erzählt, verneint oder erst für später: Dann soll auch das Satzmodell keinen Anruf vorschlagen. */
  function keinAuftrag(text) {
    var t = glatt(text, namen);
    return VERNEINT.test(t) || ERZAEHLT.test(t) || SPAETER.test(t) || DRITTE.test(t);
  }
  /** Der eine Kontakt, der im Satz sicher genannt wird: {name, gesagt} oder null. */
  function genannt(text) {
    var p = finde(glatt(text, namen).split(' '));
    return p && p.wert >= .93 && p.liste.length === 1 ? { name: p.liste[0], gesagt: p.gesagt } : null;
  }
  function fertig(kind, p) {
    if (p.liste.length > 1) return kind === 'lesen' ? { kind: 'kontakte' } : { kind: kind + 'wahl', liste: p.liste.slice(), gesagt: p.gesagt };
    return { kind: kind, name: p.liste[0], gesagt: p.gesagt, unsicher: p.wert < .93 };
  }

  // ---------- Zweites Hören ----------
  var EIGEN = /^(?:anruf|nachricht|lesen|anrufwahl|nachrichtwahl)$/;
  /** Lohnt es sich, den Satz noch einmal nur auf Namen zu hören? r = Ergebnis des ersten Hörens. */
  function unklar(r, text) {
    if (!kontakte.length || r.liste) return false;
    if (/^(?:anruf|nachricht|lesen)$/.test(r.kind)) return !!r.unsicher;
    if (/wahl$/.test(r.kind)) return !!r.gesagt || !/(?:^| )(?:jemand\w*|wen|wem|wer|telefon|telefonieren|leute|familie|kontakt\w*)(?: |$)/.test(glatt(text, namen));
    return (r.kind === 'unknown' || r.kind === 'none' || r.kind === 'web' && !r.url) && putze(text).split(' ').length <= 12;
  }
  /** Wie ähnlich klingt der Name einem Stück des frei gehörten Satzes? 0 bis 1 */
  function klingtDrin(name, text) {
    var w = putze(text).split(' '), best = 0;
    for (var i = 0; i < w.length; i++) for (var n = 1; n <= 3 && i + n <= w.length; n++) {
      var s = w.slice(i, i + n).join('');
      if (n === 1 && FUELL[s] && s !== name) continue;
      best = Math.max(best, wert(s, name));
    }
    return best;
  }
  function fremderName(b, frei) {
    var t = b.gesagt.split(' ').concat(putze(b.name).split(' '));
    return putze(frei).split(' ').some(function (w) { return KOSE[w] && !FUELL[w] && t.indexOf(w) < 0 && !t.some(function (x) { return kose(w, x) || klang(w) === klang(x); }); });
  }
  /** Entscheidet zwischen dem ersten Ergebnis r und dem, was der Namen-Erkenner gehört hat. */
  function vergleiche(r, frei, eng) {
    if (!eng) return r;
    eng = eng.replace(/^(?:(?:hallo|hey|sept|sap|selb|sep|sepp) )+/, '');
    var b = lies(eng, true);
    if (!b || !b.name) return r;
    if (b.unsicher && !EIGEN.test(r.kind) && klingtDrin(b.gesagt.split(' ')[0], frei) < .9) return r;
    var drin = klingtDrin(b.gesagt.split(' ')[0], frei);
    // Frei steht ein anderer, bekannter Vorname da (Paula statt Paul): lieber nachfragen
    if (fremderName(b, frei)) drin = Math.min(drin, .5);
    if (EIGEN.test(r.kind)) {
      // Das Vorhaben steht fest, nur die Person war unklar
      if (r.name === b.name) return { kind: r.kind, name: r.name, gesagt: r.gesagt, unsicher: drin < .55 };
      if (/wahl$/.test(r.kind) && ROLLE[r.gesagt] && !gelernt[r.gesagt]) return r;
      if (drin < .3 && r.kind.replace('wahl', '') !== b.kind) return r;
      return { kind: r.kind.replace('wahl', ''), name: b.name, gesagt: r.gesagt || b.gesagt, unsicher: drin < .55 };
    }
    // Der freie Text ergab nichts. Der enge presst alles in seine Sätze, darum müssen auch die anderen Wörter passen.
    var fw = glatt(frei, namen).split(' '), nw = glatt(eng, namen).split(' ').filter(function (x) { return b.gesagt.split(' ').indexOf(x) < 0 && !/^(?:sap|sept|selb|sep|die|der|den|dem|bitte|ich)$/.test(x); });
    if (!nw.length || fw.length > nw.length + 7) return r;
    var gleich = nw.filter(function (x) { return fw.some(function (y) { return x === y || x.length > 2 && y.length > 2 && wert(x, y) >= .6; }); }).length / nw.length;
    if (gleich < .5 || drin < .3 && gleich < .99) return r;
    b.unsicher = b.unsicher || drin < .55 || gleich < .6;
    return b;
  }

  /** Alle Namen, auf die die Spracherkennung hören soll. */
  function hoerNamen() {
    var o = Object.create(null);
    kontakte.forEach(function (k) {
      k.teile.forEach(function (t, i) { if (namen[t]) { if (i === 0) o[t] = true; else { o['frau ' + t] = true; o['herrn ' + t] = true; } if (i === 0) kosenamen(t).slice(0, 4).forEach(function (n) { o[n] = true; }); } });
      if (k.teile.length === 2) o[k.teile.join(' ')] = true;
    });
    for (var g in gelernt) if (ROLLE[g] || gelernt[g].mal > 1) o[g] = true;
    return Object.keys(o);
  }

  // Ab hier: Zugänge der Karte
  lies = global.SeppTrace('lies', lies);
  finde = global.SeppTrace('finde', finde);
  global.PersonenInnen = { KONTAKTE: KONTAKTE, NEUE: NEUE, ANRUF: ANRUF, REDEN: REDEN, LASS: LASS, ERREICHEN: ERREICHEN, STIMME: STIMME, PROBIER: PROBIER, TELEFON_ALLEIN: TELEFON_ALLEIN, SCHREIB: SCHREIB, BRIEF: BRIEF, AUSRICHTEN: AUSRICHTEN, AUSRICHTEN_ENDE: AUSRICHTEN_ENDE, NACHRICHT_NEU: NACHRICHT_NEU, LESEN: LESEN, HAT: HAT, VERNEINT: VERNEINT, ERZAEHLT: ERZAEHLT, SPAETER: SPAETER, FRAGE: FRAGE, LISTE: LISTE, DRITTE: DRITTE };
  global.SeppPersonen = { lies: lies, finde: finde, genannt: genannt, keinAuftrag: keinAuftrag, klingtDrin: klingtDrin, unklar: unklar, vergleiche: vergleiche, setKontakte: setKontakte, setGelernt: setGelernt, hoerNamen: hoerNamen, putze: putze, klang: klang, istRolle: function (w) { return !!ROLLE[w]; } };
})(typeof window !== 'undefined' ? window : globalThis);
