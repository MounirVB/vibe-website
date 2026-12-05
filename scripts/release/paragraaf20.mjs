#!/usr/bin/env node
/* ============================================================================
   §20 — DE TWINTIG POSTEN VAN HET OPLEVERPAKKET, GEMETEN TEGEN DE STAGING
   ----------------------------------------------------------------------------
     node scripts/release/paragraaf20.mjs [--staging <map>] [--json]

   §20 van de Functional Completion Order noemt het pakket bij naam en somt op
   wat er MINIMAAL in moet. Twintig posten. Daarna: *"Genereer het pakket vanuit
   de definitieve commit. Verifieer de werkboom en het manifest in beide
   richtingen."*

   WAT ER ZONDER DEZE POORT GEBEURT. `eindoplevering.mjs` bouwt zevenendertig
   genummerde onderdelen — de lijst van §79 van de VORIGE opdracht. Die lijst is
   groter dan de twintig van §20, en daardoor voelt het alsof §20 automatisch
   gedekt is. Dat is precies de verkeerde gevolgtrekking: vier van de twintig
   posten gaan over werk dat ronde 3 nog niet kende (de 303 gaten, de
   gedeeltelijke requirements, de acht dekkingsgaten, de vier directiebesluiten)
   en daar is in die zevenendertig geen onderdeel voor. Een groter pakket dekt
   een andere lijst niet automatisch.

   DEZE POORT MEET NIETS ZELF, en dat is opzet. Zij kijkt of de post in de
   staging STAAT, met een pad, een bytetelling en de naam van het onderdeel dat
   hem draagt. Wat erin staat, is door de poort gemeten die het schreef; deze
   poort is de inventaris en niet de keuring.

   DRIETALLIG, OM DEZELFDE REDEN ALS ELKE ANDERE POORT HIER. Een post die geen
   enkel aangewezen pad heeft, is NIET VASTGESTELD en geen MIST: het verschil
   tussen "ik heb gekeken en het is er niet" en "ik weet niet waar ik moet
   kijken" is het verschil tussen een bevinding en een gok. Vier van de poorten
   die deze week zijn gebouwd, meldden een VALSE bevinding doordat ze dat
   onderscheid niet maakten.
   ========================================================================== */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const OPDRACHTPAD = join(WORTEL, 'docs', 'strategisch-dossier',
  '03-opdracht-functional-completion.md');

export const STAND = Object.freeze({
  GEVULD: 'GEVULD',
  LEEG: 'LEEG',
  NIET_VASTGESTELD: 'NIET_VASTGESTELD',
});

/* ============================================================================
   DE TWINTIG POSTEN, IN DE WOORDEN VAN §20
   ----------------------------------------------------------------------------
   `post` is de letterlijke opsommingsregel uit de opdracht. `paden` zijn de
   plekken in de staging die hem kunnen dragen — meer dan één mag, want een post
   kan over twee onderdelen verdeeld zijn, en dan is één ervan genoeg.

   `ook` noemt paden BUITEN de staging die dezelfde post dragen, voor het geval
   de staging nog niet is gebouwd. Dat is geen vervanging: een post die alleen
   `ook` heeft, is in het PAKKET niet aanwezig en staat dus LEEG, met het pad
   erbij zodat zichtbaar is wat er moet worden opgenomen. Zonder dat
   onderscheid zou deze poort een niet-gebouwd pakket als volledig lezen.
   ========================================================================== */
