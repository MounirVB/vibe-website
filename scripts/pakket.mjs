#!/usr/bin/env node
/* ============================================================================
   PAKKET — het reviewpakket voor directie bouwen en controleren
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/pakket.mjs --bron <map> --naam <bestandsnaam.zip> [--droog]

   Bouwt een ZIP met een MANIFEST (pad, bytes, SHA-256 per bestand) en draait
   daarvoor een SECRETSCONTROLE over élk bestand dat erin gaat.

   DRIE REGELS DIE DIT SCRIPT AFDWINGT, en waarom elk ervan er staat.

   1. GEEN SECRET, GEEN SLEUTEL, GEEN WACHTWOORD. Niet omdat het waarschijnlijk
      is, maar omdat een pakket dat naar buiten gaat niet terug te halen is. De
      controle kijkt naar de INHOUD en niet naar de bestandsnaam: een sleutel in
      een logregel in een meetrapport is net zo erg als een .env.
      Gemeten tijdens ronde 2: de wegwerp-beheersleutel van de ontwikkelserver
      belandde in een logbestand in de scratchpad. Die sleutel wordt per start
      opnieuw gegenereerd en gaf toegang tot niets dat nog draait — maar het is
      precies het soort bestand dat anders ongezien meereist.

   2. GEEN PERSOONSGEGEVENS. De rapportages in het pakket gaan over BESTAANDE,
      openbare adressen — dat moet, anders bewijzen zij niets — maar er hoort
      geen naam, e-mailadres of telefoonnummer van een aanvrager in.

   3. HET MANIFEST IS EEN BELOFTE. Elk bestand dat in de ZIP zit, staat erin met
      zijn SHA-256. Wie het pakket ontvangt, kan elk bestand narekenen. Een
      manifest dat niet klopt, is erger dan geen manifest; daarom wordt het na
      het inpakken TERUGGELEZEN uit de ZIP en opnieuw gehasht.
   ========================================================================== */
import { readdirSync, readFileSync, writeFileSync, statSync, existsSync, mkdtempSync, rmSync, cpSync, mkdirSync } from 'node:fs';
import { join, relative, dirname, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { controleerManifest } from './release/lib/manifestcontrole.mjs';

const argv = process.argv.slice(2);
const vlag = (n, d = null) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : (argv[i + 1]?.startsWith('--') ? true : argv[i + 1] ?? true);
};
const heeft = (n) => argv.includes(`--${n}`);

const BRON = vlag('bron');
const NAAM = vlag('naam');
if (typeof BRON !== 'string' || typeof NAAM !== 'string') {
  console.error('Gebruik: node scripts/pakket.mjs --bron <map> --naam <bestand.zip> [--droog]');
  process.exit(2);
}
if (!existsSync(BRON)) {
  console.error(`Bronmap '${BRON}' bestaat niet.`);
  process.exit(2);
}

/* ==========================================================================
   DE SECRETSCONTROLE
   --------------------------------------------------------------------------
   Patronen die een geheim verraden. Elk patroon heeft een reden; een patroon
   dat te breed is, levert ruis en dan wordt de controle uitgezet.
   ========================================================================== */
