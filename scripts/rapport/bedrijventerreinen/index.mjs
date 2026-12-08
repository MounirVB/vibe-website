/* ============================================================================
   BEDRIJVENTERREININTELLIGENCE — HET REGISTER EN DE VERRIJKING
   ----------------------------------------------------------------------------
   DATA-03 (§15) en INT-04 (§53). Eén ingang voor de vraag: wat weten wij van
   dít bedrijventerrein, en met welke zekerheid.

   ═══════════════════════ WAT HIER NIET WORDT GEBOUWD ═══════════════════════
   §7 verbiedt parallelle componenten. Deze laag LEENT daarom alles wat al
   bestaat, en de leningen staan hier bij naam zodat niemand ze per ongeluk
   nabouwt:

     gebieden/entiteiten.mjs   `uitIbisTerrein()` maakt de gebiedsentiteit van
                               een terrein, met de gemeente als ouder. De
                               gebiedssoort `bedrijventerrein` en het stelsel
                               `IBIS_RIN` bestaan al in `gebieden/stelsels.mjs`.
     gebiedsprofielen/         `maakGebiedsprofiel()` met `metingen.terreinen`
                               draagt de vier terreinvelden al — zie
                               `profielVoorTerrein()` onderaan. Er komt hier
                               GEEN tweede profielvorm.
     capaciteit/index.mjs      `machineleesbareStand()` is de ENIGE afleiding
                               van een congestiestand, en
                               `toetsGeenAansluituitspraak()` de enige grendel
                               daarop. Deze laag rekent geen kleur zelf uit.
     netbeheerder-…mjs         `netbeheerderVoor()` beslist of een netbeheerder
                               mag worden genoemd. Die weigering wordt hier
                               niet omzeild.
     initiatieven.mjs          `initiatievenVoor()` selecteert initiatieven per
                               gebied, met acht poorten bij het laden.
     contracten.mjs            `OPLOSSINGEN`, `RELEVANTIE` en
                               `HERKOMSTKLASSE`. Geen eigen lijsten.
     bronnen.mjs               `RECHTEN.ibis` — de enige plek waar dit recht
                               staat.

   ════════════════════ TWEE GRENZEN DIE HIER WORDEN AFGEDWONGEN ══════════════
   1 · EEN GEMEENTEGETAL IS GEEN TERREINGETAL. De pandtelling, de
       bedrijfstakverdeling, de netbeheerder en de congestiestand zijn alle
       vier GEMEENTElijk. Zij komen in de uitkomst terecht in één blok,
       `gemeentelijke_context`, dat zijn eigen `geldt_voor: 'GEMEENTE'` en
       `geldt_niet_voor` draagt — dezelfde vorm die `capaciteit/index.mjs` voor
       een gebiedsstand gebruikt. Geen enkel gemeentegetal wordt een
       terreinveld. Dat is niet netheid: 3.646 terreinen in 338 gemeenten
       betekent gemiddeld bijna elf terreinen per gemeente, dus een
       gemeentegetal aan één terrein hangen is gemiddeld een factor elf mis.

   2 · EEN GEBIEDSSTAND IS GEEN AANSLUITINGSUITSPRAAK. De congestiestand komt
       AANGELEVERD binnen — deze laag doet geen enkele opvraging — en reist
       ongewijzigd mee, met beide netvlakken apart. `keurUitkomst()` laat zowel
       `toetsGeenAansluituitspraak()` als `toetsGeenGebiedsverbruik()` over de
       hele uitkomst lopen.

   ══════════════════════════ DE GEMETEN STAND ════════════════════════════════
   Alles hieronder is op 3 december 2026 geteld.

     3.646 terreinen in 338 gemeenten, 3.646 unieke RIN-waarden.
     3.646 van 3.646 dragen naam, gemeente, peiljaar en bruto/netto hectares.
     3.641 dragen een kern (KERN_NAAM) — dat is §15 'Woonplaats'.
     3.144 dragen een parkmanagement-antwoord, waarvan 840 JA.
     3.354 dragen een verouderingsantwoord, waarvan 712 JA.
       548 dragen uitgeefbaar oppervlak boven nul.
       323 dragen hectares in een herstructureringsvorm.
         0 dragen een terreingrens, een postcode, een pand of een dak.

   DE VEERTIEN VELDEN VAN §15, VERDEELD NAAR WAT ZE KÚNNEN ZIJN:

     3  FEIT uit de bron zelf              naam, gemeente, woonplaats
     2  AFGELEID uit de bron zelf          collectieve_kansen,
                                           relevante_energieoplossingen
     4  AFGELEID over de gemeente          netbeheerder, congestiegebieden,
                                           lokale_initiatieven, energy_hubs
     4  WACHTEN OP DE TERREINGRENS         geografische_begrenzing,
                                           vastgoedvoorraad, bouwjaren,
                                           dakpotentieel
     1  GEEN BRON OP TERREINNIVEAU         bedrijfssectoren

   Vier velden wachten dus op ÉÉN ontbrekende dataset, en dat mag de tien
   andere niet tegenhouden — §15 zegt dat letterlijk.

   GEMETEN OP HET GROOTSTE TERREIN VAN ARNHEM: Rijnpark, RIN 812, 59,0089 ha
   netto, kern Arnhem, parkmanagement JA, niet verouderd, niet vol, 0 ha
   uitgeefbaar, startjaar 1985. Met de netbeheerder- en initiatievenlaag erbij
   en zonder congestiestand: 3 FEIT, 3 AFGELEID, 8 ONTBREEKT — en alle acht met
   een reden. `test/index.test.mjs` houdt dat tegen de code aan.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

import { HERKOMSTKLASSE, OPLOSSINGEN, RELEVANTIE, RELEVANTIELABEL } from '../contracten.mjs';
import { RECHTEN, STATUS } from '../bronnen.mjs';
import { NETVLAK, toetsGeenAansluituitspraak, GELDT_NIET_VOOR } from '../capaciteit/model.mjs';
import { uitIbisTerrein } from '../gebieden/entiteiten.mjs';
import { maakGebiedsprofiel } from '../gebiedsprofielen/profiel.mjs';
/* Het OBJECTkansenregister. Zie `keurKansbrug()` onderaan dit bestand voor
   waarom de import deze richting op gaat en niet de andere. */
import { REGEL as OBJECTREGEL } from '../kansen/regels.mjs';

import {
  BRONNAAM, ROUTE, KENMERKENPAD, BEWIJSPAD, IMPORTCONTRACT, ATTRIBUTEN, VALLEN,
  beoordeelLevering,
} from './bron.mjs';
import {
  VELDEN, VELDORDE, VELDSTAND, HERKOMST_PER_STAND,
  feit, afgeleid, ontbreekt, nabijeMeting, dekkingVan, toetsGeenGebiedsverbruik,
} from './velden.mjs';

export {
  BRONNAAM, ROUTE, KENMERKENPAD, BEWIJSPAD, IMPORTCONTRACT, ATTRIBUTEN, VALLEN, beoordeelLevering,
} from './bron.mjs';
export {
  VELDEN, VELDORDE, VELDSTAND, HERKOMST_PER_STAND, dekkingVan,
  VERBODEN_VERBRUIKSVELDEN, toetsGeenGebiedsverbruik,
  feit, afgeleid, indicatief, ontbreekt, nabijeMeting,
} from './velden.mjs';

/* De repowortel, afgeleid uit de plek van dit bestand. Dezelfde reden als in
   `gebiedsprofielen/opslag.mjs`: de padliteralen blijven relatief zodat
   `scripts/sync/codelezer.mjs` ze in de afhankelijkheidsgraaf ziet, maar zij
   worden tegen de repowortel opgelost zodat de keten ook werkt wanneer het
   proces niet vanuit de wortel draait. */
const REPOWORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const absoluut = (p) => (isAbsolute(p) ? p : resolve(REPOWORTEL, p));

/** De grens waarbuiten een startjaar geen jaartal meer is. Zie val V2. */
export const STARTJAAR_ONDERGRENS = 1800;
export const STARTJAAR_BOVENGRENS = 2060;

/** De vier velden die op ÉÉN ontbrekende dataset wachten: de terreingrens. */
/* DE VIER VELDEN DIE OP DE TERREINGRENS WACHTTEN — EN WAAROM DEZE LIJST BLIJFT.
   Tot 8 december 2026 stonden alle vier altijd op ONTBREEKT. Sinds
   `haal-terreingrenzen.mjs` en `haal-panden.mjs` dragen zij per terrein een
   feit, ZODRA die lagen worden meegegeven. Zij wachten dus niet meer
   structureel, maar wél per terrein: vijf van de 3.646 terreinen dragen in de
   bron geen geometrie, en een aanroeper die de lagen niet meegeeft krijgt de
   oude stand.

   DE LIJST BLIJFT DAAROM BESTAAN ALS NAAM van de vier velden die aan de grens
   hangen, en `wacht_op_de_terreingrens` in het profiel noemt voortaan alleen
   de velden die voor DIT terrein werkelijk ontbreken. Een vaste lijst van vier
   zou liegen zodra er drie gevuld zijn. */
export const HANGT_AAN_DE_TERREINGRENS = Object.freeze([
  'geografische_begrenzing', 'vastgoedvoorraad', 'bouwjaren', 'dakpotentieel',
]);

/* De oude naam blijft werken; hij staat in engine.mjs en in toetsen. */
export const WACHT_OP_DE_TERREINGRENS = HANGT_AAN_DE_TERREINGRENS;

/** De registervelden die in de terugval ontbreken. Zie `laadTerreinregister()`. */
const TERUGVAL_MIST = Object.freeze([
  'kern_naam', 'parkmanagement', 'verouderd', 'oorzaak_veroudering', 'start_jaar',
  'status', 'vol', 'max_milieucategorie', 'terreinbeheer',
  'ha_facelift', 'ha_revitalisering', 'ha_zware_revitalisering', 'ha_herprofilering', 'ha_transformatie',
]);

const isGetal = (n) => typeof n === 'number' && Number.isFinite(n);
const positief = (n) => isGetal(n) && n > 0;

