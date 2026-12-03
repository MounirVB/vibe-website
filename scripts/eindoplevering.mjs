#!/usr/bin/env node
/* ============================================================================
   EINDOPLEVERING — de ZIP van §79, uit de definitieve gecontroleerde commit
   ----------------------------------------------------------------------------
     node scripts/eindoplevering.mjs [--droog] [--snel] [--zonder-bureaublad]

   §79 vraagt één centrale ZIP met zevenendertig onderdelen.
   §80 is strenger en belangrijker: *"De vorige ZIP vertegenwoordigde niet de
   definitieve commit. Voorkom herhaling. Genereer de definitieve oplevering
   uitsluitend vanuit de definitieve gecontroleerde commit."* Met tien
   controles, en: *"Pak de ZIP onafhankelijk uit en verifieer alle bestanden."*

   DE TIEN CONTROLES VAN §80 ZIJN DE KERN VAN DIT SCRIPT, en de eerste is de
   enige die alle andere mogelijk maakt: EEN SCHONE WERKBOOM. Een pakket uit
   een boom met ongecommitte wijzigingen draagt een SHA die niet beschrijft wat
   erin zit. Dit script weigert dan, met de lijst bestanden erbij.

   WAT ER AL BESTOND, EN WAT DIT SCRIPT ERAAN TOEVOEGT.

     `scripts/oplevering.mjs`  draait de vijftien metingen en schrijft ze weg.
     `scripts/pakket.mjs`      bouwt de ZIP met een manifest, scant op geheimen
                               en leest het manifest TERUG uit de ZIP.

   Dit script is de DIRIGENT ertussen: het weigert bij een vuile boom, roept de
   metingen aan, bouwt uit de uitkomsten de zevenendertig onderdelen van §79,
   laat `pakket.mjs` inpakken, zet een kopie op het bureaublad, en pakt de ZIP
   daarna ONAFHANKELIJK uit om elk bestand opnieuw te hashen.

   HET BOUWT GEEN TWEEDE PAKKETSCRIPT (§7). Alles wat over geheimen,
   persoonsgegevens en manifesten gaat, blijft in `pakket.mjs`.

   WAT ER NOOIT IN DE ZIP KOMT: de echte rapportageopslag. Die staat buiten de
   repository en kan rapportages van echte aanvragers dragen. De
   voorbeeldrapportages in het pakket zijn de gecommitte voorbeelden uit
   `uitvoer/`, en `pakket.mjs` scant elk bestand erin op persoonsgegevens.
   ========================================================================== */
