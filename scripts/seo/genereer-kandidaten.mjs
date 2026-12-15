/* ============================================================================
   VIBE ENERGY — DE pSEO-KANDIDATEN ALS PUBLIEKE PAGINA
   ----------------------------------------------------------------------------
   §1 van de tiende directieopdracht: "Beperk de uitvoering niet tot
   bedrijventerreinen. Neem alle geografische entiteiten, gemeenten, steden,
   dorpen, netbeheerders, energie-initiatieven, sectoren, vastgoedtypen,
   technische oplossingen, commerciële toepassingen en Authority-producten mee."

   ══ ÉÉN RENDERER VOOR ALLE FAMILIES, EN DAT IS EEN MEETBARE KEUZE ═══════════

   `pseo/pagina.mjs` rendert een kandidaat al, maar als DIAGNOSTISCH artefact.
   Gemeten op 7 december 2026 met `publicatiegereed: true` op
   /verplichtingen/label-c-kantoor: canonical GOED, geen noindex, één JSON-LD,
   550 woorden, 8 interne links — maar NUL `data-bron`, GEEN conversieknop, en
   de pilotvlag staat er nog in. Die drie ontbreken niet per ongeluk: die
   module bestaat om een poortuitslag te laten zien, niet om te verkopen.

   Deze module rendert dezelfde kandidaat met `lib/sjabloon.mjs`, dus in de
   huisvorm van de 845 bestaande pagina's, met een bronregel per sectie en een
   conversieblok. En zij doet dat voor ELKE familie met dezelfde code, want de
   kandidaatvorm uit `kandidaten.mjs` is uniform:

     titel · h1 · beschrijving · intentie_primair · rapportagetype
     feiten[] · bronnen[] · waarschuwingen[] · blokken[{sleutel, kop, alineas?, lijst?}]

   Een nieuwe familie in `FAMILIEBOUWERS` heeft hier dus NUL coderegels nodig.
   Dat is wat §2 bedoelt met één centrale integratielaag, en het is ook de
   reden dat dit geen derde renderer naast `genereer-nationaal.mjs` en
   `genereer-terreinen.mjs` is maar de LAATSTE: hierna komt er geen vierde.

   ══ WAT DE BLOKKEN WORDEN ══════════════════════════════════════════════════

   De kandidaat draagt zijn eigen redactionele indeling, en die wordt
   gerespecteerd in plaats van herschikt:

     `samenvatting` → het directe antwoord, met de bronnen eronder
     `feiten`       → een tekstsectie met de gemeten uitspraken
     `grenzen`      → "Wat hier niet staat", uit `waarschuwingen`
     `bronnen`      → vervalt als sectie; de bronregels staan al per sectie

   DE WAARSCHUWINGEN ZIJN GEEN KLEINE LETTERS. Op een verplichtingenpagina
   staan daar de uitzonderingen van de regeling die wij NIET hebben
   vastgesteld, inclusief de terugverdientijdgrens en het ontbreken van
   EP-Online-toegang. Dat hoort zichtbaar op de pagina en niet in een voetnoot:
   een pagina over een wettelijke verplichting die haar eigen grenzen verzwijgt,
   leest als een compliancebeoordeling en is er geen.
   ========================================================================== */
import {
  pagina, opening, directAntwoord, tekstsectie, faqSectie, verwant, conversie,
  esc, bronregel, ic, adresblok,
} from './lib/sjabloon.mjs';
import { href, url } from './lib/paden.mjs';
import { dienst, faq as faqLd } from './lib/schema.mjs';
import { conversieVoor } from './conversie.mjs';
import { leesSelectie } from './kies-kandidaten.mjs';
import { alleKandidaten } from './pseo/kandidaten.mjs';
import { FAMILIEBOUWERS } from './pseo/entiteiten.mjs';
import { volledigeSteekproef } from './pseo/pilot.mjs';
import { interneLinksVoor } from './pseo/publicatiegereed.mjs';

/* De kruimelouder per familie. Een route `verplichtingen/label-c-kantoor`
   heeft geen bestaande hub `verplichtingen`; de thematisch juiste ouder is dan
   de kennisbank, want dat is waar een lezer dit onderwerp zoekt. */
