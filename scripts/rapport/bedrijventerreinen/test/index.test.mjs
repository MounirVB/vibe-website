/* ============================================================================
   TOETSEN · BEDRIJVENTERREININTELLIGENCE (DATA-03, §15)
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETSEN BESTAAN. §15 vraagt veertien kenmerken, en voor vijf
   daarvan bestaat in deze repository geen bron. De verleiding is dan om die
   vijf weg te laten, of erger: om ze met een kental te vullen. Beide zijn een
   stille fout — een weggelaten veld ziet eruit als een veld dat er niet hoeft
   te zijn, en een gevuld veld zonder meting ziet eruit als een meting.

   Deze toetsen houden daarom drie dingen tegen de code aan:

     1. de veertien velden BESTAAN, ook de ontbrekende;
     2. elk gevuld veld draagt een herkomstklasse uit het bestaande
        vocabulaire van `contracten.mjs`, en elk ontbrekend veld een reden;
     3. de grenzen die §15 en §16 stellen, zijn in de datastructuur
        afgedwongen en niet in een alinea: geen fictief gebiedsverbruik, geen
        aansluitingsuitspraak uit een gebiedsstand, geen samengevoegde
        netvlakken, en geen gemeentegetal dat een terreingetal wordt.

   Geen van deze toetsen raakt het netwerk. De registers staan in een
   wegwerpmap — zie `hulp.mjs` voor waarom dat per toetsbestand een eigen map
   is.
   ========================================================================== */