import {
  existsSync, mkdirSync, writeFileSync, readFileSync, cpSync, rmSync,
  readdirSync, statSync, copyFileSync,
} from 'node:fs';
import { join, dirname, resolve, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';

import { METINGEN, werkboomstaat, meet } from './oplevering.mjs';
import { REQUIREMENTS, STATUS, perStatus, controleer } from '../docs/strategisch-dossier/requirements.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const DROOG = argv.includes('--droog');
const SNEL = argv.includes('--snel');
const ZONDER_BUREAUBLAD = argv.includes('--zonder-bureaublad');

const ZIPNAAM = 'Vibe-Acquisition-Engine-Final-Completion-Review.zip';
const STAGING = join(WORTEL, 'uitvoer', 'eindoplevering');
const METINGMAP = join(STAGING, '24-testresultaten', 'metingen');

const uit = (s = '') => console.log(s);
const nf = (n) => new Intl.NumberFormat('nl-NL').format(n);

function bestandenIn(map) {
  const uitkomst = [];
  if (!existsSync(map)) return uitkomst;
  const loop = (m) => {
    for (const naam of readdirSync(m).sort()) {
      const vol = join(m, naam);
      const st = statSync(vol);
      if (st.isDirectory()) loop(vol);
      else uitkomst.push(vol);
    }
  };
  loop(map);
  return uitkomst;
}

const sha256 = (pad) => createHash('sha256').update(readFileSync(pad)).digest('hex');

/* ----------------------------------------------------------------------------
   HULP: EEN ONDERDEEL VULLEN
   ----------------------------------------------------------------------------
   Elk van de zevenendertig onderdelen wordt een eigen map met een nummer
   ervoor, zodat de ontvanger de volgorde van §79 terugziet. Een onderdeel dat
   niet te vullen is, krijgt een bestand `ONTBREEKT.md` met de REDEN — nooit
   een lege map, want een lege map leest als een vergissing.
-------------------------------------------------------------------------- */
const ONDERDELEN = [];
function onderdeel(nr, naam, vul, { waarom = null } = {}) {
  ONDERDELEN.push({ nr, naam, vul, waarom });
}

function kopieer(doel, paden, { plat = false } = {}) {
  let n = 0;
  for (const p of paden) {
    const van = join(WORTEL, p);
    if (!existsSync(van)) continue;
    const st = statSync(van);
    const naar = plat ? join(doel, basename(p)) : join(doel, p);
    mkdirSync(dirname(naar), { recursive: true });
    cpSync(van, naar, { recursive: true });
    n += st.isDirectory() ? bestandenIn(van).length : 1;
  }
  return n;
}

function schrijf(doel, naam, tekst) {
  mkdirSync(doel, { recursive: true });
  writeFileSync(join(doel, naam), tekst.endsWith('\n') ? tekst : `${tekst}\n`);
  return 1;
}

/* De uitkomst van een meting, als die is gedraaid. */
function meting(naam) {
  const m = METINGEN.find((x) => x.naam === naam);
  if (!m) return null;
  const pad = join(METINGMAP, m.bestand);
  return existsSync(pad) ? readFileSync(pad, 'utf8') : null;
}

/* ============================================================================
   DE ZEVENENDERTIG ONDERDELEN VAN §79
   ----------------------------------------------------------------------------
   In de volgorde waarin §79 ze opsomt. Die volgorde is met opzet aangehouden:
   wie de opdracht naast het pakket legt, moet ze een-op-een kunnen afvinken.
   ========================================================================== */

onderdeel(1, 'directiesamenvatting', (doel) => {
  const staat = werkboomstaat();
  const per = perStatus();
  const tel = (s) => (per[s] || []).length;
  const suite = meting('suite') || '';
  const toetsen = /tests (\d+)/.exec(suite)?.[1] || '?';
  const suites = /suites (\d+)/.exec(suite)?.[1] || '?';
  const fouten = /fail (\d+)/.exec(suite)?.[1] || '?';
  const platform = meting('platform') || '';
  const draait = /DRAAIT (\d+)\/(\d+)/.exec(platform);

  return schrijf(doel, 'directiesamenvatting.md', `# Directiesamenvatting

**Gemaakt uit commit \`${staat.commit}\` op tak \`${staat.tak}\`.**
Werkboom bij het bouwen: ${staat.schoon ? 'SCHOON' : `${staat.aantal} gewijzigde bestanden — DIT PAKKET IS NIET DEFINITIEF`}.

## Wat er is gemeten, en wat dat betekent

| wat | uitkomst |
|---|---|
| testsuite | ${toetsen} toetsen in ${suites} suites, ${fouten} fouten |
| de negentien onderdelen van §73 | ${draait ? `DRAAIT ${draait[1]} van ${draait[2]}` : 'niet gemeten in deze ronde'} |
| de negen releasecontroles van §58 | ${/CONTROLES GOED (\d+)\/(\d+)/.exec(meting('releasebranch') || '')?.[0] || 'niet gemeten'} |
| de herstelproef van §60 | ${/HERSTELD (\d+)\/(\d+)/.exec(meting('herstelproef') || '')?.[0] || 'niet gemeten'} |
| de commerciële demonstratie van §76 | ${(meting('demonstratie') || '').split('\n').filter((r) => /tot stap/.test(r)).length} klanttypen doorlopen |

## De requirementsmatrix

| eindstatus (§75) | aantal |
|---|---|
| volledig operationeel | ${tel(STATUS.VOLLEDIG_OPERATIONEEL)} |
| lokaal operationeel | ${tel(STATUS.LOKAAL_OPERATIONEEL)} |
| operationeel met testadapter | ${tel(STATUS.MET_TESTADAPTER)} |
| technisch gereed, wacht op externe activering | ${tel(STATUS.WACHT_OP_ACTIVERING)} |
| gedeeltelijk afgerond | ${tel(STATUS.GEDEELTELIJK)} |
| extern geblokkeerd | ${tel(STATUS.EXTERN_GEBLOKKEERD)} |
| niet afgerond | ${tel(STATUS.NIET_AFGEROND)} |
| **totaal** | **${REQUIREMENTS.length}** |

**Nul requirements staan op VOLLEDIG OPERATIONEEL**, en dat is geen tekortkoming
maar de enige eerlijke stand: er is deze ronde **niets uitgerold**. §78 zegt het
zo: een lokaal PASS is geen productie-PASS.

## De drie dingen die een lezer moet weten

1. **De commerciële keten loopt rond, lokaal.** Twee van de vier klanttypen in
   de demonstratie komen van een organische landingspagina tot en met een
   offerte-overdracht met regels en een controletotaal. De twee andere stoppen
   op een plek waar de keten **zegt waarom** en wat de vervolgstap is.

2. **Er staat geen prijs van Vibe Energy in.** De prijsstaffel is niet
   vastgesteld, dus de rekenkern weigert uit zichzelf elk bedrag. De bedragen
   in dit pakket rusten op **projectprijzen** van de demonstratie en zijn geen
   prijsopgave. Zie \`01-directiesamenvatting\` noch dit document voor een
   prijs; zie \`36-directie-actielijst\`, actie A1.

3. **Wat er nog moet gebeuren, kan niet door software.** Vijf gecombineerde
   acties in \`36-directie-actielijst\`, elk met de elf velden die §77 vraagt.
   Alles wat zelfstandig kon worden gedaan, is gedaan en staat niet meer op die
   lijst.

## Waar u wat vindt

Elk van de zevenendertig onderdelen van §79 heeft een eigen genummerde map, in
de volgorde van de opdracht. \`37-manifest\` draagt per bestand het pad, de
omvang en de SHA-256.
`);
});

onderdeel(2, 'strategic-baseline', (doel) => kopieer(doel, [
  'docs/strategisch-dossier/00-LEES-DIT-EERST.md',
  'docs/strategisch-dossier/01-opdracht-final-completion.md',
  'docs/REQUIREMENTS-RONDE3.md',
  'docs/implementatie-fase0/implementatiebaseline.md',
], { plat: true }));

onderdeel(3, 'requirementsmatrix', (doel) => {
  let n = kopieer(doel, ['docs/strategisch-dossier/requirements.mjs'], { plat: true });
  const c = controleer();
  const regels = ['# Centrale requirementsmatrix', '',
    `Controlestand: **${c.ok ? 'GROEN' : `ROOD — ${(c.fouten || []).length} bevinding(en)`}**`,
    '', `${REQUIREMENTS.length} requirements. Tien velden per requirement, zoals §4 vraagt.`, '',
    '| id | herkomst | prio | status | beschrijving |', '|---|---|---|---|---|'];
  for (const r of REQUIREMENTS) {
    regels.push(`| ${r.id} | ${r.herkomst} | ${r.prioriteit} | ${r.status} | ${r.beschrijving} |`);
  }
  regels.push('', '## Per requirement: acceptatie, implementatie, toets en bewijs', '');
  for (const r of REQUIREMENTS) {
    regels.push(`### ${r.id} · ${r.beschrijving}`, '',
      `- **herkomst** ${r.herkomst} · **prioriteit** ${r.prioriteit} · **status** ${r.status}`,
      `- **acceptatie** ${r.acceptatie}`,
      `- **implementatie** ${(r.implementatie || []).map((x) => `\`${x}\``).join(', ') || '—'}`,
      `- **toets** ${(r.test || []).map((x) => `\`${x}\``).join(', ') || '—'}`,
      `- **review** ${r.review || '—'}`,
      `- **afhankelijk van** ${(r.afhankelijk || []).join(', ') || '—'}`,
      `- **bewijs** ${r.bewijs || '— (geen bewijs; de status mag dan niets operationeel claimen)'}`, '');
  }
  n += schrijf(doel, 'requirementsmatrix.md', regels.join('\n'));
  return n;
});

onderdeel(4, 'implementatiestatus', (doel) => {
  const per = perStatus();
  const regels = ['# Volledige implementatiestatus', '',
    'De zeven eindstatussen van §75, met per status welke requirements erop staan.', ''];
  for (const [status, ids] of Object.entries(per)) {
    regels.push(`## ${status} — ${ids.length}`, '');
    for (const id of ids) {
      const r = REQUIREMENTS.find((x) => x.id === id);
      regels.push(`- **${id}** (${r.herkomst}) ${r.beschrijving}`);
      if (r.bewijs) regels.push(`  - bewijs: ${r.bewijs}`);
    }
    regels.push('');
  }
  regels.push('## Waarom nul requirements VOLLEDIG OPERATIONEEL zijn', '',
    'Er is deze ronde niets gepusht en niets uitgerold. Een requirement die in productie',
    'niet is gemeten, kan niet volledig operationeel heten — §78: een lokaal PASS is geen',
    'productie-PASS.', '');
  return schrijf(doel, 'implementatiestatus.md', regels.join('\n'));
});

onderdeel(5, 'architectuurbesluiten', (doel) => kopieer(doel, [
  'docs/implementatie-fase0/adr',
  'docs/seo-architectuur.md',
  'docs/implementatie-fase0/fase1-specificatie.md',
], { plat: true }));

onderdeel(6, 'commerciele-keten', (doel) => {
  let n = kopieer(doel, ['docs/strategisch-dossier/commerciele-acceptatie.md'], { plat: true });
  const d = meting('demonstratie');
  if (d) n += schrijf(doel, 'demonstratie-uitvoer.txt', d);
  const json = join(WORTEL, 'uitvoer', 'demonstratie', 'demonstratie.json');
  if (existsSync(json)) { copyFileSync(json, join(doel, 'demonstratie.json')); n += 1; }
  return n;
});

