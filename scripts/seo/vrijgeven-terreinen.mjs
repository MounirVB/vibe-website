#!/usr/bin/env node
/* ============================================================================
   VRIJGEVEN — DE TERREINPAGINA'S IN HET PUBLICATIEBESLUIT
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/seo/vrijgeven-terreinen.mjs            droogloop
     node scripts/seo/vrijgeven-terreinen.mjs --schrijf  schrijf de vrijgave
     node scripts/seo/vrijgeven-terreinen.mjs --intrekken <route> [...]

   WAAROM DIT SCRIPT BESTAAT, en waarom het NIET in de keten staat.

   `intelligence/ops/publicatiecontract.mjs` draagt een regel die elke
   regioroute die geen gemeente, provincie of wortel is, een VERANTWOORDING
   vraagt: een eigen project, of een regel in
   `data/seo/publicatiebesluit.json` onder `vrijgegeven`. Zonder zo'n regel
   faalt de poort — gemeten op 8 december 2026: "804 zonder verantwoording".

   Dat is geen formaliteit maar de plek waar een mens de verantwoordelijkheid
   neemt; `publicatiebesluit.json` zegt dat zelf. `scripts/seo/bouw.mjs` kan dat
   bestand daarom niet schrijven en dit script staat met opzet NIET in de
   ketenstappen: het wordt met de hand gedraaid, zoals `vrijgeven-r31.mjs` voor
   de gemeenten.

   DE REDEN PER ROUTE IS DE GEMETEN GROND VAN DÁT TERREIN, en niet 804 keer
   dezelfde zin. Elke regel noemt wat dit terrein onderscheidt: zijn naam en
   gemeente, het peiljaar (de licentievoorwaarde van IBIS), het aantal
   onderscheidende registervelden, de oppervlakte en de vorm volgens de
   ingetekende grens, en het aantal panden met hun dakvlak en bouwjaren. Dat
   zijn precies de metingen waarop de selectie hem heeft gekozen, en zij staan
   per route in `data/seo/terreinselectie.json`,
   `data/bedrijventerreinen/terreingrenzen.json` en
   `data/bedrijventerreinen/panden.json`.

   WAT DIT SCRIPT NIET DOET
     · het kiest niet. Alleen routes die in `terreinselectie.json` op INDEX
       staan krijgen een regel; die selectie is door `kies-terreinen.mjs`
       gemaakt en door de twintig sitepoorten gecontroleerd.
     · het raakt geen bestaande regel aan. Staat een route er al in, dan blijft
       de bestaande reden staan — die kan met de hand zijn geschreven.
     · het verwijdert niets. Intrekken gaat met `--intrekken <route>` en zet de
       route in `ingetrokken` mét de datum, zodat de poort "geen gepubliceerde
       URL verdwijnt zonder een regel in `ingetrokken`" hem kan vinden.
   ========================================================================== */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..');
export const BESLUITPAD = resolve(WORTEL, 'data', 'seo', 'publicatiebesluit.json');
export const SELECTIEPAD = resolve(WORTEL, 'data', 'seo', 'terreinselectie.json');
export const GRENZENPAD = resolve(WORTEL, 'data', 'bedrijventerreinen', 'terreingrenzen.json');
export const PANDENPAD = resolve(WORTEL, 'data', 'bedrijventerreinen', 'panden.json');

/* ══ DE OPDRACHT WAARONDER WORDT VRIJGEGEVEN, EN ZIJ IS VERSCHOVEN ══════════
   Hier stond de negentiende opdracht met §2 erbij: "Valideer en publiceer de
   huidige 1.260 indexeerbare routes daadwerkelijk op vibeenergy.nl." Die zin
   dekt de 804 terreinen die op 8 december 2026 al waren vrijgegeven — zij
   zaten in die 1.260.

   ZIJ DEKT DE NIEUWE ROUTES NIET, en dat is precies het soort citaat dat na
   verloop van tijd onjuist wordt zonder dat iemand het ziet. De 272 terreinen
   die er op 9 december 2026 bij komen, zijn NIEUWE routes buiten die 1.260; ze
   zijn mogelijk geworden doordat de 3DBAG-daklaag per terrein eigen inhoud
   toevoegde, waardoor de tekstoverlap onder de ongewijzigde poortdrempel van
   0,60 / 0,85 kwam.

   DE GROND IS DAAROM DE DEFINITIEVE UITVOERINGSOPDRACHT van 9 december 2026,
   §3: "Er geldt geen kunstmatige bovengrens voor het aantal pagina's. Wanneer
   duizenden pagina's aantoonbaar unieke en relevante waarde bieden, moeten
   deze ook daadwerkelijk worden gepubliceerd" — met in dezelfde paragraaf
   "Verlaag geen kwaliteitscriteria om aantallen te behalen", en dat is hier
   nagekomen: er is geen drempel aangeraakt.

   EEN BESTAANDE REGEL WORDT NIET HERSCHREVEN. De 804 die er al staan, dragen
   hun oorspronkelijke grond met de oorspronkelijke opdracht erin; dat is hun
   besluit op dát moment en het hoort niet achteraf te worden bijgewerkt. */
