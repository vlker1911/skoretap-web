// Zápas turnaje nebo federace ve webové verzi (rozhodnuti/055, 058).
//
// Do 4. 12. 2026 šel turnajový zápas zapisovat jen v aplikaci pro Android
// a na kurtu musel mít Android aspoň jeden hráč. Tady je totéž pro iPhone:
// převzít zápas (QR na kurtu, odkaz, kód), počítat zamčeně podle pravidel
// pořadatele, po každém bodu poslat stav, na konci potvrzení soupeřem.
//
// Stejné funkce na serveru jako aplikace (fed_app_*, migrace 018, 019),
// stejné strojové skóre (Jadro.skoreFederace = core SkoreFederace).
//
// Zápas na síť nikdy nečeká: stav se drží ve frontě v telefonu (vždycky
// jen poslední za zápas) a posílá se, jakmile je signál. Konec a potvrzení
// přežijí zavření stránky.
import { rpc } from './ucet.js';
import { odmitnutoServerem, kodChyby } from './logika.js';

/**
 * Z adresy aplikace: `#fz=KOD` (zápas) nebo `#ft=KOD&fk=KURT` (kurt
 * turnaje). Vrací {zapas} / {turnaj, kurt}, nebo null.
 */
export function cilZOdkazu(hash) {
  var q = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  var cisty = function (s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  var z = cisty(q.get('fz'));
  if (z.length === 8) return { zapas: z };
  var t = cisty(q.get('ft'));
  var k = String(q.get('fk') || '').trim().slice(0, 40);
  if (t.length === 8 && k) return { turnaj: t, kurt: k };
  return null;
}

/** Zápas ze serveru podle cíle, nebo null (kód neplatí). Bez signálu výjimka. */
export async function najdi(cil) {
  if (cil.zapas) return await rpc('fed_app_nahled', { p_kod: cil.zapas });
  return await rpc('fed_app_na_kurtu', { p_turnaj_kod: cil.turnaj, p_kurt: cil.kurt });
}

export async function prevezmi(kod) {
  return await rpc('fed_app_prevezmi', { p_kod: kod });
}

/**
 * Vrátit převzatý zápas, dokud nepadl bod (migrace 071). true = vráceno.
 * Co pro zápas čeká ve frontě, se zahodí. (kontrola 13, 8. 12. 2026)
 */
export async function vrat(id) {
  var ok = (await rpc('fed_app_vrat', { p_zapas: id })) === true;
  if (ok) zahod(id);
  return ok;
}

/** Zapomenout, co pro zápas čeká (stav), např. po vrácení. Konec zůstane. */
export function zahod(id) {
  var f = fronta();
  if (!f[id] || f[id].konec) return;
  delete f[id];
  ulozFrontu(f);
}

// Nové nepovinné parametry (071: záznam, časy z telefonu). Server bez 071
// funkci s nimi nezná (404) — pak znovu jen se základními.
async function rpcSNahradou(funkce, zaklad, nove) {
  if (!Object.keys(nove).length) return await rpc(funkce, zaklad);
  try {
    return await rpc(funkce, Object.assign({}, zaklad, nove));
  } catch (e) {
    if (kodChyby(e) !== 404) throw e;
    return await rpc(funkce, zaklad);
  }
}

function cas(ms) { return typeof ms === 'number' && isFinite(ms) ? new Date(ms).toISOString() : null; }

/** Nové parametry jen s tím, co je (prázdné se neposílají). */
export function noveParametry(zaznam, zacatek, konec) {
  var n = {};
  if (typeof zaznam === 'string' && zaznam) n.p_zaznam = zaznam;
  if (cas(zacatek)) n.p_zacatek = cas(zacatek);
  if (cas(konec)) n.p_konec = cas(konec);
  return n;
}

/**
 * Nastavení pro Jadro.zaloz z pravidel pořadatele, nebo null — pravidla,
 * která web neumí (pak jen aplikace). Neznámou hodnotu nehádat
 * (ponauceni.md, 18): radši odmítnout než počítat podle jiných pravidel.
 */
export function nastaveniZapasu(z, jmenoBarvy) {
  var p = z.pravidla || {};
  var format = p.format || 'klasicky';
  var shoda = p.shoda || 'star_point';
  if (['klasicky', 'americano'].indexOf(format) < 0) return null;
  if (['star_point', 'vyhoda', 'golden_point'].indexOf(shoda) < 0) return null;
  var tym = function (hraci, barva) {
    var h = (hraci || []).map(function (x) { return typeof x === 'string' ? x : (x && x.jmeno) || ''; })
      .map(function (x) { return x.replace(/\|/g, '').trim(); }).filter(Boolean).slice(0, 2);
    return { barva: barva, hraci: h.length ? h : [jmenoBarvy[barva]] };
  };
  return {
    format: format, shoda: shoda,
    sety: Math.min(3, Math.max(1, Number(p.sety) || 2)),
    superTieBreak: p.super_tie_break === true,
    americanoDo: Math.min(99, Math.max(4, Number(p.americano_do) || 24)),
    // Podle FIP se při 6:6 hraje tie-break, nikdo se neptá (jako aplikace).
    ptatSeNaTieBreak: false,
    tymy: [tym(z.tym_a, 'MODRA'), tym(z.tym_b, 'CERVENA')],
    podavaTym: 0, podavaHrac: 0, volitPodani: true,
  };
}

// ------------------------------------------------ fronta odesílání
// {id zápasu: {skore, konec: null | 'dohrano' | důvod, potvrdit: null | true | false,
//   krok?: 'potvrd' (konec prošel, zbývá potvrzení), nejisty?: true (odpověď na konec nedošla),
//   zaznam?, zacatek?, konecCas? (071: záznam a časy z telefonu, kontrola 13)}}
var KLIC = 'skoretap.fedFronta';
// Plné úložiště: fronta se drží v paměti, ať výsledek odejde aspoň do
// zavření stránky. Dřív to tu komentář sliboval, ale zápis se jen tiše
// zahodil. Vrací se vždycky kopie — `uprav` a `odesli` porovnávají starý
// a nový stav a se sdíleným objektem by se nic neuložilo. (kontrola 8)
var vPameti = null;
function fronta() {
  if (vPameti) return JSON.parse(JSON.stringify(vPameti));
  try { return JSON.parse(localStorage.getItem(KLIC) || '{}') || {}; } catch (e) { return {}; }
}
function ulozFrontu(f) {
  vPameti = JSON.parse(JSON.stringify(f));
  try { localStorage.setItem(KLIC, JSON.stringify(f)); vPameti = null; } catch (e) { /* plná paměť: zůstane v RAM */ }
}

/**
 * Stav po bodu. Přepíše starší, který ještě neodešel. [zaznam] (text
 * zápasu pro převzetí jiným telefonem) a [zacatek] (ms prvního bodu) jsou
 * nepovinné (071). (kontrola 13, 8. 12. 2026)
 */
export function posliStav(id, skore, zaznam, zacatek) {
  var f = fronta();
  // Konec, který už čeká, se stavem nepřepisuje (po konci se nehraje).
  if (f[id] && f[id].konec) return;
  f[id] = { skore: skore, konec: null, potvrdit: null };
  if (zaznam) f[id].zaznam = zaznam;
  if (zacatek) f[id].zacatek = zacatek;
  ulozFrontu(f);
  odesli();
}

/**
 * Konec zápasu: [duvod] null = dohráno; [potvrdit] null = pořadatel
 * potvrzení nechce (nebo se odesílá bez něj). [casy] {zacatek, konec} v ms
 * z telefonu, nepovinné (071).
 */
export function posliKonec(id, skore, duvod, potvrdit, casy) {
  var f = fronta();
  f[id] = { skore: skore, konec: duvod || 'dohrano', potvrdit: potvrdit };
  if (casy && casy.zacatek) f[id].zacatek = casy.zacatek;
  if (casy && casy.konec) f[id].konecCas = casy.konec;
  ulozFrontu(f);
  odesli();
}

var bezi = false;
var poOdeslani = null; // (id, ok) → stránka se dozví, že zápis už nejde
export function priOdmitnuti(f) { poOdeslani = f; }
// Konec po ztracené odpovědi server podruhé odmítl a potvrzení soupeře
// v tom není: konec nejspíš prošel napoprvé. Hráči se nemá říct „zápis už
// nejde", ale neutrálně „výsledek je u pořadatele" (kontrola 2, 5. 12. 2026).
var uPoradatele = null; // (id) → stránka ukáže neutrální zprávu
export function priUPoradatele(f) { uPoradatele = f; }

// Změna položky fronty, pokud ji mezitím nic nepřepsalo. Mění i `c`, aby
// se na konci dala porovnat s tím, co ve frontě leží.
function uprav(id, c, zmena) {
  var puvodni = JSON.stringify(c);
  Object.assign(c, zmena);
  var nyni = fronta();
  if (nyni[id] && JSON.stringify(nyni[id]) === puvodni) { nyni[id] = c; ulozFrontu(nyni); }
}

// Konec a potvrzení soupeřem jsou dva kroky. Dřív šly jako jeden: když
// konec prošel a potvrzení (nebo odpověď na konec) se ztratilo, další
// pokus dostal od serveru „false" (zápas už je dohraný), položka se
// zahodila, potvrzení soupeře se ztratilo a hráč viděl, že zápis už nejde
// (kontrola 5. 12. 2026). Teď si fronta pamatuje, že konec prošel
// (`krok: 'potvrd'`), a když odpověď na konec nedošla (`nejisty`), ověří
// to potvrzením.
async function odesliKonec(id, c) {
  if (c.krok !== 'potvrd') {
    var ok;
    try {
      ok = await rpcSNahradou('fed_app_konec', {
        p_zapas: id, p_skore: c.skore, p_tabule: '', p_prubeh: null,
        p_duvod: c.konec === 'dohrano' ? null : c.konec,
      }, noveParametry(null, c.zacatek, c.konecCas));
    } catch (e) {
      // Bez odpovědi nevíme, jestli konec na server došel.
      if (!odmitnutoServerem(e)) uprav(id, c, { nejisty: true });
      throw e;
    }
    if (!ok) {
      // Odmítnutý konec po ztracené odpovědi: možná prošel napoprvé.
      // Když jde potvrdit, prošel (potvrdit jde jen dohraný zápas).
      if (c.nejisty && c.potvrdit !== null) return (await rpc('fed_app_potvrd', { p_zapas: id, p_ano: c.potvrdit })) === true;
      return c.nejisty ? 'u_poradatele' : false;
    }
    if (c.potvrdit === null) return true;
    uprav(id, c, { krok: 'potvrd' });
  }
  // „false" tady znamená, že potvrzovat už nejde (po hodině, už potvrzeno)
  // — výsledek je ale zapsaný, hráči se nic nehlásí.
  await rpc('fed_app_potvrd', { p_zapas: id, p_ano: c.potvrdit });
  return true;
}

export async function odesli() {
  if (bezi) return;
  bezi = true;
  try {
    var f = fronta();
    for (var id in f) {
      var c = f[id];
      var ok;
      try {
        if (!c.konec) {
          ok = await rpcSNahradou('fed_app_stav', { p_zapas: id, p_skore: c.skore, p_tabule: '', p_prubeh: null },
            noveParametry(c.zaznam, c.zacatek, null));
        } else {
          ok = await odesliKonec(id, c);
        }
      } catch (e) {
        // Server zápis trvale odmítl (400, 403, 413…): opakovat nemá smysl,
        // jinak by fronta stála navždy. Bez signálu, odhlášený, 503 „zkus
        // později", 429, 408, 404 nebo 5xx: zkusit znovu (logika.js).
        if (!odmitnutoServerem(e)) break;
        // Odmítnutí není „zápas převzal jiný telefon" — to server říká
        // odpovědí false (fed_app_stav / fed_app_konec: nejsi zapisovatel
        // nebo zápas už neběží). Položka se zahodí bez hlášky o převzetí.
        // (kontrola 8, 6. 12. 2026)
        ok = 'odmitnuto';
      }
      // Mezitím mohl přijít novější stav — smaže se jen to, co odešlo.
      var nyni = fronta();
      if (nyni[id] && JSON.stringify(nyni[id]) === JSON.stringify(c)) { delete nyni[id]; ulozFrontu(nyni); }
      if (ok === false && poOdeslani) poOdeslani(id);
      if (ok === 'u_poradatele' && uPoradatele) uPoradatele(id);
    }
  } finally {
    bezi = false;
    // Stránka si překreslí „odesláno / čeká na signál".
    window.dispatchEvent(new Event('skoretap-fed'));
  }
}

/** Kolik zápasů čeká na odeslání. */
export function ceka() { return Object.keys(fronta()).length; }

/** Čeká ještě něco ze zápasu [id] (id na serveru) na odeslání? */
export function cekaZapas(id) { return !!(id && fronta()[id]); }

setInterval(odesli, 5000);
window.addEventListener('online', odesli);
