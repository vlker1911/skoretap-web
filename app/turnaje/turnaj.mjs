// Turnaj pořadatele: nastavení → los → zápasy pro server → výsledky →
// pořadí → další kolo / playoff. rozhodnuti/058, krok 2.
//
// Spojuje mozek turnajů (americano, skupiny, pavouk, rozpis) se zápasy
// na serveru (fed_zapasy, migrace 018/020): zápas má číslo
// „<turnaj>/K<kolo>-<zápas>" nebo „<turnaj>/P<kolo>-<zápas>" (pavouk).
// Čistý kód bez serveru, testy v nastroje/turnaje.test.mjs.
//
// Nastavení (uloží se k turnaji):
//   format: 'americano' | 'mexicano' | 'kazdy' | 'skupiny' | 'pavouk'
//   pavouk (vyřazovací, 058 blok 2): nasazenych (0/2/4/8), o3, utecha,
//     zobrazeniPavouka ('A' | 'B' | 'C'); kola = [značka], los v pavouky
//   hraci: ['Petr', …]               — americano, mexicano
//   tymy: [['Petr','Jan'], …]        — každý s každým, skupiny
//   kurty: ['1','2'], zacatek: ISO, delkaMin, prestavkaMin
//   pocitani: { typ: 'body', do: 24 } | { typ: 'sety', shoda, sety, stb }
//   kol, seed, skupin, postupuje
//   kola: [...]   — vylosovaná kola (doplňuje se: Mexicano)
//   pavouk: [...] — pozice 1. kola playoff, null = ještě není

import { kolaAmericana, koloMexicana, poradiHracu } from './americano.mjs';
export { zapasuNaHrace, rovnomernaKola } from './americano.mjs'; // pro formulář nového turnaje (kontrola 11, 7. 12. 2026)
import { kolaKazdySKazdym, rozdelDoSkupin, poradiSkupiny, vitez as vitezSetu } from './skupiny.mjs';
import { pavoukZeSkupin, pavoukZNasazeni, stavPavouka, pavoukLosem, pavoukPoSobe, nasazenychProLos, velikostPavouka } from './pavouk.mjs';
import { rozpis } from './rozpis.mjs';
import { nahoda } from './nahoda.mjs';

export const FORMATY = ['americano', 'mexicano', 'kazdy', 'skupiny', 'pavouk'];
export const jePoHracich = (n) => n.format === 'americano' || n.format === 'mexicano';
export const idTymu = (i) => 'T' + (i + 1);

/** Jméno účastníka podle id (hráč je jméno sám, tým „T3" → „Petr / Jan"). */
export function jmeno(n, id) {
  if (jePoHracich(n)) return id;
  const t = n.tymy[Number(id.slice(1)) - 1];
  return t ? t.join(' / ') : id;
}

/**
 * Jméno pro porovnání: bez velikosti písmen a bez mezer navíc. Den turnaje
 * (příchody, přání) klíčuje hráče přes den.klicHrace (malá písmena, ořez) —
 * dvě jména, která se liší jen tím, by se tam slila v jednoho hráče.
 */
export const klicJmena = (j) => String(j || '').replace(/\s+/g, ' ').trim().toLowerCase();
const maDvakrat = (jmena) => new Set(jmena.map(klicJmena)).size !== jmena.length;

/**
 * Jména z přihlášek pro los: dva různé účty se stejným jménem (nebo bez
 * jména, „Hráč") by shodily celý los na 'dvakrat'. Druhý a další výskyt
 * dostane „ (2)", „ (3)" … v pořadí přihlášek — stejný seznam dá vždycky
 * stejná jména (kontrola 6. 12. 2026).
 * @param {string[]} jmena
 * @returns {{ jmena: string[], zmeny: { puvodni: string, nove: string }[] }}
 */
export function jedinecnaJmena(jmena) {
  const pouzita = new Set();
  const zmeny = [];
  // Nejdřív se rezervují všechna jména tak, jak jsou (první výskyt), ať
  // „Petr (2)" od skutečného hráče nevezme nikdo jiný.
  const prvni = new Set();
  const ven = jmena.map((j) => {
    const k = klicJmena(j);
    if (!prvni.has(k)) { prvni.add(k); return { j, prvni: true }; }
    return { j, prvni: false };
  });
  ven.forEach((x) => { if (x.prvni) pouzita.add(klicJmena(x.j)); });
  return {
    jmena: ven.map((x) => {
      if (x.prvni) return x.j;
      const zaklad = String(x.j || '').replace(/\s+/g, ' ').trim();
      let i = 2;
      while (pouzita.has(klicJmena(zaklad + ' (' + i + ')'))) i++;
      const nove = zaklad + ' (' + i + ')';
      pouzita.add(klicJmena(nove));
      zmeny.push({ puvodni: x.j, nove });
      return nove;
    }),
    zmeny,
  };
}

/** Kontrola nastavení před losem. Vrací text chyby, nebo null. */
export function chybaNastaveni(n) {
  if (!FORMATY.includes(n.format)) return 'format';
  if (!n.kurty || !n.kurty.length) return 'kurty';
  if (jePoHracich(n)) {
    if (!n.hraci || n.hraci.length < 4) return 'malo_hracu';
    if (maDvakrat(n.hraci)) return 'dvakrat';
  } else {
    if (!n.tymy || n.tymy.length < 2) return 'malo_tymu';
    if (maDvakrat(n.tymy.flat())) return 'dvakrat';
    if (n.format === 'skupiny' && n.tymy.length < (n.skupin || 1) * 2) return 'malo_do_skupin';
  }
  return null;
}

/** Počet skupin podle počtu týmů (do 4 → 1, do 8 → 2, do 12 → 3, …). Grand Padel. */
export function doporucenoSkupin(pocetTymu) { return Math.max(1, Math.ceil(pocetTymu / 4)); }

/**
 * Počet skupin ve chvíli losu: ručně zadaný pořadatelem (n.skupinRucne),
 * jinak doporučený podle týmů, které opravdu jsou. Turnaj otevřený pro
 * přihlášky s prázdným seznamem si dřív uložil doporučení pro 0 týmů
 * (1 skupina) a los ho převzal — 16 dvojic v jedné skupině = 120 zápasů
 * (kontrola 5. 12. 2026). Starší turnaj bez příznaku se přepočítá.
 */
export function skupinProLos(n) {
  if (n.skupinRucne === true && n.skupin >= 1) return n.skupin;
  return doporucenoSkupin((n.tymy || []).length);
}

/**
 * První los: kola, která se dají vylosovat hned. Vyřazovací pavouk má
 * místo kol jednu prázdnou značku — server podle neprázdných kol pozná, že
 * je vylosováno (přihlášky se zavřou); los sám je v n.pavouky (los()).
 */
