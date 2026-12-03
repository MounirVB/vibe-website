/* ============================================================================
   TOETS — NIVEAU 2: DE GEGEVENSINZAMELING
   ----------------------------------------------------------------------------
   WAAROM DEZE LAAG BESTAAT, en het is de derde keer deze ronde dat dit patroon
   wordt gevonden: `kwalificatie.mjs` droeg `NIVEAU`, `NIVEAULABEL`,
   `NIVEAUVEREISTEN` en `beoordeelNiveau()` — getoetst, en met NUL afnemers
   buiten die eigen toets. Gemeten met een zoekopdracht over scripts/ en api/:
   geen enkele module, route of script riep `beoordeelNiveau()` aan.

   `niveaus.mjs` bouwt dat contract niet opnieuw; het vult de helft die
   ontbrak. Deze toets bewaakt vier eisen van §8, en elke eis is een regel die
   ergens fout kan gaan zonder dat iemand het ziet:

     1. VRAAG NIET OPNIEUW WAT ER AL STAAT. Een formulier dat vraagt wat het
        al weet, leest als "er is niet gekeken".
     2. EEN AANGELEVERD GEGEVEN IS NOOIT EEN VASTGESTELD FEIT. Alles draagt
        DOOR_GEBRUIKER_VERSTREKT; een document dat dat verschil weglaat,
        belooft een nauwkeurigheid die het niet heeft.
     3. ELK GEGEVEN NOEMT WAT HET ONTSLUIT. Een veld zonder gevolg wordt niet
        ingevuld.
     4. BUITEN DE BANDBREEDTE WORDT GEMARKEERD, NIET GEWEIGERD. Een logistiek
        centrum met 4 GWh bestaat; een rapportage die dat weigert is onbruikbaar
        voor precies de klant die het meeste waard is.

   DE MEETLAT STAAT IN DEZE TOETS EN NIET IN DE MODULE. De zeventien sleutels
   staan hieronder als literal; haalt de toets zijn verwachting uit GEGEVENS,
   dan meet hij niets.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  GEGEVENS, VORM, NIVEAU, valideer, vraaglijst, alBekendUit, stand, voortgang,
} from '../niveaus.mjs';
import { HERKOMSTKLASSE } from '../contracten.mjs';

/* ============================================================================
   DE ONAFHANKELIJKE MEETLAT
   ----------------------------------------------------------------------------
   §8 somt zeventien gegevens op. Deze lijst is een TWEEDE lezing van die
   opsomming en geen kopie van de module. Verandert de module met goede
   redenen, dan hoort deze lijst mee te veranderen — en dat is het moment
   waarop iemand nagaat of §8 nog gedekt is.
   ========================================================================== */
const VERWACHT = [
  'aansluiting', 'transportvermogen_kw', 'jaarverbruik_kwh', 'teruglevering_kwh',
  'kwartierdata', 'energiefacturen', 'bestaande_zonnepanelen', 'bestaande_batterij_kwh',
  'laadinfrastructuur', 'klimaatinstallaties', 'ems_aanwezig', 'elektrificatieplannen',
  'uitbreidingsplannen', 'wagenpark', 'processen', 'energieproblemen', 'noodstroombehoefte',
];