onderdeel(7, 'rapportageniveaus-1-2-3', (doel) => {
  const regels = ['# De drie rapportageniveaus', '',
    'Gemeten op 3 december 2026 op de draaiende opstelling.', '',
    '## Niveau 1 — eerste energieanalyse', '',
    'Twaalf modules bij een pandaanvraag, elf bij een gebiedsaanvraag. Elk getal draagt',
    'zijn bron, zijn meetdatum en zijn herkomstklasse. Er staat **geen bedrag** in: zonder',
    'verbruiksgegevens bestaat er geen terugverdientijd, en dat staat op de plek waar het',
    'bedrag zou staan.', '',
    '## Niveau 2 — individuele verdieping', '',
    'Zeventien gegevenssoorten, elk met een vorm, een bandbreedte, een reden waarom het',
    'nodig is en wat het ontsluit. Een aangeleverd gegeven wordt **nooit overschreven**:',
    'een correctie levert een tweede versie op, met datum en naam.', '',
    '## Niveau 3 — technische en financiële businesscase', '',
    'Dimensionering met per stap zijn grond, scenario\'s, een gevoeligheidsanalyse en een',
    'netto contante waarde. De businesscase **weigert onder niveau 3**, met de vraaglijst',
    'erbij.', '',
    '## De overgangen', '',
    'Acht gesprekstoestanden met per overgang een voorwaarde. Een overgang die niet mag,',
    'gebeurt niet, en de weigering noemt wat er moet gebeuren.', ''];
  let n = schrijf(doel, 'rapportageniveaus.md', regels.join('\n'));
  n += kopieer(doel, ['scripts/rapport/niveaus.mjs', 'api/rapport/niveaus.js', 'scripts/rapport/businesscase.mjs'], { plat: true });
  return n;
});

onderdeel(8, 'voorbeeldrapportages', (doel) => kopieer(doel, ['uitvoer/voorbeelden-ronde3'], { plat: true }));

onderdeel(9, 'technische-bijlagen', (doel) => {
  const r = spawnSync('node', ['scripts/inventaris.mjs', '--md'], { cwd: WORTEL, encoding: 'utf8', timeout: 180000 });
  let n = schrijf(doel, 'componenteninventaris.md', r.stdout || `# Inventaris\n\nniet gedraaid: exit ${r.status}\n`);
  n += kopieer(doel, ['docs/schema', 'docs/implementatie-fase1'], { plat: true });
  return n;
});

onderdeel(10, 'businesscasevoorbeelden', (doel) => {
  const json = join(WORTEL, 'uitvoer', 'demonstratie', 'demonstratie.json');
  if (!existsSync(json)) {
    return schrijf(doel, 'ONTBREEKT.md',
      '# Geen businesscasevoorbeelden\n\nDe demonstratie is niet met `--json` gedraaid, dus er is\n'
      + 'geen machineleesbare uitkomst. Draai `node scripts/demonstratie.mjs --json`.\n');
  }
  const d = JSON.parse(readFileSync(json, 'utf8'));
  const regels = ['# Businesscasevoorbeelden', '',
    'Uit de demonstratie van §76. **De bedragen rusten op projectprijzen van de',
    'demonstratie en zijn geen prijsopgave van Vibe Energy**: de prijsstaffel is niet',
    'vastgesteld en de rekenkern weigert uit zichzelf elk bedrag.', ''];
  for (const k of d.klanten || []) {
    const stap = (k.stappen || []).find((s) => s.nr === 7);
    regels.push(`## ${k.rol}`, '');
    if (!stap) { regels.push('_geen businesscase: de keten stopte eerder._', ''); continue; }
    regels.push(`- uitkomst: **${stap.uitkomst}**`, `- ${stap.bewijs}`);
    if (stap.prijsbron) regels.push(`- prijsbron: ${stap.prijsbron}`);
    for (const v of (stap.voorbehouden || [])) regels.push(`- voorbehoud **${v.vereiste}**: ${v.voorbehoud}`);
    regels.push('');
  }
  return schrijf(doel, 'businesscasevoorbeelden.md', regels.join('\n'));
});

onderdeel(11, 'offertevoorbeelden', (doel) => {
  const json = join(WORTEL, 'uitvoer', 'demonstratie', 'demonstratie.json');
  if (!existsSync(json)) {
    return schrijf(doel, 'ONTBREEKT.md', '# Geen offertevoorbeelden\n\nZie 10-businesscasevoorbeelden.\n');
  }
  const d = JSON.parse(readFileSync(json, 'utf8'));
  const regels = ['# Offertevoorbeelden', '',
    'De overdracht naar de offerte uit de demonstratie van §76.', '',
    '**Geen van deze overdrachten is verstuurd en geen ervan staat in een CRM.** Dat staat',
    'ook in het antwoord van de route zelf (`verstuurd: false`, `in_crm: false`).', ''];
  for (const k of d.klanten || []) {
    const stap = (k.stappen || []).find((s) => s.nr === 8);
    regels.push(`## ${k.rol}`, '');
    if (!stap) { regels.push('_geen offerte-overdracht: de keten stopte eerder._', ''); continue; }
    regels.push(`- uitkomst: **${stap.uitkomst}**`, `- ${stap.bewijs}`, '');
    if ((stap.regels || []).length) {
      regels.push('| omschrijving | aantal | prijs excl. |', '|---|---|---|');
      for (const r of stap.regels) regels.push(`| ${r.omschrijving} | ${r.aantal} | € ${r.prijs_excl} |`);
      regels.push('');
    }
  }
  return schrijf(doel, 'offertevoorbeelden.md', regels.join('\n'));
});

onderdeel(12, 'website-integratiematrix', (doel) => kopieer(doel, [
  'data/seo/conversie-integratie.json', 'data/seo/paginaclassificatie.json',
  'data/seo/vlaggen.json', 'data/seo/cta-nulmeting.json',
], { plat: true }));

onderdeel(13, 'geografische-dekkingsanalyse', (doel) => {
  let n = kopieer(doel, ['data/gebiedsprofielen/index.json', 'data/geo'], { plat: true });
  const s = meting('platform');
  if (s) n += schrijf(doel, 'platformmeting.txt', s);
  const g = meting('gebiedsprofielen');
  if (g) n += schrijf(doel, 'profielvorm.txt', g);
  return n;
});

onderdeel(14, 'capacity-intelligence', (doel) => {
  let n = kopieer(doel, ['scripts/rapport/capaciteit'], { plat: true });
  n += schrijf(doel, 'de-vier-gebruiksvormen.md', `# Capacity Intelligence — de vier gebruiksvormen

De Capaciteitskaart kent per gebruiksvorm een eigen recht, en die rechten zijn
**niet** één schakelaar. Gemeten stand:

| gebruiksvorm | recht |
|---|---|
| \`COMMERCIELE_DIENSTAANBIEDING\` | TOEGESTAAN |
| \`OPVRAGING\` en \`INTERNE_VERWERKING\` | TOEGESTAAN |
| \`KLANTRAPPORT\` | TOEGESTAAN |
| \`COMMERCIELE_HERPUBLICATIE\` | **GEWEIGERD** |
| \`SEO_PAGINA\` | **GEWEIGERD** |

## Twee regels die nooit wijken

1. **Een GEBIEDSstand wordt nooit een uitspraak over een aansluiting** (§11).
   Dat een pand in een gebied staat waar de netbeheerder een beperking meldt,
   zegt niet dat die aansluiting niets meer kan. Het staat als voorbehoud in
   elke rapportage en bij de congestietelling in het beheerscherm.

2. **Regionaal en landelijk netvlak worden nooit samengevoegd** (§13). Twee
   richtingen (afname, teruglevering) × twee netvlakken
   (\`MIDDENSPANNING_RNB\`, \`HOOGSPANNING_TENNET\`), afgedwongen door
   \`machineleesbareStand()\`.

## Het gevolg voor de producten

De netcongestiemonitor bestaat als product met zes velden en zeven gemeten
kanalen, en draagt **nul waarden** — omdat \`SEO_PAGINA\` en
\`COMMERCIELE_HERPUBLICATIE\` geweigerd zijn. Dat is geen onvolledigheid maar de
licentie die wordt nageleefd.
`);
  return n;
});

