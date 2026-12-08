// Čistá rozhodnutí webové verze — bez stránky a bez sítě, ať se dají
// otestovat (nastroje/logika-webu.test.mjs). Kontrola 8, 6. 12. 2026.

// ------------------------------------------------ chyby serveru
// rpc() v ucet.js hází „chyba NNN". Zkouší se znovu, co je jen dočasné:
// 503 (server: hodinový limit, příliš časté zápisy — sqlstate PT503),
// 429, 408, 404 (funkce na serveru při nasazení chvíli chybí — jako
// aplikace, ZapasViewModel.odmitnutoServerem) a každá 5xx. Bez kódu
// (bez signálu, odhlášený) taky. Zahodit jde jen jiná 4xx: tu server
// nevezme ani napodruhé (413 trvalý limit, 400, 403…).
export function kodChyby(e) {
  var m = /^chyba (\d{3})/.exec(String((e && e.message) || e || ''));
  return m ? Number(m[1]) : null;
}
export function zkusitZnovu(kod) {
  if (kod == null) return true;
  if (kod === 404 || kod === 408 || kod === 429) return true;
  return kod < 400 || kod >= 500;
}
/** Server zprávu trvale odmítl — opakovat nemá smysl. */
export function odmitnutoServerem(e) {
  var k = kodChyby(e);
  return k != null && !zkusitZnovu(k);
}

/**
 * Co říct hráči, když zveřejnění neprošlo. Dřív „bez signálu" i „server
 * nebere" hlásily totéž „čeká na signál" a trvalé odmítnutí slibovalo
 * „zkus to později". (kontrola 13, 8. 12. 2026)
 *  'ucet'       odhlášený — odejde po novém přihlášení
 *  'bezSignalu' prohlížeč je offline nebo fetch vůbec nedošel (TypeError)
 *  'server'     server teď nebere (503, 429, 5xx…) — zkouší se dál
 *  'chyba'      server zprávu trvale odmítl — opakovat jen ručně
 * [online] = navigator.onLine (false = určitě bez sítě).
 */
export function stavZverejneni(e, online) {
  if (odmitnutoServerem(e)) return 'chyba';
  if (online === false) return 'bezSignalu';
  if (e && e.message === 'odhlasen') return 'ucet';
  if (chybaSite(e)) return 'bezSignalu';
  return 'server';
}

/**
 * fetch nedošel na server (Chrome „Failed to fetch", Safari „Load failed",
 * Firefox „NetworkError…"). Jiný TypeError je chyba v kódu, ne signál.
 */
export function chybaSite(e) {
  return !!e && e.name === 'TypeError' && /fetch|network|load failed/i.test(String(e.message || ''));
}

/**
 * Hláška stránek turnajů a federací místo „Něco se nepovedlo (chyba 409)".
 * Vrací druh: 'bezPripojeni', 'odhlasen' (stránka přesměruje na přihlášení),
 * 'konflikt' (409), 'opravneni' (403), 'kod' (hláška jádra turnajů s e.kod),
 * jinak 'chyba'. (kontrola 13, 8. 12. 2026)
 */
export function druhChyby(e, online) {
  if (e && e.message === 'odhlasen') return 'odhlasen';
  if (chybaSite(e) || (online === false && kodChyby(e) == null && !(e && e.kod))) return 'bezPripojeni';
  var k = kodChyby(e);
  if (k === 409) return 'konflikt';
  if (k === 403) return 'opravneni';
  if (e && typeof e.kod === 'string' && e.kod) return 'kod';
  return 'chyba';
}

// ------------------------------------------------ kolik zápasů v telefonu
// Dřív `slice(0, 30)` při každém uložení zahodil nejstarší zápas — i
// rozehraný, zveřejněný (ten pak už nikdy nešlo stáhnout z webu) nebo
// turnajový s neodeslaným výsledkem. Teď odejde jen dohraný, nezveřejněný
// a úplně odeslaný. Když by chráněných bylo moc (nad TVRDY_LIMIT), smí
// odejít i dohraný zveřejněný — ale jen se žádostí o stažení z webu.
export var NEJVIC_ZAPASU = 30;
export var TVRDY_LIMIT = 60;

function naWebu(x) { return !!(x.web && x.web.zapnuto); }
function turnajCeka(x) { return !!(x.fed && !x.fed.odeslano && !x.fed.odebrano); }

/**
 * [zapasy] od nejnovějšího. [ceka](x) = něco o zápase ještě čeká na
 * odeslání (fronta webu nebo turnaje). Vrací { nechat, zrusit } —
 * [zrusit] jsou id zveřejněných zápasů, které se musí stáhnout z webu.
 */