describe('de zeventien gegevens van §8', () => {
  test('alle zeventien staan erin, en niets anders', () => {
    assert.deepEqual(GEGEVENS.map((g) => g.sleutel).sort(), [...VERWACHT].sort(),
      'de gegevenslijst wijkt af van de opsomming in §8; werk beide bij en ga na of de opdracht nog gedekt is');
    assert.equal(GEGEVENS.length, 17);
  });

  test('elk gegeven noemt WAAROM het nodig is en WAT het ontsluit', () => {
    for (const g of GEGEVENS) {
      assert.ok(g.waarom && g.waarom.length > 25,
        `${g.sleutel}: 'waarom' is ${(g.waarom || '').length} tekens. Een veld zonder uitleg wordt niet ingevuld`);
      assert.ok(Array.isArray(g.ontsluit) && g.ontsluit.length > 0,
        `${g.sleutel} ontsluit niets; dan is het een veld zonder gevolg`);
    }
  });

  test('elke vorm heeft de gegevens die zijn validatie nodig heeft', () => {
    for (const g of GEGEVENS) {
      if (g.vorm === VORM.GETAL) {
        assert.ok(g.eenheid, `${g.sleutel} is een getal zonder eenheid`);
        assert.ok(Array.isArray(g.bandbreedte) && g.bandbreedte.length === 2,
          `${g.sleutel} is een getal zonder bandbreedte`);
        assert.ok(g.bandbreedte[0] < g.bandbreedte[1], `${g.sleutel}: de bandbreedte staat omgekeerd`);
      }
      if (g.vorm === VORM.KEUZE) assert.ok(g.keuzes?.length > 1, `${g.sleutel} is een keuze met ${g.keuzes?.length} opties`);
      if (g.vorm === VORM.BESTAND) {
        assert.ok(g.formaten?.length, `${g.sleutel} is een bestand zonder toegestane formaten`);
        assert.ok(g.max_mb > 0, `${g.sleutel} is een bestand zonder omvanggrens`);
      }
      if (g.vorm === VORM.LIJST) assert.ok(g.velden?.length, `${g.sleutel} is een lijst zonder velden`);
    }
  });
});

describe('vraag niet opnieuw wat er al staat', () => {
  test('een NEE op de kwalificatievraag maakt het gegeven BEKEND', () => {
    const v = alBekendUit({ kwalificatie: { heeft_zonnepanelen: false } });
    assert.ok(v.bekend.bestaande_zonnepanelen, 'een nee hoort het gegeven af te vinken');
    assert.equal(v.bekend.bestaande_zonnepanelen.waarde, 0);
    assert.equal(v.bekend.bestaande_zonnepanelen.herkomst, HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT);
  });

  test('een JA maakt het DEELS bekend en laat de vraag staan', () => {
    /* Dit is het onderscheid dat er het meeste toe doet: "ja er liggen
       panelen" is geen kWp. De vraag blijft, maar voorgevuld met wat wij al
       weten — anders vraagt het formulier iets wat de klant net heeft gezegd. */
    const v = alBekendUit({ kwalificatie: { heeft_zonnepanelen: true } });
    assert.ok(!v.bekend.bestaande_zonnepanelen, 'een ja is geen vermogen');
    assert.ok(v.deels_bekend.bestaande_zonnepanelen, 'de voorkennis hoort wel te worden meegenomen');

    const l = vraaglijst({ kwalificatie: { heeft_zonnepanelen: true } });
    const vraag = l.vragen.find((x) => x.sleutel === 'bestaande_zonnepanelen');
    assert.ok(vraag, 'de vraag hoort te blijven staan');
    assert.ok(vraag.voorgevuld_met, 'maar wel met de voorkennis erbij');
  });

  test('een BEKEND gegeven verdwijnt uit de vraaglijst', () => {
    const l = vraaglijst({ kwalificatie: { heeft_zonnepanelen: false } });
    assert.ok(!l.vragen.some((v) => v.sleutel === 'bestaande_zonnepanelen'),
      'een gegeven dat al bekend is, hoort niet opnieuw gevraagd te worden');
  });

  test('de GEBIEDSSTAND maakt de vraag naar de AANSLUITING niet overbodig — §11', () => {
    /* Dit is de grens van §11 in een formulier. Wij kennen de congestiestand
       van het GEBIED; dat is geen uitspraak over de aansluiting van dit pand.
       Zou de vraag verdwijnen omdat "wij de congestie al kennen", dan zou de
       rapportage een gebiedsgegeven als aansluitingsgegeven gebruiken. */
    const rapport = { modules: [{ sleutel: 'netbeheerder', status: 'GEREED', blokken: [] }] };
    const v = alBekendUit({ rapport });
    assert.ok(!v.bekend.aansluiting, 'de aansluiting is NOOIT bekend uit een gebiedsstand');
    assert.ok(v.deels_bekend.aansluiting);
    assert.match(v.deels_bekend.aansluiting.waarom, /GEBIED/,
      'de reden hoort te zeggen dat het om het gebied gaat en niet om de aansluiting');

    const l = vraaglijst({ rapport });
    assert.ok(l.vragen.some((x) => x.sleutel === 'aansluiting'), 'de vraag hoort te blijven staan');
  });

  test('een al aangeleverd gegeven wordt niet opnieuw gevraagd', () => {
    const l = vraaglijst({ aangeleverd: { jaarverbruik_kwh: { waarde: 480000 } } });
    assert.ok(!l.vragen.some((v) => v.sleutel === 'jaarverbruik_kwh'));
  });
});

