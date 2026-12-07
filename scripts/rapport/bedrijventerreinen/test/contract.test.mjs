/* ============================================================================
   TOETSEN · HET IBIS-IMPORTCONTRACT (INT-04, §53)
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETSEN BESTAAN. §15 eist "een volledig voorbereid
   IBIS-importcontract" en §53 noemt negen onderdelen die het moet dekken. Een
   contract dat alleen in een alinea staat, veroudert zonder dat iets rood
   wordt: iemand wijzigt een sleutel, iemand voegt een attribuut toe, en de
   alinea blijft staan.

   Daarom is het contract een datastructuur, en daarom staan deze toetsen
   erop. Zij controleren drie dingen:

     1. het contract is COMPLEET — alle negen onderdelen van §53 zitten erin;
     2. het contract noemt de GEMETEN toegangsstand en claimt geen aanvraag.
        Dit is het gevoeligste punt van deze hele laag: de opdrachtformulering
        gaat uit van "wanneer IBIS-toegang ontbreekt", en gemeten werkt de
        attribuutkant van de WFS wél. Een contract dat beweert dat er geen
        toegang is, zou dus onwaar zijn; een contract dat beweert dat de import
        compleet is, ook. Beide beweringen worden hier getoetst;
     3. de afbeelding van de attributen naar de registervelden klopt met het
        bestand dat `haal.mjs` wegschrijft. Dat is de enige manier waarop een
        gewijzigde spelling zichtbaar botst in plaats van stil een leeg veld
        op te leveren.

   Geen van deze toetsen raakt het netwerk.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { RECHTEN, STATUS } from '../../bronnen.mjs';
import { ROUTES } from '../../gebiedsprofielen/bronmeting.mjs';
import { SOORTEN, STELSELS } from '../../gebieden/stelsels.mjs';
import {
  IMPORTCONTRACT, ATTRIBUTEN, VALLEN, BRONNAAM, ROUTE, KENMERKENPAD, BEWIJSPAD,
  beoordeelLevering,
} from '../bron.mjs';
import { GEVRAAGDE_ATTRIBUTEN, uitFeature } from '../haal.mjs';

const REPOWORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

/* ==========================================================================
   1 · IS HET CONTRACT COMPLEET?
   ========================================================================== */
