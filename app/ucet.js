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

// Server odmítl obnovit přihlášení, které tu bylo (hráč se sám neodhlásil).
// Webová verze pak nezamkne počítání povinnou obrazovkou, jen ukáže „Přihlas
// se znovu" — zápas nikdy nečeká na síť (053). Odhlášení i nové přihlášení
// značku smažou. (kontrola 12, 7. 12. 2026)
var ZTRACENO = 'skoretap.ztraceno';
export function prihlaseniZtraceno() { try { return !relace() && localStorage.getItem(ZTRACENO) === '1'; } catch (e) { return false; } }

// Odhlášení jen tohoto zařízení: bez scope=local Supabase odhlásí všechna
// zařízení účtu, i aplikaci v telefonu. (kontrola 12, 7. 12. 2026)
export var ODHLASENI = '/auth/v1/logout?scope=local';
export function odhlasNaServeru(pristup) {
  return fetch(SERVER + ODHLASENI, { method: 'POST', headers: { apikey: KLIC, Authorization: 'Bearer ' + pristup } }).catch(function () {});
}

export function ulozRelaci(r) {
  try { localStorage.removeItem(ZTRACENO); } catch (e) { /* bez paměti */ }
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
export var KLIC_VLASTNIK = VLASTNIK;
export var KLIC_RELACE = ULOZISTE;
export function vlastnik() { try { return localStorage.getItem(VLASTNIK); } catch (e) { return null; } }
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
// Pauza před druhým pokusem o obnovu, když spadlo spojení. (kontrola 12)
export var OPAKOVANI_OBNOVY_MS = 1500;
async function obnov(r) {
  var posli = function () {
    return fetch(SERVER + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: { apikey: KLIC, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: r.obnova })
    });
  };
  var odp;
  try {
    odp = await posli();
  } catch (e) {
    // Spadlé spojení: server mohl klíč vyměnit a odpověď se ztratila. Hned
    // ještě jednou se stejným klíčem — Supabase ho pár vteřin po výměně
    // přijme; příští obnova by jím jinak hráče odhlásila. (kontrola 12, 7. 12. 2026)
    await new Promise(function (h) { setTimeout(h, OPAKOVANI_OBNOVY_MS); });
    odp = await posli();
  }
  if (!odp.ok) {
    var telo = null;
    try { telo = await odp.json(); } catch (e) { /* není JSON: přihlašovací Wi-Fi, proxy */ }
    if (!obnovaNeplati(odp.status, telo)) throw new Error('obnova ' + odp.status);
    // Mezitím mohla relaci obnovit jiná karta — pak platí ta nová.
    var ted = relace();
    if (ted && ted.obnova !== r.obnova) return ted.pristup;
    // Odhlásil se mezitím sám (nebo jiný účet): nic neznačit.
    if (!ted) return null;
    ulozRelaci(null);
    try { localStorage.setItem(ZTRACENO, '1'); } catch (e) { /* bez paměti */ }
    return null;
  }
  var d = await odp.json();
  // Mezitím odhlášeno nebo přihlášený jiný účet (i v jiné kartě): starou
  // relaci nevzkřísit. (kontrola 12, 7. 12. 2026)
  var nyni = relace();
  if (!nyni || nyni.obnova !== r.obnova) return nyni ? nyni.pristup : null;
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
  // Obnova prošla a server odmítá i nový klíč: chyba, ne odhlášení — relace
  // zůstane (třeba chvilková chyba serveru). Bez kódu „chyba NNN", ať se
  // zpráva z fronty nezahodí jako trvale odmítnutá. (kontrola 12, 7. 12. 2026)
  if (odp.status === 401) throw new Error('neprijato 401');
  return odp;
}

// Volání funkce v databázi jako přihlášený. Vrací odpověď jako JSON.
export async function rpc(funkce, telo) {
  var odp = await zadost(SERVER + '/rest/v1/rpc/' + funkce, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(telo)
  });
  if (!odp.ok) {
    // Text chyby zůstává „chyba NNN" (podle něj se rozhoduje o opakování);
    // navíc `kod` a `zprava` z těla PostgRESTu, ať stránka umí říct proč
    // (převzetí zápasu federace, 071). (kontrola 13, 8. 12. 2026)
    var e = new Error('chyba ' + odp.status);
    try { var j = JSON.parse(await odp.text()); e.kod = j && j.code; e.zprava = j && j.message; } catch (x) { /* bez těla */ }
    throw e;
  }
  var text = await odp.text();
  return text ? JSON.parse(text) : null;
}
