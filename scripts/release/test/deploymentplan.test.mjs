/* ============================================================================
   TOETS — §59 DEPLOYMENTVOORBEREIDING, PER ONDERDEEL EN TEGEN DE OPDRACHT
   ----------------------------------------------------------------------------
     node --test scripts/release/test/deploymentplan.test.mjs

   HET GAT. §59 had geen requirement, geen acceptatiecriterium en geen enkele
   controle. En de configuratie zelf bestond maar voor één van de zestien
   onderdelen: `railpack.json` gebruikt provider `staticfile` en sluit `api`,
   `api/**`, `scripts`, `scripts/**`, `beheer`, `data` en `uitvoer` uit, dus
   het uitrolbare artefact is ALLEEN statieke HTML. Gemeten over de hele boom
   zijn de enige hostingconfiguraties `railpack.json`,
   `intelligence/railpack.json` en twee kopieën onder `uitvoer/`.

   WAT DEZE TOETS WEL EN NIET EIST.

   ZIJ EIST NIET "alles voorbereid". §59 vraagt voorbereiding waar dat kan, en
   drie onderdelen kunnen aantoonbaar niet zonder een uitrolbesluit: scheduler,
   workers en monitoring. Een toets die zestien vinkjes eist, zou de weg naar
   groen openzetten via een vinkje zonder grond — en dat is precies wat §5
   verbiedt.

   ZIJ EIST WEL dat elk §59-onderdeel een TOESTAND heeft, dat elke toestand
   een reden of een bewijs draagt, en dat elk pad in het plan bestaat. Een
   plan dat naar een bestand verwijst dat er niet is, is een belofte.

   EN ZIJ EIST DAT DE SERVICEDEFINITIE UIT ÉÉN BRON KOMT. Root, installeer- en
   startcommando mogen niet in het plan worden overgetypt: zij komen uit het
   machineleesbare blok van het bouwcontract, en de omgevingsvariabelen uit de
   modulesluiting. Twee lijsten die hetzelfde bedoelen, lopen uiteen — dat is
   in deze repository al meer dan eens gebeurd.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  meet, PLAN, onderdelenUitOpdracht, serviceDefinitie, omgevingUitSluiting, monitoringStand,
} from '../deploymentplan.mjs';
import { leesContract } from '../apibouwpoort.mjs';

/* ========================================================================== */
describe('de noemer komt uit §59 van de opdracht', () => {
  test('§59 levert een opsomming — anders meet deze toets niets', () => {
    const o = onderdelenUitOpdracht();
    assert.equal(o.ok, true, o.waarom);
    assert.ok(o.namen.length >= 10, `§59 leverde ${o.namen.length} onderdelen`);
  });

  test('elk §59-onderdeel staat in het plan', () => {
    const r = meet();
    assert.deepEqual(r.buiten_het_plan, [],
      `deze §59-onderdelen staan in geen enkele toestand: ${r.buiten_het_plan.join(', ')}`);
  });

  test('het plan verzint geen onderdeel dat §59 niet noemt', () => {
    const r = meet();
    assert.deepEqual(r.plan_noemt_onbekend_onderdeel, [],
      `verzonnen onderdelen: ${r.plan_noemt_onbekend_onderdeel.join(', ')}`);
  });

  test('een ontbrekende opdracht is NIET GEMETEN en geen volledig plan', () => {
    const r = meet({ opdracht: join(tmpdir(), 'geen-opdracht.md') });
    assert.equal(r.ok, false);
    assert.ok(r.waarom.length > 0);
  });
});

