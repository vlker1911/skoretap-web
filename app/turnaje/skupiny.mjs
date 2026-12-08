// Každý s každým a skupiny — los, rozdělení do skupin a pořadí.
// rozhodnuti/058, krok 1. Napsáno znovu podle běžných sportovních postupů
// (kruhová metoda, rozdělení „hadem" podle nasazení).
//
// Tým = pevná dvojice (id jako text). Výsledek zápasu jsou sety jako ve
// Skoretapu: [[6,4],[3,6],[10,8]]; set nad 7 gemů je super tie-break.

/**
 * Každý s každým: kola, ve kterých hraje každý tým nejvýš jednou.
 * Lichý počet = v každém kole jeden tým stojí.
 *
 * @param {string[]} tymy
 * @returns {{ zapasy: { a: string, b: string }[], pauza: string[] }[]}
 */
export function kolaKazdySKazdym(tymy) {
  // e.kod = klíč přeložené hlášky stránky (X.ch); logika beze změny. (kontrola 13, 8. 12. 2026)
  if (!Array.isArray(tymy) || tymy.length < 2) throw Object.assign(new Error('Potřeba aspoň 2 týmy.'), { kod: 'malo_tymu' });
  if (new Set(tymy).size !== tymy.length) throw Object.assign(new Error('Tým je v seznamu dvakrát.'), { kod: 'dvakrat' });
  const t = tymy.length % 2 ? [...tymy, null] : tymy.slice();
  const n = t.length;
  const kola = [];
  let tocit = t.slice(1);
  for (let r = 0; r < n - 1; r++) {
    const rada = [t[0], ...tocit];
    const zapasy = [], pauza = [];
    for (let i = 0; i < n / 2; i++) {
      let a = rada[i], b = rada[n - 1 - i];
      if (a === null || b === null) { pauza.push(a ?? b); continue; }
      // Střídat, kdo je „doma", ať první tým není pořád vlevo.
      if (r % 2 === 1 && i === 0) [a, b] = [b, a];
      zapasy.push({ a, b });
    }
    kola.push({ zapasy, pauza });
    tocit = [tocit[tocit.length - 1], ...tocit.slice(0, -1)];
  }
  return kola;
}

/**
 * Rozdělení do skupin „hadem": nasazení 1, 2, 3, 4 jdou do skupin A, B, C, D,
 * nasazení 5–8 zpátky D, C, B, A. Silní se tak rozloží rovnoměrně.
 *
 * @param {string[]} tymy podle nasazení, první je nejsilnější
 * @param {number} pocetSkupin
 * @returns {string[][]}
 */
export function rozdelDoSkupin(tymy, pocetSkupin) {
  if (!(pocetSkupin >= 1) || tymy.length < pocetSkupin * 2) throw Object.assign(new Error('Do každé skupiny patří aspoň 2 týmy.'), { kod: 'malo_do_skupin' });
  const skupiny = Array.from({ length: pocetSkupin }, () => []);
  tymy.forEach((t, i) => {
    const vlna = Math.floor(i / pocetSkupin), pozice = i % pocetSkupin;
    skupiny[vlna % 2 === 0 ? pozice : pocetSkupin - 1 - pozice].push(t);
  });
  return skupiny;
}

/**
 * Je set super tie-break? Gemů víc než 7 (v běžném setu nejvýš 7:6) — a když
 * je známé celé skóre, musí to být rozhodující poslední set při vyrovnaných
 * setech. Set hraný „o dva" (9:7 v prvním setu) dřív vyšel jako super
 * tie-break a do rozdílu gemů se počítal jako 1:0. (kontrola 10, 7. 12. 2026)
 * @param {number[]} set
 * @param {number} [i] pořadí setu v zápase
 * @param {number[][]} [sety] všechny sety zápasu
 * @param {boolean} [stb] pravidla turnaje (`n.pocitani.stb`), když jsou
 *   známá: bez super tie-breaku žádný set super tie-break není a odhad se
 *   nepoužije — „o dva" 10:8 v rozhodujícím setu dřív vyšlo jako STB.
 *   (kontrola 14, 8. 12. 2026)
 */
export function jeSuperTieBreak(set, i, sety, stb) {
  if (stb === false) return false;
  if (Math.max(set[0], set[1]) <= 7) return false;
  if (!sety || i == null) return true;
  if (i !== sety.length - 1) return false;
  let a = 0, b = 0;
  for (const x of sety.slice(0, i)) { if (x[0] > x[1]) a++; else if (x[1] > x[0]) b++; }
  return a === b;
}

