#!/usr/bin/env node
/* ============================================================================
   ACTIVEER — ÉÉN CENTRALE ACTIVERINGSPROCEDURE (§24), IN VIER MODI
   ----------------------------------------------------------------------------
     node scripts/activeer.mjs                       de vijftien stappen, read-only
     node scripts/activeer.mjs --modus droogloop      idem, maar werkelijk uitgevoerd
     node scripts/activeer.mjs --modus activering     GEBOUWD, NIET GEDRAAID — zie onder
     node scripts/activeer.mjs --modus rollback       draait de handelingen terug
     node scripts/activeer.mjs --diensten             de dienstenmeting met leesproeven
     node scripts/activeer.mjs --dienst mail          één dienst
     node scripts/activeer.mjs --json                 dezelfde uitkomst als JSON

   §24 vraagt *"één centrale activeringsprocedure die de volledige
   productievoorbereiding controleert"* met vijftien onderdelen, en legt daarop
   twee eisen: zij moet IDEMPOTENT zijn, en zij moet duidelijk onderscheid
   maken tussen preflight, dry-run, geautoriseerde activering en rollback.

   WAT WAAR STAAT, en waarom dit bestand zelf bijna niets draagt:

     scripts/activeringsstappen.mjs   de vijftien stappen, de motor, het journaal
     scripts/activeringsgrenzen.mjs   de vier modi, de bevoegdheid, de releasebron (§17)
     scripts/activeringsdiensten.mjs  de dienstentabel en haar beoordeling

   Dit bestand is een SCRIPT: het meet bij het laden en sluit af met een
   exitcode. Een toets kan het dus niet importeren, en alles wat nagemeten moet
   kunnen worden staat daarom in die drie modules. Dat is dezelfde grond waarom
   `activeringsdiensten.mjs` in ronde 3 uit dit bestand is gehaald.

   ──────────────── DE GEAUTORISEERDE ACTIVERING IS NIET GEDRAAID ──────────────
   §24 sluit af met *"Voer uitsluitend preflight, dry-run en toegestane
   geïsoleerde tests uit."* De modus `activering` is dus GEBOUWD en niet
   gedraaid, en zij is niet per ongeluk te draaien: zij vraagt drie
   onafhankelijke factoren op drie plaatsen — de exacte modusnaam op de
   opdrachtregel, een bevoegdheidswoord in de omgeving dat de HANDELING noemt,
   en een bevestiging die gelijk is aan de in DEZE draai gemeten boom van de
   releasebron. Een vlag die standaard uit staat zou niet genoeg zijn: één
   typefout is één typefout.

   ───────────────────── WAT DEZE PROCEDURE NOOIT DOET ─────────────────────────
   De vier eigenschappen uit ronde 3 staan en zijn niet versoepeld:

   1. ZIJ DRUKT GEEN SLEUTEL AF. Niet de waarde, niet een deel ervan, en niet
      de lengte op een manier waarmee hij te raden valt. Alleen: aanwezig of
      afwezig. Gemeten gevaar: wie een script met `> log.txt` draait, maakt
      daarmee een bestand met een geldig geheim erin. Dat is op deze machine
      eerder gebeurd — dertien logbestanden over twaalf ontwikkelsessies,
      waarvan er één bij een op dat moment DRAAIENDE server hoorde.

   2. IN EEN LEESMODUS VERANDERT ZIJ NIETS. Geen record, geen bericht, geen
      configuratie, geen bestand. Dat is geen belofte maar een grens in de
      motor: een stap met `verandert: true` wordt in preflight en droogloop
      niet AANGEROEPEN.

   3. ZIJ STUURT GEEN BERICHT NAAR EEN KLANT. Voor de maildienst wordt het
      ACCOUNT bevraagd en niet een verzending gedaan, en de isolatie van de
      testadapter wordt bewezen met een verzendweg die GOOIT.

   4. ZIJ DOET NIETS ZONDER SLEUTEL. Een dienst zonder sleutel wordt niet
      bevraagd; er staat dan welke variabele ontbreekt. Een proef die zonder
      sleutel toch een verzoek doet, meet de foutpagina van een vreemde.

   DE GRADATIES KOMEN UIT §78 van de eerste opdracht, en de dienstenmeting kent
   er maar drie toe:
     A · technisch lokaal gereed            — de adapter bestaat en is getoetst
     B · gereed voor externe integratietests — de sleutel staat er, de dienst
                                               antwoordt op een leesverzoek
     E · volledig operationeel in productie  — NOOIT door dit script; dat kan
                                               alleen in productie worden
                                               gemeten, en er is niets uitgerold
   ========================================================================== */
import { existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIENSTEN, beoordeelDienst, staatErIn } from './activeringsdiensten.mjs';
import { bepaalModus, bepaalReleasebron, BEVOEGDHEIDSVARIABELE, MODI } from './activeringsgrenzen.mjs';
import { STAPPEN, draai, nieuwJournaal } from './activeringsstappen.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const vlag = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const ALS_JSON = argv.includes('--json');
const ALLEEN = vlag('dienst', null);
const DIENSTENMETING = argv.includes('--diensten') || ALLEEN !== null;
const uit = (s = '') => { if (!ALS_JSON) console.log(s); };

/* De tijdslimiet per proef. Kort, want dit is een bereikbaarheidsproef en geen
   dataophaling; een dienst die er twintig seconden over doet, is voor dit doel
   net zo onbruikbaar als een dienst die niet antwoordt. */
const TIJDSLIMIET_MS = Number(vlag('geduld', 15000));

/** Aanwezig of afwezig — nooit de waarde, nooit een deel ervan. */
const aanwezig = (naam) => staatErIn(naam, process.env);

async function leesproef(url, opties = {}) {
  try {
    const a = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(TIJDSLIMIET_MS),
      ...opties,
    });
    /* DE BODY WORDT NIET GELEZEN. Een antwoord van een dienst kan gegevens van
       een klant dragen, en die horen niet in de uitvoer van een
       activeringsproef. De STATUS is wat er wordt gemeten. */
    return { ok: true, status: a.status, soort: a.headers.get('content-type') || null };
  } catch (e) {
    return { ok: false, status: 0, waarom: e.name === 'TimeoutError' ? `geen antwoord binnen ${TIJDSLIMIET_MS} ms` : e.message };
  }
}

/* ============================================================================
   DE DIENSTEN — EN WAAROM ZIJ HIER NIET MEER STAAN
   ----------------------------------------------------------------------------
   De tabel staat in `scripts/activeringsdiensten.mjs`, samen met de
   beoordeling per dienst. Twee redenen, en de tweede is de belangrijkste:

     1. Dit bestand is een SCRIPT: het meet bij het laden en sluit af met een
        exitcode. Een toets kan het dus niet importeren om de tabel na te
        meten, en een tabel die niemand kan nameten, drijft weg van de code.

     2. GEMETEN GAT (C39 / G-d2420756): de CRM-dienst stond hier met twee
        namen uit de intelligencelaag, en `api/adapters/crm.js` leest die
        nergens. De CRM-dienst leest nu `CONFIGURATIEVARIABELEN` uit die
        adapter, zodat er geen tweede lijst is die kan afwijken.
   ========================================================================== */
/* ============================================================================
   DE LOKALE BRONNEN DIE GEEN SLEUTEL NODIG HEBBEN
   ----------------------------------------------------------------------------
   Deze staan er omdat §24 vraagt om één procedure, en omdat een lijst die
   alleen de ONBEREIKBARE diensten toont, een somberder beeld geeft dan de
   werkelijkheid. Deze vijf antwoorden zonder sleutel, en de keten draait
   erop.
   ========================================================================== */
/* DE URL'S KOMEN UIT DE ADAPTERS, en dat is geen formaliteit. De eerste versie
   van dit script droeg een ZELF BEDACHT PDOK-pad en kreeg 404 — een
   bereikbaarheidsproef die een dienst als onbereikbaar meldt omdat het pad
   verzonnen is, is erger dan geen proef. Elk pad hieronder is letterlijk
   teruggevonden in `scripts/rapport/adapters/` of in de bronmodules. */
