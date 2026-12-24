// Einsprechen: Mikrofon, Sprachmodell laden, Meldungen von hoeren.js. Ruft am Ende seppMikrofon.fertig(hypothesen).
(function () {
  'use strict';
  var S = window.SEPP, $ = function (id) { return document.getElementById(id); }, satz = $('satz');
  var worker = null, live = null, log = [], status = '';
  function info(t, bad) { $('pegel').textContent = t; $('pegel').className = bad ? 'fehler' : ''; }
  function stop(t, bad) {
    if (live) { live.stream.getTracks().forEach(function (x) { x.stop(); }); live.ctx.close(); live = null; }
    if (worker && worker.ready) worker.postMessage({ stop: true });
    $('mikro').textContent = 'Einsprechen'; $('mikro').disabled = false; info(t || '', bad);
  }
  async function load() {
    if (worker) return worker;
    var sum = 0, parts = await Promise.all(S.modellDateien.map(async function (u) {
      var r = await fetch(u); if (!r.ok) throw new Error('Sprachmodell nicht erreichbar');
      var rd = r.body.getReader(), list = [], c;
      while (!(c = await rd.read()).done) { list.push(c.value); sum += c.value.length; info('Lade Sprachmodell, ' + (sum / 1e6).toFixed(0) + ' von 46 MB (nur beim ersten Mal)'); }
      return new Blob(list);
    }));
    info('Starte Vosk');
    var g = await Promise.all(['grammar-words', 'cmd-grammar'].map(function (f) { return fetch('app/' + f + '.json').then(function (r) { return r.text(); }); }));
    var w = new Worker('hoeren.js');
    await new Promise(function (ok, no) {
      w.onmessage = function (e) { if (e.data.typ === 'bereit') ok(); else if (e.data.typ === 'fehler') no(new Error(e.data.text)); };
      w.onerror = function (e) { no(new Error(e.message || 'Worker startet nicht')); };
      w.postMessage({ modell: parts, narrow: g[0], cmd: g[1] });
    });
    w.ready = true; w.onmessage = heard; w.onerror = null;
    return (worker = w);
  }
  function at(m) { return '[' + m.t.toFixed(1).replace('.', ',') + ' s] '; }
  function heard(e) {
    var m = e.data;
    if (m.typ === 'fehler') return stop('Vosk meldet: ' + m.text, true);
    if (!live) return;
    if (m.typ === 'level') { var n = Math.round(m.wert * 24); return info(status + ' ' + '|'.repeat(n) + '.'.repeat(24 - n)); }
    if (m.typ === 'partial') satz.value = m.text;
    if (m.typ === 'wake') log.push(at(m) + 'Weckwort „' + m.wort + '“');
    if (m.typ === 'command') status = 'Sepp hört zu';
    if (m.typ === 'nurSepp') log.push(at(m) + 'nur „' + m.wort + '“, wartet weiter');
    if (m.typ === 'verworfen') log.push(at(m) + 'ohne Weckwort verworfen: ' + m.text);
    if (m.typ === 'leise') {
      log.push(at(m) + 'undeutliches „Sepp“: ' + m.text);
      if (window.seppWeg.lauf(m.text, { wecken: true }).r.kind !== 'still') { satz.value = m.text; stop(''); fertig({ free: m.free, narrow: [], cmd: [], log: log }); }
    }
    if (m.typ === 'zeitAus') stop('Keine Sprache in ' + S.warten + ' s. Sepp zeigt „Ich habe nichts verstanden.“', true);
    if (m.typ === 'fertig') {
      satz.value = m.free.map(function (w) { return w.word; }).join(' ');
      stop('');
      fertig({ free: m.free, narrow: m.narrow, cmd: m.cmd, log: log });
    }
  }
  $('mikro').addEventListener('click', async function () {
    if (live) { stop(''); return; }
    var b = $('mikro'), stream, ctx; b.disabled = true;
    try {
      if (!navigator.mediaDevices || !window.AudioWorkletNode) throw { name: 'NotAllowedError' };
      info('Fragt nach dem Mikrofon');
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      ctx = new AudioContext(); await load(); await ctx.audioWorklet.addModule('mikro.js'); await ctx.resume();
      var node = new AudioWorkletNode(ctx, 'mikro', { numberOfOutputs: 0 });
      ctx.createMediaStreamSource(stream).connect(node);
      live = { stream: stream, ctx: ctx }; log = []; satz.value = ''; window.seppMikrofon.beginn();
      status = 'Wartet auf „Sepp“';
      worker.postMessage({ start: $('wecken').checked ? 'IDLE' : 'COMMAND' });
      node.port.onmessage = function (e) { if (live) worker.postMessage({ pcm: e.data, rate: ctx.sampleRate }, [e.data.buffer]); };
      b.disabled = false; b.textContent = 'Stopp';
    } catch (x) {
      if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); if (ctx) ctx.close();
      stop(x.name === 'NotAllowedError' ? 'Kein Zugriff auf das Mikrofon. Erlaube es in den Einstellungen des Browsers für diese Seite.' : x.name === 'NotFoundError' ? 'Kein Mikrofon gefunden.' : 'Einsprechen geht hier nicht: ' + (x.message || x), true);
    }
  });
  function fertig(h) { window.seppMikrofon.fertig(h); }
  window.seppMikrofon = { stop: stop, an: function () { return !!live; }, beginn: function () {}, fertig: function () {} };
})();
