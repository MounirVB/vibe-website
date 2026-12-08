/* ============================================================================
   REPORT ENGINE — DE ZES FASE-1-MODULES
   ----------------------------------------------------------------------------
   Elke module is een functie van (feiten, context) naar:

     { naam, sleutel, status, blokken[], bronnen[], waarom? }

   status is GEREED, LEEG of GEWEIGERD. LEEG is een GELDIGE uitkomst en krijgt
   een eerlijke lege staat met de reden erbij — nooit een schatting. Dat is
   acceptatiecriterium A1.2.

   Elke module kan afzonderlijk uit (`uit: [...]` in de context). De
   minimumset is locatieprofiel + netbeheerder; zonder die twee is er geen
   bruikbaar rapport en geeft de engine ONVOLDOENDE_DATA.

   DE TOESCHRIJVINGSREGEL (A1.7). Een dak hoort bij een PAND. Bij een
   individueel appartement in een complex met meer verblijfsobjecten is het
   pandsdak NIET aan dat ene adres toe te schrijven. Die weigering staat hier
   in de module, niet in een tekstafspraak, en `appartement_in_complex` is de
   enige plek waar de keuze valt.
   ========================================================================== */
import { STATUS, HERKOMST, RECHTEN } from './bronnen.mjs';
/* `oplossingen.mjs` blijft bestaan en blijft getoetst — zijn domeinkennis is
   in kansen/regels.mjs overgenomen en zijn toetsen bewaken die overname. Hij
   staat alleen niet meer in de modulelijst: de kansenmatrix vervangt hem in
   het document, want vier bladen met twaalf keer 'nader te onderzoeken'
   leveren commercieel minder op dan anderhalf blad met zes klassen. */
import { kansenModule } from './module-kansen.mjs';
import { portefeuilleModule } from './module-portefeuille.mjs';
import { labelverdelingModule } from './module-labelverdeling.mjs';
import { samenvattingModule } from './module-samenvatting.mjs';
import { tijdlijn, hoogteUitSvg, kansenMatrix } from './design/grafiek.mjs';
import { COMMERCIEEL, TECHNISCH, KLASSE as KANSKLASSE } from './kansen/assen.mjs';
import { witteLijst } from '../witte-lijst.mjs';
import { subsidiesModule } from './module-subsidies.mjs';
import { wetgevingModule } from './module-wetgeving.mjs';
import { initiatievenModule } from './module-initiatieven.mjs';
import { gebiedModule } from './module-gebied.mjs';
import { terreinModule } from './module-terrein.mjs';
import { rapportblok as capaciteitsblok, machineleesbareStand } from './capaciteit/index.mjs';
/* DE ZONBEREKENING KOMT UIT ÉÉN KERN. Deze module had haar eigen constanten
   (`BENUTTING`, `KWP_PER_M2`, `OOST_WEST_FACTOR`), de managementsamenvatting
   een tweede exemplaar en de businesscase een derde. Gemeten op de uitgeleverde
   voorbeelden liepen die drie tot een factor 1,867 uiteen op hetzelfde dak. */
import {
  rekenZon, weigerDak, weergave, vermogenUit, opbrengstUit,
  AANNAMES as ZONAANNAMES, ZONSTATUS,
} from './zon/index.mjs';

import { infrastructuurModule } from './module-infrastructuur.mjs';

/* MODULESTATUS woont in `contracten.mjs`. Hier staat hij alleen nog als
   her-export, zodat bestaande invoer blijft werken — maar een NIEUWE module
   of datalaag hoort hem uit het contract te halen en niet hier, want dit
   bestand importeert elke module en sluit daarmee de cirkel. */
/* Een IMPORT naast de her-export: `export { X } from '…'` bindt de naam niet
   lokaal, en dit bestand gebruikt hem zelf in elke module. */
import { MODULESTATUS, ordenNaarVolgorde } from './contracten.mjs';

/* ==========================================================================
   TWEE VORMEN CONGESTIE, EN ZIJ VRAGEN EEN ANDER BLAD
   --------------------------------------------------------------------------
   De capaciteitslaag kent twee ingangen en die geven met opzet een ANDERE
   vorm terug:

     op POSTCODE    één gebied per netvlak, met `per_richting` en cijfers.
                    `rapportblok()` rendert die vorm.
     op GEMEENTE    een LIJST gebieden met `zekerheid: MEERDUIDIG` en
                    `bevestiging_nodig`. Die route KIEST met opzet niet, want
                    §10 verbiedt het automatisch aanwijzen van één gebied
                    wanneer er meerdere van toepassing zijn.

   GEMETEN GAT: `rapportblok()` kende alleen de eerste vorm en liep op de
   tweede stuk met "Cannot read properties of undefined (reading 'AFNAME')" —
   zichtbaar in de portefeuillerapportage, die geen postcode heeft.

   Een gemeente met meerdere voedingsgebieden krijgt dus GEEN samengevatte
   gemeentestatus. Dat is precies wat §16 eist: "toon geen enkele
   gemeentelijke congestiestatus wanneer verschillende delen van de gemeente
   verschillende statussen hebben". Wat er wél staat, is hoeveel gebieden het
   zijn en dat een adres nodig is om er één aan te wijzen. */
function congestieBlokken(c) {
  const w = c?.waarde;
  if (c?.status === STATUS.GEMETEN && w && !w.per_richting && Array.isArray(w.gebieden)) {
    const n = w.gebieden.length;
    const vg = (w.voedingsgebieden || []).length;
    const ts = (w.tennetstations || []).length;
    return [{
      soort: 'voorbehoud',
      kop: 'Deze gemeente valt onder meerdere congestiegebieden',
      tekst:
        `Deze rapportage gaat over een gebied en niet over één adres. In dit gebied liggen `
        + `${n} congestiegebieden${vg || ts ? ` (${vg} voedingsgebied(en) van de regionale netbeheerder `
          + `en ${ts} hoogspanningsstation(s) van TenneT)` : ''}, en die kunnen onderling verschillen `
        + 'in status, richting en netvlak.\n\n'
        + 'Wij vatten die NIET samen tot één gemeentelijke status. Een gemeente met een rood en een '
        + 'transparant gebied is geen gemeente die half rood is; het hangt ervan af waar uw pand staat. '
        + 'Met een adres wijzen wij het gebied aan dat voor u geldt — dat is één van de vervolgstappen '
        + 'op het laatste blad.',
      bronnen: [c.bron].filter(Boolean),
    }];
  }
  return capaciteitsblok(c).blokken;
}


export { MODULESTATUS };

/** Eén regel in een rapport. Draagt altijd zijn eigen herkomst mee (A1.3). */
function regel(label, waarde, bron) {
  return {
    label,
    waarde,
    eenheid: bron?.eenheid || null,
    herkomst: bron?.herkomst || HERKOMST.VASTGESTELD_FEIT,
    bron: bron?.bron || null,
    bron_url: bron?.bron_url || null,
    opgehaald: bron?.opgehaald || null,
    zekerheid: bron?.matchkwaliteit || bron?.waarde?.zekerheid || null,
  };
}

function leeg(naam, sleutel, waarom, bronnen = []) {
  return { naam, sleutel, status: MODULESTATUS.LEEG, blokken: [], bronnen, waarom };
}

/* De 3DBAG geeft het daktype in het Engels. In een Nederlands klantrapport is
   'slanted' geen informatie maar een lek uit de bron. Een onbekende waarde
   laten wij staan zoals hij is — liever de ruwe term dan een verzonnen
   vertaling. */
const DAKTYPE = {
  slanted: 'schuin', horizontal: 'plat', multiple: 'samengesteld',
  'multiple horizontal': 'meerdere platte vlakken', undefined: 'niet bepaald',
};
function daktypeNl(t) {
  if (!t) return null;
  return DAKTYPE[String(t).toLowerCase()] || String(t);
}

/** `2026JJ00` is een CBS-perioderecord. Een lezer leest een jaartal. */
function cbsPeriode(p) {
  const m = String(p || '').match(/^(\d{4})JJ00$/);
  if (m) return m[1];
  const k = String(p || '').match(/^(\d{4})KW(\d{2})$/);
  if (k) return `${k[1]}, kwartaal ${Number(k[2])}`;
  return String(p || 'onbekend');
}

/** De projectdata dragen 'Juli 2024'. In het Nederlands is dat 'juli 2024'. */
const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
function kleineMaand(s) {
  if (!s) return s;
  return String(s).replace(/\b([A-Z][a-z]+)\b/g, (heel, woord) => {
    const klein = woord.toLowerCase();
    return MAANDEN.includes(klein) ? klein : heel;
  });
}

function getal(n, decimalen = 0) {
  if (n === null || n === undefined) return null;
  return Number(n).toLocaleString('nl-NL', {
    minimumFractionDigits: decimalen, maximumFractionDigits: decimalen,
  });
}

/**
 * Zet de bronregel van het gemeenteregister om naar DATASET-EERST.
 * `data/geo/bron.json` noteert "PDOK Locatieserver v3_1 (bron: BZK Bestuurlijke
 * Grenzen)" — kanaal eerst, dataset tussen haakjes. In een verantwoording hoort
 * dat andersom: de Locatieserver draagt zelf geen licentie, Bestuurlijke
 * Grenzen wel. Wie de bron wil controleren, moet bij de dataset uitkomen.
 */
export function gebiedsbron(geoBron) {
  const ruw = geoBron?.bron || '';
  /* De oude terugval: `data/geo/bron.json` noteert "PDOK Locatieserver v3_1
     (bron: BZK Bestuurlijke Grenzen)" — kanaal eerst. Die vorm komt alleen nog
     voor wanneer het gelicentieerde register ontbreekt, en dan is de
     dataset-eerst-weergave eerlijker dan het kanaal. Maar het blijft een bron
     zonder licentie, en de licentiepoort meldt dat dan ook. */
  const m = ruw.match(/^(.*?)\s*\(bron:\s*(.+?)\)\s*$/);
  if (m) return `${m[2]} (geleverd via ${m[1]})`;
  return ruw || 'gemeenteregister';
}

