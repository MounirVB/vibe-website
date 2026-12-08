/* ============================================================================
   AUTHORITY-PRODUCT 2 — GEMEENTELIJKE ENERGIEPROFIELEN
   ----------------------------------------------------------------------------
   DIT PRODUCT GEBRUIKT `voorAuthority()` — DE PROJECTIE DIE NIEMAND GEBRUIKTE.
   Gemeten op 3 december 2026:

     grep -rn "voorAuthority" scripts data

   gaf vier treffers: de definitie in gebiedsprofielen/profiel.mjs, de export in
   gebiedsprofielen/index.mjs, één toets, en één TELLING in
   gebiedsprofielen/meet.mjs (`authority_gaten: voorAuthority(...).niet_gemeten.length`).
   Er was dus geen enkele aanroeper die de projectie ook UITGAF. De kop van
   profiel.mjs zegt waarvoor zij bedoeld is: "hetzelfde als SEO, plus de
   creditregels en plus de LIJST VAN WAT NIET IS GEMETEN. Een Authority-product
   dat zijn gaten niet noemt, is een brochure." Dat is precies dit product.

   ───────────────────────── WAT ER OP SCHIJF LIGT, GEMETEN ──────────────────
   `data/gebiedsprofielen/gemeente/*.json`, gemeten op 3 december 2026:

     341 profielen, alle op profielversie 2
     peildatum 2026-12-02 voor 260 profielen, 2026-12-01 voor 81
     per profiel 4 gevulde velden en 5 vervallen velden MET REDEN
     gevuld:    panden_totaal, bouwjaar_klassen, zon_geinstalleerd_kwp,
                zon_installaties
     vervallen: grondvlak_som_m2, dakoppervlak_som_m2, dakoppervlak_plat_m2,
                dakoppervlak_schuin_m2, gebruiksdoel_posten
     som over de 341: 11.241.441 panden, 23.640.436 kWp, 3.281.570 installaties
     credits per profiel: 'Basisregistratie Adressen en Gebouwen (BAG),
                Kadaster' en 'CBS, CC BY 4.0'

   EN WAT ER NIET LIGT: GM0599 Rotterdam. 342 gemeenten in
   `data/geo/gemeenten.json`, 341 profielen. Elke landelijke som in dit product
   draagt daarom de noemer 341 van 342 én de naam van de gemeente die ontbreekt.
   Een landelijk totaal zonder die noemer is een getal dat te laag is zonder dat
   iemand het kan zien.

   ──────────────── WAAROM ER EEN DERDE REGISTER BIJ IS GEKOMEN ──────────────
   De profielen dragen geen enkel oppervlaktegetal: vier van de vijf vervallen
   velden gaan over dakoppervlak en grondvlak. Een energieprofiel zonder
   oppervlakte is dun. `data/bewijs/bedrijventerreinen.json` draagt wél
   oppervlakte, gemeten en met een rechtspositie: 3.646 terreinen over 338
   gemeenten, bron_datum 2026-10-10, 104.438,5 ha bruto, peiljaren 2024 (3.335)
   en 2022 (311). `RECHTEN.ibis` staat op `publiek: true` met de credit 'IBIS
   Bedrijventerreinen, Interprovinciaal Overleg' en de voorwaarde "altijd met
   het peiljaar erbij". Die laag is daarom per gemeente toegevoegd, met het
   peiljaar per terrein en met de reden erbij wanneer een gemeente geen terrein
   heeft.

   ─────────────────────────── DE AFGELEIDE, EN MAAR ÉÉN ─────────────────────
   Uit kWp en het aantal installaties volgt de gemiddelde installatiegrootte.
   Die mag, want beide getallen dragen DEZELFDE noemer (INSTALLATIE). Wat NIET
   mag en hier dus niet staat, is een aandeel "panden met zon": het profiel
   zegt zelf waarom — "één pand kan meer installaties dragen en één installatie
   kan over meer panden liggen". Dat voorbehoud reist met het cijfer mee.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERKOMST, RECHTEN } from '../../rapport/bronnen.mjs';
import { lees, STANDAARDMAP, INDEXBESTAND } from '../../rapport/gebiedsprofielen/opslag.mjs';
import { voorAuthority } from '../../rapport/gebiedsprofielen/profiel.mjs';
import { laadGemeenten, netbeheerderVoor } from '../../rapport/netbeheerder-intelligence.mjs';
import { cijfer, ontbreekt, heeftWaarde } from './getal.mjs';
import { poortVoor } from './licentiepoort.mjs';
/* `slug()` komt uit de renderer en wordt hier niet opnieuw geschreven. De
   interne link hieronder moet LETTERLIJK het bestandspad zijn dat de renderer
   straks maakt; een tweede slugfunctie zou 'westland_infra' hier anders
   schrijven dan daar, en dan wijst de link naar een bestand dat niet bestaat.
   Poort Q8 vangt dat, maar beter is dat het niet kan. */
import { slug } from './render.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..', '..');
export const TERREINENPAD = join(WORTEL, 'data', 'bewijs', 'bedrijventerreinen.json');

export const SLEUTEL = 'gemeentelijke-energieprofielen';
export const TITEL = 'Gemeentelijke energieprofielen';

/* Getallen in een TEKST (een dekking, een let_op) worden hier opgemaakt; de
   getallen in een `cijfer` doet `cijfertekst()` in de renderer. Zonder deze
   ene formatter stond er in dezelfde zin '3.744' naast '3744'. */
const NL = new Intl.NumberFormat('nl-NL');

/** De bronnen van dit product, voor de licentiepoort. */
export const BRONNEN = Object.freeze([
  /* DE WAARVOOR-TEKSTEN ZIJN OP 8 DECEMBER 2026 UITGEBREID, en dat is geen
     opsmuk: de licentiepoort verantwoordt elk product met déze lijst, en sinds
     §5 van de veertiende opdracht gebruiken twee van deze bronnen MEER dan hier
     stond. Een verantwoording die minder noemt dan het product gebruikt, is
     precies het gat dat de poort moet dichten. */
  Object.freeze({
    sleutel: 'pdok_bag_wfs',
    waarvoor: 'de pandtelling en de bouwjaarverdeling per gemeente, en sinds 8 december 2026 ook de '
      + 'panden BINNEN de terreingrenzen: hun aantal, hun grondvlak, hun bouwjaren en hun gebruiksmix',
  }),
  Object.freeze({ sleutel: 'cbs', waarvoor: 'het opgestelde zonvermogen en het aantal installaties (tabel 85005NED)' }),
  Object.freeze({
    sleutel: 'ibis',
    waarvoor: 'de bedrijventerreinen per gemeente met hun oppervlakte en peiljaar uit het REGISTER, en '
      + 'sinds 8 december 2026 ook de INGETEKENDE grens per terrein — de oppervlakte die daaruit volgt, '
      + 'het verschil met de administratieve oppervlakte, en de grens waarbinnen de BAG-panden zijn geteld',
  }),
  Object.freeze({ sleutel: 'cbs_gebiedsindelingen', waarvoor: 'de gemeentelijst en de provincie per gemeente' }),
  Object.freeze({ sleutel: 'netbeheerder_register', waarvoor: 'welke netbeheerder bij de gemeente hoort' }),
]);

