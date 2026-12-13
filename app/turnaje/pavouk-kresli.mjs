// Kreslení vyřazovacího pavouka — stránka pořadatele i veřejné výsledky
// a televize. rozhodnuti/058, blok 2 (specifikace kap. 8), 5. 12. 2026.
//
//   A  jednostranný: kola zleva doprava, finále vpravo
//   B  oboustranný: horní polovina vlevo, spodní vpravo, finále uprostřed
//   C  kompaktní: seznam zápasů po kolech (mobil)
//
// Zobrazení jen čte stav (T.stavPlayoffu) — přepnutí nikdy nemění data.
// Všechno se kreslí jako text (textContent), nikdy jako HTML. Texty dodá
// stránka (X), ať jsou ve slovníku stránky v češtině i angličtině.

export const POHLEDY = ['A', 'B', 'C'];

let styl = false;
function pridejStyl() {
  if (styl) return; styl = true;
  const s = document.createElement('style');
  s.textContent = `
  .pz-obal { overflow-x: auto; max-width: 100%; -webkit-overflow-scrolling: touch; color-scheme: dark; scrollbar-color: rgba(255,255,255,.25) transparent; padding: 4px 2px 10px; --pz-sirka: 190px; --pz-mezera: 30px; --pz-pismo: 14px; --pz-cara: rgba(255,255,255,.28); }
  .pz-strom { display: flex; align-items: stretch; gap: var(--pz-mezera); width: max-content; font-size: var(--pz-pismo); }
  .pz-sloupec { display: flex; flex-direction: column; width: var(--pz-sirka); }
  .pz-hlava { color: var(--tlumeny); font-size: .78em; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; text-align: center; height: 1.6em; margin-bottom: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pz-tela { display: flex; flex-direction: column; flex: 1; }
  .pz-par { flex: 1; display: flex; flex-direction: column; justify-content: space-around; position: relative; }
  .pz-misto { position: relative; padding: 5px 0; }
  .pz-zapas { background: var(--karta); border: 1px solid var(--cara); border-radius: 10px; padding: 5px 8px; line-height: 1.35; }
  .pz-zapas.pz-bezi { border: 2px solid var(--micek); background: rgba(200,240,0,.1); }
  .pz-zapas.pz-volno { opacity: .6; }
  .pz-tym { display: flex; align-items: center; gap: 6px; min-height: 1.45em; border-radius: 6px; }
  .pz-nas { flex: 0 0 auto; min-width: 1.4em; font-size: .75em; color: var(--tlumeny); font-variant-numeric: tabular-nums; }
  .pz-nas:empty { min-width: 0; }
  .pz-jm { flex: 1 1 auto; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pz-jm.pz-nic { color: var(--tlumeny); }
  .pz-sk { flex: 0 0 auto; font-weight: 800; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .pz-tym.pz-vitez .pz-jm { font-weight: 800; }
  .pz-tym.pz-prohra { opacity: .62; }
  .pz-tym.pz-cesta { box-shadow: inset 3px 0 0 var(--micek); padding-left: 5px; }
  .pz-tym.pz-cesta .pz-jm { color: var(--micek); }
  .pz-info { font-size: .74em; color: var(--tlumeny); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-height: 1.35em; }
  .pz-info.pz-zive { color: var(--micek); font-weight: 800; }
  .pz-tym.pz-lze { cursor: pointer; outline: 1px dashed rgba(255,255,255,.25); outline-offset: -1px; }
  .pz-tym.pz-lze:hover, .pz-tym.pz-lze:focus { outline-color: var(--micek); }
  .pz-tym.pz-vybrany { outline: 2px solid var(--micek); outline-offset: -1px; background: rgba(200,240,0,.15); }
  /* Spojovací čáry: doprava (A, levá půlka B) a doleva (pravá půlka B). */
  .pz-r .pz-par > .pz-misto::after { content: ""; position: absolute; top: 50%; right: calc(var(--pz-mezera) / -2); width: calc(var(--pz-mezera) / 2); border-top: 1px solid var(--pz-cara); }
  .pz-r .pz-par > .pz-spoj { position: absolute; top: 25%; bottom: 25%; right: calc(var(--pz-mezera) / -2); border-right: 1px solid var(--pz-cara); }
  .pz-r .pz-par:not(.pz-jeden)::after { content: ""; position: absolute; top: 50%; right: calc(var(--pz-mezera) * -1); width: calc(var(--pz-mezera) / 2); border-top: 1px solid var(--pz-cara); }
  .pz-r .pz-jeden > .pz-misto::after { width: var(--pz-mezera); right: calc(var(--pz-mezera) * -1); }
  .pz-l .pz-par > .pz-misto::after { content: ""; position: absolute; top: 50%; left: calc(var(--pz-mezera) / -2); width: calc(var(--pz-mezera) / 2); border-top: 1px solid var(--pz-cara); }
  .pz-l .pz-par > .pz-spoj { position: absolute; top: 25%; bottom: 25%; left: calc(var(--pz-mezera) / -2); border-left: 1px solid var(--pz-cara); }
  .pz-l .pz-par:not(.pz-jeden)::after { content: ""; position: absolute; top: 50%; left: calc(var(--pz-mezera) * -1); width: calc(var(--pz-mezera) / 2); border-top: 1px solid var(--pz-cara); }
  .pz-l .pz-jeden > .pz-misto::after { width: var(--pz-mezera); left: calc(var(--pz-mezera) * -1); }
  .pz-stred .pz-tela { justify-content: center; }
  .pz-stred .pz-finale { position: relative; }
  .pz-stred .pz-finale .pz-zapas { border-width: 2px; }
  .pz-o3 { margin-top: 14px; }
  .pz-stred .pz-o3 { position: absolute; top: 100%; left: 0; right: 0; }
  .pz-mala-hlava { color: var(--tlumeny); font-size: .74em; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; margin: 0 0 4px; text-align: center; }
  .pz-seznam { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; margin-bottom: 14px; }
  .pz-seznam-hlava { color: var(--tlumeny); font-size: 13px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; margin: 12px 0 6px; }
  .pz-prepinac { display: inline-flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 10px; }
  .pz-prepinac button { border: 1px solid var(--cara); background: transparent; color: var(--text); border-radius: 10px; padding: 6px 11px; font: inherit; font-size: 14px; cursor: pointer; }
  .pz-prepinac button[aria-pressed="true"] { background: var(--micek); color: #14141A; border-color: var(--micek); font-weight: 800; }
  `;
  document.head.appendChild(s);
}

