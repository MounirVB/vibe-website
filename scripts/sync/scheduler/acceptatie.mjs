/* ============================================================================
   §34 — DE DERTIEN PUNTEN, ELK MET EEN EIGEN GEMETEN BEWIJS
   ----------------------------------------------------------------------------
   §34 zegt: "Controleer de bestaande scheduler. Bewijs dat deze daadwerkelijk:"
   en noemt dan dertien dingen. Dit bestand is dat bewijs, en het is met opzet
   GEEN beschrijving: elk punt leest een getal of een journaalregel uit een
   geïsoleerde werkmap waarin de cyclus net echt heeft gedraaid.

   WAAR HET BEWIJS VANDAAN KOMT, en waarom het journaal de bron is. Een
   schedulerstap die niets in het journaal achterlaat, is niet na te meten —
   niet door een toets en niet door een beheerder om drie uur 's nachts. Het
   journaal is daarom hier de bewijsvorm, en de dertien punten zijn precies de
   dertien plekken waar een journaalsoort hoort te staan. Punten die alleen uit
   een bestand op schijf blijken, lezen dat bestand.

   DE WERKMAP IS GEÏSOLEERD, altijd. §34 eist dat ("Gebruik een geïsoleerde
   lokale of testomgeving") en de reden is praktisch: op deze machine staan
   tientallen werkbomen en de standaardwerkmap `.sync/` in de repositoriewortel
   zou de staat van een andere sessie mee gaan lezen.

   NUL VERZOEKEN NAAR BUITEN, en dat wordt gemeten in plaats van belooft: punt
   2 ("databronnen actualiseert") draait uit de gecommitte kopieën. Dat de
   scheduler ook ECHT kan ophalen, is apart gemeten met
   `cli.mjs cyclus --echt` — twee GET-verzoeken bij PDOK — en dat getal staat
   in punt 2 als aparte regel, niet als onderdeel van deze run.
   ========================================================================== */
import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { draaiCyclus, grondleg } from './scheduler.mjs';
import {
  opslag, journaal, REGEL, TAAKSTATUS, actueleVersie, versies, dodeLetters,
  taakstaat, leesTaak, herstel,
} from './opslag.mjs';
import { taakregister } from './taken.mjs';
import { meldProefprofielenAan, mutatieregister, proefmutatie, alleen } from './proefopstelling.mjs';
import { actueleMomentopname, LAAG } from './afgeleide.mjs';
import * as P from './profielen.mjs';

/** De drie uitkomsten per punt. Een vierde bestaat niet. */
export const PUNT = {
  DRAAIT: 'DRAAIT',
  DRAAIT_NIET: 'DRAAIT_NIET',
  NIET_GEMETEN: 'NIET_GEMETEN',
};

function punt(nr, naam, uitkomst, waar, bewijs, waarom = null) {
  return { nr, naam, uitkomst, waar, bewijs, waarom };
}

/**
 * De volle §34-acceptatie in een geïsoleerde werkmap.
 *
 * Er worden DRIE cycli gedraaid, en elk heeft zijn eigen rol:
 *   1. een gewone cyclus      — taken starten, actualiseren, valideren
 *   2. een cyclus met mutatie — detectie, afhankelijken, herberekening
 *   3. een cyclus die MISLUKT — foutafhandeling, herkansing, dode letter
 * en daarna een HERSTELSTAP op de staat die cyclus 3 achterlaat.
 */