export function prvniLos(n) {
  if (n.format === 'pavouk') return [{ zapasy: [], pauza: [], pavouk: true }];
  const kurtu = n.kurty.length;
  if (n.format === 'americano') return kolaAmericana(n.hraci, kurtu, { kol: n.kol || undefined, seed: n.seed || 1 });
  if (n.format === 'mexicano') return [koloMexicana(n.hraci, kurtu)];
  const ids = n.tymy.map((_, i) => idTymu(i));
  if (n.format === 'kazdy') return kolaKazdySKazdym(ids);
  // Skupiny: každá skupina každý s každým; kola skupin se spojí (1. kolo všech skupin, 2. …).
  const skupiny = rozdelDoSkupin(ids, n.skupin || doporucenoSkupin(ids.length));
  const kolaSkupin = skupiny.map((s) => kolaKazdySKazdym(s));
  const nejvic = Math.max(...kolaSkupin.map((k) => k.length));
  const kola = [];
  for (let r = 0; r < nejvic; r++) {
    const zapasy = [], pauza = [];
    kolaSkupin.forEach((ks, g) => {
      const k = ks[r];
      if (!k) return;
      k.zapasy.forEach((z) => zapasy.push({ ...z, skupina: g }));
      pauza.push(...k.pauza);
    });
    kola.push({ zapasy, pauza });
  }
  return kola;
}

/**
 * Pavouk formátu „pavouk": týmy v pořadí seznamu = nasazení, nasazení
 * 3–8 a nenasazení losem se semínkem n.seed (stejné semínko = stejný los).
 */
export function prvniPavouk(n) {
  const ids = n.tymy.map((_, i) => idTymu(i));
  return { od: 1, pozice: pavoukLosem(ids, n.nasazenych ?? 4, nahoda(n.seed || 1)), o3: !!n.o3 };
}

/** Celý los do n: kola a u pavouka i pavouk. Vrací n.kola. */
export function los(n) {
  n.kola = prvniLos(n);
  if (n.format === 'pavouk') n.pavouky = [prvniPavouk(n)];
  return n.kola;
}

/** Číslo nasazení týmu (jen formát pavouk), jinak null. */
export function cisloNasazeni(n, id) {
  if (n.format !== 'pavouk' || !id) return null;
  const i = Number(String(id).slice(1));
  const k = nasazenychProLos((n.tymy || []).length, n.nasazenych ?? 4);
  return i >= 1 && i <= k ? i : null;
}

/**
 * Počty zápasů po kolech pavouka (formát pavouk) pro odhad konce: hrané
 * zápasy 1. kola (bez volných losů), další kola, o 3. místo s finále;
 * útěcha běží souběžně o kolo později.
 */
export function poctyKolPavouka(n) {
  const N = (n.tymy || []).length;
  if (N < 2) return [];
  const kola = (pocet) => { const v = velikostPavouka(pocet); const p = [pocet - v / 2]; for (let m = v / 4; m >= 1; m /= 2) p.push(m); return p; };
  const pocty = kola(N);
  // O 3. místo jen ze dvou hraných semifinále — u 3 týmů má jedno volný los
  // a zápas o 3. místo se nehraje; dřív se do odhadu konce počítal (kontrola 2, 5. 12. 2026).
  if (n.o3 && pocty.length >= 2 && pocty[pocty.length - 2] >= 2) pocty[pocty.length - 1] += 1;
  if (n.utecha && pocty[0] >= 2) kola(pocty[0]).forEach((c, r) => { if (r + 1 < pocty.length) pocty[r + 1] += c; else pocty.push(c); });
  return pocty;
}

/** Počet kol pro odhad (pavouk podle pavouka, jinak vylosovaná kola). */
export function pocetKol(n) { return n.format === 'pavouk' ? poctyKolPavouka(n).length : (n.kola || []).length; }

/** Skupiny podle losu (pro skupinový formát), jinak []. */
export function skupinyZLosu(n) {
  if (n.format !== 'skupiny') return [];
  const pocet = n.skupin || doporucenoSkupin(n.tymy.length);
  return rozdelDoSkupin(n.tymy.map((_, i) => idTymu(i)), pocet);
}

/** Pravidla zápasu pro server (fed_pravidla). */
export function pravidla(n) {
  const p = n.pocitani || { typ: 'sety' };
  if (p.typ === 'body') return { format: 'americano', americano_do: p.do || 24 };
  return { format: 'klasicky', shoda: p.shoda || 'star_point', sety: p.sety || 2, super_tie_break: !!p.stb };
}

const hraciZapasu = (n, strana) => (Array.isArray(strana) ? strana : [strana])
  .flatMap((id) => (jePoHracich(n) ? [id] : (n.tymy[Number(id.slice(1)) - 1] || [id])))
  .map((j) => ({ jmeno: j }));

/**
 * Zápasy kol pro server, s kurty a časy z rozpisu (časy se počítají přes
 * všechna kola, takže doplněné kolo Mexicana jde časově za předchozí).
 */
export function zapasyKol(n, turnaj, odKola = 0) {
  if (n.format === 'pavouk') return odKola > 0 ? [] : zapasyPrvnihoKolaPavouka(n, turnaj);
  const zac = n.zacatek ? Date.parse(n.zacatek) : null;
  const r = zac == null || !n.delkaMin ? null
    : n.rezimKurtu === 'skupina' && n.format === 'skupiny' ? rozpisPoSkupinach(n, zac)
    : rozpis(n.kola, n.kurty, { zacatek: zac, delkaMin: n.delkaMin, prestavkaMin: n.prestavkaMin || 0 });
  const ven = [];
  n.kola.forEach((kolo, k) => {
    if (k < odKola) return;
    kolo.zapasy.forEach((z, i) => {
      const misto = r ? r.find((x) => x.kolo === k && x.zapas === i) : null;
      ven.push({
        cislo: turnaj + '/K' + (k + 1) + '-' + (i + 1),
        kurt: misto ? misto.kurt : n.kurty[i % n.kurty.length],
        kdy: misto ? new Date(misto.kdy).toISOString() : null,
        tym_a: hraciZapasu(n, z.a), tym_b: hraciZapasu(n, z.b),
        pravidla: pravidla(n),
      });
    });
  });
  return ven;
}

/**
 * Zápasy vylosovaných kol, které na serveru nejsou: los se uložil, ale
 * nahrání zápasů selhalo (síť). Turnaj by jinak zůstal bez zápasů a další
 * kolo Mexicana by nikdy nebylo dohrané. Zápas se pozná podle čísla, takže
 * opakované nahrání nic nezdvojí a ty, které na serveru jsou (i zrušené
 * nebo přesunuté pořadatelem), se neposílají znovu (kontrola 6. 12. 2026).
 */
export function chybejiciZapasyKol(n, turnaj, zapasy) {
  if (!n.kola || !n.kola.length) return [];
  const m = podleCisla(zapasy);
  return zapasyKol(n, turnaj).filter((z) => !m.has(z.cislo));
}