function vandaag() {
  return new Date().toISOString().slice(0, 10);
}

/** De index van de bewaarde profielen. */
export function laadIndex({ wortel = STANDAARDMAP } = {}) {
  const pad = join(wortel, INDEXBESTAND);
  try {
    return JSON.parse(readFileSync(pad, 'utf8'));
  } catch (e) {
    throw new Error(`de profielindex is niet te lezen op ${pad}: ${e.message}`);
  }
}

/** Het terreinenregister, of de reden dat er geen is. */
export function laadTerreinen(pad = TERREINENPAD) {
  try {
    return JSON.parse(readFileSync(pad, 'utf8'));
  } catch (e) {
    throw new Error(`het bedrijventerreinenregister is niet te lezen op ${pad}: ${e.message}`);
  }
}

/* ============================================================================
   DE TWEE GEMETEN TERREINLAGEN — §5 VAN DE VEERTIENDE OPDRACHT
   ----------------------------------------------------------------------------
   Het register hierboven is een ADMINISTRATIE: oppervlakte en status zoals de
   provincies die aanleveren. Sinds 8 december 2026 liggen er twee GEMETEN
   lagen naast, en §5 vraagt de Authority-producten te starten met alles
   waarvoor de reeds complete lagen voldoende zijn:

     terreingrenzen.json  de INGETEKENDE grens per terrein, met de oppervlakte
                          die daaruit volgt en het verschil met het register.
                          3.641 van de 3.646 terreinen. CC-0 1.0.
     panden.json          de BAG-panden BINNEN die grens: aantal, grondvlak,
                          bouwjaren en de gebruiksmix. 3.641 van de 3.646.
                          CC-0 1.0 (BAG via PDOK) én CC-0 1.0 (IBIS).

   DE DAKLAAG STAAT HIER MET OPZET NIET IN, en dat is een meting en geen
   voorzichtigheid. Gemeten op 8 december 2026 draagt dakvlakken.json 1.258 van
   de 3.646 terreinen (34,5 %), en die dekking is RUIMTELIJK ZEER ONGELIJK:
   Zuid-Holland 95 %, Utrecht 53 %, Gelderland 52 %, en Limburg,
   Noord-Brabant en Zeeland alle drie 0 % — samen 1.078 terreinen, met
   Noord-Brabant als grootste provincie van het land. Een landelijk dakgetal van
   vandaag is dus een Zuid-Hollands getal met een landelijk etiket. §5 zegt
   "zodra deze voldoende gevalideerd en representatief zijn"; die dag is de dag
   waarop de 3DBAG-run klaar is, en niet eerder.

   WAAROM DEZE LAGEN NIET VIA `voorAuthority()` LOPEN. Die projectie werkt op
   het GEBIEDSPROFIEL van een gemeente, en deze twee lagen zijn per TERREIN
   gesleuteld en niet per gemeente. De toestemming komt hier dus uit RECHTEN
   (beide bronnen staan op publiek) en de credit uit de laag zelf — die draagt
   hem bij zich, juist omdat de pandenlaag er twee nodig heeft.
   ========================================================================== */
export const GRENZENPAD = join(WORTEL, 'data', 'bedrijventerreinen', 'terreingrenzen.json');
export const PANDENPAD = join(WORTEL, 'data', 'bedrijventerreinen', 'panden.json');

/**
 * Een gemeten terreinlaag, of `null` met de reden erbij.
 *
 * NULL IS EEN ANTWOORD. Deze lagen worden door een netwerkscript geschreven en
 * kunnen in een verse checkout ontbreken; dan hoort dit product de vier
 * registergetallen nog te leveren en over de gemeten lagen te zwijgen — niet
 * om te vallen.
 */
export function laadLaag(pad) {
  try {
    const d = JSON.parse(readFileSync(pad, 'utf8'));
    if (!d || typeof d.per_gemeente !== 'object' || d.per_gemeente === null) {
      return { laag: null, waarom: `${pad} draagt geen per_gemeente-tabel` };
    }
    return { laag: d, waarom: null };
  } catch (e) {
    return { laag: null, waarom: `${pad} is niet te lezen: ${e.message}` };
  }
}

/* ========================================================== ÉÉN GEMEENTE */

/**
 * De cijfers van één gemeente uit `voorAuthority()`.
 *
 * TWEE LAGEN, MET OPZET. `voorAuthority()` beslist WAT er mag: zij laat alleen
 * velden door die in het veldenboek publiek zijn én waarvan de bron in RECHTEN
 * op `publiek: true` staat, en zij levert de creditregel per veld. Wat zij niet
 * meegeeft, is `herkomst`, `noemer` en `let_op` — die staan in het ruwe veld.
 * Dit product haalt de TOESTEMMING dus bij de projectie en de HERKOMST bij het
 * veld, en verzint geen van beide.
 */
function cijfersVan(profiel, authority) {
  const uit = [];
  for (const v of authority.velden) {
    const ruw = profiel.velden[v.sleutel] || {};
    uit.push(cijfer({
      sleutel: v.sleutel,
      titel: v.titel,
      waarde: v.waarde,
      eenheid: v.eenheid,
      bron: v.bron,
      gemeten: v.peildatum,
      herkomst: ruw.herkomst || HERKOMST.VASTGESTELD_FEIT,
      dekking: v.dekking,
      noemer: ruw.noemer || null,
      let_op: ruw.let_op || null,
      credit: v.credit || null,
    }));
  }
  return uit;
}

