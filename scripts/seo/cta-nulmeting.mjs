#!/usr/bin/env node
/* ============================================================================
   CTA-NULMETING — de onveranderlijke historische stand, vóór elke integratie
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/seo/cta-nulmeting.mjs --boom <pad>            droogloop
     node scripts/seo/cta-nulmeting.mjs --boom <pad> --schrijf   schrijf het weg
     node scripts/seo/cta-nulmeting.mjs --controle              vergelijk met schijf

   WAAROM DIT BESTAAT, en het is geen administratie.

   `data/seo/paginaclassificatie.json` droeg in `cta_huidig` de knoppen zoals
   zij OP DIT MOMENT op schijf staan. Een toets eist dat dat bestand gelijk is
   aan een verse generatorrun. Zodra de conversie-integratie 395 knoppen had
   herschreven, nam de volgende generatorrun die herschreven knoppen over als
   "huidige CTA" — en daarmee legde de classificatie haar eigen uitvoer vast
   als beginsituatie.

   DE SCHADE IS CONCREET EN GEMETEN. Het veld `publicatiestatus` leidt zijn
   waarde af uit `cta_huidig`. Na de integratie kon het dus niet meer
   uitdrukken dat een pagina verbetering NODIG had: de pagina was immers al
   verbeterd. Van "349 pagina's zijn aangesloten" naar "349 pagina's waren al
   goed" is één generatorrun, zonder dat één toets omvalt.

   DIT BESTAND IS DE TEGENHANGER. Het legt per pagina vast wat er stond
   VOORDAT deze repository er een knop in herschreef, met de commit erbij
   waaruit dat is gelezen. Het wordt NIET door de classificatiegenerator
   geschreven; `classificeer.mjs` leest het alleen.

   DE HERKOMST STAAT ER PER PAGINA BIJ, en dat is de kern van de afspraak:

     GIT_BOOM          gelezen uit een uitgepakte git-boom waarin geen enkele
                       pagina `data-conversie` draagt. Dit is de sterkste
                       grond: de integratie had daar nog niet gelopen.
     DATA_CTA_ORIGINEEL  gelezen uit het attribuut dat de integratiepas zelf
                       heeft achtergelaten. Betrouwbaar, maar zwakker: het
                       bewaart alleen de href en de tekst van de ENE knop die
                       is herschreven, niet de hele knoppenlijst.
     ONBEKEND          niet te reconstrueren. Er wordt dan NIETS ingevuld.
                       Een verzonnen beginsituatie is erger dan een lege.

   WAT HIER MET OPZET NIET GEBEURT: een beginsituatie afleiden uit de huidige
   stand wanneer de pagina aangesloten is. Dat is precies de cirkel die dit
   bestand doorbreekt.
   ========================================================================== */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

import { leesPagina, zoekPaginas, urlVoor, WORTEL } from './classificeer.mjs';

export const NULMETINGPAD = join(WORTEL, 'data', 'seo', 'cta-nulmeting.json');