const OPEN_BRONNEN = [
  {
    naam: 'PDOK — bestuurlijke gebieden',
    url: 'https://api.pdok.nl/kadaster/bestuurlijkegebieden/ogc/v1',
  },
  {
    naam: 'PDOK — locatieserver',
    url: 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?q=Arnhem&rows=1',
  },
  { naam: '3DBAG', url: 'https://api.3dbag.nl/collections' },
  {
    naam: 'PVGIS',
    url: 'https://re.jrc.ec.europa.eu/api/v5_2/PVcalc?lat=52&lon=5&peakpower=1&loss=14&outputformat=json',
  },
  {
    naam: 'IBIS bedrijventerreinen (WFS)',
    url: 'https://warmteatlas.nl/geoserver/WarmteAtlas/wfs?service=WFS&version=2.0.0&request=GetCapabilities',
  },
];

/* ============================================================================
   TAK 1 · DE DIENSTENMETING — ONVERANDERD UIT RONDE 3
   ----------------------------------------------------------------------------
   Zij is hier gebleven en niet vervangen. Stap 2 van de procedure meet
   dezelfde tabel ZONDER één verzoek te doen, want een preflight hoort niet van
   het netwerk af te hangen; wie de leesproeven wil, vraagt ze bij naam met
   `--diensten`. De oorspronkelijke werking is daarmee bereikbaar gebleven in
   plaats van weggevallen.
   ========================================================================== */