/** De gemiddelde installatiegrootte, of de reden dat zij er niet is. */
function gemiddeldeInstallatie(profiel, nu) {
  const kwp = profiel.velden?.zon_geinstalleerd_kwp;
  const inst = profiel.velden?.zon_installaties;
  if (kwp?.vervallen !== false || inst?.vervallen !== false) {
    return ontbreekt({
      sleutel: 'kwp_per_installatie',
      titel: 'Gemiddelde installatiegrootte',
      waarom:
        'hiervoor zijn het opgestelde vermogen en het aantal installaties beide nodig; ten minste '
        + `een van de twee is in dit profiel vervallen (${kwp?.waarom || inst?.waarom || 'reden onbekend'}).`,
    });
  }
  if (!(inst.waarde > 0)) {
    return ontbreekt({
      sleutel: 'kwp_per_installatie',
      titel: 'Gemiddelde installatiegrootte',
      waarom: 'het aantal installaties is nul; delen door nul levert geen gemiddelde maar een fout.',
    });
  }
  return cijfer({
    sleutel: 'kwp_per_installatie',
    titel: 'Gemiddelde installatiegrootte',
    waarde: Math.round((kwp.waarde / inst.waarde) * 100) / 100,
    eenheid: 'kWp per installatie',
    bron: `Eigen berekening van Vibe Energy op ${kwp.bron}`,
    gemeten: nu,
    herkomst: HERKOMST.BEREKEND,
    dekking: kwp.dekking,
    noemer: inst.noemer || null,
    let_op:
      'Dit is vermogen gedeeld door installaties — beide met dezelfde noemer (INSTALLATIE). Het is '
      + 'GEEN aandeel "panden met zon": één pand kan meer installaties dragen en één installatie kan '
      + 'over meer panden liggen.',
    credit: RECHTEN.cbs.credit,
  });
}

/** De bedrijventerreinen van één gemeente, met peiljaar. */
function terreincijfers(code4, terreinen, nu) {
  const reg = terreinen;
  const lijst = reg.per_gemeente?.[code4];
  const bron = reg.bron;
  const gemeten = reg.bron_datum;
  const credit = RECHTEN.ibis.credit;

  if (!Array.isArray(lijst) || !lijst.length) {
    const waarom =
      `${bron} kent voor deze gemeente geen bedrijventerrein in de laag die wij hebben gemeten `
      + `(${NL.format(reg.features_in_bron)} features, ${NL.format(reg.overgeslagen_zonder_gemeentesleutel)} zonder `
      + `gemeentesleutel overgeslagen en ${reg.overgeslagen_buiten_register} buiten het `
      + `gemeenteregister). Afwezigheid is dus niet hetzelfde als "hier ligt geen bedrijventerrein".`;
    return [
      ontbreekt({ sleutel: 'terreinen_aantal', titel: 'Bedrijventerreinen', waarom, bron, gemeten }),
      ontbreekt({ sleutel: 'terrein_ha_bruto', titel: 'Bruto oppervlakte bedrijventerrein', waarom, bron, gemeten }),
    ];
  }

  const som = (veld) => lijst.reduce((s, t) => s + (typeof t[veld] === 'number' ? t[veld] : 0), 0);
  const jaren = [...new Set(lijst.map((t) => t.jaar).filter((j) => j != null))].sort();
  /* DE VOORWAARDE VAN DE BRON, LETTERLIJK NAGEKOMEN: 'altijd met het peiljaar
     erbij; de bulkbestanden lopen achter op de dienst'. Daarom staat het
     peiljaar in de dekking van elk terreincijfer en niet in een voetnoot. */
  const dekking = `over ${lijst.length} ${lijst.length === 1 ? 'terrein' : 'terreinen'}, `
    + `peiljaar ${jaren.length ? jaren.join(' en ') : 'onbekend'}`;
  const rond = (n) => Math.round(n * 10) / 10;

  return [
    cijfer({
      sleutel: 'terreinen_aantal',
      titel: 'Bedrijventerreinen',
      waarde: lijst.length,
      eenheid: lijst.length === 1 ? 'terrein' : 'terreinen',
      bron, gemeten, dekking, credit,
      let_op: `Het peiljaar staat per terrein in de bron; deze gemeente draagt ${jaren.join(' en ') || 'geen peiljaar'}.`,
    }),
    cijfer({
      sleutel: 'terrein_ha_bruto',
      titel: 'Bruto oppervlakte bedrijventerrein',
      waarde: rond(som('ha_bruto')),
      eenheid: 'ha',
      bron, gemeten, dekking, credit,
      herkomst: HERKOMST.BEREKEND,
    }),
    cijfer({
      sleutel: 'terrein_ha_netto',
      titel: 'Netto oppervlakte bedrijventerrein',
      waarde: rond(som('ha_netto')),
      eenheid: 'ha',
      bron, gemeten, dekking, credit,
      herkomst: HERKOMST.BEREKEND,
    }),
    cijfer({
      sleutel: 'terrein_ha_uitgeefbaar',
      titel: 'Nog uitgeefbaar',
      waarde: rond(som('ha_uitgeefbaar')),
      eenheid: 'ha',
      bron, gemeten, dekking, credit,
      herkomst: HERKOMST.BEREKEND,
      let_op: 'Uitgeefbaar in het peiljaar van de bron. Of een kavel vandaag nog vrij is, staat hier niet.',
    }),
  ];
}

/**
 * De GEMETEN terreincijfers van één gemeente: de ingetekende grens en de
 * BAG-panden daarbinnen.
 *
 * ELK GETAL DRAAGT ZIJN EIGEN NOEMER. De twee lagen dekken 3.641 van de 3.646
 * terreinen, dus kan een gemeente één terrein missen; dan staat er "over 7 van
 * de 8 terreinen in deze gemeente" en niet een som die als volledig leest.
 */
/* `nu` STAAT HIER NIET IN DE PARAMETERS, en dat is met opzet: elke laag draagt
   zijn EIGEN `bron_datum`, en dat is het moment waarop die laag is gemeten. De
   dag van vandaag erin zetten zou een meetdatum beweren die niemand heeft
   gemeten — precies wat `cijfer()` met G1 moet tegenhouden. */