/* ------------------------------------------------------- 1 · locatieprofiel */
export function locatieprofiel(f) {
  const a = f.adres;
  const gem = f.gemeente;
  if (!gem) {
    return leeg('Locatieprofiel', 'locatieprofiel',
      'Zonder een vastgestelde gemeente is er geen locatieprofiel.');
  }
  /* De bron van de gemeente- en provincienaam is de DATASET, niet het kanaal.
     Hier stond 'CBS/Kadaster gemeenteregister' en dat was simpelweg onjuist:
     `data/geo/bron.json` zegt BZK Bestuurlijke Grenzen, geleverd via de PDOK
     Locatieserver. Een verkeerde bronvermelding is erger dan geen, want zij
     is niet te controleren. */
  const geoBron = {
    bron: gebiedsbron(f.geoBron),
    bron_url: f.geoBron?.endpoint || f.geoBron?.bron_url || null,
    opgehaald: f.geoBron?.ophaaldatum || null,
  };
  const regels = [
    regel('Gemeente', gem.naam, geoBron),
    regel('Provincie', gem.provincie, geoBron),
  ];
  if (a?.status === STATUS.GEMETEN) {
    /* Het adres komt uit de BAG en NIET uit de Locatieserver. Die laatste
       draagt geen licentie; zijn `weergavenaam` hoort niet in een
       klantdocument. Alleen wanneer de BAG het verblijfsobject niet geeft,
       valt dit terug op wat de aanvrager zelf heeft ingetypt — dat is diens
       eigen gegeven en geen herpublicatie. */
    const v = f.verblijfsobject;
    const uitBag = v?.status === STATUS.GEMETEN ? v.waarde.adresregel : null;
    const ingetypt = [f._aanvraag?.straat, f._aanvraag?.huisnummer, f._aanvraag?.postcode, f._aanvraag?.plaats]
      .filter(Boolean).join(' ') || null;
    if (uitBag) regels.unshift(regel('Adres', uitBag, v));
    else if (ingetypt) {
      regels.unshift(regel('Adres (zoals u het opgaf)', ingetypt, {
        herkomst: HERKOMST.DOOR_GEBRUIKER_VERSTREKT, bron: 'door u opgegeven',
      }));
    }
    /* De identificatie uit de BAG ZELF, niet die van de Locatieserver. Het
       zijn in de praktijk dezelfde cijfers, maar wie de Locatieserver-waarde
       toont en er 'PDOK BAG WFS' onder zet, schrijft een gegeven toe aan een
       bron die het niet geleverd heeft. En bij een BAG die het object niet
       kent, stond er een id onder de naam van de BAG terwijl die net had
       geantwoord dat zij het niet kent. */
    const vboUitBag = v?.status === STATUS.GEMETEN ? v.waarde.identificatie : null;
    if (vboUitBag) regels.push(regel('BAG-verblijfsobject', vboUitBag, v));
    const pid = v?.waarde?.pand_id;
    if (pid) regels.push(regel('BAG-pand', pid, v));
  }

  /* Bedrijvigheid uit CBS. CC BY 4.0, dus het mag in een klantrapport, met
     bronvermelding. Bij een gebiedsrapportage is dit de kern; bij een pand is
     het context. Een gemeente zonder waarde krijgt geen nul maar niets. */
  const vest = f.vestigingen;
  const bt = f.bedrijfstakken;
  const blokken = [{ soort: 'kenmerken', kop: 'Locatie', regels }];

  /* De bedrijvigheidscijfers zijn de KERN van een gebiedsrapportage en RUIS in
     een pandrapportage: wie over één pand leest, heeft niets aan het aantal
     vestigingen in de hele gemeente. Daarom alleen bij een gebiedsrapport. */
  const isGebied = f._aanvraag?.vastgoedtype === 'gebied';
  if (isGebied && vest?.status === STATUS.GEMETEN) {
    const takRegels = [regel('Vestigingen in de gemeente', getal(vest.waarde.vestigingen), vest)];
    if (bt?.status === STATUS.GEMETEN && bt.waarde.takken?.length) {
      /* Alleen takken met een publiceerbare locatiequotiënt. Het bewijsbestand
         markeert zelf welke dat zijn; een LQ op een kleine teller zegt niets. */
      const top = bt.waarde.takken.filter((t) => t.lq_publiceerbaar).slice(0, 5);
      blokken.push({
        soort: 'tabel',
        kop: 'Bedrijvigheid in deze gemeente',
        kolommen: ['Bedrijfstak', 'Vestigingen', 'Aandeel', 'T.o.v. landelijk'],
        rijen: top.map((t) => [
          t.naam, getal(t.vestigingen), `${getal(t.aandeel_pct, 1)} %`,
          t.lq >= 1.25 ? `${getal(t.lq, 2)} × (bovengemiddeld)` : t.lq <= 0.8 ? `${getal(t.lq, 2)} × (ondergemiddeld)` : `${getal(t.lq, 2)} × (gemiddeld)`,
        ]),
        voet: `Bron: ${bt.bron}, peiljaar ${cbsPeriode(bt.waarde.periode)}. Licentie CC BY 4.0. ` +
          'De verhouding tot het landelijke gemiddelde is een locatiequotiënt; alleen takken met ' +
          'voldoende vestigingen om dat betrouwbaar te berekenen staan hier.',
      });
    }
    blokken[0].regels.push(...takRegels);
  }

  return {
    naam: 'Locatieprofiel', sleutel: 'locatieprofiel', status: MODULESTATUS.GEREED,
    blokken,
    /* Alleen bronnen die in DIT rapport een getal hebben geleverd. CBS stond
       hier onvoorwaardelijk, ook in de drie pandrapporten waar geen enkel
       CBS-cijfer staat: een verantwoording die bronnen opvoert die niets
       hebben bijgedragen, is onwaar in de andere richting. */
    bronnen: [
      f.verblijfsobject?.status === STATUS.GEMETEN ? f.verblijfsobject.bron : null,
      gebiedsbron(f.geoBron),
      isGebied && vest?.status === STATUS.GEMETEN ? vest.bron : null,
      isGebied && bt?.status === STATUS.GEMETEN ? bt.bron : null,
    ].filter(Boolean),
  };
}

/* ----------------------------------------------------- 2 · gebouwkenmerken */
export function gebouwkenmerken(f, ctx) {
  const p = f.pand;
  if (!p || p.status === STATUS.ONBEKEND) {
    return leeg('Gebouwkenmerken', 'gebouwkenmerken',
      p?.waarom || 'Er is geen pandgegeven beschikbaar. Wij vullen dat niet in met een schatting.',
      [p?.bron].filter(Boolean));
  }
  if (p.status === STATUS.FOUT) {
    return leeg('Gebouwkenmerken', 'gebouwkenmerken',
      `De Basisregistratie Adressen en Gebouwen was op het moment van opmaak niet bereikbaar (${p.waarom}). ` +
      'Deze module is leeg gelaten in plaats van gevuld met een aanname.', [p.bron]);
  }

  const w = p.waarde;
  const v = f.verblijfsobject;
  const regels = [
    regel('Bouwjaar', w.bouwjaar ?? 'niet vastgelegd in de BAG', p),
    regel('Gebruiksdoel volgens de BAG', w.gebruiksdoel || v?.waarde?.gebruiksdoel || 'niet vastgelegd', p),
    regel('Status in de BAG', w.status || 'onbekend', p),
  ];
  /* De oppervlakte van het VERBLIJFSOBJECT is wat de gebruiker ervaart; die van
     het pand is de som. Bij één verblijfsobject zijn ze gelijk en noemen wij
     het één keer. */
  /* In een rapportage over een COMPLEX heeft "deze eenheid" geen betekenis:
     de lezer is de vereniging of de verhuurder, niet de bewoner van 4A-20.
     Het oppervlak van dat ene appartement hoort daar dus niet. */
  const overHetComplex = ctx?.vastgoedtype === 'complex';
  if (!overHetComplex && v?.status === STATUS.GEMETEN && v.waarde.oppervlakte_m2 != null) {
    const zelfde = w.oppervlakte_min === v.waarde.oppervlakte_m2 && w.oppervlakte_max === v.waarde.oppervlakte_m2;
    regels.push(regel(zelfde ? 'Oppervlakte' : 'Oppervlakte van deze eenheid', `${getal(v.waarde.oppervlakte_m2)} m²`, v));
    if (!zelfde && w.oppervlakte_min != null) {
      regels.push(regel('Oppervlakte in dit pand', w.oppervlakte_min === w.oppervlakte_max
        ? `${getal(w.oppervlakte_min)} m²`
        : `${getal(w.oppervlakte_min)} tot ${getal(w.oppervlakte_max)} m² per eenheid`, p));
    }
  } else if (overHetComplex && w.oppervlakte_min != null) {
    /* Het complex krijgt de band van het hele pand, niet het getal van één
       woning. Dat is wat een vereniging of verhuurder moet weten. */
    regels.push(regel('Oppervlakte per woning', w.oppervlakte_min === w.oppervlakte_max
      ? `${getal(w.oppervlakte_min)} m²`
      : `${getal(w.oppervlakte_min)} tot ${getal(w.oppervlakte_max)} m²`, p));
  }
  if (w.aantal_verblijfsobjecten != null) {
    regels.push(regel('Verblijfsobjecten in dit pand', getal(w.aantal_verblijfsobjecten), p));
  }
  const d = f.dak;
  if (d?.status === STATUS.GEMETEN && d.waarde.bouwlagen != null) {
    regels.push(regel('Bouwlagen', getal(d.waarde.bouwlagen), d));
  }
  if (d?.status === STATUS.GEMETEN && d.waarde.hoogte_boven_maaiveld_m != null) {
    regels.push(regel('Hoogte boven maaiveld', `${getal(d.waarde.hoogte_boven_maaiveld_m, 1)} m`, d));
  }
  if (d?.status === STATUS.GEMETEN && d.waarde.opp_grondvlak_m2 != null) {
    regels.push(regel('Grondvlak', `${getal(d.waarde.opp_grondvlak_m2, 1)} m²`, d));
  }

  const blokken = [{ soort: 'kenmerken', kop: 'Het gebouw', regels }];

  /* HET ENERGIELABEL. Fase 1 heeft geen EP-Online-sleutel. Een ontbrekend
     label is GEEN slecht label — regel 1 van het datacontract. De module zegt
     dat hardop, in plaats van het onderwerp weg te laten: een kantoor dat niet
     weet of het label C heeft, heeft juist dáár een vraag. */
  blokken.push({
    soort: 'voorbehoud',
    kop: 'Energielabel',
    tekst:
      'Het energielabel van dit gebouw is in deze rapportage niet opgenomen. Wij hebben nog geen ' +
      'toegang tot het landelijke labelregister (EP-Online) voor geautomatiseerde opvraging. ' +
      'Dat het label hier ontbreekt, zegt niets over de hoogte ervan: een ontbrekend label is geen ' +
      'slecht label. U kunt het label van dit adres zelf kosteloos opzoeken.',
    verwijzing: { naam: 'EP-Online — zoek een energielabel', url: 'https://www.ep-online.nl/' },
  });
  /* De label C-context hangt aan het GEMETEN gebruiksdoel, niet aan wat de
     aanvrager invulde. Wie "bedrijfspand" kiest voor een pand dat in de BAG
     kantoorfunctie heeft, heeft juist dáár een vraag te pakken. */
  const kantoor = /kantoor/i.test(w.gebruiksdoel || v?.waarde?.gebruiksdoel || '')
    || ctx?.vastgoedtype === 'kantoorpand';
  if (kantoor) {
    blokken.push({
      soort: 'voorbehoud',
      kop: 'Label C-plicht voor kantoren',
      tekst:
        'Dit pand heeft in de Basisregistratie Adressen en Gebouwen een kantoorfunctie. ' +
        'Voor kantoorgebouwen geldt een minimumeis aan het energielabel, vastgelegd in artikel 3.87 ' +
        'van het Besluit bouwwerken leefomgeving. Er zijn uitzonderingen, onder andere voor ' +
        'monumenten en voor gebouwen waarin het kantoordeel onder een oppervlaktegrens blijft. ' +
        'Of de eis op dit pand van toepassing is, is hier NIET vastgesteld — dat vraagt het ' +
        'werkelijke label en de gebruiksindeling.',
      verwijzing: { naam: 'Bbl artikel 3.87 op wetten.overheid.nl', url: 'https://wetten.overheid.nl/BWBR0041297/' },
    });
  }

  return {
    naam: 'Gebouwkenmerken', sleutel: 'gebouwkenmerken', status: MODULESTATUS.GEREED,
    blokken, bronnen: [p.bron, d?.status === STATUS.GEMETEN ? d.bron : null].filter(Boolean),
  };
}

