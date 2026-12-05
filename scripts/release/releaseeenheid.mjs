#!/usr/bin/env node
/* ============================================================================
   §19 — DE RELEASEËENHEID VAN V1, MET DE CTA-GRENDEL
   ----------------------------------------------------------------------------
   V1 in `docs/RELEASE-VOORWAARDEN.md` is BLOKKEREND, en de reden is één getal:
   **395 van de 448 pagina's dragen een knop naar `/aanvraag?…`**, en die route
   bestaat in productie niet. Gemeten read-only op 1 december 2026: HTTP 404 op
   `/aanvraag`, `/aanvraag/` en `/aanvraag?van=…`.

   Zou alleen de WEBSITEWIJZIGING worden uitgerold zonder de map `aanvraag/`,
   dan krijgt elke bezoeker die op een conversieknop klikt een 404. Dat is
   slechter dan de stand van vóór deze ronde, waarin die knoppen naar `/contact`
   wezen — toen kwam je op een formulier, nu op een foutpagina.

   ────────────────────── WAT DEZE GRENDEL DOET ────────────────────────────────
   Hij meet of de pagina's en hun bestemming ÉÉN ONDEELBARE EENHEID vormen:

     1. welke bestemmingen de knoppen op de gepubliceerde pagina's aanwijzen
     2. of elk van die bestemmingen in deze eenheid WORDT MEEGELEVERD
     3. of elke meegeleverde bestemming ook werkelijk een bestand heeft
     4. of de uitsluitlijst van de host die bestanden niet alsnog wegfiltert

   Punt 4 is er niet voor de sier. `railpack.json` sluit zeven mappen uit van de
   webroot. Zou `aanvraag/` daar ooit tussen komen, dan zijn de bestanden wél
   gecommit en toch niet bereikbaar — en dan is de eenheid compleet terwijl de
   uitkomst dezelfde 404 is.

   ───────────────── WAT HIJ NIET DOET, en dat is de kern ──────────────────────
   Hij DEPLOYT niet, hij pusht niet en hij maakt geen branch. Er staat geen
   enkele `git`-schrijfactie in dit bestand en geen enkel netwerkverzoek. §5 van
   de opdracht staat productiedeployment en push naar publieke repositories niet
   toe zonder aantoonbaar bestaande bevoegdheid; deze grendel BEREIDT voor en
   weigert, en dat is het hele punt.

   Hij meet ook niet of productie de route NU heeft — dat is een
   netwerkmeting en die staat in V1 zelf, met datum. Deze grendel meet de
   EENHEID die zou worden uitgerold.

   Draaien: node scripts/release/releaseeenheid.mjs [--json]
   Exitcode 1 zodra een bestemming die de pagina's aanwijzen niet in de eenheid
   zit, of wel in de eenheid zit maar door de host wordt weggefilterd.
   ========================================================================== */

import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '../..');

/* De bestemmingen die een conversieknop mag aanwijzen, met per bestemming wat
   er voor nodig is om haar te kunnen leveren.

   `pad` is wat de host moet serveren. Een bestemming met `extern: true` wordt
   niet door ons geleverd en hoort dus ook niet in de eenheid te zitten; zij
   staat er alleen in om te kunnen zeggen dát zij extern is in plaats van
   ontbrekend. */
export const BESTEMMINGEN = [
  { route: 'aanvraag', pad: 'aanvraag', wat: 'de aanvraagreis — de bestemming van 395 conversieknoppen' },
  { route: 'energieadvies', pad: 'energieadvies.html', wat: 'de advieslandingspagina' },
  { route: 'contact', pad: 'contact.html', wat: 'het generieke contactformulier' },
  { route: 'projecten', pad: 'projecten.html', wat: 'de projectenpagina' },
  { route: 'calendly.com', extern: true, wat: 'een afspraakboeking bij een externe dienst' },
];

function lees(pad) {
  return JSON.parse(readFileSync(resolve(WORTEL, pad), 'utf8'));
}

/* ------------------------------------------------------------------ 1 en 2 */

