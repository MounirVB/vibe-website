/* ============================================================================
   DE OPVOLGRONDE — DE AANJAGER DIE ER NIET WAS (G-d9b84a50)
   ----------------------------------------------------------------------------
   GEMETEN OP 5 DECEMBER 2026: `werkAf()` en `maakOpvolgwachtrij()` hebben
   buiten api/rapport/opvolging.js en zijn eigen toets NUL aanroepers. De negen
   opvolgacties van §12 gaan dus alleen af wanneer een beheerder ze per dossier
   met de hand aanzet, en actie 5 — met een wachttijd van vijf dagen — gaat
   daarom nooit af.

   WAT DEZE TOETS MEET, en elk punt is een eigenschap en geen aantal:

     · de ronde loopt LANGS de dossiers en roept de bestaande motor aan;
     · zij legt de leadfasen vast in de PRODUCTIESTAND, waar geen e-mailadres
       meer bestaat omdat `schoonAanvraag()` het eruit haalt;
     · zij is IDEMPOTENT: een tweede ronde stuurt niets opnieuw;
     · zij maakt geen dossier op schijf wanneer er niets is afgegaan;
     · een DROOGLOOP voert niets uit en bewaart niets;
     · zonder adapters WEIGERT zij in plaats van per dossier een mislukking te
       boeken en de aanleiding op te gebruiken;
     · zij ruimt de mailbacklog op via het afleverboek van de adapter.

   NIETS GAAT NAAR BUITEN. De opstelling gebruikt `maakGeisoleerdeOmgeving()`,
   waarvan de verzendweg GOOIT en zijn aanroepen optelt; `naarBuiten()` hoort
   nul te blijven. Nul is het bewijs, 'testmodus' is de verwachting.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/* DE OPSLAGWORTEL MOET VÓÓR DE IMPORT VAN opslag.js STAAN: `WORTEL` is daar een
   constante die bij het laden van de module wordt vastgelegd. Een toets die
   hem daarna zet, schrijft in de echte opslag van deze machine. */
const WORTEL = mkdtempSync(join(tmpdir(), 'vibe-opvolgronde-'));
process.env.RAPPORT_OPSLAG = WORTEL;

const opslag = await import('../rapport/opslag.js');
const { opvolgronde, RONDEGRENZEN, OPVOLGBARE_STATUS } = await import('../rapport/opvolgronde.js');
const { maakGeisoleerdeOmgeving } = await import('../rapport/opvolging.js');
const { nieuwDossier } = await import('../rapport/niveaus.js');
const { LEADSTATUS } = await import('../../scripts/rapport/contracten.mjs');

const AANVRAAG = {
  vastgoedtype: 'bedrijfspand',
  rol: 'eigenaar',
  straat: 'Teststraat',
  huisnummer: '1',
  postcode: '1234 AB',
  plaats: 'Teststad',
  /* HET E-MAILADRES GAAT MEE IN DE AANVRAAG EN HOORT ER NIET IN TE BELANDEN:
     `schoonAanvraag()` haalt hem eruit. Dat is precies de productiestand die
     deze toets wil meten, dus staat hij hier met opzet. Onder `.invalid`, door
     RFC 2606 gereserveerd. */
  email: 'aanvrager@voorbeeld.invalid',
  naam: 'A. Aanvrager',
};

/** Een GEREDE rapportage met een afleverfeit, zoals de keten haar achterlaat. */
function maakGereed(nu, { geleverd = true } = {}) {
  const id = opslag.nieuwId();
  opslag.maakAan(id, AANVRAAG, { nu });
  opslag.werkBij(id, {
    status: 'GEREED',
    titel: 'Teststraat 1, Teststad',
    geleverd: geleverd ? new Date(nu).toISOString() : null,
  });
  return id;
}

const T0 = Date.parse('2026-12-05T10:00:00.000Z');

after(() => {
  rmSync(WORTEL, { recursive: true, force: true });
  delete process.env.RAPPORT_OPSLAG;
});

describe('de opslag draagt geen e-mailadres — de productiestand', () => {
  test('schoonAanvraag() heeft het adres en de naam eruit gehaald', () => {
    const id = maakGereed(T0);
    const meta = opslag.lees(id);
    assert.equal(meta.aanvraag.email, undefined,
      'de bewaarde aanvraag draagt een e-mailadres; dan meet deze toets niet de productiestand');
    assert.equal(meta.aanvraag.naam, undefined);
    assert.ok(meta.geleverd, 'het afleverfeit staat niet in de meta');
  });
});

