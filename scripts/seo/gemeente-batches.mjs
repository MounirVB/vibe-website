/* ============================================================================
   §12 — GEFASEERDE PUBLICATIEBATCHES VOOR DE GEMEENTEPAGINA'S
   ----------------------------------------------------------------------------
   §12 vraagt publicatiebatches voor te bereiden en zegt er in één adem bij:
   "Geen ongeautoriseerde massapublicatie. Elke publicatiepoort blijft staan."

   WAT EEN BATCH HIER IS, EN WAAROM HIJ ECHT WERKT
   Een statische site wordt in één artefact uitgerold; Railway kan geen
   deelverzameling serveren. De knop die wél bestaat is
   `data/seo/publicatiebesluit.json`: staan er minder gemeenten in
   `vrijgegeven`, dan zet `bouw-routes.mjs` minder routes op INDEX, maakt
   `genereer.mjs` minder bestanden en noemt de sitemap precies wat er staat.
   Die werking staat sinds Release 3.1 in de kop van `vrijgeven-r31.mjs` en
   wordt hier niet opnieuw bedacht maar gebruikt.

   WAT DEZE MODULE TOEVOEGT AAN DE BESTAANDE `--fase`
   `vrijgeven-r31.mjs --fase 1` faseert op PROVINCIE. Dat is een goede keuze
   voor een beperkte blast radius en een blinde keuze voor inhoud: de fase weet
   niet of de pagina's erin iets onderscheidends dragen. §12 vraagt juist dat:
   "welke pagina's dragen werkelijk onderscheidende lokale informatie en welke
   leunen op sjabloontekst?" Deze module faseert op die GEMETEN
   onderscheidingsgraad, uit `gemeente-inhoud.mjs`.

   DE POORT IS DE AUTORITEIT EN DEZE MODULE NIET
   De samenstelling komt uit `meetAlles()` van de inhoudspoort en uit
   `meetAlles()` van de technische poort. Een route die door een van de twee
   wordt GEBLOKKEERD, komt in geen enkele batch — met de reden erbij. Deze
   module bouwt geen eigen oordeel; zij ordent het oordeel dat de poorten
   geven. Dat is dezelfde scheiding als tussen `audit.mjs` en `bouw-routes.mjs`.

   DEZE MODULE LEEST ZIJN EIGEN UITVOER NIET
   De eerste versie van `vrijgeven-r31.mjs` filterde op `staat === 'PENDING'`
   uit `routes.json` — zijn eigen uitkomst van de vorige run — en schreef bij de
   tweede run een LEEG besluit, waarmee 327 pagina's verdwenen. De
   batchindeling hier komt daarom uit het GEO-register en de twee poorten, en
   nooit uit `vrijgegeven` of uit `publicatiebatches`. Dezelfde invoer geeft
   altijd dezelfde indeling.

   DRIE HANDELINGEN, EN TWEE VAN DE DRIE SCHRIJVEN NIETS

     node scripts/seo/gemeente-batches.mjs
         Meet en drukt de indeling af. Raakt geen bestand aan.

     node scripts/seo/gemeente-batches.mjs --schrijf
         Zet de indeling als `publicatiebatches` in publicatiebesluit.json.
         Dat is een VOORSTEL en geen vrijgave: `bouw-routes.mjs` leest alleen
         `vrijgegeven` en `vastgehouden`, en kijkt niet naar dit blok.

     node scripts/seo/gemeente-batches.mjs --activeer <n> --bevestig
         Herschrijft `vrijgegeven` zodat alleen batch 1 tot en met n erin
         staat. Dit is de enige handeling die de publieke site verandert, en
         zij is in de praktijk een DEPUBLICATIE: alle 326 vrijgegeven
         gemeenten staan er nu in, dus activeren van een deel haalt de rest
         weg. Zonder `--bevestig` drukt hij af wat hij zou weghalen en stopt.

   Draaien: node scripts/seo/gemeente-batches.mjs [--schrijf] [--volledig]
            node scripts/seo/gemeente-batches.mjs --activeer <n> [--bevestig]
   ============================================================================ */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { meetAlles as meetInhoud, registersLezen, registerfeiten } from './gemeente-inhoud.mjs';
