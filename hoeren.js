// Läuft als Worker. Überträgt VoiceEngine.loop() und die Betriebsarten aus MainActivity nach JavaScript.
// Erkenner, Modell, Wortlisten, Ringpuffer und Satzende sind wie in der App.
importScripts('daten-worker.js', 'wecken.js', 'vosk/vosk-wasm.js');
var RATE = 16000, RING = RATE * 3, V, model, rec, narrow, cmd, addr = 0, size = 0;
var ring = new Int16Array(RING), ringPos = 0, ringFull = false;
var narrowText = [], cmdText = [], commandMode = false, prime = false, last = '', mode = 'STOP', t0 = 0, samples = 0;

function say(m) { m.t = samples / RATE; postMessage(m); }
function accept(r, pcm) {
  var n = pcm.length, bytes = n * 4;
  if (size < bytes) { if (addr) V._free(addr); addr = V._malloc(bytes); size = bytes; }
  var f = new Float32Array(n); for (var i = 0; i < n; i++) f[i] = pcm[i];
  V.HEAPF32.set(f, addr / 4);
  return r.AcceptWaveform(addr, n);
}
function words(json) { var o = JSON.parse(json); return o.result || (o.text ? o.text.split(' ').map(function (w) { return { word: w }; }) : []); }
function text(w) { return w.map(function (x) { return x.word; }).join(' '); }
function add(list, json) { words(json).forEach(function (w) { list.push(w); }); }
function reset() { [rec, narrow, cmd].forEach(function (r) { r.FinalResult(); }); narrowText = []; cmdText = []; last = ''; }
function enter() { if (mode === 'COMMAND') return; mode = 'COMMAND'; if (!commandMode) prime = true; commandMode = true; say({ typ: 'command' }); }

function chunk(buf) {
  var n = buf.length, i;
  samples += n;
  for (i = 0; i < n; i++) { ring[ringPos] = buf[i]; ringPos = (ringPos + 1) % RING; }
  if (ringPos < n) ringFull = true;
  if (commandMode) {
    var pcm = buf;
    if (prime) {
      prime = false; narrowText = []; cmdText = [];
      var len = ringFull ? RING : ringPos, start = ringFull ? ringPos : 0;
      pcm = new Int16Array(len); for (i = 0; i < len; i++) pcm[i] = ring[(start + i) % RING];
      narrow.FinalResult(); cmd.FinalResult();
      say({ typ: 'prime', sek: len / RATE });
    }
    if (accept(narrow, pcm)) add(narrowText, narrow.Result());
    if (accept(cmd, pcm)) add(cmdText, cmd.Result());
  }
  var sum = 0; for (i = 0; i < n; i++) sum += buf[i] * buf[i];
  say({ typ: 'level', wert: Math.max(0, Math.min(1, (20 * Math.log10(Math.sqrt(sum / n) + 1) - 30) / 40)) });

  if (accept(rec, buf)) {
    var free = words(rec.Result()), nt = [], ct = [];
    last = '';
    if (commandMode) {
      add(narrowText, narrow.FinalResult()); nt = narrowText; narrowText = [];
      add(cmdText, cmd.FinalResult()); ct = cmdText; cmdText = [];
    }
    if (free.length) result(free, nt, ct);
  } else {
    var p = JSON.parse(rec.PartialResult()).partial || '';
    if (p && p !== last) { last = p; partial(p); }
  }
}
// MainActivity.onPartial
function partial(p) {
  var w = seppWecken(p);
  if (mode === 'IDLE') { say({ typ: 'partial', text: p }); if (!w) return; say({ typ: 'wake', wort: w.word }); enter(); }
  else if (mode === 'COMMAND') { say({ typ: 'partial', text: p }); t0 = samples; }
}
// MainActivity.onResult
function result(free, nt, ct) {
  var p = text(free), w = seppWecken(p);
  // Undeutliches "Sepp": Die Karte prüft den Satz und beendet das Zuhören, wenn er zählt
  if (mode === 'IDLE' && !w) { say({ typ: seppLeise(p) ? 'leise' : 'verworfen', text: p, free: free }); return; }
  if (mode === 'IDLE') enter();
  if (w && !w.rest) { t0 = samples; say({ typ: 'nurSepp', wort: w.word }); return; }
  mode = 'STOP'; commandMode = false;
  say({ typ: 'fertig', free: free, narrow: nt, cmd: ct });
}

// ZIP lesen: Verzeichnis am Dateiende, danach jede Datei entpacken und ins Dateisystem von Vosk legen
async function unzip(blob, dir) {
  var v = new DataView(await blob.arrayBuffer()), end = v.byteLength - 22, p, n;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Sprachmodell ist unvollständig');
  for (n = v.getUint16(end + 10, true), p = v.getUint32(end + 16, true); n--;) {
    var len = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    var name = new TextDecoder().decode(new Uint8Array(v.buffer, p + 46, nl));
    at += 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    var s = blob.slice(at, at + len).stream();
    if (v.getUint16(p + 10, true) === 8) s = s.pipeThrough(new DecompressionStream('deflate-raw'));
    var path = dir + name, up = '';
    path.split('/').slice(1, -1).forEach(function (d) { up += '/' + d; if (!V.FS.analyzePath(up).exists) V.FS.mkdir(up); });
    V.FS.writeFile(path, new Uint8Array(await new Response(s).arrayBuffer()));
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
}

onmessage = async function (e) {
  var m = e.data;
  try {
    if (m.modell) {
      V = await LoadVosk(); V.SetLogLevel(-1);
      for (var z = 0; z < m.modell.length; z++) await unzip(m.modell[z], '/vosk/de/');
      model = new V.Model('/vosk/de');
      rec = new V.Recognizer(model, RATE);
      narrow = new V.Recognizer(model, RATE, m.narrow);
      cmd = new V.Recognizer(model, RATE, m.cmd);
      [rec, narrow, cmd].forEach(function (r) { r.SetWords(true); });
      postMessage({ typ: 'bereit' });
    } else if (m.start) {
      reset(); samples = t0 = 0; ringPos = 0; ringFull = false; commandMode = false; prime = false; mode = 'IDLE';
      if (m.start === 'COMMAND') enter();
    } else if (m.stop) { mode = 'STOP'; commandMode = false; }
    else if (m.pcm && mode !== 'STOP') {
      // auf 16 kHz und 16 Bit bringen
      var k = m.rate / RATE, out = new Int16Array(Math.floor(m.pcm.length / k));
      for (var i = 0; i < out.length; i++) {
        var a = Math.floor(i * k), b = Math.max(a + 1, Math.floor((i + 1) * k)), s = 0;
        for (var j = a; j < b; j++) s += m.pcm[j];
        out[i] = Math.max(-32768, Math.min(32767, s / (b - a) * 32768));
      }
      chunk(out);
      if (mode === 'COMMAND' && (samples - t0) / RATE > self.SEPP.warten) { mode = 'STOP'; commandMode = false; say({ typ: 'zeitAus' }); }
    }
  } catch (x) { postMessage({ typ: 'fehler', text: String(x && x.message || x) }); }
};