function el(tag, trida, text) { const e = document.createElement(tag); if (trida) e.className = trida; if (text != null) e.textContent = text; return e; }

/** Název kola podle toho, kolik kol zbývá do finále. */
export function nazevKola(k, kol, X) {
  const od = kol - k;
  return od === 1 ? X.finale : od === 2 ? X.semifinale : od === 3 ? X.ctvrtfinale : X.kolo_p.replace('{k}', k + 1);
}

// Skóre jednoho týmu: gemy po setech („6 3 10"), nebo body.
function skoreTymu(z, strana) {
  const s = (z && z.skore) || {};
  if (Array.isArray(s.sety) && s.sety.length) return s.sety.map((x) => x[strana]).join(' ');
  if (Array.isArray(s.body)) return String(s.body[strana]);
  return '';
}

/**
 * Přepínač zobrazení A / B / C (pro diváka na stránce výsledků).
 * @param {HTMLElement} kam
 * @param {string} aktivni
 * @param {{A: string, B: string, C: string}} popisky
 * @param {(p: string) => void} na
 */
export function kresliPrepinac(kam, aktivni, popisky, na) {
  pridejStyl();
  const r = el('div', 'pz-prepinac');
  r.setAttribute('role', 'group');
  POHLEDY.forEach((p) => {
    const b = el('button', '', popisky[p]);
    b.type = 'button';
    b.setAttribute('aria-pressed', p === aktivni ? 'true' : 'false');
    b.onclick = () => na(p);
    r.appendChild(b);
  });
  kam.appendChild(r);
  return r;
}

/**
 * Nakreslí jeden pavouk (prvek z T.stavPlayoffu).
 *
 * @param {HTMLElement} kam
 * @param {object} o
 * @param {object} o.stav         prvek z T.stavPlayoffu (kola, o3zapas, predpona)
 * @param {Map<string, object>} o.zapasy číslo → zápas ze serveru
 * @param {(id: string) => string} o.jmeno
 * @param {(id: string) => number|null} [o.nasazeni]
 * @param {'A'|'B'|'C'} [o.pohled]
 * @param {boolean} [o.tv]         velké písmo na televizi
 * @param {object} o.X             finale, semifinale, ctvrtfinale, kolo_p, o3, volny, skrec, nenastoupil, hraje, kurt
 * @param {(iso: string) => string} [o.cas]
 * @param {{ vybrano: number|null, lze: (i: number) => boolean, na: (i: number) => void }} [o.vyber]
 *   ruční úprava losu: ťuknutí na tým 1. kola (pozice i)
 * @param {number} [o.posun] scrollLeft obalu k obnovení po překreslení
 * @param {(x: number) => void} [o.naPosun]
 */