export const OPDRACHT = 'de definitieve uitvoeringsopdracht van 9 december 2026';
export const OPDRACHTPARAGRAAF = '§3';
export const OPDRACHTCITAAT = 'Er geldt geen kunstmatige bovengrens voor het aantal pagina\'s. '
  + 'Wanneer duizenden pagina\'s aantoonbaar unieke en relevante waarde bieden, moeten deze ook '
  + 'daadwerkelijk worden gepubliceerd.';

const lees = (pad) => (existsSync(pad) ? JSON.parse(readFileSync(pad, 'utf8')) : null);
const getal = (v) => new Intl.NumberFormat('nl-NL').format(v);
const ha = (v) => `${v.toFixed(1).replace('.', ',')} ha`;

/** Van RIN naar de rij uit een per_gemeente-laag. */
function perRin(laag) {
  const uit = new Map();
  for (const lijst of Object.values(laag?.per_gemeente || {})) {
    for (const rij of lijst) uit.set(String(rij.rin), rij);
  }
  return uit;
}

/**
 * De reden waarom DEZE route een eigen pagina verdient, uit de metingen.
 *
 * ELKE ZIN IS EEN GEMETEN WAARDE. Ontbreekt een laag voor dit terrein, dan
 * staat die zin er niet — in plaats van een nul of een streepje, want een
 * ontbrekende meting is geen meting van nul.
 */
export function redenVoor(terrein, { grens = null, panden = null } = {}) {
  const delen = [];
  delen.push(`Bedrijventerrein ${terrein.naam || terrein.route.split('/').pop()}`
    + (terrein.gemeentecode ? ` (gemeentecode ${terrein.gemeentecode})` : '')
    + (terrein.peiljaar ? `, IBIS-peiljaar ${terrein.peiljaar}` : ''));

  if (Number.isFinite(terrein.eigen_feiten)) {
    delen.push(`${terrein.eigen_feiten} onderscheidende registervelden`);
  }
  if (Number.isFinite(terrein.woorden)) delen.push(`${getal(terrein.woorden)} woorden eigen tekst`);
  if (Number.isFinite(terrein.interne_links)) {
    delen.push(`${terrein.interne_links} interne INDEX-links`);
  }

  if (grens) {
    const vorm = grens.compactheid === null ? null
      : (grens.compactheid < 0.3785 ? 'langgerekt'
        : (grens.compactheid > 0.64 ? 'compact' : 'gewoon van vorm'));
    delen.push(`de ingetekende grens omsluit ${ha(grens.oppervlakte_ha)}`
      + (grens.aantal_vlakken > 1 ? ` in ${grens.aantal_vlakken} losse delen` : '')
      + (vorm ? ` en is ${vorm} (compactheid ${String(grens.compactheid).replace('.', ',')})` : ''));
  }
  if (panden && panden.panden > 0) {
    delen.push(`${getal(panden.panden)} BAG-panden met ${ha(panden.dakvlak_m2_plat / 10000)} dakvlak`
      + (panden.bouwjaar_oudste && panden.bouwjaar_nieuwste
        ? `, bouwjaren ${panden.bouwjaar_oudste} tot ${panden.bouwjaar_nieuwste}` : '')
      + (panden.panden_voor_1992 > 0 ? ` waarvan ${getal(panden.panden_voor_1992)} van vóór 1992` : ''));
  }
  if (Number.isFinite(terrein.hoogste_jaccard)) {
    delen.push(`hoogste overlap jaccard ${String(terrein.hoogste_jaccard).replace('.', ',')}`
      + ` / dekking ${String(terrein.hoogste_dekking).replace('.', ',')} tegen de andere gekozen terreinen`);
  }

  return `${delen.join('; ')}. Vrijgegeven onder ${OPDRACHT}, ${OPDRACHTPARAGRAAF}: `
    + `"${OPDRACHTCITAAT}" De selectie staat in data/seo/terreinselectie.json en is door de `
    + 'twintig sitepoorten van scripts/seo/audit.mjs gekeurd; er is geen drempel verlaagd.';
}

