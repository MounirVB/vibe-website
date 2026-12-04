#!/usr/bin/env node
/* ============================================================================
   ACTIVEER — één procedure die per externe dienst meet wat er klaarstaat
   ----------------------------------------------------------------------------
     node scripts/activeer.mjs [--json] [--dienst <sleutel>]

   §77 van de opdracht: "Bereid waar mogelijk één centrale activeringsprocedure
   voor." Dit is die procedure, en zij hoort bij actie A4 in
   `docs/strategisch-dossier/directie-actielijst.md`.

   WAT ZIJ DOET:
     · leest per dienst of de sleutel in de OMGEVING staat;
     · doet per geconfigureerde dienst één ALLEEN-LEZEN proef;
     · meldt per dienst welke gereedheidsgradaties van §78 van toepassing is,
       op grond van wat zij werkelijk heeft gemeten.

   WAT ZIJ NOOIT DOET, en elk van deze vier is een harde eigenschap:

   1. ZIJ DRUKT GEEN SLEUTEL AF. Niet de waarde, niet een deel ervan, en niet
      de lengte op een manier waarmee hij te raden valt. Alleen: aanwezig of
      afwezig. Gemeten gevaar: wie een script met `> log.txt` draait, maakt
      daarmee een bestand met een geldig geheim erin. Dat is op deze machine
      eerder gebeurd — dertien logbestanden over twaalf ontwikkelsessies,
      waarvan er één bij een op dat moment DRAAIENDE server hoorde.

   2. ZIJ VERANDERT NIETS. Geen record, geen bericht, geen configuratie, geen
      bestand. Elke proef is een leesverzoek. Een activeringsprocedure die
      activeert, kan niet veilig worden gedraaid om te KIJKEN of activeren kan.

   3. ZIJ STUURT GEEN BERICHT NAAR EEN KLANT. Voor de maildienst wordt het
      ACCOUNT bevraagd en niet een verzending gedaan. §5 verbiedt e-mails naar
      echte klanten, en een activeringsproef die een proefbericht stuurt, stuurt
      dat ooit naar de verkeerde.

   4. ZIJ DOET NIETS ZONDER SLEUTEL. Een dienst zonder sleutel wordt niet
      bevraagd; er staat dan welke variabele ontbreekt. Een proef die zonder
      sleutel toch een verzoek doet, meet de foutpagina van een vreemde.

   DE GRADATIES KOMEN UIT §78, en de procedure kent er maar drie toe:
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

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const vlag = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const ALS_JSON = argv.includes('--json');
const ALLEEN = vlag('dienst', null);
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

     1. Dit bestand is een SCRIPT: het meet bij het laden en sluit af met
        `process.exit(0)`. Een toets kan het dus niet importeren om de tabel na
        te meten, en een tabel die niemand kan nameten, drijft weg van de code.

     2. GEMETEN GAT (C39 / G-d2420756): de CRM-dienst stond hier met
        `INTEL_CRM_TOKEN` en `INTEL_CRM_SOORT`, en `api/adapters/crm.js` leest
        die twee nergens. De CRM-dienst leest nu `CONFIGURATIEVARIABELEN` uit
        die adapter, zodat er geen tweede lijst is die kan afwijken.
   ========================================================================== */
/* ============================================================================
   DE LOKALE BRONNEN DIE GEEN SLEUTEL NODIG HEBBEN
   ----------------------------------------------------------------------------
   Deze staan er omdat §77 vraagt om één procedure, en omdat een lijst die
   alleen de ONBEREIKBARE diensten toont, een somberder beeld geeft dan de
   werkelijkheid. Deze vier antwoorden zonder sleutel, en de keten draait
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

/* ========================================================================== */
uit('='.repeat(96));
uit('CENTRALE ACTIVERINGSPROCEDURE — §77');
uit('='.repeat(96));
uit('');
uit('Deze procedure LEEST. Zij verandert niets, verstuurt niets, maakt geen record aan');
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
uit('');
uit('De besluiten die hier niet in staan omdat een script ze niet kan nemen, staan in');
uit('docs/strategisch-dossier/directie-actielijst.md als A1, A2, A3 en A5.');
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

/* EXITCODE 0, OOK ALS ER NIETS IS GECONFIGUREERD. Dit script MEET; het keurt
   niet af. Een procedure die exit 1 geeft omdat de directie nog geen sleutel
   heeft aangevraagd, wordt met `|| true` aangeroepen en meet daarna niets. */
process.exit(0);