import { meetAlles as meetTechniek, gemeenteroutes } from './gemeentepoort.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '../..');
const BESLUITPAD = resolve(WORTEL, 'data/seo/publicatiebesluit.json');

const lees = (p) => JSON.parse(readFileSync(resolve(WORTEL, p), 'utf8'));

/**
 * De batchindeling.
 *
 * BATCH 1 IS NIET HET BOVENSTE DEEL VAN DE RANGLIJST, en dat is een keuze met
 * een reden. De elf gemeenten met een opgeleverd project dragen iets dat geen
 * enkele andere gemeentepagina kan dragen: werk met een naam, een plaats, een
 * jaar, een sector en een eigen projectpagina. Dat is onafhankelijk van de
 * rangschikking het sterkste bewijs dat er is, en het is een kleine, zelf te
 * overzien verzameling — precies wat een eerste fase hoort te zijn.
 *
 * DE OVERIGE BATCHES VOLGEN DE GEMETEN RANGORDE, hoogste graad eerst. Drie
 * groepen en geen tien: elke batch is een deploy met een eigen verificatie, en
 * tien verificatierondes op één inhoudelijke as levert geen extra zekerheid.
 */
export const BATCHPLAN = Object.freeze([
  {
    nummer: 1,
    naam: 'eigen werk',
    grond:
      'Gemeenten met een opgeleverd project. Zij dragen naam, plaats, jaar, sector en een link '
      + 'naar de projectpagina — bewijs dat geen enkele andere gemeentepagina kan hebben. Klein '
      + 'genoeg om de deployketen met de hand na te lopen.',
    kies: (u, extra) => extra.eigenProjecten > 0,
  },
  { nummer: 2, naam: 'bovenste derde', grond: 'De hoogste gemeten onderscheidingsgraad van de gemeenten zonder eigen werk.', deel: 0 },
  { nummer: 3, naam: 'middelste derde', grond: 'Het middendeel van de rangorde.', deel: 1 },
  {
    nummer: 4,
    naam: 'onderste derde',
    grond:
      'De laagste gemeten onderscheidingsgraad. Deze pagina\'s halen de poort wel, maar leunen '
      + 'het zwaarst op het gedeelde sjabloon; op dertien van hen is de naam van het grootste '
      + 'bedrijventerrein het enige feit dat geen andere gemeente heeft.',
    deel: 2,
  },
]);

/**
 * Waarom een gemeente geen pagina heeft — GEMETEN, niet overgeschreven.
 *
 * DE REDEN IN HET REGISTER IS VOOR ÉÉN VAN DE VIJF MISLEIDEND, en dat is de
 * aanleiding voor deze functie. `routes.json` zet bij Schiermonnikoog de
 * algemene `vastgehouden.reden` uit publicatiebesluit.json, en die zegt: "Een
 * gemeente zonder bedrijventerrein in IBIS haalt de poort niet." Gemeten heeft
 * Schiermonnikoog TWEE bedrijventerreinen en bewijsscore 2; de werkelijke
 * grond staat in `vrijgeven-r31.mjs`: geen enkele bedrijfstak haalt de
 * drempel van 50 vestigingen, dus er is geen publiceerbaar locatiequotient en
 * het bewijs valt terug op twee doorsnedes van één CBS-tabel.
 *
 * Een reden die het verkeerde mechanisme noemt, laat iemand het verkeerde
 * repareren. Daarom wordt hier per gemeente nagemeten welke van de vier
 * voorwaarden van `vrijgeven-r31.mjs` werkelijk faalt, en staat de tekst uit
 * het register ernaast in plaats van in de plaats.
 */
