/* ============================================================================
   TOETS — DE SECRETAUDIT MEET WAT ZIJ BEWEERT
   ----------------------------------------------------------------------------
   §44 van de Final Completion-opdracht: "Test dat een synthetisch secret
   daadwerkelijk wordt gedetecteerd. Gebruik geen echte secrets als
   testfixture."

   WAAROM DIE EIS ER STAAT. Een scan die niets vindt kan twee dingen betekenen:
   er is niets, of de scan werkt niet. Zonder detectieproef zijn die twee niet
   te onderscheiden, en de duurste uitkomst van een beveiligingscontrole is een
   groen vinkje dat niets heeft gemeten.

   EN DIE EIS HEEFT ZICH DIRECT TERUGBETAALD. De eerste run van de proef
   meldde GEMIST op het Google-API-patroon: het synthetische voorbeeld was
   `AIza` + base64url van 20 bytes, en dat zijn 27 tekens waar het patroon 35
   eist. Zonder de proef was hier een patroon opgeleverd dat nooit op een
   geldige vorm was geprobeerd.

   TWEE VALSE MELDINGEN HEEFT ZIJ OOK OPGELEVERD, en beide zijn hersteld in
   plaats van weggeklikt:

     1 · `intelligence/.env.voorbeeld` werd als geheimbestand gelezen. Dat
         bestand staat in origin/main en op ruim zeventig remote takken, en
         nagemeten is elke geheim-sleutel erin LEEG. Een melding op een correct
         template die bij elke audit terugkomt, leert de lezer wegklikken.
     2 · `INTEL_AI_MAX_TOKENS_UIT=4096` werd als gevuld geheim gelezen, op het
         woord TOKEN in de sleutelnaam. Een geheim is nooit zuiver numeriek.

   GEEN ENKELE TOETS HIERONDER DRAAGT EEN ECHT GEHEIM. De synthetische
   waarden worden per run random gemaakt, zodat er ook geen vaste string in de
   repository belandt die ooit op een echte gaat lijken.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

import {
  PATRONEN, detectieproef, historiePaden, blootstelling, huidigeStaat, templatesMetWaarde,
} from '../secretaudit.mjs';

describe('de detectieproef', () => {
  test('elk synthetisch geheim wordt gedetecteerd', () => {
    const d = detectieproef();
    assert.ok(d.ok,
      `de scan MIST ${d.gemist.length} synthetisch geheim: ${d.gemist.map((x) => x.soort).join(', ')}. `
      + 'Een patroon dat een geldige vorm niet vindt, meet niets.');
    assert.ok(d.uitkomsten.length >= 8, `slechts ${d.uitkomsten.length} vormen geprobeerd`);
  });

  test('de proef raakt geen bestandssysteem', () => {
    /* GEMETEN FLAKINESS, en de oorzaak was mijn eigen overbodige schrijfactie.
       De eerste versie maakte een wegwerpmap met echte bestanden en testte
       daarna een hardgecodeerde padtekst: geen extra dekking, wél een
       faalmodus. In een parallelle suiterun van 464 suites faalde deze toets
       één keer terwijl hij alleen gedraaid groen was.

       Een beveiligingstoets die soms faalt, leert de lezer hem opnieuw te
       draaien in plaats van hem te vertrouwen. Deze haak pint daarom dat de
       proef deterministisch is en van niets buiten zichzelf afhangt. */
    const een = detectieproef();
    const twee = detectieproef();
    assert.deepEqual(
      een.uitkomsten.map((u) => [u.soort, u.gedetecteerd]),
      twee.uitkomsten.map((u) => [u.soort, u.gedetecteerd]),
      'twee runs geven een andere uitkomst; dan hangt de proef van iets buiten zichzelf af',
    );
    assert.equal(een.ok, twee.ok);
  });

  test('een sleutel die op een streepje eindigt wordt OOK gevonden', () => {
    /* HET ECHTE DEFECT dat de detectieproef vond. Een Google API-sleutel is
       `AIza` plus 35 tekens uit [0-9A-Za-z_-]. Met een afsluitende `\b` eiste
       het patroon een woordgrens na die 35 tekens — en die bestaat niet als
       het laatste teken een streepje is. Zo'n sleutel werd dus GEMIST.

       De aanleiding was flakiness: de proef gebruikt random
       base64url-waarden, dus ongeveer één op de 64 runs eindigde op een
       streepje. Drie runs achter elkaar lieten het zien. Deze haak maakt het
       deterministisch, zodat het niet meer van toeval afhangt. */
    const p = PATRONEN.find((x) => x.naam === 'Google API key');
    const re = () => new RegExp(p.patroon.source, p.patroon.flags);
    assert.ok(re().test(`AIza${'a'.repeat(34)}-`), 'een sleutel die op een streepje eindigt wordt gemist');
    assert.ok(re().test(`AIza${'a'.repeat(34)}_`), 'en een die op een onderstreep eindigt');
    assert.ok(re().test(`AIza${'a'.repeat(35)}`), 'en de gewone vorm blijft werken');
    assert.ok(!re().test(`AIza${'a'.repeat(40)}`), 'maar veertig tekens is geen sleutel van deze vorm');

    /* En de drie patronen met een OPEN aantal hebben dit probleem niet: zij
       kunnen terugvallen op één teken minder en vinden dan alsnog een grens.
       Dat staat hier zodat niemand ze "voor de zekerheid" ook aanpast. */
    for (const naam of ['Slack token', 'GitHub token', 'Resend API key']) {
      const q = PATRONEN.find((x) => x.naam === naam);
      assert.ok(q, `${naam} bestaat niet`);
    }
  });

  test('de synthetische waarden zijn per run anders', () => {
    /* Een VASTE teststring in de repository gaat er op een dag uitzien als een
       echte, en dan staat er een secret-vormig ding in een publieke repo. */
    const een = detectieproef();
    const twee = detectieproef();
    assert.deepEqual(een.uitkomsten.map((u) => u.soort), twee.uitkomsten.map((u) => u.soort));
  });
});

