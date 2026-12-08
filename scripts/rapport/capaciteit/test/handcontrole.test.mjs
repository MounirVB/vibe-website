/* ============================================================================
   TOETS — DE DRIE HANDMATIGE VERGELIJKINGEN MET DE OFFICIËLE BRON
   ----------------------------------------------------------------------------
   Een HTTP 200 is geen bewijs van juiste verwerking. Op 30 november 2026 zijn
   drie uitkomsten van de keten met de hand nagelopen: de ruwe regels zijn uit
   de gedownloade exportbestanden gehaald met `grep` en een los
   Python-script — dus BUITEN de code die hier wordt getoetst om — en daarna
   vergeleken met de officiële definitie- en FAQ-pagina's van de
   capaciteitskaart.

   Dit bestand bevriest die vergelijking. De verwachte waarden hieronder zijn
   met de hand overgenomen uit de ruwe CSV-regels; de testinvoer is diezelfde
   regel, letterlijk. Verandert de verwerking, dan valt deze toets om — en dat
   is het hele doel.

   DE DRIE GEVALLEN EN WAT ZIJ AANTONEN:

     6441CV  de RNB meldt GEEN tekort en TenneT WEL. Toont aan dat de
             netvlakken niet mogen worden samengevoegd, en dat de afleiding de
             gepubliceerde regel van de bron volgt.
     7532CC  het congestiegebied van TenneT is voor afname een ANDER gebied dan
             voor invoeding, en de wachtrij is gepubliceerd terwijl het aantal
             verzoeken ontbreekt. Toont aan dat richting en veld los staan.
     7471AA  TenneT staat voor AFNAME op geel en voor INVOEDING op rood, in
             één en dezelfde rij. En precies zo publiceert de bron haar
             cijfers: de afnamekolommen zijn leeg en de invoedingskolommen
             dragen 675 / 710 / 80 MW en 3 verzoeken. Toont aan dat de
             FAQ-regel RICHTINGSGEBONDEN is, en dat een leeg veld ONBEKEND
             wordt en geen nul.

   ───────────────────────── HERMETEN OP 2026-11-30, 20:5x UTC ───────────────
   De vier exportbestanden zijn in déze ronde opnieuw opgehaald en de ruwe
   regels zijn regel voor regel vergeleken met wat hieronder staat. Uitkomst:
   congestie_pc6.csv, tennetcongestie.csv en voedingsgebieden.csv kwamen
   letterlijk overeen; de drie regels uit tennetgebieden.csv NIET — zie de
   aantekening bij `TENNETGEBIEDEN_RUW`. Die zijn vervangen door de hele
   bronregel, met een digesttoets eronder.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { STATUS } from '../../bronnen.mjs';
import {
  gebiedsstatusVoorPostcode, bestandenUitRijen, parseerCsv,
  RICHTING, NETVLAK, WAARDESOORT,
} from '../index.mjs';

/* ─────────────────── DE RUWE REGELS, LETTERLIJK UIT DE EXPORT ──────────────
   Overgenomen met `grep -E '^(6441CV|7532CC|7471AA);' congestie_pc6.csv` en
   `grep -E '^(TRBK|ESDV|GO);' voedingsgebieden.csv` op 2026-11-30, 19:3x UTC.
   OPNIEUW NAGELOPEN op 2026-11-30, 20:5x UTC tegen verse exports: deze drie
   blokken kwamen karakter voor karakter overeen met de bron. */

const PC6_RUW = [
  'postcode;afname;opwek;voedingsgebied_id;voedingsgebied_naam;tennet_id;RNB_postcode;Gemeentecode;Gemeentenaam;provincie',
  '6441CV;0;0;TRBK;TRBK Treebeek;Station Treebeek 150 kV;Enexis;899,0;Brunssum;Limburg',
  '7532CC;3;0;ESDV;ESDV Enschede Vechtstraat;Station Enschede Vechtstraat 110 kV;Enexis;153,0;Enschede;Overijssel',
  '7471AA;1;1;GO;GO - Goor;Station Goor 110 kV;Coteq;1735,0;Hof van Twente;Overijssel',
].join('\n');

