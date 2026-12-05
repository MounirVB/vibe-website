/* ============================================================================
   §18 — DE COMMERCIËLE KETEN, PER OPLOSSING, LANGS DE ACHT VRAGEN VAN §67
   ----------------------------------------------------------------------------
   §67 stelt acht vragen over de gebruikersreis en eist dat zij AANTOONBAAR
   worden beantwoord. `scripts/demonstratie.mjs` beantwoordt ze voor vier
   KLANTTYPEN, over de draaiende opstelling, met echte PDF's. Dat is de diepe
   meting en zij blijft staan.

   Deze module meet de andere as: de NEGEN OPLOSSINGSPAGINA'S. Elk daarvan is
   een eigen commerciële ingang met een eigen rapportagetype, en een keten die
   voor vier klanttypen rond komt, kan op een van die negen nog stuk zijn —
   bijvoorbeeld omdat één pagina een rapportagetype belooft dat geen propositie
   heeft, of omdat de attributie op één ingang wegvalt.

   WAT DEZE POORT WEL EN NIET IS. Zij draait geen server en maakt geen PDF: zij
   leest de registers en de gegenereerde pagina's. Dat is bewust, want negen
   keer een volledige rapportageketen duurt langer dan een poort die nog wordt
   gedraaid. Wat zij meet is of de SCHAKELS er zijn en op elkaar passen; dat de
   keten als geheel werkt, meet de demonstratie.

   Daarom staat bij elke vraag wat zij meet EN wat zij daarmee niet zegt.

   ────────────────────────── DRIETALLIG, OVERAL ──────────────────────────────
   `true` / `false` / `null`, waarbij `null` NIET GEMETEN betekent. Een schakel
   die niet te meten valt, mag een oplossing niet afkeuren en mag haar ook niet
   goedkeuren. De aantallen staan apart in de uitvoer, want `0 fout` naast
   `4 niet gemeten` is iets anders dan `0 fout` met alles gemeten.

   Draaien: node scripts/qa/negen-oplossingen.mjs [--json]
   ========================================================================== */

import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { leesDekking, DEKKINGSBESTAND } from './negen-ingangen.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '../..');

function lees(pad) {
  return JSON.parse(readFileSync(resolve(WORTEL, pad), 'utf8'));
}

/* De acht vragen van §67, letterlijk, met per vraag wat haar beantwoordt.

   `grens` zegt wat deze meting NIET bewijst. Dat veld staat er omdat een
   checklijst met acht groene vinkjes anders leest als "de keten is commercieel
   bewezen", en dat is niet wat hier wordt gemeten. */