describe('het importcontract is compleet', () => {
  test('alle negen onderdelen van §53 staan erin', () => {
    /* §53 noemt: importcontract, geografische koppeling, identificaties,
       duplicaatcontrole, actualisatie, versiebeheer, bedrijventerreinprofielen,
       rapportages, SEO en Commercial Intelligence. De laatste vier zijn
       AFNEMERS; die staan in één lijst omdat zij alle vier dezelfde vraag
       beantwoorden: wie hangt eraan. */
    for (const onderdeel of [
      'kanaal', 'toegang', 'recht', 'identificatie', 'geografische_koppeling',
      'duplicaatcontrole', 'actualisatie', 'versiebeheer', 'gedeeltelijke_levering',
      'afnemers', 'leveringseisen',
    ]) {
      assert.ok(
        IMPORTCONTRACT[onderdeel],
        `het importcontract mist '${onderdeel}'. §53 noemt dit onderdeel bij naam; zonder dat `
        + 'onderdeel is het contract niet "volledig voorbereid" en kan een levering er niet aan '
        + 'worden gehouden.',
      );
    }
    assert.ok(IMPORTCONTRACT.versie, 'een contract zonder versie is niet te vergelijken met de vorige');
    assert.ok(IMPORTCONTRACT.opgesteld, 'en zonder datum niet te plaatsen in de tijd');
  });

  test('het contract noemt de vier afnemersgroepen die §53 eist', () => {
    const watten = IMPORTCONTRACT.afnemers.map((a) => a.wat);
    for (const nodig of ['bedrijventerreinprofielen', 'rapportages', 'SEO', 'Commercial Intelligence']) {
      assert.ok(
        watten.includes(nodig),
        `§53 eist dat het contract '${nodig}' als afnemer noemt en die staat niet in de lijst. `
        + 'Een afnemer die niet in het contract staat, merkt een gewijzigde levering als laatste.',
      );
    }
  });

  test('elk afnemerspad bestaat werkelijk op schijf', () => {
    for (const a of IMPORTCONTRACT.afnemers) {
      const pad = resolve(REPOWORTEL, a.waar);
      assert.ok(
        existsSync(pad),
        `het contract noemt '${a.waar}' als afnemer van '${a.wat}' en dat bestand bestaat niet. `
        + 'Een contract dat naar een verdwenen bestand wijst, is erger dan geen contract: het '
        + 'belooft een keten die er niet is.',
      );
    }
  });

  test('het contract eist bij een levering wat er vandaag ontbreekt', () => {
    const eisen = IMPORTCONTRACT.leveringseisen.join(' | ');
    assert.match(eisen, /geometrie/i,
      'de terreingrens is de ene ontbrekende dataset waarop vier van de veertien velden wachten; '
      + 'een levering die haar niet brengt, verandert niets, en dat hoort in de eisen te staan');
    assert.match(eisen, /codeboek/i,
      'zonder codeboek blijven WLOC_TYPE en OORZ_OUD letters zonder betekenis');
    assert.match(eisen, /peiljaar/i, 'RECHTEN.ibis maakt het peiljaar een voorwaarde');
    assert.match(eisen, /GM0000/,
      'de 88 features zonder gemeentesleutel zijn een gemeten gat; de levering hoort te zeggen of '
      + 'dat terrein in meer gemeenten ligt, in geen, of een invoerfout is');
    assert.match(eisen, /licentieverklaring/i,
      'de CC-0 rust nu uitsluitend op het registerrecord en niet op het endpoint zelf; dat is een '
      + 'zwakke plek en die hoort in de eisen');
  });
});

/* ==========================================================================
   2 · DE TOEGANGSSTAND, GEMETEN EN NIET AANGENOMEN
   ========================================================================== */