/* ============================================================================
   HET REGISTER
   ----------------------------------------------------------------------------
   TWEE BESTANDEN, EN HET TWEEDE IS DE REDEN DAT DEZE LAAG NIET BLOKKEERT.

   `data/bedrijventerreinen/ibis-kenmerken.json` draagt 37 attributen per
   terrein. `data/bewijs/bedrijventerreinen.json` draagt er zeven en is
   ouder — hij voedt de SEO- en Authority-laag en blijft ongemoeid.

   Ligt het eerste bestand er niet, dan valt deze laag terug op het tweede en
   ZEGT DAT: de velden die alleen uit de 37 attributen komen, gaan dan op
   ONTBREEKT met de naam van het bestand in de reden. Dat is §15 letterlijk
   nageleefd — één ontbrekende dataset blokkeert de rest niet — en het is
   tegelijk de toets erop, want de terugval is met een bestandsnaam te
   reproduceren.
   ========================================================================== */
export const REGISTERSOORT = Object.freeze({
  KENMERKEN: 'KENMERKEN',
  BEWIJS_TERUGVAL: 'BEWIJS_TERUGVAL',
});

/**
 * Leest het terreinregister.
 *
 * @param {object} [opties]
 * @param {string} [opties.kenmerkenpad]
 * @param {string} [opties.bewijspad]
 * @returns {{ok:boolean, soort?:string, waarom?:string, bron?:string, ...}}
 */
export function laadTerreinregister({ kenmerkenpad = KENMERKENPAD, bewijspad = BEWIJSPAD } = {}) {
  const kp = absoluut(kenmerkenpad);
  const bp = absoluut(bewijspad);

  const lees = (pad) => {
    try {
      return { ok: true, d: JSON.parse(readFileSync(pad, 'utf8')) };
    } catch (e) {
      return { ok: false, waarom: `${pad} is niet te lezen: ${e.message}` };
    }
  };

  const bouw = (d, soort, pad, misseAttributen) => {
    const perGemeente = new Map();
    const perRin = new Map();
    const botsingen = [];
    for (const [code, rijen] of Object.entries(d.per_gemeente || {})) {
      const lijst = [];
      for (const rij of rijen || []) {
        const rin = rij.rin === null || rij.rin === undefined ? null : String(rij.rin);
        if (!rin) continue;
        /* DUPLICAATCONTROLE OP RIN, zoals het importcontract hem voorschrijft.
           Een tweede voorkomen is een botsing en geen update: welke van de
           twee geldt, is niet uit de rijen zelf op te maken. */
        if (perRin.has(rin)) {
          botsingen.push({ rin, gemeenten: [perRin.get(rin).gemeentecode, code] });
          continue;
        }
        const met = Object.freeze({ ...rij, rin, gemeentecode: code });
        perRin.set(rin, met);
        lijst.push(met);
      }
      /* `||` en niet `??`: IBIS schrijft een onbekend netto oppervlak als 0.
         Zie val V6 in bron.mjs. */
      lijst.sort((a, b) => (b.ha_netto || b.ha_bruto || 0) - (a.ha_netto || a.ha_bruto || 0));
      perGemeente.set(code, Object.freeze(lijst));
    }
    return {
      ok: true,
      soort,
      pad,
      bron: d.bron || BRONNAAM,
      bron_url: d.bron_url || null,
      bron_datum: d.bron_datum || null,
      licentie: d.licentie || RECHTEN.ibis.licentie,
      credit: d.credit || RECHTEN.ibis.credit,
      voorwaarde: d.voorwaarde || RECHTEN.ibis.voorwaarde,
      scope: d.scope || 'BEDRIJVENTERREIN',
      peiljaren: d.peiljaren || null,
      mist_attributen: Object.freeze(misseAttributen),
      terreinen: perRin.size,
      gemeenten: perGemeente.size,
      rin_botsingen: Object.freeze(botsingen),
      perGemeente,
      perRin,
    };
  };

  if (existsSync(kp)) {
    const r = lees(kp);
    if (r.ok) return bouw(r.d, REGISTERSOORT.KENMERKEN, kenmerkenpad, []);
    /* Een onleesbaar kenmerkenbestand is géén reden om niets te leveren: de
       terugval bestaat juist voor dit geval. De reden reist mee. */
    if (existsSync(bp)) {
      const b = lees(bp);
      if (b.ok) {
        const uit = bouw(b.d, REGISTERSOORT.BEWIJS_TERUGVAL, bewijspad, TERUGVAL_MIST);
        return { ...uit, waarom_terugval: r.waarom };
      }
    }
    return { ok: false, waarom: r.waarom };
  }

  if (existsSync(bp)) {
    const b = lees(bp);
    if (!b.ok) return { ok: false, waarom: b.waarom };
    return {
      ...bouw(b.d, REGISTERSOORT.BEWIJS_TERUGVAL, bewijspad, TERUGVAL_MIST),
      waarom_terugval:
        `${kenmerkenpad} bestaat niet. Draai \`node scripts/rapport/bedrijventerreinen/haal.mjs\` `
        + 'om hem te maken; tot die tijd komen de velden uit de zeven attributen van '
        + `${bewijspad}.`,
    };
  }

  return {
    ok: false,
    waarom:
      `er is geen terreinregister: noch ${kenmerkenpad} noch ${bewijspad} bestaat. Draai `
      + '`node scripts/rapport/bedrijventerreinen/haal.mjs` of `node scripts/seo/haal-bewijs.mjs`.',
  };
}

/** De terreinen van één gemeente, grootste eerst. Een lege lijst is een antwoord. */
export function terreinenVoorGemeente(gemeentecode, { register }) {
  if (!register?.ok) return [];
  const code = String(gemeentecode ?? '').trim().padStart(4, '0');
  return register.perGemeente.get(code) || [];
}

/** Eén terrein op zijn RIN, of null. */
export function terreinOpRin(rin, { register }) {
  if (!register?.ok) return null;
  return register.perRin.get(String(rin)) || null;
}

/* ============================================================================
   DE GEMEENTELIJKE CONTEXT — HET BLOK DAT NOOIT EEN TERREINVELD WORDT
   ----------------------------------------------------------------------------
   Dezelfde vorm als een gebiedsstand in `capaciteit/index.mjs`: een `geldt_voor`
   en een `geldt_niet_voor`. Dat is geen opmaak maar de enige manier waarop een
   getal zijn eigen bereik meeneemt naar een afnemer die het misschien niet
   leest.
   ========================================================================== */
export const CONTEXT_GELDT_NIET_VOOR = Object.freeze([
  'het aantal panden, het vastgoed of de dakoppervlakte van dít bedrijventerrein',
  'de bedrijfssectoren die op dít terrein gevestigd zijn',
  'de netbeheerder van een individueel perceel of een individuele aansluiting',
  ...GELDT_NIET_VOOR,
]);

/**
 * Bouwt het gemeentelijke contextblok.
 *
 * Alles wat hier binnenkomt is AANGELEVERD. Deze functie doet geen opvraging
 * en leest geen bestand: de aanroeper bepaalt welke lagen hij heeft en welke
 * niet, en een laag die hij niet heeft, levert een reden in plaats van een gat.
 */
export function gemeentelijkeContext({
  gemeentecode, gemeentenaam = null,
  netbeheerder = null, congestie = null, initiatieven = null,
  bedrijfstakken = null, gebiedsprofiel = null,
} = {}) {
  return Object.freeze({
    geldt_voor: 'GEMEENTE',
    geldt_niet_voor: CONTEXT_GELDT_NIET_VOOR,
    gemeentecode: gemeentecode ?? null,
    gemeentenaam,
    netbeheerder,
    congestie,
    initiatieven,
    bedrijfstakken,
    gebiedsprofiel,
  });
}

/* ============================================================================
   DE VEERTIEN VELDEN, PER TERREIN
   ========================================================================== */
function veldNaam(rij) {
  if (!rij.naam) {
    return ontbreekt('naam', `terrein ${rij.rin} draagt geen PLAN_NAAM in de bron`);
  }
  return feit('naam', rij.naam, {
    bron: BRONNAAM, attribuut: 'PLAN_NAAM', peiljaar: rij.jaar ?? null,
    let_op: /^[^a-z]*$/.test(rij.naam) && /[A-Z]{3}/.test(rij.naam)
      ? 'de bron schrijft deze naam in hoofdletters. Deze laag zet hem niet machinaal om: '
        + "Nederlandse namen verdragen dat niet ('s-Hertogenbosch, Oud-Beijerland). Zie val V3."
      : null,
  });
}

/* ============================================================================
   DE TERREINGRENS IS ER — EN DAARMEE VERVALT DE REDEN ONDER VIER VELDEN
   ----------------------------------------------------------------------------
   Tot 8 december 2026 stonden `geografische_begrenzing`, `vastgoedvoorraad`,
   `bouwjaren` en `dakpotentieel` alle vier op ONTBREEKT, met één en dezelfde
   grond: de terreingrens was niet geïmporteerd, en zonder grens is er geen
   pand, geen bouwjaar en geen dak. Die grond staat in `WACHT_OP_DE_TERREINGRENS`
   en hij was juist.

   §3 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md draagt op
   die lagen werkelijk te ontsluiten en te INTEGREREN in onder meer de
   rapportagegenerator. Dat is nu gedaan:

     scripts/seo/haal-terreingrenzen.mjs  de grens per terrein, en daaruit
                                          oppervlakte, omtrek, vorm en ligging
     scripts/seo/haal-panden.mjs          de BAG-panden binnen die grens, en
                                          daaruit het dakvlak, de bouwjaren en
                                          de gebruiksmix

   DE LAGEN WORDEN MEEGEGEVEN EN NIET HIER GELEZEN. `verrijk()` krijgt ze als
   argument, net als `netbeheerder` en `congestie`. Deze module leest geen
   bestanden; wie haar aanroept bepaalt welke stand zij te zien krijgt, en dat
   is wat een toets een eigen stand laat meten.

   ZONDER LAAG BLIJFT HET VELD ONTBREKEN, met zijn oude reden. Vijf van de
   3.646 terreinen dragen in de bron geen geometrie; hun profiel zegt dat nog
   precies zo. Een veld dat stil op nul zou gaan, zou erger zijn dan een veld
   dat ontbreekt. */