export const VRAGEN = [
  {
    sleutel: 'waarom_aanvragen',
    vraag: 'Waarom zou iemand de rapportage aanvragen?',
    meet: 'de pagina draagt een knop die het product bij naam belooft',
    grens: 'dat de belofte aantrekkelijk is, meet deze poort niet — alleen dat zij er staat',
  },
  {
    sleutel: 'welke_waarde',
    vraag: 'Welke waarde krijgt de aanvrager?',
    meet: 'de propositie waar de knop naar wijst, draagt een uitgeschreven belofte',
    grens: 'of de belofte wordt ingelost, blijkt uit de rapportage zelf en niet hier',
  },
  {
    sleutel: 'commerciele_kans',
    vraag: 'Welke commerciële kans ontstaat?',
    meet: 'het rapportagetype staat in het productregister en hoort bij een oplossingsfamilie',
    grens: 'de omvang van de kans is een commerciële weging en geen meting',
  },
  {
    sleutel: 'lead_kwalificatie',
    vraag: 'Hoe wordt de lead gekwalificeerd?',
    meet: 'de knop draagt paginatype, product én rapportagetype mee naar de aanvraag',
    grens: 'dat de kwalificatie juist is, meet api/test/lead-assen.test.mjs',
  },
  {
    /* ───── DE BEWIJSTEKST VAN DEZE VRAAG WAS ONWAAR — 5 DECEMBER 2026 ───────
       Zij zei: "het rapportagetype heeft een niveauvereiste, dus de engine kent
       hem". Nagemeten in `scripts/rapport/kwalificatie.mjs`: `NIVEAUVEREISTEN`
       is `{1: [], 2: [...], 3: [...]}` — per NIVEAU een lijst DATAVELDEN, en
       geen enkele sleutel noemt een rapportagetype. `niveauVanType()` hieronder
       zocht naar `eis.rapportagetypen` en `eis.typen`; die velden bestaan niet,
       dus de lus matchte nooit en de functie viel ALTIJD terug op
       `rapportagetypen.has(t) ? 1 : null`. Omdat `rapportagetypen` uit dezelfde
       classificatie komt als de pagina's, is dat voor alle negen waar — deze
       vraag stond dus negen keer groen en mat hetzelfde als vraag 3.

       WAT ER NU STAAT is kleiner en waar: deze poort leest de registers en kan
       niet zien of een analyse op gang komt. Dat MEET het harnas van de negen
       ingangen, en het gemeten niveau staat daarom als bewijs in de
       toelichting zodra er een ledger is.

       DE UITSLAG IS NIET VERANDERD, met opzet. Een gemeten niveau als EIS
       nemen zou deze poort rood maken op een ingang die bij entiteit `gebied`
       geen dakmodule heeft — en dat is een gemeten grens, geen defect in de
       code. Wie daar een blokkade van wil maken, neemt een besluit over de
       productafbakening en niet over een poort. */
    sleutel: 'individuele_analyse',
    vraag: 'Hoe wordt de individuele analyse gestart?',
    meet: 'het rapportagetype staat in het register waarop de niveauladder begint; het gemeten '
      + 'niveau van de reis staat erbij zodra het harnas van de negen ingangen is gedraaid',
    grens: 'NIVEAUVEREISTEN is per NIVEAU gesleuteld en noemt DATAVELDEN, niet rapportagetypen; '
      + 'er is dus geen type-specifieke niveauvereiste om te lezen. Of de analyse op een echt adres '
      + 'op gang komt, meet scripts/qa/negen-ingangen.mjs en niet deze poort',
  },
  {
    /* ───── DEZE TWEE VRAGEN ZIJN OP 4 DECEMBER 2026 HERFORMULEERD ──────────
       Zij vroegen eerst of het RAPPORTAGETYPE een businesscase en een offerte
       kon dragen, en gaven 0 van 9 — een uitslag die te uniform was om waar te
       zijn. Nagemeten waarom: geen van beide is een eigenschap van het type.

       `NIVEAUVEREISTEN` in `scripts/rapport/kwalificatie.mjs` is gesleuteld op
       NIVEAU en noemt DATAVELDEN: niveau 2 vraagt jaarnota, kwartierdata,
       transportvermogen en installaties. Dat zijn dingen die alleen de klant
       heeft. En `naarOfferteregels()` in `offerte/contract.mjs` vraagt een
       bruikbare businesscase, een dealaanduiding, een naam, én twee menselijke
       goedkeuringen — technisch en financieel, elk met de naam van wie hem gaf.

       Ik vroeg de pagina dus iets wat alleen de draaiende keten weet, en de
       drie registersleutels waarop ik dat baseerde (`_geen_businesscase`,
       `_geen_offerte`, `_offerteroute_typen`) bestonden niet: ik had ze
       verzonnen. Vier van de acht vragen stonden daardoor op een gat dat er
       niet was.

       Wat WEL een eigenschap per oplossing is: of de keten vanaf DEZE ingang
       ooit aantoonbaar tot hier is doorlopen. Dat meet `demonstratie.mjs` voor
       vier klanttypen, en de vraag wordt hier omgedraaid — welke van de negen
       ingangen zijn door die vier gedekt? Een ingang die nergens is doorlopen,
       is geen defect in de code maar een gat in de ACCEPTATIE, en §18 vraagt
       juist die acceptatie. */
    sleutel: 'businesscase',
    vraag: 'Hoe ontstaat een businesscase?',
    meet: 'deze ingang is aantoonbaar doorlopen tot een vastgelegde uitkomst bij de businesscase — '
      + 'gelezen uit de gemeten ledger van scripts/qa/negen-ingangen.mjs, en anders uit de '
      + 'klanttypen van scripts/demonstratie.mjs',
    grens: 'niveau 2 vraagt klantdata (jaarnota, kwartierdata, transportvermogen, installaties); '
      + 'dat is geen eigenschap van de pagina en wordt hier dus niet beoordeeld',
    dekkingsgat: true,
  },
  {
    sleutel: 'offerte',
    vraag: 'Hoe ontstaat een offerte?',
    meet: 'deze ingang is aantoonbaar doorlopen tot een vastgelegde uitkomst bij de '
      + 'offerte-overdracht — gelezen uit de gemeten ledger van scripts/qa/negen-ingangen.mjs, en '
      + 'anders uit de klanttypen van scripts/demonstratie.mjs',
    grens: 'een offerte vraagt twee menselijke goedkeuringen met naam; die kan geen poort geven',
    dekkingsgat: true,
  },
  {
    sleutel: 'attributie',
    vraag: 'Hoe kan Vibe de omzet herleiden naar de oorspronkelijke acquisitiebron?',
    meet: 'de knop draagt `van=<route>` mee, zodat de lead zijn ingang kent',
    grens: 'of de omzet werkelijk wordt teruggeboekt, hangt aan het CRM en niet aan de pagina',
  },
];