describe('het contract zegt zelf hoe de toegang ervoor staat', () => {
  test('de attribuutkant staat op GEMETEN met de twee verzoeken erbij', () => {
    const t = IMPORTCONTRACT.toegang;
    assert.equal(
      t.attribuutkant, STATUS.GEMETEN,
      'de attribuutkant van de IBIS-WFS is op 3 december 2026 met twee read-only verzoeken '
      + 'gemeten en gaf twee keer HTTP 200. Het contract mag dus NIET beweren dat IBIS-toegang '
      + 'ontbreekt — dat zou een verzinsel zijn, ook al staat het zo in de opdrachtformulering.',
    );
    assert.match(t.attribuutkant_waarom, /HTTP 200/, 'met de gemeten statuscode erbij');
    assert.match(t.attribuutkant_waarom, /DescribeFeatureType/);
    assert.match(t.attribuutkant_waarom, /56/, 'en het gemeten aantal attributen');
  });

  test('de geometrie en de rechtstreekse levering staan op ONBEKEND, met hun reden', () => {
    const t = IMPORTCONTRACT.toegang;
    assert.equal(t.geometrie, STATUS.ONBEKEND);
    assert.match(t.geometrie_waarom, /the_geom/,
      'de reden moet het attribuut bij naam noemen; anders weet een lezer niet wat hij moet '
      + 'opvragen');
    assert.match(t.geometrie_waarom, /1\.871 B|7,0 MB/,
      'en de GEMETEN omvang, want de keuze om haar niet te oogsten is een keuze over repogrootte '
      + 'en moet met een getal te wegen zijn');
    assert.equal(t.rechtstreekse_levering, STATUS.ONBEKEND);
    assert.match(
      t.rechtstreekse_levering_waarom, /GEEN aanvraag/,
      'het contract moet zelf zeggen dat er geen aanvraag is gedaan. §5 van de opdracht verbiedt '
      + 'externe aanvraagmails, en een contract dat daarover zwijgt laat de volgende lezer denken '
      + 'dat er een aanvraag loopt.',
    );
    assert.match(t.rechtstreekse_levering_waarom, /§5/);
    assert.equal(t.codeboek, STATUS.ONBEKEND);
  });

  test('het recht komt uit RECHTEN.ibis en staat hier niet opnieuw opgeschreven', () => {
    assert.equal(IMPORTCONTRACT.recht.sleutel, 'ibis');
    assert.equal(
      IMPORTCONTRACT.recht.positie, RECHTEN.ibis,
      'het contract moet NAAR RECHTEN.ibis verwijzen en niet een eigen kopie van de rechten '
      + 'dragen. Twee plekken waar een recht kan staan, betekent dat er geen plek meer is waar het '
      + 'staat — zie de kop van RECHTEN in bronnen.mjs.',
    );
    assert.equal(IMPORTCONTRACT.recht.credit_verplicht, true);
    assert.equal(IMPORTCONTRACT.recht.voorwaarde, RECHTEN.ibis.voorwaarde);
    assert.match(IMPORTCONTRACT.recht.voorwaarde, /peiljaar/);
  });

  test('de grondprijzen worden uitdrukkelijk NIET overgenomen', () => {
    const niet = IMPORTCONTRACT.recht.niet_overnemen;
    assert.deepEqual(niet, ['MN_VPRIJS', 'MX_VPRIJS', 'MN_EPRIJS', 'MX_EPRIJS'],
      'de vier prijsattributen van IBIS horen in geen enkel Vibe-document: §55 scheidt vijf '
      + 'prijsklassen en een prijs van een derde hoort in geen daarvan');
    for (const attribuut of niet) {
      const a = ATTRIBUTEN.find((x) => x.bron === attribuut);
      assert.ok(a, `${attribuut} staat niet in de attribuutlijst`);
      assert.equal(
        a.naar, null,
        `${attribuut} staat op de niet-overnemen-lijst en wordt tóch naar '${a.naar}' afgebeeld. `
        + 'Twee plekken die het tegenovergestelde zeggen is erger dan één plek die zwijgt.',
      );
    }
  });
});

/* ==========================================================================
   3 · DE ATTRIBUUTAFBEELDING
   ========================================================================== */
