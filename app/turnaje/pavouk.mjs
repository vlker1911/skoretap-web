// Vyřazovací pavouk — nasazení, volné losy, postup ze skupin, další kola.
// rozhodnuti/058, krok 1. Napsáno znovu podle běžného tenisového pavouka:
// nasazení 1 a 2 se mohou potkat až ve finále, 1–4 až v semifinále…
// volné losy dostanou nejvýš nasazení.

/**
 * Pořadí nasazených na pozicích pavouka velikosti 2^k (1-based).
 * Pro 8: [1, 8, 4, 5, 2, 7, 3, 6] — první kolo 1–8, 4–5, 2–7, 3–6.
 */
export function poziceNasazenych(velikost) {
  if (velikost < 2 || (velikost & (velikost - 1)) !== 0) throw new Error('Velikost pavouka musí být mocnina dvou.');
  let p = [1, 2];
  while (p.length < velikost) {
    const n = p.length * 2;
    p = p.flatMap((s) => [s, n + 1 - s]);
  }
  return p;
}

/** Nejmenší mocnina dvou, do které se vejde `pocet` týmů. */
export function velikostPavouka(pocet) {
  let v = 2;
  while (v < pocet) v *= 2;
  return v;
}

// Fisher–Yates s náhodou se semínkem (nahoda.mjs): stejné semínko = stejný los.
function zamichej(pole, los) {
  for (let i = pole.length - 1; i > 0; i--) { const j = Math.floor(los() * (i + 1)); [pole[i], pole[j]] = [pole[j], pole[i]]; }
  return pole;
}

/**
 * Pozice nasazených, kde se nasazení 3–4, 5–8, 9–16… losují do svých
 * povolených míst (3–4 do čtvrtin, 5–8 do osmin). 1 a 2 zůstanou nahoře
 * a dole. Soupeř z prvního kola (místo v+1−s, tedy i volný los) jde
 * s nasazeným, takže volné losy dostanou pořád nejvýš nasazení.
 * Běžný tenisový postup; specifikace 058, kap. 6 (058, blok 2, 5. 12. 2026).
 *
 * @param {number} v velikost pavouka
 * @param {number} nasazenych kolik nasazených se losuje (skupiny do tohoto čísla)
 * @param {() => number} [los] bez losu pevné pořadí jako poziceNasazenych
 */
export function losovanaMista(v, nasazenych, los) {
  let lab = poziceNasazenych(v);
  if (!los) return lab;
  // Losovaný pavouk má nasazeného 2 na úplně poslední pozici (specifikace
  // kap. 6): spodní polovina se zrcadlí, dvojice prvního kola zůstanou.
  // Pevné pořadí bez losu se nemění — staré turnaje se losují stejně.
  lab = [...lab.slice(0, v / 2), ...lab.slice(v / 2).reverse()];
  for (let od = 3; od <= Math.min(nasazenych, v / 2); od = (od - 1) * 2 + 1) {
    const do_ = Math.min((od - 1) * 2, v / 2);
    const mista = [];
    for (let s = od; s <= do_; s++) mista.push(lab.indexOf(s));
    const kam = zamichej(mista.slice(), los);
    const nove = lab.slice();
    mista.forEach((p, j) => { nove[kam[j]] = lab[p]; nove[kam[j] ^ 1] = lab[p ^ 1]; });
    lab = nove;
  }
  return lab;
}

/**
 * Kolik nasazených se opravdu losuje: nejvýš polovina pavouka (nasazení se
 * v 1. kole nepotkají) a nejvýš počet týmů; jen celé skupiny 2, 4, 8, 16.
 */
export function nasazenychProLos(pocet, chci = 4) {
  const v = velikostPavouka(Math.max(2, pocet));
  const k = Math.min(Number(chci) || 0, v / 2, pocet);
  if (k < 2) return 0;
  let g = 2;
  while (g * 2 <= k) g *= 2;
  return g;
}

/**
 * Vyřazovací pavouk losem (formát „pavouk", 058, blok 2, 5. 12. 2026).
 * Týmy jsou v pořadí nasazení. Nasazení 1 nahoře, 2 dole, 3–4 losem do
 * čtvrtin, 5–8 do osmin; nenasazení losem na zbylá místa. Volné losy
 * dostanou nejvýš nasazení, když jich je víc, náhodní nenasazení.
 *
 * @param {string[]} tymy
 * @param {number} nasazenych 0, 2, 4, 8 (omezí se nasazenychProLos)
 * @param {() => number} los
 * @returns {(string|null)[]}
 */
export function pavoukLosem(tymy, nasazenych, los) {
  if (tymy.length < 2) throw Object.assign(new Error('Pavouk potřebuje aspoň 2 týmy.'), { kod: 'malo_tymu' }); // kód pro X.ch (kontrola 13)
  const N = tymy.length, v = velikostPavouka(N);
  const k = nasazenychProLos(N, nasazenych);
  const lab = losovanaMista(v, k, los);
  const nenasazeni = zamichej(tymy.slice(k), los);
  let j = 0;
  return lab.map((s) => (s <= k ? tymy[s - 1] : s > N ? null : nenasazeni[j++]));
}

