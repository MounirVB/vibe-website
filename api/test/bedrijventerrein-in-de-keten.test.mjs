/* ============================================================================
   TOETS — HET BEDRIJVENTERREIN REIST DE HELE KETEN AF (§64, ACC-04)
   ----------------------------------------------------------------------------
   WAT ER WAS. §64 noemt de BEDRIJVENTERREINRAPPORTAGE als eigen reis in de
   browseracceptatie. Die reis was niet te lopen, om precies één reden: het
   aanvraagformulier kende geen veld om een terrein aan te duiden, en
   `valideer()` liet een meegestuurde `bedrijventerrein` STIL vallen. Wie vanaf
   /sectoren/bedrijventerreinen binnenkwam, kon alleen een GEMEENTE invullen;
   gemeten op een lead van 5 december 2026 stond er geen veld met die naam in.

   WAT DEZE TOETS BEWAAKT, en het zijn vier verschillende dingen in vier lagen:

   1 · `valideer()` neemt het veld aan — maar alleen bij het vastgoedtype waar
       het bij hoort, en de weigering is STIL en geen 422. Het veld is
       optioneel; wie het type wijzigt, hoort geen fout te krijgen voor een
       veld dat hij niet meer ziet.
   2 · HET IS GEEN LOCATIE. Een terreinnaam is geen adres en geen gemeente. Zou
       hij als locatie gelden, dan komt een aanvraag zonder enige plaats door
       de poort en gaat de keten op zoek naar een pand dat nergens staat.
   3 · `naarLead()` draagt het mee met herkomstklasse DOOR_GEBRUIKER_VERSTREKT
       en niet als vastgesteld feit — want het is ingetypt, niet gemeten — plus
       een eigen signaal, zodat een terreinaanvraag in een lijst te
       onderscheiden is van een gewone gemeenteaanvraag.
   4 · `schoonAanvraag()` bewaart het. Zonder die laatste laag staat het
       terrein wel in de lead en niet in de bewaarde aanvraag, en is een
       herbouw van het rapport een ANDERE aanvraag dan het origineel.

   WAT DEZE TOETS MET OPZET NIET DOET: zij pint geen veldAANTAL en geen
   positie in de lead. Een toets die "de lead draagt 22 velden" vastlegt, houdt
   de volgende verrijking tegen die zij moest bewaken.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { valideer } from '../rapport/aanvraag.js';
import { naarLead } from '../rapport/leadmapping.js';
import { schoonAanvraag } from '../rapport/opslag.js';
import { AANVRAAGVELDEN, HERKOMSTKLASSE, VASTGOEDTYPEN } from '../../scripts/rapport/contracten.mjs';

const TERREIN = 'Kleefse Waard';
const basis = {
  naam: 'Proef', email: 'terrein@vibeenergy.nl', gemeente: 'Arnhem',
};

/* ==========================================================================
   1 · DE AANVRAAGPOORT
   ========================================================================== */