// Vyřazovací pavouk: 1. kolo (bez volných losů) dostane kurty a časy hned
// při losu; další kola jdou frontou jako playoff (noveZapasyPavouka).
function zapasyPrvnihoKolaPavouka(n, turnaj) {
  const p = pavouky(n)[0];
  if (!p) return [];
  const hrane = stavPavouka(p.pozice)[0].map((z, i) => ({ z, i })).filter(({ z }) => !z.volny && z.a !== null && z.b !== null);
  const zac = n.zacatek ? Date.parse(n.zacatek) : null;
  const r = zac == null || !n.delkaMin ? null : rozpis([{ zapasy: hrane }], n.kurty, { zacatek: zac, delkaMin: n.delkaMin, prestavkaMin: n.prestavkaMin || 0 });
  return hrane.map(({ z, i }, j) => ({
    cislo: turnaj + '/P1-' + (i + 1),
    kurt: r ? r[j].kurt : n.kurty[j % n.kurty.length],
    kdy: r ? new Date(r[j].kdy).toISOString() : null,
    tym_a: hraciZapasu(n, z.a), tym_b: hraciZapasu(n, z.b),
    pravidla: pravidla(n),
  }));
}

// Režim kurtů „1 kurt = 1 skupina" (Grand Padel): skupina hraje celá na
// svém kurtu, zápasy po sobě. Víc skupin než kurtů = skupiny se na kurtu
// střídají v pořadí kol.
function rozpisPoSkupinach(n, zac) {
  const krok = (n.delkaMin + (n.prestavkaMin || 0)) * 60000;
  const obsazeno = {};
  const ven = [];
  n.kola.forEach((kolo, k) => kolo.zapasy.forEach((z, i) => {
    const kurt = n.kurty[(z.skupina || 0) % n.kurty.length];
    const poradi = obsazeno[kurt] || 0;
    obsazeno[kurt] = poradi + 1;
    ven.push({ kolo: k, zapas: i, kurt, kdy: zac + poradi * krok });
  }));
  return ven;
}

/** Odhad, kdy turnaj skončí (ms), nebo null bez času. */
export function konecTurnaje(n) {
  if (!n.zacatek || !n.delkaMin) return null;
  const b = bloky(n);
  return Date.parse(n.zacatek) + (b * n.delkaMin + Math.max(0, b - 1) * (n.prestavkaMin || 0)) * 60000;
}

/**
 * Výsledek zápasu ze serveru → { hotovo, vitez (0/1/null), body?, sety? }.
 * Skreč a nenastoupení = výhra soupeře; „jiný důvod" = bez vítěze.
 */
export function vysledek(z) {
  // Zrušený zápas nemá výsledek, ale je vyřízený: kolo i skupina se kvůli
  // němu nezaseknou (kontrola 11, 7. 12. 2026).
  if (z && z.stav === 'zruseny') return { hotovo: false, vitez: null, zruseno: true };
  if (!z || (z.stav !== 'dohrany' && z.stav !== 'ukonceny')) return { hotovo: false, vitez: null };
  const s = z.skore || {};
  if (z.stav === 'ukonceny') {
    const v = /_a$/.test(z.duvod || '') ? 1 : /_b$/.test(z.duvod || '') ? 0 : null;
    return { hotovo: true, vitez: v, body: s.body, sety: s.sety, ukonceno: true };
  }
  if (Array.isArray(s.body) && !s.sety) {
    const [a, b] = s.body;
    return { hotovo: true, vitez: a > b ? 0 : b > a ? 1 : null, body: [a, b] };
  }
  const v = s.vitez === 0 || s.vitez === 1 ? s.vitez : vitezSetu(s.sety);
  return { hotovo: true, vitez: v, sety: s.sety || [] };
}

const podleCisla = (zapasy) => new Map((zapasy || []).map((z) => [z.cislo, z]));

/** Zápasy kol s výsledky v řeči mozku turnajů. */
function odehraneKol(n, turnaj, zapasy) {
  const m = podleCisla(zapasy);
  const ven = [];
  n.kola.forEach((kolo, k) => kolo.zapasy.forEach((z, i) => {
    ven.push({ ...z, kolo: k, cislo: turnaj + '/K' + (k + 1) + '-' + (i + 1), v: vysledek(m.get(turnaj + '/K' + (k + 1) + '-' + (i + 1))) });
  }));
  return ven;
}

/**
 * Kontrola ručně zapsaného výsledku před uložením. Vrací null, nebo důvod:
 * 'cisla' — prázdné, záporné nebo necelé číslo;
 * 'soucet' — na body musí součet dát přesně cíl turnaje (n.pocitani.do);
 * 'set_remiza' — set bez vítěze (6:6);
 * 'bez_viteze' — zápas na sety bez vítěze nebo nedohraný (6:4 4:6, 6:4 u dvou
 *   vítězných setů), nebo se hrálo i po rozhodnutí.
 * 'remiza' — remíza na body ve vyřazovacím zápase (někdo musí postoupit).
 * Dřív šel uložit i nerozhodný výsledek a kolo se bralo jako dohrané
 * (kontrola 6. 12. 2026).
 * @param {{ body?: number[], sety?: number[][] }} skore
 * @param {boolean} [vyrazovaci] zápas pavouka (playoff, útěcha, o 3. místo)
 */
export function chybaVysledku(n, skore, vyrazovaci = false) {
  const p = n.pocitani || { typ: 'sety' };
  const cislo = (x) => Number.isInteger(x) && x >= 0;
  if (p.typ === 'body') {
    const b = skore && skore.body;
    if (!Array.isArray(b) || b.length !== 2 || !b.every(cislo)) return 'cisla';
    // Americano na body končí, když součet dosáhne cíle; remíza (12:12) je platná.
    if (b[0] + b[1] !== (p.do || 24)) return 'soucet';
    if (vyrazovaci && b[0] === b[1]) return 'remiza';
    return null;
  }
  const sety = skore && skore.sety;
  if (!Array.isArray(sety) || !sety.length || !sety.every((s) => Array.isArray(s) && s.length === 2 && s.every(cislo))) return 'cisla';
  if (sety.some((s) => s[0] === s[1])) return 'set_remiza';
  const k = p.sety || 2;
  let a = 0, b = 0;
  for (const s of sety) {
    if (a === k || b === k) return 'bez_viteze'; // set po rozhodnutém zápase
    if (s[0] > s[1]) a++; else b++;
  }
  return a === k || b === k ? null : 'bez_viteze';
}

// Dohraný zápas pro postup turnaje: zápas na sety musí mít vítěze; remíza
// na body (Americano 12:12) a ukončení pořadatelem jsou platný konec.
// Zrušený zápas je vyřízený — nehraje se (kontrola 11, 7. 12. 2026).
function dohrany(n, v) {
  if (v.zruseno) return true;
  if (!v.hotovo) return false;
  if (v.vitez !== null || v.ukonceno) return true;
  if (!Array.isArray(v.body)) return false;
  const p = n.pocitani || {};
  return p.typ !== 'body' || !p.do || v.body[0] + v.body[1] >= p.do;
}