export const POSTEN = Object.freeze([
  {
    nr: 1,
    post: 'Definitieve requirementsmatrix.',
    paden: ['03-requirementsmatrix'],
    ook: ['docs/strategisch-dossier/requirements.mjs'],
  },
  {
    nr: 2,
    post: 'Afhandeling van de 303 gaten.',
    /* NIEUW IN DEZE RONDE. §79 van de vorige opdracht kende deze post niet, dus
       is er geen genummerd onderdeel voor; de meting landt onder de metingen. */
    paden: ['24-testresultaten/metingen/verantwoording-303.txt'],
    ook: ['docs/strategisch-dossier/verantwoording.mjs'],
  },
  {
    nr: 3,
    post: 'Afhandeling van de 20 gedeeltelijke requirements.',
    paden: ['24-testresultaten/metingen/gedeeltelijk.txt'],
    ook: ['docs/strategisch-dossier/gedeeltelijk.mjs'],
  },
  {
    nr: 4,
    post: 'Alle negen commerciële gebruikersreizen.',
    paden: ['06-commerciele-keten', '24-testresultaten/metingen/negen-ingangen.txt'],
    ook: ['scripts/qa/negen-ingangen.mjs'],
  },
  {
    nr: 5,
    post: 'Afhandeling van de acht commerciële dekkingsgaten.',
    paden: ['24-testresultaten/metingen/negen-oplossingen.txt'],
    ook: ['scripts/qa/negen-oplossingen.mjs'],
  },
  {
    nr: 6,
    post: 'Afhandeling van de vier directiebesluiten.',
    paden: ['36-directie-actielijst'],
    ook: ['docs/strategisch-dossier/directie-actielijst.md'],
  },
  {
    nr: 7,
    post: 'Werkende commerciële demonstraties.',
    paden: ['24-testresultaten/metingen/demonstratie-76.txt', '06-commerciele-keten'],
    ook: ['scripts/demonstratie.mjs'],
  },
  {
    nr: 8,
    post: 'Rapportageniveaus 1, 2 en 3.',
    paden: ['07-rapportageniveaus-1-2-3'],
    ook: [],
  },
  {
    nr: 9,
    post: 'Offerte-integratie.',
    paden: ['11-offertevoorbeelden'],
    ook: [],
  },
  {
    nr: 10,
    post: 'Authority-producten.',
    paden: ['19-authority-producten'],
    ook: [],
  },
  {
    nr: 11,
    post: 'Automatische actualisatie.',
    paden: ['22-synchronisatieresultaten'],
    ook: ['scripts/sync/scheduler/ketenproef.mjs'],
  },
  {
    nr: 12,
    post: 'SEO-publicatiebatches.',
    paden: ['17-seo-publicatiebatches'],
    ook: [],
  },
  {
    nr: 13,
    post: 'Dashboardbeelden.',
    paden: ['20-dashboardbeelden'],
    ook: [],
  },
  {
    nr: 14,
    post: 'Definitieve acceptatieresultaten.',
    paden: ['24-testresultaten'],
    ook: [],
  },
  {
    nr: 15,
    post: 'Security-review.',
    paden: ['27-security-review', '28-secret-scanning'],
    ook: [],
  },
  {
    nr: 16,
    post: 'Veilige releasevoorbereiding.',
    paden: ['33-releaseplan', '24-testresultaten/metingen/releasebranch-58.txt'],
    ook: ['docs/strategisch-dossier/releaseplan.md'],
  },
  {
    nr: 17,
    post: 'Activeringsprocedure.',
    paden: ['34-activeringsprocedure'],
    ook: ['docs/strategisch-dossier/activeringsprocedure.md'],
  },
  {
    nr: 18,
    post: 'Rollbackprocedure.',
    paden: ['35-rollbackprocedure'],
    ook: [],
  },
  {
    nr: 19,
    post: 'Uitsluitend onvermijdelijke externe activeringshandelingen.',
    paden: ['36-directie-actielijst'],
    ook: ['docs/strategisch-dossier/externe-blokkades.md'],
  },
  {
    nr: 20,
    post: 'Manifest met SHA-256-checksums.',
    /* Het manifest wordt door `pakket.mjs` IN de ZIP gelegd en staat dus niet in
       de staging. Onderdeel 37 draagt de staging-kant ervan. */
    paden: ['37-manifest'],
    ook: ['scripts/release/lib/manifestcontrole.mjs'],
  },
]);

/* ============================================================================
   DE POSTENLIJST KOMT UIT DE OPDRACHT ZELF, EN WORDT ERTEGEN GEHOUDEN
   ----------------------------------------------------------------------------
   `POSTEN` hierboven is met de hand gelegd, en dat is een risico: iemand kan een
   post vergeten en dan meldt deze poort twintig van de twintig over een lijst
   van negentien. Daarom leest `postenUitOpdracht()` de opsomming LETTERLIJK uit
   §20 van het opdrachtbestand, en vergelijkt `meet()` de twee.

   Dit is geen zelfreferentie: de opdracht is geen uitvoer van dit script en ook
   geen bewijsveld dat ik heb geschreven — het is de aangeleverde directietekst,
   woord voor woord op schijf gezet met een herkomstmerk.
   ========================================================================== */