const TENNETCONGESTIE_RUW = [
  'tennet_id;congestiegebied_afname;congestiegebied_opwek;afname;opwek',
  'Station Treebeek 150 kV;Limburg;Limburg;3;3',
  'Station Enschede Vechtstraat 110 kV;Enschede;Hengelo;3;3',
  'Station Goor 110 kV;Hengelo;Hengelo;1;3',
].join('\n');

const VOEDINGSGEBIEDEN_RUW = [
  'voedingsgebied_id;jaar;aanwezige_transportcapaciteit_invoeding;aanwezige_transportcapaciteit_afname;'
  + 'benodigde_transportcapaciteit_invoeding;benodigde_transportcapaciteit_afname;'
  + 'unieke_verzoeken_invoeding;unieke_verzoeken_afname;wachtrij_invoeding;wachtrij_afname;'
  + 'voorspelde_capaciteit_invoeding;voorspelde_capaciteit_afname;info;congestie_url;'
  + 'jaartal_opgelost_invoeding;jaartal_opgelost_afname;start;eind;kwartaal;RNB;provincie',
  'TRBK;2026;54,86;65,84;34,64783582867189;59,63892653477586;20,0;44,0;45,319;13,513;;;;'
  + 'https://www.enexis.nl/zakelijk/netcapaciteit/congestie/congestie-onderzoeken;;;;;;Enexis;Limburg',
  'ESDV;2026;62,43;64,46;15,9370558564064;38,77109063396811;17,0;20,0;2,89;5,87;;;;'
  + 'https://www.enexis.nl/zakelijk/netcapaciteit/congestie/congestie-onderzoeken;2026,0;2026,0;;;;Enexis;Overijssel',
  'GO;2026;72,2;72,2;52,8734916422684;42,04385826467425;21,0;37,0;48,431000000000004;4,486;;;;'
  + 'https://www.enexis.nl/zakelijk/netcapaciteit/congestie/congestie-onderzoeken;2030,0;2026,0;;;;Coteq, Enexis;Overijssel',
].join('\n');

/* ─────────── DRIE VAN DE 23 RIJEN UIT tennetgebieden.csv, VOLUIT ───────────
   ALLE 23 KOLOMMEN, LETTERLIJK, in de volgorde en de volgorde van het bestand.
   Opnieuw opgehaald en overgenomen op 2026-11-30, 20:5x UTC, met:

     curl -sS -L -A 'vibe-report-engine/0.1 (capaciteitskaart-meting; read-only)' \
       'https://capaciteitskaart.netbeheernederland.nl/api/download/tennetgebieden.csv?_=<ts>' \
       | grep -E ';(Limburg|Enschede|Hengelo);'

   Die grep geeft op dit bestand precies drie regels; `congestiegebied` is
   kolom 20 en in geen enkele andere kolom staat een van deze drie namen.

   WAAROM VOLUIT EN NIET MEER EEN KOLOMSUBSET. De eerdere versie van dit
   bestand droeg een zelfgekozen kolomsubset, en in die bewerking zijn de
   INVOEDINGSWAARDEN van Limburg en Hengelo weggevallen: Hengelo stond hier
   als `Hengelo;2026,0;;;;;;;;;;;;` met de aantekening "alle capaciteitsvelden
   leeg", terwijl de bron voor invoeding 675 MW aanwezig, 710 MW benodigd,
   80 MW wachtrij, 3 verzoeken en oplossingsjaar 2036 publiceert. Een
   handcontrole die op een bewerkte regel rust, controleert niets. Daarom nu de
   hele regel, en een digesttoets onderaan die elke volgende bewerking rood
   maakt. */