export function pendingGemeenten() {
  const reg = lees('data/seo/routes.json');
  const namen = new Map(lees('data/geo/gemeenten.json').gemeenten.map((g) => [String(g.gemeentecode), g.naam]));
  const takregister = lees('data/bewijs/bedrijfstakken.json');
  const registers = registersLezen();
  const drempel = takregister.min_vestigingen_voor_lq;

  return reg.routes
    .filter((r) => r.subsoort === 'gemeente' && r.staat !== 'INDEX')
    .map((r) => {
      const code = String(r.gemeentecode);
      const record = { ...r, naam: namen.get(code) ?? null };
      const feiten = registerfeiten(record, registers);
      const terreinen = registers.terreinen[code] || [];
      const bruikbaar = terreinen.filter((t) => t.naam && (t.ha_netto ?? t.ha_bruto));
      const profiel = registers.bedrijfstakken[code] || null;
      const lqPubliceerbaar = profiel ? profiel.takken.filter((t) => t.lq_publiceerbaar).length : 0;

      /* De vier voorwaarden van vrijgeven-r31.mjs, in dezelfde orde, elk met
         het getal waarop zij faalt of haalt. */
      const voorwaarden = [
        { naam: 'geen eigen project', gehaald: (registers.projecten[code] || []).length === 0, gemeten: `${(registers.projecten[code] || []).length} projecten` },
        { naam: 'bedrijventerrein met naam en oppervlak', gehaald: bruikbaar.length > 0, gemeten: `${bruikbaar.length} van ${terreinen.length} terreinen bruikbaar` },
        { naam: 'CBS-vestigingscijfer', gehaald: typeof registers.vestigingen[code] === 'number', gemeten: `${registers.vestigingen[code] ?? 'geen'} vestigingen` },
        { naam: `bedrijfstak met minstens ${drempel} vestigingen`, gehaald: lqPubliceerbaar > 0, gemeten: `${lqPubliceerbaar} takken met publiceerbaar locatiequotient` },
      ];
      const faalt = voorwaarden.filter((v) => !v.gehaald);

      return {
        route: r.route,
        naam: record.naam,
        staat: r.staat,
        bewijsscore: r.bewijsscore ?? null,
        gemeten_oorzaak: faalt.length
          ? faalt.map((v) => `${v.naam} NIET gehaald (${v.gemeten})`).join('; ')
          : 'alle vier voorwaarden gehaald; dit is dan een ONTBREKENDE REGEL in vrijgegeven en geen bewijsgebrek',
        voorwaarden,
        reden_in_routes_json: r.reden,
        /* Klopt de vastgelegde reden met de gemeten oorzaak? Een reden die een
           bedrijventerrein ontkent terwijl er twee staan, hoort op te vallen. */
        reden_dekt_de_oorzaak: !(
          /zonder bedrijventerrein|Geen bedrijventerrein/.test(r.reden || '') && bruikbaar.length > 0
        ),
        beschikbare_feitsoorten: feiten.map((f) => f.soort),
      };
    });
}

