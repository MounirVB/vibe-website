/* ============================================================================
   TOETS — DE VIJF ARTEFACTEN GAAN HEEN EN TERUG DOOR DE ECHTE OPSLAGLAAG
   ----------------------------------------------------------------------------
   HET GEMETEN GAT. `scripts/release/herstelproef.mjs` proeft §60
   'Rapportageherstel' op NAGEBOOTSTE rapportages: het script schrijft zelf de
   bestanden weg. Dat is voor de proef zelf verdedigbaar — en
   `releasepoorten.test.mjs` legt het zelfs vast door `RAPPORT_OPSLAG` in dat
   bestand te verbieden, omdat de echte opslagmap van deze machine rapportages
   van echte aanvragers kan dragen.

   MAAR DAARMEE WAS DE ARTEFACTENSET VAN `api/rapport/opslag.js` NOOIT
   HEEN-EN-TERUG GEGAAN. Dat bestand is de enige plek die weet waar een
   rapportage staat en welke bestanden erbij horen; `bewaarResultaat()` schrijft
   `rapport.html`, `rapport.pdf`, `momentopname.json` en `rapport.json`, en
   `maakAan()` daarvoor `meta.json`. Vijf artefacten, en twee ervan —
   `rapport.json` en `momentopname.json` — kende de herstelproef niet.

   WAT DEZE BUNDEL DOET, EN WAAR. Hij zet `RAPPORT_OPSLAG` op een EIGEN
   wegwerpmap en laadt `opslag.js` DAARNA, want die module leest de omgeving op
   importmoment. De eerste assertie hieronder is dan ook geen formaliteit: zij
   controleert dat de opslagwortel werkelijk in de wegwerpmap ligt. Zou die
   assertie vallen, dan draait deze bundel op de echte opslag van de machine en
   hoort hij te stoppen.

   DE NOEMER KOMT UIT DE HERSTELPROEF. `ARTEFACTEN_PER_RAPPORTAGE` staat daar
   en wordt hier geïmporteerd; een tweede lijst zou de eerste kunnen laten
   uiteenlopen zonder dat iets rood wordt.

   EN ER IS EEN NEGATIEVE PROEF. Een back-up waarin één van de vijf artefacten
   ontbreekt, MOET door de controle vallen. Zonder dat geval zou deze bundel
   groen staan op een controle die niets meet — dezelfde reden waarom de
   herstelproef zelf een negatieve proef heeft.

   GEEN ADRES EN GEEN PERSOONSGEGEVEN. De aanvraag draagt een gemeente en een
   vastgoedtype. Een straat met een huisnummer zou een uitspraak over een
   bestaand pand zijn, en dat hoort niet in een toets.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, mkdirSync, rmSync, cpSync, existsSync, readdirSync, writeFileSync,
  readFileSync, statSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

import { ARTEFACTEN_PER_RAPPORTAGE } from '../herstelproef.mjs';

const HIER = resolve(import.meta.dirname);
const WORTEL = resolve(HIER, '..', '..', '..');

/** De wegwerpopslag van deze bundel, en de ingeladen opslaglaag. */
let OPSLAGMAP = null;
let opslag = null;
let eerdereOmgeving;

before(async () => {
  eerdereOmgeving = process.env.RAPPORT_OPSLAG;
  OPSLAGMAP = mkdtempSync(join(tmpdir(), 'vibe-opslagproef-'));
  process.env.RAPPORT_OPSLAG = OPSLAGMAP;
  /* De cachebreker staat er omdat `opslag.js` zijn wortel op IMPORTMOMENT
     vastlegt: zonder een andere modulespecificatie zou een eerder geladen
     exemplaar met een andere wortel worden hergebruikt. Dezelfde constructie
     als in scripts/seo/analytics/keten.mjs. */
  const spec = `${pathToFileURL(join(WORTEL, 'api', 'rapport', 'opslag.js')).href}?proef=${encodeURIComponent(OPSLAGMAP)}`;
  opslag = await import(spec);
});

after(() => {
  if (eerdereOmgeving === undefined) delete process.env.RAPPORT_OPSLAG;
  else process.env.RAPPORT_OPSLAG = eerdereOmgeving;
  if (OPSLAGMAP) rmSync(OPSLAGMAP, { recursive: true, force: true });
});

/* ----------------------------------------------------------------------------
   HULP
-------------------------------------------------------------------------- */
const sha = (pad) => createHash('sha256').update(readFileSync(pad)).digest('hex');

function bestandenIn(map) {
  const uit = [];
  const loop = (m) => {
    for (const naam of readdirSync(m).sort()) {
      const vol = join(m, naam);
      if (statSync(vol).isDirectory()) loop(vol); else uit.push(vol);
    }
  };
  if (existsSync(map)) loop(map);
  return uit;
}