describe('de validatie', () => {
  test('een getal binnen de bandbreedte komt door, met herkomst', () => {
    const v = valideer('jaarverbruik_kwh', 480000);
    assert.equal(v.ok, true);
    assert.equal(v.waarde, 480000);
    assert.equal(v.herkomst, HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
      'een aangeleverd getal is nooit een vastgesteld feit');
    assert.ok(!v.markering);
  });

  test('een komma en een punt worden beide gelezen', () => {
    /* Een Nederlands formulier krijgt '1.250,5' en '1250.5'; beide bedoelen
       hetzelfde. Een validatie die op de vorm struikelt, weigert een correcte
       invoer. */
    assert.equal(valideer('transportvermogen_kw', '250,5').waarde, 250.5);
    assert.equal(valideer('transportvermogen_kw', ' 250 ').waarde, 250);
  });

  test('buiten de bandbreedte wordt GEMARKEERD en niet geweigerd', () => {
    const v = valideer('jaarverbruik_kwh', 99000000);
    assert.equal(v.ok, true, 'een groot verbruik bestaat; weigeren maakt de rapportage onbruikbaar voor de grootste klant');
    assert.equal(v.buiten_bandbreedte, true);
    assert.match(v.markering, /buiten de gebruikelijke bandbreedte/);
    assert.match(v.markering, /Wij rekenen ermee/, 'de markering hoort te zeggen dat er WEL mee gerekend wordt');
  });

  test('een negatief getal is wel een fout', () => {
    assert.equal(valideer('jaarverbruik_kwh', -1).ok, false);
  });

  test('een leeg gegeven is geen fout maar de huidige stand', () => {
    for (const leeg of [null, undefined, '']) {
      const v = valideer('jaarverbruik_kwh', leeg);
      assert.equal(v.ok, true);
      assert.equal(v.leeg, true);
    }
  });

  test('een onbekende sleutel is een fout en geen stille verwijdering', () => {
    /* Gemeten tijdens de bouw: een eerste versie van de businesscase gaf de
       gemeten piek mee als `gemeten_piek_kw`, en die weigering was JUIST — een
       piek is wat WIJ uit het bestand lezen en niet wat de klant aanlevert.
       Stil negeren zou het verschil hebben laten verdwijnen. */
    const v = valideer('gemeten_piek_kw', 310);
    assert.equal(v.ok, false);
    assert.match(v.waarom, /geen bekend gegeven van niveau 2/);
  });

  test('een upload wordt op naam, formaat en omvang getoetst', () => {
    assert.equal(valideer('kwartierdata', { naam: 'k.csv', bytes: 1000 }).ok, true);
    assert.equal(valideer('kwartierdata', { naam: 'k.exe', bytes: 1000 }).ok, false);
    assert.equal(valideer('kwartierdata', { naam: 'k.csv', bytes: 40 * 1024 * 1024 }).ok, false);
    assert.equal(valideer('kwartierdata', { bytes: 1000 }).ok, false, 'zonder naam');
  });

  test('een padscheider in een bestandsnaam wordt geweigerd', () => {
    for (const naam of ['../../etc/passwd.csv', 'map/k.csv', 'map\\\\k.csv']) {
      const v = valideer('kwartierdata', { naam, bytes: 1000 });
      assert.equal(v.ok, false, `'${naam}' hoort geweigerd te worden`);
      assert.match(v.waarom, /padscheider|stuurteken|formaat/);
    }
  });

  test('een deeljaar kwartierdata wordt gemarkeerd en niet geweigerd', () => {
    const vol = valideer('kwartierdata', { naam: 'k.csv', bytes: 1000, regels: 35040 });
    assert.ok(!vol.deeljaar, '35.040 regels is een volledig jaar kwartierwaarden');
    const uur = valideer('kwartierdata', { naam: 'k.csv', bytes: 1000, regels: 8760 });
    assert.ok(!uur.deeljaar, '8.760 regels is een volledig jaar uurwaarden');
    const deel = valideer('kwartierdata', { naam: 'k.csv', bytes: 1000, regels: 2976 });
    assert.equal(deel.ok, true);
    assert.equal(deel.deeljaar, true);
    assert.match(deel.markering, /geen volledig jaar/);
  });

  test('een lijst met een onbekend veld is een fout', () => {
    assert.equal(valideer('wagenpark', [{ soort: 'bestelbus', aantal: 4, elektrisch_in_jaar: 2028 }]).ok, true);
    const v = valideer('wagenpark', [{ soort: 'bestelbus', kenteken: 'XX-00-XX' }]);
    assert.equal(v.ok, false, 'een kenteken is een persoonsgegeven en staat niet in het contract');
    assert.match(v.waarom, /onbekend veld/);
  });
});