describe('de ronde legt de leadfasen vast zonder dat er een adres is', () => {
  let omgeving;
  let id;

  before(async () => {
    omgeving = maakGeisoleerdeOmgeving();
    id = maakGereed(T0);
    /* DE LEAD MOET BESTAAN, anders weigert `voerUit()` met `onbekende lead` —
       en dat is de andere helft van dezelfde reparatie. */
    await omgeving.crm.registreer({
      rapport_id: id,
      soort: 'netcongestie',
      titel: 'Teststraat 1',
      velden: { adres: { waarde: 'Teststraat 1', herkomst: 'VASTGESTELD_FEIT' } },
    });
  });

  test('één ronde zet de lead op de geleverde fase', async () => {
    const voor = omgeving.crm.status(id);
    assert.equal(voor, LEADSTATUS[0], `de lead begint op ${voor} in plaats van op fase 0`);

    const u = await opvolgronde({ adapters: omgeving.adapters, nu: T0, opslag, basis: { bestemming: omgeving.bestemming } });
    assert.equal(u.ok, true, u.waarom);
    assert.ok(u.dossiers.geraakt >= 1, `er is geen enkel dossier geraakt: ${JSON.stringify(u.dossiers)}`);

    assert.equal(omgeving.crm.status(id), LEADSTATUS[2],
      `de lead staat op ${omgeving.crm.status(id)} en niet op ${LEADSTATUS[2]}. Zonder deze stap zijn `
      + 'de fasen van de acties 2, 6 en 8 onbereikbaar.');
    assert.equal(omgeving.naarBuiten(), 0, 'de isolatie is doorbroken');
  });

  test('het dossier staat daarna op schijf, met het grootboek erin', () => {
    const meta = opslag.lees(id);
    assert.ok(meta.dossier, 'het dossier is niet bewaard; de volgende ronde begint dan opnieuw');
    assert.ok(Array.isArray(meta.dossier.opvolging) && meta.dossier.opvolging.length > 0,
      'het grootboek staat niet in de opslag; dan is de idempotentiegrendel bij de volgende ronde leeg');
  });

  test('een tweede ronde stuurt niets opnieuw', async () => {
    const voor = omgeving.mail.verzonden.length;
    const u = await opvolgronde({ adapters: omgeving.adapters, nu: T0, opslag, basis: { bestemming: omgeving.bestemming } });
    assert.equal(u.ok, true);
    assert.equal(omgeving.mail.verzonden.length, voor,
      'de tweede ronde heeft opnieuw een bericht aangeboden; dan krijgt een klant dezelfde mail twee keer');
    const nogOpen = u.regels.find((r) => r.rapport_id === id)?.afgegaan ?? [];
    assert.deepEqual(nogOpen, [], `er ging opnieuw iets af: ${JSON.stringify(nogOpen)}`);
  });
});