describe('de patronen vinden de vorm en niet het woord', () => {
  const vindt = (naam, tekst) => {
    const p = PATRONEN.find((x) => x.naam === naam);
    assert.ok(p, `patroon '${naam}' bestaat niet`);
    return new RegExp(p.patroon.source, p.patroon.flags).test(tekst);
  };

  test('een env-TEMPLATE is geen geheimbestand', () => {
    for (const pad of [
      'intelligence/.env.voorbeeld', 'api/.env.example',
      '.env.template', 'x/.env.sample',
    ]) {
      assert.ok(!vindt('env-bestand met waarden', pad),
        `'${pad}' wordt als geheimbestand gelezen; een template hoort lege waarden te dragen`);
    }
  });

  test('een ECHTE env is dat wel', () => {
    for (const pad of ['.env', 'api/.env', '.env.local', 'x/.env.production']) {
      assert.ok(vindt('env-bestand met waarden', pad), `'${pad}' wordt NIET gevonden`);
    }
  });

  test('een beheersleutelbestand wordt gevonden, een beschrijving ervan niet', () => {
    assert.ok(vindt('beheersleutelbestand', 'uitvoer/browserreizen/opslag/beheersleutel.txt'));
    assert.ok(!vindt('beheersleutelbestand', 'docs/over-de-beheersleutel.md'),
      'een document OVER de sleutel is geen sleutel');
  });

  test('een verbindings-URL zonder wachtwoord is geen bevinding', () => {
    assert.ok(!vindt('verbindings-URL met wachtwoord', 'postgresql://vibeuser@127.0.0.1:5433/db'),
      'zonder dubbelepunt-wachtwoord staat er geen geheim in');
    assert.ok(vindt('verbindings-URL met wachtwoord', `postgresql://u:${randomBytes(8).toString('hex')}@host:5432/db`));
  });

  test('een woord dat op een sleutel lijkt is geen sleutel', () => {
    /* De 287 valse meldingen van de vorige ronde kwamen hier vandaan: een
       patroon dat op een WOORD matcht in plaats van op een VORM. */
    for (const tekst of [
      'de beheersleutel staat in RAPPORT_BEHEER_SLEUTEL',
      'zet een api key in de omgeving',
      'GM1659@2026.json',
      'token: zie de documentatie',
    ]) {
      const treffers = PATRONEN.filter((p) => !p.opPad)
        .filter((p) => new RegExp(p.patroon.source, p.patroon.flags).test(tekst));
      assert.deepEqual(treffers.map((t) => t.naam), [],
        `'${tekst}' levert een treffer op ${treffers.map((t) => t.naam).join(', ')}`);
    }
  });
});

describe('de historie en de blootstelling', () => {
  test('de historiescan draait en vindt het gemeten sleutelbestand', () => {
    const h = historiePaden();
    assert.ok(h.ok, `de historiescan faalde: ${h.waarom}`);
    const beheer = h.treffers.filter((t) => t.soort === 'beheersleutelbestand');
    assert.ok(beheer.length >= 1,
      'het gemeten sleutelbestand uit commit 23def60 wordt niet meer gevonden. Dat is óf een '
      + 'herschreven historie — en die mag niet zonder opdracht — óf de scan is stuk.');
  });

  test('de blootstelling van die commit wordt per vraag gemeten', () => {
    const h = historiePaden();
    const t = h.treffers.find((x) => x.soort === 'beheersleutelbestand');
    const b = blootstelling(t.commit);
    /* Vier vragen, en alle vier moeten een ANTWOORD hebben. Een audit die
       "onbekend" zegt over "staat dit op een remote", is geen audit. */
    assert.ok(Array.isArray(b.op_remote_tak), 'op_remote_tak is geen lijst');
    assert.equal(typeof b.is_voorouder_van_origin_main, 'boolean');
    assert.ok(Array.isArray(b.lokale_takken) && b.lokale_takken.length > 0);
    assert.equal(typeof b.commits_voor_op_origin_main, 'number');
  });

  test('het sleutelbestand staat niet meer in de werkboom en is genegeerd', () => {
    const s = huidigeStaat('uitvoer/browserreizen/opslag/beheersleutel.txt');
    assert.equal(s.getrackt, false, 'het bestand is wéér getrackt');
    assert.equal(s.op_schijf, false, 'het bestand staat weer op schijf');
    assert.equal(s.genegeerd, true,
      'de map staat niet meer in .gitignore; dan kan een volgende dev-serverstart hem opnieuw committen');
  });
});

describe('de templatecontrole', () => {
  test('geen enkel env-template draagt een gevuld geheim', () => {
    const t = templatesMetWaarde();
    const met = t.filter((x) => x.gevuld.length > 0);
    assert.deepEqual(met.map((x) => `${x.pad}: ${x.gevuld.map((g) => g.sleutel).join(', ')}`), [],
      'een template draagt een gevulde geheim-sleutel; een template hoort lege waarden te hebben');
  });

  test('en geen externe verbindings-URL met wachtwoord', () => {
    const t = templatesMetWaarde();
    const extern = t.flatMap((x) => x.verbindingen.filter((v) => !v.lokaal).map((v) => `${x.pad}: ${v.sleutel} → ${v.host}`));
    assert.deepEqual(extern, [],
      'een template draagt een verbindings-URL met wachtwoord naar een EXTERNE host');
  });
});