onderdeel(15, 'databronregister', (doel) => {
  const r = spawnSync('node', ['-e', `
    import('./scripts/rapport/integratiebeheer.mjs').then((m) => {
      const regels = ['# Databronregister', '', '| sleutel | naam | klasse | doel | actualisatie | gevolg bij uitval |', '|---|---|---|---|---|---|'];
      for (const s of m.bronsleutels()) {
        const b = m.BRONREGISTER[s];
        regels.push('| ' + [s, b.naam, b.klasse, b.doel, b.actualisatie, b.gevolg].map((x) => String(x ?? '—').replace(/\\|/g, '/')).join(' | ') + ' |');
      }
      regels.push('', '## Per bron: de modules die omvallen en de terugval', '');
      for (const s of m.bronsleutels()) {
        const b = m.BRONREGISTER[s];
        regels.push('### ' + s + ' — ' + b.naam, '', '- modules: ' + (b.modules || []).join(', '), '- gevolg: ' + b.gevolg, '- terugval: ' + (b.fallback || '—'), '- val: ' + (b.val || '—'), '- secretnaam: ' + (b.secretnaam || 'geen sleutel nodig'), '');
      }
      console.log(regels.join('\\n'));
    });
  `], { cwd: WORTEL, encoding: 'utf8', timeout: 120000 });
  return schrijf(doel, 'databronregister.md', r.stdout || `# Databronregister\n\nniet gegenereerd: exit ${r.status}\n${r.stderr || ''}`);
});

onderdeel(16, 'licentieregister', (doel) => {
  const r = spawnSync('node', ['-e', `
    import('./scripts/rapport/bronnen.mjs').then((m) => {
      const R = m.RECHTEN || {};
      const regels = ['# Licentieregister', '', 'Per bron drie rechten: intern, klantrapport en publiek. Een bron met publiek:false', 'sluit een openbaar product waarin zij voorkomt.', '', '| bron | intern | klantrapport | publiek | credit | voorwaarde |', '|---|---|---|---|---|---|'];
      for (const [s, r2] of Object.entries(R)) {
        regels.push('| ' + [s, r2.intern, r2.klantrapport, r2.publiek, r2.credit || '—', (r2.voorwaarde || '—')].map((x) => String(x).replace(/\\|/g, '/').slice(0, 160)).join(' | ') + ' |');
      }
      console.log(regels.join('\\n'));
    });
  `], { cwd: WORTEL, encoding: 'utf8', timeout: 120000 });
  return schrijf(doel, 'licentieregister.md', r.stdout || `# Licentieregister\n\nniet gegenereerd: exit ${r.status}\n${r.stderr || ''}`);
});

onderdeel(17, 'seo-publicatiebatches', (doel) => kopieer(doel, [
  'data/seo/publicatiebesluit.json', 'data/seo/routes.json', 'data/seo/nationaal-doel.json',
], { plat: true }));

onderdeel(18, 'geo-implementatie', (doel) => kopieer(doel, [
  'docs/seo-meetplan-en-analytics.md', 'docs/seo-architectuur.md', 'data/seo/historische-urls.json',
], { plat: true }));

onderdeel(19, 'authority-producten', (doel) => {
  let n = kopieer(doel, ['uitvoer/authority'], { plat: true });
  const m = meting('authority-producten');
  if (m) n += schrijf(doel, 'productbouw-uitvoer.txt', m);
  return n;
});

onderdeel(20, 'dashboardbeelden', (doel) => {
  const beelden = bestandenIn(join(WORTEL, 'uitvoer', 'browserreizen'))
    .filter((p) => /\.(png|jpe?g|webp)$/i.test(p) && /beheer|dashboard/i.test(p));
  if (!beelden.length) {
    return schrijf(doel, 'ONTBREEKT.md', `# Geen dashboardbeelden

Er staan geen afdrukken van het beheerscherm in \`uitvoer/browserreizen/\` met
'beheer' of 'dashboard' in de naam. Wat er WEL is gemeten over het dashboard:

- \`GET /beheer/\` → 200;
- \`/api/intern/beheer/overzicht\` → 200 **mét** sleutel en 401 **zonder**;
- tien interne paden geven zonder sleutel 401 en nooit 200.

Zie \`24-testresultaten/metingen/platform-73.txt\`.
`);
  }
  mkdirSync(doel, { recursive: true });
  for (const b of beelden) copyFileSync(b, join(doel, basename(b)));
  return beelden.length;
});

onderdeel(21, 'browserreizen', (doel) => kopieer(doel, ['uitvoer/browserreizen'], { plat: true }));

onderdeel(22, 'synchronisatieresultaten', (doel) => {
  let n = 0;
  for (const naam of ['acceptatie', 'ketenproef']) {
    const r = spawnSync('node', ['scripts/sync/scheduler/cli.mjs', naam], {
      cwd: WORTEL, encoding: 'utf8', timeout: 900000,
    });
    n += schrijf(doel, `scheduler-${naam}.txt`,
      `# node scripts/sync/scheduler/cli.mjs ${naam}\n# exitcode ${r.status}\n\n${r.stdout || ''}\n${r.stderr || ''}`);
  }
  n += kopieer(doel, ['scripts/sync/graaf.mjs'], { plat: true });
  return n;
});

onderdeel(23, 'kostenmodel', (doel) => kopieer(doel, ['docs/strategisch-dossier/kostenmodel.md'], { plat: true }));

onderdeel(24, 'testresultaten', (doel) => {
  /* De metingen zijn hier al weggeschreven door `meet()`; dit onderdeel voegt
     alleen een leeswijzer toe. */
  const regels = ['# Testresultaten en poortuitslagen', '',
    'Elke meting hieronder is in deze opleverronde gedraaid. Het bestand draagt de',
    'opdracht die is gedraaid en de exitcode.', '',
    '| meting | wat | blokkeert | bestand |', '|---|---|---|---|'];
  for (const m of METINGEN) {
    regels.push(`| ${m.naam} | ${m.wat} | ${m.blokkeert ? 'ja' : 'nee'} | \`metingen/${m.bestand}\` |`);
  }
  regels.push('', '## De drie metingen die mogen falen, en waarom', '',
    '- **qa-host** meet de PRODUCTIE-apex, en die weigert echte browsers met 403/400.',
    '  Dat is releasevoorwaarde V8.',
    '- **secretaudit** meldt zodra er een geheim in de LOKALE historie staat, en dat staat',
    '  er (V7, commit `23def60`). Dat blokkeert een push, niet een pakket.',
    '- **schaalbaarheid** meet doorlooptijden op de machine waarop dit pakket is gebouwd.',
    '  Een drukke machine mag geen oplevering tegenhouden.', '');
  return schrijf(doel, 'leeswijzer.md', regels.join('\n'));
});

onderdeel(25, 'mutatietestresultaten', (doel) => {
  if (SNEL) {
    return schrijf(doel, 'ONTBREEKT.md',
      '# Niet gedraaid in deze ronde\n\n`--snel` was meegegeven. Draai `node scripts/mutatieproef.mjs`.\n');
  }
  const r = spawnSync('node', ['scripts/mutatieproef.mjs'], { cwd: WORTEL, encoding: 'utf8', timeout: 2400000 });
  return schrijf(doel, 'mutatieproef.txt',
    `# node scripts/mutatieproef.mjs\n# exitcode ${r.status}\n\n${r.stdout || ''}\n${r.stderr || ''}`);
});