const TENNETGEBIEDEN_RUW = [
  'aanwezige_transportcapaciteit_afname;benodigde_transportcapaciteit_afname;'
  + 'voorspelde_capaciteit_afname;wachtrij_afname;unieke_verzoeken_afname;afname_beperking;'
  + 'afname_tso_limiet;aanwezige_transportcapaciteit_invoeding;'
  + 'benodigde_transportcapaciteit_invoeding;voorspelde_capaciteit_invoeding;wachtrij_invoeding;'
  + 'unieke_verzoeken_invoeding;opwek_beperking;opwek_tso_limiet;start;eind;jaar;kwartaal;info;'
  + 'congestiegebied;jaartal_opgelost_afname;jaartal_opgelost_invoeding;congestie_url',
  '239,0;299,0;;200,0;;;;;;;;;;;;;2026,0;;Congestie einddatum kan voor sommige delen in een '
  + 'voedingsgebied afwijken van verwacht moment van laatst benodigde netuitbreiding;Enschede;'
  + '2035,0;;',
  '1200,0;2208,0;;1665,0;9,0;;;1260,0;1368,0;;1644,0;9,0;;;;;2026,0;;Congestie einddatum kan voor '
  + 'sommige delen in een voedingsgebied afwijken van verwacht moment van laatst benodigde '
  + 'netuitbreiding;Limburg;2034,0;2034,0;https://www.tennet.eu/nl/de-elektriciteitsmarkt/'
  + 'congestiemanagement/onderzoeken-naar-congestiemanagement/congestieonderzoek-limburg',
  ';;;;;;;675,0;710,0;;80,0;3,0;;;;;2026,0;;Congestie einddatum kan voor sommige delen in een '
  + 'voedingsgebied afwijken van verwacht moment van laatst benodigde netuitbreiding;Hengelo;;'
  + '2036,0;https://www.tennet.eu/nl/de-elektriciteitsmarkt/congestiemanagement/'
  + 'onderzoeken-naar-congestiemanagement/congestieonderzoek-overijssel',
].join('\n');

/* DE DIGEST VAN DIE VIER REGELS, gemeten op 2026-11-30 met:
     … | grep -E ';(Limburg|Enschede|Hengelo);'   (drie regels, in bestandsorde)
     printf '%s' "<kopregel>\n<drie regels>" | shasum -a 256
   Wie een waarde in de fixture wijzigt, moet de digest opnieuw meten — en kan
   dat alleen bij de bron. Dat is het hele doel. */
const TENNETGEBIEDEN_DIGEST = 'd03f7379d106192518ce369a223dd369a0543d1d01e9cbd07f1a6f4f4bc49e07';

const bestanden = bestandenUitRijen({
  pc6: parseerCsv(PC6_RUW).rijen,
  tennet: parseerCsv(TENNETCONGESTIE_RUW).rijen,
  nu: parseerCsv(VOEDINGSGEBIEDEN_RUW).rijen,
  jaren: parseerCsv(VOEDINGSGEBIEDEN_RUW).rijen,
  tennetgebieden: parseerCsv(TENNETGEBIEDEN_RUW).rijen,
  projecten: [],
  bronversie: 'handcontrole-2026-11-30',
});

const cel = (w, nv, ri) => w.per_richting[ri].netvlakken.find((c) => c.netvlak === nv);