function veldBegrenzing(rij, { grens = null } = {}) {
  if (!grens) {
    return ontbreekt('geografische_begrenzing', VELDEN.geografische_begrenzing.waarom_niet);
  }
  return feit('geografische_begrenzing', {
    oppervlakte_m2: grens.oppervlakte_m2,
    oppervlakte_ha: grens.oppervlakte_ha,
    omtrek_m: grens.omtrek_m,
    aantal_vlakken: grens.aantal_vlakken,
    gaten: grens.gaten,
    compactheid: grens.compactheid,
    bbox_rd: grens.bbox_rd,
    zwaartepunt_rd: grens.zwaartepunt_rd,
    ha_register: grens.ha_register,
    ha_kaart_vs_register: grens.ha_kaart_vs_register,
  }, {
    bron: BRONNAAM,
    attribuut: 'the_geom',
    peiljaar: grens.jaar ?? rij.jaar ?? null,
    let_op:
      'de maten zijn op de ingetekende grens gerekend in EPSG:28992 (RD), dus in meters zonder '
      + 'projectiecorrectie. `ha_kaart_vs_register` is het verschil met HA_BRUTO uit dezelfde '
      + 'bron: beide zijn van IBIS en meten iets anders — de kaartgrens tegenover de '
      + 'administratieve bruto-oppervlakte. De compactheid is 4·pi·A/P² en kan niet boven 1,0 '
      + 'komen; 1,0 hoort bij een cirkel.',
  });
}

function veldGemeente(rij, { gemeenteInRegister }) {
  if (!rij.gemeentecode) {
    return ontbreekt('gemeente', `terrein ${rij.rin} draagt geen bruikbare GEM_CODES`);
  }
  if (gemeenteInRegister === false) {
    return ontbreekt(
      'gemeente',
      `gemeentecode ${rij.gemeentecode} staat niet in data/geo/gemeenten.json. Een code die het `
      + 'eigen register niet kent, mag geen gemeentenaam dragen.',
    );
  }
  return feit('gemeente', {
    code: rij.gemeentecode,
    statcode: `GM${rij.gemeentecode}`,
    naam_in_bron: rij.gem_namen ?? null,
  }, {
    bron: BRONNAAM, attribuut: 'GEM_CODES', peiljaar: rij.jaar ?? null,
    let_op:
      'de gemeenteNAAM voor weergave komt uit het eigen register en niet uit GEM_NAMEN: dat veld '
      + 'staat gemeten bij 2.154 terreinen volledig in hoofdletters. De provincie komt ook uit het '
      + 'eigen register, want PROV_NAMEN is inconsistent gespeld.',
  });
}

function veldWoonplaats(rij, { terugval }) {
  if (rij.kern_naam) {
    return feit('woonplaats', rij.kern_naam, {
      bron: BRONNAAM, attribuut: 'KERN_NAAM', peiljaar: rij.jaar ?? null,
      let_op:
        'de kern zoals IBIS hem schrijft. NIET gevalideerd tegen een woonplaatsregister: deze '
        + 'repository heeft er geen (data/geo/gemeenten.json draagt geen woonplaats, en '
        + 'data/geo/plaatsresolutie.json is een plaats→gemeente-resolver voor de eigen '
        + 'projectlijst). Gemeten staan 2.603 van de 3.641 kernnamen in hoofdletters.',
    });
  }
  if (terugval) {
    return ontbreekt(
      'woonplaats',
      `het attribuut KERN_NAAM zit niet in ${BEWIJSPAD}: dat bestand vraagt zeven attributen op. `
      + `Draai \`node scripts/rapport/bedrijventerreinen/haal.mjs\` voor ${KENMERKENPAD}, waarin `
      + 'de kern bij 3.641 van de 3.646 terreinen staat.',
    );
  }
  return ontbreekt(
    'woonplaats',
    `terrein ${rij.rin} draagt geen KERN_NAAM. Gemeten geldt dat voor 5 van de 3.646 terreinen. `
    + 'De naam van het terrein is geen woonplaats: 218 namen dragen een haakje, en dat haakje is '
    + "niet altijd een plaats — gemeten voorbeelden zijn 'De Rieze (fases I t/m V)' en "
    + "'AKZO NOBEL TERREIN (RIJKSSTRAATWEG)'.",
  );
}

function veldVastgoedvoorraad(rij, { context, pandenOpTerrein = null }) {
  if (pandenOpTerrein) {
    return feit('vastgoedvoorraad', {
      panden: pandenOpTerrein.panden,
      panden_in_gebruik: pandenOpTerrein.panden_in_gebruik,
      grondvlak_m2: pandenOpTerrein.grondvlak_m2,
      grondvlak_mediaan_m2: pandenOpTerrein.grondvlak_mediaan_m2,
      grondvlak_grootste_m2: pandenOpTerrein.grondvlak_grootste_m2,
      verblijfsobjecten: pandenOpTerrein.verblijfsobjecten,
    }, {
      bron: 'Basisregistratie Adressen en Gebouwen (BAG) via PDOK',
      attribuut: 'bag:pand',
      peiljaar: null,
      let_op:
        'geteld binnen de ingetekende terreingrens: een pand hoort bij het terrein waarin zijn '
        + 'ZWAARTEPUNT ligt, en vlakken worden niet gesneden. Een pand dat over de grens heen ligt '
        + 'telt dus met zijn hele vlak bij één terrein. `verblijfsobjecten` is het aantal '
        + 'bedrijfseenheden uit de BAG en niet het aantal bedrijven: één bedrijf kan meerdere '
        + 'eenheden huren en een eenheid kan leegstaan.',
    });
  }
  const panden = context?.gebiedsprofiel?.panden ?? null;
  return ontbreekt('vastgoedvoorraad', VELDEN.vastgoedvoorraad.waarom_niet, {
    nabij: isGetal(panden)
      ? nabijeMeting({
        veld: 'panden_in_de_gemeente',
        waarde: panden,
        bron: 'PDOK BAG WFS (bag:pand), via het gebiedsprofiel van de gemeente',
        attribuut: 'panden_totaal',
        is_niet:
          'dit is het aantal panden in de HELE GEMEENTE en niet op dit terrein. Gemeten liggen er '
          + 'gemiddeld bijna elf terreinen in een gemeente met terreinen (3.646 in 338), dus dit '
          + 'getal aan één terrein hangen is gemiddeld een factor elf mis.',
      })
      : null,
  });
}

/* DE GEBRUIKSMIX VULT DIT VELD NIET, ZIJ STAAT ERNAAST. §3 van
   docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md vraagt een
   "sectormix per bedrijventerrein", en wat er met een rechtmatige bron op
   terreinniveau te meten is, is het GEBRUIKSDOEL van de panden uit de BAG.

   DAT IS NIET HETZELFDE GEGEVEN. De BAG zegt waarvoor een gebouw is bestemd —
   industriefunctie, kantoorfunctie, winkelfunctie — en niet in welke
   bedrijfstak de huurder zit: een kantoorfunctie kan een accountant of een
   groothandel huisvesten, en een industriehal een assemblagebedrijf of een
   distributiecentrum. Dit veld in de mix laten vullen zou een sectorverdeling
   voorwenden die niemand heeft gemeten.

   `nabijeMeting()` is precies voor dit geval gemaakt: een meting die ernaast
   hoort te staan met de mededeling wat zij NIET is. Daarom staan er nu twee —
   de typologie uit IBIS en de gebruiksmix uit de BAG — en blijft het veld zelf
   op ONTBREEKT met zijn eigen reden.

   EN HET BLIJVEN VEERTIEN VELDEN. §15 van de eerdere opdracht noemt veertien
   kenmerken, en `test/index.test.mjs` legt het veldenboek daar naast. Een
   vijftiende veld erbij zetten zou die telling laten liegen; een nabije meting
   past in het contract dat er al is. Hier stond eerst wél een vijftiende veld
   `gebruiksfuncties`, en die toets heeft hem terecht geweigerd. */
function veldBedrijfssectoren(rij, { context, pandenOpTerrein = null }) {
  const takken = context?.bedrijfstakken?.takken;
  const mix = pandenOpTerrein?.gebruiksmix
    ? Object.fromEntries(Object.entries(pandenOpTerrein.gebruiksmix).filter(([k]) => k !== 'onbekend'))
    : null;
  if (mix && Object.keys(mix).length) {
    return ontbreekt('bedrijfssectoren', VELDEN.bedrijfssectoren.waarom_niet, {
      nabij: nabijeMeting({
        veld: 'gebruiksdoelen_van_de_panden',
        waarde: {
          per_functie: mix,
          panden_zonder_gebruiksdoel: pandenOpTerrein.gebruiksmix.onbekend || 0,
          panden: pandenOpTerrein.panden,
          werklocatietype: rij.type ?? null,
          max_milieucategorie: rij.max_milieucategorie ?? null,
        },
        bron: 'Basisregistratie Adressen en Gebouwen (BAG) via PDOK',
        attribuut: 'bag:pand/gebruiksdoel',
        is_niet:
          'dit is de mix van GEBOUWFUNCTIES en geen sectorverdeling: de BAG zegt waarvoor een '
          + 'gebouw is bestemd, niet in welke bedrijfstak de huurder zit. Een kantoorfunctie kan '
          + 'een accountant of een groothandel huisvesten. Eén pand kan twee functies dragen, dus '
          + 'de som is niet gelijk aan het aantal panden. De typologie van het terrein uit IBIS '
          + '(WLOC_TYPE) reist hier mee als `werklocatietype` en is óók geen sectorverdeling; '
          + 'gemeten draagt dat veld 19 verschillende waarden en er is geen codeboek. '
          + (Array.isArray(takken) && takken.length
            ? 'De bedrijfstakverdeling van de GEMEENTE staat in gemeentelijke_context.'
            : 'Er is ook geen bedrijfstakverdeling van de gemeente meegegeven.'),
      }),
    });
  }
  return ontbreekt('bedrijfssectoren', VELDEN.bedrijfssectoren.waarom_niet, {
    nabij: rij.type
      ? nabijeMeting({
        veld: 'werklocatietype',
        waarde: {
          code: rij.type,
          betekenis: null,
          max_milieucategorie: rij.max_milieucategorie ?? null,
        },
        bron: BRONNAAM,
        attribuut: 'WLOC_TYPE, MAX_MILIEU',
        is_niet:
          'een typologie is geen sectorverdeling: zij zegt wat voor soort werklocatie dit is, niet '
          + 'welke bedrijven er zitten. De BETEKENIS van de code ontbreekt bovendien — er is in '
          + 'deze repository geen codeboek, en gemeten draagt WLOC_TYPE 19 verschillende waarden. '
          + (Array.isArray(takken) && takken.length
            ? 'De bedrijfstakverdeling van de gemeente staat in gemeentelijke_context.'
            : 'Er is ook geen bedrijfstakverdeling van de gemeente meegegeven.'),
      })
      : null,
  });
}