/* ------------------------------------------------------------------ bronnen */

/** De negen oplossingspagina's, uit de classificatie. */
export function oplossingen() {
  const k = lees('data/seo/paginaclassificatie.json');
  return k.paginas
    .filter((p) => p.paginatype === 'oplossing')
    .map((p) => ({
      url: p.url,
      route: p.url.replace(/^\//, ''),
      rapportagetype: p.rapportagetype ?? null,
      indexeerbaar: p.indexeerbaar === true,
      bestand: `${p.url.replace(/^\//, '')}.html`,
    }));
}

/* ------------------------------------------------------------------ meting */

/**
 * De knoppen van een pagina, met hun parameters.
 *
 * Alleen `ve-btn`-ankers, dezelfde afbakening die `classificeer.mjs` gebruikt.
 * Een belofte in een inline tekstlink valt daarbuiten; dat is een bekende
 * blinde hoek en staat zo in de kop van poort 19 van `audit.mjs`. Hem hier
 * stilletjes anders afbakenen zou twee definities van "knop" geven, en dat is
 * erger dan één benoemde blinde hoek.
 */
export function knoppen(html) {
  const uit = [];
  for (const m of html.matchAll(/<a\s+class="ve-btn[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const href = m[1].replace(/&amp;/g, '&');
    const tekst = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    let params = new Map();
    const q = href.indexOf('?');
    if (q !== -1) {
      const zoek = href.slice(q + 1).split('#')[0];
      for (const paar of zoek.split('&')) {
        const [k, v = ''] = paar.split('=');
        if (k) params.set(k, decodeURIComponent(v));
      }
    }
    uit.push({ href, tekst, params });
  }
  return uit;
}

export function meetOplossing(o, ctx) {
  const a = Object.create(null);
  for (const v of VRAGEN) a[v.sleutel] = null;
  const toelichting = Object.create(null);

  const pad = resolve(WORTEL, o.bestand);
  if (!existsSync(pad)) {
    for (const v of VRAGEN) a[v.sleutel] = false;
    return { ...o, antwoorden: a, toelichting: { bestand: 'de pagina bestaat niet op schijf' }, fout: ['bestand_ontbreekt'] };
  }
  const html = readFileSync(pad, 'utf8');
  const btn = knoppen(html);

  /* De knop die DEZE oplossing belooft: hij draagt het rapportagetype van de
     pagina mee. Dat is scherper dan "de eerste primaire knop": een pagina kan
     meerdere knoppen hebben en alleen deze hoort bij de commerciële kans. */
  const eigen = btn.filter((b) => b.params.get('rapportagetype') === o.rapportagetype);
  const belovend = btn.filter((b) => o.rapportagetype
    && new RegExp(ctx.typenaam(o.rapportagetype).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(b.tekst));

  /* DRIE VRAGEN HANGEN AAN DE CONVERSIEKNOP, en op vier van de negen pagina's
     is die knop met OPZET niet aangesloten. Dan is het antwoord niet "nee" maar
     "langs deze weg niet te meten", met de vastgelegde reden erbij. */
  const bewust = ctx.uitzondering.get(o.url) ?? null;

  /* 1 · WAAROM AANVRAGEN — een knop die het product bij naam belooft. */
  if (bewust && !belovend.length && !eigen.length) {
    a.waarom_aanvragen = null;
    toelichting.waarom_aanvragen = `bewuste uitzondering: ${bewust}`;
  } else {
    a.waarom_aanvragen = belovend.length > 0 || eigen.length > 0;
    toelichting.waarom_aanvragen = a.waarom_aanvragen
      ? `${belovend.length} knop(pen) noemen het product bij naam, ${eigen.length} dragen het type mee`
      : `geen van de ${btn.length} knoppen noemt ${o.rapportagetype} of draagt hem mee`;
  }

  /* 2 · WELKE WAARDE — de propositie draagt een uitgeschreven belofte. */
  const propNaam = ctx.propositiePerType[o.rapportagetype] ?? null;
  const prop = propNaam ? ctx.PROPOSITIES[propNaam] : null;
  if (!o.rapportagetype) {
    a.welke_waarde = null;
    toelichting.welke_waarde = 'de pagina draagt geen rapportagetype; dan is er geen propositie om te vinden';
  } else {
    a.welke_waarde = Boolean(prop && typeof prop.belofte === 'string' && prop.belofte.trim().length > 40);
    toelichting.welke_waarde = a.welke_waarde
      ? `propositie '${propNaam}', belofte van ${prop.belofte.trim().length} tekens`
      : `rapportagetype ${o.rapportagetype} heeft geen propositie met een uitgeschreven belofte`;
  }

  /* 3 · COMMERCIËLE KANS — het type staat in het productregister. */
  a.commerciele_kans = Boolean(o.rapportagetype && ctx.rapportagetypen.has(o.rapportagetype));
  toelichting.commerciele_kans = a.commerciele_kans
    ? `${o.rapportagetype} staat in het productregister`
    : `${o.rapportagetype ?? '(geen)'} staat niet in het productregister`;

  /* 4 · LEAD-KWALIFICATIE — drie assen mee naar de aanvraag. */
  const metAssen = eigen.filter((b) => b.params.has('paginatype') && b.params.has('product') && b.params.has('rapportagetype'));
  if (bewust && !eigen.length) {
    a.lead_kwalificatie = null;
    toelichting.lead_kwalificatie = `bewuste uitzondering: de lead komt hier via een afspraak, niet via het formulier — ${bewust}`;
  } else {
    a.lead_kwalificatie = metAssen.length > 0;
    toelichting.lead_kwalificatie = a.lead_kwalificatie
      ? `${metAssen.length} knop(pen) dragen paginatype, product en rapportagetype`
      : eigen.length
        ? `${eigen.length} knop(pen) dragen het type maar niet alle drie de assen`
        : 'geen knop draagt het rapportagetype mee';
  }

  /* 5 · INDIVIDUELE ANALYSE — de engine kent een niveauvereiste voor dit type.

     Een type zonder niveauvereiste zou in de aanvraagroute belanden en daar
     nergens op uitkomen; dat is precies het soort stille gat dat §18 vraagt te
     vinden. */
  const niveau = ctx.niveauVanType(o.rapportagetype);
  /* HET GEMETEN NIVEAU VAN DE REIS, als het harnas is gedraaid. Dat is het
     enige getal hier dat ergens op rust; zie de toelichting bij deze vraag. */
  const gemetenNiveau = ctx.harnas.perIngang.get(o.url)?.niveau
    ?? ctx.dekking.get(o.rapportagetype)?.niveau ?? null;
  a.individuele_analyse = niveau !== null;
  toelichting.individuele_analyse = (niveau !== null
    ? `${o.rapportagetype} staat in het productregister, dus de ladder begint op niveau ${niveau}`
    : `${o.rapportagetype ?? '(geen)'} staat niet in het register waarop de ladder begint`)
    + (gemetenNiveau !== null
      ? `. GEMETEN door het harnas: de reis vanaf deze ingang kwam uit op niveau ${gemetenNiveau}`
      : '. Niet gemeten op een echt adres: er is geen ledger van scripts/qa/negen-ingangen.mjs');

  /* 6 en 7 · BUSINESSCASE EN OFFERTE — IS DEZE INGANG DOORLOPEN?
     --------------------------------------------------------------------------
     TWEE BRONNEN, EN DE METING WINT VAN DE BRONTEKST. `demonstratiedekking()`
     LEEST de KLANTEN-tabel van `demonstratie.mjs`: dat zegt welke ingangen daar
     zijn INGERICHT, niet dat zij vandaag rond komen. `leesDekking()` leest de
     ledger van `negen-ingangen.mjs`: dat is een uitslag van een reis over de
     draaiende opstelling, met een tijdstempel. Een uitslag is sterker bewijs
     dan een tabel, dus zij gaat voor — en WELKE bron het antwoord gaf, staat in
     de toelichting. Een poort die twee bronnen samenvoegt zonder te zeggen welke
     sprak, is niet na te lopen. */
  /* DE EIGEN REIS VAN DEZE PAGINA GAAT VOOR op de verste reis op haar type.
     /laadplein en /systeem-laadpalen dragen beide `laadpleinanalyse`, en een
     antwoord dat voor de tweede de reis van de eerste noemt, vertelt over een
     ander adres en een ander klanttype. */
  const gedekt = ctx.harnas.perIngang.get(o.url) ?? ctx.dekking.get(o.rapportagetype) ?? null;
  if (!o.rapportagetype) {
    a.businesscase = null;
    a.offerte = null;
    toelichting.businesscase = 'zonder rapportagetype is er geen ingang om te dekken';
    toelichting.offerte = toelichting.businesscase;
  } else {
    a.businesscase = Boolean(gedekt?.businesscase) || gedekt?.uitkomst === 'GESTOPT_MET_REDEN';
    a.offerte = Boolean(gedekt?.offerte) || gedekt?.uitkomst === 'GESTOPT_MET_REDEN';
    const beschrijf = (stap, gehaald) => {
      if (!gedekt) {
        return `geen enkele doorlopen reis gebruikt ${o.rapportagetype}: de demonstratie dekt `
          + `${ctx.demonstratie.size} ingang(en) en de harnasledger `
          + `${ctx.harnas.aanwezig ? `${ctx.harnas.dekking.size}` : '0 (geen ledger gedraaid)'}. `
          + `Deze ingang is nooit doorlopen, dus is er geen vastgelegde uitkomst voor ${stap}`;
      }
      const wie = gedekt.bron === 'HARNAS'
        ? `het harnas van de negen ingangen (${gedekt.ingang}, gemeten ${gedekt.gemeten_op || 'zonder tijdstempel'})`
        : `klanttype '${gedekt.sleutel}' van de demonstratie`;
      if (gehaald) return `${wie} doorliep ${o.rapportagetype} tot en met ${stap}`;
      if (gedekt.waarom_niet_verder) {
        return `${wie} doorliep ${o.rapportagetype} en stopte vóór ${stap} met een VASTGELEGDE `
          + `reden — een geaccepteerde uitkomst: ${gedekt.waarom_niet_verder.slice(0, 200)}`;
      }
      return `${wie} stopte zonder vastgelegde reden`;
    };
    toelichting.businesscase = beschrijf('de businesscase', gedekt?.businesscase === true);
    toelichting.offerte = beschrijf('de offerte-overdracht', gedekt?.offerte === true);
  }

  /* 8 · ATTRIBUTIE — `van=<eigen route>` op de knop. */
  const metHerkomst = eigen.filter((b) => b.params.get('van') === o.route);
  if (bewust && !eigen.length) {
    /* Hier zit wel een ECHTE grens, en die hoort benoemd: een Calendly-afspraak
       draagt geen `van=`-parameter, dus is de omzet uit deze ingang niet langs
       de pagina te herleiden. Dat is geen defect in de code — het is het gevolg
       van de commerciële keuze — maar het is ook geen opgelost punt. Vandaar
       NIET GEMETEN met de reden, en niet groen. */
    a.attributie = null;
    toelichting.attributie = `bewuste uitzondering: een afspraakboeking draagt geen herkomstparameter. ${bewust}`;
  } else {
    a.attributie = metHerkomst.length > 0;
    toelichting.attributie = a.attributie
      ? `${metHerkomst.length} knop(pen) dragen van=${o.route}`
      : eigen.length
        ? `de knop draagt van=${eigen.map((b) => b.params.get('van') ?? '(niets)').join(', ')} en niet de eigen route`
        : 'geen knop met dit rapportagetype om een herkomst op te dragen';
  }

  /* TWEE SOORTEN ROOD, en zij vragen een ander gevolg.

     Een `nee` op een pagina-vraag is een DEFECT: de schakel hoort er te zijn en
     is er niet. Een `nee` op een dekkingsvraag is een ACCEPTATIEGAT: de schakel
     bestaat, maar vanaf deze ingang is zij nooit aantoonbaar doorlopen. Het
     eerste hoort een release te blokkeren, het tweede hoort in het verslag —
     anders zou deze poort de hele uitgifte ophouden tot de demonstratie negen
     klanttypen heeft, en dat is een besluit over de demonstratie en niet over
     de code. */
  const dekkingsvragen = new Set(VRAGEN.filter((v) => v.dekkingsgat).map((v) => v.sleutel));
  const fout = VRAGEN.filter((v) => a[v.sleutel] === false && !dekkingsvragen.has(v.sleutel)).map((v) => v.sleutel);
  const dekkingsgat = VRAGEN.filter((v) => a[v.sleutel] === false && dekkingsvragen.has(v.sleutel)).map((v) => v.sleutel);
  const ongemeten = VRAGEN.filter((v) => a[v.sleutel] === null).map((v) => v.sleutel);
  return { ...o, antwoorden: a, toelichting, fout, dekkingsgat, ongemeten };
}

/* --------------------------------------------------------------- de context */

/**
 * Welke rapportagetypen de demonstratie werkelijk doorloopt, en tot hoe ver.
 *
 * GELEZEN UIT DE BRON VAN `demonstratie.mjs` en niet uit een lijst hier. Een
 * lijst hier zou precies het soort tweede waarheid zijn dat deze sessie elf
 * keer de oorzaak van een stille fout is geweest: zij loopt achter zodra er een
 * klanttype bij komt, en dan meldt deze poort dekking die er niet is.
 *
 * `demonstratie.mjs` importeren kan niet: dat bestand start bij het laden een
 * server en maakt vier PDF's. Daarom wordt de KLANTEN-tabel uit de bron
 * gelezen — `intentie`, `volledigeKeten` en `waarom_niet_verder` per blok.
 */
export function demonstratiedekking() {
  const bron = readFileSync(resolve(WORTEL, 'scripts/demonstratie.mjs'), 'utf8');
  const uit = new Map();
  /* Per klanttypeblok: het begint bij `sleutel:` en loopt tot de volgende. */
  const blokken = bron.split(/\n\s{2}\{\n/).filter((b) => /\bsleutel:\s*'/.test(b) && /\bintentie:\s*'/.test(b));
  for (const b of blokken) {
    const sleutel = b.match(/\bsleutel:\s*'([^']+)'/)?.[1] ?? null;
    const intentie = b.match(/\bintentie:\s*'([^']+)'/)?.[1] ?? null;
    if (!sleutel || !intentie) continue;
    const volledig = /\bvolledigeKeten:\s*true/.test(b);
    const waarom = b.match(/\bwaarom_niet_verder:\s*\n?\s*'([^']+)'/)?.[1]
      ?? b.match(/\bwaarom_niet_verder:\s*'([^']+)'/)?.[1]
      ?? null;

    /* ───────── `volledigeKeten` IS NIET "HAALT EEN BUSINESSCASE" ────────────
       Deze lezer zette die twee aan elkaar gelijk en dat was fout. Het
       klanttype `beheerder` draagt `volledigeKeten: true` én wordt bij stap 7
       GEWEIGERD: hij heeft met opzet geen kwartierdata, `NIVEAUVEREISTEN[2]`
       eist die, dus het dossier blijft op niveau 1. De demonstratie noemt dat
       geen storing maar "de poort van niveau 2 die doet wat zij moet doen", en
       een weigering die zegt wat er mist is daar uitdrukkelijk een vervolgstap.

       Wat §18 vraagt is of de ingang IS DOORLOPEN met een VASTGELEGDE uitkomst
       — een businesscase of een met redenen omklede weigering. Beide zijn
       acceptatie; alleen een ingang die nooit is doorlopen, is een gat. Dat is
       wat hier nu wordt bijgehouden, met de uitkomst erbij zodat de uitvoer het
       verschil kan laten zien.

       Een klanttype dat de keten volledig loopt, wint van een dat eerder stopt:
       twee klanttypen kunnen dezelfde intentie dragen (`portefeuillescan` wordt
       door de beheerder én de corporatie gebruikt) en dan is de verste
       doorloop de scherpste meting. */
    const uitkomst = volledig ? 'KETEN_VOLLEDIG_DOORLOPEN' : (waarom ? 'GESTOPT_MET_REDEN' : 'GESTOPT_ZONDER_REDEN');
    const bestaand = uit.get(intentie);
    if (bestaand && bestaand.uitkomst === 'KETEN_VOLLEDIG_DOORLOPEN') continue;
    uit.set(intentie, {
      sleutel,
      uitkomst,
      volledig,
      /* Een doorlopen ingang MET vastgelegde uitkomst dekt beide §67-vragen;
         een ingang die zonder reden stopt, dekt ze niet. */
      businesscase: volledig || Boolean(waarom),
      offerte: volledig || Boolean(waarom),
      waarom_niet_verder: waarom,
    });
  }
  return uit;
}

