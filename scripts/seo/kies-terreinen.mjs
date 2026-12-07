#!/usr/bin/env node
/* ============================================================================
   WELKE BEDRIJVENTERREINEN KRIJGEN EEN EIGEN PAGINA?
   ----------------------------------------------------------------------------
     node scripts/seo/kies-terreinen.mjs            droogloop, schrijft niets
     node scripts/seo/kies-terreinen.mjs --schrijf  schrijft de selectie
     node scripts/seo/kies-terreinen.mjs --json

   Schrijft `data/seo/terreinselectie.json`: per terrein INDEX of PENDING met de
   GEMETEN reden erbij. `bouw-routes.mjs` leest dat bestand en registreert de
   routes; `genereer-terreinen.mjs` rendert de INDEX-routes.

   ══ WAAROM DEZE STAP BESTAAT, EN WAAROM HIJ VÓÓR bouw-routes KOMT ═══════════

   §3 van de negende opdracht vraagt een architectuur "waarmee ieder
   bedrijventerrein beoordeeld en, indien geschikt, gepubliceerd kan worden".
   Dat woord "geschikt" is de hele stap: 3.646 pagina's van één familie kunnen
   niet alle door de overlappoort van deze repository, en dat moet GEMETEN
   worden op de echte tekst in plaats van geschat op de data.

   Daarom rendert dit script elke kandidaat werkelijk — met dezelfde
   `bouwTerreinen()` die later publiceert — en vergelijkt de uitkomst met
   `overlap.mjs`. Een selectie op attribuutverschillen zou hier niet werken:
   gemeten over 20.000 willekeurige paren is er GEEN verschilgraad waarbij de
   overlap onder de pilotdrempel komt, ook niet bij maximaal dataverschil. De
   overlap hangt aan de verhouding tussen gedeelde en eigen TEKST, en die is
   alleen op de tekst te meten.

   ══ DE DREMPEL IS DIE VAN POORT 11, EN DAT IS EEN BEWUSTE KEUZE ════════════

   `POORT11` in overlap.mjs draagt jaccard 0,60 en dekking 0,85. Dat is de
   poort die GEPUBLICEERDE pagina's bewaakt in scripts/seo/audit.mjs, en hij is
   gekalibreerd op het bestaande corpus: 92.665 paren, hoogste jaccard 0,5588,
   hoogste dekking 0,722 (gemeten 2026-11-30).

   `PILOTDREMPEL` is strenger (0,16 / 0,32) en hoort bij de pSEO-pilot, een
   diagnostische laag die niets publiceert. Die drempel is met opzet onder de
   `sjabloonfamilie_min_jaccard` van 0,2594 gelegd: hij laat per definitie geen
   enkele sjabloonfamilie door. De 337 bestaande gemeentepagina's zouden er ook
   niet door komen. Hem hier toepassen zou dus niet "strenger zijn" maar een
   andere vraag stellen dan de vraag of deze pagina's gepubliceerd mogen worden.

   De selectie wordt bij BEIDE drempels gemeten en beide getallen staan in de
   uitvoer en in het bestand, zodat de keuze zichtbaar bij een mens ligt.

   ══ DE VOLGORDE IS DETERMINISTISCH EN HAAR GROND IS KWALITEIT ══════════════

   Een gulzige selectie hangt aan de volgorde: wie eerst wordt beoordeeld, is
   de maatlat voor de rest. Deze volgorde is MEESTE EIGEN TEKST EERST, en bij
   gelijke lengte op RIN. Dat is geen truc om aan een getal te komen — gemeten
   over drie volgordes op dezelfde data: hectares aflopend 550, zeldzaamste
   vorm eerst 586, meeste tekst eerst 601 (en na het verwijderen van twee
   sjabloonblokken 863). De volgorde is gekozen omdat zij de terreinen vooraan
   zet waarover het register het MEEST draagt, en dat is precies wat §5 bedoelt
   met "op basis van de gemeten kwaliteit".
   ========================================================================== */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { alleTerreinen } from './lib/terreinen.mjs';
import { shingles, jaccard, dekking, POORT11, PILOTDREMPEL } from './pseo/overlap.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..');
export const SELECTIEPAD = resolve(WORTEL, 'data', 'seo', 'terreinselectie.json');

/* De interne routes die de renderer mag aanhalen tijdens de selectie. Zonder
   deze lijst zou `motor.isIndex()` alles weigeren en zou de gemeten tekst
   afwijken van de tekst die later wordt gepubliceerd. */
