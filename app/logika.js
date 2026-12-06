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
