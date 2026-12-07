/* ============================================================================
   TOETS — DE COMMERCIËLE OPVOLGING WORDT AANGEJAAGD (G-d9b84a50)
   ----------------------------------------------------------------------------
   WAT DEZE TOETS MOET AANTONEN, en wat zij met opzet NIET meet.

   NIET: dat `plan()` of `werkAf()` werkt. Dat staat in
   `api/test/opvolging.test.mjs` en hoort daar. Een tweede toets op dezelfde
   tabel voegt niets toe.

   WEL: dat er een AANJAGER is. Het gat was niet dat de opvolging fout rekende
   maar dat niemand haar aanriep: `werkAf()` en `maakOpvolgwachtrij()` hadden
   buiten de toetsen nul aanroepers en het taakregister van de scheduler kende
   geen opvolgronde. Het meetbare gevolg: `HERINNERING_GEGEVENS` draagt een
   wachttijd van vijf dagen, en een actie met een wachttijd gaat alleen af als
   iemand ná die wachttijd nog eens langskomt.

   DAAROM STAAT DE ZWAARSTE TOETS OP JUIST DIE ACTIE. Een dossier dat zes dagen
   op UITGENODIGD_VOOR_GEGEVENS staat, hoort na één scheduler-cyclus een
   geboekte herinnering in zijn grootboek te hebben. Zonder aanjager blijft dat
   grootboek leeg, hoe vaak de cyclus ook draait.

   DE TWEEDE EIS IS DE OMGEKEERDE: er mag niets naar buiten gaan. §21 en §38
   verbieden echte klantcommunicatie tijdens acceptatie, en een aanjager die
   dat verbod per cyclus kan overtreden is erger dan geen aanjager. De
   geïsoleerde omgeving van `opvolging.js` is daarom de STANDAARD en niet een
   optie, en `naar_buiten` hoort nul te zijn.

   GEEN NETWERK. Geen mail, geen CRM, geen externe bron. De scheduler draait
   met `echt: false` in een wegwerpwerkmap en de rapportopslag staat in een
   eigen tijdelijke map.
   ========================================================================== */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/* DE OPSLAGMAP MOET VOOR DE IMPORT VAN `opslag.js` VASTSTAAN: die leest
   `RAPPORT_OPSLAG` bij het laden van de module. Een toets die de variabele
   later zet, schrijft in de echte rapportopslag van deze machine — dezelfde
   regel die `api/test/intern-niveaus.test.mjs` bovenaan opschrijft. */
const RAPPORTMAP = mkdtempSync(join(tmpdir(), 'vibe-opvolgronde-rapporten-'));
const OUDE_OPSLAG = process.env.RAPPORT_OPSLAG;
process.env.RAPPORT_OPSLAG = RAPPORTMAP;

const opslag = await import('../../../../api/rapport/opslag.js');
const { nieuwDossier, GESPREK } = await import('../../../../api/rapport/niveaus.js');
const { draaiOpvolgronde, openstaandeDossiers, RONDE_DAGEN } = await import('../opvolgronde.mjs');
const { LAAG } = await import('../afgeleide.mjs');

const DAG = 24 * 60 * 60 * 1000;
const werkmappen = [];

after(() => {
  if (OUDE_OPSLAG === undefined) delete process.env.RAPPORT_OPSLAG;
  else process.env.RAPPORT_OPSLAG = OUDE_OPSLAG;
  for (const m of [RAPPORTMAP, ...werkmappen]) {
    try { rmSync(m, { recursive: true, force: true }); } catch { /* laat staan */ }
  }
});

/**
 * Een rapportage met een dossier dat `dagenGeleden` is uitgenodigd.
 *
 * DE HISTORIE WORDT MET DE HAND GEDATEERD en niet met `verzet()` gezet, want
 * `verzet()` stempelt `Date.now()`. De wachttijd van vijf dagen is precies
 * waar deze toets over gaat, dus moet de aanleiding werkelijk in het verleden
 * liggen. De VORM komt wel van `nieuwDossier()`, zodat een veld dat daar
 * bijkomt hier niet ontbreekt.
 */