async function dienstenmeting() {
  uit('='.repeat(96));
  uit('DE DIENSTENMETING — stap 2 van §24, met leesproeven');
  uit('='.repeat(96));
  uit('');
  uit('Deze meting LEEST. Zij verandert niets, verstuurt niets, maakt geen record aan');
  uit('en drukt geen sleutel af. Een dienst zonder sleutel wordt niet bevraagd.');
  uit('');

  const uitkomsten = [];

  for (const d of DIENSTEN) {
    if (ALLEEN && d.sleutel !== ALLEEN) continue;
    const modus = d.modusvariabele ? (process.env[d.modusvariabele] || 'niet gezet') : null;

    /* DE PROEF WORDT ALLEEN GEDAAN BIJ EEN VOLLEDIGE HARDE EISENLIJST. De
       beoordeling wordt daarom twee keer aangeroepen: eerst zonder proef, om te
       weten of er één mag worden gedaan, en daarna met de uitkomst. Dat is
       goedkoper dan de voorwaarde hier te herhalen, want een tweede exemplaar
       van diezelfde voorwaarde zou kunnen afwijken van die in
       `beoordeelDienst()`. */
    const droog = beoordeelDienst(d, process.env, null);
    let proef = null;
    if (droog.volledig && typeof d.proef === 'function') {
      proef = await d.proef(process.env, { leesproef });
    }
    const b = proef ? beoordeelDienst(d, process.env, proef) : droog;

    uitkomsten.push({
      dienst: d.sleutel, naam: d.naam, eis: d.eis,
      variabelen: d.variabelen, ontbreekt: b.ontbreekt, volledig: b.volledig,
      /* DE INSTELBARE VARIABELEN MET HUN TERUGVAL, en nooit hun waarde. */
      instelbaar: b.instelbaar,
      niet_gelezen: b.niet_gelezen,
      waarom_niet_gelezen: d.waarom_niet_gelezen || null,
      modus, adapter: d.adapter, gradatie: b.gradatie, grond: b.grond,
      proef: proef ? { status: proef.status, ok: proef.ok } : null,
      afhankelijk: d.afhankelijk,
    });

    uit(`${d.naam}${d.eis ? ` (${d.eis})` : ''}`);
    uit(`  sleutels      ${d.variabelen.length === 0
      ? 'geen — deze dienst vraagt geen geheim'
      : d.variabelen.map((v) => `${v}=${aanwezig(v) ? 'aanwezig' : 'ONTBREEKT'}`).join(', ')}`);
    /* ==========================================================================
       DE VARIABELEN DIE DE IMPLEMENTATIE WERKELIJK LEEST
       --------------------------------------------------------------------------
       Dit blok is de reparatie van C39. Het drukt per variabele af of hij is
       gezet en wat er gebeurt als hij dat niet is. Een mens die livemodus gaat
       aanzetten, hoort te zien dat het leadeindpunt op zijn terugval staat.
       ======================================================================== */
    if (b.instelbaar.length > 0) {
      uit(`  gelezen door  ${d.adapter || 'de implementatie'} — ${b.instelbaar_gezet} van ${b.instelbaar.length} gezet`);
      for (const v of b.instelbaar) {
        uit(`    ${v.naam.padEnd(22)} ${v.gezet ? 'gezet' : `niet gezet → terugval: ${v.terugval ?? 'geen'}`}`);
      }
    }
    if (b.niet_gelezen.length > 0) {
      uit(`  NIET gelezen  ${b.niet_gelezen.join(', ')} — ${d.waarom_niet_gelezen || 'zonder reden erbij'}`);
    }
    if (d.modusvariabele) uit(`  modus         ${d.modusvariabele}=${modus}${modus === 'test' ? ' (er gaat niets naar buiten)' : ''}`);
    if (d.adapter) {
      uit(`  adapter       ${d.adapter}${existsSync(join(WORTEL, d.adapter)) ? '' : ' — BESTAAT NIET'}`);
    } else {
      uit('  adapter       geen');
    }
    if (proef) uit(`  proef         ${d.proeftekst} → ${proef.ok ? proef.status : proef.waarom}`);
    uit(`  gradatie §78  ${b.gradatie} — ${b.grond}`);
    uit(`  blokkeert     ${d.afhankelijk}`);
    uit('');
  }

  /* --------------------------------------------------------------------------- */
  if (!ALLEEN) {
    uit('-'.repeat(96));
    uit('DE OPEN BRONNEN — geen sleutel nodig; de keten draait hierop');
    uit('-'.repeat(96));
    for (const b of OPEN_BRONNEN) {
      const r = await leesproef(b.url);
      uit(`  ${r.ok && r.status < 400 ? 'BEREIKBAAR' : 'GEEN ANTWOORD'}  ${b.naam.padEnd(34)} ${r.ok ? r.status : r.waarom}`);
      uitkomsten.push({ dienst: 'open', naam: b.naam, status: r.status, ok: r.ok, waarom: r.waarom || null });
    }
    uit('');
  }

  const metSleutel = uitkomsten.filter((u) => u.volledig === true).length;
  /* DRIE STANDEN EN NIET TWEE. Een dienst die GEEN harde eis stelt, is niet
     "zonder sleutel": er is geen sleutel die hij mist. Hem bij de ontbrekende
     sleutels tellen, meldt een gat dat er niet is — en dat was precies de
     verkeerde kant van C39. */
  const zonderEis = uitkomsten.filter((u) => Array.isArray(u.variabelen) && u.variabelen.length === 0).length;
  const zonder = uitkomsten.filter((u) => u.volledig === false
    && Array.isArray(u.variabelen) && u.variabelen.length > 0).length;
  const opB = uitkomsten.filter((u) => u.gradatie === 'B').length;

  uit('='.repeat(96));
  uit(`DIENSTEN MET VOLLEDIGE CONFIGURATIE  ${metSleutel}`);
  uit(`DIENSTEN MET EEN ONTBREKENDE SLEUTEL ${zonder}`);
  uit(`DIENSTEN ZONDER HARDE EIS            ${zonderEis}  (zij vragen geen geheim; hun configuratie staat per variabele hierboven)`);
  uit(`OP GRADATIE B (gereed voor externe integratietests)  ${opB}`);
  uit('');
  uit('GRADATIE E — volledig operationeel in productie — is door dit script NOOIT toe te');
  uit('kennen. Dat kan alleen in productie worden gemeten, en er is deze ronde niets');
  uit('uitgerold (§78: een lokaal PASS is geen productie-PASS).');
  uit('='.repeat(96));

  if (ALS_JSON) {
    /* DE JSON DRAAGT GEEN SLEUTELWAARDE — alleen de NAAM van de variabele en of
       hij aanwezig is. Deze uitvoer kan in een logbestand belanden. */
    console.log(JSON.stringify({
      gemeten_op: new Date().toISOString(),
      diensten: uitkomsten,
      samenvatting: {
        met_volledige_configuratie: metSleutel,
        ontbrekende_sleutel: zonder,
        zonder_harde_eis: zonderEis,
        op_gradatie_b: opB,
      },
    }, null, 2));
  }

  /* EXITCODE 0, OOK ALS ER NIETS IS GECONFIGUREERD. Deze TAK meet; zij keurt
     niet af. Een meting die exit 1 geeft omdat de directie nog geen sleutel
     heeft aangevraagd, wordt met `|| true` aangeroepen en meet daarna niets.
     De PROCEDURE hieronder is wel een poort — dat is het verschil tussen een
     inventarisatie en een controle. */
  return 0;
}