/* --------------------------------------------- 3 · dak en opbrengstindicatie
   Hier zit de toeschrijvingsregel. Drie gevallen:

     a. één verblijfsobject in het pand        → het dak hoort bij dit adres
     b. complex, rapport over het COMPLEX      → het dak hoort bij het complex
     c. complex, rapport over ÉÉN appartement  → GEWEIGERD

   Geval c is geen tekortkoming maar de juiste uitkomst: een bewoner van één
   appartement beschikt niet over het dak van het complex. */
export function dakEnOpbrengst(f, ctx) {
  const d = f.dak;
  const p = f.pand;
  const NAAM = 'Dak en opbrengstindicatie';

  /* De complexvraag wordt UITSLUITEND op `bag:pand.aantal_verblijfsobjecten`
     beantwoord. Niet op het aantal zoektreffers van de Locatieserver: dat
     telde op Utrechtseweg 310 Arnhem twintig adressen terwijl het gevonden
     pand er één heeft, en dan zou een dak onterecht geweigerd worden.
     Is het pand onbekend, dan weten wij het niet — en bij een aanvraag over
     één appartement is "niet weten" een reden om te weigeren, niet om aan te
     nemen dat het dak van die ene bewoner is. */
  const aantalVbo = p?.waarde?.aantal_verblijfsobjecten ?? null;
  const overEenAppartement = ctx?.vastgoedtype === 'appartement';
  const isComplex = aantalVbo === null ? overEenAppartement : aantalVbo > 1;

  if (isComplex && overEenAppartement) {
    /* Het dakoppervlak van het GEBOUW, afgerond op tientallen: precies genoeg
       om het gesprek met de vereniging te openen, en grof genoeg om niet als
       een toezegging per woning te lezen. */
    const oppG = d?.status === STATUS.GEMETEN ? d.waarde.opp_dak_totaal_m2 : null;
    const complexDak = oppG != null && oppG > 0
      ? `${getal(Math.round(oppG / 10) * 10)} m² dak.`
      : null;
    return {
      naam: NAAM, sleutel: 'dak', status: MODULESTATUS.GEWEIGERD,
      blokken: [{
        soort: 'voorbehoud',
        kop: 'Dit dak is van het hele gebouw',
        tekst:
          (aantalVbo === null
            ? 'Wij hebben niet kunnen vaststellen hoeveel woningen er in dit pand zitten. '
            : `Uw woning ligt in een pand met ${getal(aantalVbo)} woningen. `) +
          'Het dak hoort bij het gebouw en niet bij één woning, dus een opbrengst "voor uw ' +
          'woning" bestaat niet — die zou een eigen dak suggereren dat er niet is.' +
          /* HET GETAL DAT WIJ TOCH AL HEBBEN. Het achterhouden maakt het rapport
             niet zorgvuldiger maar alleen onbruikbaar: dit is openbare
             3DBAG-data over een gebouw, geen gegeven van een bewoner. Wat niet
             mag is het aan ÉÉN adres toeschrijven, en dat doen wij ook niet. */
          (complexDak
            ? `\n\nWat wij voor dit gebouw wél zien: ongeveer ${complexDak} ` +
              'Dat is een zaak van de vereniging van eigenaars of de verhuurder, niet van één bewoner.'
            : '') +
          '\n\nWat u nu kunt doen: stuur deze rapportage door naar uw bestuur of verhuurder. ' +
          'Wij maken kosteloos de rapportage op complexniveau, met het volledige dak en het ' +
          'besluittraject dat erbij hoort. Bel +31 85 060 0489 of mail info@vibeenergy.nl, en ' +
          'noem daarbij het rapportnummer op de voorkant.',
      }],
      bronnen: complexDak ? [d.bron] : [],
      waarom: 'het dak is niet aan één verblijfsobject in een complex toe te schrijven',
      /* DE WEIGERING OOK MACHINELEESBAAR. Zonder dit veld moest een afnemer de
         weigering uit de TEKST opmaken, en wie dat niet deed, rekende op het
         oppervlak van het gebouw verder. Gemeten: 23,9 kWp en drie
         offerteregels op een appartement in een pand met vier eenheden. */
      zon: rekenZon({
        dak: d, opbrengst: f.opbrengst, gemeten: STATUS.GEMETEN,
        toerekening: {
          dak: {
            magToerekenen: false,
            waarom: aantalVbo === null
              ? 'van dit pand is niet vast te stellen hoeveel woningen het telt; bij een aanvraag '
                + 'over één appartement is "niet weten" een reden om te weigeren'
              : `dit pand telt ${aantalVbo} woningen. Het dak hoort bij het gebouw en niet bij één `
                + 'woning, dus een opbrengst "voor uw woning" bestaat niet',
          },
        },
      }),
    };
  }

  if (!d || d.status !== STATUS.GEMETEN) {
    return {
      ...leeg(NAAM, 'dak',
        d?.waarom || 'Er is geen dakgeometrie beschikbaar. Dat betekent niet dat er geen dak is.',
        [d?.bron].filter(Boolean)),
      zon: rekenZon({ dak: d, opbrengst: f.opbrengst, toerekening: f.toerekening, gemeten: STATUS.GEMETEN }),
    };
  }

  /* ==========================================================================
     DE KERN REKENT, DEZE MODULE DRUKT AF
     --------------------------------------------------------------------------
     Alles wat hieronder een getal is, komt uit `rekenZon()`. Deze module koos
     eerder zelf haar bezettingsfactor, haar moduledichtheid, haar afwaardering
     van het tweede dakschild en haar plausibiliteitsgrenzen — en blad 1 en de
     businesscase kozen die vier daarnaast ook, elk anders. Zie
     `zon/kern.mjs` voor de gemeten gevolgen.

     DE DREMPEL VOOR EEN NOEMENSWAARD DAKDEEL KOMT NU OOK UIT DE KERN. Zij
     bepaalt of een dakdeel meetelt, en dat is een rekenkeuze; wat hier blijft
     is de WEERGAVEkeuze welke regels worden afgedrukt.
     ====================================================================== */
  const zon = rekenZon({ dak: d, opbrengst: f.opbrengst, toerekening: f.toerekening, gemeten: STATUS.GEMETEN });

  /* DE GETOONDE DELEN MOETEN OPTELLEN TOT HET GETOONDE TOTAAL. Eerder werd het
     totaal uit de ONAFGERONDE waarden berekend en daarna afgerond: 657,6 +
     142,7 stond dan naast een totaal van 800,4. Een lezer die optelt, vindt
     een fout van 0,1 — en gaat de rest ook natellen. */
  const plat = d.waarde.opp_dak_plat_m2;
  const schuin = d.waarde.opp_dak_schuin_m2;
  const platA = weergave.m2Getal(plat);
  const schuinA = weergave.m2Getal(schuin);
  /* Een dakdeel onder een vierkante meter is modelruis, geen dakdeel. Het
     afdrukken van 'Schuin dakdeel — 0,1 m²' maakt het rapport niet
     nauwkeuriger maar machinaler.

     EN: een onderdrukt deel telt ook NIET mee in het getoonde totaal. Anders
     staat er 758,6 plat naast een totaal van 758,7 — dezelfde optelfout als
     hierboven, in spiegelvorm. Het verschil blijft per definitie onder de
     vierkante meter en is dus zonder betekenis; wat telt is dat de lezer kan
     natellen. */
  const NOEMENSWAARD = ZONAANNAMES.noemenswaardDakdeelM2.waarde;
  const toonPlat = platA != null && platA >= NOEMENSWAARD;
  const toonSchuin = schuinA != null && schuinA >= NOEMENSWAARD;
  const opp = !toonPlat && !toonSchuin
    ? (platA === null && schuinA === null ? weergave.m2Getal(d.waarde.opp_dak_totaal_m2) : Math.round(((platA || 0) + (schuinA || 0)) * 10) / 10)
    : Math.round(((toonPlat ? platA : 0) + (toonSchuin ? schuinA : 0)) * 10) / 10;

  const regels = [];
  if (toonPlat) regels.push(regel('Plat dakdeel', `${getal(platA, 1)} m²`, d));
  if (toonSchuin) regels.push(regel('Schuin dakdeel', `${getal(schuinA, 1)} m²`, d));
  /* Bij één dakdeel is 'totaal' een herhaling van de regel erboven. */
  if (opp != null && (toonPlat ? 1 : 0) + (toonSchuin ? 1 : 0) !== 1) {
    regels.push(regel('Dakoppervlak totaal', `${getal(opp, 1)} m²`, d));
  }

  /* HET DAKTYPE UIT DE EIGEN CIJFERS, niet uit het etiket van de bron. De
     3DBAG noemde een dak 'slanted' terwijl 657,6 van de 800,4 m² plat was —
     82 procent. Iedere installateur ziet dat in drie seconden, en dan is de
     rest van het rapport ook verdacht. De classificatie van de bron blijft
     staan als die niet met de oppervlakken in tegenspraak is. */
  if (opp != null && opp > 0 && (platA != null || schuinA != null)) {
    const pct = Math.round(((platA || 0) / opp) * 100);
    regels.push(regel('Daktype',
      pct >= 90 ? 'plat'
        : pct >= 60 ? `overwegend plat (${pct} % plat, ${100 - pct} % schuin)`
          : pct > 40 ? `gemengd (${pct} % plat, ${100 - pct} % schuin)`
            : pct > 10 ? `overwegend schuin (${100 - pct} % schuin, ${pct} % plat)`
              : 'schuin', d));
  } else if (d.waarde.dak_type) {
    regels.push(regel('Daktype', daktypeNl(d.waarde.dak_type), d));
  }

  const blokken = [{
    soort: 'kenmerken',
    kop: isComplex ? 'Het dak van het complex' : 'Het dak',
    regels,
  }];

  /* WAT NAAR DE TECHNISCHE BIJLAGE GAAT. Vandaag één blok: de rekenstap die de
     jaaropbrengst herleidt. Zie de toelichting bij die verhuizing, verderop in
     deze functie. De lijst blijft leeg op elke route die geen opbrengst-
     indicatie oplevert — dan is er niets te verantwoorden en krijgt de module
     geen bijlagedeel. */
  const bijlageBlokken = [];

  /* ONDERLINGE TOETS: past het gebouw op dit grondvlak?
     Gemeten geval: een woning van 198 m² met 2 bouwlagen kreeg een grondvlak
     van 8,2 m² en dus een dak van 8,2 m² — 1,0 kWp, 995 kWh. Het verblijfsobject
     hing aan het verkeerde van twee naast elkaar liggende BAG-panden. Dat is de
     GEVAARLIJKSTE richting: de klant leest "mijn dak is 8 m², zon heeft geen
     zin" en belt nooit meer. De engine had 198, 2 en 8,2 in dezelfde module
     staan en merkte niets. */
  const vbOpp = f.verblijfsobject?.waarde?.oppervlakte_m2;
  const grond = d.waarde.opp_grondvlak_m2;
  /* HET AANTAL BOUWLAGEN IS VAAK ONBEKEND. De 3DBAG geeft `b3_bouwlagen`
     alleen tot vijf verdiepingen; daarboven is het null. Wie dan met één laag
     rekent, verklaart elk kantoorgebouw tot tegenstrijdig: Utrechtseweg 310 is
     1.741 m² op 788 m² grondvlak — gewoon ruim twee lagen — en viel bij de
     eerste versie van deze controle om.

     Zonder opgaaf leiden wij de lagen af uit de hoogte boven maaiveld, met een
     ruime 3 m per laag. De controle moet een ECHTE tegenspraak vinden, niet
     een onbekende waarde bestraffen. */
  const lagenOpgaaf = d.waarde.bouwlagen;
  const lagenUitHoogte = d.waarde.hoogte_boven_maaiveld_m > 0
    ? Math.max(1, Math.floor(d.waarde.hoogte_boven_maaiveld_m / 3))
    : null;
  const lagen = Math.max(lagenOpgaaf || 0, lagenUitHoogte || 0, 1);
  if (vbOpp > 0 && grond > 0 && vbOpp > grond * lagen * 1.3) {
    blokken.push({
      soort: 'voorbehoud', kop: 'Deze gegevens spreken elkaar tegen',
      tekst:
        `Volgens de Basisregistratie is dit object ${getal(vbOpp)} m² groot, terwijl het pand ` +
        `waaraan het hangt een grondvlak van ${getal(grond, 1)} m² heeft` +
        (lagen ? ` over ${getal(lagen)} bouwlagen` : '') + '. Dat kan niet allebei kloppen; ' +
        'meestal betekent het dat het adres aan een van twee aangrenzende panden is gekoppeld. ' +
        'Wij laten het dakoppervlak hier daarom voor wat het is in plaats van er een opbrengst ' +
        'op te baseren — een te klein dak is net zo misleidend als een te groot.',
    });
    blokken.push({ soort: 'credit', tekst: RECHTEN.drie_d_bag.credit_print });
    return {
      naam: NAAM, sleutel: 'dak', status: MODULESTATUS.GEREED, blokken, bronnen: [d.bron],
      zon: weigerDak(zon,
        'de oppervlakte van het object en het grondvlak van het pand spreken elkaar tegen; '
        + 'meestal is het adres aan een van twee aangrenzende panden gekoppeld'),
    };
  }

  /* De bron geeft zelf een kwaliteitsoordeel. Dat verzwijgen en de getallen
     wel afdrukken, is de lezer een zekerheid geven die de bron niet heeft. */
  if (d.waarde.kwaliteit_ok === false || d.waarde.nodata_hoogte) {
    blokken.push({
      soort: 'voorbehoud', kop: 'Het 3D-model is hier minder zeker van zichzelf',
      tekst:
        (d.waarde.kwaliteit_ok === false
          ? 'Het landelijke 3D-model markeert de reconstructie van dit pand als van mindere ' +
            'kwaliteit. '
          : '') +
        (d.waarde.nodata_hoogte
          ? 'Voor (een deel van) dit pand ontbrak hoogtemeting in het landelijke hoogtebestand. '
          : '') +
        'De oppervlakken hierboven kunnen daardoor afwijken van de werkelijkheid. Wij noemen ze ' +
        'omdat ze de beste beschikbare schatting zijn, en wij noemen dit voorbehoud omdat u ' +
        'anders een zekerheid zou lezen die er niet is.',
    });
  }

  /* De opbrengstindicatie. Van oppervlak naar kWh zijn twee stappen die beide
     een aanname zijn, en beide staan in de tekst: hoeveel kWp op een vierkante
     meter past, en hoeveel kWh een kWp levert. Zonder die twee is het getal
     niet navolgbaar. */
  /* HET MODEL ZEGT ZELF DAT HET DIT DAK NIET KENT. `b3_extrusie =
     'lod11_fallback'` betekent dat er geen dakvlak is gemodelleerd maar een
     doosdeksel op het grondvlak is gelegd; `b3_opp_dak_plat` is dan per
     definitie gelijk aan het grondvlak. Dat als "Plat dakdeel" afdrukken met
     herkomst VASTGESTELD_FEIT is onjuist — het is een invulling, geen meting. */
  if (d.waarde.doosdeksel) {
    /* De oppervlakken zelf gaan WEG. Bij een doosdeksel is `opp_dak_plat`
       gelijk aan het grondvlak — een aanname, geen meting — en hem als
       "Plat dakdeel" met herkomst VASTGESTELD_FEIT afdrukken is precies de
       fout die deze tak moet voorkomen. Op het gemeten kaspand ging het om
       60.952 m². */
    blokken.length = 0;
    blokken.push({
      soort: 'voorbehoud', kop: 'Van dit dak bestaat geen gemodelleerde vorm',
      tekst:
        'Het landelijke 3D-model heeft voor dit pand geen dakvlak kunnen afleiden en heeft in ' +
        'plaats daarvan het grondvlak als plat dak aangenomen. Wij nemen dat niet over: een ' +
        'aangenomen dak is geen gemeten dak, en een opbrengst die erop gebaseerd is zou net zo ' +
        'aangenomen zijn. Een opname op locatie levert hier binnen een uur het echte antwoord.',
    });
    blokken.push({ soort: 'credit', tekst: RECHTEN.drie_d_bag.credit_print });
    return {
      naam: NAAM, sleutel: 'dak', status: MODULESTATUS.GEREED, blokken, bronnen: [d.bron],
      zon: weigerDak(zon,
        'het 3D-model heeft voor dit pand geen dakvlak kunnen afleiden en heeft het grondvlak '
        + 'als plat dak aangenomen; een aangenomen dak is geen gemeten dak',
        { oppervlak: false }),
    };
  }

  /* Een kas is geen draagvlak voor panelen — en de glasdakvlag alleen vangt
     hem niet: er bestaan panden met `b3_kas_warenhuis = true` én
     `b3_is_glas_dak = false`. Op een daarvan zou dit 7.680 kWp hebben
     opgeleverd. */
  if (d.waarde.kas) {
    blokken.push({
      soort: 'voorbehoud', kop: 'Dit is een kas of warenhuis',
      tekst:
        'Het 3D-model merkt dit pand aan als kas of warenhuis. Daarop leggen wij geen panelen, ' +
        'en een opbrengstindicatie zou dus een oplossing suggereren die niet bestaat. Voor ' +
        'glastuinbouw is het gesprek een ander: warmte, belichting, WKK en de ' +
        'teruglevercapaciteit van de aansluiting.',
    });
    blokken.push({ soort: 'credit', tekst: RECHTEN.drie_d_bag.credit_print });
    return {
      naam: NAAM, sleutel: 'dak', status: MODULESTATUS.GEREED, blokken, bronnen: [d.bron],
      zon: weigerDak(zon, 'het 3D-model merkt dit pand aan als kas of warenhuis; daarop leggen wij geen panelen'),
    };
  }

  /* Een glasdak is geen draagvlak voor panelen. Het 3D-model markeert het zelf,
     en dan is een opbrengstindicatie niet behoedzaam maar onjuist. */
  if (d.waarde.glasdak) {
    blokken.push({
      soort: 'voorbehoud', kop: 'Dit is een glasdak',
      tekst:
        'Het 3D-model merkt dit dak aan als glasdak. Daarop leggen wij geen panelen, en een ' +
        'opbrengstindicatie zou hier dus een oplossing suggereren die niet bestaat. Een glasdak ' +
        'kan wel aanleiding zijn voor een ander gesprek: over koellast, zonwering en de ' +
        'piekvraag die daaruit volgt.',
    });
    blokken.push({ soort: 'credit', tekst: RECHTEN.drie_d_bag.credit_print });
    return {
      naam: NAAM, sleutel: 'dak', status: MODULESTATUS.GEREED, blokken,
      bronnen: [d.bron],
      zon: weigerDak(zon, 'het 3D-model merkt dit dak aan als glasdak; daarop leggen wij geen panelen'),
    };
  }

  const o = f.opbrengst;
  if (o?.status === STATUS.GEMETEN && opp != null && opp > 0) {
    /* ALLE GETALLEN KOMEN UIT `zon` — de aanroep van de kern staat boven, bij
       de dakoppervlakken. De bezettingsfactor, de moduledichtheid, de
       halvering van het schuine deel, de afwaardering van het tweede schild en
       de plausibiliteitsgrenzen stonden hier alle vijf als eigen constante, en
       alle vijf stonden ze ook ergens anders. */
    const bandbreedte = zon.bandbreedte;
    const onhoudbaar = zon.status === ZONSTATUS.ONHOUDBAAR;

    if (onhoudbaar) {
      blokken.push({
        soort: 'voorbehoud', kop: 'Geen opbrengstindicatie',
        tekst:
          'De gegevens die wij voor dit dak ophaalden, leveren een uitkomst op die buiten elke ' +
          'realistische grens valt. Dat wijst op een fout in de brongegevens en niet op een ' +
          'bijzonder dak. Wij drukken dan liever niets af dan een getal waar u op zou kunnen ' +
          'rekenen. Een opname op locatie geeft hier uitsluitsel.',
      });
      blokken.push({ soort: 'credit', tekst: RECHTEN.drie_d_bag.credit_print });
      return {
        naam: NAAM, sleutel: 'dak', status: MODULESTATUS.GEREED, blokken,
        bronnen: [d.bron],
        zon,
      };
    }

    /* ==========================================================================
       DE HERLEIDING GAAT NAAR DE TECHNISCHE BIJLAGE — §8, "Berekenings-
       verantwoording"
       --------------------------------------------------------------------------
       §8 noemt zes soorten inhoud die naar de technische bijlage MAG, en
       "Berekeningsverantwoording" is er een van. Deze rekenstap IS dat: zes
       stappen van oppervlak naar jaaropbrengst, elk met zijn bron en zijn
       aanname erbij. Gemeten op de voorbeeldenset van 5 december 2026 is zij
       117 tot 166 mm in elf van de twintig documenten — het grootste enkele
       blok van de dakmodule.

       WAT ER IN DE KERN BLIJFT, EN DAT IS GEMETEN EN NIET AANGENOMEN. De drie
       uitkomsten van deze reeks staan alle drie op het kerncijferblok van blad
       1, mét hun herkomst en hun aanname in het sublabel — gemeten op
       voorbeeld 05: "800 m² Dakoppervlak · 3DBAG, landelijk hoogtebestand",
       "91,9 kWp Indicatief vermogen · 60 % bruikbaar, 0,21 kWp/m² — aanname,
       ondergrens", "86,2 MWh/jaar Indicatieve opbrengst · PVGIS-SARAH3,
       meetjaren 2005–2023". Hetzelfde blad draagt het voorbehoud "Wat deze
       rapportage zegt" met de bandbreedte erin. In de kern verdwijnt dus geen
       uitkomst, geen bron en geen aanname; wat verhuist is de HERLEIDING.

       DE KERN HOUDT HET SPOOR. Het voorbehoud hieronder noemt waar de
       stap-voor-stap herleiding staat. Zonder die regel is de verantwoording
       uit het kerndocument niet terug te vinden, en §28 vraagt dat de bijlage
       AFZONDERLIJK beschikbaar is — dan moet de kern zeggen dat zij bestaat.

       DE CREDITS BLIJVEN STAAN. `m.bronnen` draagt 3DBAG én het stralingsmodel
       (zie de terugkeer onderaan deze functie), en de licentiepoort leest die
       lijst; de 3DBAG-credit staat bovendien als eigen blok in de kern. Dat is
       gemeten: `ontleed()` in licentiepoort.mjs loopt over `m.blokken` en
       NIET over `m.bijlage.blokken`, dus een bron die uitsluitend in een
       rekenstap stond zou met deze verhuizing uit de creditlijst vallen. */
    bijlageBlokken.push({
      soort: 'rekenstap',
      kop: 'Wat dit dak zou kunnen opwekken',
      stappen: [
        { wat: 'Dakoppervlak uit het 3D-model', getal: `${getal(opp, 1)} m²`, bron: d.bron },
        { wat: `Bruikbaar deel na obstakels en randen (aanname ${Math.round(ZONAANNAMES.bruikbaarDeel.waarde * 100)} %)`, getal: weergave.m2(zon.bruikbaar_m2), bron: 'aanname van Vibe Energy' },
        ...(bandbreedte ? [{
          wat: platA && platA > (schuinA || 0)
            ? 'Waarvan gunstig georiënteerd — het platte deel plus één helling van het schuine deel'
            : 'Waarvan bruikbaar op één dakhelling — een zadeldak heeft twee schilden en die kunnen niet allebei op het zuiden liggen',
          getal: weergave.m2(zon.bruikbaar_onder_m2),
          bron: 'aanname van Vibe Energy',
        }] : []),
        { wat: `Vermogen bij ${getal(ZONAANNAMES.kwpPerM2.waarde, 2)} kWp per m²`, getal: weergave.kwp(vermogenUit(zon)), bron: 'aanname van Vibe Energy' },
        { wat: `Opbrengst bij ${o.waarde.aannames.hellingshoek_graden}° helling, ${o.waarde.aannames.azimut_graden}° azimut (zuid), ${o.waarde.aannames.systeemverlies_procent} % systeemverlies — stralingsmodel ${o.waarde.aannames.modelversie}${o.waarde.aannames.jaren ? `, meetjaren ${o.waarde.aannames.jaren}` : ''}`, getal: `${getal(o.waarde.kwh_per_kwp_per_jaar)}\u00a0kWh per\u00a0kWp per\u00a0jaar`, bron: o.bron },
        {
          wat: bandbreedte ? 'Indicatieve jaaropbrengst — bandbreedte' : 'Indicatieve jaaropbrengst',
          getal: bandbreedte
            ? `${getal(weergave.kwhGetal(opbrengstUit(zon)))} tot ${weergave.kwh(zon.kwh_boven)}`
            : weergave.kwh(opbrengstUit(zon)),
          bron: 'berekend uit de stappen hierboven', nadruk: true,
        },
      ],
      voet:
        'Dit is een indicatie en geen ontwerp. De aannames zijn van Vibe Energy; de bronstappen ' +
        'komen uit een landelijk 3D-model en een Europees stralingsmodel, niet uit een opmeting ' +
        'van dit dak.' +
        (bandbreedte
          ? ' De bandbreedte komt doordat het 3D-model geen oriëntatie van de dakvlakken geeft. ' +
            'De ondergrens telt alleen het gunstig georiënteerde deel; de bovengrens telt het ' +
            `resterende schuine deel mee tegen ${Math.round(ZONAANNAMES.oostWestFactor.waarde * 100)} % van de zuidopbrengst, wat ruwweg een ` +
            'oost-westopstelling is. Welke van de twee geldt, blijkt uit een opname op locatie. ' +
            'Het getal boven deze toelichting is de ONDERGRENS: dat is het getal dat ook op de ' +
            'managementsamenvatting en in de businesscase staat.'
          : ''),
    });
    blokken.push({
      soort: 'voorbehoud',
      kop: 'Wat een dakoppervlak niet zegt',
      tekst:
        'Een dakoppervlak betekent niet dat het dak geschikt is voor zonnepanelen. De ' +
        'dakconstructie moet het gewicht dragen, obstakels en schaduw verkleinen het bruikbare ' +
        'vlak, de dakbedekking heeft een restlevensduur, en de aansluiting moet de teruglevering ' +
        'aankunnen. Die vier punten zijn in deze rapportage NIET onderzocht; een opname op locatie ' +
        'stelt ze vast.\n\n' +
        /* HET SPOOR NAAR DE BIJLAGE. Zie de toelichting bij de verhuizing
           hierboven: de bijlage is een AFZONDERLIJK document (§28), dus de
           kern moet zeggen dat de herleiding bestaat en waar zij staat. */
        'De stap-voor-stap herleiding van deze indicatie — dakoppervlak, bruikbaar deel, ' +
        'vermogen en jaaropbrengst, elk met zijn bron en zijn aanname — staat in de technische ' +
        'bijlage bij deze rapportage, onder "Wat dit dak zou kunnen opwekken".',
    });
  } else if (opp != null) {
    blokken.push({
      soort: 'voorbehoud', kop: 'Geen opbrengstindicatie',
      tekst: `Het dakoppervlak is bekend, maar de opbrengstindicatie is niet opgenomen: ${o?.waarom || 'het stralingsmodel was niet bereikbaar'}. Wij vullen dat niet met een vuistregel.`,
    });
  }

  /* WIE HIEROVER BESLIST.
     `bepaalToerekening()` rekent dit al uit en zet het in `potentieel.besluit`:
     een ondernemer huurt en beslist niet over het dak, een beheerder adviseert
     maar beslist niet. GEMETEN: dat veld werd berekend en door GEEN ENKELE
     module gerenderd. Daardoor was de rapportage voor een huurder van een
     kantoorpand met 23 eenheden LETTERLIJK gelijk aan die voor de eigenaar —
     op het rapportnummer na. Dat is precies het verwijt dat een rapportage
     onvoldoende op de aanvrager is toegesneden, en het was één blok.

     Het blok staat hier en niet in de vervolgstappen: de lezer moet het zien
     bij het getal waar het over gaat, niet drie bladen verderop. */
  const besluit = f?.toerekening?.potentieel?.besluit;
  if (besluit?.nodig && besluit.stap) {
    blokken.push({
      soort: 'voorbehoud',
      kop: besluit.beschikt_over_dak === false
        ? 'Dit potentieel is niet van u om over te beslissen'
        : 'Hier hoort een besluit bij',
      tekst: besluit.stap,
    });
  }

  /* DE VERPLICHTE 3DBAG-CREDIT. De CC BY 4.0-voorwaarden van de 3DBAG eisen
     deze regel letterlijk, en in gedrukte media de uitgebreide variant met een
     verwijzing naar 3dbag.nl. Hij staat daarom in de module die de dakdata
     gebruikt — niet in een colofon dat iemand later kan weglaten. */
  blokken.push({
    soort: 'credit',
    tekst: RECHTEN.drie_d_bag.credit_print,
  });

  return {
    naam: NAAM, sleutel: 'dak', status: MODULESTATUS.GEREED, blokken,
    bronnen: [d.bron, o?.status === STATUS.GEMETEN ? o.bron : null].filter(Boolean),
    /* HET BIJLAGEDEEL, en alleen wanneer er werkelijk iets in staat. Een
       `bijlage: { blokken: [] }` zou `bijlageSecties()` een sectie zonder
       inhoud laten maken: een modulekop met niets eronder. */
    ...(bijlageBlokken.length ? { bijlage: { blokken: bijlageBlokken } } : {}),
    /* ==========================================================================
       HET MACHINELEESBARE VELD — DE REDEN DAT BEVINDING 15 BESTOND
       --------------------------------------------------------------------------
       Deze module droeg haar getallen UITSLUITEND als opgemaakte tekst in een
       rekenstap. Gemeten: de topsleutels waren precies
       ['naam','sleutel','status','blokken','bronnen'] en er was geen enkel
       `kwp`- of `kwh`-veld. Een afnemer KON dus niet lezen en moest herrekenen,
       en wie herrekent erft geen enkele grens van de bron — niet de halvering
       van het schuine deel, niet de afwaardering van het tweede schild, en ook
       niet de weigering van de toerekening.

       `render.mjs` leest uitsluitend `blokken`, `status`, `sleutel`, `bijlage`
       en `bronnen` van een module en loopt niet over onbekende topsleutels;
       gemeten vóór dit veld werd toegevoegd. Dit veld komt dus niet in het
       document terecht.
       ====================================================================== */
    zon,
  };
}

