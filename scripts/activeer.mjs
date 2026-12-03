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
const aanwezig = (naam) => {
  const v = process.env[naam];
  return typeof v === 'string' && v.trim().length > 0;
};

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
   DE DIENSTEN
   ----------------------------------------------------------------------------
   De variabelenamen zijn GEMETEN en niet verzonnen: de vier
   `RAPPORT_*`-namen komen uit `BRONREGISTER` (veld `secretnaam`), de
   `INTEL_*`-namen uit `intelligence/.env.voorbeeld`. Een naam die hier niet
   klopt, levert "ontbreekt" op voor een sleutel die er wél staat — en dan
   blokkeert deze procedure een dienst die klaar is.
   ========================================================================== */
const DIENSTEN = [
  {
    sleutel: 'crm',
    naam: 'CRM',
    eis: 'INT-01',
    variabelen: ['INTEL_CRM_TOKEN', 'INTEL_CRM_SOORT'],
    adapter: 'api/adapters/crm.js',
    modusvariabele: 'CRM_MODUS',
    afhankelijk: 'de leadoverdracht en de herleidbaarheid van omzet naar acquisitiebron',
    /* GEEN PROEF ZONDER ENDPOINT. Welk CRM het is, staat in `INTEL_CRM_SOORT`;
       een vast endpoint hier zou een aanname zijn over een systeem dat deze
       sessie nooit heeft gezien. De proef is daarom: staat de configuratie er
       en is zij volledig. */
    proef: null,
    waarom_geen_proef:
      'welk CRM het is, staat in INTEL_CRM_SOORT; er is in deze sessie geen endpoint gemeten en '
      + 'een verzonnen endpoint zou een verzoek naar een vreemde host sturen',
  },
  {
    sleutel: 'mail',
    naam: 'E-maildienst',
    eis: 'INT-02',
    variabelen: ['RESEND_API_KEY'],
    adapter: 'api/adapters/mail.js',
    modusvariabele: 'MAIL_MODUS',
    afhankelijk: 'zeven van de negen opvolgacties van §12 zijn mailacties',
    /* HET ACCOUNT WORDT BEVRAAGD, NIET EEN VERZENDING GEDAAN. Dit endpoint
       geeft de geverifieerde afzenderdomeinen terug; dat is precies wat er voor
       activering moet kloppen, en er gaat geen bericht naar iemand. */
    proef: (env) => leesproef('https://api.resend.com/domains', {
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}` },
    }),
    proeftekst: 'GET /domains bij de maildienst — de geverifieerde afzenderdomeinen, geen verzending',
  },
  {
    sleutel: 'ep_online',
    naam: 'EP-Online (energielabels)',
    eis: 'INT-03',
    variabelen: ['RAPPORT_EP_ONLINE_SLEUTEL'],
    adapter: null,
    afhankelijk: 'het energielabelveld in de rapportage',
    proef: null,
    waarom_geen_proef:
      'dit is geen sleutelvraag maar een LICENTIEvraag: RECHTEN.ep_online staat op '
      + 'klantrapport:false, en de licentiepoort weigert het veld met de reden erbij. Een sleutel '
      + 'verandert dat recht niet',
  },
  {
    sleutel: 'gsc',
    naam: 'Google Search Console',
    eis: 'INT-05',
    variabelen: ['INTEL_GSC_CLIENT_EMAIL', 'INTEL_GSC_PRIVATE_KEY', 'INTEL_GSC_SITE_URL'],
    adapter: null,
    afhankelijk: 'elke uitspraak over vindbaarheid',
    proef: null,
    waarom_geen_proef:
      'Search Console vraagt een OAuth-ondertekening met een servicesleutel; dat is geen '
      + 'leesverzoek met een kop erin en het hoort niet in een bereikbaarheidsproef',
  },
  {
    sleutel: 'ga4',
    naam: 'Google Analytics 4',
    eis: 'INT-05',
    variabelen: ['INTEL_GA4_PROPERTY_ID', 'INTEL_GA4_CLIENT_EMAIL', 'INTEL_GA4_PRIVATE_KEY'],
    adapter: null,
    afhankelijk: 'elke uitspraak over conversie',
    proef: null,
    waarom_geen_proef: 'zelfde grond als Search Console: een OAuth-ondertekening',
  },
  {
    sleutel: 'kvk',
    naam: 'KVK',
    eis: null,
    variabelen: ['RAPPORT_KVK_SLEUTEL'],
    adapter: null,
    afhankelijk: 'organisatiegegevens bij een aanvraag',
    proef: null,
    waarom_geen_proef: 'in deze sessie is geen KVK-endpoint gemeten',
  },
  {
    sleutel: 'dso',
    naam: 'DSO / Ozon (omgevingswet)',
    eis: null,
    variabelen: ['RAPPORT_DSO_SLEUTEL'],
    adapter: null,
    afhankelijk: 'de wetgevingsmodule',
    proef: null,
    waarom_geen_proef: 'in deze sessie is geen DSO-endpoint gemeten',
  },
];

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
  const ontbreekt = d.variabelen.filter((v) => !aanwezig(v));
  const volledig = ontbreekt.length === 0;
  const modus = d.modusvariabele ? (process.env[d.modusvariabele] || 'niet gezet') : null;

  let proef = null;
  if (volledig && typeof d.proef === 'function') {
    proef = await d.proef(process.env);
  }

  /* DE GRADATIE WORDT AFGELEID UIT WAT ER IS GEMETEN, en nooit toegekend op
     grond van "de sleutel staat er". Een sleutel die er staat maar waarmee de
     dienst 401 geeft, is geen gereedheid. */
  let gradatie;
  let grond;
  if (!volledig) {
    gradatie = d.adapter ? 'A' : '—';
    grond = d.adapter
      ? `de adapter bestaat en is getoetst; de sleutel ontbreekt (${ontbreekt.join(', ')})`
      : `er is geen adapter en geen sleutel (${ontbreekt.join(', ')})`;
  } else if (!proef) {
    gradatie = d.adapter ? 'A' : '—';
    grond = `de configuratie is volledig, maar er is geen proef gedaan: ${d.waarom_geen_proef}`;
  } else if (proef.ok && proef.status >= 200 && proef.status < 300) {
    gradatie = 'B';
    grond = `de dienst antwoordde ${proef.status} op een leesverzoek`;
  } else if (proef.ok && (proef.status === 401 || proef.status === 403)) {
    gradatie = 'A';
    grond = `de dienst is bereikbaar maar WEIGERT de sleutel (${proef.status}); de sleutel is onjuist of mist een recht`;
  } else {
    gradatie = 'A';
    grond = proef.ok ? `de dienst antwoordde ${proef.status}` : `de dienst antwoordde niet: ${proef.waarom}`;
  }

  uitkomsten.push({
    dienst: d.sleutel, naam: d.naam, eis: d.eis,
    variabelen: d.variabelen, ontbreekt, volledig,
    modus, adapter: d.adapter, gradatie, grond,
    proef: proef ? { status: proef.status, ok: proef.ok } : null,
    afhankelijk: d.afhankelijk,
  });

  uit(`${d.naam}${d.eis ? ` (${d.eis})` : ''}`);
  uit(`  sleutels      ${d.variabelen.map((v) => `${v}=${aanwezig(v) ? 'aanwezig' : 'ONTBREEKT'}`).join(', ')}`);
  if (d.modusvariabele) uit(`  modus         ${d.modusvariabele}=${modus}${modus === 'test' ? ' (er gaat niets naar buiten)' : ''}`);
  if (d.adapter) {
    uit(`  adapter       ${d.adapter}${existsSync(join(WORTEL, d.adapter)) ? '' : ' — BESTAAT NIET'}`);
  } else {
    uit('  adapter       geen');
  }
  if (proef) uit(`  proef         ${d.proeftekst} → ${proef.ok ? proef.status : proef.waarom}`);
  uit(`  gradatie §78  ${gradatie} — ${grond}`);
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
const zonder = uitkomsten.filter((u) => u.volledig === false).length;
const opB = uitkomsten.filter((u) => u.gradatie === 'B').length;

uit('='.repeat(96));
uit(`DIENSTEN MET VOLLEDIGE CONFIGURATIE  ${metSleutel}`);
uit(`DIENSTEN ZONDER SLEUTEL              ${zonder}`);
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
    samenvatting: { met_volledige_configuratie: metSleutel, zonder_sleutel: zonder, op_gradatie_b: opB },
  }, null, 2));
}

/* EXITCODE 0, OOK ALS ER NIETS IS GECONFIGUREERD. Dit script MEET; het keurt
   niet af. Een procedure die exit 1 geeft omdat de directie nog geen sleutel
   heeft aangevraagd, wordt met `|| true` aangeroepen en meet daarna niets. */
process.exit(0);