function gemetenTerreincijfers(code4, { grenzen, panden, aantalInRegister }) {
  const uit = [];
  const vier = String(code4).padStart(4, '0');

  /* ---------------------------------------------------------- de grens */
  if (grenzen.laag) {
    const rijen = grenzen.laag.per_gemeente?.[vier] || grenzen.laag.per_gemeente?.[String(Number(vier))] || [];
    const bron = grenzen.laag.bron;
    const gemeten = grenzen.laag.bron_datum;
    const credit = grenzen.laag.credit;
    if (rijen.length) {
      const jaren = [...new Set(rijen.map((r) => r.jaar).filter((j) => j != null))].sort();
      const dekking = `over ${rijen.length} van de ${aantalInRegister} ${aantalInRegister === 1 ? 'terrein' : 'terreinen'} `
        + `in deze gemeente, peiljaar ${jaren.length ? jaren.join(' en ') : 'onbekend'}`;
      const haKaart = rijen.reduce((s, r) => s + (typeof r.oppervlakte_ha === 'number' ? r.oppervlakte_ha : 0), 0);
      const metVerschil = rijen.filter((r) => typeof r.ha_kaart_vs_register === 'number');
      const verschil = metVerschil.reduce((s, r) => s + r.ha_kaart_vs_register, 0);
      uit.push(cijfer({
        sleutel: 'terrein_ha_kaart',
        titel: 'Oppervlakte volgens de ingetekende grens',
        waarde: Math.round(haKaart * 10) / 10,
        eenheid: 'ha',
        bron, gemeten, dekking, credit,
        herkomst: HERKOMST.BEREKEND,
        let_op:
          'Dit is de oppervlakte van de INGETEKENDE grens en niet de administratieve oppervlakte uit '
          + 'het register. De twee horen niet gelijk te zijn, en zij lopen naar BEIDE kanten uiteen: '
          + 'landelijk gemeten op 8 december 2026 is de kaart 106.368,9 ha tegenover 104.292,8 ha in het '
          + 'register — 2,0 % meer — maar per terrein is de kaart in 1.791 gevallen groter en in 1.267 '
          + 'gevallen KLEINER. Een grotere kaart komt doorgaans doordat de grens ook interne wegen en '
          + 'groen omsluit; een kleinere doordat het register een planoppervlak draagt dat nog niet is '
          + 'ingetekend. Gebruik dit getal dus naast het register en niet in plaats ervan.',
      }));
      if (metVerschil.length) {
        uit.push(cijfer({
          sleutel: 'terrein_ha_verschil_kaart_register',
          titel: 'Verschil tussen kaart en register',
          waarde: Math.round(verschil * 10) / 10,
          eenheid: 'ha',
          bron: `Eigen vergelijking van Vibe Energy tussen ${bron} (kaart) en hetzelfde register (administratie)`,
          gemeten,
          dekking: `over ${metVerschil.length} ${metVerschil.length === 1 ? 'terrein' : 'terreinen'} waarvan beide waarden bekend zijn`,
          credit,
          herkomst: HERKOMST.AFGELEID,
          let_op:
            'Een verschil is geen fout van een van de twee bronnen. Een POSITIEF getal betekent dat de '
            + 'kaart groter is dan de administratie; dat is de normale uitkomst, want de administratie '
            + 'rekent in kavels. Gebruik dit getal om te zien hoe ver de twee uiteenlopen, niet om er '
            + 'een van te corrigeren.',
        }));
      }
    }
  }

  /* ------------------------------------------------- de panden erbinnen */
  if (panden.laag) {
    const rijen = panden.laag.per_gemeente?.[vier] || panden.laag.per_gemeente?.[String(Number(vier))] || [];
    const bron = panden.laag.bron;
    const gemeten = panden.laag.bron_datum;
    const credit = panden.laag.credit;
    if (rijen.length) {
      const dekking = `over ${rijen.length} van de ${aantalInRegister} ${aantalInRegister === 1 ? 'terrein' : 'terreinen'} in deze gemeente`;
      const som = (veld) => rijen.reduce((s, r) => s + (typeof r[veld] === 'number' ? r[veld] : 0), 0);
      uit.push(cijfer({
        sleutel: 'terrein_panden',
        titel: 'Panden binnen de terreingrenzen',
        waarde: som('panden'),
        eenheid: 'panden',
        bron, gemeten, dekking, credit,
        herkomst: HERKOMST.VASTGESTELD_FEIT,
        noemer: 'PAND',
        let_op:
          'Elk pand hoort bij het terrein waarin zijn ZWAARTEPUNT ligt. Een pand dat de grens kruist, '
          + 'valt dus aan één kant en wordt niet gedeeld. Dit is een pandtelling en geen bedrijventelling: '
          + 'één pand kan meer vestigingen dragen en één bedrijf kan over meer panden liggen.',
      }));
      uit.push(cijfer({
        sleutel: 'terrein_grondvlak_m2',
        titel: 'Grondvlak van die panden',
        waarde: som('grondvlak_m2'),
        eenheid: 'm²',
        bron, gemeten, dekking, credit,
        herkomst: HERKOMST.BEREKEND,
        let_op:
          'De VOETAFDRUK van de panden, niet hun dakoppervlak. Een schuin dak is groter dan zijn '
          + 'voetafdruk; wat er aan dakvlak op past, staat hier met opzet niet.',
      }));
      const voor1992 = som('panden_voor_1992');
      const totaalPanden = som('panden');
      uit.push(cijfer({
        sleutel: 'terrein_panden_voor_1992',
        titel: 'Panden van vóór 1992',
        waarde: voor1992,
        eenheid: 'panden',
        bron, gemeten, dekking, credit,
        herkomst: HERKOMST.VASTGESTELD_FEIT,
        noemer: 'PAND',
        let_op:
          totaalPanden > 0
            ? `${Math.round((100 * voor1992) / totaalPanden)} % van de ${NL.format(totaalPanden)} getelde panden. `
              + '1992 is het jaar waarin de eerste landelijke isolatie-eisen in het Bouwbesluit gingen '
              + 'gelden; een pand van vóór dat jaar is niet per definitie slecht geïsoleerd, maar is wel '
              + 'zonder die eis gebouwd.'
            : 'Binnen de gemeten grenzen staat geen pand, dus is er niets te verdelen.',
      }));
      /* DE FUNCTIEMIX IS ÉÉN REGEL EN GEEN TABEL, want dit product geeft per
         gemeente cijfers en geen verdelingen — de bouwjaarverdeling is de enige
         uitzondering en die heeft een eigen blok. Wat hier staat is de
         GROOTSTE functie met haar aandeel; wie de hele mix wil, vindt die per
         terrein in de bron. */
      const mix = {};
      for (const r of rijen) {
        for (const [functie, n] of Object.entries(r.gebruiksmix || {})) {
          if (typeof n === 'number') mix[functie] = (mix[functie] || 0) + n;
        }
      }
      const gesorteerd = Object.entries(mix).sort((a, b) => b[1] - a[1]);
      const somMix = gesorteerd.reduce((s, [, n]) => s + n, 0);
      if (gesorteerd.length && somMix > 0) {
        const [functie, n] = gesorteerd[0];
        uit.push(cijfer({
          sleutel: 'terrein_functiemix_grootste',
          titel: 'Meest voorkomende gebouwfunctie',
          waarde: `${functie} (${Math.round((100 * n) / somMix)} %)`,
          eenheid: null,
          bron, gemeten, dekking, credit,
          herkomst: HERKOMST.VASTGESTELD_FEIT,
          let_op:
            `Van ${NL.format(somMix)} functievermeldingen over ${gesorteerd.length} verschillende functies. `
            + 'De BAG kent per pand één of meer gebruiksdoelen; een pand met twee doelen telt dus in twee '
            + 'rijen mee en de som is daarom groter dan het aantal panden. "onbekend" is in de BAG een '
            + 'echte waarde en wordt hier niet weggelaten.',
        }));
      }
    }
  }

  return uit;
}