describe('de afbeelding van attributen naar registervelden', () => {
  test('het contract kent alle 56 gemeten attributen van de laag', () => {
    assert.equal(
      ATTRIBUTEN.length, 56,
      `het contract kent ${ATTRIBUTEN.length} attributen en DescribeFeatureType gaf op `
      + '3 december 2026 56. Is de laag gewijzigd, dan hoort die wijziging hier te staan met de '
      + 'nieuwe meetdatum erbij — niet stil opgelost.',
    );
    const namen = ATTRIBUTEN.map((a) => a.bron);
    assert.equal(new Set(namen).size, 56, 'geen attribuut mag twee keer in de lijst staan');
    for (const a of ATTRIBUTEN) {
      assert.ok(a.type, `attribuut ${a.bron} draagt geen type uit het schema`);
      assert.ok(
        a.naar || a.waarom,
        `attribuut ${a.bron} wordt niet afgebeeld EN zegt niet waarom niet. Een attribuut dat `
        + 'zonder reden wegvalt, is niet te onderscheiden van een attribuut dat vergeten is.',
      );
    }
  });

  test('elk afgebeeld attribuut wordt door haal.mjs werkelijk opgevraagd', () => {
    const gevraagd = new Set(GEVRAAGDE_ATTRIBUTEN);
    for (const a of ATTRIBUTEN.filter((x) => x.naar)) {
      assert.ok(
        gevraagd.has(a.bron),
        `het contract beeldt ${a.bron} af op registerveld '${a.naar}', maar haal.mjs vraagt dat `
        + 'attribuut niet op. Dan levert het veld altijd null, en dat leest als "de bron weet het '
        + 'niet" terwijl wij het niet hebben gevraagd. Vul GEVRAAGDE_ATTRIBUTEN in haal.mjs aan.',
      );
    }
  });

  test('uitFeature levert precies de registervelden die het contract belooft', () => {
    /* Eén kunstmatige feature met alle gevraagde attributen erin, zodat de
       afbeelding zelf wordt gedraaid en niet alleen gelezen. */
    const ruw = {};
    for (const naam of GEVRAAGDE_ATTRIBUTEN) ruw[naam] = naam === 'VOL' || naam === 'PARK_MGT' || naam === 'VEROUDERD' || naam === 'MILIEUZONE' ? 'JA' : '1';
    ruw.RIN_NUMMER = '123';
    const rij = uitFeature(ruw);
    for (const a of ATTRIBUTEN.filter((x) => x.naar)) {
      assert.ok(
        a.naar in rij,
        `het contract belooft registerveld '${a.naar}' (uit ${a.bron}) en uitFeature() levert hem `
        + 'niet. De afbeelding in bron.mjs en de omzetting in haal.mjs moeten hetzelfde zeggen.',
      );
    }
    const belooft = new Set(ATTRIBUTEN.filter((x) => x.naar).map((x) => x.naar));
    for (const sleutel of Object.keys(rij)) {
      assert.ok(
        belooft.has(sleutel),
        `uitFeature() levert registerveld '${sleutel}' en het contract belooft hem niet. Een veld `
        + 'dat niet in het contract staat, hangt aan geen enkel bronattribuut.',
      );
    }
    assert.ok(!('pk_uid' in rij),
      'PK_UID is een interne tabelsleutel van de GeoServer-uitgave en geen identiteit van het '
      + 'terrein; hij hoort niet in het register');
  });

  test("de ja-nee-velden lezen 'X' niet als een ontkenning", () => {
    assert.equal(uitFeature({ RIN_NUMMER: '1', PARK_MGT: 'JA' }).parkmanagement, true);
    assert.equal(uitFeature({ RIN_NUMMER: '1', PARK_MGT: 'NEE' }).parkmanagement, false);
    assert.equal(
      uitFeature({ RIN_NUMMER: '1', PARK_MGT: 'X' }).parkmanagement, null,
      "'X' betekent in deze bron 'niet van toepassing of niet ingevuld'. Hem als false lezen zou "
      + '502 terreinen zonder parkmanagement-antwoord veranderen in 502 terreinen ZONDER '
      + 'parkmanagement, en dat is een bewering die de bron niet doet.',
    );
    assert.equal(uitFeature({ RIN_NUMMER: '1' }).parkmanagement, null);
  });
});

/* ==========================================================================
   4 · DE IDENTIFICATIE EN DE DUPLICAATCONTROLE
   ========================================================================== */
