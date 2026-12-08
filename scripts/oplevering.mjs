#!/usr/bin/env node
/* ============================================================================
   DE OPLEVERING — ÉÉN RUN, ÉÉN COMMIT, ÉÉN METING
   ----------------------------------------------------------------------------
   §80 van de Final Completion-opdracht: "De vorige ZIP vertegenwoordigde niet
   de definitieve commit. Voorkom herhaling. Genereer de definitieve oplevering
   uitsluitend vanuit de definitieve gecontroleerde commit."

   ───────────────── DE DRIE AFWIJKINGEN HADDEN ÉÉN OORZAAK ───────────────────
   De directie noemde drie verschillen tussen de ronde-3-ZIP en de repository:

     SHA 4bcf83a in plaats van b44ac7d
     drie ongecommitte wijzigingen
     1130 interne artefacten in plaats van 1201

   Nagemeten zijn dat niet drie fouten maar ÉÉN: het pakket is gebouwd uit een
   boom die nog bewoog. Het manifest noemt 4bcf83a met drie ongecommitte
   wijzigingen — de documentwijzigingen van V8, die daarna in b44ac7d landden.
   En `03-metingen/publiek-artefact.txt` in dat pakket zegt 1130 omdat die
   meting dateerde van vóór de laatste 71 profielcommits.

   Het pakket, de commit en de metingen kwamen dus uit drie verschillende
   momenten. Elk van die drie was op zijn eigen moment juist.

   ───────────────── WAT DIT SCRIPT DAARAAN VERANDERT ─────────────────────────
   Het weigert te bouwen uit een boom die nog beweegt, en het DRAAIT de
   metingen zelf in dezelfde run. Daarmee is er geen moment meer waarop de drie
   kunnen uiteenlopen:

     1. WERKBOOM SCHOON, anders stopt het. Niet met een waarschuwing: met
        exitcode 1 en de lijst gewijzigde bestanden. `--toch` bestaat, en dan
        komt de vuile stand MET de lijst in het manifest terecht — want een
        pakket dat zwijgt over zijn herkomst is erger dan een pakket dat het
        toegeeft.
     2. DE METINGEN KOMEN UIT DEZE RUN. Suite, poorten en artefactaantallen
        worden hier gedraaid en weggeschreven, niet uit een eerder bestand
        gelezen. Een meting van gisteren in een pakket van vandaag is precies
        wat er is misgegaan.
     3. DE COMMIT STAAT IN ELK BESTAND dat dit script schrijft, en in de
        manifestkop. Eén SHA, overal dezelfde.
     4. NA HET BOUWEN WORDT DE BOOM OPNIEUW GEMETEN. Heeft een meetstap zelf
        een bestand gewijzigd — en dat gebeurt: de SEO-keten schrijft naar de
        wortel — dan is het pakket niet reproduceerbaar en zegt dit script dat.

   ───────────────── WAT HET NIET DOET ────────────────────────────────────────
   Het maakt de ZIP niet. Dat doet `scripts/pakket.mjs`, met het manifest, de
   SHA-256 per bestand en de secretscontrole. Die scheiding blijft: dit script
   verzamelt en meet, dat script verpakt en verifieert.
   ========================================================================== */
