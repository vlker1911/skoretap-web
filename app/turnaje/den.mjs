// Den turnaje — přehled pořadatele (058, blok 3, 5. 12. 2026).
// Podle specifikace kap. 10: příchody, platby, připravené zápasy, kurty,
// zpoždění, čekající výsledky, stavy zápasu, záznam změn. Čisté výpočty bez
// serveru a bez stránky; čas se předává zvenku (ted), aby šlo testovat.
//
// Data v nastavení turnaje (n):
//   n.prichody = { "<jméno hráče malými>": iso }   jen pro pořadatele
//   n.zaznam   = [{ kdy, co, cislo?, duvod?, text? }]  jen pro pořadatele
//                (popis = text; starší záznamy mají popis)
//   n.vyvolano = { "<číslo zápasu>": iso }         veřejné (televize)
//   n.odlozeno = { "<číslo zápasu>": iso }         veřejné, bez důvodu
// Server (tur_verejny, 033) z veřejné stránky odstraní prichody a zaznam.
// Od 036 tyhle čtyři klíče mění jen server po položkách (fedw_turnaj_den)
// a časy v nich jsou časy serveru; prepniPrichod, vyvolej a zapisZmenu
// popisují totéž pravidlo, stránka je už nevolá (kontrola 2, 5. 12. 2026).

import { hraciZapasu, delkaZapasu } from './mrizka.mjs';
import { jePoHracich } from './turnaj.mjs';

const MIN = 60000;
/** Kolik minut po plánovaném konci se zápas hlásí jako „čeká na výsledek". */
export const REZERVA_VYSLEDKU_MIN = 10;
/** Jak dlouho po vyvolání se na veřejné stránce ukazuje „nastupují". */
export const VYVOLANI_MIN = 20;
/** Soupeř může potvrdit do hodiny po konci (018, fed_app_potvrd). */
export const POTVRZENI_MIN = 60;
/** Záznam změn drží posledních 300 položek (limit nastavení ~200 kB). */
export const ZAZNAM_MAX = 300;

export const klicHrace = (jmeno) => String(jmeno || '').trim().toLowerCase();
const cas = (iso) => { const x = Date.parse(iso || ''); return Number.isFinite(x) ? x : null; };
const hotovy = (z) => z.stav === 'dohrany' || z.stav === 'ukonceny';
/** Pořadí nezačatých zápasů: podle času, zápasy bez času (playoff frontou) na konec. */
const podleCasu = (a, b) => (cas(a.kdy) ?? Infinity) - (cas(b.kdy) ?? Infinity) || String(a.cislo).localeCompare(String(b.cislo));

/** Používá pořadatel příchody? Když ne, příchody zápasy neblokují. */
export function pouzivaPrichody(prichody) { return !!prichody && Object.keys(prichody).length > 0; }

/** Přišli všichni hráči zápasu? Bez evidence příchodů vždy ano. */
export function vsichniPrisli(z, prichody) {
  if (!pouzivaPrichody(prichody)) return true;
  return hraciZapasu(z).every((h) => !!prichody[h]);
}

/**
 * Přišel / nepřišel: když už přišli všichni z `jmena`, příchod se zruší;
 * jinak se doplní těm, kdo chybí (dřívější čas zůstane). Vrací nový objekt.
 */
export function prepniPrichod(prichody, jmena, ted) {
  const p = { ...(prichody || {}) };
  const klice = jmena.map(klicHrace).filter(Boolean);
  if (klice.length && klice.every((k) => p[k])) klice.forEach((k) => { delete p[k]; });
  else klice.forEach((k) => { if (!p[k]) p[k] = new Date(ted).toISOString(); });
  return p;
}

/**
 * Stav zápasu pro pořadatele (spec. kap. 10): planovany, pripraveny,
 * vyvolany, bezi, dohrany, skrec, ukonceny (jiný důvod), odlozeny, zruseny.
 * „Připravený" se odvozuje (pripravene = Set čísel z pripraveneZapasy).
 */
export function stavZapasu(z, { vyvolano = {}, odlozeno = {}, pripravene = null } = {}) {
  if (!z) return null;
  if (z.stav === 'zruseny') return 'zruseny';
  if (z.stav === 'bezi') return 'bezi';
  if (z.stav === 'dohrany') return 'dohrany';
  if (z.stav === 'ukonceny') return /^(skrec|nenastoupil)/.test(z.duvod || '') ? 'skrec' : 'ukonceny';
  if (odlozeno[z.cislo]) return 'odlozeny';
  if (vyvolano[z.cislo]) return 'vyvolany';
  if (pripravene && pripravene.has(z.cislo)) return 'pripraveny';
  return 'planovany';
}

