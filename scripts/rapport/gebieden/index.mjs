/* ============================================================================
   GEBIEDEN — DE INGANG, EN DE NAAD DIE OPEN STAAT
   ----------------------------------------------------------------------------
   AREA-04, geografische entiteitsstructuur met stabiele identificaties.

   VIER LAGEN, ELK MET ÉÉN TAAK:

     stelsels.mjs    welke code uit welk stelsel komt — en weigeren bij twijfel
     entiteiten.mjs  de entiteit, de ouderketen en de overlaptoets
     resolutie.mjs   naam, code of punt → entiteit, met de onzekerheid erbij
     historie.mjs    verlopen jaargang versus opgeheven gebied, plus opvolger

   Deze map raakt het netwerk NIET zelf. Het enige netwerkpad loopt via
   `scripts/rapport/adapters/cbs-gebiedsindelingen.mjs`, die zijn eigen
   licentiepoort, timeout en retry heeft. Een tweede ophaalpad zou een tweede
   plek opleveren waar een licentie kan ontbreken.

   ────────────────────────── DE NAAD NAAR DE ENGINE ─────────────────────────
   `scripts/rapport/engine.mjs` doet de stelselvertaling vandaag inline, op
   regel 286–301 (gemeten in deze sessie):

       const statcode = /^\d{4}$/.test(String(gem.gemeentecode))
         ? `GM${gem.gemeentecode}`
         : String(gem.gemeentecode);
       const grens = await cbsGebied({ rubriek: 'gemeente', statcode, ... });

   Die twee regels zijn precies wat `naarStatcode()` doet, maar voor één soort.
   DE AANSLUITING IS NIET DOOR DEZE WERKSTROOM GELEGD — engine.mjs is een
   gedeeld bestand. Wat de hoofdsessie moet doen, exact:

     1. import toevoegen in engine.mjs:
            import { naarStatcode } from './gebieden/stelsels.mjs';
     2. de drie regels hierboven vervangen door:
            const s = naarStatcode(gem.gemeentecode, { soort: 'gemeente' });
            if (!s.ok) { feiten[GEBIEDSAGGREGATIE] = { status: B.STATUS.FOUT,
              waarde: null, waarom: s.waarom }; }
            else { ... await cbsGebied({ rubriek: 'gemeente', statcode: s.statcode, ... }) }
        `naarStatcode` is SYNCHROON en raakt geen netwerk.
     3. de jaarcode blijft expliciet meegegeven worden — dat is al zo en moet
        zo blijven; zie de meting in historie.mjs, punt 1.

   De winst is niet die ene regel. De winst is dat wijk, buurt, provincie en
   bedrijventerrein dezelfde vertaling krijgen zonder dat er een tweede regexp
   op een tweede aanroepplek bij komt, en dat een onbekende vorm WEIGERT in
   plaats van door te lopen als '0202'.
   ========================================================================== */
export {
  STELSELS, SOORTEN, SOORT_PER_VOORVOEGSEL, LANDEN,
  JAARGANG_ONDERGRENS, JAARGANG_BOVENGRENS, BOTSENDE_VIERCIJFERIGE_CODES,
  herkenCode, naarStatcode, naarKaleGemeentecode, gemeenteUitStatcode,
  wijkUitStatcode, splitsJrStatcode, maakJrStatcode,
} from './stelsels.mjs';

export {
  maakGebied, uitCbsKenmerken, uitRegisterGemeente, uitIbisTerrein,
  ouderVan, ouderketen, ligtIn, relatie, RELATIE, controleerOverlap, ontdubbel,
  provincieUitRegister, kernnaam, plat, LAND_NL,
} from './entiteiten.mjs';

export {
  ZEKERHEID, WIJZE, CODEROUTE_MOGELIJK,
  resolveerGebied, resolveerCode, resolveerNaamInLijst, uitAdapterWaarde,
} from './resolutie.mjs';

export {
  GELDIGHEID, LABELPUNT_COLLECTIES,
  beoordeelGeldigheid, vergelijkJaargangen, historieVanCode, leidOpvolgerAf,
  labelpuntUrl, labelpuntenUitFeatures,
} from './historie.mjs';