/** De gronden waarop een oorspronkelijke stand kan zijn vastgesteld. */
export const HERKOMST = {
  GIT_BOOM: 'GIT_BOOM',
  DATA_CTA_ORIGINEEL: 'DATA_CTA_ORIGINEEL',
  /* ONAANGETAST is een eigen grond en niet hetzelfde als GIT_BOOM, ook al
     levert het dezelfde waarde op. Hier is van de HUIDIGE schijf gelezen, en
     dat mag alleen wanneer de pagina bewijsbaar niet is aangeraakt — zij
     draagt geen `data-conversie`. Een eerste versie van dit bestand zette
     hier GIT_BOOM, en dat was een onwaar label: er was geen boom gelezen. */
  ONAANGETAST: 'ONAANGETAST',
  /* NA_DE_NULMETING is de grond voor een pagina die op de nulmetingscommit
     NIET BESTOND. Zij is nodig omdat het model hierboven stilzwijgend aannam
     dat de paginavoorraad vast staat: elke pagina bestond vóór de integratie
     en is daarna hoogstens herschreven. Een pagina die ná de integratie wordt
     GEBOREN valt dan tussen de gronden in. ONAANGETAST past niet — die eist
     dat de pagina geen `data-conversie` draagt, en een nieuwe pagina draagt
     haar conversieweg vanaf de eerste regel. ONBEKEND past ook niet: dat zegt
     "niet te reconstrueren", terwijl hier juist exact bekend is wat er stond,
     namelijk niets.

     De lijst is daarom [] en niet null. "Nul knoppen" is voor een pagina die
     niet bestond geen aanname maar de letterlijke stand, en die lege lijst is
     narekenbaar: het bestand komt niet voor in `_boom_sha`.

     ZONDER DEZE GROND BLOKKEERT DE NULMETING ELKE NIEUWE PAGINA. Dat is geen
     theorie: `subsidies/sprila.html` liep erop vast. De poort die eist dat de
     nulmeting geen aangesloten knop draagt is juist — maar met alleen de drie
     oude gronden kon een nieuwe pagina óf die poort breken (ONAANGETAST met
     haar echte knoppen) óf de classificatie op 'onbekend' zetten. */
  NA_DE_NULMETING: 'NA_DE_NULMETING',
  ONBEKEND: 'ONBEKEND',
};

/* Het attribuut dat de integratiepas achterlaat. Deze lezer staat hier en
   niet in integreer-conversie.mjs, omdat die pas SCHRIJFT en dit LEEST; de
   naam van het attribuut is het enige dat zij delen. */
const KNOP_MET_ORIGINEEL =
  /<a\b[^>]*class="[^"]*\bve-btn\b[^"]*"[^>]*data-cta-origineel="([^"]*)"[^>]*>/i;
const TEKST_ORIGINEEL = /data-cta-tekst-origineel="([^"]*)"/i;

