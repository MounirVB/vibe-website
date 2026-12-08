#!/usr/bin/env node
/* ============================================================================
   SCHEDULER — DE AANROEPBARE INGANG
   ----------------------------------------------------------------------------
   node scripts/sync/scheduler/cli.mjs <opdracht> [--werkmap PAD] [--json]

     grondleg            de gecommitte kopieën vastleggen als versie nul
     proefopstelling     synthetische profielen aanmelden (nul netwerkverkeer)
     cyclus              één volledige cyclus uit bestandsbronnen
     cyclus --echt       idem, maar bestuurlijke_gebieden wordt WERKELIJK bij
                         PDOK opgehaald: twee GET-verzoeken, read-only
     herverwerk          §35's TWEEDE geval: een VOLLEDIGE herverwerking. Elk
                         profiel dat een verwerkte bron raakt wordt opnieuw
                         berekend, ook als die bron ongewijzigd terugkomt. Dat
                         is wat `cyclus` met opzet niet doet — en wat er nodig
                         is na een rekenwijziging in de engine, want dan zijn
                         de PROFIELEN verouderd en de BRONNEN niet
     synthetisch         één cyclus met een SYNTHETISCHE bronversie: één
                         gemeente omgedoopt, één nieuw, één verdwenen
     onaangeroerd        één cyclus met alleen een nieuwe ophaaldatum — de
                         TECHNISCH_IRRELEVANTE wijziging
     staat               wat er nu in de opslag staat
     journaal [soort]    het journaal, eventueel op soort gefilterd
     herstel             alleen de herstelstap, zonder iets op te halen
     acceptatie          §34: de dertien punten, elk met een gemeten bewijs.
                         Draait drie cycli en een herstelstap in een
                         GEÏSOLEERDE werkmap, met nul verzoeken naar buiten.
     ketenproef          §36: tien schakels van bronwijziging tot dashboard,
                         met één gecontroleerde synthetische mutatie
     echte-keten         §11: twaalf schakels, met een bronversie die bij PDOK
                         is OPGEHAALD als basis — inclusief foutafhandeling en
                         herstel na onderbreking. Met `--echt` twee verzoeken;
                         zonder die vlag op het PDOK-surrogaat, nul verzoeken

   GEEN PLANNER, GEEN DAEMON. Elke opdracht hierboven draait één keer en
   eindigt. Er wordt op deze machine niets ingeschreven in cron of launchd; er
   staan tientallen werkbomen en een achtergrondproces dat uit zichzelf bronnen
   bevraagt, hoort niet te beginnen zonder besluit. Wat er ingeschreven ZOU
   moeten worden en met welke frequentie, staat in `scripts/sync/cli.mjs
   draaiboek` — die laag bestond al en wordt hier niet overgedaan.

   DE WERKMAP. Standaard `.sync/` in de repositoriewortel, dezelfde conventie
   als `.rapporten` van de rapportopslag. Met `--werkmap` of de
   omgevingsvariabele `SYNC_WERKMAP` elders. De werkmap bevat GEEN
   persoonsgegevens: openbare gebiedsregisters en synthetische profielen.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { draaiCyclus, grondleg } from './scheduler.mjs';
import {
  opslag, journaal, versies, actueleVersie, dodeLetters, taakstaat, herstel, REGEL,
  licentiewachtstand, wisLicentiewachtstand,
} from './opslag.mjs';
import { taakregister, aansluiting, valideerGemeenteregister, GEMEENTEREGISTER } from './taken.mjs';
import { naleving, veertien } from './naleving.mjs';
import { monitoring } from './monitoring.mjs';
import { BRONREGISTER } from '../../rapport/integratiebeheer.mjs';
import { bouwGraaf } from '../graaf.mjs';
import * as P from './profielen.mjs';
import {
  proefmutatie, alleenOphaaldatum, mutatieregister, meldProefprofielenAan,
} from './proefopstelling.mjs';
import { WORTEL } from './opslag.mjs';

const args = process.argv.slice(2);
/* GEEN STANDAARDOPDRACHT DIE IETS AANMAAKT. `staat` was hier de standaard, en
   `node cli.mjs` zonder argumenten maakte daarmee de werkmap aan in de
   repositoriewortel — een puntmap die daarna als onopgevolgd bestand in
   `git status` staat. Zonder argumenten hoort een scheduler niets te doen. */
const opdracht = args[0] || 'hulp';
const alsJson = args.includes('--json');
const echt = args.includes('--echt');
const vrij = args.slice(1).filter((a) => !a.startsWith('--'));

