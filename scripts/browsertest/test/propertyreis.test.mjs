/* ============================================================================
   TOETS — DE PROPERTYREIS, ZONDER BROWSER EN ZONDER NETWERK (G-b1b4f005)
   ----------------------------------------------------------------------------
   WAT HIER WORDT GETOETST IS HET OORDEEL EN DE LEZER, en niet de opstelling.
   Een toets die hiervoor de ontwikkelserver en Chrome moet starten, meet de
   drukte op de machine mee en valt om onder last — en dan zegt een rode uitslag
   niets over het product. De reis zelf is het meetinstrument; dit bestand
   toetst of dat instrument de goede dingen ziet en de verkeerde dingen NIET
   ziet.

   DE FIXTURES ZIJN DE ECHTE OPMAAK. Beide fragmenten hieronder zijn op
   6 december 2026 letterlijk uit `pdftotext -layout` van een echt uitgeleverd
   document geknipt: het kerndocument van een bedrijfspand (Utrechtseweg 310
   Arnhem) en dat van een individueel appartement (Van Beethovenstraat 4A-20
   Nijmegen). Verzonnen fixtures zouden hier precies de meetfout wegpoetsen die
   deze reis in haar eerste versie maakte: de waarde staat in de KOLOM boven het
   label en niet erachter.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { keurGeval, kolomwaarde, leesPropertyposten, POSTEN } from '../propertyreis.mjs';

/* Het kerncijferblok van een APPARTEMENT: waarde boven, label onder. */
const APPARTEMENT = `In het kort


46 m²                                 30                               Liander                        2022
Oppervlak van deze woning             Woningen in dit pand             Netbeheerder                   Bouwjaar
Basisregistratie Adressen en          Basisregistratie Adressen en     eenduidig voor deze gemeente   Basisregistratie Adressen en
Gebouwen, bag:verblijfsobject         Gebouwen, bag:pand — hierom is                                  Gebouwen

Dak en opbrengstindicatie

                          Dit dak is van het hele gebouw
                          Uw woning ligt in een pand met 30 woningen. Het dak hoort bij het gebouw en niet bij één woning, dus
                          een opbrengst "voor uw woning" bestaat niet — die zou een eigen dak suggereren dat er niet is.
`;

/* Het kerndocument van een PAND: detailregels met de waarde erachter. */
const PAND = `In het kort


800 m²                               91,9 kWp                        86,2                            Liander
Dakoppervlak                         Indicatief vermogen             MWh/jaar                        Netbeheerder
3DBAG, landelijk hoogtebestand       60 % bruikbaar, 0,21 kWp/m²                                     eenduidig voor deze gemeente

Dak en opbrengstindicatie

Het dak

Plat dakdeel                                    657,6 m²
                                                3DBAG

Dakoppervlak totaal                             800,3 m²
                                                Basisregistratie Adressen en Gebouwen (BAG), bag:pand
`;

describe('de kolomlezer vindt een waarde die boven haar label staat', () => {
  test('waarde op de regel BOVEN het label', () => {
    const k = kolomwaarde(APPARTEMENT, 'Bouwjaar', /\b(1[0-9]{3}|20[0-9]{2})\b/);
    assert.ok(k, 'het bouwjaar staat in de kolom boven het label en hoort gevonden te worden');
    assert.equal(k.waarde, '2022');
  });

  test('waarde op DEZELFDE regel, achter het label', () => {
    const k = kolomwaarde(PAND, 'Plat dakdeel', /([0-9][0-9.,]{0,12})\s*m²/);
    assert.ok(k);
    assert.equal(k.waarde, '657,6');
  });

  test('een waarde buiten de kolom wordt NIET aan het label geplakt', () => {
    /* Het label staat links, het getal ver naar rechts op een andere regel.
       Zonder kolomvenster zou elk getal in het document als de waarde van elk
       label kunnen lezen, en dan meet deze reis niets. */
    const ver = ['Bouwjaar', '', '', '', '', `${' '.repeat(200)}1974`].join('\n');
    assert.equal(kolomwaarde(ver, 'Bouwjaar', /\b(1[0-9]{3})\b/), null);
  });

  test('een ontbrekend label geeft null en niet een willekeurige treffer', () => {
    assert.equal(kolomwaarde(PAND, 'Energielabel', /\b([A-G])\b/), null);
  });
});

describe('de property-uitkomst van een APPARTEMENT staat in het document', () => {
  const p = leesPropertyposten(APPARTEMENT);

  test('bouwjaar, oppervlak en de bron staan erin', () => {
    assert.equal(p.bouwjaar.stand, true, p.bouwjaar.gevonden || 'geen bouwjaar gevonden');
    assert.equal(p.oppervlak.stand, true, p.oppervlak.gevonden || 'geen oppervlak gevonden');
    assert.equal(p.bron_bij_de_kenmerken.stand, true);
  });

  test('de dakweigering staat erin MET haar grond', () => {
    assert.equal(p.dak_geweigerd.stand, true,
      'de weigering is de kern van de toerekeningsregel: het dak hoort bij het gebouw en niet '
      + 'bij één eenheid. Staat die reden niet in het document, dan leest de bewoner een leeg '
      + 'dakblok zonder te weten waarom.');
    assert.equal(p.weigering_met_grond.stand, true, 'het aantal eenheden onder dit dak hoort erbij');
    assert.match(p.weigering_met_grond.gevonden, /30/);
  });

  test('het document belooft GEEN opbrengst voor deze ene woning', () => {
    /* DE FRASE STAAT ER WÉL, tussen aanhalingstekens en ONTKEND. Een patroon
       dat haar zonder meer verbiedt, zou de weigering zelf als overtreding
       lezen — en dan haalt de poort de reparatie neer die hij moet bewaken. */
    assert.equal(p.geen_opbrengst_voor_deze_woning.stand, true,
      `de ontkenning van een belofte is geen belofte: ${p.geen_opbrengst_voor_deze_woning.gevonden}`);
  });
});