export function kresliPavouka(kam, o) {
  pridejStyl();
  const X = o.X;
  const kola = o.stav.kola;
  const K = kola.length;
  let pohled = POHLEDY.includes(o.pohled) ? o.pohled : 'A';
  if (pohled === 'B' && K < 2) pohled = 'A'; // samotné finále nemá dvě strany
  const vitezTurnaje = K ? kola[K - 1][0].vitez : null;

  // Karta zápasu. k, i: kolo a zápas; m: stav z mozku; cislo: číslo zápasu.
  const karta = (m, k, i, cislo) => {
    const z = cislo ? o.zapasy.get(cislo) : null;
    const c = el('div', 'pz-zapas');
    if (z && z.stav === 'bezi') c.classList.add('pz-bezi');
    if (m.volny) c.classList.add('pz-volno');
    const tym = (id, strana) => {
      const r = el('div', 'pz-tym');
      const nas = id && o.nasazeni ? o.nasazeni(id) : null;
      r.appendChild(el('span', 'pz-nas', nas ? String(nas) : ''));
      const j = id ? o.jmeno(id) : (m.volny ? X.volny : '…');
      const jm = el('span', 'pz-jm' + (id ? '' : ' pz-nic'), j);
      jm.title = j;
      r.appendChild(jm);
      r.appendChild(el('span', 'pz-sk', m.volny ? '' : skoreTymu(z, strana)));
      if (id && m.vitez === id) r.classList.add('pz-vitez');
      else if (id && m.vitez) r.classList.add('pz-prohra');
      if (id && vitezTurnaje && id === vitezTurnaje) r.classList.add('pz-cesta');
      // Ruční úprava losu jen v 1. kole.
      const poz = 2 * i + strana;
      if (o.vyber && k === 0 && id) {
        if (o.vyber.vybrano === poz) r.classList.add('pz-vybrany');
        if (o.vyber.vybrano === poz || o.vyber.lze(poz)) {
          r.classList.add('pz-lze');
          r.tabIndex = 0;
          r.setAttribute('role', 'button');
          r.setAttribute('aria-pressed', o.vyber.vybrano === poz ? 'true' : 'false');
          r.onclick = () => o.vyber.na(poz);
          r.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); o.vyber.na(poz); } };
        }
      }
      return r;
    };
    c.appendChild(tym(m.a, 0));
    c.appendChild(tym(m.b, 1));
    // Kurt, čas, stav; skreč a nenastoupení podle důvodu ze serveru.
    const info = [];
    let zive = false;
    if (z) {
      if (z.stav === 'bezi') { info.push(X.hraje); zive = true; }
      if (z.kurt) info.push(X.kurt + ' ' + z.kurt);
      if (z.stav === 'planovany' && z.kdy && o.cas) info.push(o.cas(z.kdy));
      if (z.duvod) info.push(/^skrec/.test(z.duvod) ? X.skrec : /^nenastoupil/.test(z.duvod) ? X.nenastoupil : '');
    }
    c.appendChild(el('div', 'pz-info' + (zive ? ' pz-zive' : ''), info.filter(Boolean).join(' · ') || ' '));
    return c;
  };
  const cisloZapasu = (m, k, i) => (m.volny ? null : o.stav.predpona + (k + 1) + '-' + (i + 1));
  const misto = (m, k, i) => { const w = el('div', 'pz-misto'); w.appendChild(karta(m, k, i, cisloZapasu(m, k, i))); return w; };
  const o3karta = () => {
    const p = o.stav.o3zapas;
    if (!p) return null;
    const w = el('div', 'pz-o3');
    w.appendChild(el('div', 'pz-mala-hlava', X.o3));
    w.appendChild(karta({ a: p.a, b: p.b, vitez: p.vitez, volny: false }, -1, 0, p.cislo));
    return w;
  };

  const obal = el('div', 'pz-obal');
  if (o.tv) {
    // Televize: velké písmo, šířka sloupců podle počtu sloupců na obrazovce.
    // Písmo tak, aby se do sloupce vešlo asi 11 em (jméno dvojice a skóre).
    const sloupcu = pohled === 'B' ? 2 * (K - 1) + 1 : K;
    const sirka = (92 - (sloupcu - 1) * 1.6) / sloupcu;
    obal.style.setProperty('--pz-pismo', Math.min(1.4, sirka / 11).toFixed(2) + 'vw');
    obal.style.setProperty('--pz-mezera', '1.6vw');
    obal.style.setProperty('--pz-sirka', 'max(150px, ' + sirka.toFixed(2) + 'vw)');
  }
  kam.appendChild(obal);

  if (pohled === 'C') {
    obal.style.overflowX = 'visible';
    kola.forEach((kolo, k) => {
      const hrane = kolo.map((m, i) => ({ m, i })).filter(({ m }) => !m.volny);
      if (!hrane.length) return;
      obal.appendChild(el('div', 'pz-seznam-hlava', nazevKola(k, K, X)));
      const s = el('div', 'pz-seznam');
      hrane.forEach(({ m, i }) => s.appendChild(karta(m, k, i, cisloZapasu(m, k, i))));
      obal.appendChild(s);
    });
    const p = o.stav.o3zapas;
    if (p) {
      obal.appendChild(el('div', 'pz-seznam-hlava', X.o3));
      const s = el('div', 'pz-seznam');
      s.appendChild(karta({ a: p.a, b: p.b, vitez: p.vitez, volny: false }, -1, 0, p.cislo));
      obal.appendChild(s);
    }
    return obal;
  }

  const strom = el('div', 'pz-strom');
  obal.appendChild(strom);
  // Sloupec kola: zápasy po dvou (pár se spojí čarou do dalšího kola).
  const sloupec = (nadpis, polozky, smer) => {
    const s = el('div', 'pz-sloupec' + (smer ? ' pz-' + smer : ''));
    s.appendChild(el('div', 'pz-hlava', nadpis));
    const t = el('div', 'pz-tela');
    s.appendChild(t);
    if (polozky.length === 1) {
      const p = el('div', 'pz-par pz-jeden');
      p.appendChild(misto(...polozky[0]));
      t.appendChild(p);
    } else {
      for (let x = 0; x < polozky.length; x += 2) {
        const p = el('div', 'pz-par');
        p.appendChild(misto(...polozky[x]));
        if (polozky[x + 1]) p.appendChild(misto(...polozky[x + 1]));
        p.appendChild(el('span', 'pz-spoj'));
        t.appendChild(p);
      }
    }
    return s;
  };
  const stred = () => {
    const s = el('div', 'pz-sloupec pz-stred');
    s.appendChild(el('div', 'pz-hlava', nazevKola(K - 1, K, X)));
    const t = el('div', 'pz-tela');
    const f = el('div', 'pz-finale');
    f.appendChild(misto(kola[K - 1][0], K - 1, 0));
    const p3 = o3karta();
    if (p3) f.appendChild(p3);
    t.appendChild(f);
    s.appendChild(t);
    return s;
  };
  const polozkyKola = (k, od, po) => kola[k].slice(od, po).map((m, x) => [m, k, od + x]);

  if (pohled === 'A') {
    for (let k = 0; k < K - 1; k++) strom.appendChild(sloupec(nazevKola(k, K, X), polozkyKola(k, 0, kola[k].length), 'r'));
    strom.appendChild(stred());
  } else {
    // B: horní polovina každého kola vlevo, spodní vpravo (zrcadlově).
    for (let k = 0; k < K - 1; k++) strom.appendChild(sloupec(nazevKola(k, K, X), polozkyKola(k, 0, kola[k].length / 2), 'r'));
    strom.appendChild(stred());
    for (let k = K - 2; k >= 0; k--) strom.appendChild(sloupec(nazevKola(k, K, X), polozkyKola(k, kola[k].length / 2, kola[k].length), 'l'));
  }
  // Místo pod finále pro zápas o 3. místo (je pod ním absolutně).
  if (o.stav.o3zapas) strom.style.paddingBottom = '7.5em';
  if (o.posun != null) obal.scrollLeft = o.posun;
  if (o.naPosun) obal.addEventListener('scroll', () => o.naPosun(obal.scrollLeft));
  return obal;
}