/** Een rapportage die WERKELIJK door `opslag.js` is weggeschreven. */
function schrijfViaDeOpslag(bytesPdf) {
  const id = opslag.nieuwId();
  opslag.maakAan(id, { vastgoedtype: 'gebied', rol: 'gemeente', gemeente: 'Arnhem' });
  const rapport = {
    rapport_id: id,
    status: 'GEREED',
    titel: 'Proefrapportage voor de herstelproef',
    dataversie: 'dv1-0000000000000000',
    generatiedatum: '2026-12-04',
    modules: [
      { naam: 'Samenvatting', sleutel: 'samenvatting', status: 'GEREED' },
      {
        naam: 'Netbeheerder',
        sleutel: 'netbeheerder',
        status: 'GEREED',
        /* `bewaarResultaat()` leest dit veld van de netbeheerdermodule en
           brengt het tot twee booleans terug; zonder de module zou het
           congestieveld in de meta `null` zijn en zou deze proef dat deel van
           de artefactenset niet raken. */
        congestie: { vorm: 'GEBIEDSSTAND', beperkt_afname: true, beperkt_teruglevering: false },
      },
    ],
  };
  opslag.bewaarResultaat(id, {
    rapport,
    html: '<h1>Proefrapportage</h1>',
    pdf: Buffer.alloc(bytesPdf, 0x25),
    momentopname: { gemeten_op: '2026-12-04', bronversies: { capaciteitskaart: 'bv1-000000000000' } },
    duurMs: 1234,
  });
  return id;
}

/** Leest een rapportage UITSLUITEND via de lezers van de opslaglaag. */
function leesAllesTerug(id) {
  const meta = opslag.lees(id);
  return {
    meta,
    html: opslag.leesHtml(id),
    pdf: opslag.leesPdf(id),
    rapport: opslag.leesRapport(id),
    /* `momentopname.json` heeft geen eigen lezer in `opslag.js`; dat is een
       gemeten eigenschap en geen vergissing — het bestand is er voor de
       narekenbaarheid van een afgegeven rapportage, niet voor een route. De
       aanwezigheid wordt daarom op schijf gemeten, binnen de wegwerpmap. */
    momentopname: existsSync(join(OPSLAGMAP, id, 'momentopname.json')),
  };
}

/* ==========================================================================
   0 · DE GRENS: DEZE BUNDEL RAAKT DE ECHTE OPSLAG NIET
   ========================================================================== */
describe('de wegwerpopslag', () => {
  test('de opslagwortel ligt in de wegwerpmap en niet in de repository', () => {
    assert.ok(opslag, 'de opslaglaag is niet geladen');
    assert.equal(resolve(opslag.WORTEL), resolve(OPSLAGMAP),
      `de opslagwortel is ${opslag.WORTEL} en niet de wegwerpmap ${OPSLAGMAP}. Deze bundel zou dan `
      + 'op de ECHTE rapportages van deze machine draaien; dat mag nooit.');
    assert.ok(!resolve(opslag.WORTEL).startsWith(resolve(WORTEL)),
      'de opslagwortel ligt binnen de repository; dan kan een rapportage in git belanden');
  });
});

/* ==========================================================================
   1 · DE ARTEFACTENSET IS WAT DE HERSTELPROEF BEWEERT
   ========================================================================== */
describe('opslag.js schrijft precies de artefacten die de herstelproef kent', () => {
  test('een weggeschreven rapportage draagt elk artefact uit het register', () => {
    const id = schrijfViaDeOpslag(20480);
    const map = join(OPSLAGMAP, id);
    const aanwezig = readdirSync(map).sort();
    const ontbreekt = ARTEFACTEN_PER_RAPPORTAGE.filter((a) => !aanwezig.includes(a));
    assert.deepEqual(ontbreekt, [],
      `opslag.js schreef deze artefacten niet weg: ${ontbreekt.join(', ')}. Het register in `
      + 'scripts/release/herstelproef.mjs belooft ze wel, en dan proeft die proef iets anders dan '
      + 'het product oplevert.');
    /* En de omgekeerde richting: schrijft de opslag iets dat het register NIET
       kent, dan dekt de herstelproef dat bestand niet. */
    const onbekend = aanwezig.filter((a) => !ARTEFACTEN_PER_RAPPORTAGE.includes(a));
    assert.deepEqual(onbekend, [],
      `opslag.js schrijft ${onbekend.join(', ')} weg en het register van de herstelproef kent dat `
      + 'niet; dan blijft dat artefact in §60 ongemeten');
  });
});

/* ==========================================================================
   2 · DE HEEN-EN-TERUGWEG, GEMETEN MET DE LEZERS VAN HET PRODUCT
   ========================================================================== */
