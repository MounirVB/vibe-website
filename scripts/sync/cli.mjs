#!/usr/bin/env node
/* ============================================================================
   SYNC — DE AANROEPBARE LAAG
   ----------------------------------------------------------------------------
   Alles wat deze laag kan, is hier aan te roepen. Zeven opdrachten:

     graaf          de afhankelijkheidsgraaf, met de bevindingen
     drift          de met de hand bijgehouden bronlijst tegen de code
     omgekeerd      wat valt om als bron X wegvalt — GEMETEN, met ablatie
     actualiteit    per bron en per dataset: gemeten op, houdbaar tot, gevolg
     invalidatie    wat moet er opnieuw als bron X wijzigt
     draaiboek      wat zou er moeten draaien, en met welke frequentie
     bevindingen    alleen de lijst bevindingen, kortst mogelijke uitvoer

   DEZE CLI IS READ-ONLY. Hij leest code en data, en schrijft niets — geen
   bestand, geen cron, geen proces. `omgekeerd` draait de engine, maar
   uitsluitend met het netwerksurrogaat uit `proefaanvraag.mjs`: nul verzoeken
   naar buiten.

   Met `--json` komt de volledige uitkomst als JSON op stdout, zodat de
   hoofdsessie hem kan verwerken zonder de tekstuitvoer te hoeven ontleden.

   DE TOETSEN VAN DEZE LAAG, EN WAAR ZIJ MEELOPEN — gemeten 30 november 2026:

     node --test "scripts/sync/test/*.test.mjs"     deze laag alleen
     npm test                                       de volledige suite
                                                    (scripts/toets.mjs)

   Dat tweede is een correctie op een eerdere naadbeschrijving van deze laag.
   Die zei: "voeg de glob toe aan de bestaande `node --test`-regel in
   .github/workflows/poort.yml". Zo'n regel bestaat daar niet —
   `grep -rn 'node --test' .github/workflows/` geeft nul treffers — en de
   npm-scripts die poort.yml wél aanroept (`test:eenheid`, `poort`, `migreer`)
   horen bij `intelligence/package.json`: die job draait met
   `working-directory: intelligence`. Het werkelijke gat was dat geen enkel
   commando de hele suite draaide. Dat gat is inmiddels gedicht met
   `scripts/toets.mjs`, dat elk `.test.mjs` zoekt in plaats van een handlijst te
   volgen; `node scripts/toets.mjs --lijst` noemt de vier toetsbestanden van
   deze laag. De toets `het suitecommando van de repository ontdekt deze
   toetsen ook` in test/omgekeerd.test.mjs houdt dat vast.
   ========================================================================== */
import { bouwGraaf, drift, samenvatting, moduleDatasets } from './graaf.mjs';
import { omgekeerdAlles, meetBron, vergelijkMetRegister, ABLATIEMODUS } from './omgekeerd.mjs';
import { actualiteitPerBron, actualiteitPerDataset, actualiteitSamenvatting, ACTUALITEIT } from './actualiteit.mjs';
import { invalidatieplan, draaiboek } from './invalidatie.mjs';
import { draaiCyclus } from './scheduler/scheduler.mjs';
import { vernieuwVoorraad } from '../rapport/capaciteit/voorraad.mjs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL_SYNC = resolve(join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
import { bronsleutels } from '../rapport/integratiebeheer.mjs';

const args = process.argv.slice(2);
const opdracht = args[0] || 'graaf';
const alsJson = args.includes('--json');
const vrij = args.slice(1).filter((a) => !a.startsWith('--'));

const uit = (regel = '') => process.stdout.write(`${regel}\n`);
const json = (x) => uit(JSON.stringify(x, vervang, 2));

/* Een `Map` wordt in JSON stil een leeg object. Deze graaf draagt vijf Maps,
   dus zonder deze vervanger levert `--json` een uitvoer waarin de halve graaf
   ontbreekt zonder dat er iets misgaat. */
function vervang(sleutel, waarde) {
  if (waarde instanceof Map) return Object.fromEntries(waarde);
  if (waarde instanceof Set) return [...waarde];
  return waarde;
}