describe('de stand en de voortgang', () => {
  test('zonder gegevens is het hoogste niveau 1, met een lijst gevolgen', () => {
    const s = stand({ aangeleverd: {} });
    assert.equal(s.hoogste_niveau, NIVEAU.EERSTE_ANALYSE);
    assert.ok(s.nog_nodig.length > 0);
    assert.ok(s.ontsluit_nog.length > 0,
      'wat er nog te halen valt, hoort als GEVOLG te staan en niet als lijst lege velden');
  });

  test('met de vijf kerngegevens is niveau 2 haalbaar', () => {
    const s = stand({
      aangeleverd: {
        aansluiting: '3x80A', transportvermogen_kw: 250, jaarverbruik_kwh: 480000,
        energiefacturen: { naam: 'n.pdf', bytes: 2000 },
        kwartierdata: { naam: 'k.csv', bytes: 2000, regels: 35040 },
      },
      kwalificatie: { heeft_zonnepanelen: false },
    });
    assert.equal(s.hoogste_niveau, NIVEAU.VERDIEPING);
    assert.deepEqual([...s.vervulde_vereisten].sort(),
      ['bestaande_opwek', 'installaties', 'jaarnota', 'kwartierdata', 'transportvermogen']);
  });

  test('een ongeldig gegeven blokkeert niet de hele stand', () => {
    /* Eén fout veld mag niet de rest ongeldig maken: dan kan een klant een
       formulier met twaalf goede antwoorden niet opslaan omdat er één tikfout
       in staat. */
    const s = stand({ aangeleverd: { jaarverbruik_kwh: 480000, transportvermogen_kw: 'tweehonderd' } });
    assert.equal(s.fouten.length, 1);
    assert.ok(s.geldig.jaarverbruik_kwh, 'het goede gegeven hoort bewaard te blijven');
  });

  test('de voortgang noemt zijn noemer', () => {
    const v = voortgang(stand({ aangeleverd: {} }));
    assert.ok(v.van > 0);
    assert.match(v.tekst, /van de \d+ gegevens/,
      'een percentage zonder noemer is precies het soort cijfer waar dit project zich van onderscheidt');
  });

  test('de vereiste vragen staan vóór de aanvullende', () => {
    const l = vraaglijst({ doelniveau: NIVEAU.VERDIEPING });
    const eersteAanvullend = l.vragen.findIndex((v) => v.noodzaak === 'AANVULLEND');
    const laatsteVereist = l.vragen.map((v) => v.noodzaak).lastIndexOf('VEREIST');
    if (eersteAanvullend !== -1 && laatsteVereist !== -1) {
      assert.ok(laatsteVereist < eersteAanvullend,
        'een formulier waarin alles even belangrijk lijkt, wordt half ingevuld op de verkeerde helft');
    }
  });
});
