/* ============================================================================
   DE INGANG VAN DE ZONREKENKERN
   ----------------------------------------------------------------------------
   Eén bestand om te importeren, zodat een afnemer niet hoeft te weten hoe de
   kern intern is opgedeeld. Hier staat GEEN rekenregel: dit is uitsluitend een
   doorgeefluik. Wie hier een tweede berekening neerzet, maakt de tweede
   implementatie die deze map juist opheft.
   ========================================================================== */
export {
  rekenZon,
  rekenZonOpTotaal,
  weigerDak,
  vermogenUit,
  opbrengstUit,
  weergave,
  AANNAMES,
  GRENZEN,
  BEREKENINGSVERSIE,
  ZONSTATUS,
  INVOERVORM,
  GETOONDE_GRENS,
  TRAP,
  LEESBAARHEID,
} from './kern.mjs';