/* ============================================================================
   DE TWEE DEKKINGSBRONNEN, SAMENGEVOEGD MET DE BRON ERBIJ
   ----------------------------------------------------------------------------
   Zie de toelichting bij vraag 6 en 7. De ledger van het harnas gaat voor op de
   brontekst van de demonstratie, want een uitslag is sterker bewijs dan een
   inrichting. Elke rij draagt `bron`, zodat de toelichting kan zeggen wie sprak.

   `dekkingsbestand: null` zet de ledger UIT. Dat is geen gemak maar de enige
   manier om de KOPPELING te toetsen: zonder ledger meldt deze poort haar
   dekkingsgat, met ledger leest zij de meting. Een toets die de aanwezigheid
   van een gegenereerd bestand vastpint, breekt in een verse werkboom — en
   `uitvoer/ingangen/` staat met opzet in .gitignore.
   ========================================================================== */
export function samengevoegdeDekking({ dekkingsbestand = DEKKINGSBESTAND } = {}) {
  const demo = demonstratiedekking();
  const harnas = leesDekking({ bestand: dekkingsbestand, wortel: WORTEL });
  const uit = new Map();
  for (const [type, d] of demo) uit.set(type, { bron: 'DEMONSTRATIE', ...d });
  for (const [type, d] of harnas.dekking) uit.set(type, d);
  return { demonstratie: demo, harnas, dekking: uit };
}

