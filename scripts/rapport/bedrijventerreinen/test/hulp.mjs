/* ============================================================================
   TOETSHULP · EEN TERREINREGISTER OP SCHIJF, ZONDER NETWERK
   ----------------------------------------------------------------------------
   De toetsen in deze map moeten twee dingen kunnen: rekenen op een register
   waarvan ELKE waarde bekend is, en vaststellen hoe de laag zich gedraagt
   wanneer een bestand er NIET is. Beide vragen een echt bestand op schijf,
   want `laadTerreinregister()` leest schijf — dat is het punt van een register.

   Daarom een wegwerpmap per toetsbestand in plaats van een gedeelde:
   `scripts/toets.mjs` draait de bestanden parallel, en twee toetsen die
   dezelfde map schrijven zouden elkaars register overschrijven. Dat is precies
   het soort rood dat niets met de code te maken heeft.
   ========================================================================== */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

/* Drie terreinen die elk een ander geval dekken. Alle waarden zijn verzonnen
   in de zin dat zij niet uit de bron komen — maar de VORM komt wel uit de
   bron, en daar gaan deze toetsen over. */
export const TERREIN_VOLLEDIG = Object.freeze({
  rin: '900001',
  naam: 'Proefpark Noord',
  kern_naam: 'Proefdorp',
  jaar: 2024,
  gem_codes: 'GM0202',
  gem_namen: 'ARNHEM',
  prov_codes: '25',
  prov_namen: 'GELDERLAND',
  coropcodes: '12',
  coropnamen: 'ARNHEM/NIJMEGEN',
  ha_bruto: 50,
  ha_netto: 40,
  ha_uitgegeven: 30,
  ha_uitgeefbaar: 8,
  vol: false,
  status: 'GEACCORDEERD',
  plan_fase: '1',
  type: 'B',
  milieuzone: false,
  max_milieucategorie: '3',
  start_jaar: 1978,
  terreinbeheer: 'PROEFDORP',
  gegevensbeheer: 'Provincie GELDERLAND',
  parkmanagement: true,
  verouderd: true,
  oorzaak_veroudering: 'A',
  ha_bruto_verouderd: 12,
  ha_facelift: 0,
  ha_revitalisering: 7,
  ha_zware_revitalisering: 0,
  ha_herprofilering: 0,
  ha_transformatie: 0,
  externe_bereikbaarheid: 'A',
  spoorontsluiting: 'A',
  waterontsluiting: 'E',
  parkeren: 'A',
  opmerking_jaar: null,
});

/* HET TERREIN WAAR DE BRON ZELF NIETS ZEGT. Geen kern, geen parkmanagement,
   geen veroudering, en een startjaar dat geen jaartal is — de val V2 uit
   bron.mjs, hier als geval. */
export const TERREIN_MAGER = Object.freeze({
  rin: '900002',
  naam: 'PROEFTERREIN ZUID',
  kern_naam: null,
  jaar: 2022,
  gem_codes: 'GM0202',
  gem_namen: 'ARNHEM',
  ha_bruto: 3,
  ha_netto: 0,
  ha_uitgeefbaar: 0,
  vol: null,
  status: null,
  plan_fase: 'GEACCORDEERD',
  type: null,
  max_milieucategorie: null,
  start_jaar: 2,
  parkmanagement: null,
  verouderd: null,
  oorzaak_veroudering: null,
  ha_facelift: null,
  ha_revitalisering: null,
  ha_zware_revitalisering: null,
  ha_herprofilering: null,
  ha_transformatie: null,
});

/* Een terrein in een ANDERE gemeente, zodat een gemeenteselectie aantoonbaar
   selecteert in plaats van alles teruggeeft. */
export const TERREIN_ELDERS = Object.freeze({
  rin: '900003',
  naam: 'Proefpark Elders',
  kern_naam: 'Elderdorp',
  jaar: 2024,
  gem_codes: 'GM0014',
  gem_namen: 'GRONINGEN',
  ha_bruto: 20,
  ha_netto: 18,
  ha_uitgeefbaar: 0,
  vol: true,
  type: 'B1',
  start_jaar: 1995,
  parkmanagement: false,
  verouderd: false,
});

/** Het register zoals `haal.mjs` het wegschrijft, met drie terreinen erin. */
export function kenmerkenbestand() {
  return {
    _toelichting: 'Toetsregister. Niet uit de bron; de vorm komt wel uit de bron.',
    bron: 'IBIS Bedrijventerreinen via WFS op warmteatlas.nl (GeoServer, aanbieder RVO)',
    bron_url: 'https://www.warmteatlas.nl/geoserver/WarmteAtlas/wfs?toets',
    bron_datum: '2026-12-03',
    licentie: 'CC-0 1.0 volgens het registerrecord van het Interprovinciaal Overleg',
    credit: 'IBIS Bedrijventerreinen, Interprovinciaal Overleg',
    voorwaarde: 'altijd met het peiljaar erbij; de laag mengt peiljaren',
    scope: 'BEDRIJVENTERREIN',
    peiljaren: { 2022: 1, 2024: 2 },
    per_gemeente: {
      '0202': [TERREIN_VOLLEDIG, TERREIN_MAGER],
      '0014': [TERREIN_ELDERS],
    },
  };
}

