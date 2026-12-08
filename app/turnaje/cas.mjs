// Čas turnaje v pásmu místa konání (kontrola 12, 7. 12. 2026).
//
// Turnaj se hraje na jednom místě a jeho hodiny jsou hodiny toho místa.
// Dřív se čas zadával i ukazoval v pásmu prohlížeče toho, kdo se zrovna
// dívá: pořadatel na Kanárech zadal pražský turnaj na 9:00 a uložilo se
// 10:00 pražského času; e-mail hráčům (pásmo z počítače pořadatele) psal
// 9:00 a televize v klubu nastavená na UTC ukazovala 8:00.
//
// Pásmo je v nastavení turnaje (nastaveni.pasmo, jméno IANA, např.
// „Europe/Prague"); server podle něj píše e-maily (migrace 028, 031).
// Všechno tady je čisté, bez stránky — testy v nastroje/turnaje.test.mjs.

const MIN = 60000;

/** Pásmo prohlížeče, nebo null, když ho prohlížeč neprozradí. */
export function pasmoProhlizece() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch (e) { return null; }
}

/** Zná prohlížeč (nebo Node) tohle pásmo? */
export function platnePasmo(pasmo) {
  if (!pasmo || typeof pasmo !== 'string') return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: pasmo }); return true; } catch (e) { return false; }
}

/**
 * Pásmo turnaje: uložené, když je platné; jinak pásmo prohlížeče
 * (starší turnaje se zadávaly v pásmu prohlížeče pořadatele); jinak Praha.
 */
export function pasmoTurnaje(nastaveni) {
  const p = nastaveni && nastaveni.pasmo;
  if (platnePasmo(p)) return p;
  return pasmoProhlizece() || 'Europe/Prague';
}

// Pásmo, které se nabídne, když prohlížeč seznam pásem nemá (Safari < 15.4,
// starší Chrome). Jen hlavní pásma, kde se hraje padel.
const ZAKLADNI = [
  'Europe/Prague', 'Europe/Bratislava', 'Europe/Vienna', 'Europe/Berlin', 'Europe/Warsaw', 'Europe/Budapest',
  'Europe/Rome', 'Europe/Paris', 'Europe/Brussels', 'Europe/Amsterdam', 'Europe/Zurich', 'Europe/Madrid',
  'Europe/Lisbon', 'Atlantic/Canary', 'Europe/London', 'Europe/Dublin', 'Europe/Stockholm', 'Europe/Oslo',
  'Europe/Copenhagen', 'Europe/Helsinki', 'Europe/Athens', 'Europe/Bucharest', 'Europe/Sofia', 'Europe/Istanbul',
  'Europe/Kyiv', 'Asia/Dubai', 'Asia/Qatar', 'Asia/Riyadh', 'Africa/Cairo', 'America/New_York', 'America/Chicago',
  'America/Los_Angeles', 'America/Mexico_City', 'America/Argentina/Buenos_Aires', 'America/Sao_Paulo', 'Australia/Sydney', 'UTC'
];

/**
 * Pásma na výběr: celý seznam prohlížeče (Intl.supportedValuesOf), ve
 * starším prohlížeči základní seznam. Pásma v `navic` (uložené pásmo,
 * pásmo prohlížeče) jsou v seznamu vždycky.
 */
export function seznamPasem(navic = []) {
  let vse = null;
  try { if (typeof Intl.supportedValuesOf === 'function') vse = Intl.supportedValuesOf('timeZone'); } catch (e) { vse = null; }
  const ven = new Set((vse && vse.length ? vse : ZAKLADNI).filter(platnePasmo));
  for (const p of navic) if (platnePasmo(p)) ven.add(p);
  return [...ven].sort();
}

/** Části data a času v pásmu (rok, měsíc 1–12, den, hodina 0–23, minuta, vteřina). */
function casti(ms, pasmo) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: pasmo, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric'
  });
  const o = {};
  for (const p of f.formatToParts(new Date(ms))) if (p.type !== 'literal') o[p.type] = Number(p.value);
  if (o.hour === 24) o.hour = 0; // starší prohlížeče píšou půlnoc jako 24
  return o;
}

/** O kolik minut je pásmo v daném okamžiku napřed proti UTC (Praha v zimě 60, v létě 120). */
export function posunPasma(ms, pasmo) {
  const s = Math.floor(ms / 1000) * 1000;
  const c = casti(s, pasmo);
  return Math.round((Date.UTC(c.year, c.month - 1, c.day, c.hour, c.minute, c.second) - s) / MIN);
}

const RE_DATUM = /^(\d{4})-(\d{2})-(\d{2})$/, RE_CAS = /^(\d{1,2}):(\d{2})/;

/**
 * Den a čas na hodinách místa konání → ISO (UTC).
 *   datum „YYYY-MM-DD", hhmm „HH:MM", pasmo IANA.
 * Noc přechodu na letní čas: čas, který ten den neexistuje (Praha
 * 28. 3. 2027 02:30), se posune dopředu o hodinu (03:30) — stejně jako
 * new Date() v prohlížeči. Noc přechodu na zimní čas: čas, který je
 * dvakrát (Praha 31. 10. 2027 02:30), je ten první, ještě letní.
 * Bez platného pásma nebo se špatným vstupem vrátí null.
 */