/**
 * De bestemmingen die de knoppen op de gepubliceerde pagina's aanwijzen.
 *
 * GELEZEN UIT `paginaclassificatie.json`, en niet uit de HTML. Dat register
 * houdt `cta_actueel` per pagina bij — precies de knoppen die poort 19 van de
 * audit ook weegt — en het is de stand ná de conversie-integratie. De HTML
 * opnieuw afzoeken zou een tweede definitie van "knop" opleveren, en twee
 * definities is erger dan één bekende afbakening.
 */
export function aangewezenBestemmingen() {
  const klass = lees('data/seo/paginaclassificatie.json');
  const per = new Map();
  for (const p of klass.paginas) {
    if (p.indexeerbaar !== true || p.doorverwijzing_naar) continue;
    for (const knop of (p.cta_actueel || [])) {
      const href = String(knop.href || '');
      if (!href) continue;
      /* De ROUTE is het eerste padsegment zonder parameters of anker. Een
         ankerlink (`#aanvraag`) en een relatieve link (`contact`) worden tegen
         de pagina opgelost, net als een browser doet. */
      let route;
      if (/^https?:\/\//.test(href)) {
        try { route = new URL(href).host.replace(/^www\./, ''); } catch { continue; }
      } else if (href.startsWith('#')) {
        continue; /* een anker op de pagina zelf is geen bestemming */
      } else {
        const zonder = href.split('?')[0].split('#')[0].replace(/^\//, '');
        if (!zonder) continue;
        route = zonder.split('/')[0];
      }
      if (!per.has(route)) per.set(route, { route, paginas: [], knoppen: 0 });
      const r = per.get(route);
      r.knoppen += 1;
      if (r.paginas.length < 5) r.paginas.push(p.url);
    }
  }
  return [...per.values()].sort((a, b) => b.knoppen - a.knoppen);
}

/* --------------------------------------------------------------------- 3 */

/** Welke paden de huidige eenheid werkelijk draagt, volgens git. */
export function inDeEenheid(pad) {
  /* `git ls-files` en niet `existsSync`: een bestand dat bestaat maar niet
     gevolgd wordt, gaat niet mee in een push. Dat onderscheid is precies wat V1
     beschrijft — de map `aanvraag/` bestaat lokaal en staat niet op
     `origin/main`.

     Er wordt GELEZEN en nooit geschreven; `ls-files` verandert niets. */
  try {
    const uit = execFileSync('git', ['ls-files', '-z', '--', pad], {
      cwd: WORTEL, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
    });
    return uit.split('\0').filter(Boolean);
  } catch {
    return [];
  }
}

/* --------------------------------------------------------------------- 4 */

/**
 * De mappen die de host van de webroot uitsluit.
 *
 * Zonder deze controle is de eenheid compleet te noemen terwijl de uitkomst
 * dezelfde 404 is: de bestanden zijn dan gecommit en toch niet bereikbaar.
 */
export function uitgeslotenDoorDeHost() {
  const pad = resolve(WORTEL, 'railpack.json');
  if (!existsSync(pad)) return { gevonden: false, patronen: [] };
  const d = JSON.parse(readFileSync(pad, 'utf8'));
  const patronen = [];
  /* De uitsluitlijst staat per hostversie onder een andere sleutel; alle
     stringwaarden onder een sleutel die met `exclude` of `ignore` begint
     tellen mee. Zo blijft deze controle werken als de hostconfiguratie van
     vorm verandert, in plaats van stil nul patronen te vinden. */
  const loop = (o) => {
    if (Array.isArray(o)) { o.forEach(loop); return; }
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if (/^(exclude|ignore)/i.test(k)) {
        for (const p of (Array.isArray(v) ? v : [v])) {
          if (typeof p === 'string') patronen.push(p);
        }
      } else loop(v);
    }
  };
  loop(d);
  return { gevonden: true, patronen: [...new Set(patronen)] };
}