/* --------------------------------------------------------- 4 · netbeheerder */
export function netbeheerderModule(f) {
  const n = f.netbeheerder;
  const NAAM = 'Netbeheerder en transportcapaciteit';
  if (!n || n.status !== STATUS.GEMETEN) {
    return leeg(NAAM, 'netbeheerder', n?.waarom || 'De netbeheerder van dit gebied is niet vastgesteld.',
      [n?.bron].filter(Boolean));
  }
  const w = n.waarde;
  const blokken = [];

  if (w.zekerheid === 'EENDUIDIG') {
    blokken.push({
      soort: 'kenmerken', kop: 'Uw netbeheerder',
      regels: [regel('Netbeheerder elektriciteit', w.netbeheerder, n)],
    });
  } else {
    /* VERDEELD of OVERWEGEND: beide noemen en GEEN keuze maken. Dat staat in de
       fase-1-specificatie als de lege staat van deze module, en het is de
       enige eerlijke uitkomst — een aansluiting hangt aan een adres, niet aan
       een gemeente. */
    /* MET DE AANDELEN ERBIJ. Eerder stond hier één naam onder het label
       "Netbeheerders in deze gemeente" — een meervoud met één waarde — pal
       naast de zin "wij kiezen er geen voor". Dat las als een keuze, en op
       twee gecontroleerde adressen was het ook nog de verkeerde. */
    const verdeling = (w.verdeling || []).filter((v) => v.label);
    const regels = verdeling.length
      ? verdeling.map((v, i) => regel(
        i === 0 ? 'Netbeheerders in deze gemeente' : '',
        `${v.label} — ${getal(v.aandeel, 1)} % van het gemeentegebied`, n))
      : [regel('Netbeheerders in deze gemeente',
        [...new Set([w.netbeheerder, ...(w.alternatieven || []).map((a) => a.label || a)])].filter(Boolean).join(' of '), n)];
    blokken.push({ soort: 'kenmerken', kop: 'Uw netbeheerder', regels });
    blokken.push({
      soort: 'voorbehoud', kop: 'Waarom hier meer dan één netbeheerder staat',
      tekst:
        'Deze gemeente wordt door meer dan één netbeheerder bediend. De percentages hierboven zijn ' +
        'het aandeel van het gemeenteOPPERVLAK, niet de kans dat u bij die beheerder zit: welke ' +
        'van hen uw aansluiting beheert, hangt af van uw adres. Wij kiezen er daarom geen voor. ' +
        'Op uw energierekening of via het landelijke aansluitingenregister staat het exact.',
      verwijzing: { naam: 'Wie is mijn netbeheerder?', url: 'https://www.mijnaansluiting.nl/' },
    });
  }

  /* NETCONGESTIE, nu met de gemeten capaciteitskaart.
     Tot deze ronde stond de kaart op WACHT_OP_LICENTIE en droeg dit blok een
     excuusalinea. De directie heeft de kaart vrijgegeven en de rechten per
     gebruiksvorm zijn bij de bron gemeten: klantrapport mag, een openbare
     pagina niet. `rapportblok()` levert de gemeten status als tabellen; het
     voorbehoud eronder blijft staan, want dat gaat over iets anders.

     DE EXCUUSALINEA VALT VANZELF WEG: hij hangt aan `status === GEWEIGERD`,
     en die status komt er niet meer uit. Er hoefde dus niets wég, alleen
     iets bíj — precies zoals de naadbeschrijving van de capaciteitslaag
     voorspelde. */
  const c = f.congestie;
  blokken.push(...congestieBlokken(c));
  blokken.push({
    soort: 'voorbehoud', kop: 'Transportcapaciteit in dit gebied',
    tekst:
      (c?.status === STATUS.GEWEIGERD
        ? 'De landelijke congestiekaart is in deze rapportage niet verwerkt: wij hebben voor het ' +
          'gebruik ervan in een klantrapport nog geen schriftelijke bevestiging van de ' +
          'rechthebbende. Liever geen cijfer dan een cijfer dat wij niet mogen gebruiken.\n\n'
        : '') +
      'En los daarvan geldt iets wat vaak verkeerd wordt gelezen: dat een gebied als congestiegebied ' +
      'is aangewezen, betekent NIET dat uw aansluiting geen transportcapaciteit heeft. Congestie ' +
      'geldt voor een netvlak en een richting — afname of teruglevering — en bestaande ' +
      'aansluitingen behouden hun contractvermogen. Omgekeerd betekent een gebied zonder ' +
      'congestiemelding niet dat een verzwaring zonder meer mogelijk is. Alleen een ' +
      'capaciteitstoets van uw netbeheerder op uw EAN geeft daar antwoord op.',
    verwijzing: c?.verwijzing || null,
  });

  return {
    naam: NAAM, sleutel: 'netbeheerder', status: MODULESTATUS.GEREED, blokken,
    /* ==========================================================================
       DE STAND, MACHINELEESBAAR — voor het CRM en niet voor de lezer
       --------------------------------------------------------------------------
       WAAROM DIT VELD ERBIJ IS. `api/rapport/leadmapping.js` bouwt de
       leadsignalen uit het RAPPORT en niet uit de feiten; dat is met opzet, want
       de lead mag nooit iets dragen dat niet ook in het document staat. Maar het
       rapport droeg de congestiestand alleen als PROZA in tabellen en
       voorbehouden, en daar kan geen signaal op rusten zonder op kopteksten te
       grepen.

       Gemeten gevolg: een lead uit een reis vanaf /netcongestie droeg zes
       signalen en geen enkele over congestie — terwijl dat de aanleiding van de
       aanvraag was en de verkoper er als eerste naar vraagt.

       DIT VELD DRAAGT GEEN CIJFER. Alleen de kleur per richting, zoals de bron
       die geeft. Een MW-getal hoort in het document, waar de bronvermelding en
       de meetdatum erbij staan; in een CRM-veld reist het zonder context mee en
       wordt het een uitspraak over de aansluiting (§11).

       `null` betekent NIET GEMETEN en nooit "geen beperking". Dat onderscheid is
       in dit onderwerp het verschil tussen een voorbehoud en een verkeerde
       investering. */
    /* DE AFLEIDING STAAT IN `capaciteit/index.mjs`, en niet hier.
       Drie lagen hebben haar nodig — deze module, de managementsamenvatting en
       de portefeuille-intelligence — en de regel die zij afdwingt (§13: de twee
       netvlakken blijven apart) is te duur om drie keer na te bouwen. */
    congestie: machineleesbareStand(c),
    /* DE CAPACITEITSKAART HOORT IN DE BRONNENLIJST zodra zij iets levert.
       Haar recht draagt een creditplicht ("Capaciteitskaart elektriciteitsnet,
       Netbeheer Nederland") en de voorwaarde dat de meetdatum en de
       vernieuwingsdatum erbij staan. Een bron die het blad vult maar niet in
       de lijst staat, komt langs licentiepoort L1 zonder dat haar voorwaarden
       worden getoetst — hetzelfde gat als bij CBS Gebiedsindelingen in de
       vorige ronde. Alleen noemen als er werkelijk iets is gemeten. */
    bronnen: [
      n.bron,
      c?.status === STATUS.GEMETEN ? c.bron : null,
    ].filter(Boolean),
  };
}

