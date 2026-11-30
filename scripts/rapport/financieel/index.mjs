/* ============================================================================
   REPORT ENGINE — FINANCIELE BUITENDEUR (FIN-01, FIN-02)
   ----------------------------------------------------------------------------
   EEN INGANG, in dezelfde vorm als `toetsLicenties(rapport, html)`. Dit bestand
   bevat geen logica; het is de plek waar `cli.mjs` en `uitgifte.mjs` één import
   kunnen doen zonder drie paden te kennen.

   WAT WAAR ZIT

     `goedkeuring.mjs`  de prijsVERSIE als toestand: CONCEPT, GOEDGEKEURD,
                        VERLOPEN. Alleen GOEDGEKEURD laat een bedrag door.
                        `rekenMetGoedkeuring()` is de route naar een
                        klantdocument; `bereken()` uit `financieel.mjs` blijft
                        de route van de motor.

     `klantregel.mjs`   de scheiding als datastructuur: een WITTE lijst voor
                        wat de klant ziet, en een interne opbouw die niet te
                        serialiseren is.

     `lekpoort.mjs`     de poort op het GERENDERDE document. `toetsLek()` meet,
                        `eisGeenLek()` gooit, `schrijfAlsSchoon()` schrijft het
                        bestand niet bij een treffer.

   WAT DIT NIET DOET. Niets hiervan is aangesloten op `engine.mjs`, `cli.mjs`
   of `render.mjs`. Die bestanden zijn van de hoofdsessie; de naden staan
   beschreven in de oplevering van deze werkstroom en bewust open gelaten.
   ========================================================================== */
export {
  GOEDKEURINGSSTAAT, GOEDKEURINGSVELDEN,
  beoordeelPrijsversie, rekenMetGoedkeuring,
} from './goedkeuring.mjs';

export {
  KLANTVELDEN, STAPVELDEN, GOEDKEURINGSVELDEN_KLANT,
  maakKlantregel, maakInterneOpbouw, interneSamenvatting, isInterneOpbouw,
} from './klantregel.mjs';

export {
  LEKPOORTEN, toetsLek, eisGeenLek, schrijfAlsSchoon, toetsBestand,
  zonesUit, ontcijfer, prijsversiesVanBedragen,
} from './lekpoort.mjs';