describe('back-up, schade en herstel door de echte opslaglaag', () => {
  test('na het herstel levert elke lezer weer hetzelfde op', () => {
    const groot = schrijfViaDeOpslag(155418);
    const klein = schrijfViaDeOpslag(18721);

    /* De stand VOORAF, gelezen met de lezers van het product en niet van
       schijf. Een vergelijking op bytes zou niet zien dat een bestand op het
       verkeerde pad terugkomt. */
    const voor = { groot: leesAllesTerug(groot), klein: leesAllesTerug(klein) };
    assert.equal(voor.groot.meta.status, 'GEREED');
    assert.ok(voor.groot.pdf && voor.groot.pdf.length > 0);
    assert.ok(voor.groot.rapport, 'leesRapport() geeft niets terug vóór de schade');
    assert.equal(voor.groot.momentopname, true);
    const voorLijst = opslag.lijst({ limiet: 100 });
    assert.ok(voorLijst.totaal >= 2, `de opslag draagt ${voorLijst.totaal} rapportages; verwacht ten minste twee`);

    /* 2 · DE BACK-UP. Een kopie van de hele opslagwortel; geen archiefformaat,
       om dezelfde reden als in de herstelproef. */
    const backup = mkdtempSync(join(tmpdir(), 'vibe-opslagproef-backup-'));
    try {
      cpSync(OPSLAGMAP, backup, { recursive: true, preserveTimestamps: true });
      const inBackup = bestandenIn(backup).length;
      assert.equal(inBackup, bestandenIn(OPSLAGMAP).length,
        'de back-up draagt een ander aantal bestanden dan de opslag');

      /* 3 · DE SCHADE. Dezelfde vorm als in de herstelproef: één rapportage
         verdwijnt volledig en bij de andere raakt de PDF afgekapt. */
      rmSync(join(OPSLAGMAP, klein), { recursive: true, force: true });
      writeFileSync(join(OPSLAGMAP, groot, 'rapport.pdf'), Buffer.alloc(512, 0x00));
      assert.equal(opslag.lees(klein), null, 'de verwijderde rapportage is nog leesbaar');
      assert.equal(opslag.leesPdf(groot).length, 512, 'de afgekapte PDF is niet afgekapt');

      /* 4 · TERUGZETTEN uit de back-up. */
      rmSync(OPSLAGMAP, { recursive: true, force: true });
      mkdirSync(OPSLAGMAP, { recursive: true });
      cpSync(backup, OPSLAGMAP, { recursive: true, preserveTimestamps: true });

      /* 5 · VERGELIJKEN — met de lezers, per artefact. */
      for (const [naam, id] of [['groot', groot], ['klein', klein]]) {
        const na = leesAllesTerug(id);
        assert.ok(na.meta, `${naam}: lees() geeft na het herstel niets terug`);
        assert.deepEqual(na.meta, voor[naam].meta, `${naam}: de meta wijkt af na het herstel`);
        assert.equal(na.html, voor[naam].html, `${naam}: de HTML wijkt af na het herstel`);
        assert.equal(na.pdf.length, voor[naam].pdf.length, `${naam}: de PDF wijkt in omvang af`);
        assert.equal(sha(join(OPSLAGMAP, id, 'rapport.pdf')), sha(join(backup, id, 'rapport.pdf')),
          `${naam}: de PDF wijkt in inhoud af`);
        assert.deepEqual(na.rapport, voor[naam].rapport, `${naam}: rapport.json wijkt af na het herstel`);
        assert.equal(na.momentopname, true, `${naam}: momentopname.json is niet terug`);
      }

      /* En de LIJST van de opslag, want die is wat het beheerscherm leest. */
      const naLijst = opslag.lijst({ limiet: 100 });
      assert.equal(naLijst.totaal, voorLijst.totaal,
        `de opslag telt na het herstel ${naLijst.totaal} rapportages tegen ${voorLijst.totaal} ervoor`);
    } finally {
      rmSync(backup, { recursive: true, force: true });
    }
  });

  test('DE NEGATIEVE PROEF — een back-up zonder rapport.json komt niet door', () => {
    /* Zonder dit geval meet de controle hierboven niets: zij zou ook groen
       staan als elke vergelijking per ongeluk op `undefined === undefined`
       uitkwam. Hier verdwijnt met opzet één van de vijf artefacten UIT DE
       BACK-UP, en het herstel hoort daarop te vallen. */
    const id = schrijfViaDeOpslag(4096);
    const backup = mkdtempSync(join(tmpdir(), 'vibe-opslagproef-stuk-'));
    try {
      cpSync(OPSLAGMAP, backup, { recursive: true, preserveTimestamps: true });
      /* De back-up wordt BESCHADIGD — precies wat er gebeurt met een back-up
         die niemand ooit heeft teruggezet. */
      rmSync(join(backup, id, 'rapport.json'));

      const voor = leesAllesTerug(id);
      assert.ok(voor.rapport, 'rapport.json was er al niet; dan meet deze proef niets');

      rmSync(OPSLAGMAP, { recursive: true, force: true });
      mkdirSync(OPSLAGMAP, { recursive: true });
      cpSync(backup, OPSLAGMAP, { recursive: true, preserveTimestamps: true });

      const na = leesAllesTerug(id);
      assert.ok(na.meta, 'de meta is ook weg; dan gaat deze proef over het verkeerde artefact');
      assert.equal(na.rapport, null,
        'een back-up zonder rapport.json leverde tóch een leesbaar rapport op; dan meet de '
        + 'vergelijking van de proef hierboven niets');
    } finally {
      rmSync(backup, { recursive: true, force: true });
    }
  });
});