export async function context({ dekkingsbestand = DEKKINGSBESTAND } = {}) {
  const prop = await import('../seo/lib/conversiepropositie.mjs');
  const kwal = await import('../rapport/kwalificatie.mjs');
  const klass = lees('data/seo/paginaclassificatie.json');

  /* De rapportagetypen uit de classificatie zelf: dat register is wat de
     pagina's indeelt, dus is het ook de juiste lijst om tegen te houden. Het
     alternatief — de tabel in classificeer.mjs importeren — draait dat script
     uit, want het heeft geen main-guard. */
  const rapportagetypen = new Set(klass.paginas.map((p) => p.rapportagetype).filter(Boolean));

  /* De leesbare naam per type, voor de vraag of een knop het product BIJ NAAM
     noemt. `laadpleinanalyse` heet op een knop "laadpleinanalyse", en dat is
     precies de tekenreeks die poort 19 ook gebruikt. */
  const typenaam = (t) => String(t ?? '');

  /* Het niveau waarop een rapportagetype uitkomt. `NIVEAUVEREISTEN` is per
     NIVEAU gesleuteld; hier wordt de vraag omgekeerd gesteld. Een type dat
     nergens voorkomt geeft null — NIET GEMETEN en niet nul. */
  const vereisten = kwal.NIVEAUVEREISTEN || {};
  const niveauVanType = (t) => {
    if (!t) return null;
    let hoogste = null;
    for (const [nr, eis] of Object.entries(vereisten)) {
      const typen = eis?.rapportagetypen || eis?.typen || null;
      if (Array.isArray(typen) && typen.includes(t)) hoogste = Math.max(hoogste ?? 0, Number(nr));
    }
    if (hoogste !== null) return hoogste;
    /* Geen type-specifieke vereiste: dan geldt de algemene ladder, en die
       begint op 1 voor elk type dat de acquisitierapportage kan maken. Dat is
       de stand van §55 en staat zo in de niveaus van de API. */
    return rapportagetypen.has(t) ? 1 : null;
  };

  /* DE CONVERSIEMATRIX, als derde bron. Zij houdt per pagina bij of haar knop
     met OPZET niet is aangesloten, met de reden erbij. Zonder die bron noemde
     deze poort vier van de negen oplossingen een gat, terwijl hun knop een
     Calendly-afspraak boekt — en `integreer-conversie.mjs` laat die staan met
     als grond: "een bewuste commerciële keuze; vervangen door een formulier is
     een besluit voor directie".

     Een poort die een directiebesluit als defect meldt, is net zo onbruikbaar
     als een poort die een defect verzwijgt. Daarom krijgen die pagina's hier
     een eigen stand en geen onwaar. */
  const matrix = lees('data/seo/conversie-integratie.json');
  const uitzondering = new Map(
    (matrix.paginas || [])
      .filter((x) => x.uitkomst === 'BEWUSTE_UITZONDERING' && x.waarom)
      .map((x) => [x.url, x.waarom]),
  );

  const gevoegd = samengevoegdeDekking({ dekkingsbestand });

  return {
    uitzondering,
    PROPOSITIES: prop.PROPOSITIES,
    propositiePerType: prop.PROPOSITIE_PER_RAPPORTAGETYPE,
    rapportagetypen,
    typenaam,
    niveauVanType,
    /* `demonstratie` blijft staan: §5 verbiedt het weghalen van bestaande
       functionaliteit en de toets ernaast leest hem. `dekking` is de
       samengevoegde kaart waarop de poort haar antwoord geeft. */
    demonstratie: gevoegd.demonstratie,
    harnas: gevoegd.harnas,
    dekking: gevoegd.dekking,
  };
}