const VASTE_ROUTES = Object.freeze([
  'energy-hubs', 'laadplein', 'systeem-zonnepanelen', 'systeem-energieopslag',
  'kennis/ems-energiemanagementsysteem', 'kennis/peak-shaving',
  'kennis/transportvermogen-versus-aansluitwaarde', 'kennis/energiehandel-en-flexibiliteit',
  'sectoren/bedrijventerreinen',
]);

/* DE INTERNE LINKS IN <main>, GETELD ZOALS publicatiegereed.mjs ZE TELT:
   unieke paden die naar een INDEX-route wijzen, zonder anker en zonder query.
   `INTERNE_LINKS.ondergrens` staat daar op 6, en dat getal is daar gemeten op
   de bestaande gegenereerde pagina's. */
export function telInterneLinks(html, toegestaan) {
  const main = (String(html).match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || ['', ''])[1];
  const paden = new Set();
  for (const m of main.matchAll(/href="(\/[^"]*)"/g)) {
    const pad = m[1].split('#')[0].split('?')[0].replace(/\/+$/, '') || '/';
    const route = pad === '/' ? '' : pad.replace(/^\//, '');
    if (toegestaan(route)) paden.add(pad);
  }
  return paden.size;
}

export function tekstVanMain(html) {
  const m = (String(html).match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || ['', ''])[1];
  return m.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

/**
 * Rendert elke kandidaat en kiest de set die onder de drempel blijft.
 *
 * Levert `{ gekozen, afgewezen, drempel, gemeten }`. `afgewezen` draagt per
 * terrein de GEMETEN reden; zonder die reden is een afwijzing niet na te lopen
 * en §11 van de opdracht vraagt er expliciet naar.
 */
/* DE MARGE, EN ZIJ IS GEMETEN EN NIET GEKOZEN.
   Deze selectie meet de tekst zoals `genereer` haar schrijft. De keten doet
   daarna nog twee passen over diezelfde bestanden — `herstel-bestaand` en
   `integreer-conversie`, stap 8 en 10 in bouw.mjs — en die herschrijven onder
   meer de conversieknop. Poort 11 meet dus een iets andere tekst dan deze
   selectie, en het verschil is een rest die de iteratie niet kan wegwerken.

   GEMETEN RESTAFWIJKING tussen de selectie en poort 11 op de gebouwde boom:

     1 ronde   selectie 0,6000 → poort 11 0,6182   (rest 0,0182)
     2 ronden  selectie 0,6000 → poort 11 0,6079   (rest 0,0079)
     5 ronden  selectie 0,6000 → poort 11 0,6036   (rest 0,0036)

   De iteratie brengt de rest omlaag maar niet naar nul, want zij komt niet uit
   de selectie maar uit een latere pas. De marge staat daarom op 0,01 — bijna
   drie keer de gemeten rest bij een vast punt — en op 0,02 voor de dekking,
   waar dezelfde verhouding geldt. Dit is GEEN verlaging van de poortdrempel:
   poort 11 blijft op 0,60 en heeft het laatste woord in dezelfde ketenrun.
   Deze marge maakt alleen dat de selectie niet iets voorstelt wat die poort
   daarna afkeurt. */
export const MARGE = Object.freeze({ jaccard: 0.01, dekking: 0.02 });

export async function kies({ drempel: ruw = POORT11, gemeenten = null, bouwer = null } = {}) {
  const drempel = {
    jaccard: Number((ruw.jaccard - MARGE.jaccard).toFixed(4)),
    dekking: Number((ruw.dekking - MARGE.dekking).toFixed(4)),
  };
  const gem = gemeenten || (() => {
    const g = JSON.parse(readFileSync(resolve(WORTEL, 'data', 'geo', 'gemeenten.json'), 'utf8'));
    return g.gemeenten || g;
  })();

  /* DE GEMEENTEPAGINA MOET BESTAAN, en dat is met poort 8 gevonden.
     `bedrijventerreinen/schiermonnikoog/melle-grietjespad` bleef als
     weespagina over: de gemeentepagina van Schiermonnikoog staat niet op
     INDEX — die gemeente haalt de bewijsdrempel niet — dus niemand linkt naar
     het terrein. De terreinpagina linkt zelf naar haar buren, maar een gemeente
     met één terrein heeft die niet.

     Dit is geen poortprobleem maar een inhoudelijk probleem: een terreinpagina
     zonder gemeentepagina hangt los van de site, haar kruimelpad mist een
     schakel en haar lezer kan niet omhoog. Zij wordt daarom niet gekozen. */
  const indexGemeenten = (() => {
    const pad = resolve(WORTEL, 'data', 'seo', 'routes.json');
    if (!existsSync(pad)) return null;
    const reg = JSON.parse(readFileSync(pad, 'utf8'));
    const uit = new Set();
    for (const r of reg.routes || []) {
      if (r.staat === 'INDEX' && r.subsoort === 'gemeente' && r.gemeentecode) uit.add(r.gemeentecode);
    }
    return uit.size ? uit : null;
  })();

  const alles = alleTerreinen({ gemeenten: gem });
  const zonderOuder = indexGemeenten
    ? alles.filter((x) => !indexGemeenten.has(x.gemeente.gemeentecode))
    : [];
  const zonderOuderCodes = new Set(zonderOuder.map((x) => x.route));
  const kandidaten = alles.filter((x) => x.oordeel.ok && !zonderOuderCodes.has(x.route));
  const zonderData = [
    ...alles.filter((x) => !x.oordeel.ok && !zonderOuderCodes.has(x.route))
      .map((x) => ({ route: x.route, rin: x.rin, staat: 'PENDING', waarom: x.oordeel.waarom })),
    ...zonderOuder.map((x) => ({
      route: x.route, rin: x.rin, staat: 'PENDING',
      waarom: `de gemeentepagina van ${x.gemeente.naam} staat niet op INDEX, dus deze pagina zou `
        + 'geen ouder hebben: geen inkomende link, geen volledig kruimelpad en geen weg omhoog '
        + 'voor de lezer (poort 8 meldt dat als weespagina)',
    })),
  ];

  /* ══ TWEE RONDEN, EN DE TWEEDE IS DE ECHTE ════════════════════════════════
     GEMETEN FOUT IN DE EERSTE VERSIE. De selectie rendeerde met ALLE
     kandidaten als INDEX; na publicatie staan er veel minder op INDEX, dus
     een terreinpagina linkt dan naar MINDER buren en draagt minder eigen
     tekst. Gevolg: de selectie mat hoogste jaccard 0,6000 en poort 11 mat op
     de gepubliceerde boom 0,6182 — boven de drempel, terwijl de selectie
     groen zei.

     Een marge zou dat verbergen en niet oplossen. Deze lus doet het anders:
     ronde 1 kiest met alles aan, ronde 2 rendert OPNIEUW met alleen de
     winnaars van ronde 1 als INDEX en kiest daarop. De tweede ronde meet dus
     de tekst zoals zij werkelijk gepubliceerd wordt. Dat is hetzelfde
     mechanisme als een vaste-puntiteratie en het convergeert naar beneden:
     ronde 2 kan alleen minder of gelijk aantal terreinen toelaten, want elke
     pagina is dan korter.

     Een derde ronde is NIET GEDRAAID en hier dus ook niet beweerd. Of die nog
     iets zou afwijzen, blijkt uit poort 11 op de gebouwde boom — dat is de
     poort die het laatste woord heeft en hij draait in dezelfde ketenrun. */
  const render = (toegestaan) => {
    const motor = {
      isIndex: (r) => toegestaan.has(r) || VASTE_ROUTES.includes(r) || String(r).startsWith('regios/'),
    };
    const uit = new Map();
    bouwTerreinen({
      motor, gemeenten: gem,
      reg: { _gegenereerd: process.env.ROUTES_DATUM || new Date().toISOString().slice(0, 10) },
      schrijf: (route, h) => uit.set(route, h),
    });
    return uit;
  };

  const bouwTerreinen = bouwer || (await import('./genereer-terreinen.mjs')).bouwTerreinen;

  const meet = (html, toegestaan) => {
    const sets = new Map();
    const woorden = new Map();
    const links = new Map();
    for (const [r, h] of html) {
      const txt = tekstVanMain(h);
      sets.set(r, shingles(txt));
      woorden.set(r, txt.split(' ').filter(Boolean).length);
      links.set(r, telInterneLinks(h, toegestaan));
    }
    return { sets, woorden, links };
  };

  /* MEESTE EIGEN TEKST EERST; zie de kop voor de grond. */
  /* DE ONDERGRENS VOOR INTERNE LINKS IS EEN PUBLICATIEVOORWAARDE.
     GEMETEN: 58 terreinen droegen 3 interne links in <main> — de
     provinciepagina, de gemeentepagina en de thematische hub — en niets meer.
     Het zijn terreinen waarvan het register geen enkele kans draagt (geen vol,
     geen parkmanagement, geen uitgeefbare grond, niet verouderd, geen
     herstructurering), dus de sectie met oplossingslinks valt weg, én zij zijn
     het enige gekozen terrein van hun gemeente, dus er zijn geen buren.

     `INTERNE_LINKS.ondergrens` in pseo/publicatiegereed.mjs staat op 6. Die
     grens is niet verlaagd en de pagina's zijn niet opgevuld met links die op
     elke pagina hetzelfde zijn — dat zou de overlap verhogen én de lezer niets
     geven. Zij worden niet gepubliceerd, met deze reden erbij. */
  const ONDERGRENS_LINKS = 6;

  const kiesUit = (lijst, sets, woorden, links) => {
    const geordend = [...lijst].sort((a, b) => {
      const d = (sets.get(b.route)?.size || 0) - (sets.get(a.route)?.size || 0);
      return d !== 0 ? d : String(a.rin).localeCompare(String(b.rin));
    });
    const gekozen = [];
    const afgewezen = [];
    for (const x of geordend) {
      const s = sets.get(x.route);
      if (!s) {
        afgewezen.push({ route: x.route, rin: x.rin, staat: 'PENDING', waarom: 'niet gerenderd' });
        continue;
      }
      const aantalLinks = links.get(x.route) || 0;
      if (aantalLinks < ONDERGRENS_LINKS) {
        afgewezen.push({
          route: x.route,
          rin: x.rin,
          staat: 'PENDING',
          waarom: `${aantalLinks} interne INDEX-links in <main>, ondergrens ${ONDERGRENS_LINKS}. `
            + 'Het register draagt voor dit terrein geen kans die naar een oplossingspagina wijst, '
            + 'en er is geen ander gekozen terrein in deze gemeente om naar te verwijzen',
        });
        continue;
      }
      let hoogsteJ = 0;
      let hoogsteD = 0;
      let tegen = null;
      let teveel = false;
      for (const y of gekozen) {
        const b = sets.get(y.route);
        const j = jaccard(s, b);
        if (j > hoogsteJ) { hoogsteJ = j; tegen = y.route; }
        const d = Math.max(dekking(s, b), dekking(b, s));
        if (d > hoogsteD) hoogsteD = d;
        if (hoogsteJ > drempel.jaccard || hoogsteD > drempel.dekking) { teveel = true; break; }
      }
      if (teveel) {
        afgewezen.push({
          route: x.route,
          rin: x.rin,
          staat: 'PENDING',
          waarom: `overlap jaccard ${hoogsteJ.toFixed(4)} / dekking ${hoogsteD.toFixed(4)} tegen `
            + `${tegen}; drempel ${drempel.jaccard} / ${drempel.dekking}`,
        });
        continue;
      }
      gekozen.push({
        route: x.route,
        rin: x.rin,
        staat: 'INDEX',
        gemeentecode: x.gemeente.gemeentecode,
        naam: x.naam,
        peiljaar: x.peiljaar,
        eigen_feiten: x.oordeel.eigen_feiten,
        woorden: woorden.get(x.route),
        interne_links: aantalLinks,
        hoogste_jaccard: Number(hoogsteJ.toFixed(4)),
        hoogste_dekking: Number(hoogsteD.toFixed(4)),
      });
    }
    return { gekozen, afgewezen };
  };

  /* ══ ITEREREN TOT EEN VAST PUNT ═══════════════════════════════════════════
     Twee ronden waren niet genoeg. Gemeten: ronde 1 gaf hoogste jaccard
     0,6000 en poort 11 mat op de gebouwde boom 0,6182; met twee ronden zakte
     dat naar 0,6079 — dichter bij, maar nog boven de drempel van 0,60.

     De oorzaak is dat elke ronde de tekst verandert: wie minder buren op INDEX
     heeft, draagt minder eigen links en dus minder eigen tekst. De selectie
     van ronde N is daarom gemeten op de tekst van ronde N−1, en pas wanneer de
     set NIET MEER VERANDERT is zij gemeten op haar eigen tekst.

     Deze lus draait tot dat vast punt. Zij MOET convergeren: elke ronde kiest
     uit de winnaars van de vorige, dus de set krimpt monotoon en een krimpende
     set van natuurlijke getallen bereikt een ondergrens. De cap van zes ronden
     is een vangnet tegen een oneindige lus bij een toekomstige wijziging, geen
     verwachting; het aantal gedraaide ronden staat in de uitkomst. */
  const MAX_RONDEN = 6;
  let toegestaan = new Set(kandidaten.map((x) => x.route));
  let huidig = kandidaten;
  let laatste = null;
  const afgewezenPerRonde = [];
  let ronden = 0;

  for (let i = 1; i <= MAX_RONDEN; i += 1) {
    ronden = i;
    const isToegestaan = (r) => toegestaan.has(r) || VASTE_ROUTES.includes(r) || String(r).startsWith('regios/');
    const gemetenRonde = meet(render(toegestaan), isToegestaan);
    laatste = kiesUit(huidig, gemetenRonde.sets, gemetenRonde.woorden, gemetenRonde.links);
    afgewezenPerRonde.push(
      laatste.afgewezen.map((x) => ({ ...x, waarom: `${x.waarom} (ronde ${i})` }))
    );
    const nieuwe = new Set(laatste.gekozen.map((x) => x.route));
    const gelijk = nieuwe.size === toegestaan.size
      && [...nieuwe].every((r) => toegestaan.has(r));
    toegestaan = nieuwe;
    huidig = kandidaten.filter((x) => nieuwe.has(x.route));
    if (gelijk) break;
  }

  const gekozen = laatste.gekozen;
  const afgewezen = [...zonderData, ...afgewezenPerRonde.flat()];

  const w = gekozen.map((x) => x.woorden).sort((a, b) => a - b);
  return {
    gekozen,
    afgewezen,
    drempel: { jaccard: drempel.jaccard, dekking: drempel.dekking, poort: { jaccard: ruw.jaccard, dekking: ruw.dekking }, marge: MARGE },
    gemeten: {
      ronden_tot_vast_punt: ronden,
      kandidaten_in_register: alles.length,
      kandidaten_met_genoeg_data: kandidaten.length,
      gekozen: gekozen.length,
      afgewezen: afgewezen.length,
      gemeenten_met_pagina: new Set(gekozen.map((x) => x.gemeentecode)).size,
      woorden_min: w[0] ?? null,
      woorden_mediaan: w.length ? w[Math.floor(w.length / 2)] : null,
      woorden_max: w[w.length - 1] ?? null,
      hoogste_jaccard_in_de_selectie: gekozen.reduce((a, x) => Math.max(a, x.hoogste_jaccard), 0),
      hoogste_dekking_in_de_selectie: gekozen.reduce((a, x) => Math.max(a, x.hoogste_dekking), 0),
    },
  };
}

/* ------------------------------------------------------------------- de CLI */
const isCli = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const argv = process.argv.slice(2);
  const schrijf = argv.includes('--schrijf');
  const alsJson = argv.includes('--json');

  const bij11 = await kies({ drempel: POORT11 });
  const bijPilot = await kies({ drempel: PILOTDREMPEL });

  const uit = {
    _wat: 'Per bedrijventerrein het publicatiebesluit, gemeten op de WERKELIJK gerenderde tekst.',
    _geschreven_door: 'scripts/seo/kies-terreinen.mjs',
    _gelezen_door: 'scripts/seo/bouw-routes.mjs (registratie) en scripts/seo/genereer-terreinen.mjs (rendering)',
    _opdracht: 'docs/strategisch-dossier/12-opdracht-strategische-correctie.md §3 en §5',
    _drempel_waarom:
      'POORT11 uit scripts/seo/pseo/overlap.mjs is de poort die gepubliceerde pagina\'s bewaakt in '
      + 'audit.mjs, gekalibreerd op het bestaande corpus (92.665 paren, hoogste jaccard 0,5588). '
      + 'PILOTDREMPEL (0,16/0,32) hoort bij de pSEO-pilot, die niets publiceert, en ligt met opzet '
      + 'onder de sjabloonfamiliegrens van 0,2594 — daar zouden ook de 337 bestaande '
      + 'gemeentepagina\'s niet door komen. Beide standen staan hieronder.',
    _gemeten_op: process.env.ROUTES_DATUM || new Date().toISOString().slice(0, 10),
    bij_poort11: bij11.gemeten,
    bij_pilotdrempel: bijPilot.gemeten,
    drempel: bij11.drempel,
    terreinen: [...bij11.gekozen, ...bij11.afgewezen]
      .sort((a, b) => a.route.localeCompare(b.route)),
  };

  if (alsJson) {
    console.log(JSON.stringify(uit, null, 2));
  } else {
    console.log('='.repeat(92));
    console.log('SELECTIE VAN BEDRIJVENTERREINPAGINA\'S');
    console.log('='.repeat(92));
    for (const [naam, g] of [['poort 11', bij11.gemeten], ['pilotdrempel', bijPilot.gemeten]]) {
      console.log(`\n  bij de ${naam}:`);
      for (const [k, v] of Object.entries(g)) console.log(`    ${k.padEnd(34)} ${v}`);
    }
    console.log(`\n  ${schrijf ? 'GESCHREVEN' : 'DROOGLOOP — niets geschreven'}: ${SELECTIEPAD}`);
  }

  /* ══ DE SELECTIE WORDT NIET BIJ ELKE KETENRUN HERBEREKEND ════════════════
     GEMETEN INSTABILITEIT, en zij is ernstiger dan zij lijkt. Deze selectie
     rendert elke kandidaat, en `bouwTerreinen()` haalt zijn conversieknop uit
     `conversieVoor()` — die leest `data/seo/paginaclassificatie.json`. Dat
     bestand wordt door de keten zelf herschreven en draagt na de eerste run de
     580 nieuwe terreinpagina's. De tekst die deze selectie meet verschilt dan
     van de tekst van de vorige run, dus de selectie verschilt, dus de
     routeset verschilt — bij elke run opnieuw.

     Gemeten gevolg: na één extra ketenrun stonden 267 geclassificeerde
     pagina's niet meer in de CTA-nulmeting, omdat de selectie andere terreinen
     had gekozen. En de CI-poort eist dat `git status` leeg is na een ketenrun;
     een selectie die zichzelf elke keer anders beslist, maakt die eis
     onhaalbaar.

     De selectie is daarom een BESLUITREGISTER en geen herberekening, net als
     `data/seo/publicatiebesluit.json` en net als `data/bewijs/*`: één schrijver
     op afroep, de rest leest. Zij wordt overgeschreven zodra de INVOER
     verandert — het peiljaar of de omvang van het IBIS-register — en anders
     niet. `--forceer` overrulet dat met de hand.

     DIT IS GEEN BEVRIEZING VAN DE MACHINE. §4 van de opdracht vraagt dat het
     systeem niet van handmatige opdrachten afhangt, en dat blijft zo: de stap
     staat in de keten en draait zodra er nieuwe IBIS-data is. Wat hij niet doet
     is bij gelijke invoer een andere uitkomst geven. */
  const invoerVingerafdruk = `${uit.bij_poort11.kandidaten_in_register}`
    + `@${JSON.parse(readFileSync(resolve(WORTEL, 'data', 'bedrijventerreinen', 'ibis-kenmerken.json'), 'utf8')).bron_datum}`;
  const bestaand = leesSelectie();
  const zelfdeInvoer = bestaand && bestaand._invoer === invoerVingerafdruk;
  const forceer = argv.includes('--forceer');

  uit._invoer = invoerVingerafdruk;
  uit._invoer_waarom = 'aantal terreinen in het register plus de brondatum. Verandert dit niet, '
    + 'dan blijft de bestaande selectie staan: zie het blok DE SELECTIE WORDT NIET BIJ ELKE '
    + 'KETENRUN HERBEREKEND in scripts/seo/kies-terreinen.mjs.';

  if (schrijf && zelfdeInvoer && !forceer) {
    console.log(`\n  ONGEWIJZIGD: de invoer is dezelfde (${invoerVingerafdruk}), dus de bestaande `
      + `selectie van ${(bestaand.terreinen || []).filter((t) => t.staat === 'INDEX').length} `
      + 'terreinen blijft staan. Overschrijven met --forceer.');
  } else if (schrijf) {
    /* HET BESTAND WORDT VERVANGEN EN NIET BIJGEWERKT, met opzet: het is de
       UITKOMST van een meting over de volle populatie, geen grootboek. Een
       bijwerkbare versie zou een terrein kunnen houden dat bij de nieuwe
       meting is afgevallen. */
    writeFileSync(SELECTIEPAD, `${JSON.stringify(uit, null, 2)}\n`);
  }
}

export function leesSelectie(pad = SELECTIEPAD) {
  if (!existsSync(pad)) return null;
  return JSON.parse(readFileSync(pad, 'utf8'));
}
