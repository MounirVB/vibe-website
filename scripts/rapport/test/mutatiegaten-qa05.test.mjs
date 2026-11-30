/* ============================================================================
   MUTATIEGATEN — QA-05 · de toetsen die de aangevulde mutaties vangen
   ----------------------------------------------------------------------------
   `scripts/mutatieproef.mjs` sloeg twee mutaties over met de reden dat zij de
   IMPORT breken in plaats van het GEDRAG. Een mutatie die een export omnoemt
   (`export function toets(` -> `export function toets_uit(`) laat elke
   importerende module omvallen; de bundel wordt rood, maar niet omdat de regel
   gedekt is — hij wordt rood omdat het bestand niet meer te laden is. Dat meet
   niets, en dat is terecht als `overslaan` gemerkt.

   Een mutatie die wél meet, verandert het GEDRAG binnen de functie. Twee
   daarvan zijn hier het onderwerp; zij staan uitgeschreven in
   `scripts/qa/mutatie-aanvullingen.mjs`.

     Q01  taalpoorten.mjs  — `if (vrijgewaard(...)) continue;` wordt `continue;`
          Elke treffer wordt dan vrijgewaard en GEEN enkele verboden
          gevolgtrekking wordt meer tegengehouden. Dat is acceptatiecriterium
          A1.5 in zijn geheel.

     Q02  financieel.mjs — `if (intern.includes(sleutel)) {` wordt `if (false) {`
          De tak die het PRIJSREGISTER volgt valt dan weg. De poort lijkt heel
          te blijven, want `VERDACHTE_VELDNAMEN` vangt dezelfde namen nog. Dat
          is precies het gat: op 30 november 2026 dragen alle zes interne
          posten een naam die ook die regex matcht (gemeten), dus geen enkele
          bestaande toets onderscheidt de twee takken. Een interne post die
          morgen `staffelbasis_a` heet, zou ongezien in een klantdocument
          komen.

   DE PRIJZEN IN DIT BESTAND ZIJN VERZONNEN en nergens anders geldig. Zij staan
   hier alleen om het REGISTER-mechanisme te kunnen aanroepen; er is geen enkele
   echte inkoopprijs, marge of staffel van Vibe Energy in dit bestand.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { controleerLek, internePosten } from '../financieel.mjs';
import { PRIJSSTATUS, PRIJSZICHTBAARHEID } from '../contracten.mjs';
import { toets } from '../taalpoorten.mjs';

/* ==========================================================================
   Q02 · de poort volgt het REGISTER, niet alleen de veldnaam
   ========================================================================== */

/* De naam is met opzet nietszeggend: hij bevat niet 'inkoop', niet 'kostprijs',
   niet 'brutomarge' en niet 'uurtarief_intern'. Komt deze naam toch door de
   poort, dan werkt alleen de naamregex en niet de registertak. */
const ONSCHULDIGE_NAAM = 'staffelbasis_a';

function synthetischRegister() {
  return {
    versie: 'qa05-verzonnen-register',
    groepen: {},
    posten: [
      {
        sleutel: ONSCHULDIGE_NAAM,
        omschrijving: 'VERZONNEN proefpost, uitsluitend voor deze toets',
        eenheid: 'euro', zichtbaarheid: PRIJSZICHTBAARHEID.INTERN,
        status: PRIJSSTATUS.SYNTHETISCH, versie: 'verzonnen-1',
        geldig_van: '2026-01-01', geldig_tot: null,
        waarde: 1, goedgekeurd_door: null,
      },
      {
        sleutel: 'publieke_proefpost',
        omschrijving: 'VERZONNEN publieke proefpost',
        eenheid: 'euro', zichtbaarheid: PRIJSZICHTBAARHEID.PUBLIEK,
        status: PRIJSSTATUS.SYNTHETISCH, versie: 'verzonnen-1',
        geldig_van: '2026-01-01', geldig_tot: null,
        waarde: 2, goedgekeurd_door: null,
      },
    ],
  };
}