/** Je kolo celé dohrané? Zápas na sety bez vítěze se nepočítá (kontrola 6. 12. 2026). */
export function koloHotove(n, turnaj, zapasy, k) {
  return odehraneKol(n, turnaj, zapasy).filter((z) => z.kolo === k).every((z) => dohrany(n, z.v));
}

/**
 * Pořadí. Americano a Mexicano: hráči podle bodů. Každý s každým: jedna
 * tabulka. Skupiny: tabulka pro každou skupinu.
 * @returns {{ skupina: number|null, tabulka: object[] }[]}
 */
export function poradi(n, turnaj, zapasy) {
  // Zápas ukončený „z jiného důvodu" nemá vítěze (vysledek()) a do pořadí
  // nejde vůbec. Dřív se z rozehraných setů nebo bodů počítal jako výhra
  // toho, kdo zrovna vedl (kontrola 5. 12. 2026).
  const odehrane = odehraneKol(n, turnaj, zapasy).filter((z) => z.v.hotovo && !(z.v.ukonceno && z.v.vitez === null));
  if (jePoHracich(n)) {
    // Dorovnání průměrem jen za dohraná kola (kontrola 2, 5. 12. 2026).
    const vse = odehraneKol(n, turnaj, zapasy);
    const hotova = new Set(n.kola.map((_, k) => k).filter((k) => vse.filter((z) => z.kolo === k).every((z) => z.v.hotovo || z.v.zruseno))); // zrušený nehraje nikdo (kontrola 11, 7. 12. 2026)
    const pz = odehrane.filter((z) => Array.isArray(z.v.body)).map((z) => ({ a: z.a, b: z.b, body: z.v.body, hotoveKolo: hotova.has(z.kolo) }));
    return [{ skupina: null, tabulka: poradiHracu(n.hraci, pz) }];
  }
  // Dvojice na body: vítěz i body jdou do tabulky (dřív se předávaly jen
  // sety, takže zápasy na body nikdo nevyhrál — kontrola 5. 12. 2026).
  const pz = odehrane.map((z) => (z.v.ukonceno
    ? { a: z.a, b: z.b, sety: [], vitez: z.v.vitez }
    : Array.isArray(z.v.body) ? { a: z.a, b: z.b, body: z.v.body } : { a: z.a, b: z.b, sety: z.v.sety || [] }));
  // Super tie-break podle pravidel turnaje, ne odhadem z gemů, když je
  // pravidla mají. (kontrola 14, 8. 12. 2026)
  const stb = n.pocitani && typeof n.pocitani.stb === 'boolean' ? n.pocitani.stb : undefined;
  if (n.format === 'kazdy') return [{ skupina: null, tabulka: poradiSkupiny(n.tymy.map((_, i) => idTymu(i)), pz, stb) }];
  return skupinyZLosu(n).map((sk, g) => ({ skupina: g, tabulka: poradiSkupiny(sk, pz.filter((z) => sk.includes(z.a)), stb) }));
}

/** Další kolo Mexicana podle pořadí (jen když je poslední kolo dohrané). */
export function dalsiKoloMexicana(n, turnaj, zapasy) {
  if (n.format !== 'mexicano') throw new Error('Jen pro Mexicano.');
  if (!koloHotove(n, turnaj, zapasy, n.kola.length - 1)) throw new Error('Nejdřív dohrát kolo.');
  const tab = poradi(n, turnaj, zapasy)[0].tabulka;
  const odehrano = Object.fromEntries(tab.map((r) => [r.hrac, r.zapasy]));
  // Pořadí, podle kterého se kolo losovalo — po opravě dřívějšího výsledku
  // ho zmenaPoradiMexicana porovná s novým (kontrola 11, 7. 12. 2026).
  return { ...koloMexicana(tab.map((r) => r.hrac), n.kurty.length, odehrano), zPoradi: tab.map((r) => r.hrac) };
}

/**
 * Kola Mexicana vylosovaná podle pořadí, které po opravě dřívějšího
 * výsledku už neplatí. Losuje se jen podle pořadí, takže stačí porovnat
 * jména v pořadí. Vrací [{ kolo (od 0), bylo: string[], ted: string[] }];
 * kolo bez uloženého pořadí (starší turnaj) se nekontroluje
 * (kontrola 11, 7. 12. 2026).
 */
export function zmenaPoradiMexicana(n, turnaj, zapasy) {
  if (n.format !== 'mexicano' || !Array.isArray(n.kola)) return [];
  const ven = [];
  n.kola.forEach((kolo, k) => {
    if (k === 0 || !Array.isArray(kolo.zPoradi)) return;
    const ted = poradi({ ...n, kola: n.kola.slice(0, k) }, turnaj, zapasy)[0].tabulka.map((r) => r.hrac);
    if (ted.join('\n') !== kolo.zPoradi.join('\n')) ven.push({ kolo: k, bylo: kolo.zPoradi.slice(), ted });
  });
  return ven;
}

/** Jsou všechny zápasy skupin dohrané? */
export function skupinyHotove(n, turnaj, zapasy) {
  return odehraneKol(n, turnaj, zapasy).every((z) => dohrany(n, z.v));
}


// ------------------------------------------------------------ playoff
//
// Podle Grand Padel (058): bez playoff / vyřazovací pavouk / Final Four
// (nejlepší čtyři, i zápas o 3. místo) / pásma po čtyřech (hrají všichni
// o umístění). Pavouků může být víc (pásma); každý má číslo zápasu
// „/P<kolo>-<zápas>" (první) nebo „/B<pásmo>P<kolo>-<zápas>" (další),
// zápas o 3. místo „/P3M" nebo „/B<pásmo>P3M".
//
// n.playoff = { typ: 'pavouk' | 'final4' | 'pasma', o3: true/false,
//   losNasazenych, utecha }  — losNasazenych a utecha jen u typu pavouk (058, blok 2)
// n.pavouky = [{ od, pozice, o3, zamceno? }] — založené playoff (od = nejlepší místo pásma)
//   útěcha: { od: null, pozice, o3: false, utecha: true }, čísla „/UP<kolo>-<zápas>"
//   zamceno: true = pořadatel los zamkl, ruční prohození nejde
// Starší turnaj má jen n.pavouk (pozice) — bere se jako jeden pavouk bez o 3. místo.

export const PLAYOFFY = ['pavouk', 'final4', 'pasma'];

/** Pavouky turnaje (i starší n.pavouk). */
export function pavouky(n) {
  if (Array.isArray(n.pavouky)) return n.pavouky;
  if (Array.isArray(n.pavouk)) return [{ od: 1, pozice: n.pavouk, o3: false }];
  return [];
}

/**
 * Celkové pořadí týmů napříč skupinami: místo ve skupině, pak výhry,
 * sety, gemy, nasazení. Z něj se bere Final Four a pásma.
 */
