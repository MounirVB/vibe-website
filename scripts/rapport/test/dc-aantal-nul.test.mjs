/* ============================================================================
   BEVINDING 11/B2 — EEN DC-LAADSTATION MET `aantal: 0` IS GEEN STATION
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAND BESTAAT, en het is niet omdat de suite groter moest.

   `scripts/qa/reviewrol.mjs` legt sinds 5 december 2026 elke kritieke
   bevinding uit `uitvoer/reviews-ronde3/` tegen het herstelregister
   `scripts/qa/kritieke-bevindingen.json`, en controleert daarbij of de toets
   die een reparatie vasthoudt werkelijk BESTAAT. Van de dertig kritieke
   bevindingen kwam er één uit als `HERSTELD_ZONDER_BEWIJS`:

     gebied 11 · B2 — een DC-laadstation met `aantal: 0` levert een volledige
                      investering én subsidie

   GEMETEN op diezelfde dag, repobreed over elk `*.test.mjs`: nul bestanden
   noemen `aantalStations` of "geen installatie opgegeven". De reparatie staat
   in `scripts/rapport/financieel.mjs` — `aantalStations()` scheidt AFWEZIG van
   NUL — maar niets hield haar vast. §66 vraagt letterlijk *"Herstel bevestigde
   kritieke bevindingen. Herhaal relevante tests na reparatie."*; een reparatie
   zonder standhoudende toets kan stil terugkomen, en deze kost een klant
   rechtstreeks geld.

   DE DRIE GEVALLEN DIE HET ONDERSCHEID MAKEN, en zij worden alle drie gemeten:

     geen `aantal`   één station  — een redelijke standaard, en de reden dat de
                                    `|| 1` er ooit kwam
     `aantal: 0`     geen station — een uitspraak van de aanvrager
     `aantal: -2`    geen station — ongeldige invoer wordt geen 1

   DE METING DOOR DE PUBLIEKE INGANG en niet op de hulpfunctie.
   `aantalStations()` is niet geëxporteerd, en dat hoeft ook niet: wat ertoe
   doet is wat `bereken()` naar buiten geeft. Een toets op de hulpfunctie zou
   groen blijven als de aanroeper hem overslaat.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { bereken, laadPrijzen } from '../financieel.mjs';
import { PRIJSSTATUS, PRIJSZICHTBAARHEID } from '../contracten.mjs';

/* Een datum binnen het SPRILA-venster (29 november t/m 18 december 2026). Vast
   ingeprikt en niet `vandaag()`: een toets die van de systeemdatum afhangt, is
   op 19 december rood zonder dat er iets kapot is. Dezelfde keuze als in
   `financieel.test.mjs`. */
const BINNEN = '2026-11-30';

/* VERZONNEN PRIJS, met opzet. De investeringskant heeft maar één post nodig,
   en met een eigen register is het bedrag NA te REKENEN: 150 kW × € 900 =
   € 135.000 voor één station. Dat is exact het bedrag dat de onafhankelijke
   review op 3 december 2026 voor een NIET BESTELD station in de indicatie
   aantrof. */
const DC_PRIJS = 900;
const EIGEN_REGISTER = {
  versie: 'toets-dc-aantal-1',
  groepen: {},
  posten: [{
    sleutel: 'laadstation_dc_investering_per_kw',
    omschrijving: 'DC-laadstation, investering per kW',
    eenheid: 'euro',
    zichtbaarheid: PRIJSZICHTBAARHEID.PUBLIEK,
    status: PRIJSSTATUS.VASTGESTELD,
    versie: '1',
    geldig_van: null,
    geldig_tot: null,
    waarde: DC_PRIJS,
    goedgekeurd_door: 'toets',
  }],
};

const investering = (dc) => bereken(
  { laden: { dc } },
  { op: BINNEN, register: EIGEN_REGISTER },
).investeringsindicatie;