/**
 * Kdo vyhrál zápas podle setů: 0 = A, 1 = B, null = nedohráno / nerozhodně.
 * @param {number[][]} sety
 */
export function vitez(sety) {
  let a = 0, b = 0;
  for (const s of sety || []) { if (s[0] > s[1]) a++; else if (s[1] > s[0]) b++; }
  return a > b ? 0 : b > a ? 1 : null;
}

/**
 * Pořadí ve skupině. Kritéria v tomhle pořadí (výchozí, pořadatel může změnit):
 * 1. výhry, 2. vzájemný zápas (jen když jsou na stejném počtu výher dva),
 * 3. rozdíl setů, 4. rozdíl gemů (super tie-break = jeden gem), 5. nasazení.
 *
 * Ukončený zápas (skreč, nenastoupení) se počítá jako výhra soupeře; jeho
 * sety se do rozdílů nepočítají, jen výhra.
 *
 * Zápas na body (`body: [a, b]`, pořadatel zvolil počítání na body i pro
 * dvojice): vyhrává víc bodů, body se sčítají do `bodyPro` / `bodyProti`
 * a jejich rozdíl rozhoduje po setech a gemech. Remíza na body = odehraný
 * zápas bez výhry. Do 5. 12. 2026 se body nečetly vůbec a tabulka zůstala
 * prázdná (kontrola 5. 12. 2026).
 *
 * @param {string[]} tymy podle nasazení
 * @param {{ a: string, b: string, sety?: number[][], body?: [number, number], vitez?: 0|1 }[]} zapasy
 * @param {boolean} [stb] hraje se super tie-break místo rozhodujícího setu
 *   (`n.pocitani.stb`); bez něj se super tie-break odhaduje z gemů.
 */
export function poradiSkupiny(tymy, zapasy, stb) {
  const s = new Map(tymy.map((t, i) => [t, { tym: t, nasazeni: i, zapasy: 0, vyhry: 0, sety: 0, gemy: 0, bodyPro: 0, bodyProti: 0 }]));
  const naBody = (z) => z.vitez == null && Array.isArray(z.body) && z.body.length === 2;
  const vitezZapasu = (z) => z.vitez ?? (naBody(z) ? (z.body[0] > z.body[1] ? 0 : z.body[1] > z.body[0] ? 1 : null) : vitez(z.sety));
  const odehrane = zapasy.filter((z) => s.has(z.a) && s.has(z.b) && (z.vitez === 0 || z.vitez === 1 || naBody(z) || vitez(z.sety) !== null));
  for (const z of odehrane) {
    const v = vitezZapasu(z);
    const A = s.get(z.a), B = s.get(z.b);
    A.zapasy++; B.zapasy++;
    if (v === 0 || v === 1) (v === 0 ? A : B).vyhry++;
    if (naBody(z)) {
      A.bodyPro += z.body[0]; A.bodyProti += z.body[1];
      B.bodyPro += z.body[1]; B.bodyProti += z.body[0];
    } else if (z.vitez == null) {
      for (const [i, set] of z.sety.entries()) {
        const [ga, gb] = jeSuperTieBreak(set, i, z.sety, stb) ?(set[0] > set[1] ? [1, 0] : [0, 1]) : set;
        A.gemy += ga - gb; B.gemy += gb - ga;
        if (set[0] > set[1]) { A.sety++; B.sety--; } else if (set[1] > set[0]) { B.sety++; A.sety--; }
      }
    }
  }
  const vzajemny = (x, y) => {
    const z = odehrane.find((z) => (z.a === x && z.b === y) || (z.a === y && z.b === x));
    if (!z) return 0;
    const v = vitezZapasu(z);
    if (v !== 0 && v !== 1) return 0; // remíza na body nic nerozhodne
    const vyhralX = (z.a === x && v === 0) || (z.b === x && v === 1);
    return vyhralX ? -1 : 1;
  };
  const rozdilBodu = (r) => r.bodyPro - r.bodyProti;
  const tab = [...s.values()];
  tab.sort((p, q) => {
    if (q.vyhry !== p.vyhry) return q.vyhry - p.vyhry;
    const stejne = tab.filter((r) => r.vyhry === p.vyhry).length;
    if (stejne === 2) { const v = vzajemny(p.tym, q.tym); if (v) return v; }
    return q.sety - p.sety || q.gemy - p.gemy || rozdilBodu(q) - rozdilBodu(p) || p.nasazeni - q.nasazeni;
  });
  tab.forEach((r, i) => { r.misto = i + 1; });
  return tab;
}