export function celkovePoradi(n, turnaj, zapasy) {
  const radky = [];
  poradi(n, turnaj, zapasy).forEach((p) => p.tabulka.forEach((r, i) => radky.push({ ...r, mistoVeSkupine: i })));
  // Na zápas: skupiny můžou být nestejně velké (9 týmů ve 2 skupinách = 4 a 5)
  // a tým z větší skupiny by měl víc výher jen proto, že víc hrál. Při
  // stejně velkých skupinách vyjde pořadí stejně jako dřív ze součtů
  // (kontrola 6. 12. 2026).
  const naZapas = (r, x) => (r.zapasy ? x / r.zapasy : 0);
  const rozdilBodu = (r) => naZapas(r, (r.bodyPro || 0) - (r.bodyProti || 0)); // turnaj na body (kontrola 5. 12. 2026)
  radky.sort((a, b) => a.mistoVeSkupine - b.mistoVeSkupine || naZapas(b, b.vyhry) - naZapas(a, a.vyhry)
    || naZapas(b, b.sety) - naZapas(a, a.sety) || naZapas(b, b.gemy) - naZapas(a, a.gemy)
    || rozdilBodu(b) - rozdilBodu(a) || a.nasazeni - b.nasazeni);
  return radky.map((r) => r.tym);
}

/** Založí playoff po skupinách (nebo po každém s každým) podle n.playoff. */
export function zalozPlayoff(n, turnaj, zapasy) {
  if (n.format !== 'skupiny' && n.format !== 'kazdy') throw new Error('Playoff jen po skupinách nebo po každém s každým.');
  const typ = (n.playoff && n.playoff.typ) || 'pavouk';
  const o3 = !!(n.playoff && n.playoff.o3);
  // Nasazení 3–8 losem do čtvrtin a osmin, když to pořadatel chce (058, blok 2).
  const los = n.playoff && n.playoff.losNasazenych ? nahoda((n.seed || 1) + 7) : undefined;
  const celkem = celkovePoradi(n, turnaj, zapasy);
  if (typ === 'final4') return [{ od: 1, pozice: pavoukZNasazeni(celkem.slice(0, 4)), o3: true }];
  if (typ === 'pasma') {
    const ven = [];
    for (let i = 0; i < celkem.length; i += 4) {
      const tymy = celkem.slice(i, i + 4);
      if (tymy.length < 2) break; // poslední sám — jeho místo je dané
      ven.push({ od: i + 1, pozice: pavoukZNasazeni(tymy), o3: tymy.length === 4 });
    }
    return ven;
  }
  // Vyřazovací pavouk: ze skupin bez střetu ze stejné skupiny, z každého s každým podle pořadí.
  if (n.format === 'skupiny') {
    const tabulky = poradi(n, turnaj, zapasy).map((p) => p.tabulka.map((r) => r.tym));
    return [{ od: 1, pozice: pavoukZeSkupin(tabulky, n.postupuje || 2, los), o3 }];
  }
  // Po každém s každým: do pavouka jde nejlepších n.postupuje (výchozí čtyři).
  return [{ od: 1, pozice: pavoukZNasazeni(celkem.slice(0, n.postupuje || 4), los), o3 }];
}

/**
 * Pořadí, ze kterého zalozPlayoff staví pavouky — stejný výběr jako tam:
 * pavouk ze skupin = postupující každé skupiny, jinak jeden seznam
 * (Final Four nejlepší čtyři, pásma všichni, každý s každým nejlepších
 * n.postupuje). Ukládá se k turnaji (n.playoffPoradi), ať se po opravě
 * výsledku ve skupině dá poznat, že pavouk vznikl z jiného pořadí
 * (kontrola 11, 7. 12. 2026).
 * @returns {string[][]}
 */
export function poradiProPlayoff(n, turnaj, zapasy) {
  const typ = (n.playoff && n.playoff.typ) || 'pavouk';
  if (typ === 'pavouk' && n.format === 'skupiny') {
    return poradi(n, turnaj, zapasy).map((p) => p.tabulka.map((r) => r.tym).slice(0, n.postupuje || 2));
  }
  const celkem = celkovePoradi(n, turnaj, zapasy);
  if (typ === 'final4') return [celkem.slice(0, 4)];
  if (typ === 'pasma') return [celkem];
  return [celkem.slice(0, n.postupuje || 4)];
}

/**
 * Rozdíl mezi pořadím, ze kterého playoff vzniklo, a pořadím podle
 * současných výsledků (oprava výsledku ve skupině po založení playoff).
 * Vrací [{ skupina: číslo|null, misto (od 1), bylo, ted }], prázdné =
 * pavouk sedí. Starší turnaj bez uloženého pořadí se nekontroluje.
 */
export function rozdilPoradiPlayoffu(n, turnaj, zapasy) {
  if (!Array.isArray(n.playoffPoradi) || !pavouky(n).length || (n.format !== 'skupiny' && n.format !== 'kazdy')) return [];
  const ted = poradiProPlayoff(n, turnaj, zapasy);
  const poSkupinach = ted.length > 1 || (n.format === 'skupiny' && ((n.playoff && n.playoff.typ) || 'pavouk') === 'pavouk');
  const ven = [];
  const delka = Math.max(ted.length, n.playoffPoradi.length);
  for (let g = 0; g < delka; g++) {
    const b = n.playoffPoradi[g] || [], t = ted[g] || [];
    for (let i = 0; i < Math.max(b.length, t.length); i++) {
      if (b[i] !== t[i]) ven.push({ skupina: poSkupinach ? g : null, misto: i + 1, bylo: b[i] ?? null, ted: t[i] ?? null });
    }
  }
  return ven;
}

/**
 * Jde playoff po opravě výsledku založit znovu? Jen dokud se z něj nic
 * nezačalo hrát (všechny jeho zápasy na serveru jsou naplánované), los
 * není zamčený a nevznikla útěcha. Nezačaté zápasy pak opraví
 * noveZapasyPavouka (kontrola 11, 7. 12. 2026).
 */
export function lzePrelosovatPlayoff(n, turnaj, zapasy) {
  const pp = pavouky(n);
  if (!pp.length || (n.format !== 'skupiny' && n.format !== 'kazdy')) return false;
  if (pp.some((p) => p.utecha || p.zamceno)) return false;
  return (zapasy || []).every((z) => {
    const c = String(z.cislo || '');
    if (!c.startsWith(turnaj + '/')) return true;
    if (!/^\/(P|B\d+P|UP)/.test(c.slice(turnaj.length))) return true; // zápas skupiny
    return z.stav === 'planovany';
  });
}

/** Starší jméno: jeden pavouk ze skupin (pozice). */
export function zalozPavouk(n, turnaj, zapasy) {
  return pavoukZeSkupin(poradi(n, turnaj, zapasy).map((p) => p.tabulka.map((r) => r.tym)), n.postupuje || 2);
}