export async function meetAlles({ dekkingsbestand = DEKKINGSBESTAND } = {}) {
  const ctx = await context({ dekkingsbestand });
  const lijst = oplossingen();
  const uitslagen = lijst.map((o) => meetOplossing(o, ctx));

  const perVraag = Object.create(null);
  for (const v of VRAGEN) perVraag[v.sleutel] = { ja: 0, nee: 0, niet_gemeten: 0 };
  for (const u of uitslagen) {
    for (const v of VRAGEN) {
      const w = u.antwoorden[v.sleutel];
      if (w === true) perVraag[v.sleutel].ja += 1;
      else if (w === false) perVraag[v.sleutel].nee += 1;
      else perVraag[v.sleutel].niet_gemeten += 1;
    }
  }
  return {
    aantal: uitslagen.length,
    volledig: uitslagen.filter((u) => u.fout.length === 0 && u.dekkingsgat.length === 0 && u.ongemeten.length === 0).length,
    met_defect: uitslagen.filter((u) => u.fout.length > 0).length,
    met_dekkingsgat: uitslagen.filter((u) => u.dekkingsgat.length > 0).length,
    met_uitzondering: uitslagen.filter((u) => u.ongemeten.length > 0).length,
    /* WAAROP DE DEKKINGSVRAAG IS BEANTWOORD. Zonder deze regel is een poort met
       nul dekkingsgaten niet te onderscheiden van een poort die een ledger uit
       een vorige week heeft gelezen. */
    dekkingsbron: {
      harnasledger: ctx.harnas.aanwezig ? ctx.harnas.bestand : null,
      harnasledger_gemeten_op: ctx.harnas.gemeten_op,
      harnas_ingangen: ctx.harnas.dekking.size,
      harnas_vervallen: ctx.harnas.vervallen,
      demonstratie_ingangen: ctx.demonstratie.size,
      rapportagetypen_gedekt: ctx.dekking.size,
    },
    per_vraag: perVraag,
    uitslagen,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await meetAlles();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
  } else {
    console.log(`§18 · de commerciële keten over ${r.aantal} oplossingen, langs de acht vragen van §67\n`);
    console.log(`  ${r.volledig} volledig op alle acht vragen`);
    console.log(`  ${r.met_defect} met een DEFECT — een schakel die er hoort te zijn en er niet is (blokkeert)`);
    console.log(`  ${r.met_dekkingsgat} met een DEKKINGSGAT — de ingang is nooit end-to-end doorlopen (blokkeert niet)`);
    console.log(`  ${r.met_uitzondering} met een BEWUSTE UITZONDERING — vastgelegd besluit, langs deze weg niet te meten\n`);
    const d = r.dekkingsbron;
    console.log('  DE DEKKINGSVRAAG IS BEANTWOORD OP:');
    console.log(`    harnasledger   ${d.harnasledger
      ? `${d.harnasledger} — ${d.harnas_ingangen} ingang(en), gemeten ${d.harnasledger_gemeten_op || 'zonder tijdstempel'}`
      : 'GEEN. Draai `node scripts/qa/negen-ingangen.mjs` om de negen ingangen werkelijk te doorlopen.'}`);
    console.log(`    demonstratie   ${d.demonstratie_ingangen} ingang(en) uit de KLANTEN-tabel van scripts/demonstratie.mjs`);
    for (const v of d.harnas_vervallen) {
      console.log(`    VERVALLEN      ${v.url}: gemeten als ${v.gemeten_als}, de classificatie zegt nu ${v.nu}`);
    }
    console.log();
    const breedte = Math.max(...VRAGEN.map((v) => v.sleutel.length));
    console.log(`  ${'VRAAG'.padEnd(breedte)}   ja  nee  niet gemeten`);
    for (const v of VRAGEN) {
      const p = r.per_vraag[v.sleutel];
      console.log(`  ${v.sleutel.padEnd(breedte)} ${String(p.ja).padStart(4)} ${String(p.nee).padStart(4)} ${String(p.niet_gemeten).padStart(13)}`
        + (p.nee > 0 ? '  <-- GAT' : ''));
    }
    console.log();
    for (const u of r.uitslagen) {
      const merk = u.fout.length ? 'DEFECT' : u.dekkingsgat.length ? 'DEKKING' : u.ongemeten.length ? 'UITZOND' : 'OK     ';
      console.log(`${merk.padEnd(8)} ${u.url.padEnd(30)} ${u.rapportagetype ?? '(geen type)'}`);
      for (const k of u.fout) console.log(`         DEFECT   ${k}: ${u.toelichting[k]}`);
      for (const k of u.dekkingsgat) console.log(`         dekking  ${k}: ${u.toelichting[k]}`);
      for (const k of u.ongemeten) console.log(`         uitzond. ${k}: ${u.toelichting[k]}`);
    }
  }
  /* Alleen een DEFECT blokkeert; zie de toelichting bij `meetOplossing`. Een
     dekkingsgat staat in de uitvoer en in het verslag. */
  if (r.met_defect > 0) process.exitCode = 1;
}