/* ========================================================================== */
describe('elke toestand draagt een reden of een bewijs, en elk pad bestaat', () => {
  test('geen onderdeel is NIET VOORBEREID zonder reden', () => {
    const r = meet();
    assert.deepEqual(r.zonder_reden, [],
      `deze onderdelen zijn niet voorbereid en noemen geen reden: ${r.zonder_reden.join(', ')}`);
  });

  test('geen onderdeel is VOORBEREID zonder bewijs', () => {
    /* ZONDER DEZE REGEL IS "VOORBEREID" EEN VINKJE. Elk voorbereid onderdeel
       moet een commando noemen waarmee een lezer het zelf kan zien. */
    const r = meet();
    assert.deepEqual(r.zonder_bewijs, [],
      `deze onderdelen heten voorbereid zonder bewijs: ${r.zonder_bewijs.join(', ')}`);
  });

  test('elk pad in het plan bestaat', () => {
    const r = meet();
    assert.deepEqual(r.ontbrekende_paden, [],
      `het plan belooft bestanden die er niet zijn: ${r.ontbrekende_paden.join(' | ')}`);
  });

  test('de poort staat op PLAN VOLLEDIG', () => {
    const r = meet();
    assert.equal(r.ok, true,
      `buiten het plan: ${r.buiten_het_plan.join(', ') || 'geen'}; `
      + `zonder reden: ${r.zonder_reden.join(', ') || 'geen'}; `
      + `zonder bewijs: ${r.zonder_bewijs.join(', ') || 'geen'}; `
      + `ontbrekende paden: ${r.ontbrekende_paden.join(' | ') || 'geen'}`);
  });

  /* ==========================================================================
     DEZE TOETS EISTE DAT ER MINSTENS ÉÉN ONDERDEEL NIET VOORBEREID WAS, EN
     HIELD DAARMEE DE REPARATIE TEGEN DIE ZIJ MOEST BEWAKEN — VOOR DE TWEEDE
     KEER IN DIT BESTAND.
     --------------------------------------------------------------------------
     Zij stond hier als `assert.ok(r.niet_voorbereid > 0)` met de grond "anders
     is het plan te mooi". Op 6 december 2026 is de post Monitoring van een
     LITERAL naar een METING gegaan en bleek die post voorbereid: de
     modulesluiting draagt een alarmpad, de ingang roept het aan en de
     bestemming komt uit de omgeving. Daarmee komt de teller op 16 van 16 —
     en deze toets werd rood op de reparatie in plaats van op een defect.

     Een paar regels hieronder stond dezelfde eis al EEN KEER EERDER met
     dezelfde toelichting ("het plan is niet te mooi"), en die was zelf de
     vervanging van een `deepEqual(niet, ['Monitoring','Scheduler','Workers'])`
     die om precies dezelfde reden rood werd. Een eis die driemaal verschuift,
     was nooit de eigenschap.

     WAT DE EIGENSCHAP WERKELIJK IS. Niet "er moet iets ontbreken" — hoeveel er
     voorbereid is, is een UITKOMST — maar: GEEN ENKELE STAND MAG EEN VINKJE
     ZONDER GROND ZIJN. Dat is hier in drie delen gevat, en elk deel kan apart
     rood worden:
       1. elke VOORBEREIDE post noemt een bewijscommando (al getoetst),
       2. elke niet-voorbereide post noemt een reden (al getoetst),
       3. en een post waarvan de stand een METING is, moet aantoonbaar kunnen
          terugvallen. Dat laatste staat als negatieve proef bij
          `monitoringStand()` verderop — zonder die proef is "gemeten" ook maar
          een woord.
     Het AANTAL staat in de uitvoer van de poort en in geen enkele assertie.
     ====================================================================== */
  test('geen enkele stand is een vinkje zonder grond', () => {
    const r = meet();
    for (const x of r.onderdelen.filter((y) => y.in_plan)) {
      if (x.voorbereid === true) {
        assert.ok(String(x.bewijs || '').length > 0,
          `${x.naam} heet voorbereid zonder een commando waarmee een lezer het zelf kan zien`);
        assert.ok(String(x.wat || '').length > 40,
          `${x.naam} heet voorbereid zonder te zeggen WAT er is voorbereid`);
      } else {
        assert.ok(String(x.reden || '').length > 0,
          `${x.naam} staat op ${x.voorbereid === false ? 'NIET VOORBEREID' : 'NIET GEMETEN'} zonder reden`);
      }
    }
  });

  test('minstens één post krijgt zijn stand uit een meting en niet uit een opgeschreven waarde', () => {
    /* ZONDER DIT KAN HET HELE PLAN EEN TEKST ZIJN. Een register waarin elke
       stand een literal is, kan zijn eigen grond niet tegenspreken — en
       precies dat heeft hier een requirement een dag lang open gehouden. */
    const r = meet();
    assert.ok(r.gemeten_posten.length >= 1,
      'geen enkele post draagt een `meting`; dan is elke stand in dit plan een opgeschreven waarde');
  });

  test('geen onderdeel staat op NIET GEMETEN', () => {
    const r = meet();
    assert.deepEqual(r.niet_gemeten, [],
      `deze onderdelen konden niet worden gemeten: ${r.niet_gemeten.join(', ')}`);
  });

  test('de som van de drie toestanden is het aantal §59-onderdelen', () => {
    const r = meet();
    assert.equal(r.voorbereid + r.niet_voorbereid + r.niet_gemeten.length, r.totaal,
      'een onderdeel telt twee keer of nul keer mee');
  });
});