function veldBouwjaren(rij, { pandenOpTerrein = null } = {}) {
  if (pandenOpTerrein && pandenOpTerrein.bouwjaar_oudste !== null) {
    return feit('bouwjaren', {
      oudste: pandenOpTerrein.bouwjaar_oudste,
      mediaan: pandenOpTerrein.bouwjaar_mediaan,
      nieuwste: pandenOpTerrein.bouwjaar_nieuwste,
      panden_voor_1992: pandenOpTerrein.panden_voor_1992,
      panden_met_bouwjaar: pandenOpTerrein.panden,
    }, {
      bron: 'Basisregistratie Adressen en Gebouwen (BAG) via PDOK',
      attribuut: 'bag:pand/bouwjaar',
      peiljaar: null,
      let_op:
        '1992 is het jaar van de eerste landelijke isolatie-eis in het Bouwbesluit, en daarom de '
        + 'scheidslijn die hier wordt geteld. Een bouwjaar zegt niets over wat er sindsdien aan '
        + 'het pand is gedaan: een hal uit 1975 met een nieuw dak uit 2015 staat hier als 1975.',
    });
  }
  const jaar = rij.start_jaar;
  let nabij = null;
  if (isGetal(jaar) && jaar >= STARTJAAR_ONDERGRENS && jaar <= STARTJAAR_BOVENGRENS) {
    nabij = nabijeMeting({
      veld: 'startjaar_van_het_terrein',
      waarde: jaar,
      bron: BRONNAAM,
      attribuut: 'START_JAAR',
      is_niet:
        'het startjaar van het TERREIN is niet het bouwjaar van de panden erop. Een terrein uit '
        + '1978 kan panden uit 1978 én uit 2024 dragen, en voor een energievraag is juist dat '
        + 'verschil bepalend.',
    });
  } else if (jaar !== null && jaar !== undefined) {
    nabij = nabijeMeting({
      veld: 'startjaar_van_het_terrein',
      waarde: null,
      bron: BRONNAAM,
      attribuut: 'START_JAAR',
      stand: VELDSTAND.ONTBREEKT,
      is_niet:
        `START_JAAR draagt hier ${JSON.stringify(jaar)} en dat is geen jaartal. Gemeten loopt dit `
        + `veld van 2 tot 2028 en dragen 24 terreinen een waarde buiten `
        + `${STARTJAAR_ONDERGRENS}–${STARTJAAR_BOVENGRENS} (gemeten waarden 0, 2 en 1700). Zie val V2.`,
    });
  }
  return ontbreekt('bouwjaren', VELDEN.bouwjaren.waarom_niet, { nabij });
}

function veldDakpotentieel(rij, { pandenOpTerrein = null, grens = null } = {}) {
  if (pandenOpTerrein && pandenOpTerrein.dakvlak_m2_plat > 0) {
    /* DE BEBOUWINGSGRAAD IS NU GEMETEN, EN DAT WAS DE ONTBREKENDE SCHAKEL. De
       oude reden onder dit veld zei: "hectares terrein zijn geen vierkante
       meters dak. De omrekening vraagt een bebouwingsgraad, en die is voor
       bedrijventerreinen in deze repository niet gemeten." Dat is nu wel zo:
       grondvlak van de panden binnen de grens, gedeeld door de oppervlakte van
       die grens.

       ER STAAT NOG GEEN kWp, en die grendel blijft staan. `M2_PER_KWP = 5` in
       module-gebied.mjs noemt zichzelf "een AANNAME over de maat van een
       module, geen meting", en `toetsGeenGebiedsverbruik()` weigert een
       kWp-sleutel op terreinniveau. Dit veld draagt dus het gemeten DAKVLAK en
       niets wat daaruit is doorgerekend. */
    const graad = (grens && grens.oppervlakte_m2)
      ? Number((pandenOpTerrein.grondvlak_m2 / grens.oppervlakte_m2).toFixed(4))
      : null;
    return feit('dakpotentieel', {
      dakvlak_m2_plat: pandenOpTerrein.dakvlak_m2_plat,
      dakvlak_ha_plat: Number((pandenOpTerrein.dakvlak_m2_plat / 10000).toFixed(2)),
      grootste_dak_m2: pandenOpTerrein.grondvlak_grootste_m2,
      bebouwingsgraad: graad,
      panden: pandenOpTerrein.panden,
    }, {
      bron: 'Basisregistratie Adressen en Gebouwen (BAG) via PDOK',
      attribuut: 'bag:pand (voetafdruk)',
      peiljaar: null,
      let_op:
        'dit is het GRONDVLAK van de panden en geldt dus als dakvlak voor een PLAT dak; een schuin '
        + 'dak is groter. De werkelijke dakvorm per pand staat in de 3DBAG (`b3_dak_type`, '
        + '`b3_opp_dak_schuin`) en is niet opgehaald. Er staat met opzet GEEN kWp bij: de '
        + 'omrekening gebruikt M2_PER_KWP = 5 uit module-gebied.mjs en dat is een aanname, geen '
        + 'meting. Wat een dak werkelijk draagt, hangt bovendien aan de constructie.',
    });
  }
  return ontbreekt('dakpotentieel', VELDEN.dakpotentieel.waarom_niet, {
    nabij: positief(rij.ha_netto) || positief(rij.ha_bruto)
      ? nabijeMeting({
        veld: 'netto_oppervlak_ha',
        waarde: rij.ha_netto || rij.ha_bruto,
        bron: BRONNAAM,
        attribuut: rij.ha_netto ? 'HA_NETTO' : 'HA_BRUTO',
        is_niet:
          'hectares terrein zijn geen vierkante meters dak. De omrekening vraagt een '
          + 'bebouwingsgraad, en die is voor bedrijventerreinen in deze repository niet gemeten. '
          + 'Deze laag vult daarom geen enkel dakgetal in — ook niet als indicatie, want een '
          + 'indicatie zonder gemeten aanname is een verzinsel met een label erop.',
      })
      : null,
  });
}

function veldNetbeheerder(rij, { context }) {
  const nb = context?.netbeheerder;
  if (!nb) {
    return ontbreekt(
      'netbeheerder',
      'er is geen netbeheerderafleiding meegegeven. Deze laag doet die afleiding niet zelf: '
      + '`netbeheerderVoor()` in scripts/rapport/netbeheerder-intelligence.mjs is de enige plek '
      + 'waar hij hoort, omdat daar ook de weigering staat bij een verdeelde gemeente.',
    );
  }
  if (nb.status !== STATUS.GEMETEN || !nb.mag_als_de_netbeheerder_worden_genoemd) {
    return ontbreekt(
      'netbeheerder',
      nb.waarom_niet_genoemd
      || nb.waarom
      || `voor gemeente ${rij.gemeentecode} is geen eenduidige netbeheerder vastgesteld. Gemeten `
         + 'raken 31 van de 342 gemeenten meer dan één netbeheergebied, en dan mag geen enkele '
         + 'netbeheerder als DE netbeheerder worden genoemd.',
    );
  }
  return afgeleid('netbeheerder', {
    sleutel: nb.sleutel,
    naam: nb.waarde?.netbeheerder ?? null,
    zekerheid: nb.zekerheid ?? nb.waarde?.zekerheid ?? null,
  }, {
    bron: nb.bron || 'Netbeheerderregister (eigen afgeleide uit mijnaansluiting open data)',
    afleiding:
      'de netbeheerder van de GEMEENTE waarin dit terrein ligt, bepaald door punt-in-vlak op een '
      + 'raster binnen de gemeentegrens. Niet gemeten op de terreingrens, want die ontbreekt.',
    berust_op: [`gemeentecode ${rij.gemeentecode}`],
    let_op:
      'een terrein aan de rand van een gemeente kan in een ander netgebied liggen dan de gemeente '
      + 'als geheel. Zonder terreingrens is dat niet vast te stellen.',
  });
}

function veldCongestie(rij, { context }) {
  const c = context?.congestie;
  if (!c) {
    return ontbreekt('congestiegebieden', VELDEN.congestiegebieden.waarom_niet);
  }
  /* DE STAND KOMT ONGEWIJZIGD MEE. `machineleesbareStand()` heeft hem al
     gemaakt; hier wordt niets samengevoegd, niets gekleurd en niets omgezet.
     De twee netvlakken blijven apart staan, en dat is de hele reden dat die
     functie bestaat — zie §13 en de kop van capaciteit/index.mjs. */
  if (c.vorm === 'MEERDUIDIG') {
    return afgeleid('congestiegebieden', {
      vorm: 'MEERDUIDIG',
      gebieden: c.gebieden ?? null,
      netvlakken: Object.freeze([NETVLAK.MIDDENSPANNING_RNB, NETVLAK.HOOGSPANNING_TENNET]),
      afname: null,
      teruglevering: null,
      geldt_voor: 'GEBIED',
      geldt_niet_voor: GELDT_NIET_VOOR,
    }, {
      bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
      afleiding:
        'de gemeente waarin dit terrein ligt, raakt meer dan één congestiegebied. Er is dus geen '
        + 'enkele stand die voor de gemeente geldt, en al helemaal niet voor dit terrein. IBIS '
        + 'draagt geen postcode (geen van de 56 attributen), dus de PC6-route is niet te lopen.',
      berust_op: [`gemeentecode ${rij.gemeentecode}`],
      let_op:
        'een meerduidige stand is geen stand. Hij staat hier zodat een lezer ziet DAT er congestie '
        + 'in de gemeente is gemeten, zonder dat er een kleur aan dit terrein wordt gehangen.',
    });
  }
  return afgeleid('congestiegebieden', {
    vorm: c.vorm ?? null,
    afname: c.afname ?? null,
    teruglevering: c.teruglevering ?? null,
    beperkt_afname: c.beperkt_afname ?? null,
    beperkt_teruglevering: c.beperkt_teruglevering ?? null,
    gebied: c.gebied ?? null,
    vernieuwd_op: c.vernieuwd_op ?? null,
    netvlakken: Object.freeze([NETVLAK.MIDDENSPANNING_RNB, NETVLAK.HOOGSPANNING_TENNET]),
    geldt_voor: 'GEBIED',
    geldt_niet_voor: GELDT_NIET_VOOR,
  }, {
    bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
    afleiding:
      'de aangeleverde stand van machineleesbareStand(), ongewijzigd overgenomen. De twee '
      + 'netvlakken MIDDENSPANNING_RNB en HOOGSPANNING_TENNET staan apart en worden niet tot één '
      + 'kleur samengevoegd; welke van de twee knelt, bepaalt wie de klant moet bellen.',
    berust_op: [`gemeentecode ${rij.gemeentecode}`],
    let_op:
      'dit is een GEBIEDSstand. Hij zegt niets over de aansluiting van een individueel pand op dit '
      + 'terrein, en RECHTEN.capaciteitskaart staat op publiek: false — deze stand hoort dus niet '
      + 'op een openbare pagina.',
  });
}