describe('valideer() en het bedrijventerrein', () => {
  test('bij vastgoedtype bedrijventerrein komt het veld in de aanvraag', () => {
    const v = valideer({ ...basis, vastgoedtype: 'bedrijventerrein', bedrijventerrein: TERREIN });
    assert.equal(v.ok, true, v.fout);
    assert.equal(v.aanvraag.bedrijventerrein, TERREIN);
  });

  test('bij een ANDER vastgoedtype valt het veld weg, en STIL', () => {
    const v = valideer({ ...basis, vastgoedtype: 'bedrijfspand', bedrijventerrein: TERREIN });
    /* STIL en geen 422: het veld is optioneel. Een aanvrager die het type
       wijzigt, krijgt geen fout voor een veld dat hij niet meer ziet. */
    assert.equal(v.ok, true, v.fout);
    assert.equal(v.aanvraag.bedrijventerrein, undefined);
  });

  test('het terrein is GEEN locatie: zonder plaats blijft de aanvraag geweigerd', () => {
    /* Zou een terreinnaam als locatie gelden, dan komt een aanvraag zonder
       enig adres door de poort. Dit is de enige harde weigering in deze toets. */
    const v = valideer({
      naam: 'Proef', email: 'terrein2@vibeenergy.nl',
      vastgoedtype: 'bedrijventerrein', bedrijventerrein: TERREIN,
    });
    assert.equal(v.ok, false);
    assert.equal(v.veld, 'adres');
  });

  test('een lege of blanco terreinnaam levert geen leeg veld op', () => {
    for (const leeg of ['', '   ', null, undefined]) {
      const v = valideer({ ...basis, vastgoedtype: 'bedrijventerrein', bedrijventerrein: leeg });
      assert.equal(v.ok, true);
      assert.equal(v.aanvraag.bedrijventerrein, undefined, `'${leeg}' gaf een veld`);
    }
  });

  test('een overlange naam wordt afgekapt en niet geweigerd', () => {
    const lang = 'A'.repeat(500);
    const v = valideer({ ...basis, vastgoedtype: 'bedrijventerrein', bedrijventerrein: lang });
    assert.equal(v.ok, true);
    assert.ok(v.aanvraag.bedrijventerrein.length < lang.length,
      'de naam is niet afgekapt');
  });

  test('§64 · het veld dat deze keten draagt, staat ook in het AANVRAAGCONTRACT', () => {
    /* ══════════ DE VIJFDE LAAG, EN ZIJ ONTBRAK TOT 6 DECEMBER 2026 ═══════════
       De vier lagen hierboven waren groen terwijl `AANVRAAGVELDEN` dit veld
       niet kende. Dat is geen schoonheidsfout: de poort G2_CONTRACT van de
       vlag `bedrijventerreinrapportage` in data/seo/vlaggen.json legt de
       DATAVEREISTEN van een rapportagetype tegen juist die lijst, en die poort
       bleef daardoor falen terwijl het veld door vier schakels reisde. De vlag
       stond dus uit op een gebrek dat alleen in een lijst bestond.

       DE EIGENSCHAP EN NIET DE PLAATS. Er staat geen aantal velden en geen
       positie in de lijst — zie de kop van dit bestand. Wat hier wordt
       getoetst is de SLUITING tussen drie lagen die elk apart kunnen
       verschuiven: wat de route AANNEEMT, wat het contract VERKLAART, en wat
       het rapportagetype VRAAGT. De naam `bedrijventerrein` komt uit de route
       zelf, niet uit een lijstje hier: de toets leidt hem af uit de aanvraag
       die `valideer()` teruggeeft. Wordt het veld ooit anders gespeld, dan
       verschuift deze toets mee en blijft hij meten wat hij moet meten. */
    const v = valideer({ ...basis, vastgoedtype: 'bedrijventerrein', bedrijventerrein: TERREIN });
    assert.equal(v.ok, true, v.fout);
    const aangenomen = Object.keys(v.aanvraag).filter((k) => v.aanvraag[k] === TERREIN);
    assert.equal(aangenomen.length, 1,
      'de route neemt het terrein onder geen of onder meer dan één naam aan; dan toetst de regel '
      + 'hieronder niet wat de route werkelijk doet');
    assert.ok(AANVRAAGVELDEN.includes(aangenomen[0]),
      `de route neemt '${aangenomen[0]}' aan en bewaart het, maar AANVRAAGVELDEN in `
      + 'scripts/rapport/contracten.mjs verklaart dat veld niet. Dan draagt de implementatie een '
      + 'veld dat het contract niet kent, en elke poort die de datavereisten van een '
      + 'rapportagetype tegen dat contract legt — G2_CONTRACT in data/seo/vlaggen.json — faalt op '
      + 'een gebrek dat er niet is.');
  });

  test('het vastgoedtype bedrijventerrein is een GEBIED, en dit veld belooft niets anders', () => {
    /* DE GRENS VAN DE BELOFTE, als toets. De rapportage wordt opgemaakt over de
       GEMEENTE: `entiteit: 'gebied'`. Zou dit type ooit op `pand` worden gezet,
       dan zou het veld plots een rekenlaag suggereren die er niet is — en dan
       hoort dat een bewuste wijziging te zijn en geen stille. */
    assert.equal(VASTGOEDTYPEN.bedrijventerrein.entiteit, 'gebied');
  });
});

/* ==========================================================================
   2 · DE LEAD
   ========================================================================== */
