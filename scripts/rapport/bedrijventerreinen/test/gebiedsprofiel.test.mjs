/* ============================================================================
   TOETSEN · DE BEDRIJVENTERREINKANT VAN EEN GEBIEDSPROFIEL (§16)
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETSEN BESTAAN. §16 vraagt de bestaande gebiedsprofielen
   commercieel bruikbaar te maken, met onderscheid tussen feiten, afgeleide
   gegevens, indicatieve berekeningen en ontbrekende gegevens. De
   bedrijventerreinkant daarvan BESTAAT AL in `gebiedsprofielen/velden.mjs`:
   vier velden met OBJECTSOORT.TERREIN als noemer en route `ibis_register`.

   GEMETEN GAT, 3 december 2026: van de gemeenteprofielen in
   `data/gebiedsprofielen/gemeente/` draagt er GEEN ENKELE een gevuld
   `terreinen_aantal`. De velden bestaan, de landelijke bouw vult ze niet.

   Deze toetsen houden twee dingen tegen de code aan:

     1. deze laag levert het blok dat `maakGebiedsprofiel()` nodig heeft, en
        bouwt GEEN tweede profielvorm — de toets vergelijkt daarom met de
        bestaande bouwer en met het bestaande veldenboek;
     2. een bedrijventerreinprofiel draagt GEEN pandtelling en wél hectares,
        en elk vervallen veld zegt waarom. Dat is het onderscheid van §16 op
        de plek waar het zichtbaar wordt.
   ========================================================================== */