function vlag(naam, terugval = null) {
  const i = args.indexOf(`--${naam}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : terugval;
}

const werkmap = vlag('werkmap');
const uit = (regel = '') => process.stdout.write(`${regel}\n`);
const json = (x) => uit(JSON.stringify(x, null, 2));
/* GEEN VOORTGANGSREGELS IN DE JSON-STAND. Ze gingen naar dezelfde stroom als
   het JSON-document, en dan is de uitvoer niet te parseren — gemeten:
   `cyclus --json | JSON.parse` brak op "· geografie: 341/342". Een
   machineleesbare stand hoort één document te zijn. */
const voortgang = alsJson ? () => {} : (m) => uit(`  · ${m}`);

/* ============================================================== opdrachten */

switch (opdracht) {
  case 'grondleg': {
    const r = await grondleg({ werkmap, register: taakregister({ echtOphalen: false }), log: alsJson ? () => {} : uit });
    if (alsJson) { json(r); break; }
    uit(`GRONDLEGGING in ${r.werkmap}`);
    for (const g of r.gelegd) {
      uit(`  ${g.bron.padEnd(24)} ${g.ok ? g.hash : `AFGEKEURD: ${g.fouten.join(' · ')}`}`);
      if (g.gemeten) uit(`  ${' '.repeat(24)} gemeten: ${JSON.stringify(g.gemeten)}`);
    }
    break;
  }

  case 'proefopstelling': {
    const o = opslag({ werkmap });
    const p = meldProefprofielenAan(o);
    if (alsJson) { json(p); break; }
    uit(`${p.length} proefprofielen aangemeld in ${o.werkmap}`);
    for (const x of p) uit(`  ${x.id.padEnd(16)} modules ${x.modules.join(',')} · bronnen ${(x.bronnen || []).join(',')}`);
    break;
  }

  case 'uitgeven': {
    /* Een profiel UITGEVEN: zijn huidige versie wordt bevroren. Vanaf dat
       moment mag geen enkele synchronisatie dat bestand nog aanraken. */
    const o = opslag({ werkmap });
    const id = vrij[0];
    if (!id) { uit('geef een profiel-id mee'); process.exit(2); }
    const huidig = P.actueleVersie(o, id);
    if (!huidig?.dataversie) { uit(`profiel ${id} heeft geen berekende versie; draai eerst een cyclus`); process.exit(2); }
    const p = P.legUitgifteVast(o, id, huidig.dataversie);
    if (alsJson) { json(p); break; }
    uit(`UITGEGEVEN ${id} op dataversie ${p.uitgegeven.dataversie} (bytehash ${p.uitgegeven.bytehash})`);
    uit('Deze versie wordt vanaf nu door geen enkele synchronisatie meer herschreven.');
    break;
  }

  case 'cyclus': {
    /* ======================================================================
       DE PRODUCTIECYCLUS EERBIEDIGT HET BRONREGISTER — G-53984a03
       ----------------------------------------------------------------------
       Dit is het pad waarlangs een cyclus in productie draait, en hier hoort
       `.actualisatie.dagen` uit BRONREGISTER te gelden. Zonder deze vlag
       draait een bron die volgens het register één keer per jaar verandert
       elk uur mee: 1.440 verzoeken per maand, het getal dat
       `kostenmodel.mjs` zelf al noemde.

       `--negeer-frequentie` ZET HEM UIT, en die uitgang is er voor één geval:
       een bron is bij de leverancier gewijzigd en moet nú opnieuw worden
       opgehaald, ook al zegt de klok dat hij nog op tijd is. Hij hoort niet
       in een script of een cron te staan.
       ====================================================================== */
    const eerbiedigFrequentie = !args.includes('--negeer-frequentie');
    /* ======================================================================
       DEZELFDE PRODUCTIE-INGANG VOERT DE HERBOUWKETEN UIT — §35
       ----------------------------------------------------------------------
       Een cyclus die de bron bijwerkt en de afgeleide bestanden laat staan,
       levert een platform dat zichzelf niet actueel houdt. Vanaf hier draaien
       de herbouwstappen die `invalidatie.mjs::uitvoerbaarheid()` toelaat —
       met de uitvoer voor en na gehasht en een verliesproef eromheen.

       `--geen-herbouw` ZET HEM UIT, en die uitgang is er voor één geval: een
       beheerder wil de bronversies bijwerken zonder de afgeleide datasets van
       deze werkboom aan te raken.
       ================================================================== */
    const herbouwUitvoeren = !args.includes('--geen-herbouw');
    /* ======================================================================
       EN DEZELFDE PRODUCTIE-INGANG JAAGT DE COMMERCIËLE OPVOLGING AAN —
       G-d9b84a50.
       ----------------------------------------------------------------------
       `werkAf()` en `maakOpvolgwachtrij()` hadden nul productie-aanroepers;
       elke opvolgactie vroeg een POST met een menselijke naam. Gevolg:
       `HERINNERING_GEGEVENS` met een wachttijd van vijf dagen kon nooit
       afgaan. Vanaf hier draait de opvolgronde mee met de cyclus.

       ER GAAT NIETS NAAR BUITEN TENZIJ ER ADAPTERS WORDEN MEEGEGEVEN, en deze
       ingang geeft er geen: `draaiOpvolgronde()` bouwt dan de geïsoleerde
       omgeving van §21 — testmodus, een verzendweg die gooit, en één
       onbereikbaar adres. `--geen-opvolging` zet ook het PLANNEN uit; dat is
       er voor een beheerder die alleen de bronversies wil bijwerken.
       ================================================================== */
    const opvolgingUitvoeren = !args.includes('--geen-opvolging');
    const r = await draaiCyclus({
      werkmap, echt, eerbiedigFrequentie, herbouwUitvoeren, opvolgingUitvoeren, log: voortgang,
    });
    if (alsJson) { json(r); break; }
    drukVerslag(r);
    break;
  }

  /* ========================================================================
     HERVERWERK — §35's TWEEDE GEVAL, en tot deze ronde bestond het niet.
     ------------------------------------------------------------------------
     `cyclus` is incrementeel: een bron die ONGEWIJZIGD terugkomt laat elk al
     berekend profiel staan. Dat is juist bij een nachtelijke ronde en verkeerd
     na een rekenwijziging in de engine, want dan zijn de PROFIELEN verouderd
     terwijl de BRONNEN dat niet zijn.

     DEZE OPDRACHT HAALT NIETS NIEUWS BIJ EEN DERDE OP tenzij `--echt` erbij
     staat, precies zoals `cyclus`. De herverwerking zit in de
     HERBEREKENING, niet in het ophalen.
     ==================================================================== */
  case 'herverwerk': {
    const r = await draaiCyclus({
      werkmap, echt, volledig: true, herbouwUitvoeren: !args.includes('--geen-herbouw'), log: voortgang,
    });
    if (alsJson) { json(r); break; }
    drukVerslag(r);
    break;
  }

  case 'synthetisch': {
    const r = await draaiCyclus({ werkmap, register: mutatieregister(proefmutatie), log: voortgang });
    if (alsJson) { json(r); break; }
    drukVerslag(r);
    break;
  }

  case 'onaangeroerd': {
    const r = await draaiCyclus({ werkmap, register: mutatieregister(alleenOphaaldatum), log: voortgang });
    if (alsJson) { json(r); break; }
    drukVerslag(r);
    break;
  }

  /* ========================================================================
     LICENTIE-AKKOORD — de enige weg waarlangs de publicatiepoort opengaat.
     ------------------------------------------------------------------------
     Een bron waarvan het gebruiksrecht is veranderd, komt in de
     licentiewachtstand en houdt elke volgende cyclus ROOD. Dat is met opzet:
     een gewijzigde voorwaarde is een besluit en geen storing. Het akkoord
     vraagt een GROND, want een poort die opengaat zonder dat iemand opschrijft
     waarom, is geen poort.
     ==================================================================== */
  case 'licentie': {
    const o = opslag({ werkmap });
    const wat = vrij[0] || 'staat';
    if (wat === 'staat') {
      const w = licentiewachtstand(o);
      if (alsJson) { json({ wachtstand: w }); break; }
      uit(`LICENTIEWACHTSTAND in ${o.werkmap}`);
      if (!w.length) { uit('  geen openstaande licentiewijziging'); break; }
      for (const x of w) {
        uit(`  ${x.taaksleutel.padEnd(24)} ${x.stand}  ${x.was || 'geen'} → ${x.nu || 'geen'}  (sinds ${x.sinds})`);
        uit(`  ${' '.repeat(24)} ${x.waarom}`);
      }
      uit('');
      uit('Een akkoord geven: `licentie akkoord <taaksleutel> --grond "..." [--door "..."]`');
      break;
    }
    if (wat === 'akkoord') {
      const sleutel = vrij[1];
      const grond = vlag('grond');
      if (!sleutel) { uit('geef een taaksleutel mee'); process.exit(2); }
      if (!grond) {
        uit('geef `--grond "..."` mee: zonder opgeschreven reden is de wachtstand een formaliteit');
        process.exit(2);
      }
      const over = wisLicentiewachtstand(o, sleutel, { door: vlag('door'), grond });
      if (alsJson) { json({ akkoord: sleutel, resterend: over }); break; }
      uit(`AKKOORD op ${sleutel}; nog ${over.length} wachtstand(en) open`);
      break;
    }
    uit(`'${wat}' is geen licentieopdracht; bekend zijn: staat, akkoord`);
    process.exit(2);
    break;
  }

  case 'herstel': {
    const o = opslag({ werkmap });
    const r = herstel(o);
    if (alsJson) { json(r); break; }
    uit(`HERSTEL in ${o.werkmap}`);
    uit(`  weesstages   ${r.weesstages.length}${r.weesstages.length ? `: ${r.weesstages.map((x) => `${x.bron}/${x.taak_id}`).join(', ')}` : ''}`);
    uit(`  taken        ${r.taken.length}${r.taken.length ? `: ${r.taken.map((x) => `${x.taak_id} (was ${x.was})`).join(', ')}` : ''}`);
    uit(`  terugvallen  ${r.teruggevallen.length}${r.teruggevallen.length ? `: ${r.teruggevallen.map((x) => `${x.bron} ${x.was}→${x.nu}`).join(', ')}` : ''}`);
    break;
  }

  /* ========================================================================
     AANSLUITING — §35's eerste eis, per bron, met de grond erbij.
     ------------------------------------------------------------------------
     Deze opdracht leest niets uit de werkmap: zij vergelijkt het taakregister
     met BRONREGISTER en de graaf. Een bron die hier NIET op AANGESLOTEN staat,
     draagt de reden ernaast — zie `aansluiting()` in taken.mjs voor de zeven
     gronden en waarom zij worden afgeleid in plaats van opgeschreven.
     ==================================================================== */
  case 'aansluiting': {
    const a = aansluiting({ register: BRONREGISTER, graaf: bouwGraaf() });
    if (alsJson) { json(a); break; }
    uit(`AANSLUITING · ${a.aangesloten} van de ${a.bronnen} bronnen met een taak, over ${a.taken} taken`);
    uit(`  per stand: ${Object.entries(a.per_stand).map(([s, n]) => `${s} ${n}`).join(' · ')}`);
    uit('');
    for (const r of a.rijen) {
      uit(`  ${r.stand.padEnd(15)} ${r.bron.padEnd(24)} ${r.waarom}`);
    }
    if (a.zonder_grond) {
      uit('');
      uit(`  LET OP: ${a.zonder_grond} bron(nen) zonder grond; dan kent deze stand een geval niet`);
      process.exit(2);
    }
    break;
  }

  /* ========================================================================
     NALEVING — §10 (A8), het OORDEEL naast de stand hierboven.
     ------------------------------------------------------------------------
     `aansluiting` zegt of een bron een taak heeft; dit zegt of §10 die taak
     van hem VRAAGT. Drie uitkomsten per bron, en de derde is het punt:
     naleeft, naleeft niet, of niet gemeten.
     ==================================================================== */
  case 'naleving': {
    const n = naleving({ register: BRONREGISTER, graaf: bouwGraaf() });
    if (alsJson) { json(n); break; }
    uit(`§10 NALEVING · ${n.naleeft} van de ${n.bronnen} bronnen in een geldige eindstand, over ${n.taken} taken`);
    uit(`  per eindstand: ${Object.entries(n.per_eindstand).map(([s, m]) => `${s} ${m}`).join(' · ')}`);
    uit(`  naleeft ${n.naleeft} · naleeft niet ${n.naleeft_niet} · NIET GEMETEN ${n.niet_gemeten}`);
    uit('');
    for (const r of n.rijen) {
      const teken = r.naleeft === true ? ' ' : (r.naleeft === false ? '✖' : '?');
      uit(`  ${teken} ${r.eindstand.padEnd(24)} ${r.bron.padEnd(24)} ${r.grond}`);
      if (r.voorwaarde_bij_afnemer) uit(`      voorwaarde zodra er een afnemer is: ${r.voorwaarde_bij_afnemer}`);
      if (r.dossier && !r.dossier.volledig) uit(`      dossier onvolledig: ${r.dossier.ontbreekt.join('; ')}`);
    }
    uit('');
    uit(n.eis_gehaald
      ? '§10 GEHAALD: elke bron staat in een geldige eindstand en geen enkele is onbeoordeeld.'
      : `§10 NIET GEHAALD: ${n.naleeft_niet} bron(nen) zonder route en ${n.niet_gemeten} onbeoordeeld.`);
    if (n.zonder_grond) {
      uit(`  LET OP: ${n.zonder_grond} bron(nen) zonder grond; dan kent deze laag een geval niet`);
      process.exit(2);
    }
    if (!n.eis_gehaald) process.exit(1);
    break;
  }

  /* ========================================================================
     MONITORING — §10's dertiende onderdeel, het enige zonder punt in §34/§35.
     ------------------------------------------------------------------------
     GEEN POORT. Deze opdracht meet de gezondheid van de GEGEVENS, en die mag
     rood zijn zonder dat er iets stuk is: een gecommitte kopie van 26 dagen
     oud is een feit over de data. Daarom geen exitcode 1 op een rood oordeel —
     alleen op een laag die zichzelf niet kan lezen.
     ==================================================================== */
  case 'monitoring': {
    const m = monitoring({ werkmap, register: BRONREGISTER, graaf: bouwGraaf() });
    if (alsJson) { json(m); break; }
    uit(`§10 MONITORING · ernst ${m.ernst} · gezond ${m.gezond === null ? 'NIET GEMETEN' : m.gezond}`);
    uit(`  werkmap ${m.werkmap}`);
    uit(`  ${m.gemeten} van de ${m.signalen.length} signalen gelezen · ${m.niet_gemeten} niet gemeten`);
    uit('');
    for (const s of m.signalen) {
      uit(`  ${s.ernst.padEnd(13)} ${s.signaal.padEnd(22)} ${s.grond}`);
      uit(`      waar: ${s.waar}`);
      if (s.waarde) uit(`      ${JSON.stringify(s.waarde).slice(0, 220)}`);
    }
    uit('');
    if (m.gezond === true) uit('GEZOND: elk signaal is gelezen en geen daarvan vraagt aandacht.');
    else if (m.gezond === null) {
      uit(`NIET TE BEOORDELEN: ${m.blind.join(', ')} zijn niet gelezen. Dat is GEEN groen — `
        + 'draai een cyclus, of wijs met --werkmap de werkmap aan waarin de scheduler draait.');
    } else {
      uit(`AANDACHT: kritiek ${m.kritiek.join(', ') || '-'} · let op ${m.let_op.join(', ') || '-'}`
        + `${m.blind.length ? ` · niet gemeten ${m.blind.join(', ')}` : ''}`);
    }
    if (!m.monitoring_draait) {
      uit('  LET OP: geen enkel signaal is gelezen; dan meet deze laag niets');
      process.exit(2);
    }
    break;
  }

  /* ========================================================================
     VEERTIEN — de veertien onderdelen die §10 met naam noemt, met hun
     vindplaats in §34, §35 of de monitoringlaag.
     ------------------------------------------------------------------------
     Deze opdracht DRAAIT de twee acceptaties niet; zij vraagt ze op als
     uitslag. Zonder `--met-acceptaties` staat elk onderdeel dat uit §34 of §35
     komt dus op NIET GEMETEN, en dat is eerlijker dan een vinkje dat op een
     eerdere ronde rust (§31: geen eerdere testresultaten als bewijs voor later
     gewijzigde functionaliteit).
     ==================================================================== */
  case 'veertien': {
    let s34 = null;
    let s35 = null;
    if (args.includes('--met-acceptaties')) {
      const acc = await import('./acceptatie.mjs');
      const r34 = await acc.draaiAcceptatie({ werkmap: null });
      s34 = (r34.punten || []).map((p) => ({ nr: p.nr, wat: p.wat ?? p.naam, stand: p.stand ?? p.uitkomst }));
      const a35 = await import('../../qa/acceptatie-35.mjs');
      const r35 = await a35.draaiAcceptatie35();
      s35 = (r35.punten || []).map((p) => ({ nr: p.nr, wat: p.naam, toestand: p.uitkomst }));
    }
    const m = monitoring({ werkmap, register: BRONREGISTER, graaf: bouwGraaf() });
    const v = veertien({ s34, s35, monitoring: m.monitoring_draait });
    if (alsJson) { json(v); break; }
    uit(`§10 · DE VEERTIEN ONDERDELEN · DRAAIT ${v.draait} · DRAAIT NIET ${v.draait_niet} · NIET GEMETEN ${v.niet_gemeten}`);
    uit('');
    for (const r of v.rijen) {
      const stand = r.draait === true ? 'DRAAIT' : (r.draait === false ? 'DRAAIT_NIET' : 'NIET_GEMETEN');
      uit(`  ${String(r.nr).padStart(2)} · ${r.wat.padEnd(28)} ${stand.padEnd(13)} ${r.waar}`);
    }
    uit('');
    if (!args.includes('--met-acceptaties')) {
      uit('ZONDER --met-acceptaties zijn de dertien onderdelen uit §34 en §35 NIET GEMETEN.');
      uit('Draai `cli.mjs veertien --met-acceptaties` voor de volledige stand (dat kost twee');
      uit('acceptatieronden) of lees ze apart met `cli.mjs acceptatie` en `node scripts/qa/acceptatie-35.mjs`.');
    }
    break;
  }

  case 'staat': {
    const o = opslag({ werkmap });
    const bronnen = Object.keys(taakregister());
    const beeld = bronnen.map((b) => ({
      bron: b,
      actueel: actueleVersie(o, b)?.hash || null,
      bevestigd: actueleVersie(o, b)?.bevestigd || null,
      versies: versies(o, b).length,
    }));
    const prof = P.alle(o).map((p) => ({
      profiel: p.id,
      modules: p.modules,
      bronnen: p.bronnen,
      actueel: P.actueleVersie(o, p.id)?.dataversie || null,
      versies: P.versies(o, p.id).length,
      uitgegeven: p.uitgegeven?.dataversie || null,
    }));
    const j = journaal(o);
    if (alsJson) { json({ werkmap: o.werkmap, bronnen: beeld, profielen: prof, taken: taakstaat(o), dode_letters: dodeLetters(o), journaalregels: j.regels.length }); break; }
    uit(`STAAT — ${o.werkmap}`);
    uit('');
    uit('BRONNEN');
    for (const b of beeld) uit(`  ${b.bron.padEnd(24)} ${b.actueel || '(geen actuele versie)'}  versies ${b.versies}  bevestigd ${b.bevestigd || '-'}`);
    uit('');
    uit('PROFIELEN');
    if (!prof.length) uit('  (geen; draai `proefopstelling`)');
    for (const p of prof) {
      uit(`  ${p.profiel.padEnd(16)} ${p.actueel || '(niet berekend)'}  versies ${p.versies}`
        + `  modules ${p.modules.join(',')}`
        + (p.uitgegeven ? `  UITGEGEVEN ${p.uitgegeven}` : ''));
    }
    uit('');
    uit(`TAKEN ${Object.keys(taakstaat(o)).length} · DODE LETTERS ${dodeLetters(o).length} · JOURNAALREGELS ${j.regels.length}${j.kapot ? ` (${j.kapot} onleesbaar)` : ''}`);
    for (const d of dodeLetters(o)) uit(`  DODE LETTER ${d.bron}: ${d.waarom}`);
    break;
  }

  case 'journaal': {
    const o = opslag({ werkmap });
    const soort = vrij[0] && Object.hasOwn(REGEL, vrij[0]) ? vrij[0] : null;
    const j = journaal(o, { soort });
    if (alsJson) { json(j); break; }
    uit(`JOURNAAL — ${j.regels.length} regel(s)${soort ? ` van soort ${soort}` : ''}${j.kapot ? `, ${j.kapot} onleesbaar` : ''}`);
    for (const r of j.regels) {
      const rest = Object.entries(r).filter(([k]) => !['t', 'soort'].includes(k))
        .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' ');
      uit(`  ${r.t}  ${r.soort.padEnd(22)} ${rest}`);
    }
    break;
  }

  case 'acceptatie': {
    /* §34 — de dertien punten, elk met een eigen gemeten bewijs. Draait drie
       cycli en een herstelstap in een GEÏSOLEERDE werkmap. */
    const { draaiAcceptatie, PUNT } = await import('./acceptatie.mjs');
    const r = await draaiAcceptatie({ werkmap, log: voortgang });
    if (alsJson) { json(r); break; }
    uit(`§34 ACCEPTATIE — ${r.oordeel}`);
    uit(`  werkmap   ${r.werkmap}`);
    uit(`  verzoeken naar buiten: ${r.verzoeken_naar_buiten}`);
    for (const c of r.cycli) {
      uit(`  ${c.cyclus.padEnd(8)} ${c.oordeel.padEnd(4)} ${String(c.duur_ms).padStart(5)} ms · `
        + `${c.aangeboden} aangeboden · ${c.mislukt} mislukt · ${c.verzoeken} verzoeken`);
    }
    uit(`  journaalsoorten gezien: ${r.journaalsoorten.length} — ${r.journaalsoorten.join(', ')}`);
    uit('');
    for (const p of r.punten) {
      uit(`${String(p.nr).padStart(2)}. ${p.uitkomst.padEnd(13)} ${p.naam}`);
      uit(`      waar    ${p.waar}`);
      for (const [k, v] of Object.entries(p.bewijs)) {
        uit(`      ${k.padEnd(38)} ${typeof v === 'object' ? JSON.stringify(v) : v}`);
      }
      if (p.waarom) uit(`      GRENS   ${p.waarom}`);
      uit('');
    }
    uit(`UITKOMSTEN ${Object.entries(r.per_uitkomst).map(([k, v]) => `${k} ${v}`).join(' · ')} `
      + `(van ${r.punten.length} punten; ${PUNT.DRAAIT} betekent: gemeten in deze run)`);
    if (r.oordeel !== 'PASS') process.exitCode = 1;
    break;
  }

  case 'ketenproef': {
    /* §36 — tien schakels, elk met een eigen gemeten getal. Draait in een
       VERSE tijdelijke map als er geen `--werkmap` is meegegeven, want een
       ketenproef op een bestaande opslag meet de geschiedenis mee. */
    const { draaiKetenproef, SCHAKEL } = await import('./ketenproef.mjs');
    const r = await draaiKetenproef({ werkmap, log: voortgang });
    if (alsJson) { json(r); break; }
    uit(`KETENPROEF (§36) — ${r.oordeel}`);
    uit(`  werkmap   ${r.werkmap}`);
    uit(`  verzoeken naar buiten: ${r.verzoeken_naar_buiten}`);
    uit(`  nulcyclus ${r.nulcyclus.oordeel} (${r.nulcyclus.duur_ms} ms) · ketencyclus ${r.ketencyclus.oordeel} (${r.ketencyclus.duur_ms} ms)`);
    uit('');
    for (const [i, s] of r.schakels.entries()) {
      uit(`${String(i + 1).padStart(2)}. ${s.uitkomst.padEnd(13)} ${s.schakel}`);
      for (const [k, v] of Object.entries(s.bewijs)) {
        uit(`      ${k.padEnd(34)} ${typeof v === 'object' ? JSON.stringify(v) : v}`);
      }
      if (s.waarom) uit(`      WAAROM  ${s.waarom}`);
      uit('');
    }
    uit(`UITKOMSTEN ${Object.entries(r.per_uitkomst).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
    uit(`Een ${SCHAKEL.NAAD} is een benoemde beperking met een pad en een reden; een ${SCHAKEL.GAT} is een ontbrekende schakel.`);
    if (r.oordeel !== 'PASS') process.exitCode = 1;
    break;
  }

  case 'echte-keten': {
    /* ======================================================================
       §11 — DE TWAALF SCHAKELS OP EEN BRONVERSIE VAN PDOK.
       ----------------------------------------------------------------------
       ZONDER `--echt` DRAAIT HIJ OP HET SURROGAAT, en dat is de standaard.
       `ketenproef` doet nul verzoeken omdat zijn basis de gecommitte kopie is;
       deze proef kan zijn basis bij PDOK ophalen en doet dat alleen als er om
       wordt gevraagd. Twee verzoeken, en de opname bedient de schakels die
       daarna nog een ophaalronde nodig hebben.
       ====================================================================== */
    const { draaiEchteKeten, pdokSurrogaat, SCHAKEL } = await import('./echte-keten.mjs');
    const r = await draaiEchteKeten({
      werkmap, haal: echt ? null : pdokSurrogaat().haal, log: voortgang,
    });
    if (alsJson) { json(r); break; }
    uit(`ECHTE KETENPROEF (§11) — ${r.oordeel}`);
    uit(`  modus     gevraagd ${r.echt ? 'ECHT — twee GET-verzoeken bij PDOK' : 'SURROGAAT — nul verzoeken naar buiten (geef --echt mee voor de echte ronde)'}`);
    uit(`            GEMETEN extern: ${r.extern_gemeten === null ? 'NIET GEMETEN' : r.extern_gemeten} — ${r.externheid}`);
    uit(`  werkmappen keten=${r.werkmappen.keten}`);
    uit(`             foutafhandeling=${r.werkmappen.foutafhandeling}`);
    uit(`             herstel=${r.werkmappen.herstel}`);
    uit(`  verzoeken naar buiten: ${r.verzoeken_naar_buiten}  ·  opgenomen ophaalronden: ${r.ophaalronden_opgenomen}`
      + `  ·  uit de opname herhaald: ${r.verzoeken_uit_de_opname}`);
    uit(`  (de cycli tellen samen ${r.verzoeken_geteld_door_de_cycli} ophaalaanroepen; dat getal telt `
      + 'aanroepen van de ophaalfunctie en niet pakketjes op de lijn)');
    uit(`  echte ophaalronde: ${r.echte_ophaalronde_ms} ms`);
    uit('');
    for (const c of r.cycli) {
      uit(`  ${c.cyclus.padEnd(14)} ${c.oordeel.padEnd(4)} ${String(c.duur_ms).padStart(5)} ms · `
        + `${c.aangeboden} aangeboden · ${c.mislukt} mislukt · ${c.verzoeken} ophaalaanroep(en)`);
    }
    uit('');
    for (const s of r.schakels) {
      uit(`${String(s.nr).padStart(2)}. ${s.uitkomst.padEnd(13)} ${s.schakel}`);
      for (const [k, v] of Object.entries(s.bewijs)) {
        uit(`      ${k.padEnd(38)} ${typeof v === 'object' ? JSON.stringify(v) : v}`);
      }
      if (s.waarom) uit(`      WAAROM  ${s.waarom}`);
      uit('');
    }
    uit(`UITKOMSTEN ${Object.entries(r.per_uitkomst).map(([k, v]) => `${k} ${v}`).join(' · ')} (van ${r.schakels.length} schakels)`);
    uit(`Een ${SCHAKEL.NAAD} is een benoemde beperking met een pad en een reden; een ${SCHAKEL.GAT} is een `
      + `ontbrekende schakel; ${SCHAKEL.NIET_GEMETEN} betekent dat deze run het niet heeft kunnen meten.`);
    if (r.oordeel !== 'PASS') process.exitCode = 1;
    break;
  }

  case 'gecommit-vergelijk': {
    /* Wat zou er veranderen als de gecommitte kopie werd bijgewerkt met de
       actuele versie uit de opslag? Een leesopdracht; er wordt niets
       geschreven. Dit is de brug naar de hoofdsessie: zij beslist of
       `data/geo/bestuurlijke-gebieden.json` wordt vervangen. */
    const o = opslag({ werkmap });
    const gecommit = JSON.parse(readFileSync(join(WORTEL, GEMEENTEREGISTER), 'utf8'));
    const { vergelijk, samenvatting } = await import('./detectie.mjs');
    const nieuwste = (await import('./opslag.mjs')).actueleWaarde(o, 'bestuurlijke_gebieden');
    if (!nieuwste) { uit('geen actuele versie in de opslag; draai eerst `grondleg` of `cyclus`'); break; }
    const v = vergelijk(gecommit, nieuwste, { entiteiten: { pad: 'per_gemeente' } });
    const val = valideerGemeenteregister(nieuwste);
    if (alsJson) { json({ vergelijking: v, validatie: val }); break; }
    uit(`GECOMMITTE KOPIE TEGEN DE ACTUELE VERSIE — ${GEMEENTEREGISTER}`);
    uit('');
    uit(`  ${samenvatting(v)}`);
    uit(`  validatie van de actuele versie: ${val.ok ? 'GOED' : `AFGEKEURD — ${val.fouten.join(' · ')}`}`);
    uit('');
    uit('Er is NIETS geschreven. Of de gecommitte kopie wordt vervangen, is een besluit van de hoofdsessie.');
    break;
  }

  default:
    uit('node scripts/sync/scheduler/cli.mjs <opdracht> [--werkmap PAD] [--echt] [--json]');
    uit('');
    uit('  grondleg             de gecommitte kopieën vastleggen als versie nul');
    uit('  proefopstelling      synthetische profielen aanmelden');
    uit('  uitgeven <profiel>   de huidige versie van een profiel bevriezen (uitgifte)');
    uit('  cyclus [--echt]      één volledige cyclus (met --echt: werkelijk ophalen bij PDOK).');
    uit('                       Eerbiedigt .actualisatie.dagen uit BRONREGISTER: een bron die');
    uit('                       nog op tijd is, wordt overgeslagen als NOG_ACTUEEL. Met');
    uit('                       --negeer-frequentie haalt hij ook een actuele bron opnieuw op.');
    uit('                       Jaagt ook de commerciële opvolgronde aan, in een GEÏSOLEERDE');
    uit('                       mailomgeving: er gaat niets naar buiten. --geen-opvolging uit.');
    uit('  herverwerk [--echt]  §35: VOLLEDIGE herverwerking — elk geraakt profiel opnieuw,');
    uit('                       ook als de bron ongewijzigd terugkomt. Dit is het spiegelbeeld');
    uit('                       van --negeer-frequentie hierboven: die negeert de peildatum van');
    uit('                       de BRON, deze negeert dat een profiel al bij is.');
    uit('  naleving             §10: per bron of hij ONDER DE OPDRACHT moet synchroniseren —');
    uit('                       drietallig: naleeft, naleeft niet, of NIET GEMETEN. Dit is het');
    uit('                       oordeel; `aansluiting` eronder is de stand.');
    uit('  monitoring           §10: één gezondheidsoordeel over het actualisatiemodel, zes');
    uit('                       signalen met hun ernst. GEEN POORT: een verouderde gecommitte');
    uit('                       kopie is een feit over de data, geen defect in de code. Een');
    uit('                       signaal zonder bestand is NIET GEMETEN en niet nul.');
    uit('  veertien [--met-acceptaties]  §10: de veertien onderdelen die de paragraaf met naam');
    uit('                       noemt, elk met zijn vindplaats in §34, §35 of de monitoringlaag.');
    uit('                       Zonder de vlag staan de dertien uit §34/§35 op NIET GEMETEN.');
    uit('  aansluiting          §35: per bron of hij een schedulertaak heeft, en zo niet de');
    uit('                       GEMETEN grond — geen sleutel, uitgeschakeld in het register,');
    uit('                       betaald, per aanvraag bevraagd, of geen afnemer in deze boom.');
    uit('  synthetisch          één cyclus met een synthetische bronversie');
    uit('  onaangeroerd         één cyclus met alleen een nieuwe ophaaldatum');
    uit('  licentie staat       de openstaande licentiewachtstanden');
    uit('  licentie akkoord <s> --grond "..."   de publicatiepoort voor die bron weer open');
    uit('  herstel              alleen de herstelstap');
    uit('  staat                wat er nu in de opslag staat');
    uit('  journaal [SOORT]     het journaal');
    uit('  acceptatie           §34: de dertien punten, elk met een gemeten bewijs');
    uit('  ketenproef           §36: tien schakels van bronwijziging tot dashboard, synthetisch');
    uit('  echte-keten [--echt] §11: twaalf schakels op een bronversie van PDOK. Zonder --echt op');
    uit('                       het surrogaat (nul verzoeken); met --echt twee GET-verzoeken, die');
    uit('                       worden OPGENOMEN en hergebruikt voor de latere schakels.');
    uit('  gecommit-vergelijk   de gecommitte kopie tegen de actuele versie (leest alleen)');
    process.exit(2);
}

/** De eerste drie namen van een lange lijst, of alles als hij kort is. */
function kort(lijst, max = 3) {
  if (!lijst?.length) return '';
  if (lijst.length <= max) return `: ${lijst.join(', ')}`;
  return `: ${lijst.slice(0, max).join(', ')} … en ${lijst.length - max} meer`;
}

function drukVerslag(r) {
  uit(`CYCLUS ${r.cyclus} — ${r.oordeel}`);
  uit(`  start   ${r.gestart}`);
  uit(`  einde   ${r.geeindigd}  (${r.duur_ms} ms)`);
  uit(`  werkmap ${r.werkmap}`);
  uit(`  verzoeken naar buiten: ${r.verzoeken_naar_buiten}`);
  uit('');
  if (r.herstel.weesstages.length || r.herstel.taken.length || r.herstel.teruggevallen.length) {
    uit(`HERSTEL VOORAF: ${r.herstel.weesstages.length} weesstage(s), ${r.herstel.taken.length} taak/taken, ${r.herstel.teruggevallen.length} terugval(len)`);
    for (const x of r.herstel.weesstages) uit(`  weesstage ${x.bron}/${x.taak_id} → onderbroken/`);
    uit('');
  }
  for (const u of r.uitkomsten) {
    /* DE TAAKSLEUTEL ERBIJ ALS HIJ AFWIJKT VAN DE BRON. Zonder dit stonden de
       twee CBS-taken er beide als "cbs" en was niet te zien welke het
       vestigingenregister deed en welke de bedrijfstakken — twee regels met
       dezelfde kop en verschillende hashes. */
    const kop = u.taaksleutel && u.taaksleutel !== u.bron ? `${u.taaksleutel} (bron ${u.bron})` : u.bron;
    uit(`${kop} — ${u.aard}${u.dataset ? `  ← ${u.dataset}` : ''}`);
    uit(`  hash          ${u.hash} (${u.versies} versie(s) bewaard)`);
    uit(`  gemeten       ${JSON.stringify(u.gemeten)}`);
    if (u.detectie?.entiteitsdetectie?.gedaan) {
      const d = u.detectie.entiteitsdetectie;
      uit(`  entiteiten    ${d.totaal_voor} → ${d.totaal_nu}; nieuw ${u.detectie.nieuw.length}, gewijzigd ${u.detectie.veranderd.length}, verdwenen ${u.detectie.verdwenen.length}, alleen vluchtig veld ${d.alleen_vluchtig_veld}`);
      for (const x of u.detectie.verdwenen.slice(0, 5)) uit(`                VERDWENEN ${x.id} (${x.waarde?.naam || '?'})`);
      for (const x of u.detectie.veranderd.slice(0, 5)) uit(`                GEWIJZIGD ${x.id}: ${x.velden.map((f) => `${f.veld} ${JSON.stringify(f.van)}→${JSON.stringify(f.naar)}`).join(', ')}`);
      for (const x of u.detectie.nieuw.slice(0, 5)) uit(`                NIEUW     ${x.id} (${x.waarde?.naam || '?'})`);
      /* EEN WIJZIGING ZONDER ENTITEITSWIJZIGING MOET WORDEN UITGELEGD. Zonder
         deze regel staat er "INHOUDELIJK, nieuw 0, gewijzigd 0, verdwenen 0"
         en dan lijkt de detectie zichzelf tegen te spreken. */
      if (d.envelop_velden.length) uit(`                ENVELOP   buiten de entiteiten gewijzigd: ${d.envelop_velden.join(', ')}`);
    } else {
      uit(`  entiteiten    ${u.detectie?.entiteitsdetectie?.waarom || 'NIET GEMETEN'}`);
    }
    /* DE DATASETLIJST WORDT AFGEKAPT EN HET AANTAL ERBIJ GENOEMD. Gemeten: voor
       `cbs` levert `invalidatieplan()` 343 datasets omdat elk van de 341
       gebiedsprofielen een CBS-cijfer draagt; die lijst ongeknipt afdrukken
       maakte één cyclusverslag 36 kB groot en onleesbaar. Het getal is de
       meting, de eerste namen zijn de leesbaarheid, en de volle lijst staat in
       `--json`. */
    uit(`  afhankelijk   ${u.afhankelijken.datasets.length} dataset(s)${kort(u.afhankelijken.datasets)}`
      + ` · modules ${u.afhankelijken.modules.join(', ') || '-'}`);
    if (u.afhankelijken.stappen?.length) uit(`  herbouwketen  ${u.afhankelijken.stappen.join(' ; ')}`);
    uit(`  profielen     ${u.profielen.herberekend} herberekend van ${u.profielen.voorraad} in voorraad `
      + `(geraakt ${u.profielen.geraakt}, te herberekenen ${u.profielen.te_herberekenen}, `
      + `niet aangeraakt ${u.profielen.overgeslagen}${u.profielen.nooit_berekend ? `, nog nooit berekend ${u.profielen.nooit_berekend}` : ''})`);
    for (const p of u.profielen.regels || []) {
      uit(`                ${p.profiel}: ${p.vorige_dataversie || '(nieuw)'} → ${p.dataversie}`
        + (p.uitgegeven_dataversie ? `  [uitgifte ${p.uitgegeven_dataversie} blijft staan]` : ''));
    }
    for (const f of u.profielen.fouten) uit(`                FOUT ${f.profiel || f.bron}: ${f.waarom}`);
    if (u.oneens) {
      uit('  LET OP: de versieopslag en de integratiestaat waren niet eens over "gewijzigd"; er is te veel herberekend, niet te weinig');
      /* DE TWEEDE OORZAAK, en die is sinds dit register de gewone. De
         integratiestaat heeft ÉÉN regel per bron en het taakregister kan twee
         taken per bron hebben; dan draagt die regel de dataversie van de taak
         die als laatste schreef, en wijkt hij per definitie af van de
         taakversie van de andere. Dat is geen defect maar de prijs van één
         staatregel per bron — en de richting blijft "te veel", nooit "te
         weinig". */
      if (u.taaksleutel && u.taaksleutel !== u.bron) {
        uit(`            oorzaak: de integratiestaat heeft één regel voor bron ${u.bron} en dit register heeft `
          + 'meer dan één taak op die bron. De staat draagt de dataversie van de taak die als laatste schreef.');
      }
    }
    uit('');
  }
  for (const s of r.overgeslagen) uit(`OVERGESLAGEN ${s.bron}: ${s.waarom}`);
  for (const s of r.afgewezen) uit(`AFGEWEZEN ${s.bron}: ${s.reden} (retry na ${s.retry_na}s)`);
  for (const m of r.mislukkingen) uit(`MISLUKT ${m.bron} (${m.soort}): ${m.waarom}`);
  uit('');
  /* DE VIER AFGELEIDE LAGEN. Zij stonden niet in dit verslag zolang de cyclus
     ze niet kende; nu staan ze er met hun eigen getal, want een laag die
     ONGEWIJZIGD terugkomt is een meting en geen stilte. */
  uit('AFGELEIDE LAGEN');
  if (!r.lagen) {
    uit(`  (niet gedraaid) ${r.lagen_niet_gedraaid}`);
  } else {
    for (const [naam, l] of Object.entries(r.lagen)) {
      uit(`  ${naam.padEnd(12)} ${l.ok ? 'OK ' : 'FOUT'} ${String(l.duur_ms).padStart(5)} ms  ${l.kort}`);
    }
  }
  uit('');
  uit(`WACHTRIJ  aangeboden ${r.wachtrij.aangeboden} · geslaagd ${r.wachtrij.geslaagd} · mislukt ${r.wachtrij.mislukt} `
    + `· herkansingen ${r.wachtrij.herkansingen} · afgewezen ${r.wachtrij.afgewezen} · uitzonderingen ${r.wachtrij.uitzonderingen}`);
  uit(`TEMPO     ${JSON.stringify(r.tempo)}`);
  uit(`LADDER    wachtend ${r.ladder.wachtend.length} · opgegeven ${r.ladder.opgegeven.length}`);
  for (const x of r.ladder.wachtend) uit(`  ${x.bron}: poging ${x.poging}, over ${x.volgende_over_ms} ms — ${x.waarom}`);
  for (const x of r.ladder.opgegeven) uit(`  OPGEGEVEN ${x.bron}: ${x.opgegeven_waarom}`);
}