describe('de ronde maakt geen dossier aan zonder reden', () => {
  test('een rapportage waarvoor niets afgaat, krijgt geen grootboek op schijf', async () => {
    /* ======================================================================
       DRIE BEZWAREN TEGELIJK, EN DAT IS WAT DEZE HAAK NODIG HEEFT
       ----------------------------------------------------------------------
       `bewaard: false` is alleen te meten op een dossier waarvoor WERKELIJK
       niets afgaat, en dat vraagt drie dingen tegelijk — gemeten in de eerste
       versie van deze toets, die omviel omdat zij maar één bezwaar had:

         · geen levering  → actie 1 (RAPPORTAGE_VERSTREKKING) blokkeert;
         · geen adres en geen bestemming → actie 3 (UITNODIGING_GEGEVENS) ook;
         · al toegewezen   → actie 4 (INTERNE_LEADTOEWIJZING) ook, en die gaat
           anders ALTIJD af omdat haar bestemming intern is en niet de
           aanvrager.

       Dat laatste is zelf een meetwaarde: de interne leadtoewijzing is de enige
       actie die in de productiestand zonder contact gewoon doorgaat.
       ====================================================================== */
    const omgeving = maakGeisoleerdeOmgeving();
    const id = maakGereed(T0, { geleverd: false });
    opslag.werkBij(id, { dossier: { ...nieuwDossier({ rapport_id: id, nu: T0 }), toegewezen_aan: 'Vibe · opvolgdesk' } });

    const u = await opvolgronde({ adapters: omgeving.adapters, nu: T0, opslag });
    assert.equal(u.ok, true);
    const regel = u.regels.find((r) => r.rapport_id === id);
    assert.ok(regel, 'deze rapportage komt in geen enkele regel voor; dan is zij onzichtbaar');
    assert.equal(regel.bewaard, false, JSON.stringify(regel));
    const na = opslag.lees(id).dossier;
    assert.ok(!Array.isArray(na.opvolging) || na.opvolging.length === 0,
      `er is een boeking vastgelegd terwijl er niets afging: ${JSON.stringify(na.opvolging)}`);
    assert.equal(omgeving.mail.verzonden.length, 0, 'er is een bericht aangeboden');
  });

  test('in de PRODUCTIESTAND gaat de interne toewijzing door en de klantmail niet', async () => {
    /* DE STAND ZONDER `bestemming` EN ZONDER `contact` is wat de route
       werkelijk heeft: `schoonAanvraag()` heeft het adres weggehaald. Deze haak
       legt vast wat daar nog wél kan, zodat niemand later denkt dat de ronde in
       productie niets doet of dat zij klantmail stuurt zonder adres. */
    const omgeving = maakGeisoleerdeOmgeving();
    const id = maakGereed(T0, { geleverd: false });
    const u = await opvolgronde({ adapters: omgeving.adapters, nu: T0, opslag });
    const regel = u.regels.find((r) => r.rapport_id === id);
    assert.deepEqual(regel.afgegaan, ['INTERNE_LEADTOEWIJZING'],
      `afgegaan was ${JSON.stringify(regel.afgegaan)}`);
    const klantmail = regel.geweigerd.find((g) => g.actie === 'UITNODIGING_GEGEVENS');
    assert.ok(klantmail === undefined || /e-mailadres/.test(String(klantmail.waarom)),
      `de klantmail is om een andere reden niet afgegaan: ${JSON.stringify(klantmail)}`);
    /* HET INTERNE BERICHT GING NAAR EEN GERESERVEERD DOMEIN en niet naar buiten. */
    assert.equal(omgeving.naarBuiten(), 0);
  });
});

describe('droogloop voert niets uit — §24', () => {
  test('zij plant, bewaart niets en biedt niets aan', async () => {
    const omgeving = maakGeisoleerdeOmgeving();
    const id = maakGereed(T0);
    await omgeving.crm.registreer({
      rapport_id: id, soort: 'netcongestie', titel: 'T',
      velden: { adres: { waarde: 'Teststraat 1', herkomst: 'VASTGESTELD_FEIT' } },
    });

    const u = await opvolgronde({
      adapters: omgeving.adapters, droogloop: true, nu: T0, opslag,
      basis: { bestemming: omgeving.bestemming },
    });
    assert.equal(u.droogloop, true);
    const regel = u.regels.find((r) => r.rapport_id === id);
    assert.ok(Array.isArray(regel.zou_afgaan), 'een droogloop zegt niet wat er zou afgaan');
    assert.ok(regel.zou_afgaan.length > 0,
      'de droogloop meldt niets dat zou afgaan terwijl de uitvoerende ronde wél iets doet');
    assert.equal(regel.afgegaan, undefined, 'een droogloop meldt een afgegane actie');
    assert.equal(opslag.lees(id).dossier, undefined, 'een droogloop heeft een dossier bewaard');
    assert.equal(omgeving.mail.verzonden.length, 0, 'een droogloop heeft een bericht aangeboden');
    assert.equal(u.herkansingen, null, 'een droogloop heeft de mailbacklog aangeraakt');
    assert.equal(omgeving.naarBuiten(), 0);
  });

  test('een droogloop mag zonder adapters, een uitvoerende ronde niet', async () => {
    const zonder = await opvolgronde({ adapters: null, nu: T0, opslag });
    assert.equal(zonder.ok, false);
    assert.match(zonder.waarom, /aanleiding/,
      'de weigering legt niet uit waarom een ronde zonder adapters schadelijk is');
    assert.equal(zonder.dossiers.bekeken, 0, 'er is alsnog langs de dossiers gelopen');

    const droog = await opvolgronde({ adapters: null, droogloop: true, nu: T0, opslag });
    assert.equal(droog.ok, true, droog.waarom);
  });
});

