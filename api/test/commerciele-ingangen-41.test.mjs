/* ============================================================================
   TOETS — DE TWAALF INGANGEN VAN §41, EN HET ONDERSCHEID SIGNAAL/KLANTLEAD
   ----------------------------------------------------------------------------
   HET GEMETEN GAT (G-32f725dd). `api/test/intern-niveaus.test.mjs` toetst de
   ONTSLUITING en de grendel — 49 geslaagde toetsen — en bevat geen enkele
   assertie over een van de twaalf ingangen die §41 opsomt, en niets over de
   slotregel van §41: "Maak duidelijk onderscheid tussen openbare commerciële
   signalen en daadwerkelijke klantleads."

   DE TWAALF KOMEN UIT DE OPDRACHT ZELF en staan hieronder niet als eigen
   lijst. Zou ik ze overtypen, dan is deze toets groen te maken door de lijst
   aan te passen in plaats van de ontsluiting — en dat is precies wat §5
   verbiedt. De bullets van "## 41." worden daarom uit
   `docs/strategisch-dossier/01-opdracht-final-completion.md` gelezen.

   WAT DEZE TOETS NIET DOET: beweren dat alle twaalf ontsloten zijn. Drie
   ervan — relevante bedrijventerreinen, collectieve kansen en lokale
   initiatieven — hebben geen interne route, en dat hoort LEESBAAR te zijn in
   plaats van afwezig. Een ingang mag dus `ontsloten: false` dragen, maar dan
   MET de laag waar hij woont en een reden. Wat niet mag, is een ingang die
   stil ontbreekt: dan is er geen verschil tussen 'niet gebouwd' en 'vergeten'.

   EN ELKE VERWIJZING MOET RAKEN. Een register dat naar
   `commercieel.geografische_prioritering` wijst terwijl dat veld niet bestaat,
   is een inhoudsopgave zonder boek. Voor elke ontsloten ingang wordt het pad
   in het ECHTE antwoord opgezocht en moet het iets anders dan `undefined`
   opleveren.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const HIER = dirname(fileURLToPath(import.meta.url));
const SLEUTEL = randomBytes(36).toString('base64url');
const WERKMAP = mkdtempSync(join(tmpdir(), 'vibe-ingangen41-'));
process.env.RAPPORT_OPSLAG = WERKMAP;

const express = (await import('express')).default;
const opslag = await import('../rapport/opslag.js');
const internNiveaus = await import('../rapport/intern-niveaus.js');
const { maakNiveauRoutes } = internNiveaus;
const { sleutelgrendel, maakBeheerRoutes } = await import('../rapport/beheer.js');
const { nieuwDossier, GESPREK } = await import('../rapport/niveaus.js');

let server; let basis;
let klantA; let klantB; let synthetisch;

/** De bullets onder "## 41." in de opdracht. */
function eisenUitOpdracht() {
  const pad = join(HIER, '..', '..', 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md');
  const tekst = readFileSync(pad, 'utf8');
  const begin = tekst.indexOf('## 41.');
  assert.ok(begin > 0, 'de opdracht hoort een paragraaf 41 te hebben');
  const eind = tekst.indexOf('## 42.', begin);
  assert.ok(eind > begin, 'de opdracht hoort een paragraaf 42 te hebben');
  return tekst.slice(begin, eind)
    .split('\n')
    .filter((r) => r.startsWith('- '))
    .map((r) => r.slice(2).replace(/\.$/, '').trim());
}

/** Loopt een pad als `a.b.c` af in een object. */
function volg(object, pad) {
  return String(pad).split('.').reduce((o, s) => (o === null || o === undefined ? undefined : o[s]), object);
}

function haal(pad) {
  return fetch(basis + pad, { headers: { 'X-Beheer-Sleutel': SLEUTEL } });
}

function legNeer({ gemeente, vastgoedtype, congestie = null, extra = {}, dossier = null }) {
  const id = opslag.nieuwId();
  opslag.maakAan(id, { vastgoedtype, gemeente, straat: 'Teststraat', huisnummer: '1', ...extra });
  opslag.werkBij(id, {
    status: opslag.STATUS.GEREED,
    titel: `${gemeente} 1`,
    modules: [{ sleutel: 'dak', naam: 'Dak', status: 'GEREED' }],
    congestie,
    ...(dossier ? { dossier } : {}),
  });
  return id;
}

before(async () => {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  /* DEZELFDE TWEE REGELS ALS api/server.js EN scripts/dev-server.mjs, en in
     dezelfde volgorde. De beheerrouter draagt zijn grendel zelf op
     `routes.use()`; de niveaurouter krijgt hem er los voor, want
     `app.use(pad, router)` neemt de middleware van een ANDERE router op dat
     pad niet over. Zonder de beheerrouter hier zou de nieuwe toets op de
     `elders`-verwijzingen 404 meten in plaats van de ontsluiting. */
  app.use('/api/intern/beheer', maakBeheerRoutes({ sleutel: SLEUTEL }));
  app.use('/api/intern/beheer', sleutelgrendel(SLEUTEL), maakNiveauRoutes({}));
  await new Promise((klaar) => {
    server = app.listen(0, '127.0.0.1', () => {
      basis = `http://127.0.0.1:${server.address().port}`;
      klaar();
    });
  });

  /* KLANT A: een dossier dat verder is dan de verstrekking, met een
     vastgelegde businesscase en een offerte-overdracht. De vorm van beide is
     overgenomen uit wat de routes zelf wegschrijven. */
  klantA = legNeer({
    gemeente: 'Arnhem',
    vastgoedtype: 'kantoorpand',
    congestie: { vorm: 'PER_RICHTING', beperkt_afname: true, beperkt_teruglevering: false },
    dossier: {
      ...nieuwDossier({ rapport_id: 'tijdelijk' }),
      gesprek: GESPREK.BUSINESSCASE_GEREED,
      gegevens: { jaarverbruik_kwh: 480000 },
      technische_review: { door: 'T. Echniek', akkoord: true, op: new Date().toISOString() },
      businesscase: { op: new Date().toISOString(), door: 'F. Inancieel', niveau: 3 },
      offerte_overdracht: { op: new Date().toISOString(), door: 'V. Erkoper', regels: 3 },
    },
  });
  klantB = legNeer({ gemeente: 'Rotterdam', vastgoedtype: 'bedrijfspand' });
  /* EEN SYNTHETISCHE RAPPORTAGE. `schoonAanvraag()` bewaart `synthetisch`, en
     §41 vraagt onderscheid tussen een openbaar signaal en een echte klantlead;
     een proefrij mag de commerciële telling niet opblazen. */
  synthetisch = legNeer({ gemeente: 'Arnhem', vastgoedtype: 'kantoorpand', extra: { synthetisch: true } });
});

after(async () => {
  await new Promise((klaar) => server.close(klaar));
  rmSync(WERKMAP, { recursive: true, force: true });
});

describe('het register van §41', () => {
  test('intern-niveaus.js draagt een register met de twaalf ingangen', () => {
    assert.ok(Array.isArray(internNiveaus.INGANGEN_41),
      'zonder register is er geen plek waar staat welke ingang waar wordt ontsloten');
    assert.equal(internNiveaus.INGANGEN_41.length, 12);
  });

  test('de twaalf zijn LETTERLIJK de bullets van §41 uit de opdracht', () => {
    const uitOpdracht = eisenUitOpdracht();
    assert.equal(uitOpdracht.length, 12, `§41 noemt ${uitOpdracht.length} ingangen`);
    assert.deepEqual(internNiveaus.INGANGEN_41.map((i) => i.eis), uitOpdracht);
  });

  test('elke ingang zegt of hij ontsloten is — als boolean, niet als afwezigheid', () => {
    for (const i of internNiveaus.INGANGEN_41) {
      assert.equal(typeof i.ontsloten, 'boolean', `'${i.eis}' draagt geen boolean \`ontsloten\``);
      assert.ok(['KLANTLEAD', 'OPENBAAR_SIGNAAL'].includes(i.zijde),
        `'${i.eis}' hoort te zeggen aan welke kant van §41 hij staat; nu: ${JSON.stringify(i.zijde)}`);
    }
  });

  /* ==========================================================================
     DEZE TWEE TOETSEN ZIJN OMGEDRAAID — 5 december 2026
     --------------------------------------------------------------------------
     Zij heetten "een NIET ontsloten ingang noemt de laag waar hij woont" en
     "de drie zonder interne route zijn de drie die in het gatenregister
     stonden", en de eerste zei het zelf: "zijn alle twaalf ontsloten, dan
     hoort deze toets te worden omgedraaid".

     DAT MOMENT IS ER. Hermeten op de draaiende opstelling zijn alle drie wél
     ontsloten, en twee secties hoger op hetzelfde scherm: bedrijventerreinen
     en initiatieven langs /onderdelen, collectieve kansen langs /kansen. Het
     register zei het tegendeel, en een verkoper die dat leest doet niets.

     WAT ER IN DE PLAATS KOMT IS GEEN ZWAKKERE TOETS MAAR EEN STERKERE. De
     oude vorm pinde DRIE NAMEN; die lijst veroudert zodra er een route
     bijkomt, en precies dat gebeurde. De nieuwe vorm pint geen namen maar
     meet de KOPPELING: elke `elders`-verwijzing wordt opgezocht op de
     draaiende routerset, en het veld dat zij noemt moet er werkelijk in
     staan. Een verwijzing naar een route die niet bestaat, of naar een veld
     dat uit het antwoord is verdwenen, maakt deze toets rood.
     ======================================================================== */
  test('een ingang die NIET ontsloten is, noemt de laag waar hij woont en waarom', () => {
    const niet = internNiveaus.INGANGEN_41.filter((i) => !i.ontsloten);
    /* NUL IS HIER EEN GELDIGE UITKOMST en geen reden om de toets uit te
       zetten: de lus loopt dan nul keer en de volgende toets doet het werk.
       Wie een ingang op `ontsloten: false` zet, moet hem wel verantwoorden. */
    for (const i of niet) {
      assert.ok(String(i.woont_in || '').length > 10, `'${i.eis}' noemt geen laag`);
      assert.ok(String(i.waarom || '').length > 10, `'${i.eis}' noemt geen reden`);
      assert.equal(i.elders, undefined,
        `'${i.eis}' heet NIET ontsloten maar noemt wel een route in \`elders\`; dat is tegenspraak`);
    }
  });

  test('elke ingang is ontsloten — en een die dat niet is, hoort hieronder te worden gemeten', () => {
    const niet = internNiveaus.INGANGEN_41.filter((i) => !i.ontsloten).map((i) => i.eis);
    assert.deepEqual(niet, [],
      `deze ingangen heten niet ontsloten: ${niet.join(', ')}. Klopt dat, dan is dat een BESLUIT `
      + 'en hoort de reden in het register te staan — en dan hoort dit getal hier te worden '
      + 'bijgewerkt in plaats van de bewering te laten staan.');
  });
});

describe('elke ontsloten ingang wijst naar iets dat BESTAAT', () => {
  let antwoord;
  before(async () => {
    const r = await haal('/api/intern/beheer/niveaus');
    assert.equal(r.status, 200);
    antwoord = await r.json();
  });

  test('het antwoord draagt het register ook zelf, zodat een scherm het kan lezen', () => {
    assert.equal(antwoord.commercieel?.ingangen?.length, 12);
  });

  test('elk pad in `in_dit_antwoord` levert een waarde op', () => {
    const raken = [];
    for (const i of internNiveaus.INGANGEN_41) {
      if (!i.ontsloten || !i.in_dit_antwoord) continue;
      const waarde = volg(antwoord, i.in_dit_antwoord);
      assert.notEqual(waarde, undefined,
        `'${i.eis}' wijst naar '${i.in_dit_antwoord}' en dat pad bestaat niet in het antwoord`);
      raken.push(i.eis);
    }
    /* VAL: een verwijzing die nul keer treft, meet niets. */
    assert.ok(raken.length >= 7,
      `slechts ${raken.length} ingangen wijzen naar een pad in dit antwoord; dan toetst deze meting bijna niets`);
  });

  test('een ingang die ELDERS wordt ontsloten noemt de route en niet een pad hier', () => {
    const elders = internNiveaus.INGANGEN_41.filter((i) => i.ontsloten && !i.in_dit_antwoord);
    for (const i of elders) {
      assert.match(String(i.elders || ''), /^GET \/api\/intern\//,
        `'${i.eis}' heet ontsloten maar noemt geen interne route`);
    }
    /* DE CONGESTIESTAND IS HET GEMETEN GEVAL: die bestond al in
       `api/rapport/beheer.js` · /overzicht. Een tweede aggregatie hier zou de
       zwakste van de twee worden. */
    assert.ok(elders.some((i) => i.eis === 'Congestiesignalen'),
      'Congestiesignalen hoort naar de bestaande aggregatie te wijzen en niet opnieuw te worden gebouwd');
  });

  /* ==========================================================================
     ELKE `elders`-VERWIJZING WORDT OPGEHAALD EN NAGELOPEN
     --------------------------------------------------------------------------
     DIT IS WAT ER ONTBRAK TOEN DRIE INGANGEN VEROUDERDEN. De oude toets las
     uitsluitend de VORM van het veld — begint het met `GET /api/intern/` — en
     niet of de route bestaat of het veld erin staat. Daardoor kon het register
     drie keer 'niet ontsloten' beweren terwijl de routes antwoordden, en kon
     een verwijzing naar een verdwenen veld blijven staan.

     DE ROUTERSET IS DIE VAN DE ECHTE APPLICATIE. Dit beschrijft dezelfde twee
     `app.use`-regels als `api/server.js` en `scripts/dev-server.mjs`, inclusief
     de losse `sleutelgrendel()` voor de niveaurouter — want
     `app.use(pad, router)` neemt de middleware van een ANDERE router op dat
     pad niet over, en dat gat is eerder gemeten en gedicht.
     ======================================================================== */
  test('elke `elders`-verwijzing bestaat werkelijk: de route antwoordt 200 en het veld staat erin', async () => {
    const elders = internNiveaus.INGANGEN_41.filter((i) => i.ontsloten && i.elders);
    assert.ok(elders.length >= 4,
      `er zijn ${elders.length} elders-verwijzingen; onder de vier meet deze toets te weinig`);

    const geraakt = [];
    for (const i of elders) {
      /* `GET /api/intern/beheer/onderdelen · bedrijventerreinen` splitst in een
         route en een VELDAANDUIDING. Die aanduiding is geen puntpad maar de
         naam waaronder het onderdeel in het antwoord staat; daarom wordt er op
         de SERIALISATIE gezocht en niet met `volg()`. Een onderdeel heet in
         `/onderdelen` `sleutel` en in `/kansen` is het een veldnaam, en die
         twee vormen door elkaar lezen zou een onzichtbare aanname zijn. */
      const [routedeel, velddeel] = String(i.elders).replace(/^GET /, '').split('·').map((s) => s.trim());
      const r = await haal(routedeel);
      assert.equal(r.status, 200,
        `'${i.eis}' wijst naar ${routedeel} en die route gaf ${r.status}`);
      const body = await r.json();
      assert.equal(body.ok, true, `${routedeel} antwoordde met ok !== true`);
      if (velddeel) {
        assert.ok(JSON.stringify(body).includes(`"${velddeel}"`),
          `'${i.eis}' wijst naar '${velddeel}' in ${routedeel}, en dat veld staat niet in het antwoord`);
        geraakt.push(`${i.eis} → ${routedeel} · ${velddeel}`);
      }
    }
    /* VAL: een lus die nul keer iets controleert, meet niets. */
    assert.ok(geraakt.length >= 4,
      `slechts ${geraakt.length} verwijzingen zijn werkelijk nagelopen: ${geraakt.join('; ')}`);
  });
});

describe('het onderscheid openbaar signaal / klantlead', () => {
  let antwoord;
  before(async () => { antwoord = await (await haal('/api/intern/beheer/niveaus')).json(); });

  test('de scheiding staat in het antwoord en telt de klantleads apart', () => {
    const s = antwoord.commercieel?.scheiding;
    assert.ok(s, 'zonder dit blok maakt het antwoord het onderscheid van §41 niet');
    assert.equal(s.klantleads.aantal, 2,
      `er liggen twee echte aanvragen en één synthetische; de telling geeft ${s.klantleads.aantal}`);
    assert.equal(s.synthetisch.aantal, 1);
  });

  test('de openbare kant zegt dat zij hier NIET wordt ontsloten, met de laag erbij', () => {
    const o = antwoord.commercieel?.scheiding?.openbare_signalen;
    assert.equal(o.ontsloten, false);
    assert.ok(String(o.woont_in || '').length > 10);
  });

  test('een synthetische rij telt NIET mee in de commerciële verdelingen', () => {
    /* DE KOPPELING, EN NIET DE OMGEVING: er staan drie rapportages in Arnhem
       en Rotterdam samen, waarvan één synthetisch. Zou de telling over alles
       gaan, dan stond Arnhem op 2 in plaats van 1. */
    const g = antwoord.commercieel.geografische_prioritering.per_gemeente;
    assert.equal(g.Arnhem, 1, `Arnhem staat op ${g.Arnhem}; de synthetische rij hoort er niet in te zitten`);
    assert.equal(g.Rotterdam, 1);
    assert.equal(antwoord.commercieel.geografische_prioritering.gaat_over, 2);
  });
});

describe('de vier verdelingen die er bij zijn gekomen', () => {
  let a;
  before(async () => { a = await (await haal('/api/intern/beheer/niveaus')).json(); });

  test('vastgoedtypen worden geteld, en een onbekend type valt niet weg', () => {
    assert.equal(a.commercieel.vastgoedtypen.per_type.kantoorpand, 1);
    assert.equal(a.commercieel.vastgoedtypen.per_type.bedrijfspand, 1);
  });

  test('businesscasestatus: één van de twee klantleads heeft er een', () => {
    assert.equal(a.commercieel.businesscasestatus.met_businesscase, 1);
    assert.equal(a.commercieel.businesscasestatus.zonder_businesscase, 1);
  });

  test('offertestatus: één overdracht gebouwd', () => {
    assert.equal(a.commercieel.offertestatus.met_overdracht, 1);
  });

  test('technische vervolgstappen: één dossier is technisch gereviewd', () => {
    assert.equal(a.commercieel.technische_vervolgstappen.technisch_gereviewd, 1);
    assert.equal(a.commercieel.technische_vervolgstappen.wacht_op_review, 1);
  });

  test('gegevensvolledigheid telt de dossiers die nog gegevens nodig hebben', () => {
    const v = a.commercieel.gegevensvolledigheid;
    assert.equal(typeof v.nog_gegevens_nodig, 'number');
    assert.equal(v.gaat_over, 2);
  });

  test('en elk van die vijf blokken zegt waarover het gaat', () => {
    for (const sleutel of [
      'geografische_prioritering', 'vastgoedtypen', 'businesscasestatus',
      'offertestatus', 'technische_vervolgstappen', 'gegevensvolledigheid',
    ]) {
      assert.equal(a.commercieel[sleutel].gaat_over, 2,
        `${sleutel} hoort te zeggen over hoeveel klantleads het gaat (een percentage zonder noemer is geen meting)`);
    }
  });
});

describe('de lege opstelling meet niet stil nul', () => {
  /* VAL: een toets die zijn OMGEVING vastpint in plaats van een koppeling. In
     een verse werkboom staan er geen rapportages; dan hoort dit blok LEEG te
     zijn met een noemer van nul, en niet te ontbreken. De verdeling wordt
     daarom ook rechtstreeks gemeten, los van wat er op deze machine op schijf
     staat: zonder rijen dit, met rijen dat. */
  test('zonder rijen: alles leeg, en `gaat_over` staat op 0', () => {
    const uit = internNiveaus.commercieleStaat([]);
    assert.deepEqual(uit.geografische_prioritering.per_gemeente, {});
    assert.equal(uit.geografische_prioritering.gaat_over, 0);
    assert.equal(uit.scheiding.klantleads.aantal, 0);
    assert.equal(uit.businesscasestatus.met_businesscase, 0);
  });

  test('met één klantlead zonder gemeente: een eigen bak en geen stille verdwijning', () => {
    const uit = internNiveaus.commercieleStaat([{
      rapport_id: 'x', gemeente: null, vastgoedtype: null, synthetisch: false,
      heeft_businesscase: false, heeft_overdracht: false, technisch_gereviewd: false,
      nog_nodig: 3, niveau: 1,
    }]);
    assert.equal(uit.geografische_prioritering.gaat_over, 1);
    assert.equal(uit.geografische_prioritering.zonder_gemeente, 1,
      'een rij zonder gemeente hoort te worden geteld; anders telt de verdeling minder rijen dan er zijn');
    assert.equal(uit.vastgoedtypen.zonder_type, 1);
    assert.equal(Object.keys(uit.geografische_prioritering.per_gemeente).length, 0);
  });

  test('een gemeentenaam die een objectsleutel van Object.prototype heet, telt gewoon mee', () => {
    /* VAL 4: `TABEL['constructor']` geeft op een gewoon objectliteral een
       FUNCTIE terug. Een teller die `(a[k] || 0) + 1` doet op zo'n naam, rekent
       met een functie. */
    const uit = internNiveaus.commercieleStaat([
      { rapport_id: 'a', gemeente: 'constructor', vastgoedtype: 'kantoorpand', synthetisch: false, nog_nodig: 0, niveau: 2 },
      { rapport_id: 'b', gemeente: 'constructor', vastgoedtype: 'kantoorpand', synthetisch: false, nog_nodig: 0, niveau: 2 },
    ]);
    assert.equal(uit.geografische_prioritering.per_gemeente.constructor, 2);
  });
});