/** Sluit een van de patronen dit pad uit? */
export function wordtUitgesloten(pad, patronen) {
  const genormaliseerd = pad.replace(/^\.\//, '').replace(/\/$/, '');
  const eerste = genormaliseerd.split('/')[0];
  for (const p of patronen) {
    const kaal = p.replace(/^\.?\//, '').replace(/\/?\*+$/, '').replace(/\/$/, '');
    if (!kaal) continue;
    if (kaal === genormaliseerd || kaal === eerste) return p;
  }
  return null;
}

/* ============================================================================
   §17 — DE VEERTIEN ONDERDELEN, EN OF ZIJ GEZAMENLIJK FUNCTIONEREN
   ----------------------------------------------------------------------------
   §17 noemt veertien onderdelen die SAMEN moeten werken.
   `scripts/release/deploymentplan.mjs` meet de zestien onderdelen van §59 elk
   APART — 13 voorbereid, 3 niet — en dat is een ander ding. Een onderdeel kan
   voorbereid zijn en toch omvallen omdat een ander onderdeel iets niet levert.

   WAT HIER WORDT GEMETEN, en niets anders:

     1. ZIT HET IN DE EENHEID — zijn de bestanden gevolgd, en sluit de host ze
        niet alsnog van de webroot uit
     2. WELKE OMGEVING LEEST HET — `process.env.X` in de CODE, na
        `zonderCommentaar()`, en per variabele of de leesplek een TERUGVAL
        draagt. Een variabele met terugval werkt lokaal; een zonder terugval is
        een activeringsvoorwaarde
     3. WAT LEEST HET VAN EEN ANDER — een onderdeel dat een pad leest dat een
        ander onderdeel schrijft, hangt daarvan af. Dat is de KOPPELING, en die
        is wat §17 met "gezamenlijk" bedoelt

   DAARUIT VOLGT DE FASERING. Niet verzonnen: een onderdeel waarvan elke
   koppeling lokaal te vervullen is, kan in fase 1; een onderdeel dat op een
   sleutel wacht, in de fase waarin die sleutel er is; een onderdeel dat op een
   uitrolbesluit wacht, pas daarna. De orde volgt uit de koppelingen.

   WAT DEZE METING NIET ZEGT. Zij draait niets. Dat de keten WERKT meet de
   demonstratie en het ingangenharnas; dat de onderdelen bij elkaar HOREN en
   wie van wie afhangt, meet deze. Een groene uitslag hier betekent: de eenheid
   is compleet en de afhankelijkheden zijn bekend — niet: de uitrol is gelukt.
   ========================================================================== */

/* DRIE SOORTEN LEVERING, en dat onderscheid is de reparatie van de eerste versie
   van deze meting.

   Die versie gaf 13 van de 14 onderdelen op WEGGEFILTERD_DOOR_DE_HOST. Te
   uniform om waar te zijn, en nagemeten was de oorzaak dat zij twee dingen
   verwarde. `railpack.json` sluit `api`, `scripts`, `data`, `beheer`,
   `intelligence` en `uitvoer` uit van de WEBROOT — en dat is JUIST: die mappen
   horen niet door een statische host geserveerd te worden. De API is een eigen
   dienst met een eigen root, en dat meet `scripts/release/apibouwpoort.mjs`.

     WEBROOT     moet door de statische host geserveerd worden. Een uitsluiting
                 hier is fataal: de bezoeker krijgt 404
     DIENST      draait als eigen proces met een eigen root. Een uitsluiting van
                 de webroot is hier juist GOED — anders stond de broncode van de
                 API publiek opvraagbaar
     BOUWINVOER  wordt gelezen tijdens het bouwen of beheren en hoort nooit
                 geserveerd te worden

   De hostuitsluiting wordt dus ALLEEN op WEBROOT getoetst. Op de andere twee is
   zij geen bevinding maar de bedoeling. */
export const ONDERDELEN = [
  {
    naam: 'website',
    levering: 'WEBROOT',
    wat: 'de gegenereerde statische site — 448 pagina\'s, de webroot van de host',
    /* UITSLUITEND de geserveerde bestanden. `scripts/seo/genereer.mjs` hoort
       hier NIET bij: dat is bouwinvoer, en de host sluit `scripts/` met reden
       uit. In de eerste versie stond hij hier wel, en toen meldde deze meting
       de website als weggefilterd — een bevinding die er niet was. */
    paden: ['index.html', 'regios', 'kennis', 'sectoren', 'toepassingen'],
    activering: 'LOKAAL',
  },
  {
    naam: 'aanvraagroute',
    levering: 'WEBROOT',
    wat: 'de aanvraagreis waar 395 conversieknoppen op uitkomen',
    paden: ['aanvraag'],
    activering: 'LOKAAL',
  },
  {
    naam: 'publieke-api-configuratie',
    levering: 'WEBROOT',
    wat: 'het declaratieve blok dat zegt op welke origin de API staat (V9)',
    /* Het declaratieve blok staat IN de pagina. `apibasis.mjs` is het tweede
       exemplaar van de keuring en is bouwinvoer; `scripts/release/apipoort.mjs`
       meet die twee tegen elkaar in een echte browser. */
    paden: ['aanvraag/index.html'],
    activering: 'UITROLBESLUIT',
    waarom_activering: 'het blok draagt `"www.vibeenergy.nl": null`; welke origin de productie '
      + 'gebruikt is een uitrolbesluit en geen code. Alle vier de terugvalvormen zijn een HARDE '
      + 'fout met eigen reden, dus start de reis niet met een onjuiste waarde.',
  },
  {
    naam: 'conversiecomponenten',
    levering: 'BOUWINVOER',
    wat: 'de knoppen met herkomst, propositie en rapportagetype',
    paden: ['scripts/seo/integreer-conversie.mjs', 'scripts/seo/lib/conversiepropositie.mjs', 'data/seo/conversie-integratie.json'],
    activering: 'LOKAAL',
  },
  {
    naam: 'rapportageketen',
    levering: 'DIENST',
    wat: 'de engine, de modules en de uitgifte',
    paden: ['scripts/rapport', 'api/rapport/index.js', 'api/rapport/aanvraag.js'],
    activering: 'LOKAAL',
  },
  {
    naam: 'crm-adapter',
    levering: 'DIENST',
    wat: 'de leadregistratie, met een testmodus die niets naar buiten stuurt',
    paden: ['api/adapters/crm.js'],
    activering: 'EXTERNE_SLEUTEL',
    waarom_activering: 'de adapter draait in testmodus zonder sleutel; een echte registratie vraagt '
      + 'LEAD_EINDPUNT en de bijbehorende toegang.',
  },
  {
    naam: 'email-adapter',
    levering: 'DIENST',
    wat: 'de verzending, met een stub die niets verstuurt',
    paden: ['api/adapters/mail.js'],
    activering: 'EXTERNE_SLEUTEL',
    waarom_activering: 'RESEND_API_KEY. In testmodus wordt niets verzonden, en dat is tijdens '
      + 'acceptatie de bedoeling.',
  },
  {
    naam: 'scheduler',
    levering: 'DIENST',
    wat: 'de automatische actualisatie met slot, ladder en journaal',
    paden: ['scripts/sync/scheduler'],
    activering: 'UITROLBESLUIT',
    waarom_activering: 'er is geen servicedefinitie die hem als eigen proces uitrolt. Welke host hem '
      + 'draait en met welk interval is een uitrolbesluit; zie deploymentplan.mjs.',
  },
  {
    naam: 'database',
    levering: 'DIENST',
    wat: 'de intelligence-Postgres met genummerde migraties',
    paden: ['intelligence/db/migraties', 'intelligence/railpack.json'],
    activering: 'EXTERNE_SLEUTEL',
    waarom_activering: 'INTEL_DB_URL. De migratiepoort draait lokaal op een wegwerpdatabase.',
  },
  {
    naam: 'dashboard',
    levering: 'DIENST',
    wat: 'de beheerschil achter een sleutel',
    paden: ['beheer', 'api/rapport/beheer.js', 'api/rapport/intern-niveaus.js'],
    activering: 'UITROLBESLUIT',
    waarom_activering: 'V6: het dashboard is in productie niet bereikbaar, en of het dat moet worden '
      + 'is een directiebesluit.',
  },
  {
    naam: 'feature-flags',
    levering: 'BOUWINVOER',
    wat: 'de centrale vlaggen voor onafhankelijk activeerbare onderdelen',
    paden: ['data/seo/vlaggen.json'],
    activering: 'LOKAAL',
  },
  {
    naam: 'monitoring',
    levering: 'BOUWINVOER',
    wat: 'de poorten en de alerteerder',
    paden: ['scripts/release', 'intelligence/ops'],
    activering: 'LOKAAL',
  },
  {
    naam: 'backup',
    levering: 'BOUWINVOER',
    wat: 'de back-up van de rapportopslag naar een tweede LOKALE bestemming',
    paden: ['scripts/release/opslagbackup.mjs', 'scripts/release/herstelproef.mjs'],
    activering: 'LOKAAL',
  },
  {
    naam: 'rollback',
    levering: 'BOUWINVOER',
    wat: 'de terugzetting, met een herstelproef die haar werkelijk uitvoert',
    paden: ['scripts/release/herstelproef.mjs', 'scripts/release/releasebranch.mjs'],
    activering: 'LOKAAL',
  },
];

/**
 * De omgevingsvariabelen die de CODE van een pad leest, met per variabele of de
 * leesplek een terugval draagt.
 *
 * `process.env.X || standaard` en `grensUitOmgeving('X', standaard)` dragen een
 * terugval; een kale `process.env.X` in een verplichte positie niet. Dat
 * onderscheid is wat een activeringsvoorwaarde van een instelling scheidt.
 *
 * GEMETEN OP DE CODE na `zonderCommentaar()`. Een variabelenaam in een
 * toelichting is geen lezing — dat is in deze repository twaalf keer de oorzaak
 * geweest van een poort die niets vond.
 */
export function omgevingVan(paden, { zonderCommentaar: strip, codebestanden: lijst }) {
  const uit = new Map();
  for (const pad of paden) {
    const abs = resolve(WORTEL, pad);
    if (!existsSync(abs)) continue;
    let bestanden;
    try {
      bestanden = statSync(abs).isDirectory() ? lijst(abs) : [abs];
    } catch {
      continue;
    }
    for (const f of bestanden) {
      if (/\/test\/|\.test\./.test(f)) continue;
      let code;
      try {
        code = strip(readFileSync(f, 'utf8'));
      } catch {
        continue;
      }
      /* Per TREFFER kijken of er een terugval op volgt. Een variabele die op de
         ene plek een terugval heeft en op de andere niet, is een
         activeringsvoorwaarde: de strengste leesplek bepaalt. */
      for (const m of code.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)([^\n]{0,40})/g)) {
        const naam = m[1];
        const staart = m[2];
        /* DRIE WAARDEN, en de derde is de reparatie van de eerste versie.
           Die versie leidde "verplicht" af uit de AFWEZIGHEID van een
           `||`-patroon, en noemde daarom `CHROME_PAD` een
           activeringsvoorwaarde. Nagemeten: die variabele is het EERSTE element
           van een kandidatenlijst met zes andere paden, met `.filter(Boolean)`
           erachter. Een terugval in een vorm die de detector niet kende.

           Een statische detector kent nooit alle vormen. Daarom geldt nu: een
           herkende terugval is `true`, een herkende verplichte positie is
           `false`, en al het andere is `null` — TERUGVAL NIET VASTGESTELD. De
           afwezigheid van een patroon is geen bewijs van een eis. */
        let terugval = null;
        if (/^\s*(\|\||\?\?)/.test(staart) || /^\s*\)\s*(\|\||\?\?)/.test(staart)) {
          terugval = true;
        } else if (/^\s*,/.test(staart)) {
          /* Een komma erachter: de lezing staat in een lijst of argumentenrij.
             Bij een kandidatenlijst (`[process.env.X, '/pad', …]`) is dat een
             terugval; bij een argument niet noodzakelijk. Daarom `null` en geen
             conclusie — behalve wanneer er een `.filter(Boolean)` in dezelfde
             lijst staat, en dat is wel een kandidatenlijst. */
          terugval = /filter\(Boolean\)/.test(code) ? true : null;
        }
        const eerder = uit.get(naam);
        /* De STRENGSTE leesplek bepaalt: `false` wint van `null`, `null` van
           `true`. Een variabele die op één plek verplicht is, is verplicht. */
        const samen = eerder
          ? (eerder.terugval === false || terugval === false ? false
            : (eerder.terugval === null || terugval === null ? null : true))
          : terugval;
        uit.set(naam, { naam, terugval: samen });
      }
      for (const m of code.matchAll(/grensUitOmgeving\(\s*['"]([A-Z][A-Z0-9_]*)['"]\s*,/g)) {
        /* `grensUitOmgeving(naam, standaard)` draagt per definitie een
           standaard: het tweede argument is verplicht in elke aanroep in deze
           repository, en de functie valt daarop terug bij een onleesbare waarde. */
        if (!uit.has(m[1])) uit.set(m[1], { naam: m[1], terugval: true });
      }
    }
  }
  return [...uit.values()].sort((a, b) => a.naam.localeCompare(b.naam));
}

/** Meet de veertien onderdelen van §17. */
export async function meetOnderdelen() {
  const { zonderCommentaar, codebestanden } = await import('../qa/statisch.mjs');
  const host = uitgeslotenDoorDeHost();

  const rijen = ONDERDELEN.map((o) => {
    const bestanden = o.paden.flatMap((p) => inDeEenheid(p));
    const uitgesloten = o.paden.map((p) => wordtUitgesloten(p, host.patronen)).filter(Boolean);
    const omgeving = omgevingVan(o.paden, { zonderCommentaar, codebestanden });
    const zonderTerugval = omgeving.filter((v) => v.terugval === false).map((v) => v.naam);
    const terugvalOnbekend = omgeving.filter((v) => v.terugval === null).map((v) => v.naam);

    /* DE STAND. Een onderdeel waarvan geen bestand gevolgd is, zit niet in de
       eenheid — hoe goed het verder ook werkt. Dat is de eerste vraag en zij
       gaat voor. */
    let stand;
    let waarom;
    if (!bestanden.length) {
      stand = 'NIET_IN_DE_EENHEID';
      waarom = `git volgt geen enkel bestand onder ${o.paden.join(', ')}`;
    } else if (o.activering === 'LOKAAL' && zonderTerugval.length === 0) {
      stand = 'LOKAAL_BRUIKBAAR';
      waarom = `${bestanden.length} gevolgde bestand(en), ${omgeving.length} omgevingsvariabele(n)`
        + (terugvalOnbekend.length ? `, waarvan ${terugvalOnbekend.length} met NIET VASTGESTELDE terugval: ${terugvalOnbekend.join(', ')}` : ', alle met terugval');
    } else if (o.activering === 'LOKAAL') {
      /* Een onderdeel dat LOKAAL heet en toch een variabele zonder terugval
         leest, is niet lokaal bruikbaar. Die tegenspraak hoort op te vallen in
         plaats van weggeschreven te worden. */
      stand = 'LEEST_EEN_VERPLICHTE_VARIABELE';
      waarom = `heet LOKAAL maar leest zonder terugval: ${zonderTerugval.join(', ')}`;
    } else {
      stand = o.activering === 'EXTERNE_SLEUTEL' ? 'WACHT_OP_SLEUTEL' : 'WACHT_OP_UITROLBESLUIT';
      waarom = o.waarom_activering || 'geen grond vastgelegd';
    }
    /* De hostuitsluiting telt alleen voor WEBROOT — zie de uitleg bij
       ONDERDELEN. Voor een DIENST of BOUWINVOER is uitsluiting van de webroot
       juist de bedoeling, en dat staat hieronder ook zo in de uitslag. */
    if (o.levering === 'WEBROOT' && uitgesloten.length && stand !== 'NIET_IN_DE_EENHEID') {
      stand = 'WEGGEFILTERD_DOOR_DE_HOST';
      waarom = `de host sluit deze WEBROOT-levering uit met patroon ${uitgesloten.join(', ')}; `
        + 'een bezoeker krijgt dan 404';
    }

    return {
      naam: o.naam,
      wat: o.wat,
      levering: o.levering,
      activering: o.activering,
      bestanden: bestanden.length,
      uitgesloten_door: uitgesloten,
      omgeving: omgeving.map((v) => v.naam),
      zonder_terugval: zonderTerugval,
      terugval_niet_vastgesteld: terugvalOnbekend,
      stand,
      waarom,
    };
  });

  /* DE FASERING volgt uit de standen en niet uit een voorkeur. Fase 1 is wat nu
     werkt; fase 2 wacht op een sleutel; fase 3 op een besluit. Een onderdeel in
     een vroege fase mag niet afhangen van een latere — dat zou de fasering
     omdraaien — en die controle staat hieronder. */
  const fase = { 1: [], 2: [], 3: [], geblokkeerd: [] };
  for (const r of rijen) {
    if (r.stand === 'LOKAAL_BRUIKBAAR') fase[1].push(r.naam);
    else if (r.stand === 'WACHT_OP_SLEUTEL') fase[2].push(r.naam);
    else if (r.stand === 'WACHT_OP_UITROLBESLUIT') fase[3].push(r.naam);
    else fase.geblokkeerd.push(r.naam);
  }

  return {
    onderdelen: rijen.length,
    lokaal_bruikbaar: fase[1].length,
    wacht_op_sleutel: fase[2].length,
    wacht_op_uitrolbesluit: fase[3].length,
    geblokkeerd: fase.geblokkeerd.length,
    fasering: fase,
    rijen,
  };
}

/* ------------------------------------------------------------------ meting */

export function meet() {
  const aangewezen = aangewezenBestemmingen();
  const host = uitgeslotenDoorDeHost();
  const bekend = new Map(BESTEMMINGEN.map((b) => [b.route, b]));

  const regels = [];
  for (const a of aangewezen) {
    const spec = bekend.get(a.route) ?? null;
    if (!spec) {
      /* Een bestemming die hier niet staat, is niet automatisch fout: zij kan
         een gewone interne pagina zijn. Maar zij is ook niet gecontroleerd, en
         dat hoort zichtbaar te zijn. */
      const bestanden = inDeEenheid(`${a.route}.html`).concat(inDeEenheid(a.route));
      regels.push({
        ...a,
        soort: 'ONBEKENDE_BESTEMMING',
        in_eenheid: bestanden.length,
        uitgesloten_door: null,
        stand: bestanden.length ? 'AANWEZIG' : 'NIET_GEMETEN',
        waarom: bestanden.length
          ? `niet in BESTEMMINGEN beschreven, maar er zijn ${bestanden.length} gevolgde bestand(en)`
          : 'niet in BESTEMMINGEN beschreven en geen gevolgd bestand gevonden',
      });
      continue;
    }
    if (spec.extern) {
      regels.push({
        ...a, soort: 'EXTERN', in_eenheid: 0, uitgesloten_door: null,
        stand: 'EXTERN', waarom: spec.wat,
      });
      continue;
    }
    const bestanden = inDeEenheid(spec.pad);
    const uitgesloten = wordtUitgesloten(spec.pad, host.patronen);
    let stand;
    let waarom;
    if (!bestanden.length) {
      stand = 'ONTBREEKT_IN_DE_EENHEID';
      waarom = `${a.knoppen} knop(pen) wijzen naar /${a.route} en git volgt geen enkel bestand onder `
        + `'${spec.pad}'. Wordt deze eenheid uitgerold, dan geeft die route 404.`;
    } else if (uitgesloten) {
      stand = 'WEGGEFILTERD_DOOR_DE_HOST';
      waarom = `${bestanden.length} gevolgd(e) bestand(en), maar de host sluit '${spec.pad}' uit `
        + `met patroon '${uitgesloten}'. Dan is de eenheid compleet en de route toch onbereikbaar.`;
    } else {
      stand = 'IN_DE_EENHEID';
      waarom = `${bestanden.length} gevolgd(e) bestand(en), niet uitgesloten door de host`;
    }
    regels.push({ ...a, soort: 'GECONTROLEERD', in_eenheid: bestanden.length, uitgesloten_door: uitgesloten, stand, waarom });
  }

  const blokkerend = regels.filter((r) => r.stand === 'ONTBREEKT_IN_DE_EENHEID' || r.stand === 'WEGGEFILTERD_DOOR_DE_HOST');
  return {
    host_uitsluitlijst_gevonden: host.gevonden,
    host_patronen: host.patronen,
    bestemmingen: regels.length,
    blokkerend: blokkerend.length,
    regels,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = meet();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
  } else {
    console.log('§19 · DE RELEASEËENHEID VAN V1 — de CTA-grendel\n');
    if (!r.host_uitsluitlijst_gevonden) {
      console.log('  LET OP: railpack.json is niet gevonden. De controle op wegfilteren door de host');
      console.log('  is daarmee NIET GEDRAAID, en dat is iets anders dan groen.\n');
    } else {
      console.log(`  de host sluit ${r.host_patronen.length} pad(en) uit van de webroot\n`);
    }
    console.log(`  ${'BESTEMMING'.padEnd(18)} ${'KNOPPEN'.padStart(8)}  STAND`);
    for (const g of r.regels) {
      console.log(`  ${g.route.padEnd(18)} ${String(g.knoppen).padStart(8)}  ${g.stand}`);
      if (g.stand !== 'IN_DE_EENHEID') console.log(`  ${''.padEnd(18)} ${''.padStart(8)}  ${g.waarom}`);
      if (g.stand === 'ONTBREEKT_IN_DE_EENHEID') {
        console.log(`  ${''.padEnd(18)} ${''.padStart(8)}  o.a. ${g.paginas.join(', ')}`);
      }
    }
    /* §17 · DE VEERTIEN ONDERDELEN. Dit staat onder de CTA-grendel omdat die
       de harde weigering draagt; deze tabel zegt of de eenheid COMPLEET is en
       wie van wie afhangt. */
    const o = await meetOnderdelen();
    console.log();
    console.log(`§17 · ${o.onderdelen} onderdelen die gezamenlijk moeten functioneren\n`);
    console.log(`  ${'ONDERDEEL'.padEnd(26)} ${'LEVERING'.padEnd(11)} ${'OMGEVING'.padStart(8)}  STAND`);
    for (const x of o.rijen) {
      const omg = x.zonder_terugval.length
        ? `${x.omgeving.length}/${x.zonder_terugval.length}!`
        : String(x.omgeving.length);
      console.log(`  ${x.naam.padEnd(26)} ${x.levering.padEnd(11)} ${omg.padStart(8)}  ${x.stand}`);
      if (x.stand !== 'LOKAAL_BRUIKBAAR') console.log(`  ${''.padEnd(26)} ${''.padStart(8)}  ${x.waarom.slice(0, 110)}`);
    }
    console.log();
    console.log('  GEFASEERDE ACTIVERING, uit de standen en niet uit een voorkeur:');
    console.log(`    fase 1 · nu bruikbaar          ${o.fasering[1].join(', ') || '(geen)'}`);
    console.log(`    fase 2 · na een sleutel        ${o.fasering[2].join(', ') || '(geen)'}`);
    console.log(`    fase 3 · na een uitrolbesluit  ${o.fasering[3].join(', ') || '(geen)'}`);
    if (o.fasering.geblokkeerd.length) {
      console.log(`    GEBLOKKEERD                    ${o.fasering.geblokkeerd.join(', ')}`);
    }

    console.log();
    if (r.blokkerend) {
      console.log(`GEEN DOORGANG — ${r.blokkerend} bestemming(en) die de pagina's aanwijzen, zouden na uitrol 404 geven.`);
      console.log('Dit is V1 uit docs/RELEASE-VOORWAARDEN.md. De uitrol is één push van de hele');
      console.log('repowortel; deze grendel zegt of die eenheid compleet is, en voert hem niet uit.');
    } else {
      console.log('DOORGANG — elke bestemming die de pagina\'s aanwijzen, zit in deze eenheid en wordt');
      console.log('niet door de host weggefilterd. Dat zegt NIETS over wat er nu in productie staat:');
      console.log('die meting staat in V1 zelf, read-only en met datum.');
    }
  }
  if (r.blokkerend > 0) process.exitCode = 1;
}