const GEHEIMEN = [
  {
    naam: 'private key',
    /* ======================================================================
       DE HEADER ALLEEN IS GEEN SLEUTEL — en dat heeft dit pakket op
       3 december 2026 twee valse bevindingen gekost, op precies de plek waar
       de tekst hóórt te staan: de patroontabel van `secretaudit.mjs`, die in
       het pakket zit omdat §79 om 'Secret scanning' vraagt.

       Dezelfde les als in `intelligence/ops/geheimenscan.mjs`: een poort die
       haar eigen patroontabel vindt, is in dit project nu zes keer gezet, en
       de oplossing is de VORM en niet een uitzonderingslijst. Een echte
       PEM-sleutel heeft een lichaam van honderden base64-tekens; honderd is
       een ruime ondergrens (EC ruim 200, RSA-2048 ruim 1.600).

       EN EEN SLEUTEL OP ÉÉN REGEL WORDT OOK GEVONDEN: wie een servicesleutel
       in broncode zet, doet dat met `\n`-ontsnappingen in plaats van echte
       regeleinden, en die vorm telt mee in het lichaam.

       EN EEN SLEUTEL OVER MEER REGELS OOK — dat was de helft die hier nog
       ontbrak. De lichaamsklasse droeg base64 plus de twee TEKENS
       backslash-n, maar geen ECHT regeleinde. `openssl` breekt een sleutel
       op 64 kolommen, dus na 64 tekens botste het patroon op een regeleinde
       dat er niet in mocht en viel de treffer weg. Gemeten op een PEM van
       zes regels van 64 tekens: zonder `[\r\n]` geeft dit patroon false, met
       `[\r\n]` true; op één lange regel geven beide true. Dat is precies de
       vorm die een echte privésleutel op schijf heeft, dus zonder die klasse
       keurde de ZIP-generatie een pakket met een sleutel erin goed.
       ==================================================================== */
    patroon: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----(?:\\n|[\r\n\s])*(?:[A-Za-z0-9+/=]|\\n|[\r\n]){100,}/,
  },
  { naam: 'AWS-sleutel', patroon: /\bAKIA[0-9A-Z]{16}\b/ },
  /* EEN SLEUTEL DIE OP EEN STREEPJE EINDIGT IS EEN GELDIGE SLEUTEL. Het
     patroon droeg een afsluitende `\b`, en die eist een woordgrens NA de 35
     tekens. `{35}` is exact, dus er is geen terugvalweg: eindigt de sleutel
     op `-`, dan staat er een niet-woordteken naast een niet-woordteken en is
     er geen grens. Bij een afsluitende `_` gaat het wél goed — `_` is zelf
     een woordteken — en dat maakt het defect moeilijk te zien. Gemeten op
     'AIza' + 34 tekens + '-': met `\b` false, met de negatieve vooruitblik
     true. secretaudit.mjs:113 en intelligence/ops/geheimenscan.mjs:91 dragen
     deze vorm al; dit was de derde patroontabel. */
  { naam: 'Google API-sleutel', patroon: /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/ },
  { naam: 'Slack-token', patroon: /\bxox[baprs]-[0-9A-Za-z-]{10,}/ },
  { naam: 'GitHub-token', patroon: /\bgh[pousr]_[0-9A-Za-z]{30,}\b/ },
  { naam: 'Resend-sleutel', patroon: /\bre_[0-9A-Za-z_]{20,}\b/ },
  { naam: 'Stripe-sleutel', patroon: /\bsk_(live|test)_[0-9A-Za-z]{20,}\b/ },
  { naam: 'JSON Web Token', patroon: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  {
    naam: 'verbinding met wachtwoord',
    /* postgres://gebruiker:wachtwoord@host — het wachtwoord staat in de URL.
       `:password@` met een echt woord ertussen; een plaatshouder als
       `:WACHTWOORD@` of `:***@` wordt niet gemeld. */
    /* EN EEN REGEX-LITERAL IS GEEN VERBINDING. Gemeten: de patroontabel van
       `secretaudit.mjs` draagt `postgres(?:ql)?:\/\/...` als PATROON, en dat
       matchte op dit patroon. Een echte verbindings-URL draagt geen
       regex-metatekens in het gebruikersdeel; `(`, `?`, `[`, `\` en `|`
       sluiten de treffer daarom uit. */
    patroon: /\b[a-z+]{3,12}:\/\/(?![^\s@]*[()?[\]\\|])[^\s:/@]+:(?!WACHTWOORD|wachtwoord|\*+|<)[^\s:/@]{6,}@/,
  },
  {
    naam: 'beheersleutel van de ontwikkelserver',
    /* Gemeten vorm: 48 tekens base64url achter het woord `beheersleutel`. */
    patroon: /beheersleutel\s+[0-9A-Za-z_-]{24,}/i,
  },
  {
    naam: 'toegewezen geheim',
    /* `SOMETHING_SECRET=...`, `api_key: "..."`, met een waarde die geen
       plaatshouder is. Vier tekens minimum zou elk `KEY=x` melden. */
    patroon: /\b([A-Z_]*(?:SECRET|TOKEN|PASSWORD|APIKEY|API_KEY)[A-Z_]*)\s*[:=]\s*["']?(?!(?:<|\$\{|\*|x{3,}|…|placeholder|CHANGEME|hier|uw-))([0-9A-Za-z/+_-]{12,})/i,
    /* EEN SCHREEUWENDE NAAM IS GEEN WAARDE. GEMETEN: `secretnaam:
       'RAPPORT_EP_ONLINE_SLEUTEL'` in integratiebeheer.mjs werd gemeld — het
       woord 'secretnaam' draagt SECRET en de waarde is lang genoeg. Maar dat
       is de NAAM van een omgevingsvariabele, precies wat een register over
       bronnen hoort vast te leggen. Een echte sleutel is gemengd van kast;
       KAPITALEN_MET_UNDERSCORES is in deze codebasis altijd een naam. */
    uitzondering: (treffer) => {
      const waarde = /["']?([0-9A-Za-z/+_-]{12,})$/.exec(treffer)?.[1] || '';
      return /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/.test(waarde);
    },
  },
];

/* Persoonsgegevens die van een AANVRAGER kunnen komen. Een openbaar adres is
   géén persoonsgegeven in deze zin: dat is juist wat het product aantoont. */
/* ==========================================================================
   E-MAILADRESSEN — en het verschil dat ertoe doet
   --------------------------------------------------------------------------
   Het verbod gaat over persoonsgegevens VAN EEN AANVRAGER. Niet elk adres in
   een pakket is dat. Gemeten bij het bouwen van dit pakket vonden wij er drie
   soorten, en zij vragen een ander antwoord:

     een aanvragersadres      hard weigeren — dit is waar de regel over gaat
     een synthetisch adres    toestaan; 'aanvaller@evil.com' in een
                              aanvalstoets is juist de bedoeling
     een functionele postbus  toestaan; 'secretariaat.dte@acm.nl' komt uit een
                              openbare Staatscourantpublicatie, is van een
                              organisatie en niet van een persoon, en staat in
                              een fixture waarop een parser wordt getoetst

   DE TOESTEMMING WORDT NIET VERZWEGEN. Elk toegestaan adres komt in het
   manifest te staan, met de grond waarop het is toegelaten. Een uitzondering
   die onzichtbaar is, is geen uitzondering maar een gat: wie het pakket
   ontvangt, hoort te zien wat de controle heeft doorgelaten en waarom.

   De lijsten zijn met opzet kort en elke regel heeft een vindplaats. Een
   lijst die groeit met elk nieuw domein is een woordenboek, en dat is nooit
   af — zie dezelfde les bij de bladkeuring. */
const ADRESGRONDEN = [
  {
    grond: 'eigen adres van Vibe Energy',
    patroon: /@(vibeenergy\.nl|vibe-energy\.nl)$/i,
  },
  {
    /* ══════════ TWEE PROEFGEVALLEN VAN DE TESTADRESDETECTOR ═════════════════
       GEMETEN OP 7 DECEMBER 2026: de eerste §35-bouw weigerde op precies deze
       twee, beide gevonden in `24-testresultaten/metingen/suite.txt`. Dat
       bestand is post 14 van §35 — "Definitieve testresultaten" — en draagt de
       stdout van de suite, inclusief de TITELS van de toetsen.

       EN DIE TITELS ZIJN HET PUNT. Beide adressen staan in
       scripts/release/productieconfiguratie: zij zijn de proefgevallen waarmee
       `testwaarde()` wordt gemeten, en zij meten tegengestelde kanten.

         protest@attest.nl             moet WORDEN DOORGELATEN — "beide helften
                                       bevatten test" en toch is dit geen
                                       testomgeving. Een valse-positieve proef.
         no-reply@test.vibeenergy.nl   moet WORDEN GEWEIGERD — "een testdomein
                                       in een volledige afzender". De
                                       tegenproef.

       ZE VERANDEREN IS GEEN OPTIE: dan vernietig ik de twee proeven die de
       detector eerlijk houden, en dat is een acceptatiecriterium verlagen.
       Weglaten van het suitebestand is dat ook — §35 eist het.

       WAT DEZE TOELATING NIET IS: een wildcard. Het patroon noemt de twee
       adressen bij naam en niets anders; `attest.nl` als geheel blijft dus een
       bevinding, en een derde proefgeval moet hier opnieuw worden afgewogen.
       Geen van beide is van een AANVRAGER, en daar gaat het verbod over.
       ==================================================================== */
    grond: 'proefgeval van de testadresdetector in scripts/release/productieconfiguratie, '
      + 'zichtbaar in de suitetranscriptie; van geen persoon en van geen aanvrager',
    patroon: /^(protest@attest\.nl|no-reply@test\.vibeenergy\.nl)$/i,
  },
  {
    grond: 'synthetisch toetsadres',
    /* `.invalid` is door RFC 2606 gereserveerd en kan per definitie niet
       bestaan — elk adres erop is synthetisch, ongeacht wat ervoor staat.
       Gemeten: 'iemand@synthetisch.invalid' in de privacytoetsen viel buiten
       een eerdere, te enge versie van dit patroon. */
    patroon: /@([^@\s]*\.)?(example\.(com|org|net)|test\.nl|evil\.com)$|\.invalid$/i,
  },
  {
    grond: 'functionele postbus van een overheidsorganisatie uit een openbare publicatie',
    /* ACM-post@acm.nl en secretariaat.dte@acm.nl, gemeten in de
       Staatscourant-fixtures van de Authority-laag. */
    patroon: /@(acm|rvo|kadaster|cbs|overheid)\.nl$/i,
  },
  {
    grond: 'functionele postbus van een DATABRONHOUDER, in een document DAT VOOR DE DIRECTIE IS',
    /* ======================================================================
       GEMETEN BIJ HET BOUWEN VAN DE EINDOPLEVERING: vijf bevindingen, alle
       vijf in `docs/implementatie-fase1/aanvraagmails.md` en
       `docs/implementatie-fase1/directie-actielijst.md`. Het zijn de
       openbare contactpostbussen van drie bronhouders:

         centraaldataloket@partnersinenergie.nl   de Capaciteitskaart
         beterbenuttennet@netbeheernederland.nl  Netbeheer Nederland
         ibis@gbo-provincies.nl                  IBIS bedrijventerreinen

       DIT IS GEEN GAT MAAR HET DOEL VAN DIE DOCUMENTEN. De directie-actielijst
       bestaat om te zeggen WIE er moet worden aangeschreven; een lijst zonder
       adres is geen actielijst. Alle drie zijn organisatiepostbussen uit een
       openbare bron, geen van drie is van een persoon, en geen van drie is van
       een AANVRAGER — en dáár gaat het verbod over.

       ZIJ KOMEN IN HET MANIFEST TE STAAN met deze grond erbij, zoals elke
       toelating. Een uitzondering die onzichtbaar is, is een gat.
       ==================================================================== */
    patroon: /@(partnersinenergie\.nl|netbeheernederland\.nl|gbo-provincies\.nl)$/i,
  },
];

const PERSOONSGEGEVENS = [
  {
    naam: 'e-mailadres',
    /* HET DOMEIN MOET EEN LETTER DRAGEN, en dat is geen verfijning maar een
       correctie op een gemeten valse meldingenstroom.
                                                                     ·
       GEMETEN: dit patroon gaf 287 bevindingen op één bestand,
       `07-gebiedsprofielen/index.json`. Alle 287 waren profielnamen:
       `GM1659@2026.json`. De gebiedsprofielen heten `<identificatie>@<jaargang>.json`
       — de jaargang staat met opzet in de bestandsnaam, zodat een profiel van
       een herindeling niet stil over dat van vorig jaar heen schrijft.
                                                                     ·
       Voor dit patroon was dat een adres: lokaal deel `GM1659`, domein
       `2026.json`, en `json` is een geldige reeks letters. 287 meldingen die
       alle 287 onjuist zijn, maken de scan onbruikbaar — de lezer leert ze
       wegklikken, en dan glipt de 288e erdoor die wél een adres is.
                                                                     ·
       DE DISCRIMINATOR: het eerste domeinlabel van een echt e-mailadres
       draagt minstens één letter. `2026` niet. `vibeenergy` wel. Dit is
       nauwkeuriger dan het bestand uitzonderen, want in dát geval zou een
       werkelijk adres in de profielindex onzichtbaar worden. */
    patroon: /\b[A-Za-z0-9._%+-]+@(?=[A-Za-z0-9-]*[A-Za-z])[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    grondVoor: (adres) => ADRESGRONDEN.find((g) => g.patroon.test(adres))?.grond || null,
  },
];

/* Bestandstypen die binair zijn; die worden niet op tekst gescand maar wél
   gehasht en geteld. */
const BINAIR = /\.(png|jpe?g|gif|webp|pdf|zip|woff2?|ttf|otf|ico|mp4|wasm)$/i;

function alleBestanden(map) {
  const uit = [];
  for (const item of readdirSync(map, { withFileTypes: true })) {
    const pad = join(map, item.name);
    if (item.isDirectory()) { uit.push(...alleBestanden(pad)); continue; }
    uit.push(pad);
  }
  return uit;
}

function sha256(pad) {
  return createHash('sha256').update(readFileSync(pad)).digest('hex');
}

/* Wat de controle heeft TOEGELATEN, met de grond. Gaat naar het manifest. */
const toegelaten = [];

function scan(pad) {
  const bevindingen = [];
  if (BINAIR.test(pad)) return bevindingen;
  let tekst;
  try { tekst = readFileSync(pad, 'utf8'); } catch { return bevindingen; }

  for (const g of GEHEIMEN) {
    const m = g.patroon.exec(tekst);
    if (m && !(g.uitzondering && g.uitzondering(m[0]))) {
      bevindingen.push({
        soort: 'GEHEIM', wat: g.naam,
        /* NOOIT de waarde zelf loggen: dan staat het geheim in de uitvoer van
           de controle die het moest tegenhouden. */
        waar: `regel ${tekst.slice(0, m.index).split('\n').length}`,
      });
    }
  }

  for (const p of PERSOONSGEGEVENS) {
    for (const t of [...new Set(tekst.match(p.patroon) || [])]) {
      const grond = p.grondVoor ? p.grondVoor(t) : null;
      if (grond) { toegelaten.push({ adres: t, grond, bestand: pad }); continue; }
      bevindingen.push({ soort: 'PERSOONSGEGEVEN', wat: p.naam, waar: t });
    }
  }
  return bevindingen;
}

/* ========================================================================== */
const bestanden = alleBestanden(BRON).sort();
if (!bestanden.length) {
  console.error(`Geen bestanden in '${BRON}'.`);
  process.exit(2);
}

console.log(`PAKKET — ${bestanden.length} bestanden uit ${BRON}\n`);

console.log('SECRETSCONTROLE');
const alleBevindingen = [];
for (const b of bestanden) {
  for (const v of scan(b)) alleBevindingen.push({ bestand: relative(BRON, b), ...v });
}
if (alleBevindingen.length) {
  for (const v of alleBevindingen) {
    console.log(`  ${v.soort.padEnd(16)} ${v.wat.padEnd(34)} ${v.bestand}  (${v.waar})`);
  }
  console.log(`\n  ${alleBevindingen.length} bevinding(en). Het pakket wordt NIET gebouwd.`);
  process.exit(1);
}
console.log('  schoon — geen geheim, geen sleutel, geen persoonsgegeven van een aanvrager');
if (toegelaten.length) {
  const perGrond = new Map();
  for (const t of toegelaten) {
    if (!perGrond.has(t.grond)) perGrond.set(t.grond, new Set());
    perGrond.get(t.grond).add(t.adres);
  }
  console.log('  toegelaten adressen, met de grond:');
  for (const [grond, set] of perGrond) {
    console.log(`    ${[...set].join(', ')}  — ${grond}`);
  }
}
console.log('');

/* ------------------------------------------------------------- het manifest */
const regels = [];
let totaal = 0;
for (const b of bestanden) {
  const rel = relative(BRON, b);
  const bytes = statSync(b).size;
  totaal += bytes;
  regels.push({ pad: rel, bytes, sha256: sha256(b) });
}

const nu = new Date().toISOString().slice(0, 19).replace('T', ' ');
const sha = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout?.trim() || 'onbekend';
const tak = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).stdout?.trim() || 'onbekend';
const vuil = spawnSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).stdout?.trim();

const manifest = [
  `MANIFEST — ${NAAM}`,
  `opgemaakt     ${nu}`,
  `commit        ${sha}`,
  `tak           ${tak}`,
  `werkboom      ${vuil ? `${vuil.split('\n').length} ongecommitte wijziging(en)` : 'schoon'}`,
  `bestanden     ${regels.length}`,
  `totaal        ${(totaal / 1024 / 1024).toFixed(2)} MB`,
  '',
  ...(toegelaten.length ? [
    'TOEGELATEN ADRESSEN. De controle heeft deze e-mailadressen doorgelaten,',
    'met de grond erbij. Geen ervan is van een aanvrager:',
    ...[...new Map(toegelaten.map((t) => [t.adres, t.grond]))]
      .map(([adres, grond]) => `  ${adres.padEnd(34)} ${grond}`),
    '',
  ] : []),
  'SECRETSCONTROLE: schoon. Gescand op private keys, cloudsleutels, tokens,',
  'verbindings-URLs met wachtwoord, toegewezen geheimen en e-mailadressen van',
  'aanvragers. Binaire bestanden zijn niet op tekst gescand; zij zijn wel',
  'gehasht en geteld.',
  '',
  'Elk bestand hieronder staat met zijn SHA-256. Narekenen:',
  '  shasum -a 256 <bestand>',
  '',
  'BYTES        SHA-256                                                           PAD',
  ''.padEnd(100, '-'),
  ...regels.map((r) => `${String(r.bytes).padStart(11)}  ${r.sha256}  ${r.pad}`),
].join('\n');

if (heeft('droog')) {
  console.log(manifest.split('\n').slice(0, 20).join('\n'));
  console.log(`\n… ${regels.length} regels. Droge run: er is niets ingepakt.`);
  process.exit(0);
}

/* ---------------------------------------------------------------- inpakken */
const werk = mkdtempSync(join(tmpdir(), 'vibe-pakket-'));
const doelmap = join(werk, basename(NAAM, '.zip'));
mkdirSync(doelmap, { recursive: true });
cpSync(BRON, doelmap, { recursive: true });
writeFileSync(join(doelmap, 'MANIFEST.txt'), `${manifest}\n`);

const zip = join(process.env.HOME, 'Desktop', NAAM);
if (existsSync(zip)) {
  console.error(`'${zip}' bestaat al. Verwijder of hernoem hem eerst; dit script overschrijft niet.`);
  rmSync(werk, { recursive: true, force: true });
  process.exit(2);
}

const r = spawnSync('zip', ['-r', '-q', zip, '.'], { cwd: doelmap });
if (r.status !== 0) {
  console.error(`zip mislukte met status ${r.status}`);
  rmSync(werk, { recursive: true, force: true });
  process.exit(1);
}

/* ------------------------------------------------- het manifest terugrekenen */
const terug = mkdtempSync(join(tmpdir(), 'vibe-pakket-controle-'));
spawnSync('unzip', ['-q', zip, '-d', terug]);
/* BEIDE RICHTINGEN, en de controle zelf woont in een eigen module. §20 vraagt
   een manifest dat in beide richtingen is nagerekend; tot 5 december 2026 liep
   hier alleen richting 1 — een lus over `regels`, die per definitie niets kan
   zien wat BUITEN die lijst in de ZIP is beland. Dat is de kant waarlangs
   ongekeurd materiaal binnenkomt, want wat het manifest niet noemt, heeft ook de
   geheimencontrole hierboven niet gezien.

   De controle staat in `scripts/release/lib/manifestcontrole.mjs` en niet hier,
   omdat dit script geen main guard heeft: importeren zou een ZIP op het
   bureaublad leggen, en een controle die je niet kunt importeren kun je ook niet
   toetsen. Zie de toelichting in die module. */
const inZip = alleBestanden(terug).map((p) => relative(terug, p)).sort();
const controle = controleerManifest({
  regels,
  inZip,
  hashVan: (pad) => {
    const vol = join(terug, pad);
    return existsSync(vol) ? sha256(vol) : null;
  },
  /* §35 vraagt het manifest MET bestandsgroottes. De hash dekt de inhoud al,
     dus voegt deze controle cryptografisch niets toe — maar de bytekolom is wat
     een lezer gebruikt, en een onjuist getal in een opleverpakket is een onware
     uitspraak ook als de hash klopt. `null` voor een pad dat er niet is: dan
     meldt richting 1 al ONTBREEKT_IN_ZIP en hoort er geen tweede bevinding
     over dezelfde regel bij. */
  bytesVan: (pad) => {
    const vol = join(terug, pad);
    return existsSync(vol) ? statSync(vol).size : null;
  },
});
for (const a of controle.afwijkingen) console.log(`  ${a.melding}`);
const fout = controle.afwijkingen.length;

rmSync(terug, { recursive: true, force: true });
rmSync(werk, { recursive: true, force: true });

console.log(`PAKKET: ${zip}`);
console.log(`  ${regels.length} bestanden + MANIFEST.txt · ${(statSync(zip).size / 1024 / 1024).toFixed(2)} MB`);
console.log(`  manifest teruggerekend uit de ZIP: ${fout ? `${fout} AFWIJKING(EN)` : 'alle hashes kloppen'}`);
console.log(`  beide richtingen gecontroleerd: ${controle.richting1} manifest→ZIP, `
  + `${controle.richting2} ZIP→manifest`);
process.exit(fout ? 1 : 0);