describe('naarLead() en het bedrijventerrein', () => {
  const leadVoor = (aanvraag) => naarLead({
    rapport_id: 'proef-id', aanvraag, contact: { naam: 'Proef', email: basis.email },
    rapport: null, correlatie: 'proef',
  });

  test('het terrein staat in de lead, als DOOR_GEBRUIKER_VERSTREKT', () => {
    const lead = leadVoor({ vastgoedtype: 'bedrijventerrein', bedrijventerrein: TERREIN, gemeente: 'Arnhem' });
    const veld = lead.velden.bedrijventerrein;
    assert.ok(veld, 'de lead draagt geen veld bedrijventerrein');
    assert.equal(veld.waarde, TERREIN);
    /* NIET als vastgesteld feit. `gemeente` ernaast komt uit Bestuurlijke
       Gebieden en is er een; dit is wat iemand heeft ingetypt. Zou het als feit
       staan, dan ziet een verkoper een niet-geverifieerde naam voor een
       registerwaarde aan. */
    assert.equal(veld.herkomst, HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT);
    assert.notEqual(veld.herkomst, HERKOMSTKLASSE.VASTGESTELD_FEIT);
  });

  test('een benoemd terrein geeft een eigen signaal', () => {
    const lead = leadVoor({ vastgoedtype: 'bedrijventerrein', bedrijventerrein: TERREIN, gemeente: 'Arnhem' });
    assert.ok(lead.signalen.includes('bedrijventerrein_benoemd'),
      `signalen: ${lead.signalen.join(', ')}`);
  });

  test('zonder terrein is er geen veld en geen signaal', () => {
    const lead = leadVoor({ vastgoedtype: 'bedrijventerrein', gemeente: 'Arnhem' });
    /* GEEN WAARDE, en of dat `null` of weggelaten heet doet hier niet toe: het
       veld mag geen waarde dragen. Op `null` pinnen zou deze toets laten
       omvallen op de opruiming die lege velden uit de lead haalt — en die
       opruiming is precies wat hier goed gaat. */
    assert.ok(!lead.velden.bedrijventerrein,
      `de lead draagt een terrein dat niet is opgegeven: ${JSON.stringify(lead.velden.bedrijventerrein)}`);
    assert.equal(lead.signalen.includes('bedrijventerrein_benoemd'), false);
  });

  test('het signaal is een VASTSTELLING en geen gewicht', () => {
    /* CRM-04 verbiedt een verzonnen score. Het signaal mag dus een sleutel
       zijn en geen getal; een gewicht hoort een directiebesluit te zijn. */
    const lead = leadVoor({ vastgoedtype: 'bedrijventerrein', bedrijventerrein: TERREIN, gemeente: 'Arnhem' });
    for (const s of lead.signalen) assert.equal(typeof s, 'string');
  });
});

/* ==========================================================================
   3 · DE BEWAARDE AANVRAAG
   ========================================================================== */
describe('schoonAanvraag() bewaart het terrein', () => {
  test('het terrein blijft in de bewaarde aanvraag staan', () => {
    const uit = schoonAanvraag({
      vastgoedtype: 'bedrijventerrein', gemeente: 'Arnhem', bedrijventerrein: TERREIN,
    });
    assert.equal(uit.bedrijventerrein, TERREIN);
  });

  test('en een contactgegeven blijft er NIET in staan', () => {
    /* De tegenproef bij de regel hierboven: dit veld is toegevoegd omdat het
       een GEBIEDSAANDUIDING is. Zou de witte lijst daarmee zijn opengezet, dan
       zou een e-mailadres er ook door komen. */
    const uit = schoonAanvraag({
      vastgoedtype: 'bedrijventerrein', gemeente: 'Arnhem',
      bedrijventerrein: TERREIN, email: basis.email, naam: 'Proef',
    });
    assert.equal(uit.email, undefined);
    assert.equal(uit.naam, undefined);
  });
});

/* ==========================================================================
   4 · DE HELE KETEN IN ÉÉN DOORGANG
   --------------------------------------------------------------------------
   De vier lagen hierboven kunnen elk groen zijn terwijl de doorgang breekt:
   `valideer()` levert een object, `schoonAanvraag()` filtert het, en
   `naarLead()` leest het. Deze toets rijgt ze aan elkaar in de volgorde waarin
   api/rapport/index.js ze aanroept.
   ========================================================================== */
test('van POST-lichaam tot lead, langs de bewaarde aanvraag', () => {
  const v = valideer({ ...basis, vastgoedtype: 'bedrijventerrein', bedrijventerrein: TERREIN });
  assert.equal(v.ok, true, v.fout);
  const bewaard = schoonAanvraag(v.aanvraag);
  const lead = naarLead({
    rapport_id: 'keten-id', aanvraag: bewaard, contact: v.contact,
    rapport: null, correlatie: 'keten',
  });
  assert.equal(lead.velden.bedrijventerrein?.waarde, TERREIN);
  assert.ok(lead.signalen.includes('bedrijventerrein_benoemd'));
});
