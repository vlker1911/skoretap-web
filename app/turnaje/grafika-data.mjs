// Grafika turnaje — data ze skutečného turnaje (rozhodnuti/061, krok 2).
//
// Vstup je tvar, který vrací server (tur_verejny) a který si drží stránka
// pořadatele: { nazev, misto, nastaveni, zapasy }. Výstup jsou data pro
// šablony v grafika.mjs. Počítá se mozkem turnajů (turnaj.mjs) — pořadí,
// pavouk a místa jsou tatáž jako na stránce výsledků.

import * as T from './turnaj.mjs';

/** Texty, které převod potřebuje (stránka je posílá ve svém jazyce). */
export const TEXTY_CS = {
  poradi: 'POŘADÍ', skupina: 'SKUPINA {s}', finale: 'FINÁLE', semifinale: 'SEMIFINÁLE {i}', ctvrtfinale: 'ČTVRTFINÁLE {i}',
  kolo: '{k}. KOLO', kolo_p: '{k}. KOLO', o3: 'O 3. MÍSTO', pasmo: 'O {od}.–{do}. MÍSTO', pavouk: 'PAVOUK', utecha: 'ÚTĚCHA',
  kurt: 'Kurt {k}', vitez: 'Vítěz {z}', finaleSkore: 'Finále {s}', z: 'Z', v: 'V', sety: 'SETY', gemy: 'GEMY', body: 'BODY',
};

const plus = (x) => (x > 0 ? '+' + x : String(x));

/** Skóre zápasu jako „6:4 3:6 10:7" (sety), nebo „24:18" (body). */
export function skoreText(z) {
  const s = (z && z.skore) || {};
  if (Array.isArray(s.body) && !s.sety) return s.body[0] + ':' + s.body[1];
  return (s.sety || []).map((x) => x[0] + ':' + x[1]).join(' ');
}

function infoZapasu(z, X, cas) {
  if (!z) return '';
  return [z.kurt ? X.kurt.replace('{k}', z.kurt) : '', z.kdy && cas ? cas(z.kdy) : ''].filter(Boolean).join(' · ');
}

function nazevKola(k, kol, i, X) {
  const od = kol - k;
  if (od === 1) return X.finale;
  if (od === 2) return X.semifinale.replace('{i}', i + 1);
  if (od === 3) return X.ctvrtfinale.replace('{i}', i + 1);
  return X.kolo_p.replace('{k}', k + 1);
}

/**
 * Všechno, co se z turnaje dá nakreslit.
 * @param {object} d   { nazev, nastaveni, zapasy }
 * @param {object} X   texty (TEXTY_CS nebo anglické)
 * @param {(iso: string) => string} [cas]  čas zápasu v pásmu turnaje
 */