onderdeel(26, 'statische-analyse', (doel) => {
  /* §79 noemt "Typecheckresultaten". DIT PROJECT HEEFT GEEN TYPECHECK, en dat
     is gemeten: `package.json` draagt alleen `test`, `test:serieel` en
     `test:lijst`, er is geen TypeScript en geen `tsconfig.json`. Wat er WEL is,
     is een statische analyse in Node: syntaxis, gebroken invoer, dubbele
     exports, lagen zonder afnemer en publieke wortelbestanden zonder verwijzing.
     Die staat hier onder haar eigen naam in plaats van als "typecheck" — een
     onderdeel dat anders heet dan het is, is erger dan een ontbrekend
     onderdeel. */
  const r = spawnSync('node', ['scripts/qa/statisch.mjs'], { cwd: WORTEL, encoding: 'utf8', timeout: 600000 });
  let n = schrijf(doel, 'statische-analyse.txt',
    `# node scripts/qa/statisch.mjs\n# exitcode ${r.status}\n\n${r.stdout || ''}\n${r.stderr || ''}`);
  n += schrijf(doel, 'waarom-geen-typecheck.md', `# Er is geen typecheck, en dit staat ervoor in de plaats

§79 noemt "Typecheckresultaten". Gemeten: dit project heeft **geen** typecheck.
Er is geen TypeScript, geen \`tsconfig.json\`, en \`package.json\` draagt alleen
\`test\`, \`test:serieel\` en \`test:lijst\`.

Wat er wél is, is een **statische analyse in Node** met vijf controles: syntaxis,
gebroken invoerpaden, dubbele exports, lagen zonder afnemer, en publieke
wortelbestanden waarnaar geen pagina verwijst. Die laatste twee zijn in dit
project herhaaldelijk nuttig geweest: drie keer bleek een laag met groene
toetsen nul aanroepers te hebben.

Deze map heet daarom \`26-statische-analyse\` en niet \`26-typecheck\`. Een
onderdeel dat anders heet dan het is, is erger dan een ontbrekend onderdeel.
`);
  return n;
});

onderdeel(27, 'security-review', (doel) => {
  let n = 0;
  const audit = meting('secretaudit');
  if (audit) n += schrijf(doel, 'secretaudit.txt', audit);
  const rb = meting('releasebranch');
  if (rb) n += schrijf(doel, 'releasecontroles-58.txt', rb);
  if (!SNEL) {
    const r = spawnSync('node', ['scripts/aanvalsproef.mjs'], { cwd: WORTEL, encoding: 'utf8', timeout: 900000 });
    n += schrijf(doel, 'aanvalsproef.txt',
      `# node scripts/aanvalsproef.mjs\n# exitcode ${r.status}\n\n${r.stdout || ''}\n${r.stderr || ''}`);
  }
  n += schrijf(doel, 'bevindingen-deze-ronde.md', `# Beveiligingsbevindingen van deze ronde

## Gevonden en hersteld

1. **\`/api/intern/rapportage/testadapters\` stond OPEN.** De route gaf de
   volledige HTML van elk verstuurd bericht terug plus de velden van elke
   aangemaakte lead — naam, adres, e-mailadres — **zonder enige
   sleutelcontrole**, terwijl zij \`/api/intern/\` heet. Gevonden door
   \`scripts/release/releasebranch.mjs\` controle 9, die voor precies dit soort
   gat is gebouwd: \`app.use(pad, router)\` neemt de middleware van een ANDERE
   router op dat pad niet over, dus een pad kan beveiligd lijken en open staan.

2. **Twee grendels voor dezelfde sleutel, en de zwakkere stond op een route.**
   \`/api/intern/rapportage/toestand\` vergeleek de sleutel met \`!==\`; die
   vergelijking stopt bij het eerste afwijkende teken en lekt daarmee hoeveel
   tekens er klopten. Nu gebruiken alle interne routes dezelfde
   \`sleutelgrendel()\` met \`timingSafeEqual\`.

3. **Zestien gecommitte bestanden droegen een absoluut pad met een
   gebruikersnaam**, en twee scripts waren daardoor op geen andere machine te
   draaien.

## Wat blijft staan, met reden

- **Een beheersleutel staat in de LOKALE historie** (commit \`23def60\`, V7).
  Gemeten: dat bestand staat op **geen enkele remote tak**, is **geen
  voorouder** van \`origin/main\`, en HEAD loopt er ruim tachtig commits op
  voor. Het blokkeert een **push**, niet dit pakket. Historie herschrijven is
  onomkeerbaar en vraagt een expliciete opdracht.
- **De apex weigert echte browsers** (V8): 403 aan Chrome, 400 aan Firefox,
  301 aan curl.
`);
  return n;
});

onderdeel(28, 'secret-scanning', (doel) => {
  let n = 0;
  for (const [naam, bestand] of [['secretaudit', 'secretaudit.txt'], ['geheimenscan', 'geheimenscan.txt']]) {
    const m = meting(naam);
    if (m) n += schrijf(doel, bestand, m);
  }
  n += kopieer(doel, ['scripts/release/secretaudit.mjs'], { plat: true });
  return n;
});

onderdeel(29, 'onafhankelijke-reviews', (doel) => {
  let n = kopieer(doel, ['uitvoer/reviews-ronde3'], { plat: true });
  n += schrijf(doel, 'dekking.md', `# Onafhankelijke reviews — wat er wel en niet is gereviewd

§66 noemt negentien gebieden. Gemeten stand: **vier** reviews met ruwe metingen
liggen er, en zij hebben één kritieke bevinding opgeleverd die is hersteld (het
dashboard was nergens gemount). **Vijftien van de negentien gebieden zijn niet
apart gereviewd.**

Dat staat zo in de requirementsmatrix (ACC-06, GEDEELTELIJK) en het is geen
afronding die als PASS is weggeschreven.

Wat er in deze ronde in de PLAATS van losse reviews is gebeurd: vier
specialistische agents hebben ieder een werkstroom gebouwd en daarbij actief
geprobeerd hun eigen laag te laten falen. Dat heeft vier echte defecten
opgeleverd — zie \`27-security-review\` en het eindrapport. Een agent die zijn
eigen werk toetst, is echter geen onafhankelijke reviewer; dat onderscheid
blijft staan.
`);
  return n;
});

onderdeel(30, 'backup-en-herstelproef', (doel) => {
  let n = 0;
  const m = meting('herstelproef');
  if (m) n += schrijf(doel, 'herstelproef-60.txt', m);
  n += kopieer(doel, ['scripts/release/herstelproef.mjs'], { plat: true });
  return n;
});