import {
  existsSync, mkdirSync, cpSync, writeFileSync, statSync, rmSync,
} from 'node:fs';
import { join, dirname, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..');

const argv = process.argv.slice(2);
const vlag = (n, d = null) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const DROOG = argv.includes('--droog');
const TOCH = argv.includes('--toch');
const SNEL = argv.includes('--snel');
const UIT = resolve(vlag('uit', join(WORTEL, 'uitvoer', 'oplevering')));

const git = (...args) => {
  try { return execFileSync('git', args, { cwd: WORTEL, encoding: 'utf8' }).trim(); } catch { return null; }
};

/* ----------------------------------------------------------------------------
   DEZELFDE OPDRACHT, MAAR ZONDER `trim()` — en dat is geen smaakverschil.
   ----------------------------------------------------------------------------
   `git status --porcelain` levert per regel `XY<spatie><pad>`, en bij een
   gewijzigd maar niet gestageerd bestand is X een SPATIE: ` M scripts/x.mjs`.
   De `trim()` hierboven haalt die spatie van de EERSTE regel af, en de lezer
   hieronder doet `slice(3)`. Gemeten gevolg: het eerste gewijzigde bestand in
   de lijst verloor steeds zijn eerste letter — `cripts/eindoplevering.mjs` in
   plaats van `scripts/eindoplevering.mjs`.

   DAT RAAKT §80 RECHTSTREEKS. Deze lijst is het bewijs dat een pakket uit een
   bewegende boom komt; zij gaat mee in `oplevering.json`, in `INHOUD.md` en in
   de weigeringsmelding. Een bewijsregel met een afgekapt pad wijst naar een
   bestand dat niet bestaat.
-------------------------------------------------------------------------- */
const gitRuw = (...args) => {
  try { return execFileSync('git', args, { cwd: WORTEL, encoding: 'utf8' }); } catch { return ''; }
};

/* ============================================================================
   1 · DE WERKBOOM
   ========================================================================== */
export function werkboomstaat() {
  const vuil = gitRuw('status', '--porcelain');
  const regels = vuil.split('\n').filter(Boolean);
  return {
    schoon: regels.length === 0,
    aantal: regels.length,
    bestanden: regels.map((r) => r.slice(3)),
    commit: git('rev-parse', 'HEAD'),
    kort: git('rev-parse', '--short=12', 'HEAD'),
    tak: git('rev-parse', '--abbrev-ref', 'HEAD'),
  };
}

/* ============================================================================
   2 · DE METINGEN, IN DEZE RUN
   ----------------------------------------------------------------------------
   Elke stap noemt wat hij meet, wat hij wegschrijft, en of een niet-nul
   exitcode de oplevering moet blokkeren. Dat laatste onderscheid is er omdat
   één poort in deze repository met reden rood staat: `qa-host.mjs` meet de
   PRODUCTIE-apex, en die weigert echte browsers. Dat is een releasevoorwaarde
   (V8) en geen reden om geen pakket te kunnen maken — maar het hoort wel in de
   uitkomst te staan.
   ========================================================================== */
export const METINGEN = [
  {
    naam: 'suite', bestand: 'suite.txt', blokkeert: true,
    opdracht: ['scripts/toets.mjs'],
    wat: 'de volledige centrale testsuite',
  },
  {
    naam: 'publiek-artefact', bestand: 'publiek-artefact.txt', blokkeert: true,
    opdracht: ['scripts/publiek-artefact.mjs'],
    wat: 'de allowlist van de webroot en de artefactaantallen',
  },
  {
    naam: 'cta-classificatie', bestand: 'cta-classificatie.txt', blokkeert: true,
    opdracht: ['scripts/seo/classificeer.mjs', '--controle'],
    wat: 'de geclassificeerde stand tegen wat er in de pagina\'s staat',
  },
  {
    naam: 'secretaudit', bestand: 'secretaudit.txt', blokkeert: false,
    opdracht: ['scripts/release/secretaudit.mjs'],
    wat: 'geheimen in de werkboom, de historie en de artefacten',
  },
  {
    naam: 'geheimenscan', bestand: 'geheimenscan.txt', blokkeert: true,
    opdracht: ['intelligence/ops/geheimenscan.mjs'],
    wat: 'credentialvormen in de gevolgde bestanden',
  },
  {
    naam: 'gebiedsprofielen', bestand: 'gebiedsprofielen-vorm.txt', blokkeert: true,
    opdracht: ['scripts/rapport/gebiedsprofielen/cli.mjs', '--migreer', '--droog'],
    wat: 'of alle bewaarde profielen dezelfde vorm hebben',
  },
  {
    naam: 'authority', bestand: 'authority.txt', blokkeert: true,
    opdracht: ['scripts/authority/maak-bulletin.mjs', '--offline'],
    wat: 'de Authority-keten, offline en dus zonder netwerkverzoek',
  },
  {
    naam: 'requirements', bestand: 'requirements-controle.txt', blokkeert: true,
    opdracht: ['docs/strategisch-dossier/requirements.mjs', '--controle'],
    wat: 'of de centrale requirementsmatrix klopt met de werkelijkheid',
  },
  {
    naam: 'qa-host', bestand: 'qa-host.txt', blokkeert: false,
    opdracht: ['scripts/seo/qa-host.mjs'],
    wat: 'de productie-apex en de canonicalisatie — staat met reden op FAIL, zie V8',
  },

  /* ==========================================================================
     DE POORTEN VAN DE FINAL COMPLETION-RONDE
     --------------------------------------------------------------------------
     Zes metingen die er op 3 december 2026 bij zijn gekomen. Zij staan HIER en
     niet in een tweede opleveringsscript, want dan zou er een lijst zijn die
     wordt gedraaid en een lijst die wordt vergeten.

     DRIE VAN DE ZES STARTEN EEN EIGEN SERVER op een eigen poort, maken
     rapportages en ruimen die weer op. Dat duurt tientallen seconden per stuk;
     dat is de prijs van een oplevering die de DRAAIENDE opstelling meet in
     plaats van de broncode. De poorten zijn 4287 tot 4289 en liggen daarmee
     buiten het bereik dat de toetsen gebruiken.
     ======================================================================== */
  {
    naam: 'platform', bestand: 'platform-73.txt', blokkeert: true,
    opdracht: ['scripts/start.mjs', '--controleer', '--poort', '4287'],
    wat: 'de negentien onderdelen van §73 op de DRAAIENDE opstelling',
  },
  {
    naam: 'releasebranch', bestand: 'releasebranch-58.txt', blokkeert: true,
    opdracht: ['scripts/release/releasebranch.mjs'],
    wat: 'de negen controles van §58 op de publieke en de interne set',
  },
  {
    /* HET AANTAL STAAT HIER NIET MEER ALS TELWOORD. Deze regel beloofde
       'zeven onderdelen' terwijl `herstelproef.mjs` er NEGEN draagt — de twee
       databaseonderdelen van §60 waren er intussen bij gekomen. Een
       opleverregel die minder belooft dan er wordt gemeten, laat de directie
       precies de laag niet zien die eerder ontbrak.

       De omschrijving noemt daarom de ONDERDELEN en geen telwoord;
       `scripts/test/opleverteksten-60.test.mjs` legt haar tegen het register
       van de proef, en dat register wordt op zijn beurt tegen §60 in de
       opdracht zelf gelegd. */
    naam: 'herstelproef', bestand: 'herstelproef-60.txt', blokkeert: true,
    opdracht: ['scripts/release/herstelproef.mjs'],
    wat: 'back-up én werkelijke terugzetting van elk onderdeel dat §60 opsomt — inclusief '
      + 'de databasekant op een wegwerpcluster — met een negatieve proef',
  },
  {
    naam: 'demonstratie', bestand: 'demonstratie-76.txt', blokkeert: true,
    opdracht: ['scripts/demonstratie.mjs', '--poort', '4288'],
    wat: 'de acht stappen van §76 over vier klanttypen',
  },
  {
    naam: 'schaalbaarheid', bestand: 'schaalbaarheid-65.txt', blokkeert: false,
    opdracht: ['scripts/qa/schaalbaarheid.mjs', '--licht', '--poort', '4289'],
    wat: 'de twaalf onderdelen van §65 met de acht grootheden — blokkeert NIET, want een '
      + 'trage machine mag geen oplevering tegenhouden',
  },
  {
    naam: 'authority-producten', bestand: 'authority-producten.txt', blokkeert: true,
    opdracht: ['scripts/authority/maak-producten.mjs'],
    wat: 'de vier informatieproducten, gebouwd en getoetst ZONDER wegschrijven',
  },
  {
    /* ========================================================================
       DE MUTATIEPROEVEN OP DE RELEASEPOORTEN — serieel, en alleen hier.
       ------------------------------------------------------------------------
       Deze twee proeven planten met opzet een overtreding in een GEVOLGD
       bestand (`scripts/dev-server.mjs` en een CSV in `data/voorbeeld/`) en
       draaien dan de poort. Dat is de enige manier om te meten of de poort
       werkelijk iets vindt — en het is onverenigbaar met een PARALLELLE suite:
       tijdens de zes seconden dat de geplante regel er stond, las een
       gelijktijdige toets dat bestand en werd rood.

       `scripts/toets.mjs` draait daarom zonder `VIBE_MUTATIE_IN_BOOM` en slaat
       ze over, met een luide melding. Hier staan zij WEL aan, en deze meting
       draait serieel in de opleverronde — precies één keer.
       ====================================================================== */
    naam: 'mutatie-releasepoorten', bestand: 'mutatie-releasepoorten.txt', blokkeert: true,
    opdracht: ['--test', 'scripts/release/test/releasepoorten.test.mjs'],
    omgeving: { VIBE_MUTATIE_IN_BOOM: '1' },
    wat: 'de twee mutatieproeven die een overtreding in de BOOM planten; alleen serieel',
  },
  {
    /* §66 vraagt negentien gereviewde gebieden. Tot 3 december 2026 stond dat
       aantal alleen als tekst in het bewijsveld van ACC-06 ("vijftien van de
       negentien zijn nog niet apart gereviewd") en mat niets het. Deze meting
       legt de reviews die er LIGGEN tegen de VASTE lijst van negentien, zodat
       een ontbrekend gebied een gat is en niet een stille PASS.

       `blokkeert: false` met opzet: een gat in de reviewdekking is een
       openstaande taak en geen falende toets. Hij staat in de uitvoer en in
       het eindrapport; hij hoort de opleverronde niet rood te maken op iets
       wat geen regressie is. */
    naam: 'reviewrol', bestand: 'reviewrol.txt', blokkeert: false,
    opdracht: ['scripts/qa/reviewrol.mjs'],
    wat: 'de negentien reviewgebieden van §66 tegen een vaste lijst, met de kritieke bevindingen',
  },
  {
    /* §6 van de Final Acceptance Order: de eisenmatrix STRUCTUREEL valideren
       met een mechanisme dat dubbele sleutels EXPLICIET weigert. Dit blokkeert
       WEL, en dat is het verschil met de reviewrol: een gat in de
       reviewdekking is een openstaande taak, maar een structureel defect in
       het register dat de voortgang rapporteert, maakt elk getal in deze
       oplevering onbetrouwbaar. 21 van de 63 blokken droegen twee
       `status:`-sleutels en de matrix meldde `0 NIET_AFGEROND` terwijl zestien
       blokken dat letterlijk droegen. */
    naam: 'matrixvalidatie', bestand: 'matrixvalidatie.txt', blokkeert: true,
    opdracht: ['docs/strategisch-dossier/valideer.mjs'],
    wat: 'de structurele validatie van §6: unieke ids, unieke sleutels per object, geldige statussen, bestaande verwijzingen, geen kring',
  },
  {
    /* §7: de eenentwintig requirements die twee `status:`-sleutels droegen,
       opnieuw gemeten en NIET uit hun bewijsveld. Deze meting kijkt of de toets
       die een requirement noemt de implementatie die datzelfde requirement
       noemt werkelijk aanraakt — drie wezen naar `matrix.test.mjs`, de toets
       van het register zelf.

       Dit blokkeert WEL, om dezelfde reden als de matrixvalidatie: een
       decoratieve toetsverwijzing maakt de status van dat requirement een
       bewering zonder meting, en §5 verbiedt een gunstiger status zonder
       bewijs. Het verschil met de matrixvalidatie is wat er gemeten wordt —
       die kijkt of het register STRUCTUREEL klopt, deze of zijn verwijzingen
       ergens op UITKOMEN. */
    naam: 'zevenmeting', bestand: 'zevenmeting.txt', blokkeert: true,
    opdracht: ['docs/strategisch-dossier/zevenmeting.mjs'],
    wat: 'de §7-hermeting: raakt de genoemde toets de genoemde implementatie, of is de verwijzing decoratief',
  },
  {
    /* §16: de gemeentepagina's over dertien aspecten, met een uitslag in vier
       gradaties. Deze meting PUBLICEERT NIETS — zij verzet geen route en raakt
       het publicatiebesluit niet aan; dat is een eis van §16 en er staat een
       toets op de code die het bewijst.

       Zij blokkeert op een GEBLOKKEERDE pagina en op een ontbrekend bestand,
       maar NIET op een pagina die inhoudelijk klopt en nog niet publicatieklaar
       is: dat is een toestand van de release, geen defect. Juist dat
       onderscheid is wat §16 vraagt. */
    naam: 'gemeentepoort', bestand: 'gemeentepoort.txt', blokkeert: true,
    opdracht: ['scripts/seo/gemeentepoort.mjs'],
    wat: 'de §16-controle van de gemeentepagina\'s: dertien aspecten per pagina, vier gradaties, zonder iets te publiceren',
  },
  {
    /* §6 · DE NEGEN COMMERCIËLE INGANGEN, END-TO-END over de geïntegreerde
       opstelling. Dit harnas doorloopt alle negen en schrijft daarna de ledger
       `uitvoer/ingangen/dekking.json`.

       HIJ STAAT VÓÓR `negen-oplossingen` EN DAT IS GEEN SMAAK. Die poort LEEST
       die ledger om de dekkingsvraag te beantwoorden, en de ledger is met opzet
       genegeerd — het is een meetuitkomst en geen bron. Draait het harnas niet
       in dezelfde run, dan leest de §18-poort een afwezige of verouderde ledger
       en meldt zij acht dekkingsgaten op een stand waarin er nul zijn. Dat is
       precies de vorm die deze repository kent als "een toets die zijn omgeving
       pint in plaats van een koppeling": de uitslag hing dan aan een bestand dat
       een verse checkout niet heeft.

       De ledger draagt zelf een verouderingscontrole, dus een oude ledger
       liegt niet — hij zwijgt. Maar zwijgen is in een oplevering geen antwoord,
       en daarom wordt hij hier gemaakt. */
    naam: 'negen-ingangen', bestand: 'negen-ingangen.txt', blokkeert: true,
    opdracht: ['scripts/qa/negen-ingangen.mjs'],
    wat: 'de §6-ronde: alle negen commerciële ingangen end-to-end over de draaiende opstelling, met de ledger die de §18-poort leest',
  },
  {
    /* §18: de commerciële keten over de negen oplossingspagina's, langs de acht
       vragen van §67. Dit BLOKKEERT alleen op een DEFECT — een schakel die er
       hoort te zijn en er niet is. Een DEKKINGSGAT (een ingang die nooit
       end-to-end is doorlopen) en een BEWUSTE UITZONDERING (een vastgelegd
       directiebesluit) komen wel in het pakket en houden de uitgifte niet op.

       Dat onderscheid is de hele reden dat deze meting bestaat naast
       `demonstratie`. Die laatste draait de keten écht, over vier klanttypen;
       deze kijkt of de negen INGANGEN elk hun schakels hebben. Zou zij op een
       dekkingsgat blokkeren, dan houdt zij de uitgifte op tot de demonstratie
       negen klanttypen heeft — en dat is een besluit over de demonstratie en
       niet over de code. */
    naam: 'negen-oplossingen', bestand: 'negen-oplossingen.txt', blokkeert: true,
    opdracht: ['scripts/qa/negen-oplossingen.mjs'],
    wat: 'de §18-controle van de commerciële keten per oplossing: acht vragen, negen ingangen, defect apart van dekkingsgat',
  },
  {
    /* §19: de CTA-grendel op de releaseëenheid van V1. 395 pagina's wijzen naar
       /aanvraag en die route gaf op productie 404; deze meting weigert een
       eenheid waarin de pagina's en hun bestemming niet samen zitten.

       Hij staat hier met reden OOK in het pakket en niet alleen in de
       releasepoort: het pakket is wat de directie leest, en de vraag "zou een
       uitrol van deze stand 404's geven" hoort daar beantwoord te staan. */
    naam: 'releaseeenheid', bestand: 'releaseeenheid.txt', blokkeert: true,
    opdracht: ['scripts/release/releaseeenheid.mjs'],
    wat: 'de §19-grendel: elke bestemming die de conversieknoppen aanwijzen, zit in deze eenheid en wordt niet door de host weggefilterd',
  },
  {
    /* §5: per gedeeltelijk requirement de REDEN waarom het gedeeltelijk is, uit
       de zes die de order noemt. Hij blokkeert niet op het AANTAL gedeeltelijke
       requirements — dat is de stand van het werk en geen defect — maar wél
       zodra er een gedeeltelijk requirement ZONDER reden staat, of een reden bij
       een requirement dat niet meer gedeeltelijk is.

       Dat eerste laat "21 gedeeltelijk" als onbepaald werk lezen; dat tweede
       laat de directie werk zien dat al gedicht is. Beide maken dit deel van de
       oplevering onbetrouwbaar, en dat is dezelfde grond als bij
       `matrixvalidatie`. */
    naam: 'gedeeltelijk', bestand: 'gedeeltelijk.txt', blokkeert: true,
    opdracht: ['docs/strategisch-dossier/gedeeltelijk.mjs'],
    wat: 'de §5-classificatie: per gedeeltelijk requirement de reden, wie hem kan wegnemen, en of de grond in deze sessie is nagemeten',
  },
  {
    /* §5: de verantwoording van de 303 gaten uit de dekkingsanalyses. Elk gat
       draagt precies één uitkomst — opgelost, dubbel, zelf uitvoerbaar open,
       extern geblokkeerd, niet van toepassing of belegd bij een ander pakket —
       en elke regel draagt een SONDE die bij deze run wordt uitgevoerd.

       Hij blokkeert WEL, en om dezelfde grond als `matrixvalidatie` en
       `gedeeltelijk`: niet op het AANTAL open gaten, want dat is de stand van
       het werk, maar zodra een gat GEEN uitkomst heeft of zodra een sonde zijn
       eigen regel tegenspreekt. Dat tweede is wat deze meting toevoegt aan de
       andere twee: zij vindt een classificatie die is verouderd doordat de code
       onder haar is bewogen. Dertien van de 53 clusters die ronde 3 openliet,
       bleken bij nameting al gedicht — dat soort veroudering hoort niet in een
       opleverpakket te staan. */
    naam: 'verantwoording', bestand: 'verantwoording-303.txt', blokkeert: true,
    opdracht: ['docs/strategisch-dossier/verantwoording.mjs'],
    wat: 'de §5-verantwoording van de 303 gaten: één uitkomst per gat, met de sonde die haar in deze '
      + 'run naloopt en een verouderde classificatie rood maakt',
  },
  {
    /* DE NAMETING VAN DE TERUGMELDKETEN, en zij staat hier naast de
       verantwoording omdat zij de ZWAKSTE grond daarin meet. Voor 203 van de
       289 clusters rust de uitkomst op één feit — de ronde die het cluster
       bezat heeft het niet teruggemeld — en de sonde eronder meet of de
       integratiecommit van die ronde een voorouder van HEAD is. Dat is waar
       voor alle 203 tegelijk en zegt over een individueel gat niets.

       Gemeten op 5 december 2026: van dertien nagemeten regels weerspreken
       ACHT die keten. Eén daarvan — queueherstel, §60 post 8 — stond nog
       helemaal open en is in dit pakket gebouwd.

       Hij blokkeert WEL, en op hetzelfde punt als de verantwoording: niet op
       het aantal open gaten, maar zodra een nameting zijn eigen sonde
       tegenspreekt of zodra een cluster zijn laatste anker verliest. Een
       nameting die stil veroudert, is erger dan geen nameting: zij leent de
       stevigheid van een codemeting aan een tekst. */
    naam: 'nameting', bestand: 'nameting-terugmeldketen.txt', blokkeert: true,
    opdracht: ['docs/strategisch-dossier/gaten/nameting.mjs'],
    wat: 'de terugmeldketen nagemeten: per nagemeten gat de uitkomst met zijn sonde, en per '
      + 'terugmeldcluster of de grond in deze boom nog na te meten is',
  },
  {
    /* De gradatieclaim van het eindrapport tegen de centrale matrix. Hij staat
       hier omdat het pakket is wat de directie leest, en "technisch lokaal
       gereed" de uitspraak is waarop zij een uitrolbesluit baseert.

       Hij blokkeert WEL. Een laag die gradatie A claimt terwijl een van haar
       requirements onder LOKAAL_OPERATIONEEL staat, is geen openstaande taak
       maar een uitspraak die boven haar bewijs hangt — en dat maakt elke
       gradatie in dit pakket onbetrouwbaar. */
    naam: 'gradatiepoort', bestand: 'gradatiepoort.txt', blokkeert: true,
    opdracht: ['docs/strategisch-dossier/gradatiepoort.mjs'],
    wat: 'elke laag die gradatie A claimt, gelegd tegen de status van haar requirements, met de eis '
      + 'dat een uitzondering BIJ de claim staat',
  },
];

/* ============================================================================
   WAAROM §20 HIER NIET IN STAAT — EEN POORT DIE IK EERST VERKEERD PLAATSTE
   ----------------------------------------------------------------------------
   `scripts/release/paragraaf20.mjs` meet de twintig posten die §20 minimaal in
   het opleverpakket eist. Die poort hoort in het pakket, en de eerste plaatsing
   was hier: als achtentwintigste meting in METINGEN.

   GEMETEN WAAROM DAT FOUT IS. `eindoplevering.mjs` doet in deze volgorde:

     1. de staging WISSEN                      (regel ~1079)
     2. de metingen draaien, in METINGMAP      (regel ~1084)
     3. de zevenendertig onderdelen bouwen     (regel ~1097)

   Een §20-meting in stap 2 kijkt dus naar een map die één regel eerder is
   gewist, en meldt alle twintig posten LEEG — gegarandeerd, elke run. Dat
   bestand belandt daarna ÍN het pakket als het §20-bewijs, en zegt dan het
   tegendeel van de waarheid.

   Een tweede run na stap 3 zou het overschrijven, maar dan staat er tussentijds
   een verkeerd antwoord op schijf en blijft dat staan zodra de bouw ertussenin
   afbreekt. Een artefact dat alleen juist is als alles goed gaat, is geen
   bewijs. Daarom draait deze poort als EXPLICIETE STAP in
   `eindoplevering.mjs`, ná de onderdelen — zie daar stap 4.
   ========================================================================== */

export function meet({ map, snel = false }) {
  const uit = [];
  for (const m of METINGEN) {
    if (snel && m.naam !== 'requirements') {
      uit.push({ ...m, status: 'OVERGESLAGEN', waarom: '--snel: alleen de matrixcontrole is gedraaid' });
      continue;
    }
    const t0 = Date.now();
    /* DE OMGEVING PER METING. Eén meting heeft een vlag nodig —
       `VIBE_MUTATIE_IN_BOOM=1` voor de mutatieproeven die een overtreding in
       een GEVOLGD bestand planten. Die vlag staat bij de meting zelf en niet
       in een globale omgeving: wie hem per ongeluk voor de hele ronde zet,
       laat die proeven ook in de parallelle suite draaien, en dan maken zij
       gelijktijdige toetsen rood. */
    const r = spawnSync(process.execPath, m.opdracht, {
      cwd: WORTEL, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
      env: m.omgeving ? { ...process.env, ...m.omgeving } : process.env,
    });
    const ms = Date.now() - t0;
    const tekst = `# ${m.wat}\n# opdracht: node ${m.opdracht.join(' ')}\n`
      + `# gedraaid op ${new Date().toISOString()}\n# exitcode ${r.status}\n\n`
      + `${r.stdout || ''}${r.stderr ? `\n--- stderr ---\n${r.stderr}` : ''}`;
    if (map) writeFileSync(join(map, m.bestand), tekst);
    uit.push({
      naam: m.naam, bestand: m.bestand, blokkeert: m.blokkeert, wat: m.wat,
      exitcode: r.status, ms, status: r.status === 0 ? 'PASS' : 'FAIL',
    });
  }
  return uit;
}

/* ============================================================================
   3 · DE POSTEN
   ========================================================================== */
const ontbreekt = [];
const opgenomen = [];

function neem({ van, naar, wat, waarom_als_weg }) {
  const bron = resolve(van);
  if (!existsSync(bron)) {
    ontbreekt.push({ wat, pad: relative(WORTEL, bron), waarom: waarom_als_weg });
    return false;
  }
  const doel = join(UIT, naar);
  if (!DROOG) {
    mkdirSync(dirname(doel), { recursive: true });
    cpSync(bron, doel, { recursive: true });
  }
  const st = statSync(bron);
  opgenomen.push({
    wat, van: relative(WORTEL, bron), naar,
    soort: st.isDirectory() ? 'map' : 'bestand',
    bytes: st.isDirectory() ? null : st.size,
  });
  return true;
}

/* ---------------------------------------------------------------------- CLI */
if (import.meta.url === `file://${process.argv[1]}`) {
  const staat = werkboomstaat();

  console.log('OPLEVERING');
  console.log('='.repeat(92));
  console.log('');
  console.log(`  commit     ${staat.commit}`);
  console.log(`  tak        ${staat.tak}`);
  console.log(`  werkboom   ${staat.schoon ? 'schoon' : `${staat.aantal} gewijzigd bestand(en)`}`);
  console.log(`  doelmap    ${UIT}${DROOG ? '  — DROOG, er wordt niets geschreven' : ''}`);
  console.log('');

  /* GRENS 1. Een pakket uit een bewegende boom is niet reproduceerbaar, en
     dat is precies wat er de vorige keer is gebeurd. */
  if (!staat.schoon && !TOCH) {
    console.error('GESTOPT — de werkboom is niet schoon.');
    console.error('');
    for (const b of staat.bestanden.slice(0, 20)) console.error(`  ${b}`);
    if (staat.bestanden.length > 20) console.error(`  … en nog ${staat.bestanden.length - 20}`);
    console.error('');
    console.error('Een pakket uit een bewegende boom noemt een commit die niet draagt wat erin zit.');
    console.error('Commit eerst, of draai met --toch; dan komt deze lijst IN het manifest.');
    process.exit(1);
  }

  if (!DROOG) {
    rmSync(UIT, { recursive: true, force: true });
    mkdirSync(join(UIT, '03-metingen'), { recursive: true });
  }

  /* ---- de metingen, in deze run ---- */
  console.log('METINGEN — gedraaid in DEZE run, niet uit een eerder bestand gelezen');
  const uitslagen = meet({ map: DROOG ? null : join(UIT, '03-metingen'), snel: SNEL });
  for (const u of uitslagen) {
    const merk = u.status === 'PASS' ? 'PASS' : u.status === 'OVERGESLAGEN' ? '—   ' : 'FAIL';
    const extra = u.status === 'FAIL' && !u.blokkeert ? '  (blokkeert niet, zie de releasevoorwaarden)' : '';
    console.log(`  ${merk}  ${String(u.naam).padEnd(20)} ${u.ms ? `${String(u.ms).padStart(7)} ms` : ''}${extra}`);
  }
  const geblokkeerd = uitslagen.filter((u) => u.blokkeert && u.status === 'FAIL');
  console.log('');

  /* ---- de posten ---- */
  neem({
    van: join(WORTEL, 'uitvoer', 'voorbeelden-ronde3'), naar: '01-voorbeeldrapportages',
    wat: 'de voorbeeldrapportages met hun technische bijlagen',
    waarom_als_weg: 'draai eerst: node scripts/rapport/cli.mjs --voorbeelden --map uitvoer/voorbeelden-ronde3',
  });
  neem({
    van: join(WORTEL, 'uitvoer', 'browserreizen', 'afdrukken'), naar: '02-schermafdrukken',
    wat: 'de schermafdrukken van de browserreizen',
    waarom_als_weg: 'draai eerst: node scripts/browsertest-twaalf.mjs',
  });
  neem({
    van: join(WORTEL, 'uitvoer', 'browserreizen', 'twaalf-reizen.json'), naar: '02-schermafdrukken/twaalf-reizen.json',
    wat: 'het verslag van de browserreizen',
    waarom_als_weg: 'draai eerst: node scripts/browsertest-twaalf.mjs',
  });
  neem({
    van: join(WORTEL, 'docs', 'RELEASE-VOORWAARDEN.md'), naar: '04-besluiten/RELEASE-VOORWAARDEN.md',
    wat: 'de releasevoorwaarden', waarom_als_weg: 'dit bestand hoort in de repository te staan',
  });
  neem({
    van: join(WORTEL, 'docs', 'strategisch-dossier'), naar: '05-dossier',
    wat: 'het strategisch dossier met de letterlijke opdracht en de requirementsmatrix',
    waarom_als_weg: 'het dossier hoort in de repository te staan (§4)',
  });
  neem({
    van: join(WORTEL, 'uitvoer', 'reviews-ronde3'), naar: '06-reviews',
    wat: 'de onafhankelijke reviews', waarom_als_weg: 'de reviews zijn nog niet weggeschreven',
  });
  neem({
    van: join(WORTEL, 'data', 'gebiedsprofielen', 'index.json'), naar: '07-gebiedsprofielen/index.json',
    wat: 'de index van de gebiedsprofielen',
    waarom_als_weg: 'draai eerst de profielbouw',
  });
  neem({
    van: join(WORTEL, 'data', 'seo', 'paginaclassificatie.json'), naar: '08-website/paginaclassificatie.json',
    wat: 'de classificatie van alle publieke pagina\'s',
    waarom_als_weg: 'draai eerst: node scripts/seo/classificeer.mjs',
  });
  neem({
    van: join(WORTEL, 'data', 'seo', 'vlaggen.json'), naar: '08-website/vlaggen.json',
    wat: 'de feature flags per rapportagetype, met de reden per besluit',
    waarom_als_weg: 'dit bestand hoort in de repository te staan',
  });

  /* ---- het verslag ---- */
  const matrix = (() => {
    try {
      const r = spawnSync(process.execPath, ['docs/strategisch-dossier/requirements.mjs', '--json'], {
        cwd: WORTEL, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
      });
      return JSON.parse(r.stdout).per_status;
    } catch { return null; }
  })();

  /* ════════════ DE NAMETING SLUIT DE EIGEN DOELMAP UIT ═══════════════════
     Deze controle bestaat om te zien of een MEETSTAP de boom heeft veranderd —
     de SEO-keten schrijft naar de wortel, en dan is het pakket niet
     reproduceerbaar uit deze commit.

     Op 5 december 2026 vuurde zij op haar EIGEN uitvoer. De run begon met een
     schone boom, schreef drieëntwintig meetbestanden naar `uitvoer/oplevering/`
     — want dat is zijn opdracht — en concludeerde daarna dat de boom was
     veranderd. `reproduceerbaar: false`, met `ongecommitte_bestanden: []`: de
     poort zei dat er iets was veranderd en kon geen enkel bestand noemen.

     TWEE DINGEN WAREN FOUT, en elk op zijn eigen manier.

     1 · ZIJ VUURT ALTIJD. De doelmap wordt elke run gevuld, dus was het
     oordeel onafhankelijk van wat de metingen deden. Een vlag die altijd staat,
     draagt geen informatie — en dan leest een ECHTE verandering als de normale
     stand. Precies de vorm die deze repository deze week het vaakst heeft
     opgelevered: een poort die niet meet wat hij beweert.

     2 · ZIJ NOEMDE GEEN BESTAND. `ongecommitte_bestanden` werd gevuld uit de
     staat VÓÓR de bouw, en die was schoon. De lezer kreeg dus een waarschuwing
     zonder aanknopingspunt.

     Beide gerepareerd: de nameting negeert de doelmap, en wat zij overhoudt
     staat bij naam in `oplevering.json` én in de melding. */
  const doelRelatief = relative(WORTEL, UIT).split(sep).join('/');
  const naStaatRuw = werkboomstaat();
  const naBestanden = naStaatRuw.bestanden.filter((b) => {
    const pad = b.replace(/^"|"$/g, '');
    return !(doelRelatief && (pad === doelRelatief || pad.startsWith(`${doelRelatief}/`)));
  });
  const naStaat = {
    ...naStaatRuw,
    schoon: naBestanden.length === 0,
    aantal: naBestanden.length,
    bestanden: naBestanden,
  };
  const reproduceerbaar = naStaat.aantal === staat.aantal;

  const samen = {
    _wat: 'Deze oplevering is in ÉÉN run gemaakt: dezelfde commit, dezelfde metingen, hetzelfde moment. '
      + 'Zie de kop van scripts/oplevering.mjs voor waarom dat er in deze ronde toe doet.',
    commit: staat.commit,
    commit_kort: staat.kort,
    tak: staat.tak,
    werkboom_schoon_voor: staat.schoon,
    werkboom_schoon_na: naStaat.schoon,
    reproduceerbaar,
    ongecommitte_bestanden: staat.schoon ? [] : staat.bestanden,
    /* Wat de NAMETING overhield, buiten de doelmap. Dit veld bestond niet, en
       daardoor meldde `reproduceerbaar: false` een verandering zonder te zeggen
       welke. Een waarschuwing zonder aanknopingspunt is niet na te lopen. */
    door_een_meetstap_veranderd: naStaat.bestanden,
    nameting_negeerde: doelRelatief ? [doelRelatief] : [],
    gepusht: false,
    uitgerold: false,
    metingen: uitslagen,
    matrix_per_status: matrix,
    opgenomen,
    ontbreekt,
    opgemaakt: new Date().toISOString(),
  };

  if (!DROOG) {
    writeFileSync(join(UIT, 'oplevering.json'), `${JSON.stringify(samen, null, 2)}\n`);
    writeFileSync(join(UIT, 'INHOUD.md'), [
      '# Inhoud van deze oplevering', '',
      `Gemaakt in één run op commit \`${staat.kort}\` (tak \`${staat.tak}\`).`,
      `Werkboom bij het bouwen: **${staat.schoon ? 'schoon' : `${staat.aantal} gewijzigd bestand(en)`}**.`,
      `Na het bouwen: **${naStaat.schoon ? 'schoon' : `${naStaat.aantal} gewijzigd`}** — ${reproduceerbaar ? 'geen meetstap heeft de boom veranderd' : 'een meetstap HEEFT de boom veranderd; zie oplevering.json'}.`,
      '', '`PUSHED = NO` · `DEPLOYED = NO`', '',
      '## De metingen van deze run', '',
      '| meting | uitkomst | duur | wat er is gemeten |', '|---|---|---|---|',
      ...uitslagen.map((u) => `| \`${u.bestand || u.naam}\` | ${u.status}${u.status === 'FAIL' && !u.blokkeert ? ' (blokkeert niet)' : ''} | ${u.ms ? `${(u.ms / 1000).toFixed(1)} s` : '—'} | ${u.wat} |`),
      '', '## De posten', '',
      '| wat | uit | in het pakket |', '|---|---|---|',
      ...opgenomen.map((o) => `| ${o.wat} | \`${o.van}\` | \`${o.naar}\` |`),
      '', ontbreekt.length ? '## Wat er ontbreekt' : '## Er ontbreekt niets', '',
      ...(ontbreekt.length
        ? ['| wat | verwacht pad | waarom |', '|---|---|---|',
          ...ontbreekt.map((o) => `| ${o.wat} | \`${o.pad}\` | ${o.waarom} |`)]
        : ['Alle posten zijn opgenomen.']),
      '',
    ].join('\n'));
  }

  console.log(`POSTEN     ${opgenomen.length} opgenomen, ${ontbreekt.length} ontbreekt`);
  for (const o of ontbreekt) console.log(`  ONTBREEKT  ${o.wat}\n    ${o.waarom}`);
  console.log('');
  if (!reproduceerbaar) {
    console.log('LET OP — een meetstap heeft de werkboom veranderd. Het pakket is dan niet');
    console.log('reproduceerbaar uit deze commit. Dat staat in oplevering.json.');
    console.log('');
  }
  console.log('='.repeat(92));
  if (geblokkeerd.length) {
    console.error(`EINDOORDEEL = FAIL — ${geblokkeerd.length} blokkerende meting(en): ${geblokkeerd.map((u) => u.naam).join(', ')}`);
    process.exit(1);
  }
  if (ontbreekt.length) {
    console.log(`EINDOORDEEL = INCOMPLEET — ${ontbreekt.length} post(en) ontbreken; ONTBREEKT staat in INHOUD.md`);
    process.exit(1);
  }
  console.log('EINDOORDEEL = PASS');
  console.log('');
  console.log('Maak de ZIP met:');
  /* DE NAAM KOMT UIT DE OPDRACHT DIE NU GELDT, en niet uit een vorige. Dit is
     de derde naam in drie rondes, en dat is opzet:

       ronde 3  Vibe-Acquisition-Engine-Final-Completion-Review.zip
       ronde 4  Vibe-Acquisition-Engine-Final-Acceptance-Review.zip   (§27 MCO)
       ronde 5  Vibe-Acquisition-Engine-Production-Ready-Review.zip   (§20 FCO)

     De oude namen hier laten staan zou de nieuwe ronde het vorige pakket laten
     overschrijven — en `pakket.mjs` weigert dat ook, want hij overschrijft geen
     bestaand bestand. Een naam die achterloopt levert dus geen stil verkeerd
     pakket op maar een harde weigering, en die kost een ronde. */
  console.log(`  node scripts/pakket.mjs --bron ${relative(WORTEL, UIT)} --naam Vibe-Acquisition-Engine-Production-Ready-Review.zip`);
}