function legDossierAan({ dagenGeleden, nu = Date.now() }) {
  const id = opslag.nieuwId();
  opslag.maakAan(id, {
    vastgoedtype: 'bedrijfspand', rol: 'eigenaar',
    straat: 'Utrechtseweg', huisnummer: '310', plaats: 'Arnhem', gemeente: 'Arnhem',
    synthetisch: true,
  }, { nu });
  const basis = nieuwDossier({ rapport_id: id, nu: nu - (dagenGeleden + 1) * DAG });
  const dossier = {
    ...basis,
    gesprek: GESPREK.UITGENODIGD_VOOR_GEGEVENS,
    gegevens: {},
    historie: [
      ...basis.historie,
      {
        op: new Date(nu - dagenGeleden * DAG).toISOString(),
        van: GESPREK.RAPPORTAGE_VERSTREKT,
        naar: GESPREK.UITGENODIGD_VOOR_GEGEVENS,
        door: 'de keten',
        waarom: 'de uitnodiging voor aanvullende gegevens is verstuurd',
      },
    ],
  };
  opslag.werkBij(id, { dossier });
  return id;
}

describe('de opvolgronde is de aanjager die ontbrak', () => {
  test('de ronde vindt de dossiers die op schijf staan', () => {
    const id = legDossierAan({ dagenGeleden: 6 });
    const v = openstaandeDossiers();
    assert.ok(v.dossiers.some((d) => d.rapport_id === id),
      'een dossier in de rapportopslag hoort door de opvolgronde gezien te worden.\n'
      + 'Zo niet, dan leest deze laag een andere opslag dan de keten erin schrijft.');
    /* HET DOSSIER WOONT IN DE META EN NIET IN EEN TWEEDE OPSLAG. Zodra dat
       verandert, leest deze laag een leeg veld en meldt zij 0 dossiers zonder
       te falen — de gevaarlijkste uitkomst van deze hele laag. */
    const rij = v.dossiers.find((d) => d.rapport_id === id);
    assert.equal(rij.dossier.gesprek, GESPREK.UITGENODIGD_VOOR_GEGEVENS);
    assert.ok(rij.rapport, 'de rapportageprojectie hoort erbij te zitten; zonder haar kan `plan()` '
      + 'de stand niet bepalen en blokkeert elke actie op een reden die niet klopt');
  });

  test('een wachttijd van vijf dagen gaat na zes dagen werkelijk af, en wordt geboekt', async () => {
    const id = legDossierAan({ dagenGeleden: 6 });
    const vooraf = opslag.lees(id);
    assert.equal((vooraf.dossier.opvolging || []).length, 0,
      'het grootboek hoort leeg te beginnen; anders meet deze toets een eerdere ronde');

    const r = await draaiOpvolgronde({ uitvoeren: true });

    /* DE EERSTE EIS: er is iets afgegaan. */
    assert.ok(r.uitgevoerd > 0,
      'na zes dagen hoort er minstens één opvolgactie af te gaan.\n'
      + `Gemeten: ${r.uitgevoerd} uitgevoerd over ${r.dossiers_gezien} dossier(s), `
      + `${r.open} openstaande actie(s), ${r.geblokkeerd} geblokkeerd.\n`
      + `fouten: ${JSON.stringify(r.fouten)}`);

    /* DE TWEEDE EIS, EN ZIJ IS DE KERN VAN HET GAT: juist de actie met een
       wachttijd. Een ronde die alleen de acties zonder wachttijd haalt, had het
       gat niet gedicht — die konden altijd al afgaan op het moment van de
       overgang zelf. */
    const namen = r.regels.uitgevoerd.filter((x) => x.rapport_id === id).map((x) => x.actie);
    assert.ok(namen.includes('HERINNERING_GEGEVENS'),
      'HERINNERING_GEGEVENS draagt een wachttijd van vijf dagen en is de enige actie die met opzet\n'
      + 'LATER afgaat. Precies die actie kon zonder aanjager nooit afgaan.\n'
      + `Gemeten afgegane acties: ${namen.join(', ') || 'geen'}`);

    /* DE DERDE EIS: het is in het DOSSIER geboekt en niet alleen in het
       verslag. Regel B in opvolging.js zegt dat een afgegane actie niet opnieuw
       afgaat, en die regel werkt alleen als de boeking is weggeschreven. */
    const na = opslag.lees(id);
    const geboekt = (na.dossier.opvolging || []).map((b) => b.actie);
    assert.ok(geboekt.includes('HERINNERING_GEGEVENS'),
      'de boeking hoort in de opgeslagen meta te staan. Staat zij er niet, dan gaat dezelfde\n'
      + `herinnering elke cyclus opnieuw af. Gemeten grootboek: ${geboekt.join(', ') || 'leeg'}`);

    /* DE VIERDE EIS: en dan niet nog een keer. */
    const tweede = await draaiOpvolgronde({ uitvoeren: true });
    const nogmaals = tweede.regels.uitgevoerd
      .filter((x) => x.rapport_id === id && x.actie === 'HERINNERING_GEGEVENS');
    assert.equal(nogmaals.length, 0,
      'een tweede ronde hoort dezelfde herinnering NIET opnieuw te laten afgaan (regel B)');
  });

  test('vóór de wachttijd gaat de herinnering niet af, en staat zij in `wacht`', async () => {
    const schoon = mkdtempSync(join(tmpdir(), 'vibe-opvolgronde-vers-'));
    werkmappen.push(schoon);
    const id = legDossierAan({ dagenGeleden: 1 });
    const r = await draaiOpvolgronde({ uitvoeren: true });
    const namen = r.regels.uitgevoerd.filter((x) => x.rapport_id === id).map((x) => x.actie);
    assert.equal(namen.includes('HERINNERING_GEGEVENS'), false,
      'na één dag is de wachttijd van vijf dagen niet om; dan is afgaan te vroeg.\n'
      + 'Zou dit groen zijn, dan eerbiedigt de ronde de wachttijd niet en is de tabel zinloos.');
    assert.ok(r.wacht > 0,
      'een actie die nog moet wachten hoort in `wacht` te staan en niet stil te verdwijnen');
  });

  test('zonder adapters gaat er niets naar buiten, en dat is gemeten en niet beloofd', async () => {
    legDossierAan({ dagenGeleden: 6 });
    const r = await draaiOpvolgronde({ uitvoeren: true });
    assert.equal(r.omgeving, 'GEISOLEERD',
      'zonder meegegeven adapters hoort deze ronde de geïsoleerde omgeving van §21 te bouwen');
    assert.equal(r.naar_buiten, 0,
      'er is iets aan een weg naar buiten aangeboden. §21 en §38 verbieden echte\n'
      + 'klantcommunicatie tijdens acceptatie; een aanjager die dat per cyclus kan overtreden,\n'
      + 'is erger dan geen aanjager.');
    assert.ok(String(r.bestemming).endsWith('.test'),
      'elke bestemming hoort onder een gereserveerd domein te liggen');
  });

  test('de geïsoleerde omgeving weigert te bouwen als de omgeving naar buiten wijst', async () => {
    await assert.rejects(
      () => draaiOpvolgronde({ uitvoeren: true, omgeving: { MAIL_MODUS: 'live' } }),
      /MAIL_MODUS/,
      'een opvolgronde die in een live mailomgeving stil een geïsoleerde omgeving bouwt, is geen isolatie');
  });

  test('met de vlag uit wordt er alleen gepland en niets uitgevoerd', async () => {
    const id = legDossierAan({ dagenGeleden: 6 });
    const r = await draaiOpvolgronde({ uitvoeren: false });
    assert.equal(r.uitgevoerd, 0, 'met `uitvoeren: false` hoort er niets af te gaan');
    assert.ok(r.open > 0, 'het PLAN hoort er wel te zijn: dat is de meetwaarde van een droge ronde');
    const na = opslag.lees(id);
    assert.equal((na.dossier.opvolging || []).length, 0,
      'een droge ronde mag geen enkel dossier aanraken');
  });

  test('een dossier in een eindstand wordt overgeslagen en niet opgevolgd', async () => {
    const id = legDossierAan({ dagenGeleden: 9 });
    const meta = opslag.lees(id);
    /* EEN AFGEWEZEN GESPREK IS KLAAR. `plan()` zou hem ook blokkeren, maar dan
       zou deze laag per ronde elk dichtgezet dossier opnieuw door de hele
       tabel halen — en dat is de prijs die groeit met elke gewonnen of
       verloren deal. De grens hoort VOOR `plan()` te liggen. */
    opslag.werkBij(id, {
      dossier: { ...meta.dossier, gesprek: GESPREK.AFGEWEZEN },
    });
    const v = openstaandeDossiers();
    assert.equal(v.dossiers.some((d) => d.rapport_id === id), false,
      'een dossier in een eindstand hoort niet in de opvolgvoorraad te staan');
    assert.ok(v.in_eindstand > 0,
      'het aantal overgeslagen eindstanden hoort GETELD te worden en niet stil te verdwijnen:\n'
      + 'zonder dat getal is "0 dossiers gezien" niet te onderscheiden van een lege opslag');
  });

  test('de scheduler draait de opvolgronde als eigen afgeleide laag', async () => {
    const id = legDossierAan({ dagenGeleden: 7 });
    const werkmap = mkdtempSync(join(tmpdir(), 'vibe-opvolgronde-sync-'));
    werkmappen.push(werkmap);
    const { draaiLagen } = await import('../lagen.mjs');
    const { opslag: schedulerOpslag } = await import('../opslag.mjs');
    const o = schedulerOpslag({ werkmap });

    /* ALLEEN DE OPVOLGLAAG. De drie andere lagen vragen een gemeentelijst in de
       versieopslag of de Authority-poorten; die meten hier niets en zouden de
       uitslag van deze toets van hun eigen voorwaarden laten afhangen. */
    const uit = await draaiLagen(o, {
      lagen: { geografie: false, seo: false, authority: false, dashboard: false, opvolging: true },
      opvolgingUitvoeren: true,
    });

    assert.ok(uit.opvolging, 'de scheduler hoort een opvolglaag te hebben.\n'
      + 'Zonder haar is er geen aanjager en blijft elke opvolgactie handwerk — dat was het gat.');
    assert.equal(uit.opvolging.ok, true, `de laag hoort te slagen: ${uit.opvolging.waarom}`);
    assert.equal(uit.opvolging.laag, LAAG.OPVOLGING);
    assert.ok(uit.opvolging.hash, 'de momentopname hoort gehasht en bevestigd te zijn, net als de '
      + 'vier andere lagen; zonder hash is er geen wijzigingsdetectie op deze laag');
    assert.ok(uit.opvolging.momentopname.dossiers_gezien > 0,
      'de laag hoort de dossiers op schijf te zien. Nul dossiers zou een groene laag op een lege\n'
      + 'staat zijn, en dat is precies de val die hier eerder is gemaakt.');

    const na = opslag.lees(id);
    assert.ok((na.dossier.opvolging || []).length > 0,
      'na één scheduler-cyclus hoort er een boeking in het dossier te staan.\n'
      + 'Dit is de eigenschap die het gat beschreef: niet dat de opvolging fout rekende, maar dat\n'
      + 'niemand haar aanriep.');
  });

  test('de rondefrequentie is afgeleid van de kortste wachttijd en niet gekozen', async () => {
    const { ACTIES } = await import('../../../../api/rapport/opvolging.js');
    const wachttijden = ACTIES.map((a) => a.wachttijdMs).filter((ms) => ms > 0);
    assert.ok(wachttijden.length, 'er hoort minstens één actie met een wachttijd te zijn');
    const kortsteDagen = Math.min(...wachttijden) / DAG;
    assert.ok(RONDE_DAGEN <= kortsteDagen,
      `een ronde die elke ${RONDE_DAGEN} dag(en) draait, moet vaker zijn dan de kortste wachttijd\n`
      + `(${kortsteDagen} dagen). Anders laat zij per definitie acties liggen.`);
  });
});