function tabel(rijen, kolommen) {
  const breedtes = kolommen.map((k) => Math.max(k.kop.length, ...rijen.map((r) => String(k.van(r) ?? '').length)));
  uit(kolommen.map((k, i) => k.kop.padEnd(breedtes[i])).join('  '));
  uit(breedtes.map((b) => '-'.repeat(b)).join('  '));
  for (const r of rijen) uit(kolommen.map((k, i) => String(k.van(r) ?? '').padEnd(breedtes[i])).join('  '));
}

function eisBron(naam) {
  if (!naam) {
    uit(`geef een bronsleutel mee. Bekend zijn:\n  ${bronsleutels().join(', ')}`);
    process.exit(2);
  }
  if (!bronsleutels().includes(naam)) {
    uit(`'${naam}' staat niet in BRONREGISTER. Bekend zijn:\n  ${bronsleutels().join(', ')}`);
    process.exit(2);
  }
  return naam;
}

switch (opdracht) {
  case 'graaf': {
    const g = bouwGraaf();
    if (alsJson) { json({ samenvatting: samenvatting(g), bronnen: g.bronnen, modules: g.modules, datasets: g.datasets, paginalaag: g.paginalaag, bevindingen: g.bevindingen }); break; }
    const s = samenvatting(g);
    uit('AFHANKELIJKHEIDSGRAAF — afgeleid uit de code');
    uit('');
    uit(`bronnen            ${s.bronnen} (met adapter: ${s.bronnen_met_adapter}, met module: ${s.bronnen_met_module}, ongebruikt: ${s.bronnen_ongebruikt})`);
    uit(`modules            ${s.modules} (zonder bron: ${s.modules_zonder_bron.join(', ') || 'geen'})`);
    uit(`kansen             ${s.kansen}`);
    uit(`datasets           ${s.datasets}`);
    uit(`routes             ${s.routes} (INDEX: ${s.routes_index})`);
    uit(`rapport valt om    ${s.rapport_valt_om.join(', ')}`);
    uit('');
    const rijen = [...g.bronnen.values()].filter((b) => !b.ongebruikt);
    tabel(rijen, [
      { kop: 'BRON', van: (r) => r.bron },
      { kop: 'ADAPTER', van: (r) => r.adapters.map((a) => a.functie).join('/') || '-' },
      { kop: 'FEITEN', van: (r) => r.feiten.join(',') || '-' },
      { kop: 'MODULES', van: (r) => r.modules.map((m) => m.module).join(',') || '-' },
      { kop: 'DATASETS', van: (r) => r.datasets.length },
      { kop: 'SEO', van: (r) => r.generatoren.length },
    ]);
    uit('');
    uit(`ONGEBRUIKT (${s.bronnen_ongebruikt}): ${[...g.bronnen.values()].filter((b) => b.ongebruikt).map((b) => b.bron).join(', ')}`);
    /* Niet één getal voor twee verschillende dingen. Zie G2 bij deze bronnen. */
    if (s.bronnen_ongebruikt_met_voorbehoud.length) {
      uit(`  waarvan HARD ongebruikt: ${s.bronnen_ongebruikt_hard}`);
      uit(`  met voorbehoud (${s.bronnen_ongebruikt_met_voorbehoud.length}): `
        + `${s.bronnen_ongebruikt_met_voorbehoud.join(', ')} — de handlijst of een dubbelzinnige `
        + 'bronnaam wijst wél naar deze bronnen; zie bevinding G2');
    }
    uit('');
    uit(`BEVINDINGEN: ${g.bevindingen.length} — zie \`node scripts/sync/cli.mjs bevindingen\``);
    break;
  }

  case 'drift': {
    const g = bouwGraaf();
    const d = drift(g);
    if (alsJson) { json(d); break; }
    uit('DE HANDLIJST IN integratiebeheer.mjs TEGEN DE CODE');
    uit('');
    uit('`alleen_in_code` = de code leest een feit of bestand van deze bron, het register');
    uit('beschrijft het gevolg niet. `alleen_in_register` = het register noemt een module die');
    uit('het feit niet meer leest, OF een afhankelijkheid die alleen via een cascade of een');
    uit('eigen loader loopt en dus niet statisch te zien is.');
    uit('');
    tabel(d, [
      { kop: 'BRON', van: (r) => r.bron },
      { kop: 'ALLEEN IN CODE', van: (r) => r.alleen_in_code.join(',') || '-' },
      { kop: 'ALLEEN IN REGISTER', van: (r) => r.alleen_in_register.join(',') || '-' },
      { kop: 'GEVOLG', van: (r) => r.gevolg_in_register },
    ]);
    break;
  }

  case 'omgekeerd': {
    const bron = vrij[0];
    if (bron) {
      eisBron(bron);
      const modus = vrij[1] && ABLATIEMODUS[vrij[1]] ? vrij[1] : ABLATIEMODUS.LIVE_STORING;
      const m = await meetBron(bron, modus);
      if (alsJson) { json(m); break; }
      drukMeting(m);
      break;
    }
    const r = await omgekeerdAlles();
    if (alsJson) {
      json({ samenvatting: r.samenvatting, metingen: r.metingen, vergelijking: vergelijkMetRegister(r.metingen) });
      break;
    }
    uit('DE OMGEKEERDE VRAAG — gemeten met ablatie, zonder netwerkverkeer');
    uit('');
    for (const m of r.metingen) {
      if (m.methode === 'NIET_MEETBAAR') continue;
      drukMeting(m);
      uit('');
    }
    const niet = r.metingen.filter((m) => m.methode === 'NIET_MEETBAAR');
    uit(`NIET MEETBAAR (${niet.length}) — PER GROND, want deze bronnen verschillen:`);
    /* Eén gedeelde regel onder zeventien bronnen was een vulling en geen reden.
       Gelijke gronden worden samengevoegd; de bronnen die een eigen voorbehoud
       dragen, krijgen hun eigen regel. */
    const perGrond = new Map();
    for (const m of niet) {
      if (!perGrond.has(m.waarom)) perGrond.set(m.waarom, { grond: m.grond, bronnen: [] });
      perGrond.get(m.waarom).bronnen.push(m.bron);
    }
    for (const [waarom, g] of perGrond) {
      uit(`  ${g.grond} (${g.bronnen.length}): ${g.bronnen.join(', ')}`);
      uit(`    ${waarom}`);
    }
    uit('');
    const s = r.samenvatting;
    uit(`NETWERK: ${s.netwerk.waarom}`);
    uit('');
    uit(`GEMETEN TEGEN HET REGISTER — ${s.metingen_gedraaid} metingen over ${s.bronnen_gemeten} bronnen`
      + (s.bronnen_in_twee_modi.length
        ? ` (${s.bronnen_in_twee_modi.join(', ')} is in twee modi gemeten en levert dus twee rijen)`
        : ''));
    tabel(vergelijkMetRegister(r.metingen), [
      { kop: 'BRON', van: (x) => x.bron },
      { kop: 'MODUS', van: (x) => x.modus },
      { kop: 'GEMETEN', van: (x) => x.gemeten },
      { kop: 'VASTGELEGD', van: (x) => x.vastgelegd },
      { kop: 'OORDEEL', van: (x) => (x.gelijk ? 'GELIJK' : 'VERSCHIL') },
    ]);
    break;
  }

  case 'actualiteit': {
    const s = actualiteitSamenvatting();
    if (alsJson) { json({ samenvatting: s, bronnen: actualiteitPerBron().rijen, datasets: actualiteitPerDataset() }); break; }
    uit(`ACTUALITEIT — peildatum ${s.peildatum}`);
    uit('');
    uit(`bronnen   actueel ${s.bronnen.actueel} · verouderd ${s.bronnen.verouderd} · geen meetdatum ${s.bronnen.geen_meetdatum} · geen houdbaarheid ${s.bronnen.geen_houdbaarheid} · levert niets ${s.bronnen.geen_herkomst}`);
    uit(`datasets  actueel ${s.datasets.actueel} · verouderd ${s.datasets.verouderd} · geen meetdatum ${s.datasets.geen_meetdatum} · geen houdbaarheid ${s.datasets.geen_houdbaarheid} · redactie/configuratie ${s.datasets.geen_herkomst}`);
    uit('');
    const rijen = actualiteitPerBron().rijen.filter((r) => r.oordeel !== ACTUALITEIT.GEEN_HERKOMST);
    tabel(rijen, [
      { kop: 'BRON', van: (r) => r.bron },
      { kop: 'OORDEEL', van: (r) => r.oordeel },
      { kop: 'STATUS', van: (r) => r.status },
      { kop: 'GEMETEN', van: (r) => r.meetdatum || '-' },
      { kop: 'OUD', van: (r) => (r.ouderdom_dagen ?? '-') },
      { kop: 'HOUDB.', van: (r) => (r.houdbaarheid_dagen ?? '-') },
      { kop: 'GEVOLG', van: (r) => r.gevolg_van_wegvallen },
    ]);
    uit('');
    uit('DATASETS ZONDER MEETDATUM — niemand kan zien of deze nog kloppen:');
    for (const d of s.datasets_zonder_meetdatum) {
      uit(`  ${d.dataset}  (bron: ${d.bron || 'onbekend'}, gelezen door ${d.gelezen_door} script(s))`);
    }
    uit('');
    for (const r of rijen.filter((x) => x.oordeel === ACTUALITEIT.VEROUDERD || x.oordeel === ACTUALITEIT.GEEN_MEETDATUM)) {
      uit(`WAT NU · ${r.bron}: ${r.wat_nu}`);
    }
    break;
  }

  case 'invalidatie': {
    const bron = eisBron(vrij[0]);
    const p = invalidatieplan(bron);
    if (alsJson) { json(p); break; }
    uit(`INVALIDATIE · ${bron} — ${p.naam}`);
    uit('');
    uit(p.conclusie);
    uit('');
    uit(`datasets van deze bron: ${p.datasets.join(', ') || 'geen'}`);
    uit(`modules die hem lezen:  ${p.modules.join(', ') || 'geen'}`);
    uit('');
    if (p.stappen.length) {
      uit('DRAAIORDE (niet uitgevoerd):');
      for (const s of p.stappen) {
        uit(`  ronde ${s.ronde}  ${s.opdracht}`);
        uit(`           omdat: ${s.omdat.join(', ')}`);
        uit(`           schrijft: ${[...s.schrijft, ...(s.overige_uitvoer || [])].join(', ') || '-'}`);
      }
    } else {
      uit('DRAAIORDE: geen enkel script; deze bron voedt geen gecommit bestand.');
    }
    uit('');
    if (p.overgeslagen.length) {
      uit('OVERGESLAGEN (ophaalscripts; alleen meenemen als u die bron wilt verversen):');
      for (const o of p.overgeslagen) uit(`  ${o.opdracht}`);
      uit('');
    }
    if (p.keuringen.length) uit(`KEURINGEN na de herbouw: ${p.keuringen.map((k) => k.opdracht).join(' ; ')}`);
    uit('');
    uit(`RAPPORTAGES: ${p.rapportages.geraakt === null ? p.rapportages.waarom : `${p.rapportages.geraakt} van ${p.rapportages.voorraad} geraakt (${p.rapportages.bezocht} bezocht)`}`);
    for (const m of p.mensenwerk) uit(`MENSENWERK: ${m.wat}`);
    uit('');
    uit(p.uitvoering);
    break;
  }

  case 'draaiboek': {
    const d = draaiboek();
    if (alsJson) { json(d); break; }
    uit(`DRAAIBOEK — peildatum ${d.peildatum}`);
    uit('');
    uit(d.uitvoering);
    uit('');
    uit(`NU AAN DE ORDE (${d.nu_aan_de_orde.length}), zwaarste gevolg bovenaan:`);
    for (const r of d.nu_aan_de_orde) {
      uit(`  ${r.bron} — ${r.oordeel}, laatst gemeten ${r.laatste_meting || 'nooit'}, frequentie ${r.frequentie_dagen ?? '-'} dagen (${r.grond})`);
      uit(`    gevolg bij wegvallen: ${r.gevolg_van_wegvallen}; modules: ${r.modules.join(', ') || 'geen'}`);
      uit(`    ophalen: ${r.ophalen}`);
      if (r.daarna.length) uit(`    daarna:  ${r.daarna.join(' ; ')}`);
    }
    uit('');
    tabel(d.regels, [
      { kop: 'BRON', van: (r) => r.bron },
      { kop: 'FREQ', van: (r) => (r.frequentie_dagen ?? '-') },
      { kop: 'GROND', van: (r) => r.grond },
      { kop: 'WIJZIGBAAR', van: (r) => (r.mag_beheerder_wijzigen ? 'ja' : 'nee') },
      { kop: 'OORDEEL', van: (r) => r.oordeel || '-' },
      { kop: 'STAPPEN', van: (r) => r.daarna.length },
    ]);
    break;
  }

  case 'bevindingen': {
    const g = bouwGraaf();
    if (alsJson) { json(g.bevindingen); break; }
    uit(`BEVINDINGEN (${g.bevindingen.length})`);
    uit('');
    for (const b of g.bevindingen) uit(`${b.code}  ${b.ernst.padEnd(11)} ${b.wat}\n      ${b.waarom}`);
    break;
  }

  /* DE SCHEDULER ALS ACHTSTE OPDRACHT, en niet als tweede ingang.
     §38 verbiedt een tweede scheduler naast de bestaande infrastructuur; dat
     geldt ook voor de bediening. `draaiCyclus()` is asynchroon en dit bestand
     draait op het hoogste niveau al met await, dus hij past hier zonder meer.

     `--echt` bepaalt of de cyclus werkelijk bronnen bevraagt. Zonder die vlag
     draait hij op wat er lokaal ligt. Dat is met opzet omgekeerd ten opzichte
     van wat gemakkelijk is: een proces dat uit zichzelf bronnen bevraagt,
     hoort niet te beginnen omdat iemand een commando verkeerd typte. */
  case 'scheduler': {
    /* `--werkmap <pad>`; standaard `.sync` naast de repositoriewortel. Dit
       bestand kent geen `waarde()`-helper, dus hier de argumentlijst zelf. */
    const i = args.indexOf('--werkmap');
    const werkmap = i !== -1 && args[i + 1] && !args[i + 1].startsWith('--')
      ? resolve(args[i + 1])
      : join(WORTEL_SYNC, '.sync');
    /* `--trigger <sleutel>` IS DE SLEUTEL VAN DE RONDE EN NIET VAN HET PROCES.
       Draait een planner dezelfde ronde twee keer — na een herstart, na een
       tweede klik, na een dubbel afgeleverde webhaak — dan zijn dat twee
       processen met twee cyclus-id's, en `isAlGedaan()` werkt per cyclus-id.
       Met dezelfde trigger doet de tweede aanroep het werk niet opnieuw. */
    const t = args.indexOf('--trigger');
    const trigger = t !== -1 && args[t + 1] && !args[t + 1].startsWith('--') ? args[t + 1] : null;
    const r = await draaiCyclus({
      werkmap,
      echt: args.includes('--echt'),
      trigger,
      cyclusId: (() => { const j = args.indexOf('--cyclus'); return j !== -1 ? args[j + 1] : undefined; })(),
    });
    /* ================================================================
       EEN NIET-GROENE CYCLUS GEEFT EEN NIET-NUL EXITCODE.
       ----------------------------------------------------------------
       Dit stond er niet, en de uitwerking was gemeten: een cyclus die NUL
       taken kon aanbieden omdat elke bron op de opgegeven-lijst stond, meldde
       PASS met exit 0 — en een planner die alleen naar de exitcode kijkt, zag
       een geslaagde nacht. Nu weegt `verslag.oordeel` ook de opgegeven-lijst en
       de openstaande dode letters (zie scheduler.mjs), en wordt dat oordeel
       hier doorgegeven.

       `process.exitCode` en niet `process.exit()`: dat laatste kapt de
       uitvoer af die hieronder nog wordt geschreven.
       ================================================================ */
    if (r.oordeel !== 'PASS') process.exitCode = 1;
    if (alsJson) { json(r); break; }
    uit(`SCHEDULER — cyclus ${r.cyclus} — ${r.oordeel}`);
    uit(`  werkmap      ${werkmap}`);
    uit(`  modus        ${r.echt ? 'ECHT — bronnen worden bevraagd' : 'LOKAAL — geen netwerk'}`);
    uit(`  duur         ${r.duur_ms} ms`);
    if (r.gedraaid === false) {
      /* EEN CYCLUS DIE NIET HEEFT GEDRAAID, MOET DAT ZEGGEN. Zonder deze
         regels leest een geweigerde cyclus als een cyclus zonder werk. */
      uit('  GEDRAAID     NEE');
      uit(`  SLOT         ${r.slot?.reden || 'onbekend'} — ${r.slot?.waarom || ''}`);
      if (r.slot?.houder) {
        uit(`               houder: cyclus ${r.slot.houder.cyclus} (pid ${r.slot.houder.pid}) `
          + `op ${r.slot.houder.hostnaam}, tot ${r.slot.houder.verloopt}`);
      }
      if (r.trigger_al_gedaan) {
        uit(`  TRIGGER      ${r.trigger} is al afgerond in cyclus ${r.trigger_al_gedaan.cyclus} `
          + `(${r.trigger_al_gedaan.oordeel}); er is niets opnieuw gedaan`);
      }
      break;
    }
    uit(`  aangeboden   ${(r.aangeboden || []).length}`
      + `  overgeslagen ${(r.overgeslagen || []).length}`
      + `  afgewezen ${(r.afgewezen || []).length}`);
    uit(`  storingen    opgegeven ${(r.storingen?.opgegeven || []).length}`
      + ` · wachtend ${(r.storingen?.wachtend || []).length}`
      + ` · dode letters ${(r.storingen?.dode_letters || []).length}`);
    if (r.slot?.overgenomen) {
      uit(`  SLOT         overgenomen van cyclus ${r.slot.overgenomen.cyclus || '(zonder naam)'}: `
        + `${r.slot.overgenomen.waarom}`);
    }
    for (const x of (r.slot?.kwijtgeraakt || [])) uit(`  SLOT KWIJT   ${x.reden}: ${x.waarom}`);
    const wees = (r.herstel?.weesstages || []).length;
    const weesLagen = (r.herstel?.weesafgeleiden || []).length;
    if (wees || weesLagen) {
      uit(`  HERSTELD     ${wees} weesstage(s) en ${weesLagen} afgeleide wees(en) van een `
        + 'afgebroken cyclus opgeruimd');
    }
    uit('');
    for (const u of (r.uitkomsten || [])) {
      uit(`  · ${String(u.bron).padEnd(24)} ${u.kort || u.aard}`);
      if (u.verzoeken != null) uit(`      ${u.verzoeken} extern verzoek(en) · hash ${u.hash || '—'}`);
      for (const f of (u.fouten || [])) uit(`      FOUT  ${f.waarom || f}`);
    }
    for (const reden of (r.oordeel_waarom || [])) uit(`  ROOD  ${reden}`);
    /* ══ DE REDEN VAN EEN AFGELEIDE LAAG MOET ERBIJ, EN DAT IS GEMETEN ══════
       `oordeel_waarom` noemt alleen WELKE laag mislukte ("afgeleide laag
       mislukt: opvolging"), niet waarom. De reden zit wél in het verslag, in
       `lagen.<laag>.waarom`, en `lagen.mjs` logt hem ook ("opvolging:
       MISLUKT — ..."), maar die `log` gaat niet naar stdout van deze CLI.

       GEMETEN OP 9 DECEMBER 2026: brondata-ronde 48305952361 viel met
       "ROOD afgeleide laag mislukt: opvolging" en dat was de ENIGE regel. De
       bronnen waren wél gelukt (338 ibis, 342 bestuurlijke gebieden, 32
       rvo_subsidies, 7 koop_sru, met echte externe verzoeken). Daarna is de
       cyclus lokaal drie keer gedraaid — droog, ECHT met een bestaande
       werkmap, en ECHT met een verse werkmap — en alle drie gaven PASS met
       `lagen.opvolging.ok = true`. De storing is dus eigen aan de
       GitHub-runner, en zonder deze regels is er niets om op te zoeken: de
       uitvoer noemt een laag en houdt de reden voor zich.

       Een poort die zegt DAT hij rood is maar niet WAAROM, kost een ronde per
       poging. Dit zijn vier regels. */
    for (const [naam, laag] of Object.entries(r.lagen || {})) {
      if (!laag || laag.ok !== false) continue;
      uit(`  ROOD  laag '${naam}': ${laag.waarom || '(geen reden meegegeven)'}`);
      if (laag.fout) uit(`        fout: ${String(laag.fout).slice(0, 300)}`);
    }
    break;
  }

  /* DE CAPACITEITSVOORRAAD VERNIEUWEN. Dit is de ENIGE plek die de
     capaciteitskaart bevraagt; een rapportage leest alleen de voorraad.
     Zie scripts/rapport/capaciteit/voorraad.mjs voor waarom dat zo moet. */
  case 'capaciteit-vernieuwen': {
    const i2 = args.indexOf('--werkmap');
    const werkmap2 = i2 !== -1 && args[i2 + 1] && !args[i2 + 1].startsWith('--')
      ? resolve(args[i2 + 1]) : null;
    const r = await vernieuwVoorraad({ werkmap: werkmap2 });
    if (alsJson) { json(r); break; }
    uit('CAPACITEITSVOORRAAD VERNIEUWD');
    uit(`  bestand    ${r.pad}`);
    uit(`  bronversie ${r.bronversie}`);
    uit(`  gemeten op ${r.gemeten_op}`);
    uit(`  omvang     ${(r.bytes / 1024 / 1024).toFixed(1)} MB`);
    break;
  }

  default:
    uit('node scripts/sync/cli.mjs <opdracht> [argument] [--json]');
    uit('');
    uit('  graaf                       de afhankelijkheidsgraaf uit de code');
    uit('  drift                       de handlijst tegen de code');
    uit('  omgekeerd [bron] [modus]    wat valt om als een bron wegvalt (gemeten)');
    uit('  actualiteit                 gemeten op, houdbaar tot, gevolg bij verval');
    uit('  invalidatie <bron>          wat moet er opnieuw');
    uit('  draaiboek                   wat zou er moeten draaien, en hoe vaak');
    uit('  bevindingen                 alleen de bevindingen');
    uit('  scheduler [--echt]          een volledige synchronisatiecyclus draaien');
    uit('              [--werkmap PAD] [--trigger SLEUTEL] [--cyclus ID]');
    uit('                              exitcode 1 als het oordeel niet PASS is');
    uit('  capaciteit-vernieuwen       de capaciteitskaart ophalen naar de voorraad');
    uit('');
    uit(`  modus: ${Object.keys(ABLATIEMODUS).join(' | ')}`);
    process.exit(2);
}

