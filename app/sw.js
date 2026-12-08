// Skoretap na webu — práce bez signálu (rozhodnuti/050).
//
// Zápas se počítá v telefonu a na síť nikdy nečeká. Proto se celá aplikace
// uloží do mezipaměti a otevře se i bez signálu. Při nové verzi se změní
// VERZE a stará mezipaměť se smaže.
var VERZE = 'skoretap-app-37';
// Překlad (texty/<jazyk>.json) se uloží sám při prvním otevření se
// signálem — stahovat předem všech 24 jazyků by bylo zbytečné.
var SOUBORY = [
  './',
  './index.html',
  './manifest.webmanifest',
  './jadro/skoretap-jadro.mjs',
  './detail.js',
  './jazyky.js',
  './ucet.js',
  './plan.js',
  './federace.js',
  './pojistky.js',
  './logika.js',
  './pozadi/kurt.jpg', './pozadi/hala.jpg', './pozadi/slunce.jpg', './pozadi/zelena.jpg', './pozadi/noc.jpg', './pozadi/rakety.jpg',
  './archivo.ttf',
  './ikona-180.png',
  './ikona-192.png',
  './ikona-512.png'
];

// ------------------------------------------------ jedna verze naráz
// Do kontroly 8 šla stránka ze sítě a moduly podle toho, odkud přišla
// stránka — se slabým signálem tak mohla nová stránka dostat staré jádro
// z mezipaměti (bílá stránka), nebo naopak. Teď (kontrola 8, 6. 12. 2026):
//
//  - Stránka i všechny soubory ze SOUBORY jdou VŽDYCKY z mezipaměti
//    aktuální VERZE. Ta se plní najednou při instalaci (addAll: buď celá,
//    nebo vůbec), takže stránka a moduly jsou vždycky z téže verze.
//    Bez signálu i se slabým signálem se aplikace otevře hned.
//  - Novou verzi přinese nový sw.js (prohlížeč ho kontroluje při otevření,
//    stránka i po návratu do aplikace). Nainstaluje se celá na pozadí,
//    hned převezme řízení a stránka se znovu načte, až je hráč na úvodu
//    (index.html, controllerchange) — nikdy uprostřed zápasu.
//  - Proto se při KAŽDÉ změně souboru v app/ musí zvýšit VERZE. Jinak se
//    změna k hráčům s aplikací na ploše nedostane.
//  - Ostatní (texty/<jazyk>.json): z mezipaměti, když tam jsou, a na pozadí
//    se obnoví ze sítě; jinak ze sítě a uloží se.

var CESTY = SOUBORY.map(function (u) { return new URL(u, self.location.href).pathname; });
function jeTextJazyka(url) { return /\/texty\/[a-z]{2}\.json$/.test(new URL(url).pathname); }

// Překlady uložené za běhu ve starých mezipaměťech (každý hráč má jen svůj
// jazyk). Dřív je nová VERZE smazala se vším ostatním a další otevření bez
// signálu bylo anglicky. (kontrola 8)
function textyZeStarych() {
  return caches.keys().then(function (klice) {
    return Promise.all(klice.filter(function (k) { return k !== VERZE; }).map(function (k) {
      return caches.open(k).then(function (c) {
        return c.keys().then(function (r) {
          return r.filter(function (x) { return jeTextJazyka(x.url); }).map(function (x) { return { c: c, r: x }; });
        });
      });
    }));
  }).then(function (s) { return [].concat.apply([], s); });
}
// Do nové mezipaměti: [cerstve] = nejdřív zkusit ze sítě, jinak stará kopie.
function prenesTexty(cerstve) {
  return Promise.all([caches.open(VERZE), textyZeStarych()]).then(function (v) {
    var nova = v[0];
    return Promise.all(v[1].map(function (p) {
      return nova.match(p.r.url).then(function (uz) {
        if (uz) return;
        var stara = function () { return p.c.match(p.r).then(function (o) { if (o) return nova.put(p.r.url, o); }); };
        if (!cerstve) return stara();
        return fetch(new Request(p.r.url, { cache: 'reload' })).then(function (o) {
          if (!o.ok) return stara();
          return nova.put(p.r.url, o);
        }, stara);
      }).catch(function () { /* jeden jazyk nesmí shodit instalaci */ });
    }));
  });
}

self.addEventListener('install', function (e) {
  // 'reload': obejít HTTP mezipaměť prohlížeče (GitHub drží soubory 10 minut),
  // jinak by i nová mezipaměť mohla být smíchaná ze dvou verzí. (kontrola 4)
  e.waitUntil(caches.open(VERZE).then(function (c) {
    return c.addAll(SOUBORY.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }).then(function () { return prenesTexty(true); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(prenesTexty(false).catch(function () {}).then(function () {
    return caches.keys();
  }).then(function (klice) {
    return Promise.all(klice.filter(function (k) { return k !== VERZE; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  // Stránka aplikace je jen app/ a app/index.html; jiná stránka jde ze sítě.
  var stranka = e.request.mode === 'navigate' && (url.pathname === CESTY[0] || url.pathname === CESTY[1]);
  var predem = stranka || CESTY.indexOf(url.pathname) >= 0;
  e.respondWith(caches.open(VERZE).then(function (c) {
    // Stránka (i s ?lang=…) je uložená jako './'.
    var klic = stranka ? new URL('./', self.location.href).href : e.request;
    return c.match(klic, { ignoreSearch: true }).then(function (k) {
      var zeSite = function () {
        return fetch(e.request.url, { cache: 'no-cache' }).then(function (o) {
          // Ukládat jen dobrou odpověď: chyba serveru (404, 5xx) by jinak
          // přepsala dobrou kopii (kontrola 5. 12. 2026). Soubory verze
          // se za běhu nepřepisují — mění je jen instalace nové VERZE.
          if (o.ok && !predem) c.put(e.request, o.clone());
          return o;
        });
      };
      if (k && predem) return k;
      if (k) { zeSite().catch(function () {}); return k; } // překlad: hned z kopie, na pozadí obnovit
      return zeSite();
    });
  }));
});

// Překlad (texty/<jazyk>.json) si stránka řekne uložit sama (jazyky.js) —
// při prvním otevření se stáhl dřív, než tu service worker byl, a bez
// signálu pak chyběl. (kontrola 2, 5. 12. 2026)
self.addEventListener('message', function (e) {
  var url = e.data && e.data.ulozit;
  if (typeof url !== 'string') return;
  try { if (new URL(url).origin !== location.origin || !jeTextJazyka(url)) return; } catch (x) { return; }
  e.waitUntil(caches.open(VERZE).then(function (c) { return c.add(new Request(url, { cache: 'no-cache' })); }).catch(function () {}));
});