function initiatiefvelden(rij, { context }) {
  const inits = context?.initiatieven;
  if (!inits || inits.status !== STATUS.GEMETEN) {
    const waarom = inits?.waarom
      || 'er is geen initiatievenselectie meegegeven. Deze laag selecteert niet zelf: '
         + '`initiatievenVoor()` in scripts/rapport/initiatieven.mjs doet dat, met acht poorten '
         + 'bij het laden van het register.';
    return { lokale_initiatieven: ontbreekt('lokale_initiatieven', waarom), energy_hubs: ontbreekt('energy_hubs', waarom) };
  }
  const treffers = Array.isArray(inits.waarde?.treffers) ? inits.waarde.treffers : [];
  /* ALLEEN WAT OP DIT TERREIN SLAAT MAG EEN TERREINVELD VULLEN. Gemeten draagt
     geen van de tien initiatieven een `locatie.terrein`, dus deze filter levert
     vandaag altijd een lege lijst op. Hij staat er wél, omdat het register dat
     veld heeft en een redactieronde hem kan vullen. */
  const opDitTerrein = treffers.filter((t) => {
    const terr = t.initiatief?.locatie?.terrein;
    if (!terr) return false;
    return String(terr).toLowerCase() === String(rij.naam || '').toLowerCase()
      || String(terr) === String(rij.rin);
  });
  const hubs = opDitTerrein.filter((t) => t.initiatief?.soort === 'energy-hub');

  const maak = (sleutel, lijst, soortnoot) => {
    if (!lijst.length) {
      const inGemeente = sleutel === 'energy_hubs'
        ? treffers.filter((t) => t.initiatief?.soort === 'energy-hub').length
        : treffers.length;
      return ontbreekt(
        sleutel,
        `${VELDEN[sleutel].waarom_niet} In de gemeente van dit terrein staan ${inGemeente} `
        + `${soortnoot}; die staan in gemeentelijke_context en niet hier, want geen van hen noemt `
        + 'dit terrein.',
      );
    }
    return afgeleid(sleutel, lijst.map((t) => ({
      sleutel: t.initiatief.sleutel,
      naam: t.initiatief.naam,
      soort: t.initiatief.soort,
      status: t.initiatief.status,
      bron: t.initiatief.bron,
    })), {
      bron: 'Initiatievenregister (eigen register uit officiële bekendmakingen)',
      afleiding: `de initiatieven waarvan \`locatie.terrein\` dit terrein noemt (naam of RIN ${rij.rin})`,
      berust_op: [`gemeentecode ${rij.gemeentecode}`],
    });
  };

  return {
    lokale_initiatieven: maak('lokale_initiatieven', opDitTerrein, 'initiatieven'),
    energy_hubs: maak('energy_hubs', hubs, 'energy-hub-initiatieven'),
  };
}

/* ---------------------------------------------------- collectieve kansen */
/**
 * De signalen waaruit een collectieve kans wordt afgeleid.
 *
 * ELKE KANS DRAAGT HET FEIT WAAROP ZIJ RUST. Dat is geen opmaak: een kans
 * zonder feit is een verkooppraatje, en een feit zonder kans is een getal dat
 * niemand gebruikt. De regel staat hier in woorden, zodat zij te weerspreken
 * is.
 */
export const KANSREGELS = Object.freeze([
  Object.freeze({
    sleutel: 'bestaand_parkmanagement',
    wat: 'Er is al een organisatievorm op dit terrein om een collectief project aan te hangen.',
    oplossingen: ['collectief', 'ems', 'flexibiliteit'],
    geldt: (r) => r.parkmanagement === true,
    berust_op: (r) => [{ veld: 'parkmanagement', attribuut: 'PARK_MGT', waarde: r.parkmanagement }],
    gemeten: '840 van de 3.646 terreinen dragen PARK_MGT = JA.',
  }),
  Object.freeze({
    sleutel: 'herstructureringsopgave',
    wat: 'Er liggen hectares in een herstructureringsvorm: een moment waarop infrastructuur toch opengaat.',
    oplossingen: ['collectief', 'aansluiting', 'laden'],
    geldt: (r) => [r.ha_facelift, r.ha_revitalisering, r.ha_zware_revitalisering, r.ha_herprofilering, r.ha_transformatie]
      .some((x) => positief(x)),
    berust_op: (r) => [
      { veld: 'ha_facelift', attribuut: 'HA_FACELFT', waarde: r.ha_facelift },
      { veld: 'ha_revitalisering', attribuut: 'HA_REVITAL', waarde: r.ha_revitalisering },
      { veld: 'ha_zware_revitalisering', attribuut: 'HA_ZREVIT', waarde: r.ha_zware_revitalisering },
      { veld: 'ha_herprofilering', attribuut: 'HA_HERPROF', waarde: r.ha_herprofilering },
      { veld: 'ha_transformatie', attribuut: 'HA_TRANSF', waarde: r.ha_transformatie },
    ].filter((x) => positief(x.waarde)),
    gemeten: '323 van de 3.646 terreinen dragen hectares boven nul in een van de vijf herstructureringsvormen.',
  }),
  Object.freeze({
    sleutel: 'verouderd_terrein',
    wat: 'Het terrein is in IBIS als verouderd aangemerkt, met een oorzaakcode erbij.',
    oplossingen: ['collectief', 'zon', 'ems'],
    geldt: (r) => r.verouderd === true,
    berust_op: (r) => [
      { veld: 'verouderd', attribuut: 'VEROUDERD', waarde: r.verouderd },
      { veld: 'oorzaak_veroudering', attribuut: 'OORZ_OUD', waarde: r.oorzaak_veroudering ?? null, betekenis: null },
    ],
    gemeten: '712 van de 3.646 terreinen dragen VEROUDERD = JA. De BETEKENIS van de oorzaakcode ontbreekt: er is geen codeboek.',
  }),
  Object.freeze({
    sleutel: 'uitgeefbaar_oppervlak',
    wat: 'Er is terstond uitgeefbaar oppervlak: nieuwbouw waarbij een energieconcept vooraf kan worden meegenomen.',
    oplossingen: ['zon', 'batterij', 'laden', 'aansluiting'],
    geldt: (r) => positief(r.ha_uitgeefbaar),
    berust_op: (r) => [{ veld: 'ha_uitgeefbaar', attribuut: 'HA_TOTTUIT', waarde: r.ha_uitgeefbaar }],
    gemeten: '548 van de 3.646 terreinen dragen HA_TOTTUIT boven nul.',
  }),
  Object.freeze({
    sleutel: 'vol_terrein',
    wat: 'Het terrein is vol: groei kan niet in oppervlak en moet dus in gebruik en vermogen.',
    oplossingen: ['ems', 'peakshaving', 'batterij'],
    geldt: (r) => r.vol === true,
    berust_op: (r) => [{ veld: 'vol', attribuut: 'VOL', waarde: r.vol }],
    gemeten: '2.532 van de 3.646 terreinen dragen VOL = JA.',
  }),
]);

function veldCollectieveKansen(rij, { terugval }) {
  const kansen = [];
  for (const regel of KANSREGELS) {
    if (!regel.geldt(rij)) continue;
    kansen.push(Object.freeze({
      sleutel: regel.sleutel,
      wat: regel.wat,
      oplossingen: Object.freeze([...regel.oplossingen]),
      berust_op: Object.freeze(regel.berust_op(rij).map((x) => Object.freeze({ ...x }))),
      gemeten_landelijk: regel.gemeten,
    }));
  }
  if (!kansen.length) {
    return ontbreekt(
      'collectieve_kansen',
      terugval
        ? `geen van de vijf kansregels is te beoordelen: de attributen PARK_MGT, VEROUDERD, VOL en `
          + `de herstructureringshectares zitten niet in ${BEWIJSPAD}. Draai `
          + '`node scripts/rapport/bedrijventerreinen/haal.mjs`.'
        : `geen van de vijf kansregels geldt voor terrein ${rij.rin}: parkmanagement `
          + `${JSON.stringify(rij.parkmanagement ?? null)}, verouderd `
          + `${JSON.stringify(rij.verouderd ?? null)}, vol ${JSON.stringify(rij.vol ?? null)}, `
          + `uitgeefbaar ${JSON.stringify(rij.ha_uitgeefbaar ?? null)} ha, geen hectares in een `
          + 'herstructureringsvorm. Dat is geen oordeel dat er niets kan — het is de vaststelling '
          + 'dat de bron geen aanknopingspunt geeft.',
    );
  }
  return afgeleid('collectieve_kansen', Object.freeze(kansen), {
    bron: BRONNAAM,
    afleiding:
      `${kansen.length} van de ${KANSREGELS.length} kansregels in KANSREGELS gelden voor dit `
      + 'terrein. Elke kans draagt de IBIS-attributen waarop zij rust; de regels zelf staan in '
      + 'woorden in index.mjs en zijn daarmee te weerspreken.',
    berust_op: kansen.flatMap((k) => k.berust_op.map((b) => `${b.attribuut} = ${JSON.stringify(b.waarde)}`)),
    let_op:
      'een kans is geen opdracht en geen businesscase. Zij zegt dat er een aanknopingspunt is, '
      + 'niet dat er een rendement is: dat laatste vraagt de rekenkern en een locatie.',
  });
}