describe('VERGELIJKING 1 — 6441CV Brunssum: RNB geen tekort, TenneT wel', () => {
  /* DE RUWE REGEL: `6441CV;0;0;TRBK;…;Station Treebeek 150 kV;Enexis;899,0;Brunssum;Limburg`
     DE OFFICIËLE DEFINITIE van kleurcode 0: "De netbeheerder heeft (nog) geen
     tekort aan transportcapaciteit."
     DE RUWE TENNETREGEL: `Station Treebeek 150 kV;Limburg;Limburg;3;3`
     DE OFFICIËLE DEFINITIE van kleurcode 3: "Er is een tekort aan
     transportcapaciteit. Geen (extra) congestiemanagement mogelijk voor nieuwe
     aanvragen."
     DE OFFICIËLE FAQ: "Als er in een gebied congestie is bij TenneT, maar niet
     bij de netbeheerder, dan is er in het gebied nog steeds sprake van
     congestie." */
  test('de vier kleuren komen letterlijk uit de twee regels', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden, nu: '2026-11-30' });
    assert.equal(r.status, STATUS.GEMETEN);
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME).status.kleur, 'TRANSPARANT');
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.TERUGLEVERING).status.kleur, 'TRANSPARANT');
    assert.equal(cel(r.waarde, NETVLAK.HOOGSPANNING_TENNET, RICHTING.AFNAME).status.kleur, 'ROOD');
    assert.equal(cel(r.waarde, NETVLAK.HOOGSPANNING_TENNET, RICHTING.TERUGLEVERING).status.kleur, 'ROOD');
  });

  test('de gemeente komt uit de kommacel 899,0 en wordt 0899 Brunssum', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden, nu: '2026-11-30' });
    assert.equal(r.waarde.gemeentecode, '0899');
    assert.equal(r.waarde.gemeentenaam, 'Brunssum');
    assert.equal(r.waarde.provincie, 'Limburg');
  });

  test('de RNB-getallen van TRBK komen op de komma overeen met de ruwe regel', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden, nu: '2026-11-30' });
    const a = r.waarde.capaciteit.AFNAME;
    assert.equal(a.aanwezig.waarde, 65.84);
    assert.equal(a.benodigd.waarde, 59.63892653477586);
    assert.equal(a.unieke_verzoeken.waarde, 44);
    assert.equal(a.wachtrij.waarde, 13.513);
    const t = r.waarde.capaciteit.TERUGLEVERING;
    assert.equal(t.aanwezig.waarde, 54.86);
    assert.equal(t.wachtrij.waarde, 45.319);
  });

  test('de TenneT-getallen van Limburg staan APART en zijn niet optelbaar', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden, nu: '2026-11-30' });
    const t = r.waarde.capaciteit_hoogspanning_tennet.AFNAME;
    assert.equal(t.congestiegebied, 'Limburg');
    assert.equal(t.aanwezig.waarde, 1200);
    assert.equal(t.benodigd.waarde, 2208);
    assert.equal(t.wachtrij.waarde, 1665);
    assert.equal(t.unieke_verzoeken.waarde, 9);
    assert.equal(t.optelbaar_bij_de_rnb_getallen, false);
    /* 13,513 MW bij de RNB en 1.665 MW bij TenneT. Optellen zou 1.678,5 MW
       geven voor een wachtrij die uit twee onvergelijkbare klantengroepen
       bestaat. */
    assert.notEqual(t.wachtrij.waarde, r.waarde.capaciteit.AFNAME.wachtrij.waarde);
  });

  test('en Limburg publiceert ook voor INVOEDING cijfers: 1260 / 1368 / 1644 MW', async () => {
    /* OOK DEZE WAREN IN DE EERDERE FIXTUUR WEGGEVALLEN. Limburg is in beide
       richtingen rood (kleurcode 3/3) en publiceert daarom in beide richtingen
       cijfers — en zij verschillen per richting. */
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden, nu: '2026-11-30' });
    const t = r.waarde.capaciteit_hoogspanning_tennet.TERUGLEVERING;
    assert.equal(t.congestiegebied, 'Limburg');
    assert.equal(t.aanwezig.waarde, 1260);
    assert.equal(t.benodigd.waarde, 1368);
    assert.equal(t.wachtrij.waarde, 1644);
    assert.equal(t.unieke_verzoeken.waarde, 9);
    assert.equal(t.verwachte_oplossing.jaar, 2034);
    assert.match(t.congestie_url, /congestieonderzoek-limburg$/);
    /* En niet dezelfde getallen als bij afname: 1.200/2.208/1.665 daar. */
    const a = r.waarde.capaciteit_hoogspanning_tennet.AFNAME;
    assert.notEqual(t.aanwezig.waarde, a.aanwezig.waarde);
    assert.notEqual(t.wachtrij.waarde, a.wachtrij.waarde);
  });

  test('de afleiding volgt de FAQ-regel en komt op ROOD via TenneT', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden, nu: '2026-11-30' });
    for (const ri of ['AFNAME', 'TERUGLEVERING']) {
      assert.equal(r.waarde.per_richting[ri].afgeleid.kleur, 'ROOD', ri);
      assert.equal(r.waarde.per_richting[ri].afgeleid.bepalend_netvlak, NETVLAK.HOOGSPANNING_TENNET, ri);
    }
  });

  test('TRBK heeft GEEN verwacht oplossingsjaar, en dan is niets aan te tonen', async () => {
    /* In de ruwe regel staan `jaartal_opgelost_invoeding` en
       `jaartal_opgelost_afname` beide leeg. */
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden, nu: '2026-11-30' });
    assert.equal(r.waarde.capaciteit.AFNAME.verwachte_oplossing.jaar, null);
    assert.equal(r.waarde.capaciteit.AFNAME.aantoonbaar_opgelost.opgelost, null);
  });
});