/** Het item van één gemeente. */
function itemVan({ rij, gemeente, terreinen, grenzen, panden, nu, wortel }) {
  const gelezen = lees(
    { soort: rij.soort, identificatie: rij.identificatie, jaargang: rij.jaargang },
    { wortel },
  );
  if (!gelezen.ok) {
    return {
      sleutel: rij.identificatie,
      titel: rij.naam,
      ok: false,
      waarom: gelezen.waarom,
      cijfers: [],
      gaten: [{ wat: 'Geen profiel', waarom: gelezen.waarom }],
    };
  }
  const profiel = gelezen.profiel;
  const authority = voorAuthority(profiel);
  if (!authority.ok) {
    return {
      sleutel: rij.identificatie,
      titel: rij.naam,
      ok: false,
      waarom: authority.waarom,
      cijfers: [],
      gaten: [{ wat: 'Geen projectie', waarom: authority.waarom }],
    };
  }

  const nb = netbeheerderVoor(rij.identificatie.replace(/^GM/, ''));
  const bouwjaar = profiel.velden?.bouwjaar_klassen;

  return {
    sleutel: rij.identificatie,
    titel: rij.naam,
    ok: true,
    provincie: gemeente?.provincie || null,
    provinciecode: gemeente?.provinciecode || null,
    centroide: gemeente?.centroide || null,
    gemeentecode: rij.identificatie,
    jaargang: rij.jaargang,
    peildatum: profiel.peildatum,
    dataversie: profiel.dataversie,
    netbeheerder: nb.mag_als_de_netbeheerder_worden_genoemd
      ? { label: nb.waarde?.netbeheerder || null, sleutel: nb.sleutel, zekerheid: nb.zekerheid }
      : {
        label: null,
        sleutel: null,
        zekerheid: nb.zekerheid || null,
        waarom: nb.waarom_niet_genoemd || nb.waarom
          || 'voor deze gemeente is geen netbeheerder vastgesteld',
      },
    cijfers: [
      ...cijfersVan(profiel, authority),
      gemiddeldeInstallatie(profiel, nu),
      ...terreincijfers(rij.identificatie.replace(/^GM/, ''), terreinen, nu),
      /* DE GEMETEN LAGEN NA DE REGISTERGETALLEN, en in die volgorde met reden:
         de lezer ziet eerst wat de administratie zegt en daarna wat er is
         gemeten, zodat het verschil tussen de twee leesbaar blijft. */
      ...gemetenTerreincijfers(rij.identificatie.replace(/^GM/, ''), {
        grenzen,
        panden,
        aantalInRegister: (terreinen.per_gemeente?.[rij.identificatie.replace(/^GM/, '')] || []).length,
      }),
    ],
    /* DE BOUWJAARVERDELING IS EEN EIGEN BLOK. Zij draagt acht posten waarvan
       twee restposten zijn ('bouwjaar na <peiljaar>' en 'bouwjaar niet in de
       bron'); die blijven staan, want een verdeling die haar restpost weglaat,
       sluit niet meer. */
    verdeling: bouwjaar?.vervallen === false
      ? {
        titel: bouwjaar.titel,
        eenheid: bouwjaar.eenheid,
        bron: bouwjaar.bron,
        gemeten: bouwjaar.peildatum,
        methode: bouwjaar.methode,
        klassen_bron: 'eigen indeling van Vibe Energy',
        sluit: bouwjaar.sluit === true,
        posten: (bouwjaar.posten || []).map((p) => ({ label: p.label, waarde: p.aantal })),
      }
      : {
        titel: 'Panden per bouwjaarklasse',
        posten: [],
        waarom_leeg: bouwjaar?.waarom || 'niet geteld',
      },
    /* WAT ER NIET IS GEMETEN. Dit is de hele reden dat `voorAuthority()`
       bestaat; zonder dit blok is dit product een brochure. */
    gaten: [
      ...authority.niet_gemeten.map((n) => ({ wat: n.sleutel, waarom: n.waarom })),
      ...authority.zon.ontbrekend.map((s) => ({ wat: `zonpotentieel: ${s.titel}`, waarom: s.waarom })),
      ...authority.geweerd.map((g) => ({
        wat: `${g.veld} (niet openbaar)`,
        waarom: g.waarom,
      })),
    ],
    zon: {
      sporten: authority.zon.sporten.map((s) => ({
        trap: s.trap, titel: s.titel, waarde: s.waarde, eenheid: s.eenheid,
        leesbaarheid: s.leesbaarheid, dekking: s.dekking || null, bron: s.bron || null,
        let_op: s.let_op || null, waarom: s.waarom || null,
      })),
      bovengrens: authority.zon.bovengrens_kwp,
      benutting: authority.zon.benutting,
      aanname_paneelvlak: authority.zon.aanname_paneelvlak,
      voorbehoud: profiel.zon?.voorbehoud || null,
    },
    credits: authority.credits,
    voorbehoud: authority.voorbehoud,
    /* DE INTERNE LINK NAAR PRODUCT 1 STAAT HIER EN NIET IN DE RENDERER. Zij
       bestaat alleen wanneer er een netbeheerder aanwijsbaar is: een link naar
       "de transportvormen van uw netbeheerder" is bij zekerheid VERDEELD een
       bewering dat er één netbeheerder is. */
    links: nb.mag_als_de_netbeheerder_worden_genoemd
      ? [{
        pad: `../transportvormen/filter-netbeheerder-${slug(nb.sleutel)}.html`,
        titel: `Transportvormen bij ${nb.waarde?.netbeheerder || nb.sleutel}`,
        waarom: 'wat deze netbeheerder aanbiedt wanneer er geen gewone transportcapaciteit is',
      }]
      : [{
        pad: '../transportvormen/index.html',
        titel: 'Monitor alternatieve transportmogelijkheden',
        waarom:
          'voor deze gemeente is geen netbeheerder aanwijsbaar, dus er is geen link naar één '
          + 'netbeheerder; dit is het hele overzicht',
      }],
  };
}