/** Het OUDE bewijsbestand: dezelfde terreinen met zeven attributen. */
export function bewijsbestand() {
  const kaal = (t) => ({
    rin: t.rin, naam: t.naam, jaar: t.jaar,
    ha_bruto: t.ha_bruto, ha_netto: t.ha_netto, ha_uitgeefbaar: t.ha_uitgeefbaar, type: t.type ?? null,
  });
  return {
    _toelichting: 'Toetsregister in de oude zevenveldenvorm.',
    bron: 'IBIS Bedrijventerreinen via WFS op warmteatlas.nl (GeoServer, aanbieder RVO)',
    bron_datum: '2026-10-10',
    scope: 'BEDRIJVENTERREIN',
    per_gemeente: {
      '0202': [kaal(TERREIN_VOLLEDIG), kaal(TERREIN_MAGER)],
      '0014': [kaal(TERREIN_ELDERS)],
    },
  };
}

/**
 * Zet een wegwerpmap neer met de gevraagde bestanden erin.
 *
 * @param {object} [wat]
 * @param {boolean} [wat.kenmerken] het nieuwe bestand neerzetten
 * @param {boolean} [wat.bewijs]    het oude bestand neerzetten
 * @returns {{map:string, kenmerkenpad:string, bewijspad:string, ruim:Function}}
 */
export function zetRegisterNeer({ kenmerken = true, bewijs = true } = {}) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-terreinen-'));
  mkdirSync(join(map, 'data', 'bedrijventerreinen'), { recursive: true });
  mkdirSync(join(map, 'data', 'bewijs'), { recursive: true });
  const kenmerkenpad = join(map, 'data', 'bedrijventerreinen', 'ibis-kenmerken.json');
  const bewijspad = join(map, 'data', 'bewijs', 'bedrijventerreinen.json');
  if (kenmerken) writeFileSync(kenmerkenpad, JSON.stringify(kenmerkenbestand(), null, 1), 'utf8');
  if (bewijs) writeFileSync(bewijspad, JSON.stringify(bewijsbestand(), null, 1), 'utf8');
  return {
    map,
    kenmerkenpad,
    bewijspad,
    ruim: () => { try { rmSync(map, { recursive: true, force: true }); } catch { /* al weg */ } },
  };
}

/**
 * Een congestiestand in de vorm die `machineleesbareStand()` oplevert.
 *
 * De twee netvlakken staan hier met OPZET op een andere kleur: dat is het geval
 * waarin een samenvoeging zichtbaar fout zou zijn. Het is ook het gemeten geval
 * uit de kop van `capaciteit/index.mjs`: voor 7532CC staat de regionale
 * netbeheerder op TRANSPARANT en TenneT op ROOD.
 */
export function congestiestand({ afnameRnb = 'TRANSPARANT', afnameTennet = 'ROOD', terugRnb = 'ORANJE', terugTennet = 'TRANSPARANT' } = {}) {
  return {
    vorm: 'PER_RICHTING',
    afname: { MIDDENSPANNING_RNB: afnameRnb, HOOGSPANNING_TENNET: afnameTennet },
    teruglevering: { MIDDENSPANNING_RNB: terugRnb, HOOGSPANNING_TENNET: terugTennet },
    beperkt_afname: true,
    beperkt_teruglevering: true,
    gebied: 'Proefgebied',
    vernieuwd_op: '2026-11-01',
  };
}

/** Een netbeheerderuitkomst zoals `netbeheerderVoor()` hem geeft. */
export function netbeheerderstand({ mag = true } = {}) {
  return mag
    ? {
      status: 'GEMETEN',
      waarde: { netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', aandeel_grootste: 100 },
      bron: 'Netbeheerderregister (eigen afgeleide uit mijnaansluiting open data)',
      herkomst: 'AFGELEID',
      sleutel: 'liander',
      zekerheid: 'EENDUIDIG',
      mag_als_de_netbeheerder_worden_genoemd: true,
      waarom_niet_genoemd: null,
    }
    : {
      status: 'GEMETEN',
      waarde: { netbeheerder: null, zekerheid: 'VERDEELD' },
      bron: 'Netbeheerderregister (eigen afgeleide uit mijnaansluiting open data)',
      herkomst: 'AFGELEID',
      sleutel: null,
      zekerheid: 'VERDEELD',
      mag_als_de_netbeheerder_worden_genoemd: false,
      waarom_niet_genoemd:
        'deze gemeente raakt meer dan één netbeheergebied; geen enkele netbeheerder mag als DE '
        + 'netbeheerder van deze gemeente worden genoemd',
    };
}

/** Een initiatievenuitkomst zoals `initiatievenVoor()` hem geeft. */
export function initiatievenstand({ opTerrein = null, soort = 'energy-hub' } = {}) {
  const treffers = [
    {
      sleutel: 'gmb-toets-1',
      niveau: 'GEMEENTE',
      waarom: 'de bekendmaking is van deze gemeente',
      initiatief: {
        sleutel: 'gmb-toets-1',
        naam: 'Proefhub in de gemeente',
        soort,
        locatie: { gemeentecode: '0202', gemeentenaam: 'Arnhem', plaats: null, terrein: opTerrein },
        status: 'IN_VOORBEREIDING',
        bron: { naam: 'KOOP SRU (toets)', url: 'https://example.invalid/toets' },
      },
    },
  ];
  return {
    status: 'GEMETEN',
    waarde: { aantal_publicaties: 1, treffers, per_status: {}, mogelijke_dubbelingen: [] },
    bron: 'Initiatievenregister (eigen register uit officiële bekendmakingen)',
    herkomst: 'VASTGESTELD_FEIT',
    opgehaald: '2026-12-03',
  };
}