describe('VERGELIJKING 2 — 7532CC Enschede: twee congestiegebieden, één station', () => {
  /* DE RUWE REGELS:
       `7532CC;3;0;ESDV;…;Station Enschede Vechtstraat 110 kV;Enexis;153,0;Enschede;Overijssel`
       `Station Enschede Vechtstraat 110 kV;Enschede;Hengelo;3;3`
     Afname hoort bij congestiegebied 'Enschede', invoeding bij 'Hengelo'.
     DE OFFICIËLE DEFINITIE van een voedingsgebied laat dat toe: het is een
     verzameling postcodes rond een station, en een station kan voor de twee
     richtingen in verschillende congestiegebieden vallen. */
  test('de RNB is ROOD bij afname en TRANSPARANT bij teruglevering', async () => {
    const r = await gebiedsstatusVoorPostcode('7532CC', { bestanden, nu: '2026-11-30' });
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME).status.kleur, 'ROOD');
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.TERUGLEVERING).status.kleur, 'TRANSPARANT');
  });

  test('het TenneT-congestiegebied is per richting een ANDER gebied', async () => {
    const r = await gebiedsstatusVoorPostcode('7532CC', { bestanden, nu: '2026-11-30' });
    assert.equal(r.waarde.capaciteit_hoogspanning_tennet.AFNAME.congestiegebied, 'Enschede');
    assert.equal(r.waarde.capaciteit_hoogspanning_tennet.TERUGLEVERING.congestiegebied, 'Hengelo');
  });

  test('de getallen van Enschede komen overeen; verzoeken ONTBREEKT en de wachtrij niet', async () => {
    /* DIT IS HET SPIEGELBEELD VAN CM18. Daar was het aantal verzoeken bekend en
       de wachtrij onderdrukt; hier is de wachtrij 200 MW gepubliceerd terwijl
       `unieke_verzoeken_afname` leeg is. Een model met één vlag voor "leeg"
       zou deze twee gevallen gelijk behandelen. */
    const r = await gebiedsstatusVoorPostcode('7532CC', { bestanden, nu: '2026-11-30' });
    const t = r.waarde.capaciteit_hoogspanning_tennet.AFNAME;
    assert.equal(t.aanwezig.waarde, 239);
    assert.equal(t.benodigd.waarde, 299);
    assert.equal(t.wachtrij.soort, WAARDESOORT.GEMETEN);
    assert.equal(t.wachtrij.waarde, 200);
    assert.equal(t.unieke_verzoeken.soort, WAARDESOORT.ONBEKEND);
    assert.equal(t.unieke_verzoeken.waarde, null);
  });

  test('ESDV verwacht 2026 en de kleur staat op ROOD: NIET aantoonbaar opgelost', async () => {
    const r = await gebiedsstatusVoorPostcode('7532CC', { bestanden, nu: '2027-02-01' });
    assert.equal(r.waarde.capaciteit.AFNAME.verwachte_oplossing.jaar, 2026);
    assert.equal(r.waarde.capaciteit.AFNAME.verwachte_oplossing.verstreken, true);
    assert.equal(r.waarde.capaciteit.AFNAME.aantoonbaar_opgelost.opgelost, false);
    assert.match(r.waarde.capaciteit.AFNAME.aantoonbaar_opgelost.waarom,
      /verwachting is niet uitgekomen of de kaart loopt achter/);
  });
});