/* --------------------------------------------------------- 5 · praktijkcases */
export function praktijkcases(f) {
  const p = f.projecten;
  const NAAM = 'Wat wij in de buurt hebben opgeleverd';
  if (!p || p.status !== STATUS.GEMETEN) {
    return leeg(NAAM, 'praktijkcases',
      p?.waarom || 'Vibe Energy heeft in dit gebied nog geen opgeleverd project om te laten zien. ' +
      'Wij voeren hier geen project uit een andere regio op als lokale ervaring.',
      [p?.bron].filter(Boolean));
  }
  const lijst = p.waarde.projecten.slice(0, 4);
  return {
    naam: NAAM, sleutel: 'praktijkcases', status: MODULESTATUS.GEREED,
    blokken: [{
      soort: 'cases',
      kop: p.waarde.niveau === 'gemeente' ? 'Opgeleverd in deze gemeente' : 'Opgeleverd in deze provincie',
      toelichting: p.voorbehoud || null,
      cases: lijst.map((c) => ({
        titel: c.titel, plaats: c.plaats, sector: c.sector || null,
        opgeleverd: kleineMaand(c.opgeleverd) || null,
        assets: (c.assetlijst || '').split('|').map((s) => s.trim()).filter(Boolean).slice(0, 4),
        route: c.route ? `https://www.vibeenergy.nl/${c.route}` : null,
      })),
    }],
    bronnen: [p.bron],
  };
}