/**
 * Pavouk z týmů v daném pořadí (útěcha: poražení v pořadí pavouka).
 * Týmy jdou na pozice popořadě, takže sousedé v seznamu se potkají
 * (4 týmy: 1.–2. a 3.–4., ne 1.–4. a 2.–3. jako u nasazení). Volné losy
 * jsou na místech, kde by je měli nasazení, ale dostane je ten, kdo na
 * takové místo popořadě padne (5 týmů: volno 1., 4. a 5., hraje 2.–3.).
 * Upřesněno (kontrola 2, 5. 12. 2026).
 */
export function pavoukPoSobe(tymy) {
  if (tymy.length < 2) throw Object.assign(new Error('Pavouk potřebuje aspoň 2 týmy.'), { kod: 'malo_tymu' }); // kód pro X.ch (kontrola 13)
  const v = velikostPavouka(tymy.length);
  let j = 0;
  return poziceNasazenych(v).map((s) => (s > tymy.length ? null : tymy[j++]));
}

/**
 * Pavouk z týmů seřazených podle nasazení. Kdo se nevejde do plného
 * pavouka, toho soupeř je volný los (null) — dostanou ho nejvýš nasazení.
 * S losem se nasazení 3–4 a 5–8 losují do čtvrtin a osmin; jejich soupeř
 * podle pořadí jde s nimi (058, blok 2, 5. 12. 2026).
 *
 * @param {string[]} nasazeni
 * @param {() => number} [los]
 * @returns {(string|null)[]} pozice prvního kola, po dvou je zápas
 */
export function pavoukZNasazeni(nasazeni, los) {
  if (nasazeni.length < 2) throw Object.assign(new Error('Pavouk potřebuje aspoň 2 týmy.'), { kod: 'malo_tymu' }); // kód pro X.ch (kontrola 13)
  const v = velikostPavouka(nasazeni.length);
  return losovanaMista(v, Math.min(8, v / 2), los).map((s) => nasazeni[s - 1] ?? null);
}

/**
 * Pavouk z výsledků skupin. Vítězové skupin se nasadí jako první; další
 * postupující se rozmístí tak, aby **v prvním kole nehráli proti týmu ze
 * své skupiny** a pokud to jde, byli v jiné polovině než vítěz své skupiny.
 *
 * @param {string[][]} poradiSkupin pro každou skupinu týmy od 1. místa
 * @param {number} postupuje kolik z každé skupiny
 * @param {() => number} [los] vítězové skupin 3–4, 5–8 losem do čtvrtin a osmin (058, blok 2)
 * @returns {(string|null)[]}
 */
export function pavoukZeSkupin(poradiSkupin, postupuje, los) {
  const postupujici = [];
  for (let m = 0; m < postupuje; m++) {
    poradiSkupin.forEach((sk, g) => { if (sk[m] != null) postupujici.push({ tym: sk[m], skupina: g, misto: m }); });
  }
  const v = velikostPavouka(postupujici.length);
  const vitezove = postupujici.filter((p) => p.misto === 0);
  const pozice = losovanaMista(v, vitezove.length, los);
  const sloty = new Array(v).fill(null);
  // Vítězové skupin na místa nasazených 1, 2, 3…
  vitezove.forEach((p, i) => { sloty[pozice.indexOf(i + 1)] = p; });
  // Ostatní: volná místa obsazovat od nejvyššího nasazení dolů, ale tak,
  // aby nešli na kolegu ze skupiny. Hledá se s návratem (backtracking).
  const ostatni = postupujici.filter((p) => p.misto > 0);
  const volna = pozice.map((s, i) => ({ s, i })).filter(({ i }) => !sloty[i])
    .sort((x, y) => x.s - y.s).map(({ i }) => i).slice(0, ostatni.length);
  const polovina = (i) => (i < v / 2 ? 0 : 1);
  const cena = (p, i) => {
    const soused = sloty[i ^ 1];
    if (soused && soused.skupina === p.skupina) return 100; // stejná skupina v 1. kole
    const muj = sloty.findIndex((x) => x && x.skupina === p.skupina && x.misto === 0);
    return muj >= 0 && polovina(muj) === polovina(i) ? 1 : 0; // stejná polovina jako vítěz
  };
  // Hledání má strop kroků. Bez něj 5 skupin po 4 postupujících počítalo
  // 82 s a 8 skupin po 3 nedoběhlo vůbec — stránka zamrzla (kontrola
  // 5. 12. 2026). Nejdřív hladový návrh (každý na nejlevnější volné místo),
  // takže výsledek je vždycky; hledání s návratem ho pak jen zlepšuje
  // a místa zkouší od nejlevnějšího, ať dobré řešení najde brzy.
  let nejlepsi = null, nejCena = Infinity;
  {
    let c = 0;
    for (const p of ostatni) {
      let nej = -1, nejC = Infinity;
      for (const i of volna) {
        if (sloty[i]) continue;
        const ci = cena(p, i);
        if (ci < nejC) { nejC = ci; nej = i; }
      }
      sloty[nej] = p; c += nejC;
    }
    nejCena = c; nejlepsi = sloty.slice();
    for (const i of volna) sloty[i] = null;
  }
  let kroku = 0;
  const STROP = 20000;
  const prirad = (k, celkem) => {
    if (celkem >= nejCena || kroku > STROP) return;
    if (k === ostatni.length) { nejCena = celkem; nejlepsi = sloty.slice(); return; }
    const moznosti = volna.filter((i) => !sloty[i]).map((i) => ({ i, c: cena(ostatni[k], i) })).sort((x, y) => x.c - y.c);
    for (const { i, c } of moznosti) {
      kroku++;
      sloty[i] = ostatni[k];
      prirad(k + 1, celkem + c);
      sloty[i] = null;
      if (nejCena === 0 || kroku > STROP) return;
    }
  };
  if (nejCena > 0) prirad(0, 0);
  return (nejlepsi || sloty).map((p) => (p ? p.tym : null));
}