function drukMeting(m) {
  uit(`${m.bron} · ${m.modus} · methode ${m.methode}`);
  if (m.methode === 'NIET_MEETBAAR') {
    uit(`  NIET GEMETEN (${m.grond}): ${m.waarom}`);
    uit('  netwerk  NIET GEMETEN: er is in deze rij niets gedraaid, dus er is geen verzoektelling');
    /* De PAGINAKANT is ook zonder ablatie gemeten — zij rekent het routeregister
       na en draait de engine niet. Die regel hier weglaten was precies hoe
       `ibis` stil kon verdwijnen: niet-meetbaar in de keten, maar wel het
       bewijs onder 338 gemeentepagina's. */
    drukPaginas(m);
    return;
  }
  uit(`  rapport: ${m.rapport_voor} → ${m.rapport_na}${m.blokkade || m.waarom ? ` (${m.blokkade || m.waarom})` : ''}`);
  uit(`  gevolg:  gemeten ${m.gemeten_gevolg} · vastgelegd ${m.register_gevolg}`);
  for (const x of m.modules) uit(`  module   ${x.module}: ${x.wat}`);
  for (const k of m.kansen) uit(`  kans     ${k.kans}: ${k.voor} → ${k.na}`);
  if (m.poort.gemeten) {
    if (m.poort.nieuwe_codes.length) uit(`  poort    ${m.poort.ok_voor} → ${m.poort.ok_na}, nieuwe codes ${m.poort.nieuwe_codes.join(',')}`);
  } else {
    uit(`  poort    NIET GEMETEN: ${m.poort.waarom_niet}`);
  }
  drukPaginas(m);
}

function drukPaginas(m) {
  if (m.paginas.meetbaar && m.paginas.draagt_bewijs) {
    uit(`  pagina's ${m.paginas.routes_met_bewijs} dragen bewijs uit deze bron, ${m.paginas.routes_die_index_verliezen} verliezen hun INDEX-staat`);
    for (const v of m.paginas.voorbeelden) uit(`             ${v.route} (score ${v.score_voor} → ${v.score_na})`);
    for (const t of m.paginas.betwiste_toerekening || []) uit(`             TOEREKENING BETWIST: ${t.waarom}`);
  } else if (m.paginas.meetbaar) {
    uit(`  pagina's ${m.paginas.waarom}`);
  } else {
    uit(`  pagina's NIET GEMETEN: ${m.paginas.waarom}`);
  }
}
