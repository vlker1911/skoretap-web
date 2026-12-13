// Pojistky proti dvojímu ťuknutí ve webové verzi — stejné jako v aplikaci
// (ZapasViewModel.kt, OKNO_DVOJIHO_BODU_MS). Rychlé dvojí ťuknutí na půlku
// přidalo dva body a dvojí Zpět vrátilo dva. Falešný bod je horší než
// chybějící. Samostatně, ať se dá otestovat (nastroje/pojistky.test.mjs).
// (kontrola 2, 5. 12. 2026)

export var OKNO_DVOJIHO_BODU_MS = 1500;

export function pojistkaTukani() {
  var posledniBod = null; // { tym, ted }
  var posledniZpet = -Infinity;
  return {
    // Smí bod pro tým projít? Druhý bod TÉHOŽ týmu do 1,5 s je skoro
    // jistě tentýž bod ťuknutý dvakrát; bod druhého týmu projde hned.
    smiBod: function (tym, ted) {
      // Záporný rozdíl = hodiny šly zpátky (oprava času): smí. Dřív se
      // celou hodinu po posunu zahazoval každý bod téhož týmu. (kontrola 12)
      var d = posledniBod ? ted - posledniBod.ted : Infinity;
      return !(posledniBod && posledniBod.tym === tym && d >= 0 && d < OKNO_DVOJIHO_BODU_MS);
    },
    // Zapsat jen bod, který engine opravdu přijal.
    bylBod: function (tym, ted) { posledniBod = { tym: tym, ted: ted }; },
    // Zpět: druhé do 1,5 s se zahodí. Vrací, jestli smí projít.
    smiZpet: function (ted) {
      var d = ted - posledniZpet;
      if (d >= 0 && d < OKNO_DVOJIHO_BODU_MS) return false;
      posledniZpet = ted;
      return true;
    },
    // Po Zpět jde týž bod zadat hned znovu (opravený omyl), jako v aplikaci.
    poZpet: function () { posledniBod = null; }
  };
}