const predpona = (b) => (b === 0 ? '/P' : '/B' + (b + 1) + 'P');
// Útěcha má vlastní předponu, ať se nikdy nepotká s pásmy (058, blok 2).
const predponaPavouka = (p, b) => (p.utecha ? '/UP' : predpona(b));

/**
 * Stav všech pavouků: kola, zápas o 3. místo, konečná místa.
 * @returns {{ od, o3, predpona, kola, o3zapas: {a,b,vitez,cislo}|null, mista: string[] }[]}
 */
export function stavPlayoffu(n, turnaj, zapasy) {
  const m = podleCisla(zapasy);
  return pavouky(n).map((p, b) => {
    const pre = turnaj + predponaPavouka(p, b);
    const vysl = {}, zapasKlice = {}, zrusene = new Set();
    for (const [cislo, z] of m) {
      if (!cislo.startsWith(pre)) continue;
      const x = /^(\d+)-(\d+)$/.exec(cislo.slice(pre.length));
      if (!x) continue;
      const v = vysledek(z);
      const klic = (x[1] - 1) + '-' + (x[2] - 1);
      if (v.hotovo && v.vitez !== null) { vysl[klic] = v.vitez; zapasKlice[klic] = z; }
      // Zrušený zápas pavouka: nepostupuje nikdo, soupeř v dalším kole
      // postoupí bez boje (stavPavouka). Dřív se pavouk zasekl navždy
      // (kontrola 11, 7. 12. 2026).
      else if (v.zruseno) { zrusene.add(klic); zapasKlice[klic] = z; }
    }
    // Výsledek platí jen pro soupeře, kteří zápas opravdu hráli. Po opravě
    // dřívějšího kola by jinak nový postupující „zdědil" výhru v zápase,
    // který nehrál, a postoupil do finále (kontrola 6. 12. 2026).
    const kola = stavPavouka(p.pozice, vysl, (klic, a, b) => hraliTito(n, zapasKlice[klic], a, b), zrusene);
    // O 3. místo: poražení ze semifinále (obě semifinále dohraná, bez volného losu).
    let o3zapas = null;
    const semi = kola.length >= 2 ? kola[kola.length - 2] : null;
    if (p.o3 && semi && semi.length === 2 && semi.every((z) => !z.volny)) {
      const porazeny = (z) => (z.vitez ? (z.vitez === z.a ? z.b : z.a) : null);
      const z3 = m.get(pre + '3M');
      const v3 = vysledek(z3);
      const a = porazeny(semi[0]), bb = porazeny(semi[1]);
      o3zapas = { a, b: bb, cislo: pre + '3M', vitez: a && bb && v3.hotovo && v3.vitez !== null && hraliTito(n, z3, a, bb) ? (v3.vitez === 0 ? a : bb) : null };
    }
    // Konečná místa, jakmile jsou známá.
    const fin = kola[kola.length - 1][0];
    const mista = [];
    // Finále bez boje (soupeř vypadl zrušeným zápasem): druhé místo nemá nikdo
    // a dál se nepočítá (kontrola 11, 7. 12. 2026).
    if (fin.vitez && fin.bezBoje) mista.push(fin.vitez);
    else if (fin.vitez) {
      mista.push(fin.vitez, fin.vitez === fin.a ? fin.b : fin.a);
      if (o3zapas && o3zapas.vitez) mista.push(o3zapas.vitez, o3zapas.vitez === o3zapas.a ? o3zapas.b : o3zapas.a);
      // Pavouk ze tří (neúplné poslední pásmo, Final Four ze tří týmů):
      // jeden má volný los, poražený z jediného semifinále je třetí. Dřív
      // 3. místo nerozhodlo nic (kontrola 5. 12. 2026).
      else if (kola.length === 2 && semi.filter((z) => z.volny).length === 1) {
        const hrane = semi.find((z) => !z.volny);
        if (hrane.vitez && !hrane.bezBoje) mista.push(hrane.vitez === hrane.a ? hrane.b : hrane.a);
      }
    }
    // Kolik týmů pavouk má — nadpis pásma „O 9.–11. místo" podle skutečnosti.
    const pocet = p.pozice.filter((x) => x != null).length;
    // Útěcha o místa nehraje: její výsledky se do konečného pořadí nemíchají.
    if (p.utecha) return { od: null, o3: false, predpona: pre, kola, o3zapas: null, mista: [], pocet, utecha: true, vitez: fin.vitez, zamceno: !!p.zamceno, index: b };
    return { od: p.od, o3: !!p.o3, predpona: pre, kola, o3zapas, mista, pocet, zamceno: !!p.zamceno, index: b };
  });
}

/** Stav prvního pavouka (starší volání). */
export function pavouk(n, turnaj, zapasy) {
  const st = stavPlayoffu(n, turnaj, zapasy);
  return st.length ? st[0].kola : null;
}

const jmenaStrany = (strana) => JSON.stringify((strana || []).map((h) => (h && h.jmeno) || ''));

/**
 * Hráli zápas ze serveru opravdu soupeři a a b? Zápas bez soupeřů (veřejná
 * data turnaje je neposílají) se nedá ověřit a bere se, jak je.
 */
function hraliTito(n, z, a, b) {
  if (!z || (z.tym_a == null && z.tym_b == null)) return true;
  return jmenaStrany(z.tym_a) === jmenaStrany(hraciZapasu(n, a)) && jmenaStrany(z.tym_b) === jmenaStrany(hraciZapasu(n, b));
}

/** Kurt, na kterém nejméně čeká nebo běží zápasů (při shodě první v nastavení). */
function volnyKurt(n, obsazeno) {
  let nej = n.kurty[0];
  for (const k of n.kurty) if ((obsazeno[k] || 0) < (obsazeno[nej] || 0)) nej = k;
  obsazeno[nej] = (obsazeno[nej] || 0) + 1;
  return nej;
}

/**
 * Zápasy playoffu pro server: nové (oba soupeři známí, na serveru ještě
 * nejsou) a opravené — po opravě výsledku semifinále se nezačaté finále
 * pošle znovu s novým soupeřem (server naplánovaný zápas přepíše, kurt
 * a čas zůstanou, jak je pořadatel nechal). Dřív se zápas, který už na
 * serveru byl, přeskočil a finále hrál pořád starý tým (kontrola 5. 12. 2026).
 */
