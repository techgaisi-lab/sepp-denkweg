// Worker: lädt das Satzmodell und vergleicht Sätze, damit die Karte daneben bedienbar bleibt.
import { rechner } from './satz-rechner.js';
let rechne, reihe = Promise.resolve();
async function lies(antwort, soll, melden) {
  const alles = new Uint8Array(soll), leser = antwort.body.getReader(); let n = 0;
  try {
    for (let s; !(s = await leser.read()).done;) { if (n + s.value.length > soll) throw new Error('Datei zu groß'); alles.set(s.value, n); n += s.value.length; melden(s.value.length); }
    if (n !== soll) throw new Error('Datei unvollständig');
  } catch (e) { melden(-n); throw e; }
  return alles;
}
async function hole(d, lager, melden) {
  if (lager) try { const da = await lager.match(d.pfad); if (da) return await lies(da, d.bytes, melden); } catch { await lager.delete(d.pfad); }
  for (let v = 1; ; v++) {
    try {
      const a = await fetch(d.pfad); if (!a.ok) throw new Error('Status ' + a.status);
      const b = await lies(a, d.bytes, melden);
      if (lager) await lager.put(d.pfad, new Response(b)).catch(() => {});
      return b;
    } catch (e) { if (v === 4) throw new Error(d.pfad.split('/').pop() + ': ' + (e.message || e)); await new Promise((ok) => setTimeout(ok, 1000 * v)); }
  }
}
async function start(plan) {
  const lager = await caches.open(plan.lager).catch(() => null), alle = plan.dateien.reduce((s, d) => s + d.bytes, 0); let da = 0;
  const melden = (n) => postMessage({ typ: 'stand', da: da += n, alle });
  const teil = {}, gewichte = new Uint8Array(plan.dateien.reduce((s, d) => s + (d.ab === undefined ? 0 : d.bytes), 0));
  for (const d of plan.dateien) { const b = await hole(d, lager, melden); if (d.ab === undefined) teil[d.name] = b; else gewichte.set(b, d.ab); }
  postMessage({ typ: 'startet' });
  rechne = await rechner({ ...teil, gewichte });
  await rechne('hallo');
  postMessage({ typ: 'bereit' });
}
onmessage = ({ data }) => {
  reihe = reihe.then(async () => {
    if (data.plan) return start(data.plan);
    if (rechne) postMessage({ typ: 'werte', nr: data.nr, werte: await rechne(data.satz) });
  }).catch((e) => postMessage({ typ: 'fehler', text: String(e.message || e) }));
};
