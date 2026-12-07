/* ============================================================================
   DE TWAALF PAGINAREIZEN ALS GEGEVEN — §62, §63, §64
   ----------------------------------------------------------------------------
   Deze lijst stond in `scripts/browsertest-twaalf.mjs`, een script dat bij het
   importeren meteen een server start. Daardoor was zij voor niets anders dan
   dat script te lezen, en moest elke andere poort haar overschrijven of raden.

   GEMETEN GEVOLG: `scripts/browsertest/veertien.mjs` wil weten WELKE van de
   veertien uitbreidingen van §64 al door de twaalf worden gedekt. Zonder deze
   module zou dat register die dekking als tekst moeten beweren. Een register
   dat zijn eigen dekking opschrijft, meet niets.

   WAAROM TWAALF, EN WELKE TWAALF: zie de kop van `browsertest-twaalf.mjs`.
   Hier staan alleen de gegevens, zonder opslag, zonder server en zonder
   neveneffect.
   ========================================================================== */

/**
 * De twaalf reizen: pagina, de paginafamilie en de zoekintentie.
 *
 * `familie` en `intentie` zijn hier de VERWACHTING. `browsertest-twaalf.mjs`
 * legt ze tegen `data/seo/paginaclassificatie.json` aan en meldt het verschil;
 * zo is een verschoven classificatie een meting en geen stille aanname.
 */
export const REIZEN = Object.freeze([
  { pagina: '/regios/drenthe/aa-en-hunze', familie: 'gemeente', intentie: 'gebiedsrapportage' },
  { pagina: '/regios/drenthe', familie: 'regio', intentie: 'gebiedsrapportage' },
  { pagina: '/kennis', familie: 'overzicht', intentie: 'netcongestieanalyse' },
  { pagina: '/kennis/batterij-dimensioneren', familie: 'kennis', intentie: 'batterijverkenning' },
  { pagina: '/laadplein', familie: 'oplossing', intentie: 'laadpleinanalyse' },
  { pagina: '/sectoren/opslag-en-distributie', familie: 'sector', intentie: 'vastgoedenergieanalyse' },
  { pagina: '/kennis/energiehandel-en-flexibiliteit', familie: 'kennis', intentie: 'ems-verkenning' },
  { pagina: '/kennis/terugleverbeperking', familie: 'kennis', intentie: 'zonpotentieel' },
  { pagina: '/kennis/subsidiemechanismen', familie: 'kennis', intentie: 'subsidieverkenning' },
  { pagina: '/sectoren/transport-en-wagenparken', familie: 'sector', intentie: 'elektrificatieanalyse' },
  { pagina: '/sectoren/bedrijventerreinen', familie: 'sector', intentie: 'bedrijventerreinrapportage' },
  { pagina: '/toepassingen/meerdere-locaties', familie: 'toepassing', intentie: 'portefeuillescan' },
]);

/** De zoekintenties die de twaalf samen aflopen. */
export function intentiesVanDeTwaalf() {
  return new Set(REIZEN.map((r) => r.intentie));
}

export default REIZEN;