/**
 * Celý pavouk podle výsledků: kola od prvního po finále. Volný los postoupí
 * sám. Zápas, kde zatím chybí soupeř nebo výsledek, má `vitez: null`.
 *
 * @param {(string|null)[]} prvniKolo pozice, po dvou je zápas
 * @param {Record<string, 0|1>} vysledky „kolo-zapas" (od 0) → vítěz 0 = a, 1 = b
 * @param {(klic: string, a: string, b: string) => boolean} [sedi] hráli zápas
 *   opravdu a a b? Když ne, výsledek se nepočítá — patřil jiným soupeřům
 *   (oprava výsledku dřívějšího kola, kontrola 6. 12. 2026).
 * @param {Set<string>} [zrusene] klíče zápasů, které pořadatel zrušil.
 *   Zrušený zápas nevyhrál nikdo: nepostupuje ani jeden tým a jeho soupeř
 *   v dalším kole postoupí bez boje (`bezBoje`) — jako by oba odstoupili.
 *   Kdo má postoupit, má pořadatel zapsat jako nenastoupení soupeře
 *   (kontrola 11, 7. 12. 2026).
 * @returns {{ a: string|null, b: string|null, vitez: string|null, volny: boolean, klic: string, zrusen?: true, bezBoje?: true }[][]}
 */
export function stavPavouka(prvniKolo, vysledky = {}, sedi = null, zrusene = null) {
  const kola = [];
  let ucastnici = prvniKolo;
  // „Nikdo" = místo, ze kterého po zrušeném zápase nikdo nepostoupil
  // (na rozdíl od null v dalších kolech, které znamená „ještě není znám").
  let nikdo = prvniKolo.map(() => false);
  let k = 0;
  while (ucastnici.length >= 2) {
    const kolo = [], dalsiNikdo = [];
    for (let i = 0; i < ucastnici.length; i += 2) {
      const a = ucastnici[i], b = ucastnici[i + 1];
      const na = nikdo[i], nb = nikdo[i + 1];
      const klic = k + '-' + i / 2;
      // Volný los jen v prvním kole; dál je null „soupeř ještě není znám".
      const volny = k === 0 && (a === null || b === null) && (a !== null || b !== null);
      let vitez = null, zrusen = false, bezBoje = false, nikdoDal = false;
      if (volny) vitez = a ?? b;
      else if (na || nb) {
        // Soupeř po zrušeném zápase neexistuje: druhý postoupí bez boje, až je znám.
        if (na && nb) nikdoDal = true;
        else if (nb && a !== null) { vitez = a; bezBoje = true; }
        else if (na && b !== null) { vitez = b; bezBoje = true; }
      } else if (a !== null && b !== null && zrusene && zrusene.has(klic) && (!sedi || sedi(klic, a, b))) {
        zrusen = true; nikdoDal = true;
      } else if (a !== null && b !== null && (vysledky[klic] === 0 || vysledky[klic] === 1) && (!sedi || sedi(klic, a, b))) vitez = vysledky[klic] === 0 ? a : b;
      const z = { a, b, vitez, volny, klic };
      if (zrusen) z.zrusen = true;
      if (bezBoje) z.bezBoje = true;
      kolo.push(z);
      dalsiNikdo.push(nikdoDal);
    }
    kola.push(kolo);
    ucastnici = kolo.map((z) => z.vitez);
    nikdo = dalsiNikdo;
    k++;
  }
  return kola;
}
