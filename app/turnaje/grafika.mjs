// Grafika turnaje pro sociální sítě — Studio grafiky (rozhodnuti/061).
//
// Kreslí do <canvas> jeden snímek v čase `cas` (sekundy od začátku
// animace). Video vznikne tak, že se snímky kreslí za sebou a nahrávají.
// Rozvržení (kde je logo, partneři a obsah) je čistá funkce `rozvrh`,
// kterou kontrolují testy; samotné kreslení potřebuje prohlížeč.

export const FORMATY = {
  // Storýčko: nahoře a dole kreslí Instagram svoje ovládání (061).
  pribeh: { w: 1080, h: 1920, nahore: 220, dole: 300 },
  prispevek: { w: 1080, h: 1350, nahore: 70, dole: 70 },
  ctverec: { w: 1080, h: 1080, nahore: 60, dole: 60 },
};

export const PISMA = {
  siroke: '"Arial Black", "Segoe UI Black", Impact, sans-serif',
  klasicke: 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  uzke: '"Bahnschrift SemiCondensed", "Roboto Condensed", "Arial Narrow", sans-serif',
};

export const PREDVOLBY = {
  skoretap: { pozadi: '#14141A', pozadi2: '#24301A', zvyrazneni: '#C8F000', doplnkova: '#FF3B2F', text: '#FFFFFF' },
  noc: { pozadi: '#0B1020', pozadi2: '#1B2650', zvyrazneni: '#4FC3F7', doplnkova: '#FFB300', text: '#FFFFFF' },
  klub: { pozadi: '#0D2A4A', pozadi2: '#0A4D7A', zvyrazneni: '#FFD400', doplnkova: '#FFFFFF', text: '#FFFFFF' },
  svetla: { pozadi: '#F4F4F0', pozadi2: '#E2E8D0', zvyrazneni: '#1F7A1F', doplnkova: '#D84315', text: '#14141A' },
  cervena: { pozadi: '#1A0A0A', pozadi2: '#4A0F12', zvyrazneni: '#FF4D4D', doplnkova: '#FFFFFF', text: '#FFFFFF' },
};

export const POLOHY_LOGA = ['nahore-vlevo', 'nahore-uprostred', 'nahore-vpravo', 'dole-vlevo', 'dole-uprostred', 'dole-vpravo'];

export const VYCHOZI = {
  sablona: 'tabulka',
  format: 'pribeh',
  ...PREDVOLBY.skoretap,
  stylPozadi: 'prechod', // barva | prechod | fotka
  ztmaveni: 0.55,
  pismo: 'siroke',
  logoPoloha: 'nahore-vlevo',
  logoVelikost: 1, // 0.5–1.6
  partneriPoloha: 'dole', // nahore | dole | vypnuto
  partneriNapis: 'Partneři turnaje',
  nadpis: 'LEVEL C',
  podnadpis: 'AKTUÁLNÍ VÝSLEDKY',
  paticka: 'Průběžné pořadí · výsledky se doplňují živě',
  animace: true,
  znacka: true,
};

// ------------------------------------------------------------ barvy