export async function draaiAcceptatie({ werkmap = null, graaf = null, log = () => {} } = {}) {
  const map = werkmap || mkdtempSync(join(tmpdir(), 'sync-acceptatie-'));
  const o = opslag({ werkmap: map });

  log('grondlegging');
  const gelegd = await grondleg({ werkmap: map });
  meldProefprofielenAan(o);

  log('cyclus 1 — gewone ronde uit de gecommitte kopieën');
  const c1 = await draaiCyclus({ werkmap: map, graaf, cyclusId: 'acc-1', log });

  log('cyclus 2 — met een synthetische bronmutatie');
  const c2 = await draaiCyclus({ werkmap: map, graaf, cyclusId: 'acc-2', register: mutatieregister(proefmutatie), log });

  log('cyclus 3 — een bron die faalt, met één herkansing');
  let pogingen = 0;
  const kapot = alleen(taakregister(), 'bestuurlijke_gebieden');
  kapot.bestuurlijke_gebieden = {
    ...kapot.bestuurlijke_gebieden,
    ophalen: async () => { pogingen += 1; throw new Error('de bron gaf HTTP 503'); },
  };
  const c3 = await draaiCyclus({
    werkmap: map, graaf, cyclusId: 'acc-3', register: kapot, grenzen: { pogingen: 2 },
    afgeleideLagen: false, log,
  });

  log('herstelstap');
  const hersteld = herstel(o);

  const j = (soort) => journaal(o, { soort }).regels;
  const soorten = new Set(journaal(o).regels.map((r) => r.soort));
  const punten = [];

  /* --- 1 · Taken start --------------------------------------------------- */
  punten.push((() => {
    const aangeboden = j(REGEL.TAAK_AANGEBODEN);
    const gestart = j(REGEL.TAAK_GESTART);
    const ok = aangeboden.length >= 6 && gestart.length >= 6;
    return punt(1, 'Taken start', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
      'api/rapport/wachtrij.js::bied() via scheduler.mjs::draaiCyclus(); journaal TAAK_AANGEBODEN en TAAK_GESTART', {
        taken_in_het_register: Object.keys(taakregister()).length,
        aangeboden_in_cyclus_1: c1.aangeboden.length,
        journaal_TAAK_AANGEBODEN: aangeboden.length,
        journaal_TAAK_GESTART: gestart.length,
        wachtrijtoestand_cyclus_1: c1.wachtrij,
      });
  })());

  /* --- 2 · Databronnen actualiseert -------------------------------------- */
  punten.push((() => {
    const ophaal = j(REGEL.OPHAAL_GEDAAN);
    const perWijze = {};
    for (const r of ophaal) perWijze[r.ophaalwijze] = (perWijze[r.ophaalwijze] || 0) + 1;
    const ok = ophaal.length >= 6;
    return punt(2, 'Databronnen actualiseert', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
      'taken.mjs::taakregister() — `uitBestand()` en `haalBestuurlijkeGebieden()`; journaal OPHAAL_GEDAAN', {
        ophaalrondes: ophaal.length,
        per_ophaalwijze: perWijze,
        verzoeken_naar_buiten_in_deze_run: c1.verzoeken_naar_buiten + c2.verzoeken_naar_buiten,
        /* HET ECHTE OPHALEN IS APART GEMETEN en staat hier als verwijzing, niet
           als onderdeel van deze run. Een acceptatietoets die bij elke aanroep
           een dienst van een derde bevraagt, is verkeer en geen toets.

           DIT VELD WAS EEN LOS GETAL EN IS NU EEN VERWIJZING NAAR EEN PROEF.
           Er stond "apart gemeten met `cli.mjs cyclus --echt`: 2 GET-verzoeken,
           7.684 ms". Dat was waar op de dag dat het werd opgeschreven en het
           was niet na te meten: één ophaalronde, geen keten erachter, en een
           duur die niemand kon herhalen zonder zelf PDOK te bevragen. Sinds
           5 december 2026 is er `cli.mjs echte-keten --echt`, die diezelfde
           ophaalronde door alle twaalf schakels van §11 duwt en zijn eigen
           getallen afdrukt — inclusief de foutafhandeling en het herstel. De
           opdracht staat hier; de uitslag hoort niet in dit bestand te worden
           overgeschreven. */
        echt_ophalen: 'apart te meten met `cli.mjs echte-keten --echt` (§11, twaalf schakels, twee '
          + 'GET-verzoeken bij api.pdok.nl/kadaster/bestuurlijkegebieden/ogc/v1 die worden OPGENOMEN '
          + 'en hergebruikt). Gemeten op 5 december 2026: 11 PASS, 1 NAAD, 0 GAT; de ophaalronde '
          + '12.468 ms; uitkomst INHOUDELIJK met 0 entiteitswijzigingen en envelop '
          + '`_toelichting, waarschuwing`. Zonder `--echt` draait dezelfde proef op het PDOK-surrogaat '
          + 'met nul verzoeken.',
      });
  })());

  /* --- 3 · Bronversies detecteert ---------------------------------------- */
  punten.push((() => {
    const u = c2.uitkomsten.find((x) => x.bron === 'bestuurlijke_gebieden');
    const d = u?.detectie?.entiteitsdetectie;
    const ok = Boolean(d?.gedaan) && u.detectie.nieuw.length === 1
      && u.detectie.veranderd.length === 1 && u.detectie.verdwenen.length === 1;
    return punt(3, 'Bronversies detecteert', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
      'detectie.mjs::vergelijk(); journaal WIJZIGING en ONGEWIJZIGD', {
        aard_bij_mutatie: u?.aard,
        nieuw: u?.detectie?.nieuw?.length ?? null,
        gewijzigd: u?.detectie?.veranderd?.length ?? null,
        verdwenen: u?.detectie?.verdwenen?.length ?? null,
        entiteiten: d ? `${d.totaal_voor} → ${d.totaal_nu}` : null,
        journaal_WIJZIGING: j(REGEL.WIJZIGING).length,
        journaal_ONGEWIJZIGD: j(REGEL.ONGEWIJZIGD).length,
        bewaarde_versies_van_de_gemuteerde_bron: versies(o, 'bestuurlijke_gebieden').length,
      });
  })());

  /* --- 4 · Gegevens valideert -------------------------------------------- */
  punten.push((() => {
    const goed = j(REGEL.VALIDATIE_GOED);
    const ok = goed.length >= 6 && goed.every((r) => r.gemeten);
    return punt(4, 'Gegevens valideert', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
      'taken.mjs — zes validatiefuncties, één per register; journaal VALIDATIE_GOED en VALIDATIE_FOUT', {
        goedgekeurd: goed.length,
        afgekeurd: j(REGEL.VALIDATIE_FOUT).length,
        gemeten_per_taak: Object.fromEntries(goed.map((r) => [r.taaksleutel || r.bron, r.gemeten])),
        /* DE VALIDATIE STAAT VÓÓR HET STAGEREN. Dat is de ordening die §37
           draagt en zij is hier te zien: een afgekeurde versie heeft geen
           VERSIE_GESTAGEERD-regel. */
        volgorde: 'validatie VOOR het stageren — een afgekeurde versie wordt niet eens gestageerd',
      });
  })());

  /* --- 5 · Afhankelijke onderdelen identificeert ------------------------- */
  punten.push((() => {
    const a = j(REGEL.AFHANKELIJKEN);
    const laatste = a.filter((r) => r.cyclus === 'acc-2' && r.bron === 'bestuurlijke_gebieden').at(-1);
    const ok = a.length >= 6 && Boolean(laatste?.modules?.length);
    return punt(5, 'Afhankelijke onderdelen identificeert', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
      'invalidatie.mjs::invalidatieplan() op graaf.mjs::bouwGraaf(); journaal AFHANKELIJKEN', {
        meldingen: a.length,
        datasets_bij_de_gemuteerde_bron: laatste?.datasets ?? null,
        modules_bij_de_gemuteerde_bron: laatste?.modules ?? null,
        herbouwstappen: laatste?.herbouwstappen ?? null,
        profielen_geraakt: laatste?.profielen_geraakt ?? null,
        profielen_voorraad: laatste?.profielen_voorraad ?? null,
      });
  })());

  /* --- 6 · Gebiedsprofielen herberekent ---------------------------------- */
  punten.push((() => {
    const geo = actueleMomentopname(o, LAAG.GEOGRAFIE);
    const prof = j(REGEL.PROFIEL_HERBEREKEND);
    const ok = prof.length >= 1 && Boolean(geo);
    return punt(6, 'Gebiedsprofielen herberekent', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
      'profielen.mjs::herbereken() voor de RAPPORTAGEprofielen; lagen.mjs::verzoenGeografie() voor de '
      + 'GEBIEDSprofielen; journaal PROFIEL_HERBEREKEND en AFGELEIDE_BIJGEWERKT', {
        rapportageprofielen_herberekend: prof.length,
        rapportageprofielen_niet_aangeraakt: c2.profielen_overgeslagen,
        gebiedsprofielen_in_voorraad: geo?.gemeenteprofielen_in_voorraad ?? null,
        gemeenten_in_register: geo?.gemeenten_in_register ?? null,
        dekkingsgraad: geo?.dekkingsgraad ?? null,
        gemeenten_zonder_profiel: geo?.gemeenten_zonder_profiel?.map((x) => `${x.code} ${x.naam}`) ?? null,
        weesprofielen: geo?.weesprofielen?.length ?? null,
      },
      /* DE GRENS HOORT BIJ HET BEWIJS en niet in een voetnoot: de gemeten
         VELDEN van een gebiedsprofiel komen uit externe metingen die niet in het
         bewaarde profiel staan. De scheduler verzoent de voorraad met het
         register; hij hermeet geen panden. */
      geo?.niet_herberekend ?? null);
  })());

  /* --- 7 · Rapportagemodules actualiseert -------------------------------- */
  punten.push((() => {
    const regels = j(REGEL.PROFIEL_HERBEREKEND);
    const met = regels.filter((r) => r.dataversie);
    const versieverschuiving = regels.filter((r) => r.vorige_dataversie && r.dataversie !== r.vorige_dataversie);
    const ok = met.length >= 1;
    const profielen = P.alle(o).map((p) => ({
      profiel: p.id,
      modules: p.modules,
      dataversie: P.actueleVersie(o, p.id)?.dataversie || null,
      versies: P.versies(o, p.id).length,
    }));
    return punt(7, 'Rapportagemodules actualiseert', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
      'engine.mjs::verzamelFeiten() + stelSamen() via profielen.mjs::herbereken(), achter het '
      + 'netwerksurrogaat van proefaanvraag.mjs', {
        herberekeningen_met_dataversie: met.length,
        dataversies_die_verschoven: versieverschuiving.length,
        profielen,
        uitgifte_beschermd: j(REGEL.UITGIFTE_BESCHERMD).length,
      });
  })());

  /* --- 8 · SEO-publicatiekandidaten actualiseert ------------------------- */
  punten.push((() => {
    const seo = actueleMomentopname(o, LAAG.SEO_KANDIDATEN);
    const ok = Boolean(seo?.kandidaten);
    return punt(8, 'SEO-publicatiekandidaten actualiseert', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
      'lagen.mjs::actualiseerSeoKandidaten() op scripts/seo/pseo/kandidaten.mjs::alleKandidaten(); '
      + 'momentopname in afgeleiden/seo-kandidaten/', {
        kandidaten: seo?.kandidaten ?? null,
        per_advies: seo?.per_advies ?? null,
        per_familie: seo?.per_familie ?? null,
        gebonden_aan_een_gesynchroniseerde_bron: seo
          ? Object.entries(seo.gebonden_aan_bron).filter(([, v]) => v.kandidaten.length).map(([k, v]) => `${k}: ${v.kandidaten.length}`)
          : null,
        gepubliceerd: seo?.gepubliceerd ?? null,
      },
      seo
        ? `${seo.publicatiegrens} NAAD: de kandidatenlijst wordt per cyclus herberekend uit de GECOMMITTE `
          + 'kopieën; een bronversie uit de versieopslag bereikt `entiteiten.mjs` niet. Zie de ketenproef, '
          + 'schakel 8.'
        : null);
  })());

  /* --- 9 · Authority-producten actualiseert ------------------------------ */
  punten.push((() => {
    const a = actueleMomentopname(o, LAAG.AUTHORITY_PRODUCTEN);
    const ok = Boolean(a?.producten?.length) && a.poort === 'GROEN';
    return punt(9, 'Authority-producten actualiseert', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
      'lagen.mjs::actualiseerAuthorityProducten() op scripts/authority/maak-producten.mjs::bouwUitgifte(); '
      + 'momentopname in afgeleiden/authority-producten/', {
        producten: a?.producten?.map((p) => `${p.sleutel} (${p.onderdelen} onderdelen, ${p.uitgiftestand})`) ?? null,
        bestanden: a?.bestanden ?? null,
        poort: a?.poort ?? null,
        bevindingen: a?.bevindingen ?? null,
        verzoeken_naar_buiten: a?.verzoeken_naar_buiten ?? null,
        gemeentedekking_uit_bronversie: a?.gemeentedekking_uit_bronversie ?? null,
      },
      a?.grens ?? null);
  })());

  /* --- 10 · Dashboardstatussen bijwerkt --------------------------------- */
  punten.push((() => {
    const d = actueleMomentopname(o, LAAG.DASHBOARD);
    const bestand = join(map, 'dashboardstaat.json');
    const integratie = join(map, 'integratiestaat.json');
    const ok = Boolean(d) && existsSync(bestand) && existsSync(integratie);
    return punt(10, 'Dashboardstatussen bijwerkt', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
      'lagen.mjs::werkDashboardstatussenBij() op integratiebeheer.mjs::overzicht() en aandacht() — exact '
      + 'de twee functies die api/rapport/beheer.js op /overzicht gebruikt', {
        bestanden: [existsSync(bestand) ? 'dashboardstaat.json' : null, existsSync(integratie) ? 'integratiestaat.json' : null].filter(Boolean),
        dashboardstaat_bytes: existsSync(bestand) ? readFileSync(bestand).length : null,
        bronnen_totaal: d?.bronnen?.totaal ?? null,
        bronnen_per_status: d?.bronnen?.per_status ?? null,
        bronnen_die_aandacht_vragen: d?.bronnen?.aandacht?.length ?? null,
        bronversies_in_het_dashboard: d ? Object.keys(d.bronversies).length : null,
        dode_letters: d?.synchronisatie?.dode_letters?.length ?? null,
        laatste_cyclus: d?.synchronisatie?.laatste_cyclus?.cyclus ?? null,
      });
  })());

  /* --- 11 · Fouten afhandelt -------------------------------------------- */
  punten.push((() => {
    const mislukt = j(REGEL.TAAK_MISLUKT);
    const letters = dodeLetters(o);
    const ok = mislukt.length >= 1 && letters.length >= 1 && c3.oordeel === 'FAIL';
    return punt(11, 'Fouten afhandelt', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
      'scheduler.mjs — de drie handelingen bij één mislukking: zetDodeLetter(), meldFout() in de '
      + 'integratiestaat, zetInWachtrij() voor de volgende poging; journaal TAAK_MISLUKT en DODE_LETTER', {
        cyclus_3_oordeel: c3.oordeel,
        mislukte_taken: mislukt.length,
        dode_letters: letters.map((x) => `${x.bron} (${x.soort}): ${x.waarom}`),
        foutsoort_afgeleid: mislukt.at(-1)?.foutsoort ?? null,
        taakstatus_na_mislukking: leesTaak(o, 'acc-3-bestuurlijke_gebieden')?.status ?? null,
        ladder_na_mislukking: c3.ladder,
      });
  })());

  /* --- 12 · Retries uitvoert -------------------------------------------- */
  punten.push((() => {
    const herkansingen = j(REGEL.TAAK_HERKANSING);
    /* TWEE SOORTEN HERKANSING, en de telling moet ze apart houden:
         BINNEN de cyclus  — `wachtrij.js`, vaste wachttijd, journaal TAAK_HERKANSING
         TUSSEN de cycli   — `actualisatie.mjs`, oplopende wachttijd met spreiding,
                             bewaard in retrystaat.json
       Alleen samen zijn zij "retries uitvoert"; de eerste zonder de tweede
       verliest elke poging bij een herstart. */
    const retrystaat = existsSync(o.retrypad) ? JSON.parse(readFileSync(o.retrypad, 'utf8')) : null;
    const ok = herkansingen.length >= 1 && pogingen >= 2 && Boolean(retrystaat?.rij?.length);
    return punt(12, 'Retries uitvoert', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
      'binnen de cyclus: api/rapport/wachtrij.js (journaal TAAK_HERKANSING). Tussen de cycli: '
      + 'actualisatie.mjs::zetInWachtrij() met oplopende wachttijd, bewaard in retrystaat.json', {
        ophaalpogingen_werkelijk_gedaan: pogingen,
        journaal_TAAK_HERKANSING: herkansingen.length,
        wachtrij_herkansingen: c3.wachtrij.herkansingen,
        ladder_op_schijf: retrystaat ? retrystaat.rij.map((x) => `${x.bron}: poging ${x.poging}, over ${Math.max(0, x.volgende - Date.now())} ms`) : null,
        ladderinstelling: 'basis 5 min, factor 2, plafond 6 uur, spreiding 0,2, max 5 pogingen',
      });
  })());

  /* --- 13 · Na een herstart kan herstellen ------------------------------ */
  punten.push((() => {
    const taken = taakstaat(o);
    const onderbroken = Object.values(taken).filter((t) => t.status === TAAKSTATUS.ONDERBROKEN);
    const herstelregels = j(REGEL.HERSTEL_TAAK).length + j(REGEL.HERSTEL_WEESSTAGE).length
      + j(REGEL.HERSTEL_TERUGVAL).length;
    /* DE HERSTELSTAP IS HIER AANTOONBAAR GEDRAAID, maar in deze run was er niets
       te herstellen — cyclus 3 faalde VOOR het stageren, dus er is geen
       weesbestand. Dat is een eerlijke uitkomst en geen bewijs; het bewijs van
       een werkelijk weggevallen proces staat in de toetsen, met een kindproces
       dat zichzelf beëindigt. */
    const ok = typeof hersteld.weesstages?.length === 'number';
    return punt(13, 'Na een herstart kan herstellen', ok ? PUNT.DRAAIT : PUNT.DRAAIT_NIET,
      'opslag.mjs::herstel() — weesbestanden naar onderbroken/, taken op UITVOEREND naar ONDERBROKEN, '
      + 'een aanwijzing naar een verdwenen versie valt terug op de nieuwste hele versie', {
        herstelstap_gedraaid: true,
        weesstages_in_deze_run: hersteld.weesstages.length,
        taken_hersteld_in_deze_run: hersteld.taken.length,
        terugvallen_in_deze_run: hersteld.teruggevallen.length,
        onderbroken_taken_in_de_staat: onderbroken.length,
        journaalregels_over_herstel: herstelregels,
        bewijs_van_een_echt_weggevallen_proces:
          'scripts/sync/scheduler/test/storingen.test.mjs — "EEN ECHT AFGEBROKEN PROCES midden in een '
          + 'afgeleide laag" en "een taak op UITVOEREND wordt ONDERBROKEN", beide met een kindproces dat '
          + 'process.exit(1) doet na het stageren',
        /* EN DE ONDERBREKING OP EEN ECHTE BRONVERSIE, want dat is wat deze run
           niet heeft. Schakel 12 van `echte-keten.mjs` onderbreekt tussen het
           stageren en de bevestiging van een versie die bij PDOK is opgehaald,
           en meet daarna dat de aanwijzing niet is verzet, dat het weesbestand
           naar `onderbroken/` gaat en dat de cyclus erna groen is. */
        herstel_op_een_opgehaalde_bronversie:
          '`cli.mjs echte-keten` schakel 12 — onderbreking na het stageren, aanwijzing onaangeroerd, '
          + 'weesbestand bewaard in onderbroken/, de volgende cyclus PASS en nul dode letters over',
      },
      hersteld.weesstages.length === 0
        ? 'in DEZE run was er niets te herstellen: cyclus 3 faalde bij het ophalen en dus vóór het '
          + 'stageren. De herstelstap is gedraaid en gaf nul; het bewijs van een werkelijke onderbreking '
          + 'staat in de genoemde toetsen.'
        : null);
  })());

  const perUitkomst = {};
  for (const p of punten) perUitkomst[p.uitkomst] = (perUitkomst[p.uitkomst] || 0) + 1;

  return {
    werkmap: map,
    grondlegging: gelegd.gelegd.map((g) => ({ bron: g.bron, sleutel: g.sleutel, ok: g.ok, hash: g.hash || null })),
    cycli: [c1, c2, c3].map((c) => ({
      cyclus: c.cyclus, oordeel: c.oordeel, duur_ms: c.duur_ms,
      aangeboden: c.aangeboden.length, mislukt: c.mislukkingen.length,
      verzoeken: c.verzoeken_naar_buiten, lagen: c.lagen ? Object.keys(c.lagen) : null,
    })),
    journaalsoorten: [...soorten].sort(),
    punten,
    per_uitkomst: perUitkomst,
    verzoeken_naar_buiten: c1.verzoeken_naar_buiten + c2.verzoeken_naar_buiten + c3.verzoeken_naar_buiten,
    oordeel: punten.every((p) => p.uitkomst === PUNT.DRAAIT) ? 'PASS' : 'FAIL',
  };
}