describe('de identificatie en de duplicaatcontrole', () => {
  test('het terrein wordt geïdentificeerd met het stelsel dat de gebiedenlaag al kent', () => {
    assert.equal(IMPORTCONTRACT.identificatie.terrein.veld, 'RIN_NUMMER');
    assert.equal(
      IMPORTCONTRACT.identificatie.terrein.stelsel, STELSELS.IBIS_RIN,
      'het contract moet het stelsel noemen zoals STELSELS in gebieden/stelsels.mjs het kent. Een '
      + 'eigen naam zou een tweede identiteitsbegrip opleveren naast het bestaande.',
    );
    assert.equal(SOORTEN.bedrijventerrein.stelsel, STELSELS.IBIS_RIN);
    assert.equal(SOORTEN.bedrijventerrein.ouder_soort, 'gemeente');
    assert.equal(
      SOORTEN.bedrijventerrein.nest, false,
      'een bedrijventerrein hoort NIET in de statistische nestketen: het ligt in een gemeente maar '
      + 'is geen onderverdeling ervan, en twee terreinen in één gemeente mogen niet worden '
      + 'opgeteld alsof zij die gemeente vullen',
    );
    assert.equal(IMPORTCONTRACT.identificatie.terrein.gemeten_uniek, 3646);
    assert.equal(IMPORTCONTRACT.identificatie.terrein.gemeten_van, 3646);
  });

  test('de duplicaatcontrole gaat op RIN en nadrukkelijk niet op naam', () => {
    const d = IMPORTCONTRACT.duplicaatcontrole;
    assert.equal(d.sleutel, 'RIN_NUMMER');
    assert.match(
      d.naam_is_geen_sleutel, /3\.595/,
      'de naam is geen sleutel, en het contract moet dat met het gemeten getal zeggen: 3.595 '
      + 'unieke namen over 3.646 terreinen, dus ontdubbelen op naam laat 51 terreinen verdwijnen',
    );
    assert.ok(d.peiljaar_is_geen_jaargang,
      'twee rijen met hetzelfde RIN en een ander peiljaar zijn twee VERSIES en geen duplicaat; het '
      + 'contract moet dat onderscheid maken, want de laag mengt 2022 en 2024');
  });

  test('het register zit in de routetabel van de gebiedsprofielen', () => {
    assert.ok(ROUTES[ROUTE], `route '${ROUTE}' staat niet in ROUTES van bronmeting.mjs`);
    assert.equal(
      ROUTES[ROUTE].bronnaam, BRONNAAM,
      'de bronnaam moet gelijk zijn aan de naam in de routetabel; `licentiepoort.mjs` plaatst een '
      + 'bron op die naam en weigert een document met een bron die hij niet kan plaatsen',
    );
    assert.ok(
      ROUTES[ROUTE].kan_niet.includes('panden_totaal'),
      'de route moet zelf zeggen dat zij geen pandtelling kan leveren. Dat is de ontbrekende '
      + 'geometrie, en zij hoort op de plek te staan waar iemand een veld aan een route hangt.',
    );
  });
});

/* ==========================================================================
   5 · DE GEDEELTELIJKE LEVERING — §15 LETTERLIJK
   ========================================================================== */
describe('een gedeeltelijke levering blokkeert niet alles', () => {
  test('vier attributen zijn hard, de rest is zacht', () => {
    assert.deepEqual(IMPORTCONTRACT.gedeeltelijke_levering.harde_eis,
      ['RIN_NUMMER', 'GEM_CODES', 'PLAN_NAAM', 'JAAR']);
    assert.match(IMPORTCONTRACT.gedeeltelijke_levering.regel, /per ATTRIBUUT/,
      '§15 verbiedt het blokkeren van de hele functionaliteit op één ontbrekende dataset, dus de '
      + 'beoordeling gaat per attribuut en niet over de levering als geheel');
    assert.match(IMPORTCONTRACT.gedeeltelijke_levering.bij_minder_rijen, /3\.646/,
      'minder rijen dan het huidige register is óf een herindeling óf een halve levering; het '
      + 'contract moet het huidige aantal noemen om dat verschil te kunnen zien');
  });

  test('een levering zonder een van de vier harde attributen wordt geheel geweigerd', () => {
    for (const weg of ['RIN_NUMMER', 'GEM_CODES', 'PLAN_NAAM', 'JAAR']) {
      const rest = IMPORTCONTRACT.gedeeltelijke_levering.harde_eis.filter((a) => a !== weg);
      const r = beoordeelLevering(rest);
      assert.equal(
        r.bruikbaar, false,
        `een levering zonder ${weg} wordt doorgelaten. Zonder RIN is er geen identiteit, zonder `
        + 'GEM_CODES geen gebiedskoppeling, zonder PLAN_NAAM geen leesbaar terrein en zonder JAAR '
        + 'geen peiljaar — en RECHTEN.ibis eist het peiljaar bij elke vermelding.',
      );
      assert.match(r.waarom, new RegExp(weg), 'de weigering moet het ontbrekende attribuut noemen');
    }
  });

  test('een levering met de vier harde attributen is bruikbaar, met de gaten erbij', () => {
    const r = beoordeelLevering(['RIN_NUMMER', 'GEM_CODES', 'PLAN_NAAM', 'JAAR']);
    assert.equal(r.bruikbaar, true,
      'vier attributen zijn genoeg om terreinen te identificeren en aan een gemeente te hangen. '
      + 'Alles weigeren omdat de andere 33 ontbreken, is precies het blokkeren dat §15 verbiedt.');
    assert.ok(r.ontbreekt.length > 20,
      'maar de levering moet wél opsommen wat er ontbreekt; een bruikbare levering is niet een '
      + 'complete levering');
    assert.ok(r.ontbreekt.includes('KERN_NAAM'), 'en de woonplaats staat dan in die lijst');
  });

  test('een volledige levering ontbreekt niets, en een onbekend attribuut wordt gemeld', () => {
    const vol = beoordeelLevering(ATTRIBUTEN.map((a) => a.bron));
    assert.equal(vol.bruikbaar, true);
    assert.deepEqual(vol.ontbreekt, []);
    assert.deepEqual(vol.onbekend, []);
    const met = beoordeelLevering([...ATTRIBUTEN.map((a) => a.bron), 'NIEUW_VELD']);
    assert.deepEqual(
      met.onbekend, ['NIEUW_VELD'],
      'een attribuut dat het contract niet kent, moet worden GEMELD en niet genegeerd: het kan '
      + 'precies het veld zijn waarop een §15-kenmerk wacht.',
    );
  });
});

