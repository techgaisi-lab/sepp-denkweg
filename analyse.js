// Liest aus der Mitschrift ab, welchen Weg der Originalcode genommen hat. Entscheidet selbst nichts.
(function () {
  'use strict';
  var S = window.SEPP, I = window.SeppInnen, Intent = window.SeppIntent, P = window.SeppPlaces, PI = window.PersonenInnen;
  var code = '', places = {}, frame = I.rx('§').source.split('§');
  // Muster für Kontakte, je Gruppe eines oder mehrere
  var GRUPPEN = { KONTAKTE: ['KONTAKTE'], NEUE: ['NEUE'], LESEN: ['LESEN', 'HAT'], SCHREIB: ['SCHREIB', 'AUSRICHTEN', 'AUSRICHTEN_ENDE', 'NACHRICHT_NEU'],
    ANRUF: ['ANRUF', 'REDEN', 'LASS', 'ERREICHEN', 'STIMME', 'PROBIER', 'TELEFON_ALLEIN'], VETO: ['VERNEINT', 'ERZAEHLT', 'SPAETER', 'FRAGE', 'LISTE', 'DRITTE'] }, GRUPPE = {};
  Object.keys(GRUPPEN).forEach(function (g) { GRUPPEN[g].forEach(function (n) { [].concat(PI[n]).forEach(function (r) { GRUPPE[r.source] = { gruppe: g, name: n }; }); }); });
  Intent.setKontakte(window.KONTAKTE);

  /** Name und Zeile einer Regel im Quelltext von intent.js. */
  function rule(src) {
    if (places[src]) return places[src];
    if (GRUPPE[src]) return { name: GRUPPE[src].name, line: S.personenZeilen[GRUPPE[src].name], file: 'personen.js' };
    var words = src.indexOf(frame[0]) === 0 && src.slice(-frame[1].length) === frame[1] ? src.slice(frame[0].length, -frame[1].length) : null, name = '', pos = -1;
    if (words !== null) {
      ['CORE', 'STRONG', 'WEAK', 'CONTEXT'].forEach(function (n) { if (I[n] === words) name = n; });
      if (!name && words === I.WEAK + '|' + I.STRONG) name = 'WEAK|STRONG';
      pos = name ? code.indexOf('  var ' + name.split('|')[0] + ' =') : code.indexOf("'" + words + "'");
      if (pos < 0) pos = code.indexOf("'" + words.slice(0, 18));
    } else pos = code.indexOf('/' + src + '/');
    var line = pos < 0 ? 0 : code.slice(0, pos + 1).split('\n').length + (code[pos] === '\n' ? -1 : 0);
    if (!name && pos >= 0) {
      var head = code.slice(0, pos + 1).match(/(^|\n)  (var [A-Z_0-9]+ =|function \w+)/g);
      var v = head && head[head.length - 1].match(/var ([A-Z_0-9]+) =/);
      if (v) name = v[1];
    }
    var r = { name: name || (line ? 'L' + line : 'RegExp'), line: line };
    if (code) places[src] = r;
    return r;
  }
  function fnLine(n) { var m = code.search(new RegExp('\\n  function ' + n + '\\(')); return m < 0 ? 0 : code.slice(0, m + 1).split('\n').length; }

  // ---------- Helfer für die Mitschrift ----------
  function flat(n) { return n.kids.reduce(function (a, k) { return a.concat(k.re ? [k] : flat(k)); }, []); }
  function frames(n, name) { return n.kids.filter(function (k) { return k.fn === name; }); }
  function count(n) { return n.kids.reduce(function (a, k) { return a + (k.re ? 0 : 1 + count(k)); }, 0); }
  function isPast(l) { return l.re.indexOf('vorgestern|gewesen') >= 0; }
  function ev(l) { var r = rule(l.re); return { rule: r.name, line: r.line, file: r.file, hit: l.hit }; }
  function lastHit(log, names) { return log.filter(function (l) { return l.hit !== null && (names ? names.indexOf(rule(l.re).name) >= 0 : rule(l.re).name !== 'LEAD'); }).pop() || null; }
  // Entscheidend ist ein Fund nur, wenn danach höchstens noch eine Gegenprobe kam
  function lateHit(log) { return log.slice(-2).filter(function (l) { return l.hit; }).pop() || null; }

  /** Aus Getipptem wird, was die Spracherkennung liefern würde: klein, ohne Satzzeichen. */
  function hear(t) {
    return t.toLowerCase().replace(/[’´`]/g, "'").replace(/([a-zäöüß0-9])\.(?=(at|de|com|org|eu|net|gv)\b)/g, '$1 punkt ')
      .replace(/[^a-zäöüß0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function cap(t) { return t.replace(/(^| )(?!(?:an|am|im|der) )\S/g, function (c) { return c.toUpperCase(); }); }
  function host(u) { return u.replace(/^https:\/\/(www\.)?/, ''); }
  function day(d) {
    if (d === 'overview') return 'die nächsten Tage';
    if (d < 3) return ['heute', 'morgen', 'übermorgen'][d];
    var x = new Date(); x.setDate(x.getDate() + d);
    return x.toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  // ---------- Begründungen je Klassifikator ----------
  var VETO = { IDIOM: 'Redewendung', MEDIA: 'Medien', INDOOR: 'Ding im Haus oder am Körper', BODY: 'eigenes Befinden', STATEMENT_START: 'Aussagesatz, keine Frage' };
  function weather(f) {
    var log = flat(f), names = function (l) { return rule(l.re).name; };
    if (f.ret) {
      var l = lastHit(log), weak = l && names(l) === 'CONTEXT' && lastHit(log, ['WEAK']);
      if (weak) return { ev: [ev(weak), ev(l)], note: 'WEAK ∧ CONTEXT. Ein schwaches Wetterwort zählt nur mit Zeit- oder Fragebezug.' };
      if (['CORE', 'STRONG'].indexOf(names(l)) < 0) l = lastHit(log, ['CORE', 'STRONG']) || l;
      return { ev: [ev(l)], note: { CORE: 'CORE genügt allein.', STRONG: 'STRONG genügt allein, kein Veto aktiv.' }[names(l)] || 'Satzmuster ohne eigenes Wetterwort.' };
    }
    var s = f.args[0], like = I.has(s, I.CORE) || I.has(s, I.STRONG) || I.has(s, I.WEAK), v = lateHit(log);
    if (!like) return { ev: [], note: 'Kein Treffer in CORE, STRONG und WEAK.' };
    if (v && (VETO[names(v)] || isPast(v))) return { ev: [ev(v)], veto: true, note: 'Veto trotz Wetterwort: ' + (VETO[names(v)] || 'Vergangenheit') + '.' };
    return { ev: [], note: 'Wetterwort vorhanden, aber ohne CONTEXT und ohne Satzmuster.' };
  }
  function game(f) {
    var log = flat(f), v = lastHit(log, ['GAME_VETO']);
    if (!f.ret) return v ? { ev: [ev(v)], veto: true, note: 'Veto: Es geht nicht ums Kartenspiel.' } : { ev: [], note: /(^| )schnaps( |$)/.test(f.args[0]) ? '„schnaps“ allein gilt als Getränk.' : 'Kein Spielwort.' };
    var l = lastHit(log, ['GAME', 'GAME_ASR', 'GAME_DEAL', 'GAME_WEAK']) || lastHit(log);
    return { ev: l ? [ev(l)] : [], note: l && rule(l.re).name === 'GAME_ASR' ? 'Bekannter Verhörer für „schnapsen“.' : 'Spielwort oder Spielabsicht erkannt.' };
  }
  function web(f) {
    var log = flat(f);
    if (f.ret) {
      var g = lastHit(log, ['INFO_NOUN', 'NET_NACH', 'CAN', 'FETCH', 'TELL', 'WANT', 'INFO', 'ASK_NET', 'WHERE', 'SEARCH', 'QUESTION', 'OPEN', 'OPEN_WANT', 'OPEN_END', 'HAVE']);
      return { ev: g ? [ev(g)] : [], note: f.ret.url ? 'Zielseite über SITE_OF oder gesprochene Domain aufgelöst.' : 'Suchmuster passt, kein Datenschutz-Veto.' };
    }
    var v = lastHit(log, ['PERSONAL', 'PRIVATE_Q', 'KIN', 'HOUSE', 'SMALLTALK', 'TALK_START']);
    if (!v) return { ev: [], note: 'Weder Zielseite noch Suchmuster.' };
    return { ev: [ev(v)], veto: true, note: { HOUSE: 'Veto: Ding im Haus.', SMALLTALK: 'Veto: Plaudern.', TALK_START: 'Veto: Plaudern.' }[rule(v.re).name] || 'Veto: privater Inhalt, geht nicht ins Internet.' };
  }

  var TUN = { anruf: 'Anruf', anrufwahl: 'Anruf, aber ohne klaren Namen: Sepp zeigt die Kontakte zum Antippen', nachrichtwahl: 'Nachricht, aber ohne klaren Namen: Sepp zeigt die Kontakte zum Antippen', nachricht: 'Nachricht schreiben', lesen: 'Gespräch zeigen', nachrichten: 'neue Nachricht zeigen', kontakte: 'Kontakte zeigen', notruf: 'Notrufnummer, dafür braucht es ein Telefon' };
  function alleFunde(n) { return n.kids.reduce(function (a, k) { return k.re ? a : a.concat(k.fn === 'finde' ? [k] : alleFunde(k)); }, []); }
  /** bekannt: erster Durchgang, nur Namen aus den Kontakten. */
  function person(f, bekannt) {
    var log = flat(f), regeln = [], r = f.ret, zuletzt = null;
    Object.keys(GRUPPEN).forEach(function (g) {
      var l = log.filter(function (x) { return GRUPPE[x.re] && GRUPPE[x.re].gruppe === g; }), h = l.filter(function (x) { return x.hit; }).pop();
      if (l.length) regeln.push({ name: g, hit: h ? h.hit : '', veto: g === 'VETO' });
      if (h && g !== 'VETO') zuletzt = h;
    });
    var fund = alleFunde(f).pop();
    if (fund) regeln.push({ name: 'NAME', hit: fund.ret ? fund.ret.gesagt : '' });
    var o = { ev: zuletzt ? [ev(zuletzt)] : [], regeln: regeln };
    if (r) o.note = TUN[r.kind] + (r.name ? r.unsicher ? '. „' + r.gesagt + '“ klingt wie ' + r.name + ' aus den Kontakten.' : '. ' + r.name + ' steht in den Kontakten.' : r.liste ? '. „' + r.gesagt + '“ passt zu mehreren Kontakten.' : r.gesagt ? '. „' + r.gesagt + '“ steht nicht in den Kontakten.' : '.');
    else o.note = !zuletzt ? 'Kein Satzmuster für Anruf oder Nachricht.' : bekannt ? 'Das Muster passt, aber der Name steht nicht in den Kontakten. Zuerst sind Wetter, Uhrzeit und Datum dran.' : 'Das Muster passt, aber es ist kein Auftrag oder es fehlt eine Person.';
    return o;
  }

  /** __leise() in app.js: Ein undeutliches "Sepp" zählt nur mit klarem Wunsch. */
  function leise(heard) {
    var w = window.seppLeise(heard); if (!w) return null;
    Intent.setBrowsing(false);
    var r = Intent.interpret(w.rest);
    if (w.fern) return r.kind === 'anruf' && r.name && !r.unsicher ? w : null;
    if (!new RegExp(S.klar).test(w.rest) && !window.SeppPersonen.finde(w.rest.split(' '))) return null;
    return new RegExp(S.klareArten).test(r.kind) ? w : null;
  }

  // ---------- Der Lauf ----------
  /** o: { seite, wecken, eng, bef } */
  function lauf(typed, o) {
    var heard = hear(typed), w = window.seppWecken(heard), out = { heard: heard, wake: w, gates: [], slots: [], tree: null, r: null };
    if (!heard) { out.r = { kind: 'leer' }; return out; }
    if (!w && o.wecken) { w = leise(heard); if (!w) { out.r = { kind: 'still' }; return out; } out.wake = w; }
    var text = out.text = w ? w.rest : heard;
    if (!text) { out.r = { kind: 'warten' }; return out; }
    // command() in app.js fragt zuerst nach einem Notfall
    out.notfall = window.notfall(text);
    if (out.notfall) { out.r = { kind: 'notfall' }; return out; }
    var eng = out.eng = hear(o.eng || ''), bef = out.bef = hear(o.bef || ''), now = new Date();
    Intent.setBrowsing(!!o.seite);
    var root = window.seppSpur(function () { return Intent.interpretBoth(text, eng, now, bef); });
    var both = out.tree = root.kids[0], main = frames(both, 'interpret')[0], r = out.r = both.ret;
    if (w && w.leise && r.kind === 'anruf') r.unsicher = true; // vorsichtig() in app.js
    out.nachhoeren = window.SeppPersonen.unklar(both.ret, text);
    var a = out.free = main.ret, cl = frames(main, 'clean')[0], log = flat(root);
    out.stats = { tests: log.length, hits: log.filter(function (l) { return l.hit !== null; }).length, calls: count(root) };

    // Normalisierung
    var lead = main.kids.filter(function (k) { return k.re && rule(k.re).name === 'LEAD'; })[0], wf = frames(main, 'isWeather')[0];
    out.norm = { raw: cl.ret, t: wf ? wf.args[0] : a.kind === 'none' ? '' : cl.ret.replace(I.LEAD, '').replace(/(\s+(sepp|bitte|danke))+$/, ''), fixes: cl.kids.filter(function (k) { return k.re && k.hit && rule(k.re).name === 'FIX'; }).map(ev),
      swap: heard !== cl.ret, lead: lead && lead.hit };

    // Klassifikatoren in der Reihenfolge von interpret()
    var place = frames(main, 'findPlace')[0], dayF = frames(main, 'dayOf')[0], topic = frames(main, 'topicOf')[0];
    function gate(id, cls, fn, f, ok, why) { out.gates.push({ id: id, cls: cls, fn: fn, line: f && f.re ? rule(f.re).line : fnLine(fn), state: !f ? 'skip' : ok ? 'match' : why.na ? 'na' : 'reject', ev: why.ev || [], note: f ? why.note : '', veto: why.veto, regeln: why.regeln }); }
    function inline(src) { return main.kids.filter(function (k) { return k.re === src; })[0]; }
    var tf = inline(S.zeit), df = inline(S.datum), bf = frames(main, 'browserAction')[0], gf = frames(main, 'isSchnapsen')[0], sf = frames(main, 'webRequest')[0];
    var pf = frames(main, 'kontaktRequest');
    gate('person', 'CONTACT', 'kontaktRequest', pf[0], pf[0] && pf[0].ret, pf[0] ? person(pf[0], true) : {});
    gate('weather', 'WEATHER', 'isWeather', wf, wf && wf.ret, wf ? weather(wf) : {});
    gate('time', 'TIME', 'interpret', tf, tf && tf.hit, tf ? { ev: tf.hit ? [ev(tf)] : [], note: tf.hit ? 'Direktes Muster.' : 'Muster passt nicht.' } : {});
    gate('date', 'DATE', 'interpret', df, df && df.hit, df ? { ev: df.hit ? [ev(df)] : [], note: df.hit ? 'Direktes Muster.' : 'Muster passt nicht.' } : {});
    gate('fremd', 'CONTACT_NEW', 'kontaktRequest', pf[1], pf[1] && pf[1].ret, pf[1] ? person(pf[1], false) : {});
    var bl = bf && bf.ret && lastHit(flat(bf), ['NAV', 'NAV_ASR', 'NAV_KEY']);
    gate('browser', 'BROWSER_NAV', 'browserAction', bf, bf && bf.ret, bf ? { na: !o.seite, ev: bl ? [ev(bl)] : [], note: !o.seite ? 'browsing = false, Klassifikator inaktiv.' : bf.ret ? 'action = ' + bf.ret : 'Kein Befehl für die offene Seite.' } : {});
    gate('schnapsen', 'GAME', 'isSchnapsen', gf, gf && gf.ret, gf ? game(gf) : {});
    gate('web', 'WEB', 'webRequest', sf, sf && sf.ret, sf ? web(sf) : {});
    out.gates.push({ id: 'unknown', cls: 'FALLBACK', fn: 'interpret', line: 0, state: a.kind === 'unknown' ? 'match' : 'skip', ev: [], note: a.kind === 'unknown' ? 'Kein Klassifikator hat zugesagt.' : '' });
    var win = out.gates.filter(function (g) { return g.state === 'match'; })[0];
    out.path = win ? /^(person|fremd)$/.test(win.id) ? a.kind : { weather: a.kind === 'past' ? 'past' : 'weather' }[win.id] || win.id : 'none';

    // Slots
    if (place && place.ret) {
      var g = window.ortsAnfrage({ place: place.ret.name });
      out.slots.push({ k: 'place', v: place.ret.name, note: (g.guess ? 'Kölner Phonetik ' + P.koeln(place.ret.name) + ' ~ ' + P.koeln(g.guess.name) + ' (' + g.guess.name + '), Score ' + g.guess.score.toFixed(2) : 'Kein Klangtreffer in ' + window.SEPP_PLACES.length + ' Orten') + '. Geocoder-Reihenfolge: ' + g.query.split('\u0001').map(cap).filter(function (x, i, l) { return l.indexOf(x) === i; }).join(', ') });
    } else if (dayF) out.slots.push({ k: 'place', v: 'null', note: 'Kein Ortsname, Standort des Tablets.' });
    if (dayF) { var dl = lateHit(flat(dayF)); out.slots.push({ k: 'day', v: String(r.kind === 'weather' ? r.day : dayF.ret), ev: dl ? ev(dl) : null, note: day(r.kind === 'weather' ? r.day : dayF.ret) + (dl ? '' : /(^| )(heute|jetzt|gerade|momentan)( |$)/.test(dayF.args[0]) ? '' : ', Standardwert') }); }
    if (topic) { var tl = topic.ret === 'general' ? null : lastHit(flat(topic)); out.slots.push({ k: 'topic', v: topic.ret, ev: tl ? ev(tl) : null, note: tl ? 'Steuert den Hinweistext.' : 'Kein eigenes Thema.' }); }
    if (a.kind === 'past') out.slots.push({ k: 'past', v: 'true', note: 'Vergangenes Wetter, wird abgelehnt.' });
    if (a.gesagt) out.slots.push({ k: 'contact', v: a.name || a.gesagt, note: !a.name ? 'Nicht in den Kontakten.' : a.unsicher ? 'Klingt nur ähnlich.' : '' });
    if (a.kind === 'browser') out.slots.push({ k: 'action', v: a.action });
    if (a.kind === 'web') { out.slots.push({ k: 'query', v: a.query }); out.slots.push({ k: 'url', v: a.url || 'null', note: a.url ? '' : 'Websuche nötig.' }); }

    // Zusammenführung der drei Hypothesen
    if (eng || bef) {
      var same = JSON.stringify(a) === JSON.stringify(r), ve = frames(both, 'vetoed')[0];
      out.fusion = { who: r.cmdGrammar ? 'COMMAND' : r.narrow ? 'WEATHER' : 'FREE', same: same,
        note: r.cmdGrammar ? 'FREE ergab nichts, COMMAND klingt gleich und wird übernommen.' : r.narrow ? 'FREE ergab nichts, WEATHER klingt gleich und wird übernommen.'
          : !same ? 'FREE bleibt, der Tag kommt aus WEATHER.' : ve && ve.ret ? 'FREE bleibt, WEATHER wurde per vetoed() verworfen.' : 'FREE bleibt, die anderen ändern nichts.' };
    }
    return out;
  }

  // ---------- Satzmodell ----------
  var ZU = []; window.THEMEN.forEach(function (t, i) { t.saetze.concat(window.MEHR_SAETZE[t.name] || []).forEach(function (s) { ZU.push({ thema: i, satz: s }); }); });
  /** werte: Ähnlichkeit zu jedem Beispielsatz oder null. Ob gefragt wird und was zählt, entscheidet satz.js. */
  function satz(e, werte) {
    var o = { r: e.r }, S2 = window.SeppSatz;
    if (e.text === undefined || !e.text || e.notfall) return o;
    o.gefragt = S2.fragen(e.r, e.text);
    o.frage = S2.fuersModell(e.text);
    if (!o.gefragt || !werte) return o;
    var nr = werte.indexOf(Math.max.apply(null, werte));
    o.wert = werte[nr]; o.satz = ZU[nr].satz; o.thema = ZU[nr].thema;
    o.themen = window.THEMEN.map(function (t, i) { return Math.max.apply(null, werte.filter(function (w, k) { return ZU[k].thema === i; })); });
    o.grenze = S.grenzen.filter(function (g) { return S2.waehle(e.r, e.text, { satz: window.THEMEN[o.thema].aktion ? nr : 0, wert: g }); })[0];
    // Reicht kein Wert, greift die Anruf-Regel in waehle()
    o.anruf = o.grenze === undefined;
    var a = S2.waehle(e.r, e.text, { satz: nr, wert: o.wert });
    if (a && a.befehl) o.r = a.befehl;
    else if (a && a.frage && a.frage.kind) o.r = a.frage;
    else if (a) o.r = { kind: a.frage ? 'frage' : 'satz', thema: a.name, answer: a.antwort, frage: a.frage };
    return o;
  }

  /** Was am Ende aufgerufen wird. Entspricht command() in app.js. */
  function ende(r, o) {
    var back = o.seite ? 'toBrowser()' : 'toIdle()', sec = function (n) { return String(n).replace('.', ',') + ' s'; };
    var show = 'showResult("' + (r.answer || '') + '")', then = 'Text steht ' + sec(S.antwort) + ', dann ' + back + '.';
    var kto = function (cls, was, dann) { return { cls: cls, was: was, call: 'SeppKonto.befehl(r)', then: 'toIdle(), dann öffnet konto.js den Schirm. ' + dann }; };
    switch (r.kind) {
      case 'leer': return { cls: 'NO_INPUT', was: 'Wartet auf eine Eingabe', call: '', then: '' };
      case 'still': return { cls: 'NO_WAKE', was: 'Sepp bleibt still', call: '', then: 'mode = IDLE. Ohne Weckwort in den ersten drei Tokens wird der Satz verworfen.' };
      case 'warten': return { cls: 'LISTENING', was: 'Sepp hört auf den Wunsch', call: 'enterCommand()', then: 'Nach ' + S.warten + ' s Stille kommt „Ich habe nichts verstanden.“' };
      case 'none': return { cls: 'EMPTY', was: 'Sepp hat nichts verstanden', call: 'nothing()', then: 'Text steht ' + sec(S.nichts) + ', dann ' + back + '.' };
      case 'notfall': return { cls: 'EMERGENCY', was: 'Sepp sagt: ' + window.SeppSatz.NOTFALL.antwort, call: 'showResult("' + window.SeppSatz.NOTFALL.antwort + '")', then: 'Text steht ' + sec(S.notfall) + ', dann ' + back + '.' };
      case 'satz': var ms = r.thema === window.SeppSatz.NOTFALL.name ? S.notfall : Math.max(S.antwort, (S.lesen[0] + r.answer.length * S.lesen[1]) / 1000);
        return { cls: 'SENTENCE', was: 'Sepp sagt: ' + r.answer, call: show, then: 'Text steht ' + sec(Math.round(ms * 10) / 10) + ', dann ' + back + '.' };
      case 'frage': return { cls: 'QUESTION', was: 'Sepp fragt: ' + r.answer, call: 'ask(…)', then: 'Sepp zeigt Ja und Nein und hört ' + sec(S.frage) + ' auf die Antwort, auch ohne „Sepp“.' };
      case 'weather': var q = window.ortsAnfrage(r).query;
        return { cls: 'WEATHER', was: 'Sepp zeigt das Wetter für ' + day(r.day) + (r.place ? ' in ' + cap(q.split('\u0001')[0]) : ''), call: 'AndroidBridge.weather(id, "' + q.replace('\u0001', '\\u0001') + '")',
          then: 'Geocoder, MET Locationforecast 2.0, SeppWeather.build(). Anzeige ' + sec(S.wetter) + ', dann ' + back + '.' };
      case 'past': return { cls: 'WEATHER_PAST', was: 'Sepp kennt nur kommendes Wetter', call: show, then: then };
      case 'time': return { cls: 'TIME', was: 'Sepp zeigt die Uhrzeit', call: show, then: then };
      case 'date': return { cls: 'DATE', was: 'Sepp zeigt das Datum', call: show, then: then };
      case 'browser': return { cls: 'BROWSER_NAV', was: { next: 'Sepp zeigt den nächsten Treffer', prev: 'Sepp zeigt den vorigen Treffer', down: 'Sepp blättert nach unten', up: 'Sepp blättert nach oben', close: 'Sepp schließt die Website' }[r.action], call: 'AndroidBridge.browser("' + r.action + '")', then: r.action === 'close' ? 'Danach toIdle().' : 'Die Seite bleibt offen.' };
      case 'schnapsen': return { cls: 'GAME', was: 'Sepp startet Schnapsen', call: 'AndroidBridge.schnapsen()', then: 'Startet die SchnapsenActivity. Das Mikrofon wird in onPause() freigegeben.' };
      case 'web': return { cls: r.url ? 'WEB_OPEN' : 'WEB_SEARCH', was: r.url ? 'Sepp öffnet ' + host(r.url) : 'Sepp sucht nach „' + r.query + '“', call: 'AndroidBridge.browse("' + r.query + '", "' + (r.url || '') + '")', then: r.url ? 'Lädt die Adresse direkt, nur über https.' : 'DuckDuckGo HTML, Region AT, im unsichtbaren WebView. Treffer 1 wird geöffnet.' };
      case 'anruf':
        if (!r.name) return kto('CONTACT_NEW', 'Sepp sagt: ' + cap(r.gesagt) + ' ist nicht bei deinen Kontakten.', 'Von dort geht es zu den Kontakten.');
        if (r.unsicher) return { cls: 'QUESTION', was: 'Sepp fragt: Soll ich ' + r.name + ' anrufen?', call: 'ask(…)', then: 'Sepp zeigt Ja und Nein und hört ' + sec(S.frage) + ' auf die Antwort, auch ohne „Sepp“.' };
        return kto('CALL', 'Sepp ruft ' + r.name + ' an', 'Der Anruf geht verschlüsselt über das Internet zu Sepp Care am anderen Gerät.');
      case 'nachricht': return r.name ? kto('MESSAGE', 'Sepp nimmt eine Nachricht an ' + r.name + ' auf', 'Abgeschickt wird erst mit dem Knopf Senden.') : kto('CONTACT_NEW', 'Sepp sagt: ' + cap(r.gesagt) + ' ist nicht bei deinen Kontakten.', 'Von dort geht es zu den Kontakten.');
      case 'lesen': return kto('MESSAGE', 'Sepp zeigt das Gespräch mit ' + r.name, 'Gesprochene Nachrichten lassen sich dort anhören.');
      case 'anrufwahl': return kto('CHOOSE', 'Sepp fragt: ' + (r.gesagt && (r.liste || window.SeppPersonen.istRolle(r.gesagt)) ? 'Wen meinst du mit „' + cap(r.gesagt) + '“?' : 'Wen möchtest du anrufen?'), 'Ein Tipp auf das Bild ruft sofort an. Den Namen kann man auch sagen.');
      case 'nachrichtwahl': return kto('CHOOSE', 'Sepp fragt: ' + (r.gesagt && (r.liste || window.SeppPersonen.istRolle(r.gesagt)) ? 'Wen meinst du mit „' + cap(r.gesagt) + '“?' : 'Wem möchtest du schreiben?'), 'Ein Tipp auf das Bild startet die Aufnahme. Den Namen kann man auch sagen.');
      case 'nachrichten': return kto('MESSAGE', 'Sepp zeigt die neueste ungelesene Nachricht', 'Ist nichts ungelesen, sagt Sepp: Du hast nichts Neues.');
      case 'kontakte': return kto('CONTACT', 'Sepp zeigt die Kontakte', '');
      case 'notruf': return { cls: 'EMERGENCY', was: 'Sepp sagt: ' + r.answer, call: show, then: then };
      default: return { cls: 'FALLBACK', was: 'Sepp kann das noch nicht', call: show, then: then };
    }
  }

  // ---------- Token-Matrix: welche Regelmenge kennt welches Wort ----------
  var ROWS = [
    ['CORE', 'w'], ['STRONG', 'w'], ['WEAK', 'w'], ['CONTEXT', 'w'], ['IDIOM', 'w', 1], ['MEDIA', 'w', 1], ['INDOOR', 'w', 1], ['BODY', 'w', 1], ['STATEMENT_START', 'w', 1],
    ['TIME', 'w'], ['DATE', 'w'], ['GAME', 'c'], ['GAME_ASR', 'c'], ['GAME_VETO', 'c', 1], ['OPEN', 'c'], ['SEARCH', 'c'], ['QUESTION', 'c'], ['PERSONAL', 'c', 1], ['PRIVATE_Q', 'c', 1], ['HOUSE', 'c', 1]
  ];
  function matrix(e) {
    var raw = e.norm.raw, tok = raw.split(' '), seen = {};
    flat(e.tree).forEach(function (l) { seen[l.re] = true; });
    var input = { w: raw.replace(I.LEAD, ''), c: I.cmdCore(raw) };
    return { tok: tok, codes: tok.map(function (t) { return P.koeln(t); }), rows: ROWS.map(function (d) {
      var src = d[0] === 'TIME' ? S.zeit : d[0] === 'DATE' ? S.datum : I[d[0]] instanceof RegExp ? I[d[0]].source : I.rx(I[d[0]]).source;
      var s = input[d[1]], off = Math.max(0, (' ' + raw + ' ').indexOf(' ' + s + ' ')), hits = {}, m, g = new RegExp(src, 'g'), guard = 0;
      while (s && (m = g.exec(s)) && guard++ < 40) {
        var end = m.index + m[0].length;
        if ((d[0] === 'SEARCH' || d[0] === 'OPEN' || d[0] === 'QUESTION') && m[d[0] === 'QUESTION' ? 2 : 1]) end = m.index + m[0].indexOf(m[d[0] === 'QUESTION' ? 2 : 1]);
        var p = 0; raw.split(' ').forEach(function (t, i) { if (p < off + end && p + t.length > off + m.index) hits[i] = true; p += t.length + 1; });
        if (g.lastIndex === m.index) g.lastIndex++;
      }
      return { name: d[0], veto: !!d[2], hits: hits, seen: !!seen[src] };
    }) };
  }

  window.seppWeg = { lauf: lauf, satz: satz, ende: ende, matrix: matrix, hear: hear, rule: rule, fnLine: fnLine, setCode: function (t) { code = t; places = {}; } };
})();