export function orezZapasy(zapasy, ceka, nejvic, tvrdy) {
  nejvic = nejvic || NEJVIC_ZAPASU;
  tvrdy = tvrdy || TVRDY_LIMIT;
  ceka = ceka || function () { return false; };
  var nechat = zapasy.slice();
  var zrusit = [];
  var i, x;
  for (i = nechat.length - 1; i >= 0 && nechat.length > nejvic; i--) {
    x = nechat[i];
    if (!x.dohrano || naWebu(x) || turnajCeka(x) || ceka(x)) continue;
    nechat.splice(i, 1);
  }
  for (i = nechat.length - 1; i >= 0 && nechat.length > tvrdy; i--) {
    x = nechat[i];
    if (!x.dohrano || !naWebu(x) || turnajCeka(x) || ceka(x)) continue;
    nechat.splice(i, 1);
    zrusit.push(x.id);
  }
  return { nechat: nechat, zrusit: zrusit };
}

// ------------------------------------------------ pořadí zpráv pro web
// Server starší pořadí nevezme. Pořadí se drží v paměti; uložené
// a čekající ve frontě jsou jen záloha — při plném úložišti se nové
// pořadí nezapsalo a každá další zpráva by nesla totéž staré číslo.
export function dalsiPoradi(vPameti, ulozene, veFronte) {
  return Math.max(Number(vPameti) || 0, Number(ulozene) || 0, Number(veFronte) || 0) + 1;
}

// ------------------------------------------------ hlas
// Celá jazyková značka pro čtení skóre: iPhone s „de" někdy vybere
// hlas jiného jazyka; s „de-DE" a vybraným hlasem ne.
export var ZNACKY_HLASU = {
  cs: 'cs-CZ', en: 'en-GB', de: 'de-DE', es: 'es-ES', fr: 'fr-FR', it: 'it-IT', pt: 'pt-PT', nl: 'nl-NL',
  sv: 'sv-SE', da: 'da-DK', nb: 'nb-NO', fi: 'fi-FI', pl: 'pl-PL', sk: 'sk-SK', hu: 'hu-HU', ro: 'ro-RO',
  hr: 'hr-HR', sl: 'sl-SI', el: 'el-GR', tr: 'tr-TR', uk: 'uk-UA', ar: 'ar-SA', ja: 'ja-JP', zh: 'zh-CN',
  id: 'id-ID', ru: 'ru-RU',
};
export function znackaHlasu(k) { return ZNACKY_HLASU[k] || k; }

var STEJNE = { nb: ['nb', 'no', 'nn'], id: ['id', 'in'] };
function jazykHlasu(h) { return String((h && h.lang) || '').replace(/_/g, '-').toLowerCase(); }

/** Hlas pro jazyk [k]: přesná značka (de-DE), jinak stejný jazyk (de-AT). Výchozí a v telefonu mají přednost. */
export function vyberHlas(hlasy, k) {
  var seznam = Array.prototype.slice.call(hlasy || []);
  var presne = znackaHlasu(k).toLowerCase();
  var jazyky = STEJNE[k] || [k];
  var kandidati = seznam.filter(function (h) { return jazykHlasu(h) === presne; });
  if (!kandidati.length) kandidati = seznam.filter(function (h) { return jazyky.indexOf(jazykHlasu(h).split('-')[0]) >= 0; });
  if (!kandidati.length) return null;
  return kandidati.filter(function (h) { return h.default; })[0]
    || kandidati.filter(function (h) { return h.localService; })[0]
    || kandidati[0];
}

// ------------------------------------------------ minuty jako v aplikaci
// Casy.minuty a Casy.poUsecich (core-score): na nejbližší celou minutu,
// bez spodní hranice, a úseky (sety, gemy) se nezaokrouhlují každý zvlášť,
// ale po hranicích — součet pak sedí na celek. Dřív web dával každému setu
// aspoň minutu a zaokrouhloval zvlášť, takže součet neseděl s „celkem"
// a lišil se od telefonu. (kontrola 9, 6. 12. 2026)

/** Sekundy na celé minuty (Casy.minuty). */
export function minuty(s) { return s > 0 ? Math.floor((s + 30) / 60) : 0; }

/** Úseky v sekundách na minuty, jejichž součet sedí na celek (Casy.poUsecich). */
export function poUsecich(useky) {
  var beh = 0, minule = 0;
  return (useky || []).map(function (u) {
    beh += u > 0 ? u : 0;
    var ted = minuty(beh);
    var rozdil = ted - minule;
    minule = ted;
    return rozdil;
  });
}

// ------------------------------------------------ zápas turnaje (071)
// Kontrola 13, 8. 12. 2026: převzetí rozehraného zápasu jiným telefonem
// pokračuje ze záznamu na serveru, ne od 0:0. Stejná pravidla jako
// aplikace (sync ZapasFederace.zaznamProServer).

/** Nejdelší záznam, který server přijme (fed_zapasy.zaznam). */
export var ZAZNAM_NEJVIC = 100000;