describe('Q02 · controleerLek volgt het prijsregister en niet alleen de veldnaam', () => {
  test('een interne post met een onschuldige naam wordt gevonden als OBJECTSLEUTEL', () => {
    const reg = synthetischRegister();
    assert.deepEqual(internePosten(reg), [ONSCHULDIGE_NAAM],
      'de opzet van deze toets eist precies één interne post in het verzonnen register');

    const u = controleerLek({ modules: [{ prijzen: { [ONSCHULDIGE_NAAM]: 1 } }] }, { register: reg });
    assert.equal(u.ok, false, `'${ONSCHULDIGE_NAAM}' kwam door de poort`);
    const b = u.bevindingen.find((x) => x.code === 'INTERNE_POST');
    assert.ok(b, JSON.stringify(u.bevindingen));
    assert.equal(b.sleutel, ONSCHULDIGE_NAAM,
      'de bevinding noemt de postsleutel niet, dus zij komt niet uit de registertak');
    assert.equal(b.waar, `$.modules[0].prijzen.${ONSCHULDIGE_NAAM}`);
  });

  test('en ook als TEKST, want een naam in proza lekt even hard', () => {
    const u = controleerLek(
      { blokken: [{ tekst: `berekend uit ${ONSCHULDIGE_NAAM} maal het vermogen` }] },
      { register: synthetischRegister() },
    );
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.sleutel === ONSCHULDIGE_NAAM), JSON.stringify(u.bevindingen));
  });

  test('de twee takken zijn ONDERSCHEIDEN: een publieke post mag wel', () => {
    /* Zonder dit tweede been zou een poort die ALTIJD vuurt de eerste toets
       ook halen, en dan is er geen poort maar een muur. */
    const u = controleerLek({ modules: [{ prijzen: { publieke_proefpost: 2 } }] },
      { register: synthetischRegister() });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('de registertak staat NIET stil omdat de naamregex hem toevallig dekt', () => {
    /* GEMETEN, 30 november 2026: alle interne posten in het echte register
       dragen een naam die `VERDACHTE_VELDNAMEN` óók matcht. Daardoor bleef het
       wegvallen van de registertak onzichtbaar in elke bestaande toets. Deze
       toets bewijst dat de registertak zelfstandig werkt — met een naam die de
       regex met opzet niet kent. */
    const reg = synthetischRegister();
    const VERDACHT = /(^|_)(inkoop|inkoopprijs|inkoopkorting|kostprijs|brutomarge|nettomarge|winstmarge|kortingsruimte)(_|$)|(^|_)marge_(pct|procent|euro|bedrag)(_|$)|uurtarief_intern/i;
    assert.equal(VERDACHT.test(ONSCHULDIGE_NAAM), false,
      'de naam in deze toets wordt door de naamregex gedekt; dan meet zij de registertak niet');
    assert.equal(controleerLek({ x: { [ONSCHULDIGE_NAAM]: 1 } }, { register: reg }).ok, false);
  });
});

/* ==========================================================================
   Q01 · de vrijwaring vrijwaart NIET alles
   ========================================================================== */
describe('Q01 · een vrijwaring die altijd geldt, is geen taalpoort', () => {
  /* Vier zinnen, één per poort, elk zonder ontkenning in dezelfde zin. Wordt
     `vrijgewaard()` overgeslagen of altijd waar, dan blijft `toets()` op alle
     vier groen en is A1.5 in zijn geheel uitgeschakeld. */
  const MOET_FALEN = [
    ['T1', 'Dit pand heeft geen energielabel en dus een slecht label.'],
    ['T2', 'Uw aansluiting heeft dus geen transportcapaciteit.'],
    ['T3', 'Met 600 m2 dakoppervlak is dit dak uitstekend geschikt voor zonnepanelen.'],
    ['T4', 'Wij garanderen dat u de investering terugverdient.'],
  ];

  for (const [code, zin] of MOET_FALEN) {
    test(`${code} keurt de bewering af, ook zonder omringende tekst`, () => {
      const u = toets(zin);
      assert.equal(u.ok, false, `'${zin}' kwam door de taalpoorten`);
      assert.ok(u.bevindingen.some((b) => b.code === code),
        `verwacht ${code}, kreeg ${JSON.stringify(u.bevindingen.map((b) => b.code))}`);
    });
  }

  test('alle vier de poorten vuren samen op een tekst die ze alle vier schendt', () => {
    /* Eén aanroep die elk van de vier codes oplevert. Valt de vrijwaring weg
       of geldt zij altijd, dan verandert dit getal, en in beide richtingen is
       dat een bevinding. */
    const u = toets(MOET_FALEN.map(([, zin]) => zin).join(' '));
    const codes = [...new Set(u.bevindingen.map((b) => b.code))].sort();
    assert.deepEqual(codes, ['T1', 'T2', 'T3', 'T4'], JSON.stringify(u.bevindingen));
  });

  test('Q03 · en de WAARSCHUWING blijft door, anders is de poort een muur', () => {
    /* Het andere been: `if (false) continue;` zet de vrijwaring uit in plaats
       van hem altijd te laten gelden. Dan wordt de poort onbruikbaar streng en
       keurt hij de voorbehoudtekst af die de engine ZELF afdrukt — en een poort
       die altijd rood staat, wordt uitgezet.

       GEMETEN VAL IN DEZE TOETS ZELF. Hier stond eerst 'Dat het label hier
       ontbreekt, zegt niets over de hoogte ervan.' Die zin raakt GEEN ENKEL
       patroon, dus zij bewees niets over de vrijwaring: met de vrijwaring uit
       bleef zij even groen, en de mutatie overleefde. Een zin die de vrijwaring
       toetst, moet een patroon RAKEN en alleen door de ontkenning in dezelfde
       zin worden doorgelaten. */
    const zin = 'Dat het label hier ontbreekt, zegt niets over de hoogte ervan: '
      + 'een ontbrekend label is geen slecht label.';
    const u = toets(zin);
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));

    /* En het bewijs dat deze zin de poort werkelijk raakt: haal de ontkenning
       eruit en dezelfde woorden worden wél afgekeurd. Zonder dit tweede been
       zou een zin die niets raakt deze toets ook halen. */
    const zonderOntkenning = 'Dit pand heeft een ontbrekend label en daarmee een slecht label.';
    assert.equal(toets(zonderOntkenning).ok, false,
      'de zin zonder ontkenning raakt T1 niet, dus de eerste helft van deze toets bewijst niets');
  });
});