/* ------------------------------------------- relevante energieoplossingen */
function veldOplossingen(rij, { velden }) {
  const kansen = velden.collectieve_kansen?.stand === VELDSTAND.AFGELEID
    ? velden.collectieve_kansen.waarde
    : [];
  const uitKansen = new Set(kansen.flatMap((k) => k.oplossingen));
  const cong = velden.congestiegebieden?.stand === VELDSTAND.AFGELEID
    ? velden.congestiegebieden.waarde
    : null;
  const knelt = cong && (cong.beperkt_afname === true || cong.beperkt_teruglevering === true);

  const oordelen = OPLOSSINGEN.map((o) => {
    /* GEEN ENKELE OPLOSSING KAN HIER AANTOONBAAR WORDEN, en dat is geen
       voorzichtigheid maar een gevolg: AANTOONBAAR betekent "de data wijst het
       uit", en er is geen enkele meting OP dit terrein — geen pand, geen dak,
       geen aansluiting, geen verbruik. De hoogste klasse die een gebiedssignaal
       kan opleveren is POTENTIEEL. */
    if (knelt && ['aansluiting', 'batterij', 'peakshaving', 'flexibiliteit'].includes(o.sleutel)) {
      return {
        sleutel: o.sleutel, naam: o.naam, familie: o.familie,
        relevantie: RELEVANTIE.POTENTIEEL,
        label: RELEVANTIELABEL.POTENTIEEL,
        waarom:
          'in het gebied waarin dit terrein ligt, is een transportbeperking gemeten'
          + `${cong.gebied ? ` (${cong.gebied})` : ''}. Dat is een GEBIEDSstand: hij zegt niet dat `
          + 'een aansluiting op dit terrein geen capaciteit heeft, en hij zegt ook niet dat deze '
          + 'oplossing hier rendeert. Hij zegt dat de vraag hier gesteld moet worden.',
      };
    }
    /* ZON EN CARPORT GAAN VÓÓR DE KANSEN, en die voorrang is met een rode
       toets geleerd. De kansregel `uitgeefbaar_oppervlak` noemt `zon` bij haar
       oplossingen, en daardoor kwam zonnestroom op POTENTIEEL te staan op
       grond van hectares uitgeefbaar terrein. Dat is een uitspraak over daken
       die er niet zijn. De kans blijft bestaan — zij staat in
       `collectieve_kansen` met haar eigen reden — maar het OORDEEL over
       zonnestroom blijft ONVOLDOENDE, en de reden noemt de kans erbij zodat de
       twee velden elkaar niet tegenspreken. */
    if (o.sleutel === 'zon' || o.sleutel === 'carport') {
      const viaKans = kansen.filter((k) => k.oplossingen.includes(o.sleutel)).map((k) => k.sleutel);
      return {
        sleutel: o.sleutel, naam: o.naam, familie: o.familie,
        relevantie: RELEVANTIE.ONVOLDOENDE,
        label: RELEVANTIELABEL.ONVOLDOENDE,
        waarom:
          'zonder dakoppervlak is hier niets over te zeggen, en het dakoppervlak op dit terrein is '
          + 'niet te meten zolang de terreingrens ontbreekt. Wij weten het dus niet en zeggen dat, '
          + 'in plaats van hectares naar vierkante meters dak om te rekenen.'
          + (viaKans.length
            ? ` De kans ${viaKans.join(' en ')} wijst wél deze richting op, maar die gaat over `
              + 'ruimte en niet over dak; zij staat in collectieve_kansen.'
            : ''),
      };
    }
    if (uitKansen.has(o.sleutel)) {
      const bij = kansen.filter((k) => k.oplossingen.includes(o.sleutel)).map((k) => k.sleutel);
      return {
        sleutel: o.sleutel, naam: o.naam, familie: o.familie,
        relevantie: RELEVANTIE.POTENTIEEL,
        label: RELEVANTIELABEL.POTENTIEEL,
        waarom: `dit terrein draagt ${bij.join(' en ')} als collectieve kans, en die kans hangt aan deze oplossing.`,
      };
    }
    return {
      sleutel: o.sleutel, naam: o.naam, familie: o.familie,
      relevantie: RELEVANTIE.ONDERZOEKEN,
      label: RELEVANTIELABEL.ONDERZOEKEN,
      waarom:
        'er is geen meting op dit terrein die deze oplossing bevestigt of uitsluit. Een '
        + 'locatiebezoek of een adres binnen het terrein brengt dit naar de individuele '
        + 'energieanalyse, waar de rekenkern wél een oordeel kan geven.',
    };
  });

  return afgeleid('relevante_energieoplossingen', Object.freeze(oordelen.map((o) => Object.freeze(o))), {
    bron: 'Eigen classificatie van Vibe Energy op basis van IBIS en, waar meegegeven, de capaciteitskaart',
    afleiding:
      `de twaalf oplossingen uit OPLOSSINGEN in contracten.mjs, elk geclassificeerd met één van de `
      + 'vijf RELEVANTIE-klassen uit datzelfde bestand. AANTOONBAAR komt op terreinniveau niet '
      + 'voor: die klasse betekent dat de data het uitwijst, en er is geen enkele meting OP dit '
      + 'terrein.',
    berust_op: [
      `${kansen.length} collectieve kansen`,
      knelt ? 'een gemeten transportbeperking in het gebied' : 'geen aangeleverde congestiestand',
    ],
  });
}

/* ============================================================================
   DE VERRIJKING
   ========================================================================== */
/**
 * Bouwt het volledige terreinprofiel: veertien velden, elk met zijn stand.
 *
 * ALLE EXTERNE LAGEN KOMEN AANGELEVERD. Deze functie is synchroon, raakt geen
 * netwerk en leest geen bestand. Dat is met opzet: de netbeheerderafleiding,
 * de congestiestand en de initiatievenselectie hebben elk hun eigen laag met
 * hun eigen weigeringen, en die worden hier aangeroepen door de aanroeper en
 * niet nagebouwd.
 *
 * Een laag die ontbreekt, levert een ONTBREEKT-veld met de reden. Dat is de
 * eis van §15: één ontbrekende dataset blokkeert de rest niet.
 *
 * @param {object} rij             een rij uit `laadTerreinregister()`
 * @param {object} [opties]
 * @param {boolean} [opties.terugval]            draait het register op de terugval?
 * @param {boolean} [opties.gemeenteInRegister]  staat de gemeentecode in het eigen register?
 * @param {object} [opties.netbeheerder]         uitkomst van `netbeheerderVoor()`
 * @param {object} [opties.congestie]            uitkomst van `machineleesbareStand()`
 * @param {object} [opties.initiatieven]         uitkomst van `initiatievenVoor()`
 * @param {object} [opties.bedrijfstakken]       de gemeenterij uit data/bewijs/bedrijfstakken.json
 * @param {object} [opties.gebiedsprofiel]       {panden} uit het gemeenteprofiel
 */
export function verrijk(rij, {
  terugval = false, gemeenteInRegister = null, gemeentenaam = null,
  netbeheerder = null, congestie = null, initiatieven = null,
  bedrijfstakken = null, gebiedsprofiel = null,
  grens = null, panden = null,
} = {}) {
  if (!rij || !rij.rin) {
    return { ok: false, waarom: 'dit is geen terreinrij uit het register: er is geen RIN' };
  }

  const context = gemeentelijkeContext({
    gemeentecode: rij.gemeentecode, gemeentenaam,
    netbeheerder, congestie, initiatieven, bedrijfstakken, gebiedsprofiel,
  });

  const velden = {};
  velden.naam = veldNaam(rij);
  velden.geografische_begrenzing = veldBegrenzing(rij, { grens });
  velden.gemeente = veldGemeente(rij, { gemeenteInRegister });
  velden.woonplaats = veldWoonplaats(rij, { terugval });
  velden.vastgoedvoorraad = veldVastgoedvoorraad(rij, { context, pandenOpTerrein: panden });
  velden.bedrijfssectoren = veldBedrijfssectoren(rij, { context, pandenOpTerrein: panden });
  velden.bouwjaren = veldBouwjaren(rij, { pandenOpTerrein: panden });
  velden.dakpotentieel = veldDakpotentieel(rij, { pandenOpTerrein: panden, grens });
  velden.netbeheerder = veldNetbeheerder(rij, { context });
  velden.congestiegebieden = veldCongestie(rij, { context });
  const inits = initiatiefvelden(rij, { context });
  velden.lokale_initiatieven = inits.lokale_initiatieven;
  velden.energy_hubs = inits.energy_hubs;
  velden.collectieve_kansen = veldCollectieveKansen(rij, { terugval });
  /* NA de kansen en NA de congestie, want hij leest ze beide. */
  velden.relevante_energieoplossingen = veldOplossingen(rij, { velden });

  const ent = uitIbisTerrein(rij, {
    gemeentecode: rij.gemeentecode, bron: BRONNAAM, mag: RECHTEN.ibis,
  });

  const uit = {
    ok: true,
    gebied: ent.ok ? ent.gebied : null,
    gebied_waarom: ent.ok ? null : ent.waarom,
    rin: rij.rin,
    peiljaar: rij.jaar ?? null,
    velden,
    dekking: dekkingVan(velden),
    bron: BRONNAAM,
    route: ROUTE,
    mag: RECHTEN.ibis,
    credit: RECHTEN.ibis.credit,
    voorwaarde: RECHTEN.ibis.voorwaarde,
    registersoort: terugval ? REGISTERSOORT.BEWIJS_TERUGVAL : REGISTERSOORT.KENMERKEN,
    gemeentelijke_context: context,
    /* ALLEEN DE VELDEN DIE VOOR DÍT TERREIN ONTBREKEN. Zie het blok bij
       HANGT_AAN_DE_TERREINGRENS: een vaste lijst van vier zou liegen zodra de
       grens- en pandenlaag zijn meegegeven. */
    wacht_op_de_terreingrens: Object.freeze(
      HANGT_AAN_DE_TERREINGRENS.filter((v) => velden[v]?.stand !== VELDSTAND.FEIT)
    ),
    voorbehoud: Object.freeze([
      `Peiljaar ${rij.jaar ?? 'onbekend'}. ${RECHTEN.ibis.voorwaarde}.`,
      'Dit profiel gaat over een GEBIED en niet over een aansluiting, een pand of een bedrijf.',
      'Er is geen energieverbruik van dit terrein gemeten en er is er ook geen gerekend.',
    ]),
  };
  return uit;
}