import { describe, test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { HERKOMST } from '../../bronnen.mjs';
import { OBJECTSOORT, ROUTES } from '../../gebiedsprofielen/bronmeting.mjs';
import { VELDEN as PROFIELVELDEN, vervallenVelden, gevuld } from '../../gebiedsprofielen/velden.mjs';
import { maakGebiedsprofiel, PROFIELVERSIE, voorRapportage, voorSeo } from '../../gebiedsprofielen/profiel.mjs';
import { bewaar, padVan } from '../../gebiedsprofielen/opslag.mjs';
import { maakGebied } from '../../gebieden/entiteiten.mjs';
import {
  laadTerreinregister, terreinenVoorGemeente, terreinOpRin,
  profielVoorTerrein, metTerreinen, terreinmetingen, ROUTE,
} from '../index.mjs';
import { zetRegisterNeer, TERREIN_VOLLEDIG, TERREIN_MAGER } from './hulp.mjs';

const REPOWORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

const omgeving = zetRegisterNeer();
after(() => omgeving.ruim());

const register = () => laadTerreinregister({
  kenmerkenpad: omgeving.kenmerkenpad, bewijspad: omgeving.bewijspad,
});

/** De vier terreinvelden die het bestaande veldenboek al draagt. */
const TERREINVELDEN = ['terreinen_aantal', 'terrein_ha_bruto', 'terrein_ha_netto', 'terrein_ha_uitgeefbaar'];

/* ==========================================================================
   1 · DE VIER VELDEN BESTAAN AL, EN WORDEN HIER GEBRUIKT
   ========================================================================== */
describe('de bedrijventerreinvelden van het bestaande veldenboek', () => {
  test('de vier velden staan in gebiedsprofielen/velden.mjs met de terreinen als noemer', () => {
    for (const sleutel of TERREINVELDEN) {
      const def = PROFIELVELDEN[sleutel];
      assert.ok(def, `veld '${sleutel}' staat niet in het veldenboek van de gebiedsprofielen. `
        + 'Deze laag mag er geen eigen veldenboek naast zetten; vul dat boek aan.');
      assert.equal(
        def.noemer_soort, OBJECTSOORT.TERREIN,
        `veld '${sleutel}' wordt tegen ${def.noemer_soort} afgezet in plaats van tegen TERREIN. `
        + 'Een hectaresom door een pandtelling delen is geen afronding maar een andere vraag.',
      );
    }
  });

  test('de route ibis_register belooft precies die vier velden en ontkent de pandvelden', () => {
    const r = ROUTES[ROUTE];
    assert.deepEqual([...r.vult].sort(), [...TERREINVELDEN].sort(),
      'de route moet dezelfde vier velden beloven als het veldenboek draagt; een verschil '
      + 'betekent dat een veld aan een route hangt die hem niet kan leveren');
    for (const kan_niet of ['panden_totaal', 'grondvlak_som_m2', 'dakoppervlak_som_m2']) {
      assert.ok(
        r.kan_niet.includes(kan_niet),
        `de route moet zelf zeggen dat zij '${kan_niet}' niet kan leveren. Dat is de ontbrekende `
        + 'terreingrens, en hij hoort op de plek te staan waar iemand een veld aan een route hangt.',
      );
    }
    assert.match(r.gemeten.let_op, /GEEN GEOMETRIE/,
      'de routemeting moet de ontbrekende geometrie noemen; dat is de ene dataset waarop vier '
      + '§15-velden wachten');
  });
});

/* ==========================================================================
   2 · EEN PROFIEL VOOR ÉÉN BEDRIJVENTERREIN
   ========================================================================== */
describe('een profiel voor één bedrijventerrein', () => {
  test('het profiel hangt aan een gebiedsentiteit van soort bedrijventerrein', () => {
    const rij = terreinOpRin(TERREIN_VOLLEDIG.rin, { register: register() });
    const p = profielVoorTerrein(rij, { peildatum: '2026-12-03' });
    assert.equal(p.ok, true, p.waarom);
    assert.equal(p.profiel.gebied.soort, 'bedrijventerrein');
    assert.equal(p.profiel.gebied.identificatie, TERREIN_VOLLEDIG.rin,
      'de identificatie is het RIN en niet de naam: een naam botst en is niet over peiljaren heen '
      + 'te vergelijken');
    assert.equal(p.profiel.gebied.ouder.soort, 'gemeente');
    assert.equal(p.profiel.gebied.ouder.identificatie, 'GM0202');
    assert.equal(
      p.profiel.gebied.jaargang, null,
      'het PEILJAAR van een terrein is geen JAARGANG van een gebiedsindeling. Zou het peiljaar in '
      + 'jaargang staan, dan deed een terrein uit 2022 zich voor als een gebiedsindeling van 2022.',
    );
    assert.equal(p.profiel.profielversie, PROFIELVERSIE,
      'het profiel moet de bestaande profielversie dragen; een eigen versie zou een tweede '
      + 'profielvorm zijn');
  });

  test('het peiljaar reist mee in het VELD en niet in de gebiedsentiteit — gemeten naad', () => {
    /* EEN GEMETEN NAAD, VASTGELEGD IN PLAATS VAN GEDICHT.
       `uitIbisTerrein()` in gebieden/entiteiten.mjs zet het peiljaar in
       `extra`, en `maakGebied()` bewaart dat veld ook. Maar
       `maakGebiedsprofiel()` neemt van de entiteit alleen zeven velden over
       (soort, identificatie, identificatie_jaargang, naam, jaargang, sleutel,
       ouder) en laat `extra` dus vallen.

       Dat is geen defect van deze laag en wordt hier niet omzeild met een
       eigen profielvorm: het peiljaar bereikt het profiel langs de andere
       weg, als voorbehoud bij het veld. RECHTEN.ibis eist het peiljaar bij
       elke vermelding, en zo staat het er.

       Wordt `extra` ooit wél overgenomen, dan valt deze toets om — en dan
       hoort dit commentaar te verdwijnen. */
    const rij = terreinOpRin(TERREIN_VOLLEDIG.rin, { register: register() });
    const p = profielVoorTerrein(rij);
    assert.equal(
      p.profiel.gebied.extra, undefined,
      'de gebiedsentiteit in een profiel draagt `extra` niet; maakGebiedsprofiel() neemt zeven '
      + 'velden over. Draagt hij het nu wél, dan kan het peiljaar daar worden gelezen en mag deze '
      + 'toets veranderen.',
    );
    assert.match(
      p.profiel.velden.terreinen_aantal.let_op, /2024/,
      'het peiljaar MOET het profiel bereiken, want RECHTEN.ibis maakt daar een voorwaarde van. Hij '
      + 'staat als voorbehoud bij het terreinveld; verdwijnt hij daar ook, dan staat er een '
      + 'IBIS-getal zonder peiljaar in een document.',
    );
  });

  test('het profiel draagt de hectares als FEIT en GEEN enkel pandgetal', () => {
    const rij = terreinOpRin(TERREIN_VOLLEDIG.rin, { register: register() });
    const p = profielVoorTerrein(rij);
    const v = p.profiel.velden;

    assert.equal(v.terreinen_aantal.vervallen, false);
    assert.equal(v.terreinen_aantal.waarde, 1);
    assert.equal(v.terreinen_aantal.herkomst, HERKOMST.VASTGESTELD_FEIT,
      'een hectare uit IBIS is een vastgesteld feit: hij is overgenomen en niet gerekend');
    assert.equal(v.terrein_ha_bruto.waarde, 50);
    assert.equal(v.terrein_ha_netto.waarde, 40);
    assert.match(v.terrein_ha_netto.dekking, /terreinen/,
      'de dekkingsregel moet het woord `terreinen` dragen en niet `panden`; dat is waar '
      + 'dubbeltelling ontstaat');
    assert.equal(v.terrein_ha_netto.route, ROUTE);

    assert.equal(
      v.panden_totaal.vervallen, true,
      'een bedrijventerreinprofiel mag GEEN pandtelling dragen. Zonder terreingrens is er geen '
      + 'polygoon om op te tellen, en een gemeentegetal is geen terreingetal.',
    );
    for (const sleutel of ['grondvlak_som_m2', 'dakoppervlak_som_m2', 'zon_geinstalleerd_kwp']) {
      assert.equal(v[sleutel].vervallen, true, `'${sleutel}' hoort te vervallen op een terrein`);
    }
  });

  test('elk vervallen veld in het profiel draagt een reden — dat is §16 op de plek zelf', () => {
    const rij = terreinOpRin(TERREIN_VOLLEDIG.rin, { register: register() });
    const p = profielVoorTerrein(rij);
    const vervallen = vervallenVelden(p.profiel.velden);
    assert.ok(vervallen.length >= 8, `er vervallen ${vervallen.length} velden; op een terrein `
      + 'zonder panden horen dat er minstens acht te zijn');
    for (const v of vervallen) {
      assert.ok(
        v.waarom && v.waarom.trim().length >= 20,
        `veld '${v.sleutel}' vervalt met de reden '${v.waarom}'. §16 eist het onderscheid tussen `
        + 'ontbrekende en aanwezige gegevens, en een lege reden maakt dat onderscheid onleesbaar.',
      );
    }
    assert.equal(gevuld(p.profiel.velden).length, 4,
      'er horen precies vier velden gevuld te zijn: de vier terreinvelden');
  });

  test('het profiel is te bewaren, ook zonder pandtelling', () => {
    const rij = terreinOpRin(TERREIN_VOLLEDIG.rin, { register: register() });
    const p = profielVoorTerrein(rij);
    const pad = padVan(p.profiel.gebied, { wortel: join(omgeving.map, 'profielen') });
    assert.equal(pad.ok, true, pad.waarom);
    const r = bewaar(p.profiel, { wortel: join(omgeving.map, 'profielen'), nu: '2026-12-03T00:00:00.000Z' });
    assert.equal(
      r.ok, true,
      `het profiel is niet te bewaren: ${r.waarom}. opslag.mjs weigert alleen een profiel ZONDER `
      + 'enig gevuld veld; een terreinprofiel heeft geen pandtelling en wél vier gevulde velden, '
      + 'en dat staat daar uitdrukkelijk zo in de code.',
    );
    assert.ok(existsSync(r.pad));
    const terug = JSON.parse(readFileSync(r.pad, 'utf8'));
    assert.equal(terug.gebied.soort, 'bedrijventerrein');
    assert.equal(terug.dekking.velden_gevuld, 4);
    assert.ok(terug.dataversie, 'het bewaarde profiel draagt een dataversie uit inhoudshash()');
    /* Een tweede keer bewaren verandert niets: dat is de voorwaarde waaronder
       de invalidatielaag kan zien dat er geen nieuwe meting is. */
    const twee = bewaar(p.profiel, { wortel: join(omgeving.map, 'profielen') });
    assert.equal(twee.ongewijzigd, true);
  });

  test('een terrein met netto nul levert nog steeds een bewaarbaar profiel', () => {
    const mager = terreinOpRin(TERREIN_MAGER.rin, { register: register() });
    const p = profielVoorTerrein(mager);
    assert.equal(p.ok, true, p.waarom);
    assert.equal(p.profiel.velden.terreinen_aantal.waarde, 1);
    assert.equal(
      p.profiel.velden.terrein_ha_bruto.waarde, 3,
      'bruto 3 ha blijft een feit, ook wanneer netto 0 is. IBIS schrijft een onbekend netto als 0 '
      + '(gemeten bij 14 terreinen met een gevulde bruto), dus een nul mag het profiel niet leeg '
      + 'maken.',
    );
    assert.ok(p.profiel.dekking.velden_gevuld >= 2);
  });
});

/* ==========================================================================
   3 · DE TERREINKANT VAN EEN GEMEENTEPROFIEL
   ========================================================================== */
describe('de terreinkant van een gemeenteprofiel', () => {
  test('metTerreinen voegt de vier velden toe zonder de rest aan te raken', () => {
    const ent = maakGebied({ soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem', jaargang: 2026 });
    const metingen = {
      panden_totaal: { waarde: 93276, route: 'bag_wfs_telling', methode: 'telling met resultType=hits' },
    };
    const zonder = maakGebiedsprofiel({ gebied: ent.gebied, metingen });
    const met = metTerreinen({
      gebied: ent.gebied, metingen,
      rijen: terreinenVoorGemeente('0202', { register: register() }),
    });
    assert.equal(met.ok, true, met.waarom);

    assert.equal(
      met.profiel.velden.panden_totaal.waarde, zonder.profiel.velden.panden_totaal.waarde,
      'de pandtelling mag door het toevoegen van de terreinkant niet veranderen. Zou zij dat wel '
      + 'doen, dan is hier een tweede profielbouwer ontstaan in plaats van één met een extra blok.',
    );
    assert.equal(
      zonder.profiel.velden.terreinen_aantal, undefined,
      'zonder terreinblok bestaat het veld niet. Dat is de gemeten stand van de 341 '
      + 'gemeenteprofielen op schijf, en precies het gat dat deze laag dicht.',
    );
    assert.equal(met.profiel.velden.terreinen_aantal.waarde, 2);
    assert.equal(met.profiel.velden.terrein_ha_bruto.waarde, 53);
    assert.equal(met.profiel.velden.terrein_ha_netto.waarde, 40);
    assert.equal(met.profiel.velden.terreinen_aantal.noemer.soort, OBJECTSOORT.TERREIN);
    assert.equal(
      met.profiel.velden.terreinen_aantal.noemer.van, 2,
      'de noemer van een terreingetal is het aantal TERREINEN en niet het aantal panden van de '
      + 'gemeente — ook niet wanneer die telling in hetzelfde profiel staat',
    );
    assert.match(met.profiel.velden.terreinen_aantal.let_op, /peiljaren/,
      'de peiljaren moeten als voorbehoud meereizen: RECHTEN.ibis maakt daar een voorwaarde van');
  });

  test('de rapportageprojectie draagt de terreinkant zonder de pandkant te verliezen', () => {
    const ent = maakGebied({ soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem', jaargang: 2026 });
    const met = metTerreinen({
      gebied: ent.gebied,
      metingen: { panden_totaal: { waarde: 93276, route: 'bag_wfs_telling', methode: 'telling' } },
      rijen: terreinenVoorGemeente('0202', { register: register() }),
    });
    const r = voorRapportage(met.profiel);
    assert.equal(r.status, 'GEMETEN', r.waarom);
    assert.equal(r.waarde.panden_totaal, 93276,
      'de pandtelling van de gemeente blijft in de rapportageprojectie staan; het terreinblok mag '
      + 'hem niet verdringen');

    /* DE SEO-PROJECTIE IS DE PLEK WAAR HET RECHT WORDT GETOETST, en de
       terreinvelden horen daar door te komen: RECHTEN.ibis staat op
       publiek: true. */
    const s = voorSeo(met.profiel);
    assert.equal(s.ok, true, s.waarom);
    const sleutels = s.velden.map((v) => v.sleutel);
    for (const sleutel of TERREINVELDEN) {
      assert.ok(
        sleutels.includes(sleutel),
        `veld '${sleutel}' komt niet door de SEO-projectie. RECHTEN.ibis staat op publiek: true, `
        + `dus de reden staat in geweerd: ${JSON.stringify(s.geweerd)}. Een terreinveld dat stil `
        + 'uit de publieke projectie verdwijnt, is een bronnaam die licentiepoort.mjs niet kan '
        + 'plaatsen.',
      );
    }
    assert.ok(
      s.credits.includes('IBIS Bedrijventerreinen, Interprovinciaal Overleg'),
      'de credit van IBIS is verplicht en moet in de creditlijst van de projectie staan',
    );
  });

  test('terreinmetingen somt de hectares en telt de peiljaren', () => {
    const rijen = terreinenVoorGemeente('0202', { register: register() });
    const m = terreinmetingen(rijen, { peildatum: '2026-12-03' });
    assert.equal(m.aantal, 2);
    assert.equal(m.ha_bruto, 53);
    assert.equal(m.ha_netto, 40, 'netto 40 + 0 = 40; een nul telt mee als nul en niet als ontbrekend');
    assert.equal(m.ha_uitgeefbaar, 8);
    assert.deepEqual(m.peiljaren, { 2024: 1, 2022: 1 });
    assert.equal(m.peildatum, '2026-12-03');
  });
});

/* ==========================================================================
   4 · HET GEMETEN GAT IN DE PROFIELEN OP SCHIJF
   ========================================================================== */
describe('het gemeten gat in de profielen op schijf', () => {
  test('de landelijke gemeenteprofielen dragen de terreinkant nog niet', () => {
    /* DEZE TOETS LEGT EEN GAT VAST EN VALT OM ZODRA HET WORDT GEDICHT — dat is
       de bedoeling. Op 3 december 2026 draagt geen van de gemeenteprofielen op
       schijf een gevuld `terreinen_aantal`: de velden bestaan in het
       veldenboek en de landelijke bouw in `meet.mjs` vult `metingen.terreinen`
       niet.

       Wordt deze toets rood, dan is die bouw aangepast en hoort de kop van
       `index.mjs` in deze map mee te veranderen. Draait zij in een checkout
       zonder profielen, dan heeft zij niets te melden en zegt zij dat. */
    const map = resolve(REPOWORTEL, 'data', 'gebiedsprofielen', 'gemeente');
    if (!existsSync(map)) return;
    const bestanden = readdirSync(map).filter((b) => b.endsWith('.json'));
    if (!bestanden.length) return;
    let metTerreinveld = 0;
    for (const b of bestanden) {
      const p = JSON.parse(readFileSync(join(map, b), 'utf8'));
      if (p.velden?.terreinen_aantal?.vervallen === false) metTerreinveld += 1;
    }
    assert.equal(
      metTerreinveld, 0,
      `${metTerreinveld} van de ${bestanden.length} gemeenteprofielen dragen nu een gevuld `
      + 'terreinen_aantal. Dat is goed nieuws en het betekent dat de landelijke bouw het '
      + 'terreinblok is gaan vullen. Werk deze toets bij én de alinea "HET GEMETEN GAT" in de kop '
      + 'van scripts/rapport/bedrijventerreinen/index.mjs, zodat de gemeten stand daar blijft '
      + 'kloppen.',
    );
    assert.ok(bestanden.length >= 300, `er liggen ${bestanden.length} gemeenteprofielen; de `
      + 'koppen van deze laag rekenen op ongeveer 341');
  });
});