export function dataZTurnaje(d, X = TEXTY_CS, cas = null) {
  const n = { ...(d.nastaveni || {}) };
  n.kola = n.kola || [];
  const zapasy = d.zapasy || [];
  const cislo = (zapasy[0] && String(zapasy[0].cislo).split('/')[0]) || '';
  const podle = new Map(zapasy.map((z) => [z.cislo, z]));
  const jm = (id) => (id ? T.jmeno(n, id) : '');
  const strana = (x) => (Array.isArray(x) ? x : [x]).map(jm).join(' / ');
  const ven = { nazev: d.nazev || '', tabulky: [], pavouky: [], zapasy: [], vysledky: [], program: { radky: [], hlavni: -1 } };
  if (!n.kola.length) return ven;

  // --- tabulky
  const poHracich = T.jePoHracich(n);
  const naBody = !poHracich && n.pocitani && n.pocitani.typ === 'body';
  const sloupce = poHracich ? [X.v, X.body] : naBody ? [X.z, X.v, X.body] : [X.z, X.v, X.sety, X.gemy];
  const hlavni = poHracich ? 1 : 1; // výhry (dvojice), body (hráči) — podle nich se řadí
  const tabulky = T.poradi(n, cislo, zapasy);
  const skupiny = tabulky.map((p) => ({
    nazev: p.skupina === null ? X.poradi : X.skupina.replace('{s}', String.fromCharCode(65 + p.skupina)),
    radky: p.tabulka.map((r) => (poHracich
      ? [r.hrac, '', r.vyhry, r.body]
      : naBody ? [jm(r.tym), '', r.zapasy, r.vyhry, r.bodyPro + ':' + r.bodyProti]
        : [jm(r.tym), '', r.zapasy, r.vyhry, plus(r.sety), plus(r.gemy)])),
  }));
  if (skupiny.length) ven.tabulky.push({ nazev: X.poradi, data: { skupiny, sloupce, hlavni } });
  if (skupiny.length > 1) skupiny.forEach((g) => ven.tabulky.push({ nazev: g.nazev, data: { skupiny: [g], sloupce, hlavni } }));

  // --- zápasy kol
  const vse = [];
  n.kola.forEach((k, r) => k.zapasy.forEach((m, i) => {
    const z = podle.get(cislo + '/K' + (r + 1) + '-' + (i + 1));
    vse.push({ z, nazev: X.kolo.replace('{k}', r + 1), a: strana(m.a), b: strana(m.b) });
  }));

  // --- playoff
  const playoffy = T.stavPlayoffu(n, cislo, zapasy);
  const hlavnich = playoffy.filter((p) => !p.utecha).length;
  playoffy.forEach((p) => {
    const nazevP = p.utecha ? X.utecha : hlavnich > 1 ? X.pasmo.replace('{od}', p.od).replace('{do}', p.od + (p.pocet || 4) - 1) : X.pavouk;
    const karta = (m, k, i) => {
      const z = podle.get(p.predpona + (k + 1) + '-' + (i + 1));
      return {
        nazev: nazevKola(k, p.kola.length, i, X), info: infoZapasu(z, X, cas),
        a: jm(m.a), b: jm(m.b), skore: z && z.stav !== 'planovany' ? skoreText(z) : '',
        vyhral: m.vitez ? (m.vitez === m.a ? 'a' : 'b') : null, volny: !!m.volny,
      };
    };
    p.kola.forEach((kolo, k) => kolo.forEach((m, i) => {
      if (!m.volny && m.a && m.b) vse.push({ z: podle.get(p.predpona + (k + 1) + '-' + (i + 1)), nazev: (p.utecha ? X.utecha + ' · ' : '') + nazevKola(k, p.kola.length, i, X), a: jm(m.a), b: jm(m.b) });
    }));
    const kol = p.kola.length;
    const fin = karta(p.kola[kol - 1][0], kol - 1, 0);
    const sf = kol >= 2 ? p.kola[kol - 2].map((m, i) => karta(m, kol - 2, i)) : [];
    // Neznámý finalista: „Vítěz SEMIFINÁLE 1".
    if (!fin.a && sf[0]) fin.a = X.vitez.replace('{z}', sf[0].nazev);
    if (!fin.b && sf[1]) fin.b = X.vitez.replace('{z}', sf[1].nazev);
    let treti = null;
    if (p.o3zapas) {
      const z3 = podle.get(p.o3zapas.cislo);
      treti = { nazev: X.o3, info: infoZapasu(z3, X, cas), a: jm(p.o3zapas.a) || '—', b: jm(p.o3zapas.b) || '—', skore: z3 && z3.stav !== 'planovany' ? skoreText(z3) : '', vyhral: p.o3zapas.vitez ? (p.o3zapas.vitez === p.o3zapas.a ? 'a' : 'b') : null };
      if (p.o3zapas.a && p.o3zapas.b) vse.push({ z: z3, nazev: X.o3, a: treti.a, b: treti.b });
    }
    ven.pavouky.push({ nazev: nazevP, data: { sf, finale: fin, treti } });
    if (p.mista.length) {
      const zf = podle.get(p.predpona + kol + '-1');
      ven.vysledky.push({ nazev: nazevP, data: { mista: p.mista.slice(0, 3).map(jm), mesta: [], finale: zf ? X.finaleSkore.replace('{s}', skoreText(zf)) : '' } });
    }
  });
  // Turnaj bez playoff (americano, každý s každým): TOP 3 z pořadí, až jsou
  // dohraná všechna kola (vse má v tu chvíli jen zápasy kol).
  const kolaHotova = vse.length > 0 && vse.every((x) => { const v = T.vysledek(x.z); return v.hotovo || v.zruseno; });
  if (!playoffy.length && tabulky.length === 1 && kolaHotova) {
    const t = tabulky[0].tabulka.slice(0, 3);
    if (t.length) ven.vysledky.push({ nazev: X.poradi, data: { mista: t.map((r) => (poHracich ? r.hrac : jm(r.tym))), mesta: [], finale: '' } });
  }

  // --- karty zápasů a program
  ven.zapasy = vse.filter((x) => x.a && x.b).map((x) => ({
    nazev: x.nazev + ': ' + x.a + ' – ' + x.b,
    data: { nazev: x.nazev, info: infoZapasu(x.z, X, cas), a: x.a, b: x.b, aPozn: '', bPozn: '', skore: x.z && x.z.stav !== 'planovany' ? skoreText(x.z) : '' },
    stav: x.z ? x.z.stav : null,
    cislo: x.z ? x.z.cislo : null,
  }));
  // Program: co se ještě hraje, podle času; nejdřív rozehrané.
  const zbyva = vse.filter((x) => x.z && (x.z.stav === 'planovany' || x.z.stav === 'bezi') && x.a && x.b)
    .sort((p, q) => (p.z.stav === 'bezi') !== (q.z.stav === 'bezi') ? (p.z.stav === 'bezi' ? -1 : 1) : String(p.z.kdy || '9').localeCompare(String(q.z.kdy || '9')))
    .slice(0, 6);
  ven.program.radky = zbyva.map((x) => [x.z.kdy && cas ? cas(x.z.kdy) : '—', x.nazev, x.z.kurt ? X.kurt.replace('{k}', x.z.kurt) : '']);
  ven.program.hlavni = zbyva.findIndex((x) => x.nazev === X.finale);
  return ven;
}