/* -------------------------------------------------------- 6 · vervolgstappen
   Vast, en met opzet zonder belofte die wij niet kunnen nakomen. Elke stap
   zegt wie hem zet en wat hij oplevert. */
/**
 * DE ROADMAP — waar deze rapportage staat in een traject van vijf stappen.
 *
 * Een stappenlijst zegt WAT er moet gebeuren; die staat er al. Wat zij niet
 * laat zien is WAAR DE LEZER NU IS. Een rapportage die eindigt met acht
 * puntjes leest als werk; dezelfde acht puntjes met één gemarkeerde fase
 * ervoor lezen als voortgang.
 *
 * EERLIJKHEID BOVEN OPTIMISME. Alleen stap 1 staat op `gereed` — die is
 * werkelijk af, u houdt hem in handen. Stap 2 `loopt`, want daar ligt de bal
 * bij de lezer. De rest is `gepland` en krijgt geen datum: een datum die
 * nergens op rust, is een belofte.
 *
 * GEEN DOORLOOPTIJDEN. Er staat niet 'binnen twee weken'. Hoe lang een opname
 * duurt, hangt af van de agenda van twee partijen, en dat is in deze
 * rapportage niet vast te stellen.
 */
function roadmapBlok(ctx) {
  const collectief = ctx?.collectief === true;
  const gebied = ctx?.entiteit === 'gebied' || ctx?.entiteit === 'portefeuille';

  const fasen = [
    {
      label: 'Deze rapportage', status: 'gereed',
      toelichting: gebied
        ? 'Opgemaakt uit openbare registers, zonder dat u gegevens hoefde aan te leveren.'
        : 'Uw pand opgezocht, het dak gemeten, de netbeheerder vastgesteld. Zonder dat u iets hoefde aan te leveren.',
    },
    {
      label: gebied ? 'De panden aanwijzen' : 'Uw verbruik',
      status: 'loopt',
      toelichting: gebied
        ? 'U kiest de adressen waarover u verder wilt. Daarop doen wij de meting per pand.'
        : 'Een jaarnota, en bij voorkeur kwartierdata. Zonder verbruik in de tijd bestaat er geen terugverdientijd.',
    },
    {
      label: 'De doorrekening', status: 'gepland',
      toelichting: 'Dezelfde rapportage, maar dan met bedragen: investering, besparing en terugverdientijd per oplossing.',
    },
    {
      label: 'Opname op locatie', status: 'gepland',
      toelichting: 'Dakconstructie, obstakels, schaduw en de meterkast zijn op afstand niet vast te stellen. Deze opname is kosteloos.',
    },
    {
      label: collectief ? 'Het besluit van de eigenaren' : 'Het voorstel',
      status: 'gepland',
      toelichting: collectief
        ? 'Bij een gezamenlijk object is de laatste stap bestuurlijk en niet technisch: een besluit van de eigenaren.'
        : 'Een voorstel met een vaste prijs, een planning en wat er van u verwacht wordt.',
    },
  ];

  let svg;
  try {
    svg = tijdlijn({ titel: 'Waar u nu staat', fasen });
  } catch {
    /* Past de tijdlijn niet op de kolombreedte, dan slaan wij hem over. Een
       rapportage zonder grafiek is minder; een rapportage met een stukgelopen
       grafiek is kapot. */
    return null;
  }
  if (!svg) return null;
  return { soort: 'grafiek', svg, hoogteMm: hoogteUitSvg(svg) };
}

