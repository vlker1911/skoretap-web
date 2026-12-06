// Přihlášení na skoretap.com — společné pro Můj účet (ucet.html) a webovou
// verzi (app/), 17. 11. 2026. Relace leží jen v tomhle prohlížeči
// (localStorage), obnovuje se sama. Rozhodnutí 051.
//
// Veřejný klíč aplikace je veřejný schválně (jde i v aplikaci), sám nic
// neotevře; data hlídá databáze (RLS).
export var SERVER = 'https://pvnajakrgtbzbuqxjecx.supabase.co';
export var KLIC = 'sb_publishable_F83Okmt0lTt-6-xjRm2GJg_AbPUGTJH';
var ULOZISTE = 'skoretap.ucet';

export function relace() { try { return JSON.parse(localStorage.getItem(ULOZISTE) || 'null'); } catch (e) { return null; } }
export function ulozRelaci(r) {
  try {
    if (r) {
      localStorage.setItem(ULOZISTE, JSON.stringify(r));
      // Data bez majitele (starší verze stránky) patří tomu, kdo je přihlášený.
      if (!localStorage.getItem(VLASTNIK)) prevezmiData(localStorage, uzivatelZKlice(r.pristup), false);
    } else { localStorage.removeItem(ULOZISTE); localStorage.removeItem('skoretap.jmeno'); }
  } catch (e) { /* bez paměti */ }
}

// ------------------------------------------------ čí jsou data v prohlížeči
// Zápasy, jména z přípravy a fronty k odeslání patří účtu, který tu byl
// přihlášený. Po odhlášení zůstanou (bez signálu se k nim hráč musí
// dostat), ale když se přihlásí JINÝ účet, musí zmizet — jinak by fronta
// zveřejnění účtu A odešla pod účtem B. Jako v aplikaci. (kontrola 7, 6. 12. 2026)
var VLASTNIK = 'skoretap.vlastnik';
// Loga ve fotostudiu (klub, sponzoři) patří taky účtu — jiný hráč na
// sdíleném telefonu je nemá dostat. (kontrola 8, 6. 12. 2026)
export var DATA_UCTU = ['skoretap.zapasy', 'skoretap.priprava', 'skoretap.webFronta', 'skoretap.zrusit', 'skoretap.fedFronta', 'skoretap.loga'];

// Id účtu (sub) z přístupového klíče; null, když se nedá přečíst.
export function uzivatelZKlice(jwt) {
  try {
    var cast = String(jwt).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    while (cast.length % 4) cast += '=';
    var sub = JSON.parse(atob(cast)).sub;
    return typeof sub === 'string' && sub ? sub : null;
  } catch (e) { return null; }
}

function maObsah(hodnota) { return hodnota != null && hodnota !== '' && hodnota !== '[]' && hodnota !== '{}' && hodnota !== 'null'; }

// Leží tu data jiného účtu, než který se právě přihlašuje?
export function cizaData(uloziste, novy) {
  var majitel = uloziste.getItem(VLASTNIK);
  if (!majitel || !novy || majitel === novy) return false;
  return DATA_UCTU.some(function (k) { return maObsah(uloziste.getItem(k)); });
}

// Data teď patří účtu [novy]; [smazat] = data předchozího účtu pryč.
export function prevezmiData(uloziste, novy, smazat) {
  if (smazat) DATA_UCTU.forEach(function (k) { uloziste.removeItem(k); });
  if (novy) uloziste.setItem(VLASTNIK, novy);
}

// Starší přihlášení bez zapsaného majitele: zapsat hned při načtení.
try { var r0 = relace(); if (r0 && !localStorage.getItem(VLASTNIK)) prevezmiData(localStorage, uzivatelZKlice(r0.pristup), false); } catch (e) { /* bez paměti */ }

// Říká server jasně, že obnovovací klíč neplatí? Jen tehdy se smí relace
// smazat. Dřív ji smazala každá chyba (500, 502, 429, přihlašovací Wi-Fi
// 511…) a hráč se bez signálu nedostal k zápasům — proti 053.
// (kontrola 2, 5. 12. 2026)
var KLIC_NEPLATI = ['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired', 'user_not_found', 'user_banned'];
export function obnovaNeplati(status, telo) {
  if (status !== 400 && status !== 401) return false;
  var d = telo && typeof telo === 'object' ? telo : {};
  if (d.error === 'invalid_grant') return true;
  if (KLIC_NEPLATI.indexOf(d.error_code) >= 0) return true;
  var text = [d.error, d.error_description, d.msg, d.message].filter(Boolean).join(' ');
  return /refresh token/i.test(text) && /(not found|revoked|invalid|already used|expired)/i.test(text);
}

// Platný přístupový klíč, nebo null (nepřihlášený). Bez signálu nebo při
// chybě serveru vyhodí chybu — relace se tím nesmaže, smaže ji jen jasné
// odmítnutí obnovovacího klíče (obnovaNeplati). [vynutit] obnoví i klíč,
// který ještě vypadá platně (po 401 ze serveru).
var obnovaBezi = null;
export async function platnyPristup(vynutit) {
  var r = relace();
  if (!r) return null;
  if (!vynutit && r.platiDo - 60000 > Date.now()) return r.pristup;
  // Dvě souběžné obnovy téhož klíče by si ho navzájem zneplatnily.
  if (!obnovaBezi) obnovaBezi = obnov(r).finally(function () { obnovaBezi = null; });
  return obnovaBezi;
}
async function obnov(r) {
  var odp = await fetch(SERVER + '/auth/v1/token?grant_type=refresh_token', {
    method: 'POST', headers: { apikey: KLIC, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: r.obnova })
  });
  if (!odp.ok) {
    var telo = null;
    try { telo = await odp.json(); } catch (e) { /* není JSON: přihlašovací Wi-Fi, proxy */ }
    if (!obnovaNeplati(odp.status, telo)) throw new Error('obnova ' + odp.status);
    // Mezitím mohla relaci obnovit jiná karta — pak platí ta nová.
    var ted = relace();
    if (ted && ted.obnova !== r.obnova) return ted.pristup;
    ulozRelaci(null);
    return null;
  }
  var d = await odp.json();
  ulozRelaci({ pristup: d.access_token, obnova: d.refresh_token, platiDo: Date.now() + (d.expires_in || 3600) * 1000 });
  return d.access_token;
}

// Požadavek na server jako přihlášený. Na 401 se nejdřív jednou obnoví
// klíč a zkusí znovu; za odhlášeného se hráč považuje, až když ani to
// neprojde. Bez relace vyhodí 'odhlasen'. (kontrola 2, 5. 12. 2026)
export async function zadost(url, init) {
  var pristup = await platnyPristup();
  if (!pristup) throw new Error('odhlasen');
  var posli = function (k) {
    var h = Object.assign({}, (init && init.headers) || {}, { apikey: KLIC, Authorization: 'Bearer ' + k });
    return fetch(url, Object.assign({}, init || {}, { headers: h }));
  };
  var odp = await posli(pristup);
  if (odp.status !== 401) return odp;
  pristup = await platnyPristup(true);
  if (!pristup) throw new Error('odhlasen');
  odp = await posli(pristup);
  if (odp.status === 401) { ulozRelaci(null); throw new Error('odhlasen'); }
  return odp;
}

// Volání funkce v databázi jako přihlášený. Vrací odpověď jako JSON.
export async function rpc(funkce, telo) {
  var odp = await zadost(SERVER + '/rest/v1/rpc/' + funkce, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(telo)
  });
  if (!odp.ok) throw new Error('chyba ' + odp.status);
  var text = await odp.text();
  return text ? JSON.parse(text) : null;
}