/* ============================================================================
   TAK 2 · DE PROCEDURE — DE VIJFTIEN STAPPEN IN DE GEVRAAGDE MODUS
   ========================================================================== */
function toonUitslag(u) {
  if (u === true) return 'GOED';
  if (u === false) return 'FOUT';
  return 'NIET GEMETEN';
}

async function procedure() {
  const gevraagd = vlag('modus', null);
  const genoemd = vlag('releasebron', null);
  const bevestiging = vlag('bevestig', null);

  /* DE RELEASEBRON WORDT VÓÓR DE MODUS VASTGESTELD, en die orde is nodig: de
     bevestiging van een activering IS de gemeten boom van de bron. Zonder die
     meting is er niets om tegen te vergelijken, en dan kan de activering niet
     worden toegestaan — ook niet per ongeluk. */
  const releasebron = bepaalReleasebron({ genoemd });
  const m = bepaalModus({
    gevraagd, omgeving: process.env, bevestiging, releasebron,
  });

  if (m.modus === null) {
    uit('='.repeat(96));
    uit('ACTIVERINGSPROCEDURE — GEWEIGERD');
    uit('='.repeat(96));
    uit('');
    uit(`  gevraagde modus   ${m.gevraagd}`);
    uit(`  weigeringen       ${m.weigeringen.join(', ')}`);
    uit(`  grond             ${m.grond}`);
    uit('');
    uit('  De vier modi, en wat zij doen:');
    uit('    preflight    alles lezen, niets uitvoeren, geen poort binden, geen verzoek doen');
    uit('    droogloop    de stappen werkelijk uitvoeren op een geïsoleerde opstelling');
    uit('    activering   GEBOUWD EN NIET GEDRAAID — drie factoren, zie de kop van dit bestand');
    uit('    rollback     draait de genoteerde handelingen terug, in omgekeerde orde');
    uit('');
    if (ALS_JSON) console.log(JSON.stringify({ geweigerd: true, modus: m }, null, 2));
    return 1;
  }

  const journaalpad = vlag('journaal', null);
  const journaal = nieuwJournaal({ pad: journaalpad, wortel: WORTEL });

  const r = await draai({
    modus: m.modus,
    ctx: { wortel: WORTEL, omgeving: process.env, releasebron },
    journaal,
  });

  uit('='.repeat(96));
  uit(`CENTRALE ACTIVERINGSPROCEDURE — §24 · modus ${m.modus}`);
  uit('='.repeat(96));
  uit('');
  uit(`  modus             ${m.modus} — ${m.grond}`);
  uit(`  mag veranderen    ${m.mag_veranderen ? 'JA' : 'nee'}`);
  uit(`  releasebron       ${releasebron.bron ?? 'NIET VASTGESTELD'}`
    + `${releasebron.sha ? ` ${releasebron.sha.slice(0, 12)}` : ''}`
    + `${releasebron.boom ? ` (boom ${releasebron.boom.slice(0, 12)})` : ''}`);
  uit(`                    ${releasebron.grond}`);
  uit(`  journaal          ${journaalpad || 'in het geheugen — deze draai bewaart niets'}`);
  uit('');

  if (r.geweigerd) {
    uit(`  GEWEIGERD   ${r.grond}`);
    for (const v of r.herstel.vastgelopen) uit(`     · ${v.id}: ${v.waarom}`);
    uit('');
    if (ALS_JSON) console.log(JSON.stringify(r, null, 2));
    return 1;
  }

  if (r.herstel.opgeruimd.length || r.herstel.teruggedraaid.length) {
    uit('  EEN VORIGE DRAAI WAS ONDERBROKEN:');
    for (const id of r.herstel.opgeruimd) uit(`     · ${id} — had niets veranderd; regel opgeruimd`);
    for (const id of r.herstel.teruggedraaid) uit(`     · ${id} — teruggedraaid vóór deze draai begon`);
    uit('');
  }

  for (const regel of r.regels) {
    const kop = regel.nr === null ? '  ' : String(regel.nr).padStart(2);
    uit(`${toonUitslag(regel.uitslag).padEnd(12)} ${kop} · ${regel.naam}`);
    if (regel.meting) uit(`             ${regel.meting}`);
    if (regel.grond) uit(`             ${regel.grond}`);
    uit('');
  }

  uit('-'.repeat(96));
  uit(`GOED ${r.samenvatting.goed}   FOUT ${r.samenvatting.fout}   `
    + `NIET GEMETEN ${r.samenvatting.niet_gemeten}   OVERGESLAGEN ${r.samenvatting.overgeslagen}`);
  uit(`EINDSTAND ${r.eindstand ? r.eindstand.slice(0, 16) : 'geen'}  `
    + '— twee draaien op dezelfde opstelling geven dezelfde waarde; dat is wat idempotent hier betekent');
  uit('');
  uit('WAT DEZE DRAAI NIET HEEFT GEDAAN, met opzet:');
  uit('  · niets gepusht, niets gemerged, niets uitgerold;');
  uit('  · geen productierecord aangemaakt en geen bericht verstuurd;');
  uit('  · geen sleutelwaarde afgedrukt — alleen de NAAM van een variabele;');
  uit(`  · de geautoriseerde activering vraagt ${BEVOEGDHEIDSVARIABELE} met het woord dat bij de`);
  uit('    handeling hoort, plus de gemeten boom als bevestiging. In deze draai is zij niet gedraaid.');
  uit('');
  uit(`EINDOORDEEL ACTIVERINGSPROCEDURE = ${r.samenvatting.fout === 0 ? 'GEEN FOUTE STAP' : `${r.samenvatting.fout} FOUTE STAP(PEN)`}`);
  uit('='.repeat(96));

  if (ALS_JSON) {
    console.log(JSON.stringify({
      gemeten_op: new Date().toISOString(),
      modus: { modus: m.modus, gevraagd: m.gevraagd, mag_veranderen: m.mag_veranderen, grond: m.grond },
      releasebron: {
        bron: releasebron.bron,
        sha: releasebron.sha,
        boom: releasebron.boom,
        goedgekeurd: releasebron.goedgekeurd,
        controles: releasebron.controles,
        drift: releasebron.drift,
        grond: releasebron.grond,
      },
      stappen_in_register: STAPPEN.length,
      procedure: r,
    }, null, 2));
  }

  /* DEZE TAK IS EEN POORT. Een stap op FOUT is een bevinding over de
     productievoorbereiding, en §32 verbiedt een algemene PASS wanneer
     zelfstandig oplosbare functionaliteit ontbreekt. NIET GEMETEN maakt de
     poort niet rood — dat is geen bevinding maar een ontbrekende meting, en
     zij staat als zodanig in de uitvoer. */
  return r.samenvatting.fout === 0 ? 0 : 1;
}

/* ========================================================================== */
const code = DIENSTENMETING ? await dienstenmeting() : await procedure();
process.exit(code);