export function noveZapasyPavouka(n, turnaj, zapasy) {
  const m = podleCisla(zapasy);
  const ven = [];
  // Kurty podle toho, kde nic nečeká ani neběží. Dřív se kurt bral podle
  // pořadí v téhle dávce, takže skoro každý zápas playoffu šel na kurt 1
  // (kontrola 5. 12. 2026).
  const obsazeno = {};
  for (const z of zapasy || []) if (z.stav === 'planovany' || z.stav === 'bezi') obsazeno[z.kurt] = (obsazeno[z.kurt] || 0) + 1;
  const pridej = (cislo, a, b) => {
    const tym_a = hraciZapasu(n, a), tym_b = hraciZapasu(n, b);
    const byl = m.get(cislo);
    if (byl) {
      if (byl.stav !== 'planovany') return; // rozehraný se nemění — hlásí ho rozporyPavouka()
      if (jmenaStrany(byl.tym_a) === jmenaStrany(tym_a) && jmenaStrany(byl.tym_b) === jmenaStrany(tym_b)) return;
      ven.push({ cislo, kurt: byl.kurt, kdy: byl.kdy ?? null, tym_a, tym_b, pravidla: pravidla(n), oprava: true });
      return;
    }
    // Čas ne — playoff jde frontou, jak se kurty uvolní.
    ven.push({ cislo, kurt: volnyKurt(n, obsazeno), kdy: null, tym_a, tym_b, pravidla: pravidla(n) });
  };
  for (const p of stavPlayoffu(n, turnaj, zapasy)) {
    p.kola.forEach((kolo, k) => kolo.forEach((z, i) => {
      if (z.volny || z.a === null || z.b === null) return;
      pridej(p.predpona + (k + 1) + '-' + (i + 1), z.a, z.b);
    }));
    if (p.o3zapas && p.o3zapas.a && p.o3zapas.b) pridej(p.o3zapas.cislo, p.o3zapas.a, p.o3zapas.b);
  }
  return ven;
}

/**
 * Zápasy playoffu, které se už začaly hrát (nebo dohrály) s jinými
 * soupeři, než podle současných výsledků patří — typicky oprava výsledku
 * semifinále, když už finále běží. Tiše je přepsat nejde, pořadatel to
 * musí vidět a rozhodnout (kontrola 5. 12. 2026).
 *
 * Patří sem i naplánovaný (nezačatý) zápas, u kterého po opravě není
 * soupeř znám: noveZapasyPavouka ho opravit nemůže, takže by na kurtu
 * zůstal hratelný se starými týmy (kontrola 6. 12. 2026). Naplánovaný
 * zápas se známými soupeři se opraví sám a hlášený není.
 * @returns {string[]} čísla zápasů
 */
export function rozporyPavouka(n, turnaj, zapasy) {
  const m = podleCisla(zapasy);
  const ven = [];
  const over = (cislo, a, b) => {
    const byl = m.get(cislo);
    if (!byl) return;
    // Zrušený zápas s jinými týmy, než teď patří (oprava po zrušení): znovu
    // se nezaloží, pořadatel to musí vidět (kontrola 11, 7. 12. 2026).
    if (byl.stav === 'zruseny') { if (a !== null && b !== null && !hraliTito(n, byl, a, b)) ven.push(cislo); return; }
    if (a === null || b === null) { ven.push(cislo); return; } // soupeř po opravě není znám
    if (byl.stav === 'planovany') return; // opraví noveZapasyPavouka
    if (jmenaStrany(byl.tym_a) !== jmenaStrany(hraciZapasu(n, a)) || jmenaStrany(byl.tym_b) !== jmenaStrany(hraciZapasu(n, b))) ven.push(cislo);
  };
  for (const p of stavPlayoffu(n, turnaj, zapasy)) {
    p.kola.forEach((kolo, k) => kolo.forEach((z, i) => { if (!z.volny) over(p.predpona + (k + 1) + '-' + (i + 1), z.a, z.b); }));
    if (p.o3zapas) over(p.o3zapas.cislo, p.o3zapas.a, p.o3zapas.b);
  }
  return ven;
}

// ------------------------------------------------------------ útěcha a ruční úprava losu (058, blok 2, 5. 12. 2026)

/** Chce turnaj útěchu? Formát pavouk, nebo playoff typu pavouk. */
export function chceUtechu(n) {
  if (n.format === 'pavouk') return !!n.utecha;
  return !!(n.playoff && n.playoff.typ === 'pavouk' && n.playoff.utecha);
}

// Opravdu hrané zápasy 1. kola hlavního pavouka: bez volných losů a bez
// zrušených — zrušený nemá poraženého a útěcha by na něj čekala navždy
// (kontrola 11, 7. 12. 2026).
const hraneVPrvnimKole = (hlavni) => hlavni.kola[0].filter((z) => !z.volny && !z.zrusen && z.a !== null && z.b !== null);

/**
 * Útěcha pro poražené z 1. hraného kola (specifikace 058, kap. 7): vznikne,
 * až mají všechny opravdu hrané zápasy 1. kola hlavního pavouka vítěze
 * (volný los se nepočítá). Poražení jdou v pořadí pavouka, sousedé se
 * potkají, volné losy podle potřeby. Vrací nový záznam do n.pavouky, nebo
 * null (není chtěná, už je, ještě se hraje, méně než 2 poražení).
 */
export function utechaKZalozeni(n, turnaj, zapasy) {
  if (!chceUtechu(n)) return null;
  const pp = pavouky(n);
  if (!pp.length || pp.some((p) => p.utecha)) return null;
  const hlavni = stavPlayoffu(n, turnaj, zapasy)[0];
  const hrane = hraneVPrvnimKole(hlavni);
  if (hrane.length < 2 || hrane.some((z) => !z.vitez)) return null;
  const porazeni = hrane.map((z) => (z.vitez === z.a ? z.b : z.a));
  return { od: null, pozice: pavoukPoSobe(porazeni), o3: false, utecha: true };
}

/**
 * Oprava výsledku 1. kola po založení útěchy: nový poražený zaujme v útěše
 * místo toho, kdo teď postoupil (ruční prohození losu útěchy zůstane).
 * Vrací nové n.pavouky, nebo null, když se nic nemění. Nezačaté zápasy
 * útěchy pak opraví noveZapasyPavouka, rozehrané nahlásí rozporyPavouka.
 * Dřív v útěše hrál dál ten, kdo ve skutečnosti vyhrál (kontrola 2, 5. 12. 2026).
 */
export function utechaPoOprave(n, turnaj, zapasy) {
  const pp = pavouky(n);
  const u = pp.findIndex((p) => p.utecha);
  if (u < 0 || !pp.length) return null;
  const hlavni = stavPlayoffu(n, turnaj, zapasy)[0];
  const hrane = hraneVPrvnimKole(hlavni);
  if (hrane.some((z) => !z.vitez)) return null; // opravený výsledek ještě není zapsaný
  const pozice = pp[u].pozice.slice();
  let zmena = false;
  hrane.forEach((z) => {
    const porazeny = z.vitez === z.a ? z.b : z.a;
    if (pozice.includes(porazeny)) return;
    const i = pozice.indexOf(z.vitez);
    if (i < 0) return;
    pozice[i] = porazeny; zmena = true;
  });
  if (!zmena) return null;
  return pp.map((p, x) => (x === u ? { ...p, pozice } : { ...p }));
}