/* ========================================================================== */
describe('de servicedefinitie komt uit ÉÉN bron en wordt niet overgetypt', () => {
  test('root, installeren en starten komen letterlijk uit het bouwcontract', () => {
    const c = leesContract();
    const contract = c.contract || c;
    const s = serviceDefinitie();
    assert.equal(s.root, contract.root);
    assert.equal(s.installeren, contract.installeren);
    assert.equal(s.starten, contract.starten);
    assert.deepEqual(s.insluiten, contract.insluiten);
    assert.deepEqual(s.schrijfdoelen, contract.schrijfdoelen);
  });

  test('het startcommando noemt de ingang van de dienst', () => {
    const s = serviceDefinitie();
    assert.match(s.starten, /api\/server\.js/,
      `het startcommando is '${s.starten}' en noemt api/server.js niet`);
  });

  test('de omgevingsvariabelen komen uit de modulesluiting en zijn niet leeg', () => {
    const vars = omgevingUitSluiting();
    assert.ok(vars.length > 10, `${vars.length} variabelen gevonden; dan is de sluiting niet gelezen`);
    for (const v of vars) {
      assert.ok(v.modules.length > 0, `${v.naam} wordt door geen enkele module gelezen`);
    }
  });

  test('de drie sleutels die de dienst nodig heeft, staan in het manifest', () => {
    /* Zonder deze drie start de dienst wel maar werkt zij niet: de interne
       routes antwoorden 503, de uitgifte kan niet ondertekenen en de mail kan
       niet worden verstuurd. Een manifest zonder hen is een manifest dat een
       uitrol stil laat mislukken. */
    const s = serviceDefinitie();
    for (const naam of ['RAPPORT_BEHEER_SLEUTEL', 'RAPPORT_UITGIFTE_SLEUTEL', 'RESEND_API_KEY']) {
      assert.ok(s.omgeving.includes(naam), `${naam} staat niet in het manifest`);
    }
  });

  test('het manifest draagt geen enkele WAARDE, alleen namen', () => {
    /* Een manifest met een gevulde sleutel erin is een manifest dat niet in
       een publieke repository hoort. */
    const alsTekst = JSON.stringify(serviceDefinitie());
    assert.ok(!/[A-Za-z0-9+/_-]{40,}/.test(alsTekst.replace(/[a-z0-9/._-]+\.(json|csv|js|mjs)/g, '')),
      'het manifest draagt een lange tekenreeks die op een waarde lijkt');
  });

  test('het manifest noemt wat NIET is gemeten', () => {
    const s = serviceDefinitie();
    assert.ok(Array.isArray(s.niet_gemeten) && s.niet_gemeten.length > 0,
      'het manifest doet alsof alles is gemeten');
    assert.ok(s.niet_gemeten.some((x) => /rootDirectory|draaiende dienst/.test(x)),
      'het manifest zegt niet dat de instelling van de hostingpartij buiten deze repository valt');
  });
});