export function vervolgstappen(f, ctx) {
  const stappen = [];
  const a = f.adres;

  /* Alleen vragen om een adres als er ÉÉN GEVRAAGD IS. Bij een
     gebiedsrapportage is er nooit een adres opgegeven, en dan opende het
     rapport met "Wij hebben dit adres niet eenduidig kunnen vaststellen" — de
     interne faalmodus van de engine, als eerste actiepunt op een klantblad. */
  if (ctx?.vastgoedtype !== 'gebied' && a?.status !== STATUS.GEMETEN) {
    stappen.push({
      wie: 'u', wat: 'Het adres bevestigen',
      waarom: 'Wij hebben dit adres niet eenduidig kunnen vaststellen. Zonder een vastgesteld adres blijven de gebouwgegevens leeg.',
    });
  }
  const isWoning = ctx?.vastgoedtype === 'appartement';
  stappen.push({
    wie: 'u',
    wat: isWoning ? 'Een recente jaarafrekening aanleveren' : 'Een recente jaarnota of kwartierdata aanleveren',
    waarom:
      'Deze rapportage is opgesteld zonder uw verbruiksgegevens — dat is met opzet, zodat u geen ' +
      'gegevens hoeft aan te leveren voordat u iets terugkrijgt. Maar zonder verbruik is er geen ' +
      'terugverdientijd en geen dimensionering. Met een jaarafrekening kunnen wij de eerste ' +
      'doorrekening maken.',
  });
  if (isWoning) {
    /* Een bewoner van 46 m² vraagt geen capaciteitstoets aan en heeft geen
       kwartierdata. De stappen die daarna volgden waren voor een
       grootverbruiker geschreven en lazen voor deze lezer als onzin. */
    stappen.push({
      wie: 'u', wat: 'Uw vereniging of verhuurder benaderen',
      waarom:
        'Het dak, de aansluiting en de meterkast van het gebouw zijn van de vereniging van ' +
        'eigenaars of de verhuurder. Zij beslissen; u kunt het op de agenda zetten.',
    });
    stappen.push({
      wie: 'Vibe Energy', wat: 'De rapportage op complexniveau opmaken',
      waarom:
        'Zodra wij weten om welk complex het gaat, maken wij kosteloos de rapportage met het ' +
        'volledige dak en het besluittraject erbij. Die kunt u meenemen naar de vergadering.',
    });
    return {
      naam: 'Vervolgstappen', sleutel: 'vervolgstappen', status: MODULESTATUS.GEREED,
      blokken: [{ soort: 'stappen', kop: 'Wat er nu nodig is', stappen }],
      bronnen: [],
    };
  }
  if (ctx?.vastgoedtype === 'complex') {
    stappen.push({
      wie: 'u', wat: 'Nagaan wie over het dak en de aansluiting beschikt',
      waarom:
        'Bij een appartementencomplex is dat meestal de vereniging van eigenaars of de verhuurder, ' +
        'en een investering vraagt een besluit van de vergadering. Dat traject duurt langer dan de ' +
        'techniek en bepaalt daarom de planning.',
    });
  }
  stappen.push({
    wie: 'Vibe Energy', wat: 'Een capaciteitstoets bij uw netbeheerder voorbereiden',
    waarom: 'Alleen uw netbeheerder kan op uw EAN zeggen wat er aan transportvermogen beschikbaar is. Wij stellen de aanvraag op.',
  });
  stappen.push({
    wie: 'Vibe Energy', wat: 'Een opname op locatie inplannen',
    waarom: 'Dakconstructie, obstakels, schaduw, meterkast en kabeltracé zijn op afstand niet vast te stellen. Die opname maakt van een indicatie een ontwerp.',
  });

  /* DE ROADMAP BOVEN DE STAPPEN. Eerst waar u staat, dan wat u moet doen.
     Andersom leest de lijst als werk zonder richting. */
  const roadmap = roadmapBlok(ctx);
  return {
    naam: 'Vervolgstappen', sleutel: 'vervolgstappen', status: MODULESTATUS.GEREED,
    blokken: [
      ...(roadmap ? [roadmap] : []),
      { soort: 'stappen', kop: 'Wat er nu nodig is', stappen },
    ],
    bronnen: [],
  };
}

/* ============================================================================
   DE OPPORTUNITY MATRIX ALS FIGUUR — §29
   ----------------------------------------------------------------------------
   `kansenMatrix()` in design/grafiek.mjs was volledig gebouwd en volledig
   getoetst, en had buiten zijn eigen toets NUL aanroepers. De matrix verscheen
   in het document dus uitsluitend als tabel, terwijl §29 de Opportunity Matrix
   bij de onderdelen noemt die visueel overtuigender moeten worden — naast
   'Grafieken' en 'Visuele hiërarchie'.

   DE FIGUUR IS NIET OPNIEUW GEBOUWD. §7 verbiedt een tweede
   rendercomponent; hier staat alleen de AANROEP en de AFBEELDING van de assen
   op de negen cellen. Dat laatste was het werkelijk ontbrekende stuk:
   `kansenMatrix()` vraagt `impact` en `haalbaarheid` op drie niveaus, en
   `kansen/assen.mjs` levert acht assen met elk hun eigen waarden.

   WAAROM DEZE WIKKEL IN DIT BESTAND STAAT. De figuur hoort bij de MODULE en
   niet bij de renderer: `render.mjs` leest `blokken` en kent het kansendomein
   niet, en een afbeelding van COMMERCIEEL op 'impact' daar neerzetten zou de
   renderer domeinkennis geven die hij niet hoort te hebben. Deze registratie
   is de enige plek waar een module wordt samengesteld, en `roadmapBlok()`
   hierboven doet voor de vervolgstappenmodule precies hetzelfde.

   GEEN SAMENGESTELDE SCORE. assen.mjs zegt met zoveel woorden: "Een getal dat
   acht assen samenvat, maakt precies het verschil onzichtbaar waarvoor de
   assen zijn gemaakt." De twee tabellen hieronder zijn daarom een REDUCTIE van
   één as naar drie niveaus, en niet een gemiddelde over assen. `impact` komt
   van COMMERCIEEL ("is er een reden om hierover een gesprek te voeren?") en
   `haalbaarheid` van TECHNISCH ("kan het hier, bouwkundig en elektrisch?") —
   de twee vragen die de assen van de figuur stellen.

   ONBEKEND VALT LAAG EN NOOIT MIDDEN. grafiek.mjs stelt die regel zelf:
   "Een kans in de verkeerde cel is een verkeerd advies: rechtsboven betekent
   'nu doen'. Dus geen terugval op een middenwaarde." Een oplossing waarvan de
   techniek niet is vastgesteld, hoort niet naast een oplossing waarvan zij is
   aangetoond.

   `witteLijst()` EN GEEN OBJECTLITERAAL: `TABEL['constructor']` geeft op een
   literaal een FUNCTIE, en die is waarheidswaar. Een as met zo'n waarde zou
   dan stil een niveau krijgen in plaats van te knallen.
   ========================================================================== */
export const IMPACT_VAN_COMMERCIEEL = witteLijst({
  [COMMERCIEEL.AANGETOOND]: 'hoog',   // een gemeten gegeven wijst deze oplossing aan
  [COMMERCIEEL.PLAUSIBEL]: 'midden',  // een uitlegbare keten van signalen
  [COMMERCIEEL.AFHANKELIJK]: 'laag',  // de regel is bekend, het gegeven niet
  [COMMERCIEEL.GEEN]: 'laag',         // aantoonbaar geen aanleiding
  [COMMERCIEEL.ONBEKEND]: 'laag',     // wij weten het niet en zeggen dat
});

export const HAALBAARHEID_VAN_TECHNISCH = witteLijst({
  [TECHNISCH.AANGETOOND]: 'hoog',
  [TECHNISCH.WAARSCHIJNLIJK]: 'midden',
  [TECHNISCH.BELEMMERD]: 'laag',      // een gemeten gegeven staat het in de weg
  [TECHNISCH.ONMOGELIJK]: 'laag',
  [TECHNISCH.ONBEKEND]: 'laag',
});

/* De klassen die het KERNRAPPORT behandelt — dezelfde drie als het
   handelingsblok van module-kansen.mjs. ONVOLDOENDE en NIET_RELEVANT staan
   met opzet buiten de figuur: zij zouden samen in de cel linksonder belanden
   en die cel is dan een opsomming van alles waarover het document juist niets
   belooft. Dat ze er niet staan, zégt de voet van de figuur, en de tekstblokken
   eronder noemen ze alle twee bij naam. */
const FIGUURKLASSEN = [KANSKLASSE.CONCREET, KANSKLASSE.KANSRIJK, KANSKLASSE.COLLECTIEF];

/**
 * Het grafiekblok met de Opportunity Matrix, of `null`.
 *
 * @param {object[]} kansen  de kansen uit `kansenModule()`
 * @returns {{soort: 'grafiek', svg: string, hoogteMm: number, voet: string}|null}
 */
export function kansenmatrixFiguur(kansen) {
  const lijst = Array.isArray(kansen) ? kansen : [];
  const inFiguur = lijst.filter((k) => FIGUURKLASSEN.includes(k?.klasse));
  if (!inFiguur.length) return null;

  const cellen = inFiguur.map((k) => {
    const impact = IMPACT_VAN_COMMERCIEEL[k.commercieel];
    const haalbaarheid = HAALBAARHEID_VAN_TECHNISCH[k.technisch];
    /* WERPT EN FILTERT NIET STIL. Een nieuwe waarde op een van de twee assen
       zonder afbeelding hier hoort zichtbaar stuk te gaan; wegfilteren zou een
       kans uit de figuur laten verdwijnen zonder dat er iets rood werd. */
    if (!impact || !haalbaarheid) {
      throw new Error(
        `kansenmatrixFiguur: '${k.naam}' heeft commercieel '${k.commercieel}' en technisch `
        + `'${k.technisch}'; een van die twee heeft geen niveau in IMPACT_VAN_COMMERCIEEL of `
        + 'HAALBAARHEID_VAN_TECHNISCH in modules.mjs',
      );
    }
    return { label: k.naam, impact, haalbaarheid };
  });

  const buiten = lijst.length - inFiguur.length;
  let svg;
  try {
    svg = kansenMatrix({
      titel: 'Waar deze kansen staan',
      cellen,
      asLabels: { x: 'Haalbaar hier', y: 'Commerciële aanleiding' },
    });
  } catch {
    /* Past de figuur niet op de kolombreedte of op een blad, dan slaan wij
       haar over. Dezelfde afweging als bij `roadmapBlok()`: een rapportage
       zonder figuur is minder, een rapportage met een stukgelopen figuur is
       kapot. De tabel eronder draagt dezelfde beoordeling. */
    return null;
  }
  if (!svg) return null;

  return {
    soort: 'grafiek',
    svg,
    hoogteMm: hoogteUitSvg(svg),
    voet:
      'De verticale as is de commerciële aanleiding en de horizontale de technische haalbaarheid; '
      + 'het zijn twee afzonderlijke beoordelingen en geen samengesteld cijfer. Rechtsboven staat '
      + 'wat nu kan. Een oplossing waarvan wij de techniek niet hebben vastgesteld, staat links — '
      + 'dat is geen afwijzing maar een open vraag.'
      + (buiten
        ? ` ${buiten === 1 ? 'Eén oplossing staat' : `${buiten} oplossingen staan`} niet in deze `
          + 'figuur, omdat wij ze aantoonbaar kunnen uitsluiten of er geen enkel gegeven over '
          + 'hebben; zij staan met naam en reden in de blokken hieronder.'
        : ''),
  };
}