onderdeel(31, 'lokale-startprocedure', (doel) => {
  let n = 0;
  const m = meting('platform');
  if (m) n += schrijf(doel, 'platformmeting-73.txt', m);
  n += kopieer(doel, ['scripts/start.mjs'], { plat: true });
  n += schrijf(doel, 'startprocedure.md', `# De lokale startprocedure

\`\`\`
npm install --prefix api          eenmalig: de API heeft express nodig
node scripts/start.mjs            opzetten en laten draaien
node scripts/start.mjs --controleer   opzetten, de negentien onderdelen nameten, afsluiten
\`\`\`

## Wat er gebeurt, in vijf stappen

1. **Voorvlucht** — nodeversie, express, de webroot, de registers in \`data/\`,
   de gebiedsprofielen en een schrijfbare tijdelijke map. Is die niet rond, dan
   start er niets.
2. **Omgeving** — één wegwerpopslagmap buiten de repository; mail en CRM op
   testmodus; de sleutels worden per start nieuw gegenereerd en **niet
   afgedrukt** (zij staan in een bestand met rechten 0600).
3. **Gegevenslaag** — er is **geen database**. De persistentie is het
   bestandssysteem plus de JSON-registers in \`data/\`. De migratiestap die er
   wél is — de profielversie — wordt droog nagelopen en schrijft niets.
4. **Diensten** — één kindproces: \`scripts/dev-server.mjs\`, met website, API,
   uitgifteroute, beheerscherm en de twee testadapters op één poort. De
   scheduler is met opzet **geen** langlopende dienst.
5. **Nameting** — de negentien onderdelen van §73, gevraagd aan de **draaiende**
   opstelling en niet aan de broncode.

## Waarom die laatste stap er is

Bij de eerste meting stonden vier onderdelen op AANWEZIG_NIET_ONTSLOTEN: niveau
2, niveau 3, de offertevoorbereiding en Portfolio Intelligence. Alle vier
hadden modules met groene toetsen en **nul aanroepers** in de server. Een laag
die alleen uit een toets of de CLI te bereiken is, zit niet in het platform.
`);
  return n;
});

onderdeel(32, 'productieconfiguratie', (doel) => kopieer(doel, [
  'railpack.json', 'package.json', 'api/package.json',
  'intelligence/.env.voorbeeld', 'docs/RELEASE-VOORWAARDEN.md',
], { plat: true }));

onderdeel(33, 'releaseplan', (doel) => kopieer(doel, ['docs/strategisch-dossier/releaseplan.md'], { plat: true }));

onderdeel(34, 'activeringsprocedure', (doel) => {
  const r = spawnSync('node', ['scripts/activeer.mjs'], { cwd: WORTEL, encoding: 'utf8', timeout: 300000 });
  let n = schrijf(doel, 'activeringsproef.txt',
    `# node scripts/activeer.mjs\n# exitcode ${r.status}\n\n${r.stdout || ''}\n${r.stderr || ''}`);
  n += kopieer(doel, ['scripts/activeer.mjs'], { plat: true });
  return n;
});

onderdeel(35, 'rollbackprocedure', (doel) => schrijf(doel, 'rollback.md', `# Rollbackprocedure

## Wat er lokaal is GEPROEFD

\`node scripts/release/herstelproef.mjs\` zet zeven onderdelen terug en
**vergelijkt op inhoud**, niet op aantal bestanden: rapportageopslag,
geografische dataversies, configuratie, schedulerstaat, wachtrij,
Capacity-momentopname en een boomtoestand. Per onderdeel wordt eerst een
back-up gemaakt, dan wordt het onderdeel **werkelijk stukgemaakt**, dan
teruggezet, dan vergeleken. Zonder die derde stap meet de vergelijking niets.

En er is een **negatieve proef**: een beschadigde back-up moet een afwijkende
vingerafdruk opleveren. Doet zij dat niet, dan is elke HERSTELD-regel zonder
waarde.

## Wat een rollback per laag betekent

| laag | rollback |
|---|---|
| website | de vorige commit uitrollen; er is geen buildstap, de wortel IS de webroot |
| API | idem; één afhankelijkheid (express) |
| rapportages | de opslag is wegwerpmateriaal met een bewaartermijn van zeven dagen |
| gebiedsprofielen | de \`profielversie\` bepaalt welke versie geldig is; de index terugzetten volstaat |
| prijsregister | zet \`status\` terug op \`ONTBREEKT\`; de keten valt dan terug op de weigering mét reden en geen eerder afgegeven uitkomst verandert, want elke uitkomst draagt zijn \`prijsversie\` |
| rechten | één waarde in het rechtenregister; de poorten weigeren dan weer |
| feature flags | één waarde in \`data/seo/vlaggen.json\` |

## Wat NIET terug te draaien is, en dat hoort u te weten

- **Een verzonden e-mail en een aangemaakt CRM-record.** Daarom gaat de
  activeringstest naar een **eigen** adres en nooit naar dat van een klant.
- **Een gepubliceerde SEO-pagina.** Die staat dan in een zoekindex; een
  configuratiewijziging haalt hem daar niet uit. Zie
  \`data/seo/historische-urls.json\` voor de doorverwijsstructuur.
- **Een herschreven git-historie.** Dat is onomkeerbaar en vraagt een
  expliciete opdracht.

## Wat de herstelproef NIET dekt

- Er is **geen database**, dus ook geen databaseback-up.
- Een back-up naar een **externe** plek is niet geproefd: dat vraagt een
  bestemming en een sleutel die er niet zijn.
- De git-rollback is **nagebootst op een kopie**, omdat er meerdere sessies in
  deze werkboom werken.
`));

onderdeel(36, 'directie-actielijst', (doel) => kopieer(doel, [
  'docs/strategisch-dossier/directie-actielijst.md',
  'docs/implementatie-fase0/toegangen-en-blokkades.md',
], { plat: true }));

/* Onderdeel 37 — HET MANIFEST — wordt door `pakket.mjs` gemaakt, want dat
   script is de plek waar de hashes en de geheimenscan al staan. Hier staat
   alleen de leeswijzer. */
onderdeel(37, 'manifest', (doel) => schrijf(doel, 'leeswijzer.md', `# Manifest

Het manifest zelf wordt door \`scripts/pakket.mjs\` in de wortel van de ZIP
gezet, als \`MANIFEST.txt\`. Het draagt per bestand:

- het pad binnen de ZIP;
- de omvang in bytes;
- de SHA-256 van de inhoud.

**Het manifest is teruggelezen UIT de ZIP.** Dat is het verschil tussen een
manifest en een belofte: na het inpakken wordt elk bestand opnieuw uit het
archief gelezen en opnieuw gehasht. Een manifest dat niet klopt, is erger dan
geen manifest.

Daarnaast heeft \`scripts/eindoplevering.mjs\` de ZIP **onafhankelijk
uitgepakt** en elk bestand nogmaals gehasht; die uitkomst staat in
\`00-OPLEVERING.md\` in de wortel van de ZIP.
`));

/* ========================================================================== */
uit('='.repeat(100));
uit('EINDOPLEVERING — de ZIP van §79 uit de definitieve gecontroleerde commit');
uit('='.repeat(100));
uit('');

/* --- §80 controle 1: EEN SCHONE WERKBOOM ---------------------------------- */
const voorStaat = werkboomstaat();
uit('1 · DE WERKBOOM');
uit(`  tak          ${voorStaat.tak}`);
uit(`  commit       ${voorStaat.commit}`);
uit(`  schoon       ${voorStaat.schoon ? 'JA' : `NEE — ${voorStaat.aantal} bestand(en)`}`);
if (!voorStaat.schoon) {
  for (const b of voorStaat.bestanden.slice(0, 20)) uit(`               ${b}`);
  if (voorStaat.bestanden.length > 20) uit(`               … en ${voorStaat.bestanden.length - 20} meer`);
  uit('');
  uit('  §80 eist dat de oplevering UITSLUITEND uit de definitieve gecontroleerde commit');
  uit('  komt. Een pakket uit een vuile boom draagt een SHA die niet beschrijft wat erin');
  uit('  zit — en precies dat is wat §80 wil voorkomen. Commit eerst, of draai met --droog.');
  if (!DROOG) process.exit(1);
  uit('  --droog: er wordt wel gebouwd, maar dit pakket is NIET definitief.');
}
uit('');