export function mistniNaIso(datum, hhmm, pasmo) {
  const d = RE_DATUM.exec(String(datum || '')), c = RE_CAS.exec(String(hhmm || ''));
  if (!d || !c || !platnePasmo(pasmo)) return null;
  const h = Number(c[1]), mi = Number(c[2]);
  if (h > 23 || mi > 59) return null;
  const naHodinach = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), h, mi);
  // Přechod je nejvýš jeden za den: posun půl dne před a půl dne po.
  const pred = posunPasma(naHodinach - 12 * 60 * MIN, pasmo), po = posunPasma(naHodinach + 12 * 60 * MIN, pasmo);
  const kandidati = [...new Set([pred, po])]
    .map((p) => naHodinach - p * MIN)
    .filter((t) => naHodinach - posunPasma(t, pasmo) * MIN === t);
  const t = kandidati.length ? Math.min(...kandidati) : naHodinach - pred * MIN; // díra při přechodu → posun před ním
  return new Date(t).toISOString();
}

/** Hodnota políčka datetime-local („YYYY-MM-DDTHH:MM") v pásmu turnaje → ISO, nebo null. */
export function zPoleDatumCas(hodnota, pasmo) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(String(hodnota || ''));
  return m ? mistniNaIso(m[1], m[2], pasmo) : null;
}

/** ISO (nebo ms) → { datum: „YYYY-MM-DD", cas: „HH:MM" } na hodinách místa konání, nebo null. */
export function isoNaMistni(iso, pasmo) {
  const ms = typeof iso === 'number' ? iso : Date.parse(iso);
  if (!Number.isFinite(ms) || !platnePasmo(pasmo)) return null;
  const c = casti(ms, pasmo), d2 = (x) => String(x).padStart(2, '0');
  return { datum: c.year + '-' + d2(c.month) + '-' + d2(c.day), cas: d2(c.hour) + ':' + d2(c.minute) };
}

/** ISO → hodnota pro políčko datetime-local v pásmu turnaje („" když nic). */
export function doPoleDatumCas(iso, pasmo) {
  const x = iso ? isoNaMistni(iso, pasmo) : null;
  return x ? x.datum + 'T' + x.cas : '';
}

/** Další den k „YYYY-MM-DD" (kalendářně, bez pásma). */
export function dalsiDen(datum) {
  const d = RE_DATUM.exec(String(datum || ''));
  if (!d) return null;
  return new Date(Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]) + 1)).toISOString().slice(0, 10);
}

/**
 * Od–do (HH:MM) v den turnaje na hodinách místa konání → { od?, do? } v ISO.
 * „do" ne později než „od" (18:00–00:30) je přes půlnoc a patří do dalšího dne.
 */
export function hodinyVPasmu(den, od, do_, pasmo) {
  const x = {};
  if (od) { const v = mistniNaIso(den, od, pasmo); if (v) x.od = v; }
  if (do_) {
    let v = mistniNaIso(den, do_, pasmo);
    if (v && x.od && Date.parse(v) <= Date.parse(x.od)) v = mistniNaIso(dalsiDen(den), do_, pasmo);
    if (v) x.do = v;
  }
  return x;
}

/**
 * Liší se v tom okamžiku pásmo diváka od pásma turnaje? Porovnává se posun,
 * ne jméno: Berlín a Praha jsou totéž, Londýn ne. `pasmoDivaka` jen pro
 * testy; ve stránce je to pásmo prohlížeče.
 */
export function jinePasmo(ms, pasmo, pasmoDivaka) {
  if (!platnePasmo(pasmo)) return false;
  const divak = platnePasmo(pasmoDivaka) ? posunPasma(ms, pasmoDivaka) : -new Date(ms).getTimezoneOffset();
  return posunPasma(ms, pasmo) !== divak;
}

/**
 * Formátování času turnaje pro stránku: v pásmu turnaje, a když divák
 * sedí v jiném pásmu, se zkratkou pásma („10:00 SEČ", „09:00 GMT").
 *   moznosti — volby toLocale*String (výchozí hodiny:minuty),
 *   zkratka  — false = nikdy nepřidávat (osa mřížky, kde by překážela).
 * Prohlížeč, který timeZone nezná, ukáže čas jako dřív v pásmu prohlížeče.
 */
export function formatujCas(ms, mistni, pasmo, moznosti, zkratka = true, pasmoDivaka) {
  const t = typeof ms === 'number' ? ms : Date.parse(ms);
  const zaklad = moznosti || { hour: '2-digit', minute: '2-digit' };
  if (!Number.isFinite(t)) return '';
  if (platnePasmo(pasmo)) {
    try {
      const o = Object.assign({}, zaklad, { timeZone: pasmo });
      if (zkratka && jinePasmo(t, pasmo, pasmoDivaka)) o.timeZoneName = 'short';
      return new Date(t).toLocaleString(mistni, o);
    } catch (e) { /* níž bez pásma */ }
  }
  return new Date(t).toLocaleString(mistni, zaklad);
}

/** Krátký popis pásma pro stránku: „Europe/Prague (SEČ)". */
export function popisPasma(pasmo, mistni, ms = Date.now()) {
  if (!platnePasmo(pasmo)) return '';
  try {
    const z = new Intl.DateTimeFormat(mistni, { timeZone: pasmo, timeZoneName: 'short' }).formatToParts(new Date(ms)).find((p) => p.type === 'timeZoneName');
    return pasmo.replace(/_/g, ' ') + (z && z.value ? ' (' + z.value + ')' : '');
  } catch (e) { return pasmo; }
}