function rgb(hex) {
  const h = String(hex || '').replace('#', '');
  const p = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(p.slice(i, i + 2), 16) || 0);
}
function jas(hex) {
  const l = rgb(hex).map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
}
/** Kontrast dvou barev podle WCAG (1 až 21). */
export function kontrast(a, b) {
  const x = jas(a), y = jas(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** Text na barevném podkladu: černý, nebo bílý — co je čitelnější. */
export function textNa(hex) { return kontrast(hex, '#000000') >= kontrast(hex, '#FFFFFF') ? '#000000' : '#FFFFFF'; }
function sPruhlednosti(hex, a) { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})`; }

/**
 * Varování k čitelnosti: text proti pozadí (a proti druhé barvě přechodu),
 * zvýraznění proti pozadí. Pod 4,5 : 1 se špatně čte (WCAG AA).
 */
export function varovaniCitelnosti(n) {
  const ven = [];
  const pozadi = n.stylPozadi === 'prechod' ? [n.pozadi, n.pozadi2] : [n.pozadi];
  // U fotky a videa rozhoduje ztmavení, barvy samy nic neřeknou.
  const zObrazu = n.stylPozadi === 'fotka' || n.stylPozadi === 'video';
  if (!zObrazu && pozadi.some((p) => kontrast(n.text, p) < 4.5)) ven.push('text');
  if (!zObrazu && pozadi.some((p) => kontrast(n.zvyrazneni, p) < 3)) ven.push('zvyrazneni');
  return ven;
}

// ------------------------------------------------------------ rozvržení

/**
 * Kde je co: pruh nahoře, pruh dole a obsah mezi nimi. Logo a partneři
 * jdou do pruhu podle polohy; když jsou ve stejném pruhu, logo je
 * v řádku nad (nahoře) nebo pod (dole) partnery, ať se nepřekrývají.
 *
 * @returns {{ w, h, okraj, logo: {x,y,w,h}|null, partneri: {x,y,w,h}|null, obsah: {x,y,w,h} }}
 */
export function rozvrh(n, maLogo, pocetPartneru) {
  const f = FORMATY[n.format] || FORMATY.pribeh;
  const okraj = 64;
  const vLogo = Math.round(120 * Math.min(1.6, Math.max(0.5, Number(n.logoVelikost) || 1)));
  const vPartneri = 110;
  const mezera = 28;
  const logoPruh = maLogo ? (String(n.logoPoloha).startsWith('dole') ? 'dole' : 'nahore') : null;
  const partPruh = pocetPartneru > 0 && n.partneriPoloha !== 'vypnuto' ? (n.partneriPoloha === 'nahore' ? 'nahore' : 'dole') : null;
  const napis = partPruh && n.partneriNapis ? 34 : 0;

  let horni = f.nahore, dolni = f.h - f.dole;
  let logo = null, partneri = null;
  // Nahoře: shora dolů logo, pak partneři.
  if (logoPruh === 'nahore') { logo = { y: horni, h: vLogo }; horni += vLogo + mezera; }
  if (partPruh === 'nahore') { partneri = { y: horni + napis, h: vPartneri, napis }; horni += napis + vPartneri + mezera; }
  // Dole: zdola nahoru logo, pak partneři (logo je úplně dole).
  if (logoPruh === 'dole') { dolni -= vLogo; logo = { y: dolni, h: vLogo }; dolni -= mezera; }
  if (partPruh === 'dole') { dolni -= vPartneri; partneri = { y: dolni, h: vPartneri, napis }; dolni -= napis + mezera; }

  if (logo) {
    const sirka = vLogo * 2.6; // logo se vejde do obdélníku; skutečná šířka podle obrázku
    const zarovnani = String(n.logoPoloha).split('-')[1] || 'vlevo';
    const x = zarovnani === 'vpravo' ? f.w - okraj - sirka : zarovnani === 'uprostred' ? (f.w - sirka) / 2 : okraj;
    logo = { x, y: logo.y, w: sirka, h: logo.h, zarovnani };
  }
  if (partneri) partneri = { x: okraj, y: partneri.y, w: f.w - 2 * okraj, h: partneri.h, napis: partneri.napis };
  return { w: f.w, h: f.h, okraj, logo, partneri, obsah: { x: okraj, y: horni, w: f.w - 2 * okraj, h: Math.max(0, dolni - horni) } };
}

// ------------------------------------------------------------ ukázková data

export const DEMO = {
  tabulka: {
    skupiny: [
      { nazev: 'SKUPINA 1', radky: [
        ['Fiala / Řehák', 'Praha', 3, 3, 0, '18:7', 3], ['Mládek / Helstyn', 'Ostrava', 3, 2, 1, '17:12', 2],
        ['Ketner / Sluka', 'Praha', 3, 2, 1, '18:11', 2], ['de Boer / Sukhija', 'Brno', 4, 2, 2, '13:19', 2],
        ['Pellegrini / Zilioti', 'Brno', 4, 1, 3, '14:24', 1], ['Krinke / Sedláček', 'Plzeň', 3, 0, 3, '12:19', 0]] },
      { nazev: 'SKUPINA 2', radky: [
        ['Zulfijaj / Konečný', 'Ostrava', 4, 4, 0, '24:3', 4], ['Beňo / Holý', 'Praha', 4, 3, 1, '19:12', 3],
        ['Prucha / Šťafurík', 'Plzeň', 4, 2, 2, '16:19', 2], ['Blažej / Schromm', 'Brno', 3, 1, 2, '11:15', 1],
        ['Polák / Šístek', 'Brno', 4, 1, 3, '13:21', 1], ['Baranková / Nábělek', 'Praha', 3, 0, 3, '5:18', 0]] },
    ],
  },
  pavouk: {
    sf: [
      { nazev: 'SEMIFINÁLE 1', info: 'Kurt 1 · 12:15', a: 'Fiala / Řehák', b: 'Beňo / Holý', skore: '4:6 3:6', vyhral: 'b' },
      { nazev: 'SEMIFINÁLE 2', info: 'Kurt 3 · 12:15', a: 'Zulfijaj / Konečný', b: 'Mládek / Helstyn', skore: '6:3 6:1', vyhral: 'a' },
    ],
    finale: { nazev: 'FINÁLE', info: 'Kurt 1 · 12:45', a: 'Beňo / Holý', b: 'Zulfijaj / Konečný', skore: '', vyhral: null },
    treti: { nazev: 'O 3. MÍSTO', info: 'Kurt 2 · 12:45', a: 'Fiala / Řehák', b: 'Mládek / Helstyn', skore: '', vyhral: null },
  },
  zapas: { nazev: 'SEMIFINÁLE 1', info: 'Kurt 1 · 12:15', a: 'Přemysl Fiala / David Řehák', aPozn: 'Praha · 1. ze skupiny 1', b: 'David Beňo / Štěpán Holý', bPozn: 'Praha · 2. ze skupiny 2' },
  vysledky: { mista: ['David Beňo / Štěpán Holý', 'Armend Zulfijaj / Daniel Konečný', 'Jonáš Mládek / Filip Helstyn'], mesta: ['Praha', 'Ostrava', 'Ostrava'], finale: 'Finále 6:3 2:6 10:7' },
  program: { radky: [['17:00', 'Úroveň A · skupiny', 'Kurt 1 · 3 · 4'], ['18:00', 'Finále B', 'Kurt 1'], ['19:00', 'Semifinále A', 'Kurt 3 · 4'], ['20:00', 'FINÁLE A', 'Kurt 4']], hlavni: 3 },
};

// ------------------------------------------------------------ kreslení

const plyne = (t) => 1 - (1 - Math.max(0, Math.min(1, t))) ** 3;
/** 0 → 1 mezi začátkem a koncem (sekundy); bez animace hned 1. */
function nabeh(n, cas, od, delka = 0.45) { return n.animace ? plyne((cas - od) / delka) : 1; }

function pismo(n, vaha, velikost) { return `${vaha} ${velikost}px ${PISMA[n.pismo] || PISMA.siroke}`; }

/** Text se zmenší, aby se vešel do šířky; když ani tak, zkrátí se s „…". */
function vejdiSe(ctx, text, maxW, n, vaha, velikost, min = 0.6) {
  let v = velikost;
  ctx.font = pismo(n, vaha, v);
  while (ctx.measureText(text).width > maxW && v > velikost * min) { v -= 1; ctx.font = pismo(n, vaha, v); }
  let t = String(text);
  if (ctx.measureText(t).width > maxW) {
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = Array.from(t).slice(0, -1).join('');
    t += '…';
  }
  return t;
}

function zaoblenyObdelnik(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function kresliPozadi(ctx, n, r, obr) {
  const { w, h } = r;
  ctx.fillStyle = n.pozadi; ctx.fillRect(0, 0, w, h);
  if (n.stylPozadi === 'prechod') {
    const g = ctx.createRadialGradient(w * 0.1, h * 0.05, 0, w * 0.1, h * 0.05, h * 0.75);
    g.addColorStop(0, n.pozadi2); g.addColorStop(1, sPruhlednosti(n.pozadi2, 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const g2 = ctx.createRadialGradient(w, h, 0, w, h, h * 0.55);
    g2.addColorStop(0, sPruhlednosti(n.doplnkova, 0.22)); g2.addColorStop(1, sPruhlednosti(n.doplnkova, 0));
    ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h);
  } else if ((n.stylPozadi === 'fotka' && obr.pozadi) || (n.stylPozadi === 'video' && obr.video && obr.video.readyState >= 2)) {
    // Fotka i video z kurtu (061, krok 4) vyplní celé plátno, ořízne se, co přečnívá.
    const im = n.stylPozadi === 'video' ? obr.video : obr.pozadi;
    const iw = im.videoWidth || im.naturalWidth || im.width, ih = im.videoHeight || im.naturalHeight || im.height;
    const s = Math.max(w / iw, h / ih);
    ctx.drawImage(im, (w - iw * s) / 2, (h - ih * s) / 2, iw * s, ih * s);
    ctx.fillStyle = sPruhlednosti(n.pozadi, Math.max(0, Math.min(0.9, Number(n.ztmaveni) || 0)));
    ctx.fillRect(0, 0, w, h);
  }
}

function kresliObrazekDo(ctx, im, box, zarovnani) {
  const s = Math.min(box.w / im.width, box.h / im.height);
  const iw = im.width * s, ih = im.height * s;
  const x = zarovnani === 'vpravo' ? box.x + box.w - iw : zarovnani === 'uprostred' ? box.x + (box.w - iw) / 2 : box.x;
  ctx.drawImage(im, x, box.y + (box.h - ih) / 2, iw, ih);
}

function kresliLogaAPartnery(ctx, n, r, obr, cas) {
  const a = nabeh(n, cas, 0, 0.5);
  ctx.globalAlpha = a;
  if (r.logo && obr.logo) kresliObrazekDo(ctx, obr.logo, r.logo, r.logo.zarovnani);
  if (r.partneri && obr.partneri.length) {
    const p = r.partneri;
    if (p.napis) {
      ctx.fillStyle = sPruhlednosti(n.text, 0.6); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.font = pismo(n, 700, 24);
      ctx.fillText(String(n.partneriNapis).toUpperCase(), r.w / 2, p.y - 12);
    }
    const k = obr.partneri.length, mezera = 36;
    const sirka = (p.w - mezera * (k - 1)) / k;
    obr.partneri.forEach((im, i) => kresliObrazekDo(ctx, im, { x: p.x + i * (sirka + mezera), y: p.y, w: sirka, h: p.h }, 'uprostred'));
  }
  ctx.globalAlpha = 1;
}

/** Hlavička: podnadpis malý, nadpis velký, poslední slovo nadpisu ve zvýraznění. Vrátí y pod ní. */
function kresliHlavicku(ctx, n, r, cas) {
  const o = r.obsah;
  let y = o.y;
  const a = nabeh(n, cas, 0.1);
  ctx.globalAlpha = a;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  const posun = (1 - a) * 30;
  if (n.podnadpis) {
    ctx.fillStyle = sPruhlednosti(n.text, 0.75);
    const t = vejdiSe(ctx, String(n.podnadpis).toUpperCase(), o.w, n, 800, 40);
    ctx.fillText(t, o.x + posun, y);
    y += 54;
  }
  if (n.nadpis) {
    const slova = String(n.nadpis).trim().split(/\s+/);
    const posledni = slova.length > 1 ? slova.pop() : null;
    const zacatek = slova.join(' ');
    const cely = posledni ? zacatek + ' ' + posledni : zacatek;
    vejdiSe(ctx, cely, o.w, n, 900, 132, 0.4);
    ctx.fillStyle = n.text; ctx.fillText(zacatek + (posledni ? ' ' : ''), o.x + posun, y);
    if (posledni) {
      const x = o.x + posun + ctx.measureText(zacatek + ' ').width;
      ctx.fillStyle = n.zvyrazneni; ctx.fillText(posledni, x, y);
    }
    y += parseInt(ctx.font.match(/(\d+)px/)[1], 10) * 1.12;
  }
  ctx.globalAlpha = 1;
  return y + 26;
}

function kresliPaticku(ctx, n, r, cas, konecAnimace) {
  ctx.textBaseline = 'alphabetic';
  if (n.paticka) {
    ctx.globalAlpha = nabeh(n, cas, konecAnimace);
    ctx.fillStyle = sPruhlednosti(n.text, 0.55); ctx.textAlign = 'center';
    const t = vejdiSe(ctx, n.paticka, r.obsah.w, n, 600, 28);
    ctx.fillText(t, r.w / 2, r.obsah.y + r.obsah.h - 6);
    ctx.globalAlpha = 1;
  }
  if (n.znacka) {
    ctx.fillStyle = sPruhlednosti(n.text, 0.4); ctx.textAlign = 'right';
    ctx.font = `700 22px ${PISMA.klasicke}`;
    const y = n.format === 'pribeh' ? r.h - FORMATY.pribeh.dole + 40 : r.h - 22;
    ctx.fillText('skoretap.com', r.w - r.okraj, Math.min(r.h - 16, y));
  }
}

// --- šablony; každá vrátí čas, kdy její animace končí

function sablonaTabulka(ctx, n, r, y0, cas, data) {
  const o = r.obsah;
  const skupiny = data.skupiny || [];
  const dole = o.y + o.h - (n.paticka ? 56 : 10);
  const mezeraSk = 32, hlavaSk = 104;
  // Pod sebou, a když by řádky byly moc nízké, skupiny vedle sebe (čtverec, příspěvek).
  const vyskaPro = (sl) => {
    const vSloupci = Math.ceil(skupiny.length / sl);
    const radku = Math.max(...Array.from({ length: sl }, (_, k) => skupiny.slice(k * vSloupci, (k + 1) * vSloupci).reduce((s, g) => s + g.radky.length, 0)), 1);
    return (dole - y0 - vSloupci * (hlavaSk + mezeraSk)) / radku;
  };
  const sloupcu = skupiny.length > 1 && vyskaPro(1) < 38 ? 2 : 1;
  const vyska = Math.max(24, Math.min(sloupcu > 1 ? 60 : 78, vyskaPro(sloupcu)));
  const vSloupci = Math.ceil(skupiny.length / sloupcu);
  const sirka = (o.w - (sloupcu - 1) * 24) / sloupcu;
  // Sloupce podle turnaje (data.sloupce: sety, body, americano); řádek je
  // [jméno, poznámka, ...hodnoty]. data.hlavni = sloupec, podle kterého se
  // řadí — ten je tučně a u vedoucího ve zvýraznění. Ve dvou sloupcích
  // skupin se vejdou jen poslední tři hodnoty.
  const nazvy = data.sloupce || ['Z', 'V', 'P', 'GEMY', 'BODY'];
  const hlavniSl = data.hlavni ?? nazvy.length - 1;
  const od = sloupcu > 1 ? Math.max(0, nazvy.length - 3) : 0;
  const vybrane = nazvy.map((nz, j) => [nz, j]).slice(od);
  const zacatek = vybrane.length >= 4 ? 0.64 : vybrane.length === 3 ? 0.66 : 0.74;
  const konec = sloupcu > 1 ? 0.92 : 0.95;
  const sloupce = vybrane.map(([nz, j], i) => [nz, vybrane.length === 1 ? konec : zacatek + (konec - zacatek) * i / (vybrane.length - 1), 2 + j, j === hlavniSl]);
  const sirkaJmena = Math.max(0.3, zacatek - 0.14 - (sloupcu > 1 ? 0.04 : 0));
  let y = y0, poradi = 0.35;
  for (const [gi, g] of skupiny.entries()) {
    if (gi > 0 && gi % vSloupci === 0) y = y0;
    const o = { x: r.obsah.x + Math.floor(gi / vSloupci) * (sirka + 24), w: sirka };
    const hlavaSk = sloupcu > 1 ? 88 : 104;
    const vysSk = hlavaSk + g.radky.length * vyska + 16;
    const aSk = nabeh(n, cas, poradi);
    ctx.globalAlpha = aSk;
    ctx.fillStyle = sPruhlednosti(n.text, 0.07); zaoblenyObdelnik(ctx, o.x, y, o.w, vysSk, 22); ctx.fill();
    ctx.fillStyle = n.text; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = pismo(n, 900, 38); ctx.fillText(g.nazev, o.x + 28, y + 40);
    ctx.font = pismo(n, 700, sloupcu > 1 ? 15 : 20); ctx.fillStyle = sPruhlednosti(n.text, 0.5);
    ctx.fillText('#', o.x + 28, y + 84); ctx.fillText(data.hlavicka || 'DVOJICE', o.x + 76, y + 84);
    ctx.textAlign = 'center';
    for (const [s, px] of sloupce) ctx.fillText(s, o.x + o.w * px, y + 84);
    ctx.globalAlpha = 1;
    poradi += 0.25;
    g.radky.forEach((rad, i) => {
      const a = nabeh(n, cas, poradi + i * 0.12, 0.4);
      const ry = y + hlavaSk + i * vyska;
      ctx.globalAlpha = a;
      const dx = (1 - a) * 40;
      if (i === 0) { ctx.fillStyle = sPruhlednosti(n.zvyrazneni, 0.18); zaoblenyObdelnik(ctx, o.x + 12 + dx, ry + 3, o.w - 24, vyska - 6, 12); ctx.fill(); }
      const stred = ry + vyska / 2;
      ctx.textAlign = 'left';
      ctx.fillStyle = i === 0 ? n.zvyrazneni : n.text; ctx.font = pismo(n, 900, Math.round(vyska * 0.46));
      ctx.fillText((i + 1) + '.', o.x + 28 + dx, stred);
      ctx.fillStyle = n.text;
      const maPozn = rad[1] && vyska >= 56;
      const jm = vejdiSe(ctx, rad[0], o.w * sirkaJmena, n, 800, Math.round(vyska * (maPozn ? 0.36 : 0.42)));
      ctx.fillText(jm, o.x + 76 + dx, maPozn ? stred - vyska * 0.13 : stred);
      if (maPozn) { ctx.fillStyle = sPruhlednosti(n.text, 0.5); ctx.font = pismo(n, 600, Math.round(vyska * 0.24)); ctx.fillText(rad[1], o.x + 76 + dx, stred + vyska * 0.22); }
      ctx.textAlign = 'center';
      sloupce.forEach(([, px, k, hlavni]) => {
        ctx.fillStyle = hlavni && i === 0 ? n.zvyrazneni : n.text;
        ctx.font = pismo(n, hlavni ? 900 : 700, Math.round(vyska * (hlavni ? 0.44 : 0.36)));
        ctx.fillText(String(rad[k]), o.x + o.w * px + dx, stred);
      });
      ctx.globalAlpha = 1;
    });
    poradi += g.radky.length * 0.12 + 0.1;
    y += vysSk + mezeraSk;
  }
  return poradi + 0.3;
}

function kartaZapasu(ctx, n, x, y, w, z, a) {
  const h = 210;
  ctx.globalAlpha = a;
  ctx.fillStyle = sPruhlednosti(n.text, 0.07); zaoblenyObdelnik(ctx, x, y, w, h, 20); ctx.fill();
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillStyle = n.text; ctx.font = pismo(n, 900, 30); ctx.fillText(z.nazev, x + 24, y + 38);
  ctx.textAlign = 'right'; ctx.fillStyle = sPruhlednosti(n.text, 0.55); ctx.font = pismo(n, 600, 22); ctx.fillText(z.info || '', x + w - 24, y + 38);
  const skore = String(z.skore || '').split(/\s+/).filter(Boolean);
  [['a', y + 100], ['b', y + 160]].forEach(([k, yy]) => {
    const vyhral = z.vyhral === k;
    ctx.textAlign = 'left';
    ctx.fillStyle = z.vyhral && !vyhral ? sPruhlednosti(n.text, 0.5) : n.text;
    ctx.fillText(vejdiSe(ctx, z[k] || '—', w - 230, n, vyhral ? 900 : 700, 30), x + 24, yy);
    if (vyhral) { ctx.fillStyle = n.zvyrazneni; ctx.beginPath(); ctx.arc(x + 12, yy, 5, 0, 7); ctx.fill(); }
    ctx.textAlign = 'right'; ctx.font = pismo(n, 800, 28);
    const sety = skore.map((s) => s.split(':')[k === 'a' ? 0 : 1]);
    ctx.fillStyle = vyhral ? n.zvyrazneni : sPruhlednosti(n.text, 0.7);
    ctx.fillText(sety.length ? sety.join('  ') : '–', x + w - 24, yy);
  });
  ctx.globalAlpha = 1;
  return h;
}

function sablonaPavouk(ctx, n, r, y0, cas, data) {
  const o = r.obsah;
  const w = o.w * 0.56;
  const sf = data.sf || [];
  let y = y0;
  sf.forEach((z, i) => { kartaZapasu(ctx, n, o.x, y + i * 260, w, z, nabeh(n, cas, 0.4 + i * 0.3)); });
  // Spojovací čáry a finále vpravo.
  const aF = nabeh(n, cas, 1.1);
  const fx = o.x + w + 50, fw = o.w - w - 50;
  const s1 = y + 105, s2 = y + 260 + 105, fy = (s1 + s2) / 2;
  ctx.globalAlpha = aF; ctx.strokeStyle = sPruhlednosti(n.zvyrazneni, 0.8); ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(o.x + w, s1); ctx.lineTo(o.x + w + 25, s1); ctx.lineTo(o.x + w + 25, s2); ctx.lineTo(o.x + w, s2);
  ctx.moveTo(o.x + w + 25, fy); ctx.lineTo(fx, fy); ctx.stroke();
  const f = data.finale;
  if (f) {
    const fh = 250;
    ctx.fillStyle = sPruhlednosti(n.zvyrazneni, 0.14); zaoblenyObdelnik(ctx, fx, fy - fh / 2, fw, fh, 20); ctx.fill();
    ctx.strokeStyle = n.zvyrazneni; ctx.lineWidth = 3; zaoblenyObdelnik(ctx, fx, fy - fh / 2, fw, fh, 20); ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = n.zvyrazneni; ctx.font = pismo(n, 900, 34); ctx.fillText(f.nazev, fx + 20, fy - fh / 2 + 40);
    ctx.fillStyle = sPruhlednosti(n.text, 0.6); ctx.font = pismo(n, 600, 20); ctx.fillText(f.info || '', fx + 20, fy - fh / 2 + 76);
    // Odehrané finále: sety vpravo, vítěz ve zvýraznění, poražený tlumeně.
    const sety = String(f.skore || '').split(/\s+/).filter(Boolean);
    [['a', fy + 30], ['b', fy + 78]].forEach(([k, yy]) => {
      const vyhral = f.vyhral === k;
      const s = sety.map((x) => x.split(':')[k === 'a' ? 0 : 1]).join(' ');
      ctx.font = pismo(n, 800, 22); const sw = s ? ctx.measureText(s).width + 16 : 0;
      ctx.textAlign = 'left';
      ctx.fillStyle = f.vyhral && !vyhral ? sPruhlednosti(n.text, 0.5) : vyhral ? n.zvyrazneni : n.text;
      ctx.fillText(vejdiSe(ctx, f[k] || '—', fw - 40 - sw, n, vyhral ? 900 : 800, 24), fx + 20, yy);
      if (s) { ctx.textAlign = 'right'; ctx.font = pismo(n, 800, 22); ctx.fillText(s, fx + fw - 18, yy); }
    });
  }
  ctx.globalAlpha = 1;
  if (data.treti) kartaZapasu(ctx, n, o.x, y + 2 * 260 + 20, o.w, data.treti, nabeh(n, cas, 1.5));
  return 2;
}

function sablonaZapas(ctx, n, r, y0, cas, z) {
  const o = r.obsah;
  const stred = y0 + (o.y + o.h - y0) * 0.45;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const a1 = nabeh(n, cas, 0.4), a2 = nabeh(n, cas, 0.8), a3 = nabeh(n, cas, 1.1);
  ctx.globalAlpha = a1;
  ctx.fillStyle = n.zvyrazneni; ctx.fillRect(o.x, stred - 150, 90 * a1, 8);
  ctx.fillStyle = n.text; ctx.font = pismo(n, 800, 44);
  ctx.fillText(vejdiSe(ctx, z.a, o.w - (1 - a1) * 60, n, 900, 50), o.x + (1 - a1) * 60, stred - 70);
  ctx.fillStyle = sPruhlednosti(n.text, 0.6); ctx.font = pismo(n, 600, 28); ctx.fillText(z.aPozn || '', o.x + (1 - a1) * 60, stred - 28);
  ctx.globalAlpha = a2;
  ctx.fillStyle = n.doplnkova; ctx.font = pismo(n, 900, 64); ctx.fillText('VS', o.x, stred + 60);
  ctx.globalAlpha = a3;
  ctx.fillStyle = n.text;
  ctx.fillText(vejdiSe(ctx, z.b, o.w, n, 900, 50), o.x + (1 - a3) * 60, stred + 150);
  ctx.fillStyle = sPruhlednosti(n.text, 0.6); ctx.font = pismo(n, 600, 28); ctx.fillText(z.bPozn || '', o.x + (1 - a3) * 60, stred + 192);
  if (z.info) {
    ctx.fillStyle = n.zvyrazneni; const t = String(z.info).toUpperCase(); ctx.font = pismo(n, 800, 30);
    const tw = ctx.measureText(t).width + 40;
    zaoblenyObdelnik(ctx, o.x, stred + 240, tw, 56, 28); ctx.fill();
    ctx.fillStyle = textNa(n.zvyrazneni); ctx.textBaseline = 'middle'; ctx.fillText(t, o.x + 20, stred + 268);
  }
  ctx.globalAlpha = 1;
  return 1.6;
}

function sablonaVysledky(ctx, n, r, y0, cas, d) {
  const o = r.obsah;
  const h = 190, mezera = 30;
  (d.mista || []).forEach((jm, i) => {
    const a = nabeh(n, cas, 0.4 + i * 0.3);
    const y = y0 + i * (h + mezera);
    const dx = (1 - a) * 50;
    ctx.globalAlpha = a;
    ctx.fillStyle = i === 0 ? sPruhlednosti(n.zvyrazneni, 0.16) : sPruhlednosti(n.text, 0.07);
    zaoblenyObdelnik(ctx, o.x + dx, y, o.w, h, 24); ctx.fill();
    if (i === 0) { ctx.strokeStyle = n.zvyrazneni; ctx.lineWidth = 3; zaoblenyObdelnik(ctx, o.x + dx, y, o.w, h, 24); ctx.stroke(); }
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillStyle = i === 0 ? n.zvyrazneni : i === 2 ? n.doplnkova : n.text;
    ctx.font = pismo(n, 900, 130); ctx.fillText(String(i + 1), o.x + 36 + dx, y + h / 2 + 6);
    ctx.fillStyle = n.text;
    ctx.fillText(vejdiSe(ctx, jm, o.w - 210, n, 900, 40), o.x + 170 + dx, y + h / 2 - 18);
    ctx.fillStyle = sPruhlednosti(n.text, 0.55); ctx.font = pismo(n, 600, 26);
    ctx.fillText((d.mesta || [])[i] || '', o.x + 170 + dx, y + h / 2 + 30);
  });
  if (d.finale) {
    const a = nabeh(n, cas, 1.4);
    ctx.globalAlpha = a;
    const y = y0 + 3 * (h + mezera) + 10;
    ctx.font = pismo(n, 800, 32);
    const tw = ctx.measureText(d.finale).width + 56;
    ctx.fillStyle = n.zvyrazneni; zaoblenyObdelnik(ctx, o.x + (o.w - tw) / 2, y, tw, 70, 35); ctx.fill();
    ctx.fillStyle = textNa(n.zvyrazneni); ctx.textAlign = 'center'; ctx.fillText(d.finale, o.x + o.w / 2, y + 36);
  }
  ctx.globalAlpha = 1;
  return 1.9;
}

function sablonaProgram(ctx, n, r, y0, cas, d) {
  const o = r.obsah;
  const h = 120, mezera = 18;
  (d.radky || []).forEach((rad, i) => {
    const a = nabeh(n, cas, 0.4 + i * 0.18);
    const y = y0 + i * (h + mezera);
    const hlavni = i === d.hlavni;
    ctx.globalAlpha = a;
    ctx.fillStyle = hlavni ? n.doplnkova : sPruhlednosti(n.text, 0.07);
    zaoblenyObdelnik(ctx, o.x + (1 - a) * 40, y, o.w, h, 18); ctx.fill();
    const barva = hlavni ? textNa(n.doplnkova) : n.text;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillStyle = hlavni ? barva : n.zvyrazneni; ctx.font = pismo(n, 900, 48); ctx.fillText(rad[0], o.x + 28, y + h / 2);
    ctx.fillStyle = barva; ctx.fillText(vejdiSe(ctx, rad[1], o.w * 0.45, n, 800, 34), o.x + o.w * 0.27, y + h / 2);
    ctx.textAlign = 'right'; ctx.font = pismo(n, 600, 26); ctx.fillStyle = hlavni ? barva : sPruhlednosti(n.text, 0.6);
    ctx.fillText(rad[2] || '', o.x + o.w - 28, y + h / 2);
  });
  ctx.globalAlpha = 1;
  return 0.4 + (d.radky || []).length * 0.18 + 0.5;
}

const SABLONY = { tabulka: sablonaTabulka, pavouk: sablonaPavouk, zapas: sablonaZapas, vysledky: sablonaVysledky, program: sablonaProgram };

/** Délka animace šablony v sekundách (náběh); pak obrázek stojí. */
export function delkaAnimace(n, data) {
  const d = data || DEMO[n.sablona];
  if (n.sablona === 'tabulka') return 0.35 + (d.skupiny || []).reduce((s, g) => s + 0.35 + g.radky.length * 0.12, 0) + 0.8;
  if (n.sablona === 'program') return 0.4 + (d.radky || []).length * 0.18 + 0.9;
  return { pavouk: 2.4, zapas: 2, vysledky: 2.3 }[n.sablona] || 2;
}

/**
 * Nakreslí jeden snímek.
 * @param {CanvasRenderingContext2D} ctx  plátno velikosti formátu
 * @param {object} n      nastavení (VYCHOZI + změny)
 * @param {object} data   data šablony (DEMO[n.sablona] nebo z turnaje)
 * @param {number} cas    sekundy od začátku animace (bez animace na tom nezáleží)
 * @param {{logo?: CanvasImageSource, partneri?: CanvasImageSource[], pozadi?: CanvasImageSource, video?: HTMLVideoElement}} obr
 */
export function kresli(ctx, n, data, cas, obr = {}) {
  const o = { logo: obr.logo || null, partneri: (obr.partneri || []).filter(Boolean), pozadi: obr.pozadi || null, video: obr.video || null };
  const r = rozvrh(n, !!o.logo, o.partneri.length);
  ctx.save();
  ctx.clearRect(0, 0, r.w, r.h);
  kresliPozadi(ctx, n, r, o);
  kresliLogaAPartnery(ctx, n, r, o, cas);
  const y = kresliHlavicku(ctx, n, r, cas);
  const sablona = SABLONY[n.sablona] || sablonaTabulka;
  const d = data || DEMO[n.sablona];
  // Šablony s pevnými rozměry se v malém formátu zmenší, ať nepřetečou
  // do pruhu s partnery. Tabulka si místo hlídá sama (sloupce, výška řádku).
  const potreba = { pavouk: 2 * 260 + 20 + 215, vysledky: 3 * 220 + 90, program: (d.radky || []).length * 138 }[n.sablona];
  let konec;
  // Pojistka: obsah nikdy nepřeteče přes logo a partnery (hodně skupin v malém formátu).
  ctx.save();
  ctx.beginPath(); ctx.rect(0, r.obsah.y, r.w, r.obsah.h); ctx.clip();
  if (potreba) {
    const mam = r.obsah.y + r.obsah.h - y - (n.paticka ? 60 : 10);
    const m = Math.max(0.3, Math.min(1, mam / potreba));
    ctx.save();
    ctx.translate(r.obsah.x, y); ctx.scale(m, m);
    konec = sablona(ctx, n, { ...r, obsah: { x: 0, y: 0, w: r.obsah.w / m, h: mam / m } }, 0, cas, d);
    ctx.restore();
  } else konec = sablona(ctx, n, r, y, cas, d);
  ctx.restore();
  kresliPaticku(ctx, n, r, cas, konec);
  ctx.restore();
  return r;
}