describe('VERGELIJKING 3 — 7471AA Hof van Twente: geel bij afname, rood bij invoeding', () => {
  /* DE RUWE REGELS:
       `7471AA;1;1;GO;GO - Goor;Station Goor 110 kV;Coteq;1735,0;Hof van Twente;Overijssel`
       `Station Goor 110 kV;Hengelo;Hengelo;1;3`
       en de rij 'Hengelo' uit tennetgebieden.csv: AFNAME leeg, INVOEDING
       675,0 aanwezig / 710,0 benodigd / 80,0 wachtrij / 3,0 verzoeken /
       jaartal_opgelost_invoeding 2036,0, met een congestie_url naar het
       congestieonderzoek Overijssel.

     DE OFFICIËLE FAQ GEEFT DE REDEN: "Op de TenneT-laag wordt bij sommige
     gebieden geen informatie over transportcapaciteit en wachtrijen
     weergegeven. Wat betekent dit? Dit zijn de niet rode gebieden van TenneT.
     Omdat er nog geen congestie is vastgesteld, kunnen we nog onvoldoende data
     delen omtrent de capaciteit."

     EN DIE REGEL IS RICHTINGSGEBONDEN — dat is wat deze ene rij aantoont. Het
     congestiegebied 'Hengelo' is voor afname geel (kleurcode 1, dus NIET rood)
     en publiceert voor afname geen cijfers; voor invoeding is het rood
     (kleurcode 3) en publiceert het wél. Eén vlag "dit gebied geeft geen
     cijfers" zou de 675 MW en de wachtrij van 80 MW weggooien. */
  test('de RNB staat op GEEL voor beide richtingen', async () => {
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden, nu: '2026-11-30' });
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME).status.kleur, 'GEEL');
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.TERUGLEVERING).status.kleur, 'GEEL');
  });

  test('TenneT staat op GEEL bij afname en ROOD bij teruglevering', async () => {
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden, nu: '2026-11-30' });
    assert.equal(cel(r.waarde, NETVLAK.HOOGSPANNING_TENNET, RICHTING.AFNAME).status.kleur, 'GEEL');
    assert.equal(cel(r.waarde, NETVLAK.HOOGSPANNING_TENNET, RICHTING.TERUGLEVERING).status.kleur, 'ROOD');
  });

  test('de lege TenneT-cijfers bij AFNAME worden ONBEKEND en nooit nul', async () => {
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden, nu: '2026-11-30' });
    const t = r.waarde.capaciteit_hoogspanning_tennet.AFNAME;
    assert.equal(t.congestiegebied, 'Hengelo');
    assert.equal(t.aanwezig.soort, WAARDESOORT.ONBEKEND);
    assert.equal(t.aanwezig.waarde, null);
    assert.notEqual(t.aanwezig.waarde, 0, 'nul megawatt aanwezige capaciteit zou een rampzalige bewering zijn');
    assert.equal(t.wachtrij.soort, WAARDESOORT.ONBEKEND);
    assert.equal(t.verwachte_oplossing.jaar, null, 'jaartal_opgelost_afname is leeg in deze rij');
  });

  test('DEZELFDE RIJ geeft bij TERUGLEVERING wél cijfers: 675 / 710 / 80 MW en 3 verzoeken', async () => {
    /* DIT IS DE BEWERING DIE DE EERDERE FIXTUUR WEGPOETSTE. Zij staat hier als
       aparte toets zodat zij niet nog eens stil kan verdwijnen. */
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden, nu: '2026-11-30' });
    const t = r.waarde.capaciteit_hoogspanning_tennet.TERUGLEVERING;
    assert.equal(t.congestiegebied, 'Hengelo');
    assert.equal(t.aanwezig.soort, WAARDESOORT.GEMETEN);
    assert.equal(t.aanwezig.waarde, 675);
    assert.equal(t.benodigd.waarde, 710);
    assert.equal(t.wachtrij.soort, WAARDESOORT.GEMETEN);
    assert.equal(t.wachtrij.waarde, 80);
    assert.equal(t.unieke_verzoeken.waarde, 3);
    assert.equal(t.verwachte_oplossing.jaar, 2036);
    assert.match(t.congestie_url, /congestieonderzoek-overijssel$/);
    assert.match(t.info_van_de_netbeheerder, /^Congestie einddatum kan voor sommige delen/);
  });

  test('de FAQ-regel is RICHTINGSGEBONDEN: één rij, geel zwijgt en rood spreekt', async () => {
    /* Kleurcode 1 (geel) bij afname → geen cijfers; kleurcode 3 (rood) bij
       invoeding → cijfers. Beide uit DEZELFDE regel van tennetgebieden.csv. */
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden, nu: '2026-11-30' });
    const a = r.waarde.capaciteit_hoogspanning_tennet.AFNAME;
    const t = r.waarde.capaciteit_hoogspanning_tennet.TERUGLEVERING;
    assert.equal(a.congestiegebied, t.congestiegebied, 'hetzelfde congestiegebied voor beide richtingen');
    assert.equal(cel(r.waarde, NETVLAK.HOOGSPANNING_TENNET, RICHTING.AFNAME).status.kleur, 'GEEL');
    assert.equal(cel(r.waarde, NETVLAK.HOOGSPANNING_TENNET, RICHTING.TERUGLEVERING).status.kleur, 'ROOD');
    assert.equal(a.aanwezig.soort, WAARDESOORT.ONBEKEND);
    assert.equal(t.aanwezig.soort, WAARDESOORT.GEMETEN);
  });

  test('en de wachtrij van 80 MW is GEMETEN, ook al staan er maar 3 partijen in', async () => {
    /* DE BRON VOLGT HAAR EIGEN ONDERDRUKKINGSREGEL HIER NIET. Zij zegt:
       "Indien er 3 of minder partijen op de wachtlijst staan, wordt het
       aangevraagde vermogen vanuit het risico op herleidbaarheid niet
       getoond." In deze rij staan 3 partijen en wordt 80 MW tóch getoond.
       Gemeten op de verse export (2026-11-30): in tennetgebieden.csv zijn er
       twee zulke rijen bij invoeding (Hengelo 3/80 MW en Drenthe 3/65 MW) en
       twee bij afname (Zeeland 3/340 MW en Haven van Rotterdam 3/677 MW).
       Een model dat de onderdrukkingsregel vooruit toepast, zou hier een
       gepubliceerd getal weggooien. */
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden, nu: '2026-11-30' });
    const t = r.waarde.capaciteit_hoogspanning_tennet.TERUGLEVERING;
    assert.equal(t.unieke_verzoeken.waarde, 3);
    assert.equal(t.wachtrij.soort, WAARDESOORT.GEMETEN);
    assert.notEqual(t.wachtrij.soort, WAARDESOORT.ONDERDRUKT);
  });

  test('de afleiding is GEEL bij afname en ROOD bij teruglevering', async () => {
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden, nu: '2026-11-30' });
    assert.equal(r.waarde.per_richting.AFNAME.afgeleid.kleur, 'GEEL');
    assert.equal(r.waarde.per_richting.TERUGLEVERING.afgeleid.kleur, 'ROOD');
    assert.equal(r.waarde.per_richting.TERUGLEVERING.afgeleid.bepalend_netvlak, NETVLAK.HOOGSPANNING_TENNET);
  });

  test('GO verwacht 2026 voor afname en 2030 voor teruglevering', async () => {
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden, nu: '2026-11-30' });
    assert.equal(r.waarde.capaciteit.AFNAME.verwachte_oplossing.jaar, 2026);
    assert.equal(r.waarde.capaciteit.TERUGLEVERING.verwachte_oplossing.jaar, 2030);
  });

  test('GO is in 2027 bij afname WEL aantoonbaar opgelost: geel betekent geen wachtrij', async () => {
    /* Verwacht 2026, in 2027 verstreken, kleurcode 1 = geel = "Transportcapaciteit
       beperkt beschikbaar ZONDER wachtrij". Dat is de enige combinatie waarin
       de bron zelf zegt dat de wachtrij weg is. */
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden, nu: '2027-03-01' });
    assert.equal(r.waarde.capaciteit.AFNAME.aantoonbaar_opgelost.opgelost, true);
    /* En bij teruglevering niet: dat jaar is 2030 en nog niet voorbij. */
    assert.equal(r.waarde.capaciteit.TERUGLEVERING.aantoonbaar_opgelost.opgelost, false);
  });

  test('de netbeheerder is Coteq, en Coteq publiceert geen vernieuwingsdatum', async () => {
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden, nu: '2026-11-30' });
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME).beheerder, 'Coteq');
    assert.equal(r.waarde.veroudering.coteq.soort, WAARDESOORT.ONBEKEND);
    assert.match(r.waarde.veroudering.coteq.waarom, /niet hetzelfde als vers/);
  });

  test('en het voedingsgebied GO wordt door TWEE netbeheerders beheerd', async () => {
    /* De ruwe regel in voedingsgebieden.csv draagt `RNB` = "Coteq, Enexis".
       In congestie_pc6.csv staat voor déze postcode alleen Coteq. Twee
       verschillende beweringen op twee niveaus, en geen van beide is fout. */
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden, nu: '2026-11-30' });
    const rij = parseerCsv(VOEDINGSGEBIEDEN_RUW).rijen.find((x) => x.voedingsgebied_id === 'GO');
    assert.equal(rij.RNB, 'Coteq, Enexis');
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME).beheerder, 'Coteq');
  });
});