/**
 * Laat beide grendels over een uitkomst lopen.
 *
 * TWEE TOETSEN EN GEEN EIGEN VARIANT: `toetsGeenAansluituitspraak()` komt uit
 * `capaciteit/model.mjs` en bewaakt §11/§13; `toetsGeenGebiedsverbruik()` staat
 * in `velden.mjs` en bewaakt het slot van §16. Een aanroeper die een verrijkte
 * uitkomst ergens in een document zet, hoort dit eerst te draaien.
 */
export function keurUitkomst(uitkomst) {
  const aansluiting = toetsGeenAansluituitspraak(uitkomst);
  const verbruik = toetsGeenGebiedsverbruik(uitkomst);
  return {
    ok: aansluiting.ok && verbruik.ok,
    aansluiting,
    verbruik,
    bevindingen: [
      ...aansluiting.bevindingen.map((b) => ({ ...b, grens: 'GEEN_AANSLUITINGSUITSPRAAK' })),
      ...verbruik.bevindingen.map((b) => ({ ...b, grens: 'GEEN_FICTIEF_GEBIEDSVERBRUIK' })),
    ],
  };
}

/* ============================================================================
   DE AANSLUITING OP DE GEBIEDSPROFIELEN (§16)
   ----------------------------------------------------------------------------
   §16 vraagt de bestaande gebiedsprofielen commercieel bruikbaar te maken, met
   onderscheid tussen feit, afgeleid, indicatief en ontbrekend. De
   bedrijventerreinkant daarvan BESTAAT AL in het veldenboek van de
   gebiedsprofielen: `terreinen_aantal`, `terrein_ha_bruto`, `terrein_ha_netto`
   en `terrein_ha_uitgeefbaar`, met route `ibis_register` en OBJECTSOORT.TERREIN
   als noemer.

   GEMETEN GAT, 3 december 2026: van de 341 gemeenteprofielen in
   `data/gebiedsprofielen/gemeente/` draagt er 0 een gevuld `terreinen_aantal`.
   De velden bestaan, de landelijke bouw vult ze niet. Deze twee functies
   leveren precies het blok dat `maakGebiedsprofiel()` daarvoor nodig heeft, en
   bouwen GEEN tweede profielvorm.
   ========================================================================== */
/**
 * Het `metingen.terreinen`-blok voor `maakGebiedsprofiel()`.
 *
 * De sommen gaan over de terreinen die het register voor dit gebied draagt, en
 * de noemer is het aantal terreinen — niet het aantal panden. Dat is de reden
 * dat OBJECTSOORT.TERREIN bestaat: een hectaresom door een pandtelling delen is
 * geen afronding maar een andere vraag.
 */
export function terreinmetingen(rijen, { peildatum = null } = {}) {
  const lijst = Array.isArray(rijen) ? rijen : [];
  if (!lijst.length) {
    return {
      aantal: 0,
      waarom:
        'het register draagt geen bedrijventerrein voor dit gebied. Gemeten staan 4 van de 342 '
        + 'gemeenten in data/geo/gemeenten.json zonder terrein in IBIS; dat is geen ontbrekende '
        + 'meting maar een gemeente zonder terrein.',
    };
  }
  const som = (veld) => {
    const waarden = lijst.map((r) => r[veld]).filter((x) => isGetal(x));
    return waarden.length ? Math.round(waarden.reduce((s, x) => s + x, 0) * 10) / 10 : null;
  };
  const peiljaren = {};
  for (const r of lijst) peiljaren[r.jaar] = (peiljaren[r.jaar] || 0) + 1;
  return {
    aantal: lijst.length,
    ha_bruto: som('ha_bruto'),
    ha_netto: som('ha_netto'),
    ha_uitgeefbaar: som('ha_uitgeefbaar'),
    peiljaren,
    peildatum,
  };
}

/**
 * Een gebiedsprofiel voor ÉÉN bedrijventerrein.
 *
 * Leent `uitIbisTerrein()` en `maakGebiedsprofiel()`. Het profiel draagt geen
 * pandtelling — die kan niet, zonder terreingrens — en wél oppervlakte in
 * hectares met de terreinen als noemer. `opslag.mjs` staat dat uitdrukkelijk
 * toe: de grens om een profiel te bewaren is "minstens één gevuld veld" en niet
 * "een pandtelling".
 */
export function profielVoorTerrein(rij, { peildatum = null } = {}) {
  if (!rij?.rin) return { ok: false, waarom: 'dit is geen terreinrij uit het register: er is geen RIN' };
  const ent = uitIbisTerrein(rij, { gemeentecode: rij.gemeentecode, bron: BRONNAAM, mag: RECHTEN.ibis });
  if (!ent.ok) return ent;
  return maakGebiedsprofiel({
    gebied: ent.gebied,
    peildatum,
    metingen: { terreinen: terreinmetingen([rij], { peildatum }) },
  });
}

/**
 * Een gebiedsprofiel voor een GEMEENTE, met de bedrijventerreinkant erbij.
 *
 * `metingen` komt van de aanroeper — dat zijn de pand-, dak- en zonmetingen
 * die de gebiedsprofielenlaag al doet. Deze functie voegt daar uitsluitend het
 * terreinblok aan toe, en laat de rest ongemoeid. Zo blijft er één
 * profielbouwer en komt er geen tweede.
 */
export function metTerreinen({ gebied, metingen = {}, peildatum = null, zon = {}, rijen }) {
  return maakGebiedsprofiel({
    gebied,
    peildatum,
    zon,
    metingen: { ...metingen, terreinen: terreinmetingen(rijen, { peildatum }) },
  });
}

/* ============================================================================
   DE HELE GEMEENTE IN ÉÉN AANROEP
   ========================================================================== */
/**
 * Verrijkt alle terreinen van één gemeente.
 *
 * De gemeentelijke lagen worden ÉÉN KEER aangeleverd en over alle terreinen
 * van die gemeente gebruikt. Dat is geen optimalisatie: `netbeheerderVoor()` en
 * `initiatievenVoor()` geven per gemeente hetzelfde antwoord, en ze per terrein
 * opnieuw aanroepen zou suggereren dat het antwoord per terrein verschilt.
 */
export function verrijkGemeente(gemeentecode, {
  register, gemeentenaam = null, gemeenteInRegister = null,
  netbeheerder = null, congestie = null, initiatieven = null,
  bedrijfstakken = null, gebiedsprofiel = null,
  grenzen = null, panden = null,
} = {}) {
  if (!register?.ok) {
    return { ok: false, waarom: register?.waarom || 'er is geen bruikbaar terreinregister meegegeven' };
  }
  const rijen = terreinenVoorGemeente(gemeentecode, { register });
  const terugval = register.soort === REGISTERSOORT.BEWIJS_TERUGVAL;
  return {
    ok: true,
    gemeentecode: String(gemeentecode ?? '').trim().padStart(4, '0'),
    gemeentenaam,
    aantal: rijen.length,
    registersoort: register.soort,
    waarom_terugval: register.waarom_terugval || null,
    /* DE TWEE NIEUWE LAGEN WORDEN PER TERREIN OPGEZOCHT, OP RIN. `grenzen` en
       `panden` zijn Maps van RIN naar rij; een Map die ze niet kent levert
       `undefined` en dan blijft het veld ontbreken met zijn eigen reden. Deze
       functie leest geen bestanden — zie het blok bij veldBegrenzing(). */
    terreinen: rijen.map((rij) => verrijk(rij, {
      terugval, gemeenteInRegister, gemeentenaam,
      netbeheerder, congestie, initiatieven, bedrijfstakken, gebiedsprofiel,
      grens: grenzen ? (grenzen.get(String(rij.rin)) || null) : null,
      panden: panden ? (panden.get(String(rij.rin)) || null) : null,
    })),
    terreinmetingen: terreinmetingen(rijen),
  };
}

/** De samenvatting van een register: wat zit erin, wat mist eraan. */
export function samenvatting(register) {
  if (!register?.ok) return { ok: false, waarom: register?.waarom || 'geen register' };
  const alle = [...register.perRin.values()];
  const gevuld = (veld) => alle.filter((r) => r[veld] !== null && r[veld] !== undefined).length;
  return {
    ok: true,
    soort: register.soort,
    pad: register.pad,
    terreinen: alle.length,
    gemeenten: register.gemeenten,
    peiljaren: register.peiljaren,
    rin_botsingen: register.rin_botsingen.length,
    mist_attributen: register.mist_attributen,
    gevuld: {
      naam: gevuld('naam'),
      kern_naam: gevuld('kern_naam'),
      ha_netto: gevuld('ha_netto'),
      parkmanagement: gevuld('parkmanagement'),
      verouderd: gevuld('verouderd'),
      start_jaar: gevuld('start_jaar'),
    },
    herkomst_van_een_overgenomen_waarde: HERKOMSTKLASSE.VASTGESTELD_FEIT,
  };
}

/* ============================================================================
   DE BRUG NAAR HET OBJECTKANSENREGISTER
   ----------------------------------------------------------------------------
   HET GAT DAT HIER WERD GEDICHT (G-87978fa9). Er stonden TWEE registers over
   hetzelfde onderwerp die elkaar niet kenden:

     · `KANSREGELS` hierboven — de GEBIEDSkansen van een bedrijventerrein,
       afgeleid uit IBIS-attributen, met per kans een lijst `oplossingen`;
     · `REGELS` in `../kansen/regels.mjs` — de OBJECTkansen, met per oplossing
       de signalen die haar aanwijzen en de vervolggegevens die zij nog vraagt.

   Twee registers die hetzelfde onderwerp beschrijven en elkaar niet kennen,
   geven twee antwoorden op één vraag. Het scherpste geval stond in de objectkant
   zelf: de regel `collectief` noemt `parkmanagement` als benodigd gegeven, en
   `SIGNAAL_VOOR_GEGEVEN.parkmanagement` stond op een LEGE lijst — "dit gegeven
   hebben wij nooit". Ondertussen staat het gemeten op schijf: IBIS-attribuut
   PARK_MGT, gemeten over `data/bedrijventerreinen/ibis-kenmerken.json` op
   840 terreinen JA, 2.304 NEE en 502 zonder waarde.

   ────────────────────────── DE RICHTING VAN DE IMPORT ───────────────────────
   Dit bestand leest `REGEL` uit de objectkant en niet omgekeerd. `regels.mjs`
   importeert alleen `./assen.mjs` en `../contracten.mjs`, en die twee staan al
   in de importgraaf van dít bestand — de brug voegt dus geen kring toe. De
   andere richting zou `kansen/regels.mjs` aan `bronnen.mjs`,
   `capaciteit/model.mjs` en de gebiedsprofielenlaag hangen, voor één
   sleutelcontrole.

   ─────────────────────── EN DE GRENS DIE HIER GELDT ─────────────────────────
   §28: verzin geen gegevens. Een terreinfeit is een uitspraak over een TERREIN
   en nooit over een pand: zonder terreingrens — zie `WACHT_OP_DE_TERREINGRENS`
   — is niet te zeggen op welk terrein een adres ligt. Deze brug levert daarom
   uitsluitend een GEBIEDSfeit, met `geldt_voor` erbij, en de aanroeper
   (`engine.mjs`, stap 1c-quater) draait haar alleen bij een gebiedsrapportage
   over een gemeente. Dat is dezelfde fout die de bedrijvendichtheid heeft
   gekost: een gemeentelijk getal dat als objectuitspraak ging lezen.
   ========================================================================== */