/* De kop van de zustergroep per familie. Een kop die klopt met wat er staat:
   een lezer die op een transportvormpagina staat, zoekt de andere vormen. */
const FAMILIEKOP = Object.freeze({
  netbeheerder: 'Andere netbeheerders',
  transportvorm: 'Andere transportvormen en flexibiliteitsregelingen',
  verplichting: 'Andere wettelijke verplichtingen',
  initiatief: 'Andere energie-initiatieven',
  woonplaats: 'Andere plaatsen',
  vastgoedtype: 'Andere vastgoedtypen',
  subsidieregeling: 'Andere regelingen',
});

/* De weg omhoog per familie: de pagina's die het onderwerp in een breder
   verband zetten. Niet dezelfde voor elke familie, want dan zou het gedeelde
   tekst zijn die de overlap verhoogt zonder de lezer iets te geven. */
const OMHOOG = Object.freeze({
  netbeheerder: [
    { route: 'netcongestie', naam: 'Netcongestie: waar de grens zit' },
    { route: 'kennis/netaansluiting-aanvragen', naam: 'Een netaansluiting aanvragen of verzwaren' },
    { route: 'systeem-energieopslag', naam: 'Batterij en energieopslag' },
  ],
  transportvorm: [
    { route: 'kennis/netaansluiting-aanvragen', naam: 'Een netaansluiting aanvragen of verzwaren' },
    { route: 'systeem-energieopslag', naam: 'Batterij en energieopslag' },
    { route: 'kennis/peak-shaving', naam: 'Peak shaving' },
  ],
  verplichting: [
    { route: 'verduurzaming-bedrijfspanden', naam: 'Verduurzaming van bedrijfspanden' },
    { route: 'systeem-zonnepanelen', naam: 'Zonnepanelen' },
    { route: 'kennis/ems-energiemanagementsysteem', naam: 'Energiemanagementsysteem' },
  ],
  initiatief: [
    { route: 'energy-hubs', naam: 'Energy hubs en collectieve oplossingen' },
    { route: 'netcongestie', naam: 'Netcongestie: waar de grens zit' },
  ],
  subsidieregeling: [
    { route: 'subsidies', naam: 'Alle regelingen' },
    { route: 'kennis/subsidiemechanismen', naam: 'Hoe een subsidieregeling werkt' },
  ],
});

const KRUIMELOUDER = Object.freeze({
  netbeheerder: { naam: 'Netcongestie', route: 'netcongestie' },
  transportvorm: { naam: 'Netcongestie', route: 'netcongestie' },
  verplichting: { naam: 'Kennisbank', route: 'kennis' },
  initiatief: { naam: 'Kennisbank', route: 'kennis' },
  woonplaats: { naam: "Regio's", route: 'regios' },
  vastgoedtype: { naam: 'Sectoren', route: 'sectoren' },
  subsidieregeling: { naam: 'Subsidies', route: 'subsidies' },
  provincie: { naam: "Regio's", route: 'regios' },
  netbeheerder_gemeente: { naam: 'Netcongestie', route: 'netcongestie' },
});

/* De bronregel uit de kandidaatbronnen. `kandidaten.mjs` levert
   `{naam, url, opgehaald, http_status}`; `bronregel()` wil `{naam, url, datum}`.
   Een bron zonder URL valt weg: een bronvermelding die niet na te lopen is, is
   geen bronvermelding. */
function bronnenVan(k) {
  return (k.bronnen || [])
    .filter((b) => b && b.naam && b.url)
    .map((b) => ({ naam: b.naam, url: b.url, datum: b.opgehaald || b.datum_bron || null }))
    .slice(0, 4);
}

function blokVan(k, sleutel) {
  return (k.blokken || []).find((b) => b.sleutel === sleutel) || null;
}

/* Een lijst van gemeten uitspraken wordt een <ul>. De regels dragen vaak een
   em-streepje met de toelichting erachter; die blijft staan, want dat is de
   herkomst van de uitspraak en niet opsmuk. */
function lijstHtml(regels) {
  return `<ul>${(regels || []).map((r) => `<li>${esc(String(r))}</li>`).join('')}</ul>`;
}