/* ======================================================== HET HELE PRODUCT */

/**
 * @param {{peildatum?: string, wortel?: string, terreinen?: object, gemeenten?: object[]}} [opties]
 */
export function maakProduct(opties = {}) {
  const wortel = opties.wortel || STANDAARDMAP;
  const nu = opties.peildatum || vandaag();
  const index = opties.index || laadIndex({ wortel });
  const terreinen = opties.terreinen || laadTerreinen();
  const gemeenten = opties.gemeenten || laadGemeenten();
  /* DE TWEE GEMETEN LAGEN, en een ontbrekende laag is hier geen fout. Zie
     `laadLaag()`: in een verse checkout zonder netwerkrun levert dit product
     nog steeds de vier registergetallen. */
  const grenzen = opties.grenzen || laadLaag(GRENZENPAD);
  const panden = opties.panden || laadLaag(PANDENPAD);

  const poort = poortVoor({ sleutel: SLEUTEL, bronnen: BRONNEN });

  const perCode = new Map(gemeenten.map((g) => [`GM${g.gemeentecode}`, g]));
  const rijen = (index.profielen || []).filter((p) => p.soort === 'gemeente');
  const items = rijen
    .map((rij) => itemVan({
      rij, gemeente: perCode.get(rij.identificatie), terreinen, grenzen, panden, nu, wortel,
    }))
    .sort((a, b) => String(a.titel).localeCompare(String(b.titel), 'nl'));

  const gelukt = items.filter((i) => i.ok);

  /* WELKE GEMEENTEN HEBBEN GEEN PROFIEL. Niet een getal maar de namen: een
     lezer die zijn eigen gemeente mist, moet haar in deze lijst terugvinden. */
  const zonderProfiel = gemeenten
    .filter((g) => !rijen.some((r) => r.identificatie === `GM${g.gemeentecode}`))
    .map((g) => {
      const g2 = lees({ soort: 'gemeente', identificatie: `GM${g.gemeentecode}`, jaargang: 2026 }, { wortel });
      return { code: `GM${g.gemeentecode}`, naam: g.naam, waarom: g2.waarom };
    });

  const peildata = [...new Set(gelukt.map((i) => i.peildatum))].sort();

  /* ------------------------------------------------- de landelijke sommen */
  const somVan = (sleutel) => gelukt.reduce((s, i) => {
    const c = i.cijfers.find((x) => x.sleutel === sleutel);
    return s + (heeftWaarde(c) && typeof c.waarde === 'number' ? c.waarde : 0);
  }, 0);
  const metVeld = (sleutel) => gelukt.filter((i) => heeftWaarde(i.cijfers.find((x) => x.sleutel === sleutel))).length;

  const noemer = `over ${gelukt.length} van de ${gemeenten.length} gemeenten`
    + `${zonderProfiel.length ? `; zonder profiel: ${zonderProfiel.map((z) => z.naam).join(', ')}` : ''}`;
  const peiltekst = peildata.length > 1
    ? `De profielen dragen twee peildata (${peildata.join(' en ')}); een som loopt dus over twee dagen.`
    : null;

  const landelijk = [
    cijfer({
      sleutel: 'panden_totaal',
      titel: 'Panden in de gemeenten met een profiel',
      waarde: somVan('panden_totaal'),
      eenheid: 'panden',
      bron: 'PDOK BAG WFS (bag:pand), opgeteld over de gemeenteprofielen',
      gemeten: peildata[peildata.length - 1] || nu,
      herkomst: HERKOMST.BEREKEND,
      dekking: noemer,
      let_op: peiltekst,
      credit: RECHTEN.pdok_bag_wfs.credit,
    }),
    cijfer({
      sleutel: 'zon_geinstalleerd_kwp',
      titel: 'Opgesteld zonvermogen',
      waarde: somVan('zon_geinstalleerd_kwp'),
      eenheid: 'kWp',
      bron: 'CBS (tabel 85005NED), opgeteld over de gemeenteprofielen',
      gemeten: peildata[peildata.length - 1] || nu,
      herkomst: HERKOMST.BEREKEND,
      dekking: `${noemer}; ${metVeld('zon_geinstalleerd_kwp')} profielen dragen dit veld`,
      let_op: 'De CBS-post is het vermogen MINUS de installaties groot op veld (A050178); dit gaat '
        + 'dus over daken en niet over zonneparken.',
      credit: RECHTEN.cbs.credit,
    }),
    cijfer({
      sleutel: 'zon_installaties',
      titel: 'Zonne-installaties',
      waarde: somVan('zon_installaties'),
      eenheid: 'installaties',
      bron: 'CBS (tabel 85005NED), opgeteld over de gemeenteprofielen',
      gemeten: peildata[peildata.length - 1] || nu,
      herkomst: HERKOMST.BEREKEND,
      dekking: noemer,
      credit: RECHTEN.cbs.credit,
    }),
    cijfer({
      sleutel: 'terreinen_aantal',
      titel: 'Bedrijventerreinen',
      waarde: somVan('terreinen_aantal'),
      eenheid: 'terreinen',
      bron: terreinen.bron,
      gemeten: terreinen.bron_datum,
      herkomst: HERKOMST.BEREKEND,
      dekking: `over ${metVeld('terreinen_aantal')} van de ${terreinen.gemeenten_met_terrein} gemeenten `
        + `die in IBIS een terrein hebben; peiljaren `
        + `${Object.entries(terreinen.peiljaren || {}).map(([j, n]) => `${j} (${n})`).join(', ')}. `
        + `Deze som loopt alleen over gemeenten met een profiel, dus ${noemer}`,
      let_op: `${NL.format(terreinen.overgeslagen_zonder_gemeentesleutel)} van de ${NL.format(terreinen.features_in_bron)} `
        + `features in de bron droegen geen gemeentesleutel en zijn overgeslagen; `
        + `${terreinen.overgeslagen_buiten_register} vielen buiten het gemeenteregister.`,
      credit: RECHTEN.ibis.credit,
    }),
    cijfer({
      sleutel: 'terrein_ha_bruto',
      titel: 'Bruto oppervlakte bedrijventerrein',
      waarde: Math.round(somVan('terrein_ha_bruto') * 10) / 10,
      eenheid: 'ha',
      bron: terreinen.bron,
      gemeten: terreinen.bron_datum,
      herkomst: HERKOMST.BEREKEND,
      dekking: `over ${metVeld('terrein_ha_bruto')} van de ${terreinen.gemeenten_met_terrein} gemeenten `
        + `die in IBIS een terrein hebben; ${noemer}`,
      credit: RECHTEN.ibis.credit,
    }),
  ];

  /* ------------------------------------------------------------ de ranglijsten
     EEN RANGLIJST IS EEN AFGELEIDE EN DRAAGT HAAR NOEMER. Zonder de noemer
     leest "de hoogste van Nederland" terwijl Rotterdam er niet in staat. */
  const ranglijst = (sleutel, titel, eenheid, aantal = 10) => {
    const rijenMetWaarde = gelukt
      .map((i) => ({ item: i, c: i.cijfers.find((x) => x.sleutel === sleutel) }))
      .filter((r) => heeftWaarde(r.c) && typeof r.c.waarde === 'number')
      .sort((a, b) => b.c.waarde - a.c.waarde);
    return {
      sleutel: `top-${sleutel}`,
      titel,
      eenheid,
      bron: rijenMetWaarde[0]?.c.bron || null,
      gemeten: rijenMetWaarde[0]?.c.gemeten || null,
      dekking: `${rijenMetWaarde.length} van de ${gemeenten.length} gemeenten dragen dit veld`
        + `${zonderProfiel.length ? `; zonder profiel: ${zonderProfiel.map((z) => z.naam).join(', ')}` : ''}`,
      herkomst: HERKOMST.AFGELEID,
      posten: rijenMetWaarde.slice(0, aantal).map((r) => ({
        label: r.item.titel,
        waarde: r.c.waarde,
        sleutel: r.item.sleutel,
      })),
    };
  };

  const bouwjaarLandelijk = (() => {
    const posten = new Map();
    for (const i of gelukt) {
      for (const p of i.verdeling?.posten || []) {
        posten.set(p.label, (posten.get(p.label) || 0) + p.waarde);
      }
    }
    return {
      sleutel: 'bouwjaar_landelijk',
      titel: 'Panden per bouwjaarklasse',
      eenheid: 'panden',
      bron: 'PDOK BAG WFS (bag:pand), opgeteld over de gemeenteprofielen',
      gemeten: peildata[peildata.length - 1] || nu,
      dekking: noemer,
      posten: [...posten.entries()].map(([label, waarde]) => ({ label, waarde })),
      waarom_leeg: null,
      let_op:
        'De klassen zijn een indeling van Vibe Energy en geen CBS- of BAG-indeling. De twee '
        + 'restposten blijven staan: een verdeling zonder restpost sluit niet.',
    };
  })();

  /* ---------------------------------------------------------------- filters */
  const provincies = [...new Set(items.map((i) => i.provincie).filter(Boolean))].sort();
  const nbLabels = [...new Set(items.map((i) => i.netbeheerder?.label).filter(Boolean))].sort();
  const filters = [
    {
      naam: 'provincie',
      titel: 'Op provincie',
      posten: provincies.map((p) => ({
        waarde: p,
        label: p,
        aantal: items.filter((i) => i.provincie === p).length,
        sleutels: items.filter((i) => i.provincie === p).map((i) => i.sleutel),
      })),
    },
    {
      naam: 'netbeheerder',
      titel: 'Op netbeheerder',
      posten: [
        ...nbLabels.map((l) => ({
          waarde: l,
          label: l,
          aantal: items.filter((i) => i.netbeheerder?.label === l).length,
          sleutels: items.filter((i) => i.netbeheerder?.label === l).map((i) => i.sleutel),
        })),
        {
          waarde: 'niet-aanwijsbaar',
          label: 'Geen netbeheerder aanwijsbaar',
          aantal: items.filter((i) => !i.netbeheerder?.label).length,
          sleutels: items.filter((i) => !i.netbeheerder?.label).map((i) => i.sleutel),
          waarom:
            'Deze gemeenten worden door meer dan één netbeheerder bediend en geen daarvan heeft een '
            + 'overtuigend aandeel (zekerheid VERDEELD in data/bewijs/netbeheerders.json). Er mag er '
            + 'dan geen één als DE netbeheerder worden genoemd.',
        },
      ],
    },
  ];

  /* De gaten die voor ELK profiel gelden, één keer geteld in plaats van 341
     keer herhaald. Een lezer die vijf keer dezelfde reden leest, slaat de
     zesde over. */
  const gatenPerSleutel = new Map();
  for (const i of gelukt) {
    for (const g of i.gaten) {
      const r = gatenPerSleutel.get(g.wat) || { wat: g.wat, waarom: g.waarom, aantal: 0 };
      r.aantal += 1;
      gatenPerSleutel.set(g.wat, r);
    }
  }

  return {
    sleutel: SLEUTEL,
    titel: TITEL,
    ondertitel:
      'Per gemeente: hoeveel panden er staan, uit welke bouwjaren, hoeveel zonvermogen er al op de '
      + 'daken ligt, hoeveel bedrijventerrein er is — en wat er níet is gemeten, met de reden.',
    peildatum: nu,
    uitgifte: poort,
    actualiteit: {
      profielen: gelukt.length,
      peildata,
      index_opgebouwd: index.opgebouwd || null,
      terreinen_bron_datum: terreinen.bron_datum,
      zonder_profiel: zonderProfiel,
      waarom:
        `${gelukt.length} van de ${gemeenten.length} gemeenten hebben een profiel. De peildatum `
        + `staat per profiel; in deze ronde is dat ${peildata.join(' of ')}. De terreinenlaag draagt `
        + `een eigen datum (${terreinen.bron_datum}) en een eigen peiljaar per terrein.`,
    },
    kerncijfers: [
      cijfer({
        sleutel: 'profielen',
        titel: 'Gemeenten met een profiel',
        waarde: gelukt.length,
        eenheid: 'gemeenten',
        bron: 'data/gebiedsprofielen/index.json',
        gemeten: nu,
        herkomst: HERKOMST.AFGELEID,
        dekking: noemer,
      }),
      ...landelijk,
    ],
    grafieken: [
      bouwjaarLandelijk,
      ranglijst('zon_geinstalleerd_kwp', 'Tien gemeenten met het meeste opgestelde zonvermogen', 'kWp'),
      ranglijst('kwp_per_installatie', 'Tien gemeenten met de grootste gemiddelde installatie', 'kWp per installatie'),
      ranglijst('terrein_ha_bruto', 'Tien gemeenten met het meeste bruto bedrijventerrein', 'ha'),
    ],
    /* DE KAART. Eén punt per gemeente op de centroïde uit
       `data/geo/gemeenten.json`. GEEN VLAKKENKAART: dat bestand draagt geen
       polygoon, en een gekleurd vlak zou een grens suggereren die er niet in
       zit. Gemeenten zonder centroïde vallen weg met de reden erbij. */
    kaart: (() => {
      const punten = gelukt
        .filter((i) => i.centroide?.lon != null && i.centroide?.lat != null)
        .map((i) => {
          const c = i.cijfers.find((x) => x.sleutel === 'zon_geinstalleerd_kwp');
          return heeftWaarde(c)
            ? { label: i.titel, lon: i.centroide.lon, lat: i.centroide.lat, waarde: c.waarde }
            : null;
        })
        .filter(Boolean);
      const zonder = gelukt.length - punten.length;
      return {
        titel: 'Opgesteld zonvermogen per gemeente',
        eenheid: 'kWp',
        bron: 'CBS (tabel 85005NED) voor de waarde; CBS Gebiedsindelingen voor de centroïde',
        gemeten: peildata[peildata.length - 1] || nu,
        dekking: `${punten.length} van de ${gemeenten.length} gemeenten`
          + `${zonder ? `; ${zonder} profielen dragen geen centroïde of geen waarde` : ''}`,
        punten,
        legenda:
          'Elk punt staat op de centroïde van de gemeente en niet op haar grens: het bronbestand '
          + 'draagt geen polygoon. De OPPERVLAKTE van een punt is evenredig met het vermogen (de '
          + 'radius is de wortel ervan), zodat het verschil niet wordt overdreven.',
        waarom_leeg: punten.length ? null : 'geen enkele gemeente draagt een centroïde én een waarde.',
      };
    })(),
    filters,
    vergelijking: null,
    items,
    gaten: [
      ...[...gatenPerSleutel.values()]
        .sort((a, b) => b.aantal - a.aantal)
        .map((g) => ({
          wat: `${g.wat} — ontbreekt in ${g.aantal} van de ${gelukt.length} profielen`,
          waarom: g.waarom,
        })),
      ...zonderProfiel.map((z) => ({ wat: `Geen profiel voor ${z.naam} (${z.code})`, waarom: z.waarom })),
    ],
    methodologie: [
      'Elk getal is in dít gebied geteld en draagt erbij over hoeveel objecten het gaat. Waar wij '
      + 'niet konden tellen, staat de reden — geen kencijfer uit een ander gebied en geen steekproef '
      + 'die naar dit gebied is opgerekt.',
      'Welke velden hier mogen staan, beslist `voorAuthority()` in '
      + 'scripts/rapport/gebiedsprofielen/profiel.mjs. Die projectie laat alleen velden door die in '
      + 'het veldenboek publiek zijn én waarvan de bron in RECHTEN op publiek: true staat, en zij '
      + 'levert de creditregel per veld mee.',
      'De pandtelling is een `fes:Intersects` op `bag:pand` binnen de gemeentegrens, geteld met '
      + 'resultType=hits. Het is dus geen bbox maar de echte grens.',
      'Het opgestelde zonvermogen is CBS-post E007161 minus A050178 (groot op veld) uit tabel '
      + '85005NED over periode 2025JJ00. De noemer is een INSTALLATIE en geen pand.',
      'De bedrijventerreinen komen uit IBIS via de WarmteAtlas-WFS. Het peiljaar staat per terrein, '
      + 'omdat de laag 2024 en 2022 mengt; daarom draagt elk terreincijfer zijn peiljaar in de '
      + 'dekking.',
      'Een gebiedstelling is nooit een uitspraak over een afzonderlijk pand.',
    ],
    bronmeting: {
      profielindex: index.opgebouwd || null,
      terreinen: {
        bron: terreinen.bron,
        bron_url: terreinen.bron_url,
        bron_datum: terreinen.bron_datum,
        features_in_bron: terreinen.features_in_bron,
        licentie: terreinen.licentie,
      },
    },
    voorbehoud: [
      'Dit product gaat over GEBIEDEN. Het zegt niets over een afzonderlijk pand, een afzonderlijke '
      + 'aansluiting of een afzonderlijke eigenaar.',
      'Een landelijke som in dit product loopt over de gemeenten met een profiel en niet over '
      + `Nederland: ${noemer}.`,
      'Waar een getal ontbreekt, staat de reden. Er staat nergens een nul die "niets gemeten" '
      + 'betekent.',
    ],
    cta: {
      kop: 'Wat Vibe Energy hiermee doet',
      tekst:
        'Vibe Energy meet per pand en per aansluiting wat een gebiedstelling niet kan zeggen: het '
        + 'dakvlak, de opbrengst op het coördinaat, het verbruikspatroon en de aansluiting.',
      /* DE HANDELING, EN WAAROM JUIST DEZE TWEE ROUTES. Een gebiedstelling
         eindigt bij de vraag "en mijn pand dan"; dat is precies wat
         energieadvies.html aanbiedt, en de aanvraagreis is de enige route in
         deze repository waar die vraag werkelijk wordt opgenomen. Beide
         bestanden bestaan; poort Q9 toetst dat. */
      handelingen: [
        {
          pad: '/energieadvies.html',
          label: 'Energieadvies voor één pand',
          waarom: 'wat een gebiedstelling niet kan zeggen: het dakvlak, de opbrengst en de aansluiting van dit object',
          conversie: false,
        },
        {
          pad: '/aanvraag/index.html',
          label: 'Een rapportage aanvragen',
          waarom: 'de aanvraagreis van Vibe Energy; wij vragen geen jaarverbruik en geen meterstand',
          conversie: true,
        },
      ],
      waarmaakbaar_omdat:
        'Die belofte rust op de dakscan en de rekenkern van deze repository, die per object rekenen. '
        + 'Dit product noemt juist de vier sporten van de zonladder die over een gebied NIET bestaan.',
    },
    seo: {
      titel: `${TITEL} — ${gelukt.length} gemeenten`,
      omschrijving:
        `Panden, bouwjaren, opgesteld zonvermogen en bedrijventerrein per gemeente, elk met bron, `
        + `meetdatum en dekking. ${gelukt.length} van de ${gemeenten.length} gemeenten.`,
      robots: 'noindex, nofollow, noarchive',
      taal: 'nl',
    },
  };
}