/** Waarover een uitkomst van `terreinkansenVoorGemeente()` gaat — en waarover niet. */
export const TERREINKANSEN_GELDT_NIET_VOOR = Object.freeze([
  'een individueel pand, perceel of aansluiting binnen een van deze terreinen',
  'de vraag op WELK van deze terreinen een opgegeven adres ligt — daarvoor is de '
  + 'terreingrens nodig, en die ontbreekt',
  'een terrein waarvan het register geen attribuut draagt: dat is NIET GEMETEN en geen nee',
]);

/**
 * Elke `oplossingen`-sleutel van KANSREGELS moet in het objectkansenregister
 * bestaan.
 *
 * DIT IS DE VERBINDING ALS EIGENSCHAP EN NIET ALS AANTAL. Er wordt geen aantal
 * kansregels en geen aantal oplossingen vastgepind: de controle is dat de twee
 * registers DEZELFDE woordenlijst gebruiken. Zet iemand een kansregel op
 * `oplossingen: ['warmtenet']` terwijl de objectkant die oplossing niet kent,
 * dan is dat hier een bevinding in plaats van een kans die verderop stil
 * verdampt.
 *
 * @param {Map} [objectregister] standaard `REGEL` uit ../kansen/regels.mjs
 * @returns {{ok:boolean, bevindingen:string[], oplossingen:string[]}}
 */
export function keurKansbrug(objectregister = OBJECTREGEL) {
  const bevindingen = [];
  const genoemd = new Set();
  for (const regel of KANSREGELS) {
    for (const o of regel.oplossingen || []) {
      genoemd.add(o);
      if (!objectregister.has(o)) {
        bevindingen.push(
          `kansregel '${regel.sleutel}' hangt aan oplossing '${o}', en die staat niet in het `
          + 'objectkansenregister (REGELS in kansen/regels.mjs). Daarmee kan de gebiedskans nooit '
          + 'bij een objectoplossing landen.',
        );
      }
    }
    if (!regel.oplossingen?.length) {
      bevindingen.push(`kansregel '${regel.sleutel}' noemt geen enkele oplossing en kan dus nergens landen`);
    }
  }
  return { ok: bevindingen.length === 0, bevindingen, oplossingen: [...genoemd].sort() };
}

/**
 * De collectieve kansen van ALLE terreinen van één gemeente, bij elkaar.
 *
 * Per kansregel: op hoeveel terreinen van deze gemeente zij geldt, en bij welke
 * oplossingen zij hoort. Plus de parkmanagementstand, DRIETALLIG — `ja`, `nee`
 * en `niet_gemeten` zijn drie verschillende antwoorden, en het derde is er in
 * 502 van de 3.646 terreinen.
 *
 * Geen netwerk, geen bestandslezing: het register komt van de aanroeper.
 *
 * @param {string|number} gemeentecode
 * @param {{register:object, gemeentenaam?:string}} opties
 */
export function terreinkansenVoorGemeente(
  gemeentecode,
  { register, gemeentenaam = null, grenzen = null, panden = null } = {}
) {
  if (!register?.ok) {
    return { ok: false, waarom: register?.waarom || 'er is geen bruikbaar terreinregister meegegeven' };
  }
  const code = String(gemeentecode ?? '').trim().padStart(4, '0');
  const rijen = terreinenVoorGemeente(code, { register });
  const terugval = register.soort === REGISTERSOORT.BEWIJS_TERUGVAL;

  /* DE TERUGVAL DRAAGT DE ATTRIBUTEN NIET, en dat is een eigen uitkomst. Zonder
     PARK_MGT, VEROUDERD en VOL is geen enkele kansregel te BEOORDELEN; dan is
     'geen kans' een leesfout en niet een meting. */
  if (terugval) {
    return {
      ok: false,
      gemeentecode: code,
      gemeentenaam,
      terreinen: rijen.length,
      registersoort: register.soort,
      waarom:
        `het register draait op de terugval (${register.pad}) en die draagt de attributen van de `
        + 'kansregels niet: ' + register.mist_attributen.join(', ') + '. '
        + (register.waarom_terugval || 'Draai `node scripts/rapport/bedrijventerreinen/haal.mjs`.'),
    };
  }

  const telling = { ja: 0, nee: 0, niet_gemeten: 0 };
  for (const r of rijen) {
    if (r.parkmanagement === true) telling.ja += 1;
    else if (r.parkmanagement === false) telling.nee += 1;
    else telling.niet_gemeten += 1;
  }

  const kansen = [];
  for (const regel of KANSREGELS) {
    const treffers = rijen.filter((r) => regel.geldt(r));
    if (!treffers.length) continue;
    kansen.push(Object.freeze({
      sleutel: regel.sleutel,
      wat: regel.wat,
      terreinen: treffers.length,
      namen: Object.freeze(treffers.map((r) => r.naam).filter(Boolean).slice(0, 8)),
      oplossingen: Object.freeze([...regel.oplossingen]),
    }));
  }

  /* ══ HET GEMETEN DAKVLAK VAN DEZE GEMEENTE, UIT DE TWEE NIEUWE LAGEN ══════
     §3 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md vraagt
     de nieuwe gegevenslagen te integreren in onder meer de rapportagegenerator.
     Dit is de plek waar een gebiedsrapportage de terreinen van een gemeente
     leest, dus hoort de optelling hier.

     WAT ER WORDT OPGETELD EN WAT NIET. Opgeteld: het aantal panden, het
     dakvlak en het aantal panden van vóór 1992, over de terreinen van DEZE
     gemeente waarvoor een pandentelling bestaat. Niet opgeteld: een
     bebouwingsgraad over de hele gemeente — die zou de grote en de kleine
     terreinen door elkaar delen en daarmee een getal opleveren dat voor geen
     enkel terrein geldt.

     DE DEKKING STAAT ERBIJ, en dat is de reden dat dit veld te lezen is: hoeveel
     van de terreinen van deze gemeente in de optelling zitten. Zonder dat getal
     leest een som over 3 van 11 terreinen als een som over de gemeente.

     GEEN kWp, ook hier niet. Zie het blok bij veldDakpotentieel(). */
  const pandRijen = panden
    ? rijen.map((r) => panden.get(String(r.rin))).filter(Boolean)
    : [];
  const dakvlak = pandRijen.length
    ? Object.freeze({
      terreinen_geteld: pandRijen.length,
      terreinen_totaal: rijen.length,
      panden: pandRijen.reduce((n, r) => n + (r.panden || 0), 0),
      dakvlak_m2_plat: pandRijen.reduce((n, r) => n + (r.dakvlak_m2_plat || 0), 0),
      dakvlak_ha_plat: Number((pandRijen.reduce((n, r) => n + (r.dakvlak_m2_plat || 0), 0) / 10000).toFixed(1)),
      panden_voor_1992: pandRijen.reduce((n, r) => n + (r.panden_voor_1992 || 0), 0),
      bron: 'Basisregistratie Adressen en Gebouwen (BAG) via PDOK, binnen de IBIS-terreingrens',
      let_op:
        'dit is het GRONDVLAK van de panden en geldt als dakvlak voor een plat dak; een schuin dak '
        + 'is groter. Er staat met opzet geen kWp bij: die omrekening rust op een aanname. En het '
        + 'is een som over de terreinen waarvoor een pandentelling bestaat — zie '
        + '`terreinen_geteld` tegenover `terreinen_totaal`.',
    })
    : null;
  const oppervlak = grenzen
    ? (() => {
      const g = rijen.map((r) => grenzen.get(String(r.rin))).filter(Boolean);
      if (!g.length) return null;
      return Object.freeze({
        terreinen_geteld: g.length,
        terreinen_totaal: rijen.length,
        oppervlakte_ha: Number(g.reduce((n, x) => n + (x.oppervlakte_ha || 0), 0).toFixed(1)),
        langgerekt: g.filter((x) => x.compactheid !== null && x.compactheid < 0.3785).length,
        in_meer_dan_een_vlak: g.filter((x) => x.aantal_vlakken > 1).length,
        bron: 'IBIS Bedrijventerreinen (Interprovinciaal Overleg), attribuut the_geom',
        let_op:
          'de oppervlakte is op de ingetekende grens gerekend en kan afwijken van HA_BRUTO uit '
          + 'hetzelfde register: dat is de administratieve omvang. De grens 0,3785 voor '
          + '"langgerekt" is het eerste kwartiel van de compactheid over 3.641 terreinen.',
      });
    })()
    : null;

  return Object.freeze({
    ok: true,
    geldt_voor: 'DE BEDRIJVENTERREINEN VAN DEZE GEMEENTE',
    geldt_niet_voor: TERREINKANSEN_GELDT_NIET_VOOR,
    gemeentecode: code,
    gemeentenaam,
    dakvlak,
    terreingrenzen: oppervlak,
    registersoort: register.soort,
    register_pad: register.pad,
    bron: register.bron,
    bron_url: register.bron_url,
    bron_datum: register.bron_datum,
    licentie: register.licentie,
    credit: register.credit,
    terreinen: rijen.length,
    parkmanagement: Object.freeze(telling),
    kansen: Object.freeze(kansen),
    /* De oplossingen waar deze gemeente via haar terreinen op uitkomt. Dit is
       het veld dat de objectkant leest; hij staat hier en niet daar, zodat de
       afleiding bij de kansregels blijft. */
    oplossingen: Object.freeze([...new Set(kansen.flatMap((k) => k.oplossingen))].sort()),
  });
}