/* ==========================================================================
   6 · DE GEMETEN VALLEN STAAN VASTGELEGD
   ========================================================================== */
describe('de gemeten vallen in de bron staan vastgelegd', () => {
  test('elke val draagt een code, een meting met een getal en een gevolg', () => {
    assert.ok(VALLEN.length >= 8, `er staan ${VALLEN.length} vallen vastgelegd; in deze ronde zijn `
      + 'er acht gemeten');
    const codes = VALLEN.map((v) => v.code);
    assert.equal(new Set(codes).size, codes.length, 'elke val heeft een eigen code');
    for (const v of VALLEN) {
      assert.match(v.code, /^V\d+$/, `valcode '${v.code}' volgt niet de vorm V1, V2, …`);
      assert.match(
        v.gemeten, /\d/,
        `val ${v.code} ('${v.wat}') noemt geen getal. Een val zonder meting is een vermoeden, en `
        + 'een vermoeden hoort niet in een contract.',
      );
      assert.ok(v.gevolg && v.gevolg.length > 30,
        `val ${v.code} zegt niet wat de code ermee DOET; dan is hij een notitie en geen regel`);
    }
  });

  test('de kolomverschuiving en de onmogelijke jaartallen staan erin', () => {
    const tekst = VALLEN.map((v) => `${v.wat} ${v.gemeten} ${v.gevolg}`).join(' | ');
    assert.match(tekst, /277/,
      'de 277 terreinen met een statuswaarde in de fasekolom zijn een gemeten brondefect; wie dat '
      + 'niet weet, leest "GEACCORDEERD" als een planfase');
    assert.match(tekst, /GM0000/);
    assert.match(tekst, /2\.603/, 'de hoofdletters in KERN_NAAM, met hun telling');
    assert.match(tekst, /start_jaar|START_JAAR/);
  });

  test('de twee padliteralen wijzen naar bestaande of te maken bestanden', () => {
    assert.ok(
      existsSync(resolve(REPOWORTEL, BEWIJSPAD)),
      `${BEWIJSPAD} is getrackt materiaal en moet bestaan; hij is de terugval van deze laag`,
    );
    const d = JSON.parse(readFileSync(resolve(REPOWORTEL, BEWIJSPAD), 'utf8'));
    assert.equal(d.scope, 'BEDRIJVENTERREIN');
    assert.match(KENMERKENPAD, /^data\//,
      'het kenmerkenpad moet een RELATIEVE literaal blijven: scripts/sync/codelezer.mjs leidt de '
      + 'datasets uit padliteralen af, en een samengesteld pad verdwijnt uit de '
      + 'afhankelijkheidsgraaf');
  });
});