describe('DE FIXTUURWACHT — de ruwe regels mogen niet bewerkt worden', () => {
  /* DE REDEN DAT DEZE TOETS BESTAAT. In de vorige ronde stonden hier drie
     TenneT-regels die als "letterlijk uit de bron" waren opgevoerd en dat niet
     waren: de invoedingskolommen van Limburg en Hengelo waren leeggemaakt. Dat
     viel aan geen enkele toets op, want geen toets keek naar die kolommen.
     Vanaf nu wel — en niet alleen naar de kolommen die hierboven worden
     uitgelezen, maar naar de hele regel. */
  test('de digest van kopregel + drie bronregels is onveranderd', async () => {
    const { createHash } = await import('node:crypto');
    const digest = createHash('sha256').update(TENNETGEBIEDEN_RUW, 'utf8').digest('hex');
    assert.equal(
      digest, TENNETGEBIEDEN_DIGEST,
      'de ruwe TenneT-regels zijn gewijzigd. Dat mag alleen na een verse meting bij de bron: '
      + "curl … tennetgebieden.csv | grep -E ';(Limburg|Enschede|Hengelo);' en dan de digest "
      + 'opnieuw zetten.',
    );
  });

  test('de drie regels dragen alle 23 kolommen van het bronbestand', () => {
    const regels = TENNETGEBIEDEN_RUW.split('\n');
    assert.equal(regels.length, 4, 'één kopregel en drie bronregels');
    assert.equal(regels[0].split(';').length, 23);
    for (const regel of regels.slice(1)) {
      assert.equal(regel.split(';').length, 23, regel.slice(0, 40));
    }
  });

  test('geen enkele capaciteitskolom is leeggemaakt waar de bron een waarde geeft', () => {
    /* De gevulde cellen per rij, geteld op de verse export van 2026-11-30:
       Enschede 7, Limburg 14, Hengelo 9 van de 23. Wie een waarde weghaalt,
       verlaagt zo'n telling en maakt deze toets rood. */
    const rijen = parseerCsv(TENNETGEBIEDEN_RUW).rijen;
    const gevuld = Object.fromEntries(rijen.map((r) => [
      r.congestiegebied,
      Object.values(r).filter((v) => String(v ?? '').trim() !== '').length,
    ]));
    assert.deepEqual(gevuld, { Enschede: 7, Limburg: 14, Hengelo: 9 });
  });
});