/** De indeling, uit de twee poorten en het GEO-register. */
export function batches() {
  const inhoud = meetInhoud();
  const techniek = meetTechniek({ vandaag: process.env.VIBE_PEILDATUM || new Date().toISOString().slice(0, 10) });
  const technischGeblokkeerd = new Set(
    techniek.uitslagen.filter((u) => u.gradatie === 'GEBLOKKEERD').map((u) => u.route),
  );
  const eigenProjectenPer = new Map(gemeenteroutes().map((r) => [r.route, r.eigen_projecten ?? 0]));

  const geweigerd = [];
  const kandidaten = [];
  for (const u of inhoud.uitslagen) {
    if (u.gradatie === 'GEBLOKKEERD') {
      geweigerd.push({ route: u.route, door: 'gemeente-inhoud', fout: u.fout });
      continue;
    }
    if (technischGeblokkeerd.has(u.route)) {
      const t = techniek.uitslagen.find((x) => x.route === u.route);
      geweigerd.push({ route: u.route, door: 'gemeentepoort', fout: t.fout });
      continue;
    }
    kandidaten.push({
      route: u.route,
      naam: u.naam,
      graad: u.onderscheidingsgraad,
      exclusief: u.feiten_exclusief,
      sjabloonaandeel: u.sjabloonaandeel,
      eigenProjecten: eigenProjectenPer.get(u.route) ?? 0,
    });
  }

  const eerste = BATCHPLAN[0];
  const metWerk = kandidaten.filter((k) => eerste.kies(k, k));
  const rest = kandidaten
    .filter((k) => !metWerk.includes(k))
    /* Hoogste graad eerst. Bij een gelijke graad de route alfabetisch, zodat
       twee runs op dezelfde invoer dezelfde indeling geven. */
    .sort((a, b) => (b.graad - a.graad) || a.route.localeCompare(b.route));

  const n = rest.length;
  const grenzen = [0, Math.ceil(n / 3), Math.ceil((2 * n) / 3), n];

  const uit = [];
  for (const plan of BATCHPLAN) {
    const leden = plan.nummer === 1 ? metWerk : rest.slice(grenzen[plan.deel], grenzen[plan.deel + 1]);
    const graden = leden.map((l) => l.graad).filter((g) => g !== null);
    uit.push({
      nummer: plan.nummer,
      naam: plan.naam,
      grond: plan.grond,
      aantal: leden.length,
      graad_bereik: graden.length ? [Math.min(...graden), Math.max(...graden)] : null,
      routes: leden.map((l) => l.route).sort(),
    });
  }
  return { batches: uit, geweigerd, kandidaten, pending: pendingGemeenten(), inhoud, techniek };
}

/* ---------------------------------------------------------------- schrijven */

/** Het `publicatiebatches`-blok, zoals het in het besluitbestand komt. */
export function batchblok(r, vandaag) {
  return {
    _toelichting:
      'VOORSTEL en geen vrijgave. bouw-routes.mjs leest alleen `vrijgegeven` en `vastgehouden`; '
      + 'dit blok verandert geen enkele route. Geschreven door scripts/seo/gemeente-batches.mjs '
      + 'uit de uitslagen van gemeente-inhoud.mjs en gemeentepoort.mjs — niet met de hand bijwerken.',
    _gemeten_op: vandaag,
    _ordening:
      'Batch 1 is de elf gemeenten met een opgeleverd project. Batch 2 tot 4 volgen de gemeten '
      + 'onderscheidingsgraad uit gemeente-inhoud.mjs, hoogste eerst, in drie gelijke delen.',
    _activeren:
      'node scripts/seo/gemeente-batches.mjs --activeer <n> --bevestig. LET OP: alle vrijgegeven '
      + 'gemeenten staan nu in `vrijgegeven`, dus activeren van een deel HAALT de rest weg en '
      + 'verwijdert hun pagina bij de volgende ketenrun.',
    geweigerd: r.geweigerd,
    niet_in_een_batch: r.pending,
    batches: r.batches,
  };
}

/**
 * Welke vrijgaveregels er overblijven als batch 1 tot en met `n` live gaat.
 *
 * PURE FUNCTIE, EN DAT IS HIER GEEN STIJLKEUZE. Dit is de enige berekening in
 * deze module die de publieke site verandert. Zat zij in de CLI, dan was de
 * enige manier om haar te toetsen het echte besluitbestand herschrijven — en
 * een toets die 326 pagina's weghaalt om te kijken of dat lukt, is geen toets
 * maar een incident.
 *
 * NIET-GEMEENTEROUTES BLIJVEN ALTIJD STAAN. `vrijgegeven` draagt ook het
 * nationale besluit over /nieuws, en dat heeft met de gemeentefasering niets
 * te maken. Een fasering die dat meeneemt, zet het nieuwskanaal op 404.
 */
export function vrijgegevenNa(besluit, batchlijst, n) {
  const houden = new Set(batchlijst.filter((b) => b.nummer <= n).flatMap((b) => b.routes));
  const vrijgegeven = {};
  const weg = [];
  for (const [k, v] of Object.entries(besluit.vrijgegeven || {})) {
    if (!k.startsWith('regios/') || houden.has(k)) vrijgegeven[k] = v;
    else weg.push(k);
  }
  return { vrijgegeven, weg, houden: [...houden].sort() };
}

/* --------------------------------------------------------------------- CLI */