import { describe, test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { HERKOMSTKLASSE, OPLOSSINGEN, RELEVANTIE } from '../../contracten.mjs';
import { NETVLAK } from '../../capaciteit/model.mjs';
import {
  laadTerreinregister, terreinenVoorGemeente, terreinOpRin, verrijk, verrijkGemeente,
  keurUitkomst, samenvatting, terreinmetingen,
  VELDEN, VELDORDE, VELDSTAND, HERKOMST_PER_STAND, KANSREGELS,
  WACHT_OP_DE_TERREINGRENS, REGISTERSOORT, KENMERKENPAD, BEWIJSPAD,
  STARTJAAR_ONDERGRENS, STARTJAAR_BOVENGRENS,
} from '../index.mjs';
import {
  zetRegisterNeer, congestiestand, netbeheerderstand, initiatievenstand,
  TERREIN_VOLLEDIG, TERREIN_MAGER,
} from './hulp.mjs';

/* ÉÉN wegwerpmap voor dit bestand, opgeruimd na de laatste toets. */
const omgeving = zetRegisterNeer();
after(() => omgeving.ruim());

/* De padliteralen in bron.mjs zijn RELATIEF, met opzet — zie de naad naar
   codelezer.mjs in gebiedsprofielen/opslag.mjs. Een toets die ze zelf leest,
   moet ze dus tegen de repowortel oplossen en niet tegen de werkdirectory. */
const REPOWORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const echtBewijspad = resolve(REPOWORTEL, BEWIJSPAD);
const echtKenmerkenpad = resolve(REPOWORTEL, KENMERKENPAD);

const paden = { kenmerkenpad: omgeving.kenmerkenpad, bewijspad: omgeving.bewijspad };
const register = () => laadTerreinregister(paden);
const eerste = () => terreinenVoorGemeente('0202', { register: register() })[0];

/** De volledige verrijking met alle gemeentelijke lagen erbij. */
function verrijktVolledig(rij = eerste()) {
  return verrijk(rij, {
    gemeenteInRegister: true,
    gemeentenaam: 'Arnhem',
    netbeheerder: netbeheerderstand(),
    congestie: congestiestand(),
    initiatieven: initiatievenstand({ opTerrein: TERREIN_VOLLEDIG.naam }),
    bedrijfstakken: { takken: [{ letter: 'C', naam: 'industrie', vestigingen: 500 }] },
    gebiedsprofiel: { panden: 93276 },
  });
}

/* ==========================================================================
   1 · DE VEERTIEN VELDEN
   ========================================================================== */
describe('de veertien velden van §15', () => {
  test('alle veertien velden staan in het veldenboek, met hun §15-nummer', () => {
    assert.equal(
      VELDORDE.length, 14,
      `§15 noemt veertien kenmerken en het veldenboek draagt er ${VELDORDE.length}. `
      + 'Vul VELDEN in scripts/rapport/bedrijventerreinen/velden.mjs aan, of haal het veld weg '
      + 'dat er niet in de opdracht staat.',
    );
    assert.deepEqual(VELDORDE, [
      'naam', 'geografische_begrenzing', 'gemeente', 'woonplaats', 'vastgoedvoorraad',
      'bedrijfssectoren', 'bouwjaren', 'dakpotentieel', 'netbeheerder', 'congestiegebieden',
      'lokale_initiatieven', 'energy_hubs', 'collectieve_kansen', 'relevante_energieoplossingen',
    ], 'de volgorde van VELDORDE moet de volgorde van §15 zijn; die volgorde is de enige plek '
      + 'waar een lezer de opdracht naast de uitkomst kan leggen');
    const nummers = VELDORDE.map((s) => VELDEN[s].nummer);
    assert.deepEqual(nummers, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
      'elk veld draagt het nummer dat het in §15 heeft; twee velden met hetzelfde nummer maken '
      + 'de verwijzing naar de opdracht onbruikbaar');
  });

  test('een verrijkt terrein levert alle veertien velden, ook de ontbrekende', () => {
    const u = verrijktVolledig();
    assert.equal(u.ok, true, u.waarom);
    for (const sleutel of VELDORDE) {
      assert.ok(
        u.velden[sleutel],
        `veld '${sleutel}' staat niet in de uitkomst. §15 eist dat het veld BESTAAT, ook wanneer `
        + 'er geen bron voor is: een weggelaten veld ziet eruit als een veld dat er niet hoeft te '
        + 'zijn. Vul het in verrijk() met ontbreekt() en een reden.',
      );
    }
    assert.equal(Object.keys(u.velden).length, 14);
    assert.equal(u.dekking.velden_totaal, 14);
    assert.equal(
      u.dekking.per_stand.FEIT + u.dekking.per_stand.AFGELEID
      + u.dekking.per_stand.INDICATIEF + u.dekking.per_stand.ONTBREEKT,
      14,
      'de vier standen samen moeten de veertien velden dekken; een veld in een vijfde stand is '
      + 'onzichtbaar in de dekking',
    );
  });
});

/* ==========================================================================
   2 · DE HERKOMSTKLASSE EN DE REDEN
   ========================================================================== */
describe('elk veld draagt zijn stand, en elke stand draagt zijn gevolg', () => {
  test('de vier standen van §16 beelden af op HERKOMSTKLASSE uit contracten.mjs', () => {
    assert.deepEqual(Object.keys(VELDSTAND).sort(), ['AFGELEID', 'FEIT', 'INDICATIEF', 'ONTBREEKT'],
      '§16 noemt vier standen: feit, afgeleid, indicatief en ontbrekend. Een vijfde stand hoort '
      + 'eerst in de opdracht te staan.');
    assert.equal(HERKOMST_PER_STAND.FEIT, HERKOMSTKLASSE.VASTGESTELD_FEIT);
    assert.equal(HERKOMST_PER_STAND.AFGELEID, HERKOMSTKLASSE.AFGELEID);
    assert.equal(HERKOMST_PER_STAND.INDICATIEF, HERKOMSTKLASSE.INDICATIEVE_SCHATTING);
    assert.equal(
      HERKOMST_PER_STAND.ONTBREEKT, null,
      'een ontbrekend gegeven heeft geen herkomst: er is niets om te classificeren. Zou hier een '
      + "klasse staan, dan leest 'AFGELEID: null' als een meting. Zo doet bronnen.mjs het ook: "
      + 'daar is ONBEKEND een STATUS en geen herkomst.',
    );
    for (const stand of Object.keys(VELDSTAND)) {
      assert.ok(
        stand in HERKOMST_PER_STAND,
        `stand '${stand}' is niet afgebeeld op HERKOMSTKLASSE. Vul HERKOMST_PER_STAND in `
        + 'velden.mjs aan; zonder afbeelding ontstaat er een tweede vocabulaire naast het '
        + 'bestaande.',
      );
    }
  });

  test('elk GEVULD veld draagt een herkomstklasse die in HERKOMSTKLASSE bestaat', () => {
    const u = verrijktVolledig();
    const bekend = new Set(Object.values(HERKOMSTKLASSE));
    let gevuld = 0;
    for (const sleutel of VELDORDE) {
      const v = u.velden[sleutel];
      if (v.stand === VELDSTAND.ONTBREEKT) continue;
      gevuld += 1;
      assert.ok(
        bekend.has(v.herkomst),
        `veld '${sleutel}' draagt herkomst '${v.herkomst}' en die staat niet in HERKOMSTKLASSE van `
        + 'contracten.mjs. Gebruik de bestaande klassen in plaats van een eigen woord; anders kan '
        + 'geen enkele afnemer de standen van twee lagen naast elkaar leggen.',
      );
      assert.ok(
        v.bron && String(v.bron).trim(),
        `veld '${sleutel}' is gevuld maar noemt geen bron. Een waarde zonder vindplaats is niet na `
        + 'te meten en dus geen gegeven.',
      );
    }
    assert.ok(gevuld >= 6, `er zijn maar ${gevuld} velden gevuld; met alle lagen aangeleverd `
      + 'horen dat minstens zes te zijn (naam, gemeente, woonplaats, netbeheerder, '
      + 'congestiegebieden, collectieve kansen, oplossingen)');
  });

  test('elk ONTBREKEND veld draagt een reden van meer dan een paar woorden', () => {
    /* De kale verrijking: geen enkele gemeentelijke laag aangeleverd. Dan is
       het aantal ontbrekende velden het grootst, en moet ELK ervan zeggen
       waarom. */
    const u = verrijk(eerste(), { gemeenteInRegister: true });
    const ontbrekend = u.dekking.ontbrekend;
    assert.ok(ontbrekend.length >= 7, `er ontbreken ${ontbrekend.length} velden; zonder enige `
      + 'aangeleverde laag horen dat er minstens zeven te zijn');
    for (const o of ontbrekend) {
      assert.ok(
        o.waarom && o.waarom.trim().length >= 40,
        `veld '${o.sleutel}' ontbreekt met de reden '${o.waarom}'. Een reden moet zeggen WAT er `
        + 'niet is en WAAROM niet, zodat een lezer weet of hij op een levering wacht of op een '
        + 'bron die niet bestaat. Vul de reden aan in velden.mjs of in verrijk().',
      );
      assert.equal(u.velden[o.sleutel].waarde, null,
        `veld '${o.sleutel}' staat op ONTBREEKT en draagt tóch een waarde. Dat is het ergste van `
        + 'twee werelden: een getal dat zegt dat het er niet is.');
    }
  });

  test('een veld zonder reden wordt geweigerd in plaats van leeg doorgelaten', async () => {
    const { ontbreekt, feit, afgeleid } = await import('../velden.mjs');
    assert.throws(() => ontbreekt('naam', ''), /zonder reden/,
      'ontbreekt() zonder reden hoort te werpen: een leeg veld zonder reden is niet te '
      + 'onderscheiden van een veld dat vergeten is');
    assert.throws(() => feit('naam', 'x', {}), /bron of attribuut/,
      'feit() zonder vindplaats hoort te werpen');
    assert.throws(() => afgeleid('netbeheerder', 'x', { bron: 'b' }), /bron of afleiding/,
      'afgeleid() zonder de afleiding in woorden hoort te werpen');
    assert.throws(() => ontbreekt('bestaat_niet', 'reden'), /geen veld van §15/,
      'een sleutel buiten de veertien hoort te werpen, zodat het veldenboek de opdracht blijft '
      + 'volgen in plaats van mee te groeien met de aanroepers');
  });
});

/* ==========================================================================
   3 · ÉÉN ONTBREKENDE DATASET BLOKKEERT DE REST NIET
   ========================================================================== */
describe('één ontbrekende dataset blokkeert de rest niet (§15, letterlijk)', () => {
  test('zonder het kenmerkenbestand valt het register terug op het bewijsbestand', () => {
    const alleen = zetRegisterNeer({ kenmerken: false });
    try {
      const reg = laadTerreinregister({ kenmerkenpad: alleen.kenmerkenpad, bewijspad: alleen.bewijspad });
      assert.equal(reg.ok, true, reg.waarom);
      assert.equal(reg.soort, REGISTERSOORT.BEWIJS_TERUGVAL);
      assert.equal(reg.terreinen, 3, 'de terugval moet dezelfde terreinen leveren, met minder velden');
      assert.match(
        reg.waarom_terugval, /ibis-kenmerken\.json/,
        'de terugval moet de BESTANDSNAAM noemen die ontbreekt. Zonder die naam weet een lezer '
        + 'niet welke stap hij moet zetten om de velden terug te krijgen.',
      );
      assert.match(reg.waarom_terugval, /haal\.mjs/, 'en het commando waarmee hij te maken is');
    } finally {
      alleen.ruim();
    }
  });

  test('in de terugval blijven naam en gemeente staan en zegt elk gemist veld welk bestand het mist', () => {
    const alleen = zetRegisterNeer({ kenmerken: false });
    try {
      const reg = laadTerreinregister({ kenmerkenpad: alleen.kenmerkenpad, bewijspad: alleen.bewijspad });
      const rij = terreinenVoorGemeente('0202', { register: reg })[0];
      const u = verrijk(rij, { terugval: true, gemeenteInRegister: true });
      assert.equal(Object.keys(u.velden).length, 14, 'ook in de terugval bestaan alle veertien velden');
      assert.equal(u.velden.naam.stand, VELDSTAND.FEIT, 'de naam komt uit beide bestanden en blijft dus een feit');
      assert.equal(u.velden.gemeente.stand, VELDSTAND.FEIT, 'de gemeente ook');
      assert.equal(u.velden.woonplaats.stand, VELDSTAND.ONTBREEKT);
      assert.match(
        u.velden.woonplaats.waarom, /bedrijventerreinen\.json/,
        'de woonplaats ontbreekt in de terugval en de reden moet het BESTAND noemen waarin '
        + 'KERN_NAAM niet staat. Een reden zonder bestandsnaam is niet te verhelpen.',
      );
      /* DE KANSEN DEGRADEREN, ZE VERDWIJNEN NIET — en dat is precies wat §15
         bedoelt. Van de vijf kansregels blijft er in de terugval één over:
         `uitgeefbaar_oppervlak` rust op HA_TOTTUIT, en dat attribuut zit óók
         in de zeven velden van het oude bestand. De vier andere rusten op
         PARK_MGT, VEROUDERD, VOL en de herstructureringshectares, en die
         zitten er niet in.

         Deze toets stond eerst op "de kansen ontbreken" en werd rood. Dat was
         de toets die fout stond en niet de code: één ontbrekend bestand hoort
         de kansen te VERMINDEREN en niet uit te zetten. */
      const k = u.velden.collectieve_kansen;
      assert.equal(k.stand, VELDSTAND.AFGELEID,
        'in de terugval blijft er één kansregel over, dus het veld blijft gevuld');
      assert.deepEqual(k.waarde.map((x) => x.sleutel), ['uitgeefbaar_oppervlak'],
        'alleen de kansregel die op HA_TOTTUIT rust kan in de terugval gelden; HA_TOTTUIT zit in '
        + 'beide bestanden en PARK_MGT, VEROUDERD en VOL alleen in het nieuwe');
      const volledig = verrijktVolledig();
      assert.ok(
        volledig.velden.collectieve_kansen.waarde.length > k.waarde.length,
        `met het volledige register zijn er ${volledig.velden.collectieve_kansen.waarde.length} `
        + `kansen en in de terugval ${k.waarde.length}. Zijn die gelijk, dan voegen de 30 extra `
        + 'attributen niets toe en is de hele oogst in haal.mjs zinloos.',
      );
      assert.ok(
        reg.mist_attributen.includes('parkmanagement'),
        'het register moet zelf opsommen welke registervelden in de terugval missen, zodat een '
        + 'afnemer niet hoeft te raden waarom een kans wegblijft',
      );
      assert.ok(u.dekking.gevuld >= 2,
        'in de terugval blijven er velden staan. Zou alles vervallen, dan blokkeerde één '
        + 'ontbrekend bestand de hele functionaliteit — en dat verbiedt §15 letterlijk.');
    } finally {
      alleen.ruim();
    }
  });

  test('zonder ENIG register is er een reden en geen stilte', () => {
    const reg = laadTerreinregister({ kenmerkenpad: '/geen/map/a.json', bewijspad: '/geen/map/b.json' });
    assert.equal(reg.ok, false);
    assert.match(reg.waarom, /haal\.mjs|haal-bewijs\.mjs/,
      'zonder register moet de reden het commando noemen waarmee er een komt');
    const uit = verrijkGemeente('0202', { register: reg });
    assert.equal(uit.ok, false);
    assert.ok(uit.waarom, 'verrijkGemeente() op een leeg register geeft een reden en geen lege lijst: '
      + 'een lege lijst leest als "deze gemeente heeft geen terreinen"');
  });

  test('de vier velden die aan de terreingrens hangen, worden een FEIT zodra zij er is', () => {
    /* DEZE TOETS MAT TOT 8 DECEMBER 2026 DAT ALLE VIER ONTBRAKEN, en dat was
       juist: de grens was niet geïmporteerd. §3 van
       docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md draagt op
       haar werkelijk te ontsluiten, en sindsdien hangt het antwoord aan wat de
       aanroeper MEEGEEFT. Daarom meet deze toets nu beide kanten:

         zonder laag  de vier ontbreken, en de reden noemt de keten waaraan zij
                      hangen (terreingrens, the_geom of de pandentelling)
         met laag     de vier zijn een FEIT met een bron, en
                      `wacht_op_de_terreingrens` is leeg

       Zonder de tweede helft zou een lezer niet zien dat de reparatie werkt;
       zonder de eerste zou een terrein ZONDER grens stil op nul kunnen gaan. */
    assert.deepEqual([...WACHT_OP_DE_TERREINGRENS].sort(), [
      'bouwjaren', 'dakpotentieel', 'geografische_begrenzing', 'vastgoedvoorraad',
    ]);
    const u = verrijktVolledig();
    for (const sleutel of WACHT_OP_DE_TERREINGRENS) {
      assert.equal(u.velden[sleutel].stand, VELDSTAND.ONTBREEKT);
      assert.match(
        u.velden[sleutel].waarom, /terreingrens|the_geom|pandentelling/,
        `veld '${sleutel}' ontbreekt, maar de reden noemt de keten niet waaraan het hangt. Juist `
        + 'die ene ontbrekende dataset verbindt deze vier velden; zonder die verbinding lijkt het '
        + 'alsof er vier losse problemen zijn in plaats van één.',
      );
    }
    assert.deepEqual([...u.wacht_op_de_terreingrens].sort(), [
      'bouwjaren', 'dakpotentieel', 'geografische_begrenzing', 'vastgoedvoorraad',
    ]);

    /* ── EN NU MET DE TWEE LAGEN ERBIJ ───────────────────────────────────── */
    const rij = eerste();
    const grens = {
      rin: String(rij.rin), jaar: rij.jaar,
      oppervlakte_m2: 112000, oppervlakte_ha: 11.2, omtrek_m: 1500,
      aantal_vlakken: 1, gaten: 0, compactheid: 0.6254,
      bbox_rd: [100000, 400000, 100400, 400400],
      zwaartepunt_rd: { x: 100200, y: 400200 },
      ha_register: rij.ha_bruto ?? null, ha_kaart_vs_register: 0.19,
    };
    const panden = {
      rin: String(rij.rin), panden: 24, panden_in_gebruik: 21,
      grondvlak_m2: 38400, dakvlak_m2_plat: 38400,
      grondvlak_mediaan_m2: 900, grondvlak_grootste_m2: 8700,
      verblijfsobjecten: 31,
      bouwjaar_oudste: 1968, bouwjaar_mediaan: 1989, bouwjaar_nieuwste: 2021,
      panden_voor_1992: 14,
      gebruiksmix: { industriefunctie: 15, kantoorfunctie: 6, onbekend: 3 },
    };
    const met = verrijk(rij, {
      gemeenteInRegister: true,
      gemeentenaam: 'Arnhem',
      netbeheerder: netbeheerderstand(),
      congestie: congestiestand(),
      initiatieven: initiatievenstand({ opTerrein: TERREIN_VOLLEDIG.naam }),
      bedrijfstakken: { takken: [{ letter: 'C', naam: 'industrie', vestigingen: 500 }] },
      gebiedsprofiel: { panden: 93276 },
      grens,
      panden,
    });
    for (const sleutel of WACHT_OP_DE_TERREINGRENS) {
      assert.equal(met.velden[sleutel].stand, VELDSTAND.FEIT,
        `veld '${sleutel}' is geen feit terwijl de grens en de panden zijn meegegeven: `
        + `${met.velden[sleutel].waarom || ''}`);
      assert.ok(met.velden[sleutel].bron, `veld '${sleutel}' is een feit zonder bron`);
    }
    assert.deepEqual([...met.wacht_op_de_terreingrens], [],
      'met beide lagen erbij hoort er geen veld meer op de grens te wachten');

    /* DE GRENDEL BLIJFT: geen kWp en geen verbruik, ook niet nu het dakvlak
       gemeten is. */
    assert.equal(keurUitkomst(met).verbruik.ok, true,
      JSON.stringify(keurUitkomst(met).verbruik.bevindingen));

    /* EN DE GEBRUIKSMIX VULT `bedrijfssectoren` NIET — zij staat ernaast. */
    assert.equal(met.velden.bedrijfssectoren.stand, VELDSTAND.ONTBREEKT);
    assert.match(met.velden.bedrijfssectoren.nabij.is_niet, /GEBOUWFUNCTIES|geen sectorverdeling/);
    /* En de tien andere velden zijn er dus ondanks die vier. */
    const rest = VELDORDE.filter((s) => !WACHT_OP_DE_TERREINGRENS.includes(s));
    assert.equal(rest.length, 10);
    const gevuldInRest = rest.filter((s) => u.velden[s].stand !== VELDSTAND.ONTBREEKT).length;
    assert.ok(gevuldInRest >= 6, `van de tien velden die NIET op de terreingrens wachten zijn er `
      + `${gevuldInRest} gevuld; dat horen er minstens zes te zijn`);
  });
});

/* ==========================================================================
   4 · GEEN FICTIEF GEBIEDSVERBRUIK (§16, slotregel)
   ========================================================================== */
describe('geen fictief gebiedsverbruik', () => {
  test('de hele uitkomst draagt geen enkel verbruiks- of energieveld', () => {
    const k = keurUitkomst(verrijktVolledig());
    assert.equal(
      k.verbruik.ok, true,
      `de uitkomst draagt ${k.verbruik.bevindingen.length} verboden veld(en): `
      + `${JSON.stringify(k.verbruik.bevindingen)}. §16 sluit af met "Geen fictieve `
      + 'gebiedsverbruiken"; er is geen bron die het verbruik van een bedrijventerrein meet, dus '
      + 'elk getal in kWh hier komt uit een kental maal hectares.',
    );
  });

  test('de grendel vangt een verbruiksveld wél, ook diep in een lijst', async () => {
    const { toetsGeenGebiedsverbruik } = await import('../velden.mjs');
    const slecht = { velden: { x: { posten: [{ jaarverbruik_kwh: 1200000 }] } } };
    const r = toetsGeenGebiedsverbruik(slecht);
    assert.equal(r.ok, false, 'de grendel moet een verbruiksveld vinden, ook in een lijst in een '
      + 'object. Vindt hij hem niet, dan bewaakt hij niets en is een groene toets misleidend.');
    assert.equal(r.bevindingen[0].pad, 'velden.x.posten[0].jaarverbruik_kwh');
    assert.equal(toetsGeenGebiedsverbruik({ piekvermogen_kw: 1 }).ok, false);
    assert.equal(toetsGeenGebiedsverbruik({ ha_netto: 40, naam: 'x' }).ok, true,
      'hectares en namen mogen juist wél: de grendel mag de bron niet onbruikbaar maken');
  });

  test('dakpotentieel wordt niet uit hectares gerekend', () => {
    const u = verrijktVolledig();
    const d = u.velden.dakpotentieel;
    assert.equal(d.stand, VELDSTAND.ONTBREEKT);
    assert.equal(d.waarde, null);
    /* DE ZIN DIE HIER MOET STAAN, is dat uit hectares geen dakoppervlak volgt.
       Zij stond er met het woord 'bebouwingsgraad' erin, en die bebouwingsgraad
       is sinds 8 december 2026 wél gemeten — uit de panden binnen de grens, niet
       uit een aanname. De eis is daarom scherper geworden en niet losser: de
       reden moet zeggen dat HECTARES geen dak zijn, want dat is de verleiding
       die zij moet tegenhouden. */
    assert.match(
      d.waarom, /UIT HECTARES VOLGT GEEN DAKOPPERVLAK|bebouwingsgraad/,
      'het dakpotentieel ontbreekt, en de reden moet zeggen dat uit hectares geen dakoppervlak '
      + 'volgt. Zonder die zin is de volgende stap om er een aanname op te zetten.',
    );
    assert.match(d.waarom, /M2_PER_KWP/,
      'de reden moet noemen dat er geen M2_PER_KWP op wordt gezet; dat is de concrete verleiding');
    /* De naburige meting mag het oppervlak noemen, maar moet zeggen dat het
       géén dak is. */
    assert.ok(d.nabij, 'het netto oppervlak mag als naburige meting meereizen');
    assert.match(d.nabij.is_niet, /geen vierkante meters dak|geen vierkante meter dak/,
      'de naburige meting moet zeggen welke vraag zij NIET beantwoordt');
  });

  test('een kWp-veld op terreinniveau wordt door de grendel geweigerd', async () => {
    /* DE GRENDEL ZIT OP SLEUTELNAMEN EN NIET OP LOPENDE TEKST, en dat is met
       een rode toets geleerd: een eerste versie zocht `/kwp/i` in de hele
       uitkomst als JSON en sloeg aan op de REDEN bij dakpotentieel, die
       M2_PER_KWP noemt om uit te leggen waarom er geen kWp staat. Een grendel
       die zijn eigen uitleg verbiedt, dwingt af dat de uitleg verdwijnt. */
    const { toetsGeenGebiedsverbruik } = await import('../velden.mjs');
    assert.equal(toetsGeenGebiedsverbruik({ velden: { dak: { mogelijk_kwp: 4200 } } }).ok, false,
      'een kWp-getal op terreinniveau ontstaat uit hectares × bebouwingsgraad × M2_PER_KWP, en '
      + 'die bebouwingsgraad is niet gemeten. De grendel hoort hem te weigeren.');
    assert.equal(toetsGeenGebiedsverbruik({ zonpotentieel: 1 }).ok, false);
    assert.equal(
      toetsGeenGebiedsverbruik({ waarom: 'er M2_PER_KWP op zetten zou een verzinsel zijn' }).ok,
      true,
      'de grendel mag de UITLEG niet verbieden: hij kijkt naar sleutelnamen, niet naar de tekst '
      + 'waarin staat waarom een getal er niet is.',
    );
    const k = keurUitkomst(verrijktVolledig());
    assert.equal(k.verbruik.ok, true, JSON.stringify(k.verbruik.bevindingen));
  });
});

/* ==========================================================================
   5 · EEN GEBIEDSSTAND WORDT GEEN AANSLUITINGSUITSPRAAK (§11/§17)
   ========================================================================== */
describe('een gebiedsstand blijft een gebiedsstand', () => {
  test('de uitkomst doorstaat toetsGeenAansluituitspraak() uit capaciteit/model.mjs', () => {
    const k = keurUitkomst(verrijktVolledig());
    assert.equal(
      k.aansluiting.ok, true,
      `de uitkomst draagt een aansluituitspraak: ${JSON.stringify(k.aansluiting.bevindingen)}. `
      + 'Die grendel staat in capaciteit/model.mjs en wordt hier geleend, niet nagebouwd; een '
      + 'bevinding betekent dat deze laag een veld heeft gekregen dat de bron niet kent.',
    );
    assert.equal(k.ok, true);
  });

  test('de congestiestand draagt geldt_voor GEBIED en het voorbehoud erbij', () => {
    const c = verrijktVolledig().velden.congestiegebieden;
    assert.equal(c.stand, VELDSTAND.AFGELEID,
      'een congestiestand is nooit een FEIT over een terrein: hij is gemeten op een gebied en via '
      + 'de gemeente aan dit terrein gekoppeld');
    assert.equal(c.waarde.geldt_voor, 'GEBIED');
    assert.ok(
      c.waarde.geldt_niet_voor.some((x) => /aansluit/i.test(x)),
      'de lijst geldt_niet_voor moet de aansluiting noemen. Die lijst komt uit GELDT_NIET_VOOR in '
      + 'capaciteit/model.mjs en reist mee IN de uitkomst, niet in de opmaak — opmaak kan iemand '
      + 'weglaten.',
    );
    assert.match(c.let_op, /GEBIEDSstand/);
  });

  test('het aantal panden van de gemeente wordt nooit de vastgoedvoorraad van het terrein', () => {
    const u = verrijktVolledig();
    const v = u.velden.vastgoedvoorraad;
    assert.equal(v.stand, VELDSTAND.ONTBREEKT,
      'er is een gemeentelijke pandtelling aangeleverd (93.276 panden in Arnhem) en het veld moet '
      + 'tóch ONTBREEKT blijven: een gemeentegetal is geen terreingetal');
    assert.equal(v.waarde, null);
    assert.equal(u.gemeentelijke_context.gebiedsprofiel.panden, 93276,
      'het gemeentegetal mag wél bestaan — in het contextblok, met zijn eigen bereik erbij');
    assert.equal(u.gemeentelijke_context.geldt_voor, 'GEMEENTE');
    assert.ok(
      u.gemeentelijke_context.geldt_niet_voor.some((x) => /dít bedrijventerrein/.test(x)),
      'het contextblok moet zelf zeggen dat het niet over dit terrein gaat',
    );
    assert.ok(v.nabij, 'de gemeentelijke pandtelling mag als naburige meting meereizen');
    assert.match(v.nabij.is_niet, /HELE GEMEENTE/);
    assert.match(v.nabij.is_niet, /elf/,
      'de naburige meting moet de ORDE van de fout noemen: gemiddeld bijna elf terreinen per '
      + 'gemeente, dus het gemeentegetal aan één terrein hangen is gemiddeld een factor elf mis');
  });
});

/* ==========================================================================
   6 · DE TWEE NETVLAKKEN BLIJVEN GESCHEIDEN (§13/§17)
   ========================================================================== */
describe('de twee netvlakken blijven gescheiden', () => {
  test('een stand met twee verschillende kleuren houdt beide kleuren', () => {
    const c = verrijk(eerste(), {
      gemeenteInRegister: true,
      congestie: congestiestand({ afnameRnb: 'TRANSPARANT', afnameTennet: 'ROOD' }),
    }).velden.congestiegebieden;
    assert.equal(c.waarde.afname[NETVLAK.MIDDENSPANNING_RNB], 'TRANSPARANT');
    assert.equal(
      c.waarde.afname[NETVLAK.HOOGSPANNING_TENNET], 'ROOD',
      'beide netvlakken moeten hun eigen kleur houden. De gemeten fout die §13 verbiedt: een '
      + 'eerste versie van machineleesbareStand() nam de ZWAARSTE kleur over beide netvlakken en '
      + 'gaf voor 7532CC ROOD, terwijl de regionale netbeheerder daar TRANSPARANT geeft en alleen '
      + 'TenneT rood staat. Welke van de twee knelt, bepaalt wie de klant moet bellen.',
    );
    assert.deepEqual(c.waarde.netvlakken, [NETVLAK.MIDDENSPANNING_RNB, NETVLAK.HOOGSPANNING_TENNET]);
  });

  test('er bestaat geen samengevoegd congestieveld', () => {
    const c = verrijk(eerste(), { gemeenteInRegister: true, congestie: congestiestand() })
      .velden.congestiegebieden;
    for (const verboden of ['kleur', 'status', 'zwaarste', 'netvlak']) {
      assert.ok(
        !(verboden in c.waarde),
        `de congestiestand draagt een veld '${verboden}'. Elk enkelvoudig veld op dit niveau is `
        + 'een samenvoeging van twee netten, en dat is precies wat §13 verbiedt.',
      );
    }
    /* De richtingen blijven ook apart: een pand kan in de ene richting knellen
       en in de andere niet, en dat is commercieel het hele verschil. */
    assert.ok('afname' in c.waarde && 'teruglevering' in c.waarde);
  });

  test('een meerduidige gemeentestand wordt geen kleur voor dit terrein', () => {
    const c = verrijk(eerste(), {
      gemeenteInRegister: true,
      congestie: { vorm: 'MEERDUIDIG', gebieden: 4, afname: null, teruglevering: null },
    }).velden.congestiegebieden;
    assert.equal(c.waarde.vorm, 'MEERDUIDIG');
    assert.equal(c.waarde.afname, null);
    assert.equal(c.waarde.teruglevering, null);
    assert.equal(c.waarde.gebieden, 4);
    assert.match(c.afleiding, /geen postcode|56 attributen/,
      'de afleiding moet zeggen WAAROM een terrein geen eigen stand kan krijgen: IBIS draagt geen '
      + 'postcode, dus de PC6-route van de capaciteitskaart is niet te lopen');
  });
});

/* ==========================================================================
   7 · DE AFGELEIDE VELDEN DRAGEN HUN REGEL
   ========================================================================== */
describe('de afgeleide velden dragen hun regel en hun feiten', () => {
  test('elke collectieve kans noemt de IBIS-attributen waarop zij rust', () => {
    const k = verrijktVolledig().velden.collectieve_kansen;
    assert.equal(k.stand, VELDSTAND.AFGELEID, 'een kans is een oordeel en nooit een feit');
    assert.ok(k.waarde.length >= 3, `er zijn ${k.waarde.length} kansen gevonden op een terrein met `
      + 'parkmanagement, veroudering, revitaliseringshectares en uitgeefbaar oppervlak; dat horen '
      + 'er minstens drie te zijn');
    for (const kans of k.waarde) {
      assert.ok(
        kans.berust_op.length,
        `kans '${kans.sleutel}' noemt geen enkel feit. Een kans zonder feit is een verkooppraatje; `
        + 'vul berust_op() in KANSREGELS aan.',
      );
      for (const b of kans.berust_op) {
        assert.ok(b.attribuut, `het feit onder '${kans.sleutel}' noemt geen IBIS-attribuut`);
      }
      assert.ok(kans.gemeten_landelijk, `kans '${kans.sleutel}' noemt geen landelijke telling; `
        + 'zonder die telling weet een lezer niet of dit signaal zeldzaam of alledaags is');
    }
  });

  test('een terrein waar de bron niets zegt, krijgt geen kans toegeschreven', () => {
    const mager = terreinOpRin(TERREIN_MAGER.rin, { register: register() });
    const k = verrijk(mager, { gemeenteInRegister: true }).velden.collectieve_kansen;
    assert.equal(k.stand, VELDSTAND.ONTBREEKT,
      'op een terrein zonder parkmanagement, zonder veroudering en zonder uitgeefbaar oppervlak is '
      + 'er geen aanknopingspunt. Dat is geen oordeel dat er niets kan — en dus ook geen kans.');
    assert.match(k.waarom, /parkmanagement/,
      'de reden moet de signalen opsommen die zijn nagekeken, met hun gemeten waarde');
  });

  test('geen enkele oplossing wordt AANTOONBAAR op terreinniveau', () => {
    const o = verrijktVolledig().velden.relevante_energieoplossingen;
    assert.equal(o.waarde.length, OPLOSSINGEN.length,
      `er horen ${OPLOSSINGEN.length} oordelen te staan — één per oplossing uit OPLOSSINGEN in `
      + 'contracten.mjs. Een kortere lijst betekent dat deze laag een eigen lijst oplossingen is '
      + 'gaan bijhouden.');
    const klassen = new Set(Object.values(RELEVANTIE));
    for (const oo of o.waarde) {
      assert.ok(klassen.has(oo.relevantie), `'${oo.sleutel}' draagt relevantie '${oo.relevantie}' `
        + 'en die staat niet in RELEVANTIE van contracten.mjs');
      assert.notEqual(
        oo.relevantie, RELEVANTIE.AANTOONBAAR,
        `'${oo.sleutel}' staat op AANTOONBAAR. Die klasse betekent "de data wijst het uit", en er `
        + 'is geen enkele meting OP dit terrein: geen pand, geen dak, geen aansluiting, geen '
        + 'verbruik. De hoogste klasse die een gebiedssignaal kan opleveren is POTENTIEEL.',
      );
      assert.ok(oo.waarom && oo.waarom.length >= 40, `'${oo.sleutel}' draagt geen bruikbare reden`);
    }
  });

  test('zon en carport staan op ONVOLDOENDE zolang het dakoppervlak ontbreekt', () => {
    const o = verrijktVolledig().velden.relevante_energieoplossingen.waarde;
    for (const sleutel of ['zon', 'carport']) {
      const oo = o.find((x) => x.sleutel === sleutel);
      assert.equal(
        oo.relevantie, RELEVANTIE.ONVOLDOENDE,
        `'${sleutel}' hoort op ONVOLDOENDE te staan: zonder dakoppervlak weten wij het niet, en `
        + 'ONVOLDOENDE is in RELEVANTIE precies de klasse "wij weten het niet en zeggen dat". '
        + 'ONDERZOEKEN zou suggereren dat één meting het antwoord geeft; hier ontbreekt een hele '
        + 'dataset.',
      );
      assert.match(oo.waarom, /dakoppervlak/);
    }
  });

  test('een verdeelde gemeente levert GEEN netbeheerder, met de weigering van de bestaande laag', () => {
    const u = verrijk(eerste(), { gemeenteInRegister: true, netbeheerder: netbeheerderstand({ mag: false }) });
    const n = u.velden.netbeheerder;
    assert.equal(
      n.stand, VELDSTAND.ONTBREEKT,
      'netbeheerderVoor() zegt dat deze gemeente meer dan één netbeheergebied raakt. Die weigering '
      + 'mag deze laag niet omzeilen: gemeten geldt zij voor 31 van de 342 gemeenten.',
    );
    assert.match(n.waarom, /meer dan één netbeheergebied/,
      'de reden moet de weigering van de bestaande laag LETTERLIJK doorgeven en niet herschrijven');
  });

  test('een netbeheerder die wél mag, is AFGELEID en niet FEIT', () => {
    const n = verrijktVolledig().velden.netbeheerder;
    assert.equal(
      n.stand, VELDSTAND.AFGELEID,
      'de netbeheerder is bepaald op de GEMEENTEgrens en niet op de terreingrens. Dat is een '
      + 'afleiding; hem FEIT noemen zou beloven dat hij op dit terrein is gemeten.',
    );
    assert.equal(n.herkomst, HERKOMSTKLASSE.AFGELEID);
    assert.match(n.let_op, /rand van een gemeente/,
      'het voorbehoud moet het geval noemen waarin de afleiding misgaat');
  });

  test('een initiatief in de gemeente wordt pas een terreinveld als het het terrein noemt', () => {
    const zonder = verrijk(eerste(), {
      gemeenteInRegister: true,
      initiatieven: initiatievenstand({ opTerrein: null }),
    });
    assert.equal(zonder.velden.lokale_initiatieven.stand, VELDSTAND.ONTBREEKT);
    assert.match(
      zonder.velden.lokale_initiatieven.waarom, /In de gemeente van dit terrein staan 1/,
      'het veld ontbreekt, en de reden moet TELLEN wat er in de gemeente wél is. Anders leest het '
      + 'als "er gebeurt daar niets", terwijl er een initiatief ligt waarvan alleen de locatie '
      + 'niet fijn genoeg is.',
    );
    const met = verrijk(eerste(), {
      gemeenteInRegister: true,
      initiatieven: initiatievenstand({ opTerrein: TERREIN_VOLLEDIG.naam }),
    });
    assert.equal(met.velden.lokale_initiatieven.stand, VELDSTAND.AFGELEID);
    assert.equal(met.velden.energy_hubs.stand, VELDSTAND.AFGELEID,
      "een initiatief van soort 'energy-hub' op dit terrein vult ook het energy-hubveld");
    assert.equal(met.velden.energy_hubs.waarde[0].soort, 'energy-hub');
  });

  test('een initiatief van een andere soort vult het energy-hubveld niet', () => {
    const u = verrijk(eerste(), {
      gemeenteInRegister: true,
      initiatieven: initiatievenstand({ opTerrein: TERREIN_VOLLEDIG.naam, soort: 'warmteprogramma' }),
    });
    assert.equal(u.velden.lokale_initiatieven.stand, VELDSTAND.AFGELEID);
    assert.equal(u.velden.energy_hubs.stand, VELDSTAND.ONTBREEKT,
      'een warmteprogramma is geen energy hub. §15 noemt ze als twee velden en dat moeten ze '
      + 'blijven.');
  });
});

/* ==========================================================================
   8 · DE GEMETEN VALLEN IN DE BRON
   ========================================================================== */
describe('de gemeten vallen in de bron worden afgevangen', () => {
  test('een startjaar buiten 1800–2060 wordt geweigerd in plaats van doorgegeven', () => {
    const mager = terreinOpRin(TERREIN_MAGER.rin, { register: register() });
    assert.equal(mager.start_jaar, 2, 'de toetsrij draagt met opzet een onmogelijk startjaar');
    const b = verrijk(mager, { gemeenteInRegister: true }).velden.bouwjaren;
    assert.equal(b.stand, VELDSTAND.ONTBREEKT);
    assert.equal(b.nabij.waarde, null,
      `START_JAAR = 2 is geen jaartal en mag dus geen waarde opleveren. Gemeten loopt dit veld van `
      + `2 tot 2028 en dragen 24 van de 3.646 terreinen een waarde buiten `
      + `${STARTJAAR_ONDERGRENS}–${STARTJAAR_BOVENGRENS}.`);
    assert.equal(b.nabij.stand, VELDSTAND.ONTBREEKT);
    assert.match(b.nabij.is_niet, /geen jaartal/);
  });

  test('een geldig startjaar reist mee als naburige meting, nooit als bouwjaar', () => {
    const b = verrijktVolledig().velden.bouwjaren;
    assert.equal(b.stand, VELDSTAND.ONTBREEKT, 'het bouwjaar van de PANDEN ontbreekt');
    assert.equal(b.nabij.waarde, 1978);
    assert.match(
      b.nabij.is_niet, /niet het bouwjaar van de panden/,
      'het startjaar van een terrein is een ander gegeven dan het bouwjaar van de panden erop. '
      + 'Zonder die zin wordt het binnen één leesronde het antwoord op de vraag die het niet '
      + 'beantwoordt.',
    );
  });

  test('een naam in hoofdletters wordt niet machinaal omgezet, maar wel gemeld', () => {
    const mager = terreinOpRin(TERREIN_MAGER.rin, { register: register() });
    const n = verrijk(mager, { gemeenteInRegister: true }).velden.naam;
    assert.equal(n.waarde, 'PROEFTERREIN ZUID', 'de bronwaarde blijft ongewijzigd');
    assert.match(
      n.let_op, /hoofdletters/,
      'de hoofdletters zijn gemeten bij 2.603 van de 3.641 kernnamen en bij 2.154 gemeentenamen. '
      + "Machinale titelzetting breekt Nederlandse namen ('s-Hertogenbosch, Oud-Beijerland), dus "
      + 'deze laag meldt het en zet niet om.',
    );
    assert.equal(verrijktVolledig().velden.naam.let_op, null,
      'een naam met kleine letters krijgt géén voorbehoud; anders staat er bij elk terrein een '
      + 'waarschuwing die niets zegt');
  });

  test('de werklocatiecode reist mee zonder verzonnen betekenis', () => {
    const s = verrijktVolledig().velden.bedrijfssectoren;
    assert.equal(s.stand, VELDSTAND.ONTBREEKT);
    assert.equal(s.nabij.waarde.code, 'B');
    assert.equal(
      s.nabij.waarde.betekenis, null,
      'er is in deze repository geen codeboek bij WLOC_TYPE. De code is een feit en de betekenis '
      + 'ontbreekt; een letter in woorden omzetten zonder codeboek is een verzinsel dat niemand '
      + 'kan weerleggen.',
    );
    assert.match(s.nabij.is_niet, /geen sectorverdeling/);
  });

  test('een RIN komt één keer in het register; een tweede voorkomen is een botsing', () => {
    const reg = register();
    assert.equal(reg.rin_botsingen.length, 0, 'het toetsregister draagt geen botsingen');
    assert.equal(reg.terreinen, 3);
    /* En de telling per gemeente selecteert echt. */
    assert.equal(terreinenVoorGemeente('0202', { register: reg }).length, 2);
    assert.equal(terreinenVoorGemeente('0014', { register: reg }).length, 1);
    assert.deepEqual(terreinenVoorGemeente('9999', { register: reg }), [],
      'een gemeente zonder terrein levert een lege lijst; dat is een antwoord en geen fout');
  });

  test('netto nul valt terug op bruto bij het sorteren, want IBIS schrijft onbekend als nul', () => {
    const rijen = terreinenVoorGemeente('0202', { register: register() });
    assert.equal(rijen[0].rin, TERREIN_VOLLEDIG.rin, 'het grootste terrein staat vooraan');
    assert.equal(rijen[1].ha_netto, 0);
    assert.equal(
      rijen[1].ha_bruto, 3,
      'een terrein met netto 0 en bruto 3 moet op bruto worden gewogen. `??` valt daar niet op '
      + 'terug — die val is in scripts/seo/haal-bewijs.mjs gemeten op NOORDERDOKKEN EO in '
      + 'Terneuzen en wordt hier niet opnieuw gemaakt.',
    );
  });
});

/* ==========================================================================
   9 · DE GEMETEN STAND VAN HET ECHTE REGISTER
   ========================================================================== */
describe('de gemeten stand van het echte register', () => {
  test('het getrackte bewijsbestand draagt 3.646 terreinen in 338 gemeenten', () => {
    const d = JSON.parse(readFileSync(echtBewijspad, 'utf8'));
    const codes = Object.keys(d.per_gemeente);
    const aantal = codes.reduce((s, c) => s + d.per_gemeente[c].length, 0);
    assert.equal(codes.length, 338,
      `${BEWIJSPAD} draagt ${codes.length} gemeenten en de getallen in de koppen van deze laag `
      + 'rekenen op 338. Verandert de bron, dan horen die koppen mee te veranderen.');
    assert.equal(aantal, 3646, `en ${aantal} terreinen in plaats van 3.646`);
    assert.deepEqual(d.peiljaren, { 2022: 311, 2024: 3335 });
  });

  test('het kenmerkenbestand draagt dezelfde terreinen, met meer attributen', () => {
    /* DIT IS DE KRUISCONTROLE. Twee onafhankelijke ophalingen van dezelfde WFS
       moeten hetzelfde aantal terreinen opleveren; een verschil betekent dat
       een van de twee een rij heeft laten vallen.

       Ligt het bestand er niet, dan is de terugval aan de orde en niet een
       rode toets: §15 verbiedt juist het blokkeren op één ontbrekende
       dataset. */
    if (!existsSync(echtKenmerkenpad)) {
      const reg = laadTerreinregister();
      assert.equal(reg.soort, REGISTERSOORT.BEWIJS_TERUGVAL,
        `${KENMERKENPAD} bestaat niet en het register valt niet terug. Draai `
        + '`node scripts/rapport/bedrijventerreinen/haal.mjs`, of repareer de terugval.');
      return;
    }
    const d = JSON.parse(readFileSync(echtKenmerkenpad, 'utf8'));
    const alle = Object.values(d.per_gemeente).flat();
    assert.equal(alle.length, 3646, `het kenmerkenbestand draagt ${alle.length} terreinen en het `
      + 'bewijsbestand 3.646. Twee ophalingen van dezelfde laag horen hetzelfde aantal te geven.');
    assert.equal(Object.keys(d.per_gemeente).length, 338);
    assert.equal(d.overgeslagen_zonder_gemeentesleutel, 88,
      'de 88 features met GEM_CODES = GM0000 moeten even vaak worden overgeslagen als in '
      + 'scripts/seo/haal-bewijs.mjs; een andere telling betekent twee sleutelregels');
    assert.equal(d.overgeslagen_buiten_register, 10);
    assert.equal(d.geometrie, null,
      'dit bestand draagt met opzet geen geometrie; staat er wel geometrie in, dan hoort de '
      + 'kostenalinea in bron.mjs te veranderen');
    assert.equal(d.attributen_in_de_bron, 56);

    const s = samenvatting(laadTerreinregister());
    assert.equal(s.soort, REGISTERSOORT.KENMERKEN);
    assert.equal(s.terreinen, 3646);
    assert.equal(s.gevuld.kern_naam, 3641,
      'de kern is §15-veld 4 (Woonplaats) en moet bij 3.641 van de 3.646 terreinen staan');
    assert.equal(s.gevuld.parkmanagement, 3144);
    assert.equal(s.gevuld.start_jaar, 2847);
    assert.equal(s.rin_botsingen, 0, 'geen enkel RIN mag twee keer voorkomen');
  });

  test('KANSREGELS zijn vijf regels die elk een gemeten telling noemen', () => {
    assert.equal(KANSREGELS.length, 5);
    for (const r of KANSREGELS) {
      assert.ok(r.wat && r.wat.length > 30, `kansregel '${r.sleutel}' legt niet uit wat de kans is`);
      assert.match(r.gemeten, /\d/, `kansregel '${r.sleutel}' noemt geen gemeten aantal. Zonder `
        + 'dat aantal weet een lezer niet of dit signaal zeldzaam of alledaags is.');
      assert.ok(r.oplossingen.length, `kansregel '${r.sleutel}' hangt aan geen enkele oplossing`);
      for (const o of r.oplossingen) {
        assert.ok(
          OPLOSSINGEN.some((x) => x.sleutel === o),
          `kansregel '${r.sleutel}' noemt oplossing '${o}' en die staat niet in OPLOSSINGEN van `
          + 'contracten.mjs. Deze laag houdt geen eigen oplossingenlijst bij.',
        );
      }
    }
  });
});

/* ==========================================================================
   10 · DE HELE GEMEENTE
   ========================================================================== */
describe('een gemeente in één aanroep', () => {
  test('verrijkGemeente levert elk terrein met zijn veertien velden en één terreinmeting', () => {
    const uit = verrijkGemeente('0202', {
      register: register(), gemeentenaam: 'Arnhem', gemeenteInRegister: true,
      netbeheerder: netbeheerderstand(),
    });
    assert.equal(uit.ok, true, uit.waarom);
    assert.equal(uit.aantal, 2);
    assert.equal(uit.terreinen.length, 2);
    for (const t of uit.terreinen) assert.equal(Object.keys(t.velden).length, 14);
    /* De terreinmeting is de som over de gemeente en hoort bij het
       GEBIEDSprofiel, niet bij één terrein. */
    assert.equal(uit.terreinmetingen.aantal, 2);
    assert.equal(uit.terreinmetingen.ha_bruto, 53);
    assert.equal(uit.terreinmetingen.ha_netto, 40);
    assert.deepEqual(uit.terreinmetingen.peiljaren, { 2024: 1, 2022: 1 },
      'de peiljaren reizen mee: RECHTEN.ibis maakt daar een voorwaarde van, en deze gemeente '
      + 'mengt twee peiljaren');
  });

  test('een gemeente zonder terreinen levert een reden en geen nul', () => {
    const m = terreinmetingen([]);
    assert.equal(m.aantal, 0);
    assert.match(
      m.waarom, /zonder terrein in IBIS/,
      'nul terreinen is geen ontbrekende meting maar een gemeente zonder terrein. Gemeten geldt '
      + 'dat voor 4 van de 342 gemeenten, en dat verschil hoort in de uitkomst te staan.',
    );
  });

  test('elk verrijkt terrein draagt zijn peiljaar en zijn credit', () => {
    const u = verrijktVolledig();
    assert.equal(u.peiljaar, 2024);
    assert.equal(u.credit, 'IBIS Bedrijventerreinen, Interprovinciaal Overleg');
    assert.match(u.voorwaarde, /peiljaar/);
    assert.match(u.voorbehoud[0], /Peiljaar 2024/,
      'het peiljaar staat vooraan in het voorbehoud, want RECHTEN.ibis eist hem bij elke '
      + 'vermelding');
    assert.ok(u.voorbehoud.some((v) => /geen energieverbruik/.test(v)),
      'het voorbehoud moet zelf zeggen dat er geen verbruik is gemeten én geen gerekend');
    assert.equal(u.mag.klantrapport, true, 'RECHTEN.ibis staat op klantrapport: true (CC-0)');
  });
});