/* ============================================================================
   DE ALARMPADMETING KAN TERUGVALLEN — EN ZONDER DEZE PROEVEN IS "GEMETEN" EEN
   WOORD
   ----------------------------------------------------------------------------
   De post Monitoring droeg zijn stand als literal `false` met een grond die
   gemeten verouderd was, en hield PROD-06 daarmee GEDEELTELIJK. De reparatie
   is dat die stand nu uit `monitoringStand()` komt. Dat is alleen een
   verbetering als de meting OOK de andere kant op kan bewegen: anders is een
   literal `true` ingeruild voor een literal `false`, en dat is de valse
   bevinding die hier het duurst is.

   VIER PROEVEN, EN ELKE PROEF HAALT PRECIES ÉÉN EIGENSCHAP WEG. De sluiting en
   het contract worden geïnjecteerd en de echte boom blijft onaangeroerd —
   dezelfde vorm als de wegwerpopdracht hieronder.

   DE PADEN IN DEZE PROEVEN ZIJN WEGWERPBESTANDEN IN EEN TIJDELIJKE MAP en geen
   verwijzingen naar de echte modules. Een proef die het echte alarmpad noemt,
   zou rood worden zodra dat pad verhuist — en dan bewaakt zij de verhuizing in
   plaats van de eigenschap.
   ========================================================================== */