export function bouwVrijgave({ selectie, grenzen, panden, bestaand }) {
  const grensPerRin = perRin(grenzen);
  const pandPerRin = perRin(panden);
  const nieuw = {};
  const overgeslagen = [];

  for (const t of (selectie?.terreinen || [])) {
    if (t.staat !== 'INDEX') continue;
    if (bestaand.vrijgegeven?.[t.route]) { overgeslagen.push(t.route); continue; }
    nieuw[t.route] = redenVoor(t, {
      grens: grensPerRin.get(String(t.rin)) || null,
      panden: pandPerRin.get(String(t.rin)) || null,
    });
  }
  return { nieuw, overgeslagen };
}

const isCli = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const argv = process.argv.slice(2);
  const schrijf = argv.includes('--schrijf');
  const intrekken = argv.includes('--intrekken')
    ? argv.slice(argv.indexOf('--intrekken') + 1).filter((a) => !a.startsWith('--'))
    : [];

  const bestaand = lees(BESLUITPAD);
  if (!bestaand) {
    console.error(`${BESLUITPAD} staat er niet; dit script schrijft geen nieuw besluitbestand.`);
    process.exit(1);
  }

  if (intrekken.length) {
    /* INTREKKEN IS EEN EIGEN HANDELING MET EEN EIGEN SPOOR. De poort "geen
       gepubliceerde URL verdwijnt zonder een regel in `ingetrokken`" leest dat
       veld; een route stil uit `vrijgegeven` halen zou die poort juist
       omzeilen. */
    const uit = { ...bestaand };
    uit.vrijgegeven = { ...bestaand.vrijgegeven };
    uit.ingetrokken = { ...(bestaand.ingetrokken || {}) };
    const datum = process.env.ROUTES_DATUM || new Date().toISOString().slice(0, 10);
    for (const route of intrekken) {
      if (!uit.vrijgegeven[route]) {
        console.error(`  ${route} staat niet in vrijgegeven; niets ingetrokken.`);
        continue;
      }
      uit.ingetrokken[route] = `Ingetrokken op ${datum}. De vrijgavereden was: `
        + `${uit.vrijgegeven[route]}`;
      delete uit.vrijgegeven[route];
      console.log(`  INGETROKKEN ${route}`);
    }
    if (schrijf) {
      writeFileSync(BESLUITPAD, `${JSON.stringify(uit, null, 2)}\n`);
      console.log(`\n  GESCHREVEN: ${BESLUITPAD}`);
    } else {
      console.log('\n  DROOGLOOP — niets geschreven.');
    }
    process.exit(0);
  }

  const { nieuw, overgeslagen } = bouwVrijgave({
    selectie: lees(SELECTIEPAD),
    grenzen: lees(GRENZENPAD),
    panden: lees(PANDENPAD),
    bestaand,
  });

  const sleutels = Object.keys(nieuw);
  console.log('='.repeat(92));
  console.log('VRIJGAVE VAN DE TERREINPAGINA\'S');
  console.log('='.repeat(92));
  console.log(`  al vrijgegeven       ${Object.keys(bestaand.vrijgegeven || {}).length}`);
  console.log(`  blijft ongemoeid     ${overgeslagen.length}`);
  console.log(`  nieuw vrij te geven  ${sleutels.length}`);
  for (const k of sleutels.slice(0, 3)) {
    console.log(`\n  ${k}\n    ${nieuw[k]}`);
  }
  if (sleutels.length > 3) console.log(`\n  ... en ${sleutels.length - 3} meer`);

  /* DE REDENEN MOETEN VAN ELKAAR VERSCHILLEN, en dat wordt hier gemeten in
     plaats van gehoopt. Zouden 804 routes dezelfde zin krijgen, dan is het
     geen verantwoording maar een stempel. */
  const uniek = new Set(Object.values(nieuw)).size;
  console.log(`\n  unieke redenen       ${uniek} van ${sleutels.length}`);
  if (sleutels.length && uniek < sleutels.length) {
    console.error('  FOUT: twee routes dragen exact dezelfde reden. Een verantwoording die voor '
      + 'twee pagina\'s gelijk is, verantwoordt geen van beide.');
    process.exitCode = 1;
  }

  if (schrijf && sleutels.length) {
    const uit = { ...bestaand, vrijgegeven: { ...bestaand.vrijgegeven, ...nieuw } };
    writeFileSync(BESLUITPAD, `${JSON.stringify(uit, null, 2)}\n`);
    console.log(`\n  GESCHREVEN: ${BESLUITPAD} — ${sleutels.length} route(s) vrijgegeven, `
      + `${overgeslagen.length} bestaande regel(s) onaangeroerd.`);
  } else if (!schrijf) {
    console.log(`\n  DROOGLOOP — niets geschreven: ${BESLUITPAD}`);
  }
}