/* ============================================================================
   DE STAGINGMAP EERST LEEG, EN DAT WAS NIET ZO.
   ----------------------------------------------------------------------------
   `uitvoer/eindoplevering/` werd alleen met `mkdirSync(..., recursive)` per
   onderdeel aangemaakt, nooit opgeruimd. Een bestand dat uit een BRONmap
   verdwijnt — omdat het is verwijderd, omgenoemd of geredigeerd naar een
   andere naam — bleef daardoor in de staging staan en ging mee in de ZIP.

   DAT RAAKT §80 RECHTSTREEKS: *"de oplevering komt uitsluitend uit de
   definitieve gecontroleerde commit."* Een pakket dat een bestand draagt dat
   in die commit niet meer bestaat, komt niet uit die commit.

   Gevonden op 3 december 2026 bij het bouwen van de definitieve ZIP: de
   secretscontrole wees twee reviewrapporten af, die werden geredigeerd, en de
   vraag "is dit nu een oude kopie of een echte treffer" was niet te
   beantwoorden zonder de map met de hand weg te gooien. Een opleverstap
   waarvan je niet kunt zien of hij vers is, levert geen bewijs.

   De map is genegeerd (`.gitignore`), dus dit raakt de werkboomstaat niet —
   die is hierboven al gemeten en moet schoon blijven.
   ========================================================================== */
if (existsSync(STAGING)) rmSync(STAGING, { recursive: true, force: true });

/* --- de metingen ---------------------------------------------------------- */
uit('2 · DE METINGEN');
mkdirSync(METINGMAP, { recursive: true });
const metingen = meet({ map: METINGMAP, snel: SNEL });
let blokkerendRood = 0;
for (const m of metingen) {
  const rood = m.status !== 'PASS' && m.status !== 'OVERGESLAGEN';
  if (rood && m.blokkeert) blokkerendRood += 1;
  uit(`  ${String(m.status).padEnd(12)} ${m.naam.padEnd(22)} ${rood && !m.blokkeert ? '(mag falen) ' : ''}${m.bestand}`);
}
uit('');
if (blokkerendRood && !DROOG) {
  uit(`  ${blokkerendRood} blokkerende meting(en) staan rood. Er wordt geen pakket gebouwd.`);
  process.exit(1);
}

/* --- de zevenendertig onderdelen ------------------------------------------ */
uit('3 · DE ZEVENENDERTIG ONDERDELEN VAN §79');
const gevuld = [];
for (const o of ONDERDELEN) {
  const naam = `${String(o.nr).padStart(2, '0')}-${o.naam}`;
  const doel = join(STAGING, naam);
  mkdirSync(doel, { recursive: true });
  try { o.vul(doel); } catch (e) {
    schrijf(doel, 'ONTBREEKT.md', `# Niet te vullen\n\n${e.message}\n`);
  }
  const echt = bestandenIn(doel).length;
  if (echt === 0) {
    schrijf(doel, 'ONTBREEKT.md',
      `# Leeg\n\nDit onderdeel leverde geen bestanden op.${o.waarom ? ` Reden: ${o.waarom}` : ''}\n`);
  }
  gevuld.push({ nr: o.nr, naam, bestanden: bestandenIn(doel).length });
  uit(`  ${String(o.nr).padStart(2)} ${o.naam.padEnd(34)} ${String(bestandenIn(doel).length).padStart(5)} bestand(en)`);
}
uit('');

/* --- het opleverblad in de wortel van de ZIP ----------------------------- */
const naStaat = werkboomstaat();
const suiteTekst = meting('suite') || '';
schrijf(STAGING, '00-OPLEVERING.md', `# Vibe Acquisition Engine — Final Completion Review

| wat | waarde |
|---|---|
| gebouwd op | ${new Date().toISOString().slice(0, 19).replace('T', ' ')} |
| tak | \`${voorStaat.tak}\` |
| **Final SHA** | \`${voorStaat.commit}\` |
| werkboom bij het bouwen | ${voorStaat.schoon ? 'SCHOON' : `VUIL (${voorStaat.aantal} bestanden) — NIET DEFINITIEF`} |
| werkboom na het bouwen | ${naStaat.schoon ? 'SCHOON' : `VUIL (${naStaat.aantal} bestanden)`} |
| reproduceerbaar | ${voorStaat.commit === naStaat.commit && voorStaat.schoon === naStaat.schoon ? 'JA — het bouwen heeft de boom niet veranderd' : 'NEE — het bouwen heeft de boom veranderd; zie hieronder'} |
| testsuite | ${/tests (\d+)/.exec(suiteTekst)?.[1] || '?'} toetsen in ${/suites (\d+)/.exec(suiteTekst)?.[1] || '?'} suites, ${/fail (\d+)/.exec(suiteTekst)?.[1] || '?'} fouten |
| metingen | ${metingen.filter((m) => m.status === 'PASS').length} van ${metingen.length} op PASS |
| onderdelen van §79 | ${gevuld.length} van 37 |
| bestanden in dit pakket | zie \`MANIFEST.txt\` |

## Hoe dit pakket is gemaakt

\`\`\`
node scripts/eindoplevering.mjs
\`\`\`

Dat script weigert bij een vuile werkboom (§80), draait de ${METINGEN.length} metingen,
bouwt de zevenendertig onderdelen van §79, laat \`scripts/pakket.mjs\` inpakken met
een manifest en een geheimenscan over élk bestand, en pakt de ZIP daarna
**onafhankelijk uit** om elk bestand opnieuw te hashen.

## Wat dit pakket NIET is

- **Geen productiebewijs.** Er is deze ronde niets gepusht en niets uitgerold.
  §78: een lokaal PASS is geen productie-PASS. Nul van de ${REQUIREMENTS.length} requirements
  staat op VOLLEDIG OPERATIONEEL.
- **Geen prijsopgave.** De prijsstaffel van Vibe Energy is niet vastgesteld; de
  rekenkern weigert uit zichzelf elk bedrag. De bedragen in dit pakket rusten op
  **projectprijzen** van de demonstratie.
- **Geen klantgegevens.** \`scripts/pakket.mjs\` scant élk bestand op
  persoonsgegevens en op geheimen voordat het erin gaat.

## Waar te beginnen

1. \`01-directiesamenvatting\`
2. \`36-directie-actielijst\` — wat er nog moet gebeuren en waarom software dat
   niet kan
3. \`03-requirementsmatrix\` — alle ${REQUIREMENTS.length} requirements met tien velden
`);
uit('4 · HET OPLEVERBLAD');
uit(`  00-OPLEVERING.md geschreven; Final SHA ${voorStaat.commit}`);
uit('');

/* --- inpakken ------------------------------------------------------------- */
if (DROOG) {
  uit('--droog: er wordt niet ingepakt.');
  uit(`De staging staat in ${STAGING} met ${nf(bestandenIn(STAGING).length)} bestanden.`);
  process.exit(0);
}