/**
 * Text zápasu (Jadro.uloz, tvar Ulozeni) pro server: bez klíče zveřejnění
 * (sdileni), tepu (ucastnik, vzorky), majitele (ja) a klubu. Null = moc dlouhý.
 */
export function zaznamProServer(text) {
  var ven = String(text || '').split('\n').filter(function (r) {
    return !['sdileni', 'ucastnik', 'vzorky', 'ja', 'klub'].some(function (k) { return r === k || r.indexOf(k + ' ') === 0; });
  }).join('\n');
  return ven.length <= ZAZNAM_NEJVIC ? ven : null;
}

/**
 * První a poslední bod z řádku `casy` (absolutní začátek, pak rozdíly v ms).
 * {zacatek, konec} v ms, nebo null — zápas bez časů.
 */
export function casyZeZaznamu(text) {
  var r = String(text || '').split('\n').filter(function (x) { return x.indexOf('casy ') === 0; })[0];
  if (!r) return null;
  var c = r.slice(5).trim().split(/\s+/).map(Number);
  if (!c.length || c.some(function (x) { return !isFinite(x); })) return null;
  var konec = c.reduce(function (a, b) { return a + b; }, 0);
  return { zacatek: c[0], konec: konec };
}

/** 0:0 bez bodů (strojové skóre federace) — před prvním bodem se nic neposílá. */
export function skorePrazdne(s) {
  if (!s) return true;
  var nula = function (x) { return x == null || String(x) === '0' || String(x) === ''; };
  var sety = Array.isArray(s.sety) ? s.sety : [];
  if (sety.some(function (x) { return Array.isArray(x) && (!nula(x[0]) || !nula(x[1])); })) return false;
  return !(Array.isArray(s.body) && s.body.some(function (x) { return !nula(x); }));
}

/**
 * Proč server převzetí odmítl (zpráva z fed_app_prevezmi, 071) → klíč textu.
 * Starší server zprávu nemá: obsazeno jako dřív.
 */
export function duvodPrevzeti(zprava) {
  return ({
    zapas_skoncil: 'fedSkoncil', zapas_zrusen: 'fedNeplati', zapas_nenalezen: 'fedNeplati',
    federace_vypnuta: 'fedVypnuta', bez_prubehu: 'fedBezPrubehu'
  })[zprava] || 'fedObsazeno';
}

/**
 * Kolik gemů je v souhrnu jednoho zápasu (Jadro.souhrnZapasu): sety
 * a rozehraný set. Super tie-break je v `sety` jako jeho body (10:8),
 * gemy to nejsou — dřív se z něj v Mém účtu počítalo 18 gemů. Příznak
 * `stb` (pravidla: super tie-break místo rozhodujícího setu) rozhoduje,
 * když ho souhrn má; bez něj odhad: poslední set nad 7 gemů při
 * vyrovnaných setech. (kontrola 14, 8. 12. 2026)
 */
export function gemuZeSouhrnu(s) {
  if (!s) return 0;
  var sety = Array.isArray(s.sety) ? s.sety : [];
  var jeStb = function (st, i) {
    if (i !== sety.length - 1) return false;
    if (s.stb === false) return false;
    var a = 0, b = 0;
    sety.slice(0, i).forEach(function (x) { if (x[0] > x[1]) a++; else if (x[1] > x[0]) b++; });
    if (a !== b || a === 0) return false;
    return s.stb === true || Math.max(st[0], st[1]) > 7;
  };
  var zSetu = sety.reduce(function (b, st, i) { return b + (jeStb(st, i) ? 0 : st[0] + st[1]); }, 0);
  var t = Array.isArray(s.tymy) ? s.tymy : [];
  return zSetu + ((t[0] && t[0].gemy) || 0) + ((t[1] && t[1].gemy) || 0);
}

/**
 * Odložené volání: `naplanuj` spustí [fn] až po [ms] klidu (poslední
 * vyhraje), `hned` hned a zruší čekající, `dopis` spustí jen čekající.
 * Zpráva pro web se u dlouhého zápasu skládá půl vteřiny (3000 tahů) —
 * po každém bodu by zdržela kreslení. (kontrola 14, 8. 12. 2026)
 * [casovac] jen pro testy: { set, clear } místo setTimeout/clearTimeout.
 */
export function odkladac(fn, ms, casovac) {
  var set = (casovac && casovac.set) || function (f, m) { return setTimeout(f, m); };
  var clear = (casovac && casovac.clear) || function (x) { clearTimeout(x); };
  var t = null;
  var zrus = function () { if (t !== null) { clear(t); t = null; } };
  return {
    naplanuj: function () { zrus(); t = set(function () { t = null; fn(); }, ms); },
    hned: function () { zrus(); fn(); },
    dopis: function () { if (t !== null) { zrus(); fn(); } },
    zrus: zrus,
    ceka: function () { return t !== null; }
  };
}