export function postenUitOpdracht(pad = OPDRACHTPAD) {
  if (!existsSync(pad)) return null;
  const tekst = readFileSync(pad, 'utf8');
  const blok = /^## 20\..*$([\s\S]*?)^## 21\./m.exec(tekst);
  if (!blok) return null;
  return blok[1].split('\n')
    .map((r) => /^- (.+)$/.exec(r.trim()))
    .filter(Boolean)
    .map((m) => m[1].trim());
}

/* ============================================================================
   DEZE POORT MAG HAAR EIGEN UITVOER NIET MEETELLEN
   ----------------------------------------------------------------------------
   Deze meting hoort in het opleverpakket, want anders kan een lezer §20 niet
   narekenen. Maar zodra zij daar staat, ligt haar uitvoer onder
   `24-testresultaten/metingen/` — en dat pad IS post 14, "Definitieve
   acceptatieresultaten".

   Gevolg zonder deze uitsluiting: zou elke andere meting wegvallen, dan maakte
   deze poort post 14 in haar eigen ogen GEVULD met niets anders dan haar eigen
   uitslag. Dat is precies de vorm die §24 verbiedt — een meetinstrument dat
   zichzelf als bewijs leest. Dezelfde reden waarom `zevenmeting.mjs` de
   registerbestanden uitsluit en waarom de nameting van `oplevering.mjs` haar
   eigen doelmap overslaat.
   ========================================================================== */
export const EIGEN_UITVOER = 'paragraaf20.txt';

/* ============================================================================
   EEN AANMELDING IS GEEN INHOUD — EN DEZE POORT TELDE HAAR MEE
   ----------------------------------------------------------------------------
   `eindoplevering.mjs` schrijft in een onderdeel dat niets opleverde een
   `ONTBREEKT.md` met de reden. Dat is goed gedrag: de lezer weet dan wat er
   mist. Maar deze poort telde dat bestand als inhoud, en meldde de post dus
   GEVULD.

   GEMETEN op 5 december 2026 in de staging van de definitieve bouw: drie
   onderdelen droegen niets dan een ONTBREEKT.md — 04-implementatiestatus,
   20-dashboardbeelden en 25-mutatietestresultaten. Post 13 van §20
   ("Dashboardbeelden") wijst naar `20-dashboardbeelden`, en deze poort meldde
   hem GEVULD op grond van een bestand dat zegt dat hij leeg is.

   DAT IS DE VIJFDE VALSE POSITIEVE IN EEN POORT VAN MIJZELF, en dat soort fout
   is duurder dan een gemiste bevinding: een poort die groen wordt op een
   bestand dat het tegendeel zegt, maakt elke andere uitslag onbetrouwbaar.
   ========================================================================== */
export const AANMELDING = 'ONTBREEKT.md';

function bytesVan(pad) {
  const s = statSync(pad);
  if (!s.isDirectory()) return s.size;
  let n = 0;
  for (const item of readdirSync(pad, { withFileTypes: true })) {
    if (item.name === EIGEN_UITVOER || item.name === AANMELDING) continue;
    const vol = join(pad, item.name);
    n += item.isDirectory() ? bytesVan(vol) : statSync(vol).size;
  }
  return n;
}

/** Hoeveel bestanden draagt dit pad? Een map met nul bestanden is LEEG, ook als
 *  zij bestaat — een lege map in een opleverpakket is een belofte en geen post.
 *  De eigen uitvoer telt niet mee; zie de toelichting hierboven. */
function bestandenVan(pad) {
  const s = statSync(pad);
  if (!s.isDirectory()) return 1;
  let n = 0;
  for (const item of readdirSync(pad, { withFileTypes: true })) {
    if (item.name === EIGEN_UITVOER || item.name === AANMELDING) continue;
    n += item.isDirectory() ? bestandenVan(join(pad, item.name)) : 1;
  }
  return n;
}