function ontdoe(s) {
  return String(s == null ? '' : s)
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/**
 * De oorspronkelijke knoppen van één pagina uit een BOOM zonder integratie.
 *
 * Er wordt hard geweigerd wanneer die boom wél integratie draagt: dan is hij
 * geen nulmeting en zou deze functie de herschreven knop als oorspronkelijk
 * vastleggen.
 */
export function uitGitBoom(bestand, boom) {
  const pad = join(boom, bestand);
  if (!existsSync(pad)) return null;
  const html = readFileSync(pad, 'utf8');
  if (html.includes('data-conversie=')) {
    throw new Error(
      `${bestand} in ${boom} draagt al data-conversie; die boom is geen nulmeting`,
    );
  }
  const p = leesPagina(bestand, boom);
  return {
    knoppen: p.knoppen.map((k) => ({ href: k.href, tekst: k.tekst })),
    heeft_formulier: p.heeft_formulier,
    doorverwijzing: p.doorverwijzing || null,
  };
}

/**
 * De oorspronkelijke knop uit het attribuut dat de pas heeft achtergelaten.
 *
 * Dit levert ÉÉN knop en niet de lijst — en dat verschil wordt in het
 * resultaat benoemd, zodat niemand een gedeeltelijke reconstructie voor een
 * volledige aanziet.
 */
export function uitDataAttribuut(bestand, wortel = WORTEL) {
  const pad = join(wortel, bestand);
  if (!existsSync(pad)) return null;
  const html = readFileSync(pad, 'utf8');
  const m = KNOP_MET_ORIGINEEL.exec(html);
  if (!m) return null;
  const tag = m[0];
  const tekst = (TEKST_ORIGINEEL.exec(tag) || [])[1];
  return {
    knoppen: [{ href: ontdoe(m[1]), tekst: tekst == null ? null : ontdoe(tekst) }],
    volledig: false,
  };
}

/**
 * De nulmeting voor alle pagina's.
 *
 * `boom` is een uitgepakte git-boom van vóór de integratie, of null. Zonder
 * boom valt elke aangesloten pagina terug op het attribuut, en elke
 * niet-aangesloten pagina op haar huidige stand — want daar HEEFT niets
 * ingegrepen, en dan is de huidige stand de oorspronkelijke.
 */
export function bouwNulmeting({ boom = null, wortel = WORTEL, boomSha = null } = {}) {
  const paginas = [];
  for (const bestand of zoekPaginas(wortel)) {
    const url = urlVoor(bestand);
    const nu = readFileSync(join(wortel, bestand), 'utf8');
    const isAangesloten = nu.includes('data-conversie=');

    let herkomst = HERKOMST.ONBEKEND;
    let stand = null;
    let volledig = false;

    if (boom) {
      const uit = uitGitBoom(bestand, boom);
      if (uit) { stand = uit; herkomst = HERKOMST.GIT_BOOM; volledig = true; }
      else if (!existsSync(join(boom, bestand))) {
        /* De pagina bestaat NU wel en in de boom niet. Dan is haar
           oorspronkelijke stand niet onbekend maar leeg, en dat is hier
           gemeten en niet aangenomen: het bestand komt in die boom niet voor.
           Deze tak staat vóór de attribuut- en de huidige-schijftak, want
           beide zouden een stand uit het HEDEN invullen voor een pagina die
           toen niet bestond. */
        stand = { knoppen: [], heeft_formulier: false, doorverwijzing: null };
        herkomst = HERKOMST.NA_DE_NULMETING;
        volledig = true;
      }
    }
    if (!stand && isAangesloten) {
      const uit = uitDataAttribuut(bestand, wortel);
      if (uit) { stand = uit; herkomst = HERKOMST.DATA_CTA_ORIGINEEL; volledig = false; }
    }
    if (!stand && !isAangesloten) {
      /* NIET AANGESLOTEN betekent: deze repository heeft hier niets
         herschreven. De huidige stand IS dan de oorspronkelijke, en dat is
         geen cirkel — het is de afwezigheid van een ingreep. */
      const p = leesPagina(bestand, wortel);
      stand = {
        knoppen: p.knoppen.map((k) => ({ href: k.href, tekst: k.tekst })),
        heeft_formulier: p.heeft_formulier,
        doorverwijzing: p.doorverwijzing || null,
      };
      herkomst = HERKOMST.ONAANGETAST;
      volledig = true;
    }

    paginas.push({
      url,
      bestand,
      herkomst,
      volledig,
      /* Bij ONBEKEND blijft dit met opzet null in plaats van een lege lijst:
         "geen knoppen" en "niet vastgesteld" zijn twee verschillende
         beweringen, en een lege lijst leest als de eerste. */
      cta_oorspronkelijk: stand ? stand.knoppen : null,
      heeft_formulier_oorspronkelijk: stand && 'heeft_formulier' in stand ? stand.heeft_formulier : null,
      doorverwijzing_oorspronkelijk: stand && 'doorverwijzing' in stand ? stand.doorverwijzing : null,
      aangesloten_bij_meting: isAangesloten,
    });
  }
  paginas.sort((a, b) => a.url.localeCompare(b.url, 'nl'));

  return {
    _wat: 'De CTA-stand van elke pagina VOORDAT de conversie-integratie er een knop in herschreef.',
    _regel:
      'Dit bestand wordt NIET door scripts/seo/classificeer.mjs geschreven. Het is de '
      + 'historische nulmeting en mag alleen veranderen wanneer er pagina\'s BIJ komen, '
      + 'nooit voor een pagina die er al in staat. scripts/seo/test/cta-nulmeting.test.mjs '
      + 'bewaakt dat.',
    _boom_sha: boomSha,
    _herkomsten: {
      GIT_BOOM: 'gelezen uit een boom zonder data-conversie; de integratie had daar nog niet gelopen',
      DATA_CTA_ORIGINEEL: 'gelezen uit data-cta-origineel; betrouwbaar maar alleen voor de ENE herschreven knop',
      ONAANGETAST: 'van de huidige schijf gelezen, en dat mag: de pagina draagt geen data-conversie en is dus nooit herschreven',
      NA_DE_NULMETING: 'de pagina bestaat niet in _boom_sha; haar oorspronkelijke stand is dus leeg en niet onbekend',
      ONBEKEND: 'niet te reconstrueren; er is niets ingevuld',
    },
    paginas,
  };
}

/** De nulmeting van schijf, of null. */
export function leesNulmeting(pad = NULMETINGPAD) {
  if (!existsSync(pad)) return null;
  return JSON.parse(readFileSync(pad, 'utf8'));
}

/**
 * De nulmeting als Map van url naar record.
 * Hiermee leest `classificeer.mjs` de oorspronkelijke stand op.
 */
export function nulmetingPerUrl(pad = NULMETINGPAD) {
  const n = leesNulmeting(pad);
  if (!n) return new Map();
  return new Map(n.paginas.map((p) => [p.url, p]));
}

/**
 * Welke records een NIEUWE bouw zou veranderen ten opzichte van de schijf.
 *
 * Dit is de kern van de bewaking: een bestaand record mag NOOIT veranderen.
 * Een pagina die erbij komt mag wel. De uitkomst scheidt die twee.
 */
/**
 * Een stabiele serialisatie: dezelfde velden geven dezelfde string, ongeacht
 * de volgorde waarin zij in het object staan.
 *
 * GEMETEN DEFECT, gevonden door de toets 'en de volgorde van de sleutels mag
 * niet uitmaken'. `vergelijk()` gebruikte `JSON.stringify` en die is
 * volgorde-GEVOELIG: twee records met dezelfde inhoud in een andere
 * sleutelvolgorde kwamen eruit als GEWIJZIGD.
 *
 * WAT DAT KOST, en het is meer dan een onnauwkeurigheid: de CLI WEIGERT bij
 * een gewijzigd record. Een run die niets verandert zou dus worden geweigerd,
 * en dan is de voor de hand liggende reactie om de weigering uit te zetten —
 * waarmee de hele bewaking van de nulmeting verdwijnt. Een poort die om de
 * verkeerde reden rood staat, wordt uitgezet.
 */
function stabiel(waarde) {
  if (Array.isArray(waarde)) return `[${waarde.map(stabiel).join(',')}]`;
  if (waarde && typeof waarde === 'object') {
    return `{${Object.keys(waarde).sort()
      .map((k) => `${JSON.stringify(k)}:${stabiel(waarde[k])}`).join(',')}}`;
  }
  return JSON.stringify(waarde ?? null);
}

export function vergelijk(nieuw, oud) {
  const oudPer = new Map((oud?.paginas || []).map((p) => [p.url, p]));
  const nieuwPer = new Map((nieuw?.paginas || []).map((p) => [p.url, p]));
  const bijgekomen = [];
  const verdwenen = [];
  const gewijzigd = [];
  for (const [url, p] of nieuwPer) {
    const o = oudPer.get(url);
    if (!o) { bijgekomen.push(url); continue; }
    /* HET HELE RECORD, en volgorde-ONAFHANKELIJK. Elk veld telt mee: de
       herkomst is de gevaarlijkste, want zij zegt hoe betrouwbaar de
       reconstructie is. Een stille verschuiving van GIT_BOOM naar
       DATA_CTA_ORIGINEEL maakt een volledige meting een gedeeltelijke. */
    if (stabiel(p) !== stabiel(o)) gewijzigd.push(url);
  }
  for (const url of oudPer.keys()) if (!nieuwPer.has(url)) verdwenen.push(url);
  return { bijgekomen, verdwenen, gewijzigd };
}

/* ============================================================== opdrachtregel */
if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const vlag = (n) => { const i = argv.indexOf(`--${n}`); return i === -1 ? null : argv[i + 1]; };
  const SCHRIJF = argv.includes('--schrijf');
  const CONTROLE = argv.includes('--controle');
  const boom = vlag('boom');
  const sha = vlag('sha');

  const oud = leesNulmeting();

  if (CONTROLE) {
    if (!oud) {
      console.error(`CONTROLE: ${relative(WORTEL, NULMETINGPAD)} bestaat niet.`);
      process.exit(1);
    }
    const nieuw = bouwNulmeting({ boom, boomSha: sha || oud._boom_sha });
    const v = vergelijk(nieuw, oud);
    console.log(`CONTROLE tegen ${relative(WORTEL, NULMETINGPAD)}`);
    console.log(`  pagina's op schijf  ${oud.paginas.length}`);
    console.log(`  pagina's nu         ${nieuw.paginas.length}`);
    console.log(`  BIJGEKOMEN ${v.bijgekomen.length}`);
    for (const u of v.bijgekomen.slice(0, 10)) console.log(`    ${u}`);
    console.log(`  VERDWENEN  ${v.verdwenen.length}`);
    console.log(`  GEWIJZIGD  ${v.gewijzigd.length}`);
    for (const u of v.gewijzigd.slice(0, 10)) console.log(`    ${u}`);
    if (v.gewijzigd.length) {
      console.error('\nAFGEKEURD: een bestaand record van de nulmeting is veranderd. '
        + 'Dat mag niet — de nulmeting is historisch.');
      process.exit(1);
    }
    console.log(v.bijgekomen.length ? 'CONTROLE = alleen bijgekomen pagina\'s' : 'CONTROLE = GELIJK');
    process.exit(0);
  }

  /* ══ --vul · ALLEEN DE PAGINA'S ERBIJ DIE ER NOG NIET IN STAAN ═══════════
     WAAROM DIT BESTAAT, en waarom het geen `--schrijf` is. De nulmeting is
     HISTORISCH: elk record zegt wat er op de nulmetingscommit stond, en de
     `--controle`-tak keurt elke WIJZIGING van een bestaand record af. Maar de
     paginavoorraad groeit: elke publicatieronde zet pagina's neer die op die
     commit niet bestonden, en zonder record krijgen zij `publicatiestatus:
     onbekend` — "de oorspronkelijke stand is niet te reconstrueren" — terwijl
     die stand juist exact bekend is, namelijk niets.

     DAT MET DE HAND BIJSCHRIJVEN IS PRECIES DE STRUCTURELE AFHANKELIJKHEID DIE
     DE OPDRACHTEN VERBIEDEN. §4 van de negende opdracht: "Geen verplicht
     handmatig geschreven bestand per pagina." Op 8 december 2026 kwamen er in
     één ronde 136 terreinpagina's en zes verplichtingenpagina's bij; dat is
     geen handwerk meer.

     WAT DEZE TAK WEL EN NIET DOET:
       · hij VOEGT records TOE voor pagina's die in de classificatie staan en
         niet in de nulmeting;
       · hij RAAKT GEEN BESTAAND RECORD AAN — niet de velden, niet de volgorde,
         en ook niet de met de hand geschreven `waarom`-regels, die
         `bouwNulmeting()` niet kan reproduceren;
       · hij EIST de nulmetingsboom (`--boom`), want de grond onder elk nieuw
         record is dat het bestand in die boom NIET voorkomt. Zonder boom is dat
         een aanname en weigert hij.

     De boom is op te halen zonder de repository aan te raken:
       mkdir -p /tmp/boom && git archive <sha> | tar -x -C /tmp/boom */
  if (argv.includes('--vul')) {
    if (!oud) {
      console.error(`VUL: ${relative(WORTEL, NULMETINGPAD)} bestaat niet; er is niets om te vullen.`);
      process.exit(1);
    }
    if (!boom) {
      console.error('VUL vraagt --boom <pad naar de uitgepakte nulmetingsboom>. Zonder die boom is '
        + '"deze pagina bestond toen niet" een aanname en geen meting.');
      process.exit(1);
    }
    const bestaand = new Set(oud.paginas.map((p) => p.url));
    const nu = bouwNulmeting({ boom, boomSha: sha || oud._boom_sha });
    const erbij = nu.paginas.filter((p) => !bestaand.has(p.url));

    const geweigerd = [];
    const toegevoegd = [];
    for (const p of erbij) {
      if (p.herkomst !== HERKOMST.NA_DE_NULMETING) {
        /* EEN PAGINA DIE WÉL IN DE BOOM STAAT, hoort niet via deze tak binnen
           te komen: dan is haar oorspronkelijke stand te meten en is dit geen
           aanvulling maar een herinterpretatie. */
        geweigerd.push(`${p.url} (herkomst ${p.herkomst})`);
        continue;
      }
      toegevoegd.push({
        ...p,
        waarom: `Deze pagina bestond op de nulmetingscommit ${(sha || oud._boom_sha).slice(0, 7)} `
          + 'NIET: haar bestand komt in die boom niet voor (gemeten door de boom uit te pakken en '
          + 'te kijken). Zij is door deze repository gegenereerd en draagt haar conversieweg vanaf '
          + 'de eerste regel, dus ONAANGETAST zou een onwaar label zijn. Toegevoegd met '
          + '`cta-nulmeting.mjs --vul`.',
      });
    }

    console.log(`VUL tegen ${relative(WORTEL, NULMETINGPAD)}`);
    console.log(`  records op schijf   ${oud.paginas.length}`);
    console.log(`  pagina's nu         ${nu.paginas.length}`);
    console.log(`  TOE TE VOEGEN       ${toegevoegd.length}`);
    for (const p of toegevoegd.slice(0, 10)) console.log(`    ${p.url}`);
    if (toegevoegd.length > 10) console.log(`    ... en ${toegevoegd.length - 10} meer`);
    if (geweigerd.length) {
      console.log(`  GEWEIGERD           ${geweigerd.length} (bestaan wél in de boom)`);
      for (const g of geweigerd.slice(0, 5)) console.log(`    ${g}`);
    }

    if (!SCHRIJF) {
      console.log('\nDROOGLOOP — er is NIETS geschreven. Draai met --vul --schrijf --boom <pad>.');
      process.exit(0);
    }
    if (!toegevoegd.length) {
      console.log('\nNIETS TOE TE VOEGEN: elke geclassificeerde pagina heeft al een record.');
      process.exit(0);
    }
    const uit = {
      ...oud,
      paginas: [...oud.paginas, ...toegevoegd].sort((a, b) => a.url.localeCompare(b.url)),
    };
    writeFileSync(NULMETINGPAD, `${JSON.stringify(uit, null, 2)}\n`);
    console.log(`\nGESCHREVEN: ${relative(WORTEL, NULMETINGPAD)} — ${toegevoegd.length} record(s) `
      + `toegevoegd, ${oud.paginas.length} bestaande records onaangeroerd.`);
    process.exit(0);
  }

  const nieuw = bouwNulmeting({ boom, boomSha: sha });
  const tel = {};
  for (const p of nieuw.paginas) tel[p.herkomst] = (tel[p.herkomst] || 0) + 1;
  console.log(`pagina's            ${nieuw.paginas.length}`);
  for (const [k, v] of Object.entries(tel).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(v).padStart(4)}  ${k}`);
  }
  console.log(`  ${String(nieuw.paginas.filter((p) => !p.volledig).length).padStart(4)}  waarvan GEDEELTELIJK (alleen de herschreven knop)`);

  if (oud) {
    const v = vergelijk(nieuw, oud);
    console.log(`verschil met schijf  bijgekomen ${v.bijgekomen.length} · gewijzigd ${v.gewijzigd.length} · verdwenen ${v.verdwenen.length}`);
    if (v.gewijzigd.length && SCHRIJF) {
      console.error('WEIGERING: dit zou bestaande historische records overschrijven:');
      for (const u of v.gewijzigd.slice(0, 20)) console.error(`  ${u}`);
      process.exit(1);
    }
  }

  if (SCHRIJF) {
    writeFileSync(NULMETINGPAD, `${JSON.stringify(nieuw, null, 1)}\n`);
    console.log(`geschreven naar ${relative(WORTEL, NULMETINGPAD)}`);
  } else {
    console.log('DROOGLOOP — er is NIETS geschreven. Draai met --schrijf om dit uit te voeren.');
  }
}