/** Plánovaný začátek podle pořadatele (kdy_plan), jinak současný čas zápasu. */
const plan = (z) => cas(z.kdy_plan) ?? cas(z.kdy);

/**
 * Kurty: co se hraje, co je další a zpoždění kurtu v minutách.
 *   bezi:  { z, minut (od začátku), planMin (plánovaná délka) }
 *   dalsi: nejbližší nezačatý a neodložený zápas na kurtu
 *   zpozdeniMin: běžící zápas — o kolik začal později nebo se přetáhl
 *     proti plánu; jinak další zápas — o kolik je jeho čas (nebo „teď",
 *     když už měl začít) za plánem. Nikdy záporné.
 */
export function prehledKurtu(zapasy, kurty, delkaMin, ted, { odlozeno = {} } = {}) {
  const nazvy = Array.from(new Set([...(kurty || []), ...zapasy.map((z) => z.kurt).filter(Boolean)]));
  return nazvy.map((kurt) => {
    const naKurtu = zapasy.filter((z) => z.kurt === kurt && z.stav !== 'zruseny');
    const b = naKurtu.find((z) => z.stav === 'bezi');
    const dalsi = naKurtu.filter((z) => z.stav === 'planovany' && !odlozeno[z.cislo]).sort(podleCasu)[0] || null;
    let zpozdeni = 0, bezi = null;
    if (b) {
      const delka = delkaZapasu(b, delkaMin);
      const zac = cas(b.zacatek) ?? ted;
      const p = plan(b);
      bezi = { z: b, minut: Math.max(0, Math.floor((ted - zac) / MIN)), planMin: delka };
      if (p != null) zpozdeni = Math.max(zac - p, ted - (p + delka * MIN));
    } else if (dalsi && plan(dalsi) != null) {
      zpozdeni = Math.max(cas(dalsi.kdy) ?? ted, ted) - plan(dalsi);
    }
    return { kurt, bezi, dalsi, zpozdeniMin: Math.max(0, Math.round(zpozdeni / MIN)) };
  });
}

/**
 * Zápasy, které čekají na výsledek:
 *   po_case    — od plánovaného konce uplynulo víc než rezerva a zápas není
 *                dohraný (běží, nebo ještě nezačal, ač měl); odložené ne,
 *   potvrzeni  — dohráno, soupeř ještě nepotvrdil (do hodiny po konci),
 *   odmitnuto  — soupeř výsledek odmítl; musí to vyřešit pořadatel.
 * Vrací [{ z, proc, minut }] — minut = jak dlouho to čeká.
 */
export function cekajiciVysledky(zapasy, delkaMin, ted, { odlozeno = {}, rezervaMin = REZERVA_VYSLEDKU_MIN } = {}) {
  const ven = [];
  zapasy.forEach((z) => {
    if (z.stav === 'bezi' || (z.stav === 'planovany' && !odlozeno[z.cislo])) {
      const zac = z.stav === 'bezi' ? (cas(z.zacatek) ?? cas(z.kdy)) : cas(z.kdy);
      if (zac == null) return;
      const konec = zac + delkaZapasu(z, delkaMin) * MIN;
      if (ted > konec + rezervaMin * MIN) ven.push({ z, proc: 'po_case', minut: Math.round((ted - konec) / MIN) });
    } else if (z.stav === 'dohrany' || z.stav === 'ukonceny') {
      const kon = cas(z.konec);
      if (z.potvrzeni === 'odmitnuto') ven.push({ z, proc: 'odmitnuto', minut: kon == null ? 0 : Math.max(0, Math.round((ted - kon) / MIN)) });
      else if (z.potvrzeni === null && kon != null && ted - kon < POTVRZENI_MIN * MIN) ven.push({ z, proc: 'potvrzeni', minut: Math.max(0, Math.round((ted - kon) / MIN)) });
    }
  });
  return ven.sort((a, b) => b.minut - a.minut);
}

/**
 * Připravené zápasy: na každém volném kurtu (nic se na něm nehraje) první
 * nezačatý a neodložený zápas v pořadí rozpisu, jehož hráči právě nehrají
 * jinde a — když pořadatel eviduje příchody — všichni přišli. Hráč je
 * nejvýš v jednom připraveném zápase (kurty se berou podle času zápasu).
 * Bez evidence příchodů = volný kurt a další v pořadí.
 */