function argvWaarde(naam) {
  const i = process.argv.indexOf(`--${naam}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const vandaag = process.env.VIBE_PEILDATUM || new Date().toISOString().slice(0, 10);
  const r = batches();

  console.log(`§12 · publicatiebatches, gemeten op ${vandaag}`);
  console.log(`  ${r.kandidaten.length} kandidaten · ${r.geweigerd.length} geweigerd door een poort · ${r.pending.length} zonder pagina`);
  console.log();
  for (const b of r.batches) {
    const br = b.graad_bereik ? ` graad ${b.graad_bereik[0]} tot ${b.graad_bereik[1]}` : '';
    console.log(`BATCH ${b.nummer} · ${b.naam} · ${b.aantal} routes${br}`);
    console.log(`  ${b.grond}`);
    const toon = argv.includes('--volledig') ? b.routes : b.routes.slice(0, 6);
    for (const x of toon) console.log(`    ${x}`);
    if (!argv.includes('--volledig') && b.routes.length > toon.length) {
      console.log(`    ... en nog ${b.routes.length - toon.length}; --volledig laat ze alle zien`);
    }
    console.log();
  }
  if (r.geweigerd.length) {
    console.log(`GEWEIGERD DOOR EEN POORT (${r.geweigerd.length}):`);
    for (const g of r.geweigerd) console.log(`  ${g.route.padEnd(44)} ${g.door}: ${g.fout.join(', ')}`);
    console.log();
  }
  console.log(`ZONDER PAGINA, DUS IN GEEN BATCH (${r.pending.length}):`);
  for (const p of r.pending) {
    console.log(`  ${p.route.padEnd(40)} ${p.staat} · bewijsscore ${p.bewijsscore} · ${p.beschikbare_feitsoorten.length} feitsoorten beschikbaar`);
    console.log(`      GEMETEN OORZAAK: ${p.gemeten_oorzaak}`);
    if (!p.reden_dekt_de_oorzaak) {
      console.log('      LET OP: de reden in routes.json noemt een ontbrekend bedrijventerrein terwijl er wél een bruikbaar terrein staat.');
    }
  }

  const activeer = argvWaarde('activeer');
  if (activeer !== undefined) {
    const n = Number(activeer);
    if (!Number.isInteger(n) || n < 1 || n > r.batches.length) {
      console.error(`\n--activeer verwacht een batchnummer 1 tot ${r.batches.length}`);
      process.exit(1);
    }
    const besluit = JSON.parse(readFileSync(BESLUITPAD, 'utf8'));
    const { vrijgegeven, weg, houden } = vrijgegevenNa(besluit, r.batches, n);
    console.log(`\n--activeer ${n}: ${houden.length} gemeenteroutes blijven vrijgegeven, ${weg.length} worden WEGGEHAALD.`);
    console.log('   Die pagina\'s verdwijnen bij de volgende ketenrun uit de site en uit de sitemap.');
    if (!argv.includes('--bevestig')) {
      console.log('   Er is NIETS geschreven. Voeg --bevestig toe om dit door te voeren.');
    } else {
      writeFileSync(BESLUITPAD, `${JSON.stringify({ ...besluit, vrijgegeven, _fase: `batch 1 t/m ${n} van gemeente-batches.mjs, gemeten ${vandaag}` }, null, 2)}\n`);
      console.log(`   publicatiebesluit.json herschreven. Draai nu node scripts/seo/bouw.mjs --offline.`);
    }
    process.exit(0);
  }

  if (argv.includes('--schrijf')) {
    const besluit = JSON.parse(readFileSync(BESLUITPAD, 'utf8'));
    besluit.publicatiebatches = batchblok(r, vandaag);
    writeFileSync(BESLUITPAD, `${JSON.stringify(besluit, null, 2)}\n`);
    console.log('\npublicatiebatches geschreven naar data/seo/publicatiebesluit.json — dit verandert geen enkele route.');
  } else {
    console.log('\n(niets geschreven; --schrijf zet de indeling in publicatiebesluit.json)');
  }
}
