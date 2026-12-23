// Übertragung von SatzRechner.java und Zerleger.java. Läuft im Worker und beim Bauen in Node.
import * as ort from './satz/ort.js';
const VORSATZ = 'task: sentence similarity | query: ', LAENGE = 768, MAX_ZEICHEN = 200, KOPF = 16, PAAR = 16;

/** Zerlegt einen Satz in Wortteile (Byte-Pair-Encoding), Aufbau der Tabelle siehe Zerleger.java. */
export function zerleger(tabelle) {
  const b = new DataView(tabelle.buffer, tabelle.byteOffset, tabelle.byteLength), int = (o) => b.getInt32(o, true);
  if (new TextDecoder().decode(tabelle.subarray(0, 8)) !== 'SEPPWT01') throw new Error('Falsche Worttabelle');
  const zeichen = int(8), paare = int(12), abZeichen = KOPF + 1024, abPaare = abZeichen + zeichen * 8;
  if (tabelle.byteLength !== abPaare + paare * PAAR) throw new Error('Worttabelle unvollständig');
  const nummer = (cp) => {
    for (let lo = 0, hi = zeichen - 1; lo <= hi;) { const m = (lo + hi) >>> 1, v = int(abZeichen + m * 8); if (v === cp) return int(abZeichen + m * 8 + 4); if (v < cp) lo = m + 1; else hi = m - 1; }
    return -1;
  };
  const suche = (l, r) => {
    for (let lo = 0, hi = paare - 1; lo <= hi;) {
      const m = (lo + hi) >>> 1, o = abPaare + m * PAAR, d = int(o + 4) - l || int(o) - r;
      if (!d) return { rang: int(o + 8), neu: int(o + 12) };
      if (d < 0) lo = m + 1; else hi = m - 1;
    }
    return null;
  };
  return (satz) => {
    const id = [];
    for (const z of satz.replaceAll(' ', '\u2581')) { const n = nummer(z.codePointAt(0)); if (n >= 0) id.push(n); else for (const x of new TextEncoder().encode(z)) id.push(int(KOPF + x * 4)); }
    const p = id.map((x, i) => i + 1 < id.length ? suche(x, id[i + 1]) : null);
    for (;;) {
      let best = -1;
      for (let i = 0; i + 1 < id.length; i++) if (p[i] && (best < 0 || p[i].rang < p[best].rang)) best = i;
      if (best < 0) break;
      id.splice(best, 2, p[best].neu); p.splice(best, 1);
      for (let i = Math.max(0, best - 1); i <= best && i < id.length; i++) p[i] = i + 1 < id.length ? suche(id[i], id[i + 1]) : null;
    }
    return [2, ...id, 1];
  };
}

/** Liefert eine Funktion Satz -> Ähnlichkeit zu jedem Beispielsatz aus themen.js. */
export async function rechner({ graph, gewichte, woerter, beispiele, wasm }) {
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = wasm;
  const zerlege = zerleger(woerter), zahlen = new Float32Array(beispiele.slice().buffer);
  const s = await ort.InferenceSession.create(graph, { executionProviders: ['wasm'], externalData: [{ path: 'model_q4.onnx_data', data: gewichte }] });
  const leer = () => new ort.Tensor('float32', new Float32Array(0), [0, 512]);
  return async (satz) => {
    const ids = zerlege(VORSATZ + satz.slice(0, MAX_ZEICHEN)), n = ids.length;
    const r = await s.run({
      input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, n]), attention_mask: new ort.Tensor('int64', new BigInt64Array(n).fill(1n), [1, n]),
      image_features: leer(), video_features: leer(), audio_features: leer()
    }, ['sentence_embedding']), q = r.sentence_embedding.data, werte = [];
    for (let a = 0; a < zahlen.length; a += LAENGE) { let w = 0; for (let k = 0; k < LAENGE; k++) w += q[k] * zahlen[a + k]; werte.push(w); }
    return werte;
  };
}