/**
 * Proč útěcha nevznikne, ač ji pořadatel chce: 'jeden' — v 1. kole se hraje
 * jen jeden zápas (5, 9, 17, 33 týmů …), útěcha by měla jediný tým.
 * Jinak null. Dřív stránka mlčela (kontrola 2, 5. 12. 2026).
 */
export function duvodBezUtechy(n, turnaj, zapasy) {
  if (!chceUtechu(n)) return null;
  const pp = pavouky(n);
  if (!pp.length || pp.some((p) => p.utecha)) return null;
  const hlavni = stavPlayoffu(n, turnaj, zapasy)[0];
  const hrane = hraneVPrvnimKole(hlavni);
  return hrane.length < 2 ? 'jeden' : null;
}

/**
 * Smí pořadatel tým na pozici `i` 1. kola pavouka `b` prohodit? Vrací null,
 * nebo důvod: 'zamceno' (los zamčený), 'volny' (na pozici není tým),
 * 'zacal' (jeho zápas — u volného losu zápas 2. kola — už začal).
 */
export function duvodNeprohodit(n, turnaj, zapasy, b, i) {
  const p = pavouky(n)[b];
  if (!p || i < 0 || i >= p.pozice.length) return 'volny';
  if (p.zamceno) return 'zamceno';
  if (p.pozice[i] == null) return 'volny';
  // Hlavní pavouk s už založenou útěchou: 1. kolo je dohrané.
  if (!p.utecha && pavouky(n).some((x) => x.utecha)) return 'zacal';
  const m = podleCisla(zapasy);
  const pre = turnaj + predponaPavouka(p, b);
  const zacal = (cislo) => { const z = m.get(cislo); return !!z && z.stav !== 'planovany'; };
  const zapas = i >> 1;
  if (p.pozice[i ^ 1] == null) return zacal(pre + '2-' + ((zapas >> 1) + 1)) ? 'zacal' : null;
  return zacal(pre + '1-' + (zapas + 1)) ? 'zacal' : null;
}

/**
 * Prohodí dva týmy v 1. kole pavouka `b`. Vrací nové n.pavouky (kopie),
 * nezačaté zápasy na serveru pak opraví noveZapasyPavouka. Hází chybu
 * s důvodem z duvodNeprohodit, nebo 'stejny'.
 */
export function prohodLos(n, turnaj, zapasy, b, i, j) {
  if (i === j) throw new Error('stejny');
  const d = duvodNeprohodit(n, turnaj, zapasy, b, i) || duvodNeprohodit(n, turnaj, zapasy, b, j);
  if (d) throw new Error(d);
  const nove = pavouky(n).map((p) => ({ ...p, pozice: p.pozice.slice() }));
  const poz = nove[b].pozice;
  [poz[i], poz[j]] = [poz[j], poz[i]];
  return nove;
}

/** Zamkne nebo odemkne los pavouka `b`. Vrací nové n.pavouky (kopie). */
export function zamkniLos(n, b, ano) {
  return pavouky(n).map((p, x) => (x === b ? { ...p, zamceno: !!ano } : { ...p }));
}

// ------------------------------------------------------------ z Grand Padel: los dvojic, kurty, délka kola

/**
 * Pohlaví z řádku seznamu: „Jana Malá (Ž)", „(Z)", „(F)", „(W)" = žena,
 * „(M)" = muž. Vrací { jmeno, pohlavi: 'M' | 'Z' | null }.
 */
export function prectiHrace(radek) {
  const m = /^(.*?)\s*\((M|Ž|Z|F|W)\)\s*$/i.exec(radek.trim());
  if (!m) return { jmeno: radek.trim(), pohlavi: null };
  return { jmeno: m[1].trim(), pohlavi: m[2].toUpperCase() === 'M' ? 'M' : 'Z' };
}

/**
 * Jednotlivci → dvojice (Grand Padel): když je pohlaví zadané, nejdřív
 * mix muž + žena, zbytek náhodně. Lichý poslední zůstane sám (dvojice
 * o jednom hráči — pořadatel ho doplní).
 * @param {string[]} radky
 * @param {() => number} los náhoda 0..1
 * @returns {string[][]}
 */
export function rozlosujDvojice(radky, los = Math.random) {
  const lide = radky.map(prectiHrace).filter((h) => h.jmeno);
  const zamichej = (p) => { for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(los() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p; };
  const muzi = zamichej(lide.filter((h) => h.pohlavi === 'M'));
  const zeny = zamichej(lide.filter((h) => h.pohlavi === 'Z'));
  const dvojice = [];
  while (muzi.length && zeny.length) dvojice.push([muzi.pop().jmeno, zeny.pop().jmeno]);
  const zbytek = zamichej([...muzi, ...zeny, ...lide.filter((h) => !h.pohlavi)]).map((h) => h.jmeno);
  for (let i = 0; i < zbytek.length; i += 2) dvojice.push(zbytek.slice(i, i + 2));
  return dvojice;
}

/** Kolik bloků (časových oken) turnaj zabere — kola po sobě, zápasy na kurty. */
export function bloky(n) {
  if (n.format === 'pavouk') return poctyKolPavouka(n).reduce((s, c) => s + Math.max(1, Math.ceil(c / n.kurty.length)), 0);
  if (n.rezimKurtu === 'skupina' && n.format === 'skupiny') {
    // Každá skupina na svém kurtu: rozhoduje kurt s nejvíc zápasy.
    const naKurtu = {};
    n.kola.forEach((k) => k.zapasy.forEach((z) => { const kurt = n.kurty[(z.skupina || 0) % n.kurty.length]; naKurtu[kurt] = (naKurtu[kurt] || 0) + 1; }));
    return Math.max(0, ...Object.values(naKurtu));
  }
  return n.kola.reduce((s, k) => s + Math.max(1, Math.ceil(k.zapasy.length / n.kurty.length)), 0);
}

/**
 * Délka zápasu z času konce turnaje (Grand Padel: „délku kola spočítá
 * systém"): (konec − začátek − přestávky) / bloky, nejvýš 60 minut.
 * Pod 10 minut se turnaj nestihne.
 * @returns {{ delkaMin: number|null, chyba: 'nestihne' | null }}
 */
export function delkaZKonce(n, konecIso) {
  // Mexicano nemá předem daný počet kol (losuje se kolo po kole), takže
  // z konce turnaje se délka zápasu spočítat nedá. Dřív vyšlo z jediného
  // vylosovaného kola vždycky 60 minut (kontrola 11, 7. 12. 2026).
  if (n.format === 'mexicano') return { delkaMin: null, chyba: null };
  const celkem = (Date.parse(konecIso) - Date.parse(n.zacatek)) / 60000;
  const b = bloky(n);
  if (!(celkem > 0) || !b) return { delkaMin: null, chyba: 'nestihne' };
  const delka = Math.floor((celkem - (b - 1) * (n.prestavkaMin || 0)) / b);
  if (delka < 10) return { delkaMin: null, chyba: 'nestihne' };
  return { delkaMin: Math.min(60, delka), chyba: null };
}