export function meetPost(post, staging) {
  if (!post.paden || post.paden.length === 0) {
    return {
      nr: post.nr,
      post: post.post,
      stand: STAND.NIET_VASTGESTELD,
      grond: 'voor deze post is geen pad in de staging aangewezen; dan is onbekend waar hij hoort '
        + 'te staan, en dat is iets anders dan afwezig',
      gevonden: [],
    };
  }
  const gevonden = [];
  for (const p of post.paden) {
    const vol = join(staging, p);
    if (!existsSync(vol)) continue;
    const n = bestandenVan(vol);
    if (n === 0) continue;
    gevonden.push({ pad: p, bestanden: n, bytes: bytesVan(vol) });
  }
  if (gevonden.length) {
    return {
      nr: post.nr,
      post: post.post,
      stand: STAND.GEVULD,
      grond: gevonden.map((g) => `${g.pad} (${g.bestanden} bestand(en), ${g.bytes} bytes)`).join('; '),
      gevonden,
    };
  }
  /* LEEG, met de buitenkant erbij. Bestaat de inhoud wél in de repository maar
     niet in het pakket, dan is dat een ANDERE bevinding dan "het bestaat niet":
     de eerste is een opnamefout, de tweede ontbrekende functionaliteit. Een
     poort die die twee door elkaar haalt, stuurt werk de verkeerde kant op. */
  const buiten = (post.ook || []).filter((p) => existsSync(join(WORTEL, p)));
  return {
    nr: post.nr,
    post: post.post,
    stand: STAND.LEEG,
    grond: buiten.length
      ? `niet in het pakket. BESTAAT WEL in de repository: ${buiten.join(', ')} — dit is een `
        + `opnamefout en geen ontbrekende functionaliteit. Verwacht op: ${post.paden.join(', ')}`
      : `niet in het pakket en ook niet in de repository gevonden. Verwacht op: ${post.paden.join(', ')}`,
    gevonden: [],
    bestaat_buiten_het_pakket: buiten,
  };
}

/* ============================================================================
   DE TWEEDE DIMENSIE — WORDT DE POST DOOR EEN BOUWSTAP GEVULD?
   ----------------------------------------------------------------------------
   DIT ONDERSCHEID IS DE KERN VAN DEZE POORT, en zonder hem meldt zij een
   bevinding die de verkeerde kant op stuurt.

   De staging op schijf is de uitvoer van de LAATSTE keer dat iemand het pakket
   bouwde. Staat een post daar niet in, dan zijn er twee totaal verschillende
   oorzaken:

     VEROUDERD  er is een bouwstap voor, maar die heeft nog niet gedraaid sinds
                de post bestaat. Herbouwen lost het op.
     ONGEBOUWD  er is geen bouwstap voor. Dan vult honderd keer herbouwen niets,
                en er moet een onderdeel bij.

   Een poort die die twee door elkaar haalt, laat iemand eindeloos herbouwen aan
   een post die nooit komt — of een onderdeel bijbouwen dat er al is. Daarom
   leest deze functie de twee bouwscripts: `oplevering.mjs` voor de metingen en
   `eindoplevering.mjs` voor de genummerde onderdelen.

   DRIETALLIG, WEER. Kan een bouwscript niet worden gelezen, dan is het antwoord
   `null` — NIET VASTGESTELD — en niet `false`. "Ik kon het bouwscript niet
   lezen" is geen bewijs dat de bouwstap ontbreekt. */
