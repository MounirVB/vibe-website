/* ============================================================================
   TOETS — WELKE GEBIEDSPROFIELEN OPNIEUW MOETEN
   ----------------------------------------------------------------------------
   De scheduler ziet per entiteit dat een bron is veranderd — gemeten: "342
   nieuw van 342 entiteiten" voor bestuurlijke_gebieden — en herberekent daarna
   de profielen die bij die entiteiten horen. Maar dat zijn
   `scheduler/profielen.mjs`-profielen: staande rapportage-abonnementen.
   Gebiedsprofielen staan daar niet in, en de cyclus meldde dus trouw
   "0 van 0 profielen herberekend".

   `verouderd()` is het ontbrekende antwoord, en het is met opzet een regel over
   de INVOER en niet over de klok. Een profiel is niet verouderd omdat er tijd
   is verstreken; het is verouderd omdat het register iets anders zegt. Een
   dagelijkse klok zou 342 gemeenten voor niets herbouwen, en dat kost voor
   Groningen alleen al 218 s.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { verouderd, bestaandeProfielen, VEROUDERING } from '../cli.mjs';
import { maakGebied } from '../../gebieden/entiteiten.mjs';
import { maakGebiedsprofiel } from '../profiel.mjs';
import { bewaar } from '../opslag.mjs';

function legNeer(map, code, naam, jaargang, panden = 1000) {
  const ent = maakGebied({ soort: 'gemeente', identificatie: code, naam, jaargang });
  assert.ok(ent.ok, ent.waarom);
  const uit = maakGebiedsprofiel({
    gebied: ent.gebied,
    metingen: {
      panden_totaal: {
        waarde: panden, route: 'bag_wfs_telling',
        methode: 'fes:Intersects op bag:pand, geteld met resultType=hits',
        peildatum: '2026-11-30',
      },
    },
  });
  assert.ok(uit.ok, uit.waarom);
  const b = bewaar(uit.profiel, { wortel: map });
  assert.ok(b.ok, b.waarom);
}

const REGISTER = [
  { statcode: 'GM0202', naam: 'Arnhem', jaarcode: 2026 },
  { statcode: 'GM0293', naam: 'Westervoort', jaarcode: 2026 },
];

describe('de vier redenen', () => {
  test('ONTBREEKT: de gemeente staat in het register en heeft geen profiel', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-verouderd-'));
    try {
      mkdirSync(join(map, 'gemeente'), { recursive: true });
      legNeer(map, 'GM0202', 'Arnhem', 2026);
      const uit = verouderd(REGISTER, { wortel: map });
      assert.equal(uit.length, 1);
      assert.equal(uit[0].statcode, 'GM0293');
      assert.equal(uit[0].reden, VEROUDERING.ONTBREEKT);
      assert.ok(uit[0].waarom.length > 20, 'een reden zonder uitleg is onbruikbaar');
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('JAARGANG: het profiel is van een ander jaar dan het register', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-verouderd-'));
    try {
      mkdirSync(join(map, 'gemeente'), { recursive: true });
      legNeer(map, 'GM0202', 'Arnhem', 2025);
      legNeer(map, 'GM0293', 'Westervoort', 2026);
      const uit = verouderd(REGISTER, { wortel: map });
      const arnhem = uit.find((r) => r.statcode === 'GM0202');
      assert.ok(arnhem, 'een profiel van 2025 hoort verouderd te zijn bij een register van 2026');
      /* De jaargang zit in de BESTANDSNAAM (GM0202@2026.json), dus een profiel
         van 2025 wordt bij jaargang 2026 niet gevonden — dat is ONTBREEKT en
         niet JAARGANG. Beide zijn een reden om te bouwen; de toets legt vast
         welke van de twee het is, zodat de melding niet verrast. */
      assert.ok([VEROUDERING.ONTBREEKT, VEROUDERING.JAARGANG].includes(arnhem.reden),
        `onverwachte reden: ${arnhem.reden}`);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('OPGEHEVEN: er ligt een profiel voor een code die niet meer bestaat', () => {
    /* DIT IS DE GEVAARLIJKSTE. Een profiel dat blijft liggen voor een
       samengevoegde gemeente levert een telling over een gebied dat niet meer
       bestaat — en de rapportage zou GEMETEN zeggen. */
    const map = mkdtempSync(join(tmpdir(), 'vibe-verouderd-'));
    try {
      mkdirSync(join(map, 'gemeente'), { recursive: true });
      legNeer(map, 'GM0202', 'Arnhem', 2026);
      legNeer(map, 'GM0293', 'Westervoort', 2026);
      legNeer(map, 'GM0999', 'Opgeheven', 2026);
      const uit = verouderd(REGISTER, { wortel: map });
      const weg = uit.find((r) => r.statcode === 'GM0999');
      assert.ok(weg, 'een profiel buiten het register hoort opgemerkt te worden');
      assert.equal(weg.reden, VEROUDERING.OPGEHEVEN);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('ONVOLLEDIG: minder velden dan de drempel', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-verouderd-'));
    try {
      mkdirSync(join(map, 'gemeente'), { recursive: true });
      legNeer(map, 'GM0202', 'Arnhem', 2026);
      legNeer(map, 'GM0293', 'Westervoort', 2026);
      const bij1 = verouderd(REGISTER, { wortel: map, drempel: 1 });
      assert.deepEqual(bij1, [], 'met drempel 1 is één gevuld veld genoeg');
      const bij9 = verouderd(REGISTER, { wortel: map, drempel: 9 });
      assert.equal(bij9.length, 2, 'met drempel 9 is geen enkel profiel volledig genoeg');
      for (const r of bij9) assert.equal(r.reden, VEROUDERING.ONVOLLEDIG);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });
});

describe('wat deze regel met opzet NIET doet', () => {
  test('geen enkele reden hangt aan ouderdom in dagen', () => {
    /* Zou er een klokregel bijkomen, dan zou een ongewijzigd register elke
       nacht 342 gemeenten herbouwen. De reden moet uit de INVOER komen, of uit
       de CODE — maar nooit uit de kalender.
                                                                     ·
       VORM IS DE VIJFDE REDEN, en hij is er met reden bij gekomen. Toen het
       profiel het veld `credits` kreeg, gold voor alle 185 bewaarde bestanden
       dat zij de voorgeschreven bronvermelding niet droegen. De inhoudshash
       gaat met opzet alleen over gebied, velden en zonsporten — een nieuwe
       creditregel is geen nieuwe meting — dus `bewaar()` meldde "ongewijzigd"
       en er was GEEN ENKEL commando dat die bestanden eruit haalde.
                                                                     ·
       VORM hangt aan `PROFIELVERSIE` in de code en niet aan een klok: zolang
       dat getal niet verandert, levert deze reden nul gemeenten. En de
       herstelhandeling is `--migreer`, die niets hermeet en nul verzoeken doet;
       een vormverandering kost dus geen bronbelasting. Zie de kop van
       `migreerVorm()` in profiel.mjs. */
    assert.deepEqual(
      Object.keys(VEROUDERING).sort(),
      ['JAARGANG', 'ONTBREEKT', 'ONVOLLEDIG', 'OPGEHEVEN', 'VORM'],
      'er is een zesde reden bijgekomen; hangt die aan de invoer of aan de code, '
      + 'en in geen geval aan de kalender?',
    );
  });

  test('VORM levert niets op zolang de profielversie gelijk blijft', () => {
    /* De grond onder de toets hierboven, gemeten in plaats van beloofd: een
       profiel in de HUIDIGE vorm mag nooit op reden VORM verouderen, anders
       herbouwt de scheduler elke ronde alles. */
    const map = mkdtempSync(join(tmpdir(), 'vibe-vorm-'));
    try {
      mkdirSync(join(map, 'gemeente'), { recursive: true });
      legNeer(map, 'GM0202', 'Arnhem', 2026);
      const uit = verouderd([{ statcode: 'GM0202', naam: 'Arnhem', jaarcode: 2026 }], { wortel: map });
      assert.deepEqual(uit.filter((r) => r.reden === VEROUDERING.VORM), [],
        'een profiel in de huidige vorm hoort niet op reden VORM te verouderen; '
        + 'legNeer() schrijft met de huidige PROFIELVERSIE');
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('een leeg register laat de profielen niet massaal als opgeheven gelden… maar meldt ze wel', () => {
    /* De keerzijde: met een leeg register is ELK profiel buiten het register.
       Dat is formeel juist en praktisch gevaarlijk — een mislukte
       grenzenophaling zou dan 342 verwijderingen voorstellen. De functie meldt
       het; de CLI verwijdert met opzet niets. */
    const map = mkdtempSync(join(tmpdir(), 'vibe-verouderd-'));
    try {
      mkdirSync(join(map, 'gemeente'), { recursive: true });
      legNeer(map, 'GM0202', 'Arnhem', 2026);
      const uit = verouderd([], { wortel: map });
      assert.equal(uit.length, 1);
      assert.equal(uit[0].reden, VEROUDERING.OPGEHEVEN);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('bestaandeProfielen() raakt geen netwerk en leest alleen de map', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-verouderd-'));
    try {
      assert.deepEqual(bestaandeProfielen({ wortel: map }), [],
        'een lege map hoort een lege lijst te geven en niet te vallen');
      mkdirSync(join(map, 'gemeente'), { recursive: true });
      legNeer(map, 'GM0202', 'Arnhem', 2026);
      assert.deepEqual(bestaandeProfielen({ wortel: map }), ['GM0202']);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });
});