/* ============================================================================
   `na:` EN GEEN WIKKELFUNCTIE OM `fn` — WAAROM DAT VERSCHIL ERTOE DOET
   ----------------------------------------------------------------------------
   De eerste versie registreerde de kansenmodule als een WIKKEL:
   `{ sleutel: 'kansen', fn: kansenMetFiguur }`, met die wikkel in dit bestand.
   Dat werkt en het brak de BRONGRAAF, gemeten met scripts/sync/test/graaf.test.mjs:

     moduleBestanden()  leidt het bestand van een module af uit `fn.name` en de
                        importregels van dit bestand. `kansenMetFiguur` staat in
                        geen importregel, dus gold de kansenmodule als LOKAAL.
     moduleFeiten()     leest voor een lokale module alleen haar functieblok in
                        dit bestand. Dat blok leest geen enkel feit.

   Gevolg, letterlijk uit de toetsuitvoer: "de kansenmodule leest 0 feiten" en
   "de kansenmodule leest BAG-feiten en staat niet in de registerlijst". De
   graaf verloor dus de hele keten bron → feit → kansenmodule, en dat is precies
   de keten waarop de drift- en G2-bevindingen rusten.

   `fn.name` IS DAAR GEEN TOEVALLIGE AFHANKELIJKHEID VAN. `moduleBestanden()`
   zegt het zelf: "`MODULES` draagt de functie zelf, dus `fn.name` is de
   werkelijke naam en geen afspraak." Een wikkel die zich `kansenModule` laat
   NOEMEN om die afleiding te misleiden, zou dat contract breken op de enige
   plek waar het meetbaar is.

   DUS: `fn` blijft de geïmporteerde modulefunctie, en wat ERNA gebeurt staat in
   een eigen veld. `stelSamen()` past `na` generiek toe en kent het
   kansendomein niet; de domeinkennis blijft in dit bestand, waar de module
   wordt samengesteld.
   ========================================================================== */
/**
 * De kansenmodule MET de figuur erin.
 *
 * De figuur gaat vóór de eerste tabel staan: eerst het beeld, dan het detail.
 * Andersom leest de tabel als de boodschap en de figuur als een plaatje erna.
 * Is er geen tabel — dan is er niets te doen en draagt het blad alleen
 * voorbehouden — dan komt de figuur vooraan, maar `kansenmatrixFiguur()` geeft
 * in dat geval al `null`.
 *
 * @param {object} m  de uitkomst van `kansenModule()`
 */
export function metKansenmatrix(m) {
  if (!m || m.status !== MODULESTATUS.GEREED) return m;
  const figuur = kansenmatrixFiguur(m.kansen);
  if (!figuur) return m;
  const blokken = [...(m.blokken || [])];
  const voor = blokken.findIndex((b) => b.soort === 'tabel');
  blokken.splice(voor === -1 ? 0 : voor, 0, figuur);
  return { ...m, blokken };
}

/** De moduleregistratie. De sleutel is wat `uit: [...]` uitschakelt. */
/* ============================================================================
   DE MODULEREGISTRATIE
   ----------------------------------------------------------------------------
   De sleutel is wat `uit: [...]` uitschakelt.

   `kern` BEPAALT WAAR EEN MODULE TERECHTKOMT.
   true  → het KERNRAPPORT, wat een beslisser leest
   false → de TECHNISCHE BIJLAGE, wat een adviseur of inkoper nodig heeft

   §28 vraagt een kernrapport van 6 tot 9 bladen voor een bedrijfspand. Met
   alle twaalf modules erin werd het er negentien. Dat is niet op te lossen
   door te schrappen — elke module zegt iets waars — maar wel door te
   SCHEIDEN.

   DE AFWEGING PER MODULE, zodat iemand hem kan betwisten:

     samenvatting    KERN. Dit IS het rapport voor wie één blad leest.
     locatieprofiel  bijlage. Het adres staat op de omslag; BAG-identificaties
                     zijn leidingwerk en geen inhoud.
     gebouwkenmerken bijlage. De drie cijfers die ertoe doen staan al in de
                     samenvatting, met hun herkomst.
     dak             KERN. Het enige gemeten potentieel dat wij hebben.
     kansen          KERN. De reden dat dit document bestaat.
     subsidies       bijlage. Vier bladen bedragen en voorbehouden; de
                     samenvatting noemt de regeling, de bijlage de tabel.
     infrastructuur  KERN. Wat de netbeheerder hier aanbiedt, staat nergens
                     anders en is precies waar een ondernemer op vastloopt.
     wetgeving       bijlage. Vandaag komt geen enkele verplichting op
                     VASTGESTELD; dat hoort in de onderbouwing en niet voorin.
     initiatieven    KERN. Kort, en het verandert wat er mogelijk is.
     netbeheerder    bijlage. De naam staat op de omslag en in de
                     samenvatting; de verdeling is onderbouwing.
     praktijkcases   KERN. Kort, en het is het enige bewijs dat wij dit
                     werkelijk doen.
     vervolgstappen  KERN. Zonder vervolgstap is het geen acquisitiedocument.

   DE VERANTWOORDING BLIJFT IN BEIDE. §28: "Verwijder geen noodzakelijke
   bronvermeldingen of beperkingen uit het kernrapport." Elke bewering in de
   kern draagt daar zijn bron; de bijlage herhaalt ze voor wie alleen die
   leest.
   ========================================================================== */
/* DE VOLGORDE KOMT UIT HET CONTRACT EN NIET UIT DEZE DECLARATIE.
   `ordenNaarVolgorde()` legt deze lijst tegen `MODULEVOLGORDE` in
   contracten.mjs en WERPT bij een sleutel die daar niet staat. Dat is de
   consument die `MODULEVOLGORDE` niet had: zij was een constante die niemand
   las en die daardoor op twaalf van de eenentwintig namen uit elkaar was
   gelopen met déze lijst. De uitkomst is vandaag dezelfde volgorde — het
   contract legt de bestaande rapportage vast en verbouwt haar niet. */
export const MODULES = ordenNaarVolgorde([
  { sleutel: 'samenvatting', fn: samenvattingModule, minimumset: false, kern: true },
  { sleutel: 'locatieprofiel', fn: locatieprofiel, minimumset: true, kern: false },
  { sleutel: 'gebouwkenmerken', fn: gebouwkenmerken, minimumset: false, kern: false, nietBijEntiteit: ['gebied', 'portefeuille'] },
  { sleutel: 'dak', fn: dakEnOpbrengst, minimumset: false, kern: true, nietBijEntiteit: ['gebied', 'portefeuille'] },
  { sleutel: 'portefeuille', fn: portefeuilleModule, minimumset: false, kern: true, alleenBijEntiteit: ['portefeuille'] },
  /* ==========================================================================
     DE LABELVERDELING — G-9630a74b, DE CORPORATIESPECIFIEKE UITKOMST
     --------------------------------------------------------------------------
     Het gat: er was geen corporatiespecifieke invulling, "bijvoorbeeld
     labelverdeling over het bezit als eigen uitkomst". De portefeuillemodule
     draagt wel een labelVERDELING als een van drie verdelingen naast
     vastgoedtype en plaats — één tabel tussen andere tabellen — maar geen
     uitkomst die voor een corporatie iets zegt.

     ALLEEN BIJ ENTITEIT PORTEFEUILLE, want een labelverdeling vraagt meerdere
     panden; bij één pand is zij één label en dat staat al in de
     gebouwkenmerken. De TEKST is corporatiespecifiek zodra het type
     `corporatiebezit` is of de rol `corporatie` — zie `isCorporatie()`.

     KERN EN GEEN BIJLAGE. Voor een corporatie IS dit het kerncijfer; het naar
     de technische bijlage verwijzen zou de enige corporatiespecifieke uitkomst
     uit het kerndocument halen. */
  { sleutel: 'labelverdeling', fn: labelverdelingModule, minimumset: false, kern: true, alleenBijEntiteit: ['portefeuille'] },
  /* Alleen bij een gebied: bij een pand telt deze module de panden van de
     hele gemeente en dat is niet waar de lezer om vroeg. */
  { sleutel: 'gebied', fn: gebiedModule, minimumset: false, kern: true, alleenBijEntiteit: ['gebied'] },
  /* ══ HET TERREINBLAD — ALLEEN BIJ HET VASTGOEDTYPE bedrijventerrein ════════
     `alleenBij` EN NIET `alleenBijEntiteit`, en dat onderscheid is de hele
     reden dat deze module bestaat. VASTGOEDTYPEN geeft `gebied` en
     `bedrijventerrein` beide entiteit `gebied`, dus met een entiteitsfilter
     zou dit blad ook in een gewone gebiedsrapportage belanden — en dan was het
     verschil tussen die twee documenten er nog niet.

     Gemeten op 8 december 2026, vóór deze regel: beide typen gaven een
     IDENTIEKE modulelijst van elf namen. Dat was de grond waarop de vlag
     `bedrijventerreinrapportage` in data/seo/vlaggen.json UIT stond.

     KERN EN GEEN BIJLAGE. Voor wie een terreinrapportage aanvraagt IS dit het
     onderwerp; naar de technische bijlage verwijzen zou het document terugzetten
     tot een gebiedsrapportage met een andere omslag. */
  { sleutel: 'terrein', fn: terreinModule, minimumset: false, kern: true, alleenBij: ['bedrijventerrein'] },
  /* `na: metKansenmatrix` voegt de Opportunity Matrix als figuur toe en laat de
     module zelf ongemoeid. `fn` blijft met opzet de geïmporteerde
     `kansenModule` — zie de toelichting bij `metKansenmatrix()`: een wikkel om
     `fn` maakt deze module in de brongraaf lokaal en laat haar daar nul feiten
     lezen. */
  { sleutel: 'kansen', fn: kansenModule, na: metKansenmatrix, minimumset: false, kern: true },
  { sleutel: 'subsidies', fn: subsidiesModule, minimumset: false, kern: false },
  { sleutel: 'infrastructuur', fn: infrastructuurModule, minimumset: false, kern: true },
  { sleutel: 'wetgeving', fn: wetgevingModule, minimumset: false, kern: false },
  { sleutel: 'initiatieven', fn: initiatievenModule, minimumset: false, kern: true },
  { sleutel: 'netbeheerder', fn: netbeheerderModule, minimumset: true, kern: false },
  { sleutel: 'praktijkcases', fn: praktijkcases, minimumset: false, kern: true },
  { sleutel: 'vervolgstappen', fn: vervolgstappen, minimumset: false, kern: true },
]);