export function wordtGebouwd(post, {
  opleveringPad = join(WORTEL, 'scripts', 'oplevering.mjs'),
  eindopleveringPad = join(WORTEL, 'scripts', 'eindoplevering.mjs'),
} = {}) {
  if (!existsSync(opleveringPad) || !existsSync(eindopleveringPad)) return null;
  const opl = readFileSync(opleveringPad, 'utf8');
  const eind = readFileSync(eindopleveringPad, 'utf8');
  const door = [];
  for (const p of post.paden || []) {
    const meting = /^24-testresultaten\/metingen\/(.+)$/.exec(p);
    if (meting) {
      /* TWEE SCHAKELS, en beide moeten er zijn.

         1. `oplevering.mjs` moet de meting KENNEN. De bestandsnaam staat in
            METINGEN als `bestand: '<naam>'`; gemeten op die vorm en niet op de
            losse naam, want een naam die alleen in een toelichting voorkomt,
            bouwt niets.
         2. `eindoplevering.mjs` moet die metingen in de STAGING leggen. Zonder
            die tweede schakel zou een post met een bestaande meting als
            'verouderd' worden gelezen terwijl hij nooit in het pakket komt —
            een valse bevinding die iemand aan het herbouwen zet. */
      const kent = new RegExp(`bestand:\\s*'${meting[1].replace(/[.*+?^$()|[\]\\]/g, '\\$&')}'`)
        .test(opl);
      const legtWeg = /meet\(\{\s*map:\s*METINGMAP/.test(eind)
        && /METINGMAP\s*=\s*join\(STAGING,\s*'24-testresultaten',\s*'metingen'\)/.test(eind);
      if (kent && legtWeg) door.push(`oplevering.mjs → METINGEN ${meting[1]}`);
      continue;
    }
    const onderdeel = /^(\d+)-/.exec(p);
    if (onderdeel && new RegExp(`onderdeel\\(${Number(onderdeel[1])},`).test(eind)) {
      door.push(`eindoplevering.mjs → onderdeel(${Number(onderdeel[1])})`);
    }
  }
  return door.length ? door : false;
}

export function meet({ staging = join(WORTEL, 'uitvoer', 'eindoplevering') } = {}) {
  const aanwezig = existsSync(staging);
  const rijen = POSTEN.map((p) => {
    const r = meetPost(p, staging);
    const bouw = wordtGebouwd(p);
    r.wordt_gebouwd = bouw === null ? null : bouw !== false;
    r.bouwstap = Array.isArray(bouw) ? bouw : [];
    /* En hier wordt de LEEG-grond pas bruikbaar: met de bouwstap erbij staat er
       of herbouwen helpt. */
    if (r.stand === STAND.LEEG) {
      r.oorzaak = bouw === null ? 'NIET_VASTGESTELD'
        : bouw === false ? 'ONGEBOUWD' : 'VEROUDERD';
      r.grond += bouw === null
        ? ' — of er een bouwstap voor is, is NIET VASTGESTELD: een bouwscript kon niet worden gelezen.'
        : bouw === false
          ? ' — en er is GEEN bouwstap voor. Herbouwen vult deze post niet; er moet een onderdeel bij.'
          : ` — er IS een bouwstap (${bouw.join(', ')}), dus de staging is verouderd en herbouwen vult hem.`;
    }
    return r;
  });

  /* DE LIJST TEGEN DE OPDRACHT. Niet op gelijkheid van tekst — de opdracht
     schrijft "Afhandeling van de 303 gaten." en dat staat hier letterlijk zo —
     maar wel op AANTAL en op elke regel die in de opdracht staat en hier niet. */
  const uitOpdracht = postenUitOpdracht();
  const eigen = new Set(POSTEN.map((p) => p.post));
  const ontbrekendeRegels = uitOpdracht ? uitOpdracht.filter((r) => !eigen.has(r)) : null;
  const extraRegels = uitOpdracht
    ? POSTEN.map((p) => p.post).filter((r) => !uitOpdracht.includes(r))
    : null;

  const gevuld = rijen.filter((r) => r.stand === STAND.GEVULD).length;
  const leeg = rijen.filter((r) => r.stand === STAND.LEEG).length;
  const nietVastgesteld = rijen.filter((r) => r.stand === STAND.NIET_VASTGESTELD).length;

  /* DE UITSLAG. Een post die LEEG of NIET_VASTGESTELD is, blokkeert — §20 zegt
     "Neem minimaal op". En een lijst die niet met de opdracht overeenkomt,
     blokkeert óók: dan is de noemer verkeerd en zegt het aantal niets. */
  const noemerKlopt = uitOpdracht !== null
    && ontbrekendeRegels.length === 0 && extraRegels.length === 0;

  /* DE TWEEDE UITSLAG, en zij is de belangrijkste van de twee. Een pakket mag
     verouderd zijn — dat is één commando. Een pakket waarvoor een post NOOIT
     wordt gebouwd, is een pakket dat §20 niet kan halen, hoe vaak je het ook
     bouwt. Die twee horen daarom niet in één getal. */
  const ongebouwd = rijen.filter((r) => r.oorzaak === 'ONGEBOUWD');
  const verouderd = rijen.filter((r) => r.oorzaak === 'VEROUDERD');

  return {
    ongebouwd: ongebouwd.map((r) => r.nr),
    verouderd: verouderd.map((r) => r.nr),
    bouwbaar: ongebouwd.length === 0 && nietVastgesteld === 0 && noemerKlopt,
    staging: relative(WORTEL, staging),
    staging_aanwezig: aanwezig,
    posten: POSTEN.length,
    posten_in_de_opdracht: uitOpdracht ? uitOpdracht.length : null,
    noemer_klopt: noemerKlopt,
    ontbrekende_regels: ontbrekendeRegels,
    extra_regels: extraRegels,
    gevuld,
    leeg,
    niet_vastgesteld: nietVastgesteld,
    rijen,
    uitslag: noemerKlopt && leeg === 0 && nietVastgesteld === 0 ? 'VOLLEDIG' : 'ONVOLLEDIG',
  };
}

/* ------------------------------------------------------------------- de CLI */
if (process.argv[1] && process.argv[1].endsWith('paragraaf20.mjs')) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--staging');
  const r = meet(i === -1 ? {} : { staging: resolve(argv[i + 1]) });

  if (argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
    process.exit(r.uitslag === 'VOLLEDIG' ? 0 : 1);
  }

  console.log('='.repeat(92));
  console.log('§20 — DE TWINTIG POSTEN VAN HET OPLEVERPAKKET');
  console.log('='.repeat(92));
  console.log(`staging: ${r.staging}${r.staging_aanwezig ? '' : '  (BESTAAT NIET)'}`);
  if (r.posten_in_de_opdracht === null) {
    console.log('DE OPDRACHT IS NIET GELEZEN — §20 niet gevonden in het opdrachtbestand. Dan is de');
    console.log('noemer van deze poort niet na te rekenen.');
  } else {
    console.log(`noemer: ${r.posten} posten hier, ${r.posten_in_de_opdracht} in §20 van de opdracht`
      + ` → ${r.noemer_klopt ? 'KLOPT' : 'WIJKT AF'}`);
    for (const x of r.ontbrekende_regels || []) console.log(`  IN DE OPDRACHT, NIET HIER: ${x}`);
    for (const x of r.extra_regels || []) console.log(`  HIER, NIET IN DE OPDRACHT: ${x}`);
  }
  console.log('');
  for (const rij of r.rijen) {
    const merk = rij.stand === STAND.GEVULD ? 'GEVULD' : rij.stand === STAND.LEEG ? 'LEEG  ' : '??    ';
    console.log(`${merk}  ${String(rij.nr).padStart(2)}  ${rij.post}`);
    if (rij.stand !== STAND.GEVULD) console.log(`            ${rij.grond}`);
  }
  console.log('');
  console.log(`  ${String(r.gevuld).padStart(2)}  GEVULD`);
  console.log(`  ${String(r.leeg).padStart(2)}  LEEG`
    + (r.leeg ? `  —  ${r.verouderd.length} verouderd (§${r.verouderd.join(', §') || '—'}), `
      + `${r.ongebouwd.length} ongebouwd (§${r.ongebouwd.join(', §') || '—'})` : ''));
  console.log(`  ${String(r.niet_vastgesteld).padStart(2)}  NIET VASTGESTELD`);
  console.log('');
  /* DE TWEE UITSLAGEN APART, want ze vragen verschillend werk. */
  console.log(`BOUWBAAR = ${r.bouwbaar ? 'JA' : 'NEE'}`
    + (r.bouwbaar
      ? ' — elke post heeft een bouwstap; één herbouw vult het pakket'
      : ' — er is een post zonder bouwstap; herbouwen is niet genoeg'));
  console.log('='.repeat(92));
  console.log(`UITSLAG = ${r.uitslag}`);
  process.exit(r.uitslag === 'VOLLEDIG' ? 0 : 1);
}