describe('de property-uitkomst van een PAND staat in het document', () => {
  const p = leesPropertyposten(PAND);

  test('het dakoppervlak en de bron staan erin', () => {
    assert.equal(p.dakoppervlak.stand, true, p.dakoppervlak.gevonden || 'geen dakoppervlak gevonden');
    assert.equal(p.bron_bij_de_kenmerken.stand, true);
  });

  test('`Dakoppervlak` geldt NIET als het oppervlak van het object', () => {
    /* DE VALSE TREFFER DIE DEZE REIS OP 6 DECEMBER WERKELIJK MAAKTE. Zonder
       woordgrens las het oppervlaklabel binnen `Dakoppervlak`, en dan meldde
       de reis 800 m² als het oppervlak van het pand terwijl dat het dak was —
       en de bevinding over de gebouwkenmerken verdween erachter. */
    assert.equal(p.oppervlak.stand, false,
      `het oppervlak van het object staat niet in dit kerndocument; gevonden: ${p.oppervlak.gevonden}`);
  });

  test('zonder weigering staan de weigeringsposten op onwaar en niet op waar', () => {
    assert.equal(p.dak_geweigerd.stand, false);
    assert.equal(p.weigering_met_grond.stand, false);
  });
});

describe('een document dat de weigering afdrukt EN tóch een opbrengst belooft, wordt gevangen', () => {
  test('de bewering wordt herkend, niet de ontkenning', () => {
    const p = leesPropertyposten(`${APPARTEMENT}
De opbrengst voor uw woning is 2.400 kWh per jaar.
`);
    assert.equal(p.dak_geweigerd.stand, true, 'de weigering staat er nog');
    assert.equal(p.geen_opbrengst_voor_deze_woning.stand, false,
      'een document dat na de weigering alsnog een opbrengst voor die ene woning belooft, '
      + 'spreekt zichzelf tegen in het gezicht van de klant');
    assert.match(p.geen_opbrengst_voor_deze_woning.gevonden, /opbrengst voor uw woning is/i);
  });
});

describe('niet gemeten is geen geslaagde meting', () => {
  test('zonder tekst staat elke post op null', () => {
    const p = leesPropertyposten(null);
    for (const post of POSTEN) {
      assert.equal(p[post].stand, null, `post '${post}' hoort NIET GEMETEN te zijn zonder tekst`);
    }
  });

  test('een geval zonder metingen is niet ok, en de bevinding zegt NIET GEMETEN', () => {
    const o = keurGeval({
      status: null,
      documentInBrowser: null,
      zonderHandtekeningGeweigerd: null,
      vingerafdrukGelijk: null,
      eist: ['bouwjaar'],
      posten: leesPropertyposten(null),
    });
    assert.equal(o.ok, false);
    assert.ok(o.bevindingen.some((b) => /NIET GEMETEN/.test(b)),
      `er hoort minstens één bevinding NIET GEMETEN te melden: ${o.bevindingen.join(' | ')}`);
  });

  test('een ONGELIJKE vingerafdruk is een bevinding en geen bijzaak', () => {
    const o = keurGeval({
      status: 'GEREED',
      documentInBrowser: true,
      zonderHandtekeningGeweigerd: true,
      vingerafdrukGelijk: false,
      eist: [],
      posten: leesPropertyposten(APPARTEMENT),
    });
    assert.equal(o.ok, false);
    assert.ok(o.bevindingen.some((b) => /NIET dezelfde/.test(b)),
      'de tekstmeting staat dan niet op het document dat de browser kreeg');
  });

  test('een open document zonder handtekening is een bevinding', () => {
    const o = keurGeval({
      status: 'GEREED',
      documentInBrowser: true,
      zonderHandtekeningGeweigerd: false,
      vingerafdrukGelijk: true,
      eist: [],
      posten: leesPropertyposten(APPARTEMENT),
    });
    assert.equal(o.ok, false);
    assert.ok(o.bevindingen.some((b) => /ZONDER handtekening/.test(b)));
  });
});

describe('een verouderde MELDING wordt gemeld', () => {
  test('een gemelde post die er nu WEL staat, levert een bevinding op', () => {
    /* ANDERS ZOU EEN WINST STIL WEGVALLEN. Komt het bouwjaar ooit in het
       kerndocument, dan hoort de toelichting die zegt dat het er niet staat te
       verdwijnen — en hoort de post een EIS te worden, zodat iets die winst
       bewaakt. */
    const o = keurGeval({
      status: 'GEREED',
      documentInBrowser: true,
      zonderHandtekeningGeweigerd: true,
      vingerafdrukGelijk: true,
      eist: [],
      meldt: { bouwjaar: 'staat in de technische bijlage en niet in de kern' },
      posten: leesPropertyposten(APPARTEMENT),
    });
    assert.equal(o.ok, false);
    assert.ok(o.bevindingen.some((b) => /verouderde toelichting/.test(b)),
      o.bevindingen.join(' | '));
  });

  test('een gemelde post die er NIET staat, blokkeert niet', () => {
    const o = keurGeval({
      status: 'GEREED',
      documentInBrowser: true,
      zonderHandtekeningGeweigerd: true,
      vingerafdrukGelijk: true,
      eist: ['dakoppervlak'],
      meldt: { bouwjaar: 'staat in de technische bijlage en niet in de kern' },
      posten: leesPropertyposten(PAND),
    });
    assert.equal(o.ok, true, o.bevindingen.join(' | '));
  });
});