describe('11/B2 · de investeringsindicatie van een DC-station', () => {
  test('zonder `aantal` is het ÉÉN station — de standaard blijft staan', () => {
    const i = investering([{ vermogen_kw: 150 }]);
    assert.equal(i.toonbaar, true, `een dc-regel zonder aantal levert geen indicatie: ${i.waarom}`);
    assert.equal(i.bedrag, 150 * DC_PRIJS,
      'een dc-regel zonder aantal rekent niet één station van 150 kW');
  });

  test('`aantal: 2` verdubbelt — het aantal wordt werkelijk gebruikt', () => {
    /* Zonder deze toets zou `aantalStations()` altijd 1 mogen teruggeven en
       zou de toets hierboven nog steeds groen zijn. */
    const i = investering([{ vermogen_kw: 150, aantal: 2 }]);
    assert.equal(i.bedrag, 300 * DC_PRIJS, 'twee stations van 150 kW leveren niet 300 kW');
  });

  test('DIT IS DE BEVINDING · `aantal: 0` levert GEEN investering', () => {
    const i = investering([{ vermogen_kw: 150, aantal: 0 }]);
    assert.equal(i.toonbaar, false,
      `een niet-besteld station levert nog een investeringsindicatie van ${i.bedrag}`);
    assert.equal(i.status, PRIJSSTATUS.ONTBREEKT);
    assert.match(i.waarom || '', /geen installatie opgegeven/);
    /* EN ER STAAT GEEN BEDRAG. Een weigering met een bedrag erin is erger dan
       een bedrag: dan kan een lezer verderop het getal alsnog oppakken. */
    assert.equal(i.bedrag, undefined, 'de weigering draagt toch een bedrag');
  });

  test('`aantal: -2` wordt ook geen station — ongeldige invoer verzint er niets bij', () => {
    const i = investering([{ vermogen_kw: 150, aantal: -2 }]);
    assert.equal(i.toonbaar, false, 'een negatief aantal levert nog een investering');
    assert.match(i.waarom || '', /geen installatie opgegeven/);
  });

  test('het verschil tussen AFWEZIG en NUL is het hele punt', () => {
    /* De twee gevallen naast elkaar in één toets, zodat de asymmetrie
       zichtbaar is en niet over twee toetsen verdeeld raakt. */
    const afwezig = investering([{ vermogen_kw: 150 }]);
    const nul = investering([{ vermogen_kw: 150, aantal: 0 }]);
    assert.equal(afwezig.toonbaar, true);
    assert.equal(nul.toonbaar, false);
    assert.notEqual(afwezig.toonbaar, nul.toonbaar,
      'AFWEZIG en NUL geven dezelfde uitkomst; dan is het onderscheid weg');
  });
});

/* ----------------------------------------------------------------------------
   DE SUBSIDIEKANT — DE TWEEDE HELFT VAN DE BEVINDING
   ----------------------------------------------------------------------------
   De review vond het station niet alleen in de investering maar ook in de
   SPRILA-aanvraag. Die kant loopt over een STAFFEL met banden, en die staat in
   het echte register; een verzonnen staffel nabouwen zou een vorm toetsen die
   de regeling niet heeft. Daarom hier het ECHTE register, en wordt er niet op
   een vast bedrag getoetst maar op de VERHOUDING tussen de drie gevallen.
-------------------------------------------------------------------------- */
describe('11/B2 · het SPRILA-subsidiebedrag van een DC-station', () => {
  const ECHT = laadPrijzen();
  const subsidie = (dc) => bereken(
    { laden: { dc }, bedrijfsgrootte: 'mkb' },
    { op: BINNEN, register: ECHT },
  ).subsidiebedrag;

  test('zonder `aantal` is er subsidie voor één station', () => {
    const s = subsidie([{ vermogen_kw: 150 }]);
    assert.equal(s.toonbaar, true, `geen subsidiebedrag voor één station: ${s.waarom}`);
    assert.ok(s.bedrag > 0, 'het subsidiebedrag voor één station is niet positief');
  });

  test('DIT IS DE BEVINDING · `aantal: 0` vraagt GEEN subsidie aan', () => {
    const s = subsidie([{ vermogen_kw: 150, aantal: 0 }]);
    assert.equal(s.toonbaar, false,
      `een niet-besteld station levert nog een subsidiebedrag van ${s.bedrag}`);
    assert.match(s.waarom || '', /leveren geen subsidie op/);
  });

  test('twee stations leveren het dubbele van één — het aantal telt ook hier', () => {
    const een = subsidie([{ vermogen_kw: 150 }]);
    const twee = subsidie([{ vermogen_kw: 150, aantal: 2 }]);
    assert.equal(twee.bedrag, een.bedrag * 2,
      'het subsidiebedrag van twee stations is niet het dubbele van één');
  });
});