describe('de ronde zegt wat zij is en wat zij niet weet', () => {
  test('de adapterstand reist mee, zodat een groene ronde niet als verstuurd leest', async () => {
    const omgeving = maakGeisoleerdeOmgeving();
    const u = await opvolgronde({ adapters: omgeving.adapters, nu: T0, opslag, basis: { bestemming: omgeving.bestemming } });
    assert.equal(u.adapterstand.mail.verzendt, false,
      'een testadapter meldt dat zij verstuurt; dan leest een groene ronde als verzonden post');
    assert.equal(u.adapterstand.crm.verzendt, false);

    const geen = await opvolgronde({ adapters: null, droogloop: true, nu: T0, opslag });
    assert.equal(geen.adapterstand.mail.verzendt, null,
      'een afwezige adapter leest als "verstuurt niet" in plaats van als NIET GEMETEN');
  });

  test('de grens per ronde is begrensd en laat werk niet verdwijnen', async () => {
    const omgeving = maakGeisoleerdeOmgeving();
    const u = await opvolgronde({
      adapters: omgeving.adapters, nu: T0, opslag, limiet: 1,
      basis: { bestemming: omgeving.bestemming },
    });
    assert.equal(u.dossiers.grens, 1);
    assert.equal(u.dossiers.bekeken, 1);
    assert.ok(u.dossiers.resterend > 0,
      'er staat geen resterend werk terwijl de grens op 1 stond en er meer rapportages zijn');
    assert.ok(Number.isFinite(RONDEGRENZEN.dossiers) && RONDEGRENZEN.dossiers > 0);
    assert.ok(OPVOLGBARE_STATUS.includes('GEREED'));
  });

  test('er is een PRODUCTIE-aanroeper, en niet alleen deze toets', async () => {
    /* ======================================================================
       DIT IS DE KERN VAN G-d9b84a50 EN NIET EEN STIJLCONTROLE. Het gat was
       niet dat er geen sweep bestond, maar dat niets hem aanriep: `werkAf()`
       had buiten zijn eigen bestand alleen een TOETS als aanroeper, en een
       functie met alleen een toets als aanroeper doet in productie niets.

       GEMETEN OP DE CODE EN NIET OP DE TEKST. `zonderCommentaar()` haalt de
       toelichting eruit, want een poort die zijn eigen beschrijving leest,
       meet niets — en de registratie hieronder draagt een lange toelichting
       waarin het woord `opvolgronde` vaak valt.

       GEEN `zonderTekenreeksen()` HIER: het importpad is zelf een tekenreeks,
       en de AANROEP is dat niet. Er wordt daarom op de aanroep gezocht en niet
       op het pad.

       EN GEEN REGELNUMMER EN GEEN AANTAL. Wie de registratie verplaatst of een
       tweede aanroeper toevoegt, mag deze haak niet omvallen.
       ====================================================================== */
    const { readFileSync } = await import('node:fs');
    const { zonderCommentaar } = await import('../../scripts/qa/statisch.mjs');
    const bron = zonderCommentaar(readFileSync(new URL('../rapport/index.js', import.meta.url), 'utf8'));
    assert.match(bron, /opvolgronde\s*\(/,
      'api/rapport/index.js roept opvolgronde() niet aan. Dan heeft de sweep nul '
      + 'productie-aanroepers en gaat actie 5 (wachttijd vijf dagen) nooit af.');
    assert.match(bron, /setInterval/,
      'er is geen klok die de ronde aanzet; een aanroep op een route is geen aanjager');
  });

  test('zij ruimt de mailbacklog op via het afleverboek van de adapter', async () => {
    const omgeving = maakGeisoleerdeOmgeving();
    const u = await opvolgronde({ adapters: omgeving.adapters, nu: T0, opslag, basis: { bestemming: omgeving.bestemming } });
    assert.ok(u.herkansingen, 'de ronde heeft de mailbacklog niet aangeraakt');
    assert.equal(typeof u.herkansingen.bekeken, 'number');
    assert.equal(typeof u.herkansingen.resterend, 'number',
      'de uitkomst zegt niet wat er na de ronde nog open staat');
  });
});
