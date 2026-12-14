/* ============================================================================
   VIBE ENERGY — DE HELE SEO-KETEN IN DE JUISTE ORDE
   ----------------------------------------------------------------------------
   De stappen zijn afhankelijk van elkaar en de orde is niet vrij:

     1 haal-geo            netwerk; schrijft data/geo/
     2 haal-bewijs         netwerk; heeft data/geo nodig
     3 haal-bedrijfstakken netwerk; heeft data/geo nodig
     4 haal-netbeheerder   netwerk; heeft data/geo nodig
     5 kies-terreinen      rendert elke terreinkandidaat en meet de overlap;
                            schrijft data/seo/terreinselectie.json
     6 bouw-routes         heeft data/geo + data/bewijs + data/inhoud +
                            data/seo/terreinselectie.json nodig
     6 genereer            heeft data/seo/routes.json nodig; schrijft de HTML
     7 herstel-bestaand    werkt op de bestaande HTML; moet NA genereer, omdat
                           hij het manifest gebruikt om gegenereerde bestanden
                           over te slaan
     8 classificeer        leest de HTML; de integratiestap heeft hem nodig
     9 integreer-conversie sluit de conversieroute op de knoppen aan
    10 classificeer        OPNIEUW: de knoppen zijn veranderd en `cta_actueel`
                           beschrijft precies die knoppen
    11 sitemap             heeft het register EN de bestanden nodig
    12 audit               toetst de uitkomst

   WAAROM DE STAPPEN 8 TOT 10 ER SINDS 30 NOVEMBER 2026 IN STAAN, en dit is
   gemeten en niet beredeneerd:

     git archive HEAD | tar -x -C <kopie>              -> 395 aangesloten
     cd <kopie> && node scripts/seo/genereer.mjs       -> EXIT 0
     grep -rl data-conversie <kopie> --include=*.html  ->   2 aangesloten

   `genereer` schrijft 397 bestanden met `writeFileSync` en 393 daarvan droegen
   een aangesloten conversieknop. Eén ketenrun zonder integratiestap haalde die
   393 knoppen weg, gaf exit 0 en meldde er niets over — de hele
   websiteintegratie van ronde 3 weg, zonder dat één toets omviel.

   De integratie is dus geen losse pas naast de keten maar een stap ERIN.
   scripts/seo/test/integratie-duurzaamheid.test.mjs toetst zowel de orde
   hieronder als de uitkomst op schijf.

   DE NULMETING LOOPT HIER GEEN RISICO. De historische CTA-stand staat in
   data/seo/cta-nulmeting.json, en dat bestand wordt door GEEN enkele stap in
   deze keten geschreven — zie scripts/seo/cta-nulmeting.mjs.

   NIET in deze keten: scripts/seo/vrijgeven-r31.mjs. Dat is een redactioneel
   besluit en geen bouwstap; zie de toelichting bij `stappen` hieronder.

   De drie ophaalstappen zijn traag en vragen netwerk. Sla ze over met
   --offline als data/geo en data/bewijs al staan.

   Draaien:  node scripts/seo/bouw.mjs [--offline]
   ============================================================================ */
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const hier = dirname(fileURLToPath(import.meta.url));
const OFFLINE = process.argv.includes('--offline');