export function bouwKandidaten({ motor, schrijf, reg }) {
  const sel = leesSelectie();
  if (!sel) {
    console.log('pSEO-kandidaten: GEEN selectiebestand, dus geen pagina\'s. '
      + 'Draai eerst: node scripts/seo/kies-kandidaten.mjs --schrijf');
    return { geschreven: [], overgeslagen: [] };
  }

  const teDoen = new Set((sel.kandidaten || []).filter((x) => x.staat === 'INDEX').map((x) => x.route));
  if (!teDoen.size) return { geschreven: [], overgeslagen: [] };

  /* De kandidaten worden opnieuw opgebouwd uit de registers; de selectie
     bewaart alleen het BESLUIT en niet de inhoud. Zo kan de inhoud met de
     bronnen meebewegen terwijl het besluit vastligt, en staat er geen tweede
     kopie van dezelfde feiten in data/. */
  const families = Object.keys(FAMILIEBOUWERS);
  const alles = alleKandidaten({ steekproef: volledigeSteekproef(families) });
  const perRoute = new Map(alles.map((k) => [String(k.url || '').replace(/^\//, ''), k]));

  const geschreven = [];
  const overgeslagen = [];

  for (const route of [...teDoen].sort()) {
    if (!motor.isIndex(route)) { overgeslagen.push({ route, waarom: 'geen INDEX-route' }); continue; }
    const k = perRoute.get(route);
    if (!k) { overgeslagen.push({ route, waarom: 'kandidaat niet meer in de registers' }); continue; }

    const bronnen = bronnenVan(k);
    const ouder = KRUIMELOUDER[k.familie] || null;
    const kruimels = ouder && motor.isIndex(ouder.route) ? [ouder] : [];
    const cv = conversieVoor(k) || null;

    const samenvatting = blokVan(k, 'samenvatting');
    const feiten = blokVan(k, 'feiten');
    const grenzen = blokVan(k, 'grenzen');

    /* De korte naam voor koppen en kruimels: de titel zonder merkstaart en
       zonder de dubbele punt met de ondertitel erachter. */
    const kort = String(k.titel || '').replace(/\s*\|\s*Vibe Energy\s*$/, '').split(':')[0].trim();

    const secties = [];

    if (feiten && (feiten.lijst || []).length) {
      secties.push(tekstsectie({
        kop: feiten.kop || 'De gemeten feiten',
        prose: lijstHtml(feiten.lijst),
        bronnen,
      }));
    }

    /* DE INTERNE LINKS KOMEN UIT `interneLinksVoor()` EN WORDEN NIET HIER
       NAGEBOUWD. Die functie kent vijf regels — de productroute, de
       bovenliggende route, de verplichtingsmaatregelen — en `publicatiegereed`
       meet er de ondergrens van 6 op. Een eigen tweede regelset zou daarvan
       gaan afwijken zonder dat iets rood wordt. */
    const links = interneLinksVoor(k) || [];
    const linkItems = (Array.isArray(links) ? links : [])
      .map((l) => (typeof l === 'string' ? { route: l.replace(/^\//, ''), naam: null } : {
        route: String(l.route || l.url || '').replace(/^\//, ''),
        naam: l.naam || l.tekst || null,
      }))
      .filter((l) => l.route && motor.isIndex(l.route));

    if (grenzen && (grenzen.lijst || []).length) {
      secties.push(tekstsectie({
        kop: grenzen.kop || 'Wat hier niet staat',
        prose: lijstHtml(grenzen.lijst),
        bronnen,
      }));
    }

    const verwantGroepen = [];

    /* DE ZUSTERS BINNEN DE FAMILIE, EN DAT IS GEEN OPSMUK MAAR DE OPLOSSING VAN
       EEN GEMETEN GEBREK. Poort 8 (weespagina's) meldde drie transportvormen
       zonder inkomende statische link: /netcongestie noemde er twee met de hand
       en de selectie koos er vijf. Een handgeschreven lijst per batch in een
       inhoudsbestand is precies de structurele afhankelijkheid die §6 van de
       tiende opdracht verbiedt — bij elke nieuwe kandidaat zou een mens dat
       bestand moeten bijwerken.

       Nu haalt elke pagina haar zusters aan. Eén link vanaf de hub maakt
       daarmee de hele familie bereikbaar, en een nieuwe kandidaat is
       automatisch opgenomen zodra de selectie hem kiest. De groep varieert
       ook per pagina — zij noemt de ANDERE leden — en voegt dus
       onderscheidende tekst toe in plaats van gedeelde. */
    /* DE GROEP ROTEERT EN NEEMT NIET DE EERSTE ZES, en dat is op 8 december 2026
       met een gefaalde poort gevonden. `.slice(0, 6)` op een vaste ordening
       betekent dat elke pagina DEZELFDE eerste zes zusters noemt; wie op plek
       zeven of later staat, wordt door niemand genoemd. Poort 8 meldde precies
       dat: /verplichtingen/laadpunten-nieuwbouw,
       /verplichtingen/laadpunten-ingrijpende-renovatie en
       /verplichtingen/rapportage-werkgebonden-personenmobiliteit stonden als
       weespagina in een familie van elf.

       Met een rotatie — ieder noemt de ZES NA ZICHZELF, cyclisch — wordt elk
       lid door zes anderen genoemd, ongeacht de omvang van de familie. Het
       plafond van zes blijft staan: het houdt de groep leesbaar en voorkomt dat
       een familie van elf elf keer dezelfde elf regels deelt, wat de
       overlapmeting van P6 juist zou verslechteren. */
    const familieleden = [...teDoen]
      .map((r) => perRoute.get(r))
      .filter((z) => z && z.familie === k.familie && motor.isIndex(String(z.url || '').replace(/^\//, '')))
      .sort((a, b) => String(a.url).localeCompare(String(b.url)));
    const mijnPlek = familieleden.findIndex((z) => String(z.url || '').replace(/^\//, '') === route);
    const zusters = (mijnPlek < 0 ? [] : Array.from(
      { length: Math.min(6, Math.max(familieleden.length - 1, 0)) },
      (_, i) => familieleden[(mijnPlek + 1 + i) % familieleden.length]
    ))
      .map((z) => ({
        route: String(z.url || '').replace(/^\//, ''),
        naam: String(z.titel || '').replace(/\s*\|\s*Vibe Energy\s*$/, '').split(':')[0].trim(),
      }));
    if (zusters.length) {
      verwantGroepen.push({ kop: FAMILIEKOP[k.familie] || 'Verwante pagina\'s', items: zusters });
    }

    if (linkItems.length) {
      verwantGroepen.push({
        kop: 'Verder over dit onderwerp',
        items: linkItems.map((l) => ({ route: l.route, naam: l.naam || naamUitRoute(l.route) })),
      });
    }

    /* DE WEG OMHOOG, en zij is er met een meting bij gekomen. Gemeten op
       7 december 2026 rendeerde /transportvormen/gto-liander 4 interne
       INDEX-links in <main> tegen de ondergrens van 6 uit
       `INTERNE_LINKS.ondergrens`. Een selectiefilter op
       `interneLinksVoor()` loste dat niet op: die functie geeft routes terug
       die `verwant()` daarna tegen de VASTE NAVIGATIE ontdubbelt, dus haar
       telling is hoger dan wat er rendert.

       Deze groep is geen vulling. Per familie staan hier de twee of drie
       pagina's waar een lezer heen wil die dit onderwerp heeft gelezen en
       breder kijkt, en zij verschillen per familie — een verplichting leidt
       naar de verduurzamingskant, een transportvorm naar de netkant. */
    const omhoog = (OMHOOG[k.familie] || [])
      .filter((o) => motor.isIndex(o.route))
      .filter((o) => !linkItems.some((l) => l.route === o.route));
    if (omhoog.length) {
      verwantGroepen.push({ kop: 'Breder kijken', items: omhoog });
    }

    const vragen = [
      {
        vraag: `Waar komen de gegevens op deze pagina vandaan?`,
        antwoord: bronnen.length
          ? `Uit ${bronnen.map((b) => b.naam).join(', ')}. De bronregel bij elke sectie noemt de `
            + 'bron en de datum waarop wij hem hebben gelezen.'
          : 'Uit de registers van deze repository; de bronregel bij elke sectie noemt welke.',
      },
      {
        vraag: 'Is dit een beoordeling van mijn situatie?',
        antwoord: 'Nee. Deze pagina geeft weer wat de bron zegt. Wat er voor uw pand, aansluiting of '
          + 'organisatie uit volgt, hangt af van gegevens die hier niet staan — daarvoor is de '
          + 'rapportage.',
      },
    ];

    const html = pagina({
      route,
      titel: String(k.titel || kort).slice(0, 70),
      ogTitel: kort,
      beschrijving: String(k.beschrijving || '').slice(0, 158),
      kruimels,
      kruimelLabel: kort,
      /* Leessjabloon voor de geografische productpagina's (netbeheerders,
         transportvormen); verplichtingen houden hun huidige weergave. */
      sjabloon: /^(netbeheerders|transportvormen)\//.test(route) ? 'netbeheer' : null,
      gewijzigd: reg._gegenereerd,
      extraKnopen: [
        dienst(url(route), {
          naam: `Energieadvies — ${kort}`,
          beschrijving: String(k.beschrijving || '').slice(0, 300),
          /* GEEN `gebied`: zie de toelichting bij bouwGemeente() in
             genereer.mjs. Zonder bewezen lokaal werk is `areaServed` een
             bewering die de pagina zelf niet doet. */
          gebied: null,
        }),
        faqLd(url(route), vragen),
      ],
      inhoud: [
        opening({
          kruimels,
          kruimelLabel: kort,
          h1: String(k.h1 || kort),
          lead: esc(String(k.beschrijving || '')),
          naLead: bronnen.length ? bronregel(bronnen) : null,
          acties: cv
            ? [`<a class="ve-btn ve-btn--primair ve-btn--lg" href="${cv.ctaUrl}">${esc(cv.ctaTekst)}${ic('pijl')}</a>`]
            : [],
          adres: /^(netbeheerders|transportvormen)\//.test(route)
            ? adresblok({ route, label: 'Wat betekent dit voor uw aansluiting? Analyseer uw bedrijfslocatie.' })
            : null,
        }),
        samenvatting && (samenvatting.alineas || []).length
          ? directAntwoord({
              vraag: samenvatting.kop && samenvatting.kop !== 'Wat hier staat'
                ? samenvatting.kop
                : `Wat zegt de bron over ${kort}?`,
              antwoord: esc(samenvatting.alineas.join(' ')),
              voorbehoud: 'Dit is wat de bron zegt, met de datum waarop wij hem hebben gelezen. Het is '
                + 'geen beoordeling van uw situatie en geen juridisch advies.',
              bronnen,
            })
          : '',
        ...secties,
        faqSectie({ kop: `Vragen over ${kort}`, vragen, bronnen }),
        verwant(verwantGroepen),
        conversie({
          kop: cv ? cv.kop : 'Laat uw situatie doorrekenen',
          tekst: cv ? cv.tekst
            : 'Wij rekenen door wat dit voor uw pand of aansluiting betekent. Komt er geen werkbare '
              + 'stap uit, dan zeggen wij dat.',
          primair: cv
            ? { route: cv.ctaRoute, label: cv.ctaTekst, query: cv.parameters || undefined }
            : { route: 'energieadvies', label: 'Vraag een energieadvies aan' },
          secundair: kruimels.length
            ? { route: kruimels[0].route, label: kruimels[0].naam }
            : { route: 'kennis', label: 'Kennisbank' },
        }),
      ].filter(Boolean),
    });

    schrijf(route, html);
    geschreven.push(route);
  }

  return { geschreven, overgeslagen };
}

/* Een routenaam voor een linklabel, wanneer de linkbron er geen meegeeft.
   Niet geraden: de laatste padcomponent met streepjes naar spaties, en de
   eerste letter hoofdletter. */
function naamUitRoute(route) {
  const laatste = String(route).split('/').pop() || route;
  const woorden = laatste.replace(/-/g, ' ').trim();
  return woorden.charAt(0).toUpperCase() + woorden.slice(1);
}