export function pripraveneZapasy(zapasy, ted, { prichody = {}, odlozeno = {} } = {}) {
  const hrajou = new Set(zapasy.filter((z) => z.stav === 'bezi').flatMap(hraciZapasu));
  const obsazene = new Set(zapasy.filter((z) => z.stav === 'bezi').map((z) => z.kurt));
  const cekajici = zapasy.filter((z) => z.stav === 'planovany' && z.kurt && !odlozeno[z.cislo] && !obsazene.has(z.kurt)).sort(podleCasu);
  const ven = [], kurtHotov = new Set(), zabrani = new Set();
  cekajici.forEach((z) => {
    if (kurtHotov.has(z.kurt)) return;
    const hraci = hraciZapasu(z);
    if (hraci.some((h) => hrajou.has(h) || zabrani.has(h))) return;
    if (!vsichniPrisli(z, prichody)) return;
    kurtHotov.add(z.kurt);
    hraci.forEach((h) => zabrani.add(h));
    ven.push(z);
  });
  return ven;
}

/**
 * Vyvolané zápasy pro veřejnou stránku a televizi: ještě nezačaly
 * a od vyvolání neuběhlo víc než VYVOLANI_MIN. Nejnovější první.
 */
export function vyvolaneZapasy(zapasy, vyvolano, ted, oknoMin = VYVOLANI_MIN) {
  if (!vyvolano) return [];
  return zapasy
    .filter((z) => z.stav === 'planovany' && vyvolano[z.cislo])
    .map((z) => ({ z, kdy: cas(vyvolano[z.cislo]) }))
    .filter((x) => x.kdy != null && ted - x.kdy <= oknoMin * MIN && x.kdy - ted <= 5 * MIN)
    .sort((a, b) => b.kdy - a.kdy);
}

/** Vyvolat zápas: nový čas; zápasy, které už nečekají, se z mapy vyčistí. */
export function vyvolej(vyvolano, cislo, zapasy, ted) {
  const ven = {};
  const ceka = new Set(zapasy.filter((z) => z.stav === 'planovany').map((z) => z.cislo));
  Object.keys(vyvolano || {}).forEach((c) => { if (ceka.has(c)) ven[c] = vyvolano[c]; });
  ven[cislo] = new Date(ted).toISOString();
  return ven;
}

/** Přidat položku do záznamu změn; drží se posledních `max`. Vrací nové pole. */
export function zapisZmenu(zaznam, polozka, ted, max = ZAZNAM_MAX) {
  const p = { kdy: new Date(ted).toISOString(), ...polozka };
  Object.keys(p).forEach((k) => { if (p[k] == null || p[k] === '') delete p[k]; });
  const ven = [...(Array.isArray(zaznam) ? zaznam : []), p];
  return ven.length > max ? ven.slice(ven.length - max) : ven;
}

/**
 * Účastníci turnaje pro seznam příchodů: dvojice (nebo hráči u Americana
 * a Mexicana) s jejich hráči.
 */
export function ucastnici(n) {
  if (jePoHracich(n)) return (n.hraci || []).map((h) => ({ nazev: h, hraci: [h] }));
  return (n.tymy || []).map((t) => ({ nazev: t.join(' / '), hraci: t.slice() }));
}

/**
 * Přihláška k účastníkovi (platba): hledá se podle jména toho, kdo se
 * přihlásil (a u dvojice i spoluhráče). Bez shody null.
 */
export function prihlaskaUcastnika(u, prihlasky) {
  const jm = new Set(u.hraci.map(klicHrace));
  return (prihlasky || []).find((p) => p.stav === 'prihlasen' && jm.has(klicHrace(p.jmeno))
    && (!p.partner || u.hraci.length < 2 || jm.has(klicHrace(p.partner)))) || null;
}

/**
 * Počty pro hlavičku přehledu: přišlo x / y hráčů, zaplaceno x / y účastníků
 * (jen ti, ke kterým existuje přihláška; bez startovného platby null).
 */
export function pocty(n, prichody, prihlasky, startovne) {
  const u = ucastnici(n);
  const hraci = Array.from(new Set(u.flatMap((x) => x.hraci.map(klicHrace)).filter(Boolean)));
  const ven = { prislo: hraci.filter((h) => prichody && prichody[h]).length, hracu: hraci.length, zaplaceno: null, kPlatbe: null };
  if (startovne) {
    const s = u.map((x) => prihlaskaUcastnika(x, prihlasky)).filter(Boolean);
    ven.kPlatbe = s.length;
    ven.zaplaceno = s.filter((p) => p.zaplaceno).length;
  }
  return ven;
}