const stappen = [
  { naam: 'haal-geo', netwerk: true },
  { naam: 'haal-bewijs', netwerk: true },
  /* Release 3.1: het bedrijfstakprofiel. Na haal-geo, want het heeft het
     gemeenteregister nodig om CBS-rijen van opgeheven gemeenten te negeren. */
  { naam: 'haal-bedrijfstakken', netwerk: true },
  { naam: 'haal-netbeheerder', netwerk: true },
  /* DE TERREINGRENZEN. §3 van
     docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md vraagt deze
     laag te ontsluiten; `haal-terreingrenzen.mjs` haalt 22 MB geometrie op en
     bewaart de afgeleide maten (ongeveer 1,8 MB). Gemeten duur: 2 tot 5 s voor
     3.744 features. Hij staat IN de keten omdat de uitkomst idempotent is —
     dezelfde bron geeft hetzelfde bestand — en omdat de terreinselectie en de
     terreinpagina's hem lezen.

     `haal-panden.mjs` staat hier met opzet NIET in. Die stap doet één
     BAG-bevraging per terrein (3.641 stuks) en duurt daarmee ordes langer dan
     de hele keten; de BAG wijzigt maandelijks en IBIS jaarlijks, dus hoort hij
     bij de actualisatiefrequenties van §8 en niet bij elke build. Draai hem
     met de hand of uit de planner:
       node scripts/seo/haal-panden.mjs --schrijf --hervat */
  { naam: 'haal-terreingrenzen', netwerk: true, args: ['--schrijf'], toelichting: 'de ingetekende grens per bedrijventerrein' },
  /* vrijgeven-r31.mjs staat BEWUST NIET in deze keten.

     Hij stond er eerst wel, en dat was fout. Het publicatiebesluit is geen
     bouwstap maar een REDACTIONELE HANDELING — publicatiebesluit.json zegt
     zelf: "dit is de plek waar een mens de verantwoordelijkheid neemt". Een
     keten die dat bestand bij elke run opnieuw schrijft, publiceert stil elke
     gemeente die sinds de vorige run genoeg bewijs heeft gekregen. Precies wat
     de toestandsmachine moet tegenhouden.

     Het maakte gefaseerd uitrollen bovendien onmogelijk: `--fase 1` zette 18
     gemeenten in het besluit en de eerstvolgende ketenrun zette er weer 326 in.

     Draai hem dus met opzet, en commit de uitkomst:
       node scripts/seo/vrijgeven-r31.mjs [--fase 1] [--droog] */
  /* DE TERREINSELECTIE KOMT VÓÓR bouw-routes, want die leest haar uitkomst.
     §4 van docs/strategisch-dossier/12-opdracht-strategische-correctie.md:
     "Het systeem moet niet afhankelijk zijn van handmatige opdrachten om
     nieuwe pagina's te publiceren." Daarom staat deze stap IN de keten en niet
     ernaast. Gemeten duur: 49 s voor 3.646 kandidaten, twee drempels. */
  { naam: 'kies-terreinen', netwerk: false, args: ['--schrijf'], toelichting: 'welke bedrijventerreinen een eigen pagina krijgen' },
  { naam: 'kies-kandidaten', netwerk: false, args: ['--schrijf'], toelichting: 'welke pSEO-kandidaten alle acht poorten halen' },
  /* ---- DE VRIJGAVE, EN ZIJ STAAT HIER OM DE LAATSTE MENSENHAND WEG TE HALEN ----
     GEMETEN OP 11 DECEMBER 2026 OP PR #100: het publicatiecontract faalde met
     "50 zonder verantwoording". Elke nieuwe terreinroute op INDEX heeft een
     vrijgaveregel nodig, en die werden met de hand geschreven — dus bleef er na
     elke nachtelijke ronde een menselijke handeling nodig om goedgekeurde
     pagina's live te krijgen. De definitieve directiebesluiten van 9 december
     2026 verbieden juist die structurele handeling.

     DEZE STAP VERLAAGT GEEN DREMPEL. Zij geeft alleen routes vrij die
     `kies-terreinen` hierboven al op INDEX heeft gezet, en zij doet dat
     uitsluitend wanneer `_autovrijgave.aan` in het MENSENBESTAND
     data/seo/publicatiebesluit.json waar is. Staat dat uit, dan schrijft zij
     niets en faalt het publicatiecontract weer op "zonder verantwoording" —
     precies zoals het hoort.

     Zij schrijft NOOIT in publicatiebesluit.json; dat blijft mensenwerk. Haar
     eigen bestand is data/seo/vrijgave-keten.json. */
  {
    naam: 'vrijgeven-terreinen',
    netwerk: false,
    args: ['--synchroniseer', '--schrijf'],
    toelichting: 'de gekozen terreinen verantwoorden onder het vrijgavebeleid',
  },
  { naam: 'bouw-routes', netwerk: false },
  { naam: 'genereer', netwerk: false, args: ['--negeer-wachtrij'], toelichting: 'pass 1 — de kandidaat van elke route, wachtrij genegeerd zodat zij meetbaar is' },
  /* ---- DE HERSTELWACHTRIJ, TUSSEN TWEE GENERATORPASSEN ----
     Pass 1 hierboven schrijft de KANDIDAAT van elke route. Deze stap meet die
     boom met exact de definitie van poort 11 en houdt elke LIVE URL vast
     waarvan de kandidaat de drempel niet haalt; pass 2 schrijft voor die
     routes de goedgekeurde bytes terug.

     WAAROM TUSSEN TWEE PASSEN. De wachtrij moet de kandidaten MEten voordat zij
     kan besluiten, en de generator mag het grootboek voor een vastgehouden
     route niet bijwerken — anders krijgt die route de hash en de datum van de
     kandidaat terwijl er oude bytes op schijf komen. Renderen kost 957 ms, dus
     de tweede pas is goedkoop.

     GEMETEN AANLEIDING: ronde 48862436574 en 48935594686 vielen allebei op
     poort 11 (0,6148 en 0,6090) op LIVE paren, en de hele ronde ging verloren
     inclusief de daklaagvoortgang. Deze stap laat de rest van de ronde door. */
  {
    naam: 'herstelwachtrij',
    netwerk: false,
    args: ['--schrijf'],
    toelichting: 'houdt een live URL op haar goedgekeurde versie als de kandidaat poort 11 niet haalt',
  },
  { naam: 'genereer', netwerk: false, toelichting: 'pass 2 — de wachtrij toegepast' },
  { naam: 'herstel-bestaand', netwerk: false },
  /* ---- de integratie, en de twee classificatieruns eromheen ----
     Zie de kop van dit bestand voor de meting die deze drie stappen heeft
     afgedwongen (395 aangesloten knoppen -> 2 na één generatorrun).

     `--stil` houdt de ketenuitvoer leesbaar; de classificatiegenerator drukt
     anders per pagina een regel af. `--schrijf` is bij de integratiepas
     verplicht: zonder die vlag drukt hij een volledige uitslag af en raakt
     geen enkel bestand aan — dat heeft in deze sessie al één keer tot een
     verkeerde conclusie geleid. */
  { naam: 'classificeer', netwerk: false, args: ['--stil'], toelichting: 'invoer voor de integratiestap' },
  {
    naam: 'integreer-conversie',
    netwerk: false,
    args: ['--schrijf', '--json', 'data/seo/conversie-integratie.json'],
    toelichting: 'sluit de conversieroute op de bestaande knoppen aan',
  },
  /* De probleemkiezer (scripts/seo/lib/kiezer.mjs) na de integratie en vóór
     de tweede classificatie: `genereer` schrijft de pagina's opnieuw zonder
     hem, dus zonder deze stap zou elke ketenrun hem weer weghalen. Zijn zes
     kaarten zijn links naar /contact en horen dus in cta_actueel. */
  { naam: 'plaats-kiezer', netwerk: false, toelichting: 'zet de probleemkiezer onder de paginakop, of na de tweede sectie op plekpagina\'s' },
  { naam: 'classificeer', netwerk: false, args: ['--stil'], toelichting: 'legt de nieuwe knoppen vast in cta_actueel' },
  { naam: 'sitemap', netwerk: false },
  { naam: 'audit', netwerk: false },
];

let gefaald = null;
for (const st of stappen) {
  if (OFFLINE && st.netwerk) {
    console.log(`\n>>> ${st.naam} — OVERGESLAGEN (--offline)`);
    continue;
  }
  console.log(`\n>>> ${st.naam}${st.args?.length ? ` ${st.args.join(' ')}` : ''}${st.toelichting ? `  — ${st.toelichting}` : ''}`);
  try {
    const uit = execFileSync('node', [resolve(hier, `${st.naam}.mjs`), ...(st.args || [])], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    process.stdout.write(uit);
  } catch (e) {
    process.stdout.write(e.stdout || '');
    process.stderr.write(e.stderr || '');
    gefaald = st.naam;
    break;
  }
}

console.log('');
if (gefaald) {
  console.log(`KETEN GESTOPT bij ${gefaald}. De volgende stappen zijn NIET GEDRAAID.`);
  process.exit(1);
}
console.log('KETEN VOLLEDIG GEDRAAID.');