describe('de alarmpadmeting kan terugvallen', () => {
  /** Een wegwerpboom met één module, waarvan de inhoud de proef bepaalt. */
  function wegwerpSluiting(inhoudModule, inhoudIngang) {
    const map = mkdtempSync(join(tmpdir(), 'vibe-alarm-'));
    mkdirSync(join(map, 'motor'), { recursive: true });
    writeFileSync(join(map, 'motor', 'laag.js'), inhoudModule);
    writeFileSync(join(map, 'motor', 'ingang.js'), inhoudIngang);
    return {
      map,
      opties: {
        wortel: map,
        sluiting: { modules: ['motor/laag.js', 'motor/ingang.js'], onvindbaar: [] },
        contract: { ingang: 'motor/ingang.js' },
      },
    };
  }

  const ECHTE_LAAG = "export const ONTVANGER = 'ALARM_ONTVANGER';\n"
    + 'export function startAlarmwacht(o) { return o; }\n'
    + 'export async function meldAlarm({ omgeving = process.env } = {}) {\n'
    + '  const aan = String(omgeving[ONTVANGER] ?? "").trim();\n'
    + '  if (!aan) return { verstuurd: false };\n'
    + '  return { verstuurd: true };\n}\n';
  const ECHTE_INGANG = "import { startAlarmwacht } from './laag.js';\nstartAlarmwacht({});\n";

  test('de proefopstelling zelf meet VOORBEREID — anders bewijst geen enkele proef hieronder iets', () => {
    const w = wegwerpSluiting(ECHTE_LAAG, ECHTE_INGANG);
    try {
      const m = monitoringStand(w.opties);
      assert.equal(m.voorbereid, true, `de positieve proef meet ${m.voorbereid}: ${m.reden}`);
      assert.deepEqual(m.bevindingen.configureerbare_paden, ['motor/laag.js']);
      assert.ok(m.bevindingen.aangeroepen_uit_de_ingang.some((x) => x.startsWith('startAlarmwacht')),
        'de ingang roept de wacht aan en de meting ziet dat niet');
    } finally { rmSync(w.map, { recursive: true, force: true }); }
  });

  test('ZONDER alarmpad in de sluiting valt de post terug op NIET VOORBEREID', () => {
    const w = wegwerpSluiting('export function iets() { return 1; }\n', 'export const x = 1;\n');
    try {
      const m = monitoringStand(w.opties);
      assert.equal(m.voorbereid, false);
      assert.match(m.reden, /geen alarmPAD/,
        'de reden zegt niet dat er geen alarmpad is');
      assert.match(m.reden, /servicedefinitie/,
        'de reden zegt niet waarom dit geen externe blokkade is');
    } finally { rmSync(w.map, { recursive: true, force: true }); }
  });

  test('ZONDER aanroeper in de ingang valt de post terug — een laag met nul aanroepers is geen monitoring', () => {
    const w = wegwerpSluiting(ECHTE_LAAG, 'export const x = 1;\n');
    try {
      const m = monitoringStand(w.opties);
      assert.equal(m.voorbereid, false);
      assert.match(m.reden, /nul aanroepers/,
        'de reden zegt niet dat de aanroeper ontbreekt');
    } finally { rmSync(w.map, { recursive: true, force: true }); }
  });

  test('MET een ingebakken adres in plaats van een bestemming uit de omgeving valt de post terug', () => {
    /* §23 VERBIEDT EEN TESTMAILADRES IN PRODUCTIE, en een adres in de code is
       precies dat risico: het is met geen enkele dienstinstelling te wijzigen. */
    const laag = "export const ONTVANGER = 'ALARM_ONTVANGER';\n"
      + 'export function startAlarmwacht(o) { return o; }\n'
      + 'export async function meldAlarm({ omgeving = process.env } = {}) {\n'
      + '  const aan = omgeving[ONTVANGER] || "qa@voorbeeld.nl";\n'
      + '  return { verstuurd: Boolean(aan) };\n}\n';
    const w = wegwerpSluiting(laag, ECHTE_INGANG);
    try {
      const m = monitoringStand(w.opties);
      assert.equal(m.voorbereid, false);
      assert.match(m.reden, /adres in de code/,
        'de reden noemt het ingebakken adres niet');
    } finally { rmSync(w.map, { recursive: true, force: true }); }
  });

  test('een onleesbare sluiting is NIET GEMETEN en nooit stil NIET VOORBEREID', () => {
    /* "IK KON HET NIET LEZEN" IS GEEN BEWIJS DAT HET ER NIET IS. Die lezing is
       in deze repository twee keer als "het bestaat niet" doorgegaan. */
    const leeg = monitoringStand({ wortel: tmpdir(), sluiting: { modules: [], onvindbaar: [] } });
    assert.equal(leeg.voorbereid, null);
    assert.match(leeg.reden, /NIET GEMETEN/);

    const map = mkdtempSync(join(tmpdir(), 'vibe-alarm-'));
    try {
      const zonderIngang = monitoringStand({
        wortel: map,
        sluiting: { modules: ['bestaat/niet.js'], onvindbaar: [] },
        contract: { ingang: 'bestaat/ook-niet.js' },
      });
      assert.equal(zonderIngang.voorbereid, null);
      assert.match(zonderIngang.reden, /NIET GEMETEN/);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('een onderdeel op NIET GEMETEN maakt de poort rood', () => {
    /* DE DERDE STAND MOET DOORWERKEN TOT IN DE UITSLAG. Zou NIET GEMETEN stil
       bij "niet voorbereid" worden geteld, dan leest een onleesbare meting als
       een gemeten gebrek; zou hij nergens worden geteld, dan klopt de som niet. */
    const plan = { ...PLAN, Monitoring: { meting: () => ({ voorbereid: null, reden: 'de proef meet niets' }), waar: [] } };
    const r = meet({ plan });
    assert.equal(r.ok, false, 'de poort blijft groen op een onderdeel dat niet is gemeten');
    assert.deepEqual(r.niet_gemeten, ['Monitoring']);
    assert.equal(r.voorbereid + r.niet_voorbereid + r.niet_gemeten.length, r.totaal,
      'de som van de drie standen is niet het aantal onderdelen');
  });
});

/* ========================================================================== */
describe('de poort KAN rood worden', () => {
  function wegwerpOpdracht(onderdelen) {
    const map = mkdtempSync(join(tmpdir(), 'vibe-deploy-'));
    mkdirSync(join(map, 'docs'), { recursive: true });
    const pad = join(map, 'docs', 'opdracht.md');
    writeFileSync(pad, `## 59. Deploymentvoorbereiding\n\nBereid voor.\n\n${
      onderdelen.map((n) => `- ${n}.`).join('\n')}\n\n## 60. Iets anders\n`);
    return { map, pad };
  }

  test('een §59-onderdeel dat niet in het plan staat, maakt de poort rood', () => {
    const w = wegwerpOpdracht(['API', 'Een gloednieuw onderdeel']);
    try {
      const r = meet({ opdracht: w.pad });
      assert.equal(r.ok, false);
      assert.deepEqual(r.buiten_het_plan, ['Een gloednieuw onderdeel']);
    } finally { rmSync(w.map, { recursive: true, force: true }); }
  });

  test('een plan dat een onbekend onderdeel noemt, maakt de poort rood', () => {
    const w = wegwerpOpdracht(['API']);
    try {
      const r = meet({ opdracht: w.pad });
      assert.equal(r.ok, false);
      assert.ok(r.plan_noemt_onbekend_onderdeel.length > 0,
        'het plan draagt veertien onderdelen die deze wegwerpopdracht niet noemt');
    } finally { rmSync(w.map, { recursive: true, force: true }); }
  });

  test('een pad in het plan dat niet bestaat, maakt de poort rood', () => {
    const w = wegwerpOpdracht(['API']);
    try {
      const r = meet({
        opdracht: w.pad,
        plan: {
          API: {
            voorbereid: true,
            waar: ['een/pad/dat/niet/bestaat.json'],
            wat: 'iets',
            bewijs: 'node iets.mjs',
          },
        },
      });
      assert.equal(r.ok, false);
      assert.ok(r.ontbrekende_paden.some((x) => /niet\/bestaat\.json/.test(x)),
        `het ontbrekende pad staat niet in de bevindingen: ${r.ontbrekende_paden.join(' | ')}`);
    } finally { rmSync(w.map, { recursive: true, force: true }); }
  });

  test('een NIET-voorbereid onderdeel zonder reden maakt de poort rood', () => {
    const w = wegwerpOpdracht(['API']);
    try {
      const r = meet({
        opdracht: w.pad,
        plan: { API: { voorbereid: false, waar: [], wat: 'iets' } },
      });
      assert.equal(r.ok, false);
      assert.deepEqual(r.zonder_reden, ['API']);
    } finally { rmSync(w.map, { recursive: true, force: true }); }
  });

  test('een VOORBEREID onderdeel zonder bewijs maakt de poort rood', () => {
    const w = wegwerpOpdracht(['API']);
    try {
      const r = meet({
        opdracht: w.pad,
        plan: { API: { voorbereid: true, waar: [], wat: 'iets' } },
      });
      assert.equal(r.ok, false);
      assert.deepEqual(r.zonder_bewijs, ['API']);
    } finally { rmSync(w.map, { recursive: true, force: true }); }
  });

  test('een plan dat precies klopt, is groen — anders meet de poort niets', () => {
    const w = wegwerpOpdracht(['API']);
    try {
      const r = meet({
        opdracht: w.pad,
        plan: { API: { voorbereid: true, waar: ['api/package.json'], wat: 'iets', bewijs: 'node iets.mjs' } },
      });
      assert.equal(r.ok, true, JSON.stringify({
        buiten: r.buiten_het_plan, vreemd: r.plan_noemt_onbekend_onderdeel, paden: r.ontbrekende_paden,
      }));
    } finally { rmSync(w.map, { recursive: true, force: true }); }
  });
});

/* ========================================================================== */
describe('het plan rolt niets uit en wijzigt de wortelconfiguratie niet', () => {
  /* ==========================================================================
     DEZE TOETS PINDE DE VINDPLAATS EN HIELD DAARMEE DE REPARATIE TEGEN DIE ZIJ
     MOEST BEWAKEN.
     --------------------------------------------------------------------------
     Zij stond hier als `deepEqual(niet, ['Monitoring','Scheduler','Workers'])`.
     Op 5 december 2026 is de bestaande infrastructuur read-only gemeten en
     bleek de grond onder twee van die drie onjuist: vibe-intel-planner draait
     als CRON-dienst met `0 * * * *` en vibe-intel-worker als eigen dienst,
     beide met één instantie. Scheduler en Workers zijn daarmee VOORBEREID — en
     deze toets werd rood op de reparatie in plaats van op een defect.

     DAT IS IN DEZE REPOSITORY NEGEN KEER GEBEURD met een vastgepind aantal of
     een vastgepinde vindplaats. Zij werd daarna "er is minstens één onderdeel
     dat niet is voorbereid", en op 6 december 2026 werd ZIJ rood op de
     volgende reparatie: de post Monitoring ging van een literal naar een
     meting en bleek voorbereid. Dezelfde val, één laag abstracter.

     WAT ER OVERBLIJFT IS DE EIGENSCHAP DIE NOOIT VERSCHUIFT: elk
     niet-voorbereid onderdeel noemt een reden. Of er zo'n onderdeel IS, is
     een uitkomst en geen eis; de bovenliggende suite toetst in plaats daarvan
     dat geen stand een vinkje zonder grond is. Het aantal staat in de uitvoer
     van de poort en niet in een assertie.
     ====================================================================== */
  test('elk niet-voorbereid onderdeel draagt een reden in plaats van een leegte', () => {
    const r = meet();
    assert.deepEqual(r.zonder_reden, [],
      `deze onderdelen zijn niet voorbereid en dragen geen reden: ${r.zonder_reden.join(', ')}`);
  });

  test('elke VOORBEREIDE dienst heeft een startcommando dat naar een bestaand bestand wijst', () => {
    /* EEN SERVICEDEFINITIE MET EEN STARTCOMMANDO DAT NIETS AANROEPT, IS GEEN
       VOORBEREIDING MAAR EEN BELOFTE. Dezelfde regel als de padcontrole op het
       plan, nu op de drie dienstdefinities. */
    const r = meet();
    assert.deepEqual(r.dienst_zonder_script, [],
      `deze diensten starten een bestand dat niet bestaat: ${r.dienst_zonder_script.join(', ')}`);
    assert.ok(r.diensten.length >= 2, `er staan ${r.diensten.length} dienstdefinities in het manifest`);
    for (const d of r.diensten) {
      assert.ok(d.instanties >= 1, `${d.dienst} draagt geen aantal instanties`);
      assert.ok(String(d.starten).length > 0, `${d.dienst} draagt geen startcommando`);
    }
  });

  test('een CRON-dienst draagt een cron-uitdrukking met vijf velden', () => {
    const r = meet();
    for (const d of r.diensten.filter((x) => x.soort === 'cron')) {
      assert.match(String(d.cron), /^(\S+\s+){4}\S+$/,
        `${d.dienst} heet een cron-dienst maar draagt '${d.cron}'`);
    }
  });

  test('elke reden noemt WAAROM het hier niet is af te maken', () => {
    /* GEEN LUS OVER EEN LEGE LIJST DIE STIL GROEN IS. Staan alle onderdelen op
       voorbereid, dan toetst deze lus niets — en een toets die niets toetst,
       is in deze repository vijf keer als bewijs gelezen. Daarom zegt zij dat
       nu zelf, met het aantal erbij in plaats van in een assertie. */
    const r = meet();
    const niet = r.onderdelen.filter((y) => y.voorbereid === false);
    if (niet.length === 0) {
      assert.equal(r.niet_voorbereid, 0,
        'de teller en de lijst lopen uiteen: er is 0 niet-voorbereid onderdeel in de lijst');
      return;
    }
    for (const x of niet) {
      assert.ok(String(x.reden).length > 60, `${x.naam} draagt een te korte reden`);
      assert.match(x.reden, /uitrolbesluit|buiten deze repository|servicedefinitie/,
        `${x.naam} zegt niet waarom het niet lokaal is af te maken`);
    }
  });

  test('het plan draagt geen enkele verwijzing naar het wijzigen van railpack.json', () => {
    /* `railpack.json` is de configuratie van de STATISCHE dienst; haar
       exclude-lijst wordt al door scripts/publiek-artefact.mjs gekeurd, en
       een tweede poort op hetzelfde bestand wordt de zwakste van de twee. */
    for (const [naam, p] of Object.entries(PLAN)) {
      if (naam === 'Websitebuild') continue;
      assert.ok(!(p.waar || []).includes('railpack.json'),
        `${naam} wijst naar railpack.json; dat is de statische dienst en niet deze`);
    }
  });
});