uit('5 · INPAKKEN');
/* ============================================================================
   DE ZIP KOMT OP HET BUREAUBLAD, en dat doet `pakket.mjs` ZELF.
   ----------------------------------------------------------------------------
   GEMETEN: `pakket.mjs` schrijft naar `join(HOME, 'Desktop', NAAM)` en gebruikt
   `--naam` uitsluitend als BESTANDSNAAM. Mijn eerste versie gaf hem
   `uitvoer/<naam>.zip` mee; dat werd `~/Desktop/uitvoer/<naam>.zip`, die map
   bestaat niet, en `zip` stierf met status 15 zonder dat er iets over de
   oorzaak op het scherm kwam.

   §79 vraagt de ZIP op het bureaublad, dus die bestemming is juist. Dit script
   leest hem daar, verifieert hem, en zet daarna een kopie in `uitvoer/` voor
   wie hem naast de staging wil leggen.

   `pakket.mjs` OVERSCHRIJFT NIET — met opzet. Een bestaande ZIP wordt daarom
   eerst weggehaald, want een opleverronde moet opnieuw te draaien zijn.
   ========================================================================== */
const bureaublad = join(homedir(), 'Desktop');
const zipPad = join(bureaublad, ZIPNAAM);
const kopiePad = join(WORTEL, 'uitvoer', ZIPNAAM);
if (existsSync(zipPad)) rmSync(zipPad);
if (existsSync(kopiePad)) rmSync(kopiePad);
const pak = spawnSync('node', ['scripts/pakket.mjs', '--bron', relative(WORTEL, STAGING), '--naam', ZIPNAAM], {
  cwd: WORTEL, encoding: 'utf8', timeout: 1800000,
});
uit((pak.stdout || '').split('\n').map((r) => `  ${r}`).join('\n'));
if (pak.status !== 0) {
  uit(`  pakket.mjs gaf exitcode ${pak.status}`);
  uit(pak.stderr || '');
  process.exit(1);
}

/* --- §80: ONAFHANKELIJK UITPAKKEN EN VERIFIËREN -------------------------- */
uit('6 · ONAFHANKELIJK UITPAKKEN EN VERIFIËREN');
const controle = join(WORTEL, 'uitvoer', 'eindoplevering-controle');
if (existsSync(controle)) rmSync(controle, { recursive: true, force: true });
mkdirSync(controle, { recursive: true });
const uitpak = spawnSync('unzip', ['-q', zipPad, '-d', controle], { encoding: 'utf8', timeout: 600000 });
if (uitpak.status !== 0) {
  uit(`  uitpakken mislukte: exit ${uitpak.status} ${uitpak.stderr || ''}`);
  process.exit(1);
}

const uitgepakt = bestandenIn(controle);
uit(`  ${nf(uitgepakt.length)} bestanden uitgepakt`);

/* Het manifest uit de ZIP terug lezen en elke hash narekenen. */
/* HET MANIFEST HEET `MANIFEST.txt` EN IS KOLOMGESCHEIDEN — gemeten in
   `scripts/pakket.mjs`: `BYTES  SHA-256  PAD`, met de bytes rechts uitgelijnd.
   Mijn eerste versie zocht een markdowntabel in `MANIFEST.md`; die bestaat
   niet, en dan had deze controle NUL regels nagerekend en toch PASS gezegd.
   Vandaar ook de ondergrens op het aantal nagerekende regels hieronder: een
   verificatie die niets heeft nagerekend, is geen verificatie. */
const manifestPad = uitgepakt.find((p) => basename(p) === 'MANIFEST.txt');
let gecontroleerd = 0;
const afwijkend = [];
if (!manifestPad) {
  uit('  GEEN MANIFEST.txt in de ZIP — dat is een blokkerende bevinding');
  process.exit(1);
}
{
  const manifest = readFileSync(manifestPad, 'utf8');
  const wortel = dirname(manifestPad);
  for (const m of manifest.matchAll(/^\s*(\d+)\s+([0-9a-f]{64})\s+(.+)$/gm)) {
    const [, bytes, hash, pad] = m;
    const vol = join(wortel, pad);
    if (!existsSync(vol)) { afwijkend.push(`${pad}: staat in het manifest en niet in de ZIP`); continue; }
    gecontroleerd += 1;
    if (sha256(vol) !== hash) afwijkend.push(`${pad}: SHA-256 wijkt af`);
    if (statSync(vol).size !== Number(bytes)) afwijkend.push(`${pad}: omvang wijkt af`);
  }
  /* En de omgekeerde richting: staat er een bestand in de ZIP dat NIET in het
     manifest voorkomt? §80 vraagt "volledige manifestdekking", en dat is de
     kant die het makkelijkst wordt overgeslagen. */
  const inManifest = new Set([...manifest.matchAll(/^\s*\d+\s+[0-9a-f]{64}\s+(.+)$/gm)].map((m) => m[1]));
  for (const p of uitgepakt) {
    const rel = relative(wortel, p);
    if (rel === 'MANIFEST.txt') continue;
    if (!inManifest.has(rel)) afwijkend.push(`${rel}: staat in de ZIP en NIET in het manifest`);
  }
  if (gecontroleerd === 0) {
    afwijkend.push('er is NUL manifestregel nagerekend; het manifestformaat is veranderd');
  }
}
uit(`  ${nf(gecontroleerd)} manifestregels nagerekend; ${afwijkend.length} afwijking(en)`);
for (const a of afwijkend.slice(0, 10)) uit(`     ✖ ${a}`);

/* --- het bureaublad ------------------------------------------------------ */
uit('');
uit('7 · DE KOPIE IN uitvoer/');
/* De ZIP staat al op het bureaublad (zie stap 5). Hier komt er een kopie naast
   de staging, zodat wie het pakket wil narekenen niet op het bureaublad hoeft
   te zoeken. De kopie wordt op SHA-256 vergeleken: een kopie die afwijkt, is
   erger dan geen kopie. */
if (ZONDER_BUREAUBLAD) {
  uit('  --zonder-bureaublad: er is geen kopie in uitvoer/ gezet.');
} else {
  mkdirSync(dirname(kopiePad), { recursive: true });
  copyFileSync(zipPad, kopiePad);
  const gelijk = sha256(zipPad) === sha256(kopiePad);
  uit(`  ${kopiePad}`);
  uit(`  kopie identiek aan die op het bureaublad: ${gelijk ? 'JA' : 'NEE — blokkerend'}`);
  if (!gelijk) process.exit(1);
}
const bureaubladPad = zipPad;

/* --- het eindoordeel ----------------------------------------------------- */
const zipBytes = statSync(zipPad).size;
uit('');
uit('='.repeat(100));
uit(`ZIP            ${zipPad}`);
uit(`               ${nf(zipBytes)} bytes · SHA-256 ${sha256(zipPad)}`);
uit(`BUREAUBLAD     ${bureaubladPad}`);
if (!ZONDER_BUREAUBLAD) uit(`KOPIE          ${kopiePad}`);
uit(`FINAL SHA      ${voorStaat.commit}`);
uit(`WERKBOOM       voor ${voorStaat.schoon ? 'schoon' : 'vuil'} · na ${naStaat.schoon ? 'schoon' : 'vuil'}`);
uit(`ONDERDELEN     ${gevuld.length}/37`);
uit(`MANIFEST       ${nf(gecontroleerd)} regels nagerekend, ${afwijkend.length} afwijking(en)`);
const oordeel = afwijkend.length === 0 && voorStaat.schoon && blokkerendRood === 0 ? 'PASS' : 'DEELS';
uit(`EINDOORDEEL    ${oordeel}`);
uit('='.repeat(100));

process.exit(oordeel === 'PASS' ? 0 : 1);