describe('wat de handcontrole over het geheel aantoont', () => {
  test('op drie adressen staan er drie verschillende afgeleide uitkomsten', async () => {
    const uit = [];
    for (const pc of ['6441CV', '7532CC', '7471AA']) {
      // eslint-disable-next-line no-await-in-loop
      const r = await gebiedsstatusVoorPostcode(pc, { bestanden, nu: '2026-11-30' });
      uit.push([
        pc,
        cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME).status.kleur,
        cel(r.waarde, NETVLAK.HOOGSPANNING_TENNET, RICHTING.AFNAME).status.kleur,
        r.waarde.per_richting.AFNAME.afgeleid.bepalend_netvlak,
      ]);
    }
    assert.deepEqual(uit, [
      ['6441CV', 'TRANSPARANT', 'ROOD', NETVLAK.HOOGSPANNING_TENNET],
      ['7532CC', 'ROOD', 'ROOD', NETVLAK.MIDDENSPANNING_RNB],
      ['7471AA', 'GEEL', 'GEEL', NETVLAK.MIDDENSPANNING_RNB],
    ]);
  });

  test('geen van de drie resultaten draagt een uitspraak over een aansluiting', async () => {
    const { toetsGeenAansluituitspraak } = await import('../model.mjs');
    for (const pc of ['6441CV', '7532CC', '7471AA']) {
      // eslint-disable-next-line no-await-in-loop
      const r = await gebiedsstatusVoorPostcode(pc, { bestanden, nu: '2026-11-30' });
      assert.equal(toetsGeenAansluituitspraak(r.waarde).ok, true, pc);
    }
  });
});
