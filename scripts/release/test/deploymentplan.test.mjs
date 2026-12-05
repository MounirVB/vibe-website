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
  meet, PLAN, onderdelenUitOpdracht, serviceDefinitie, omgevingUitSluiting,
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

  test('er is minstens één onderdeel dat NIET is voorbereid — anders is het plan te mooi', () => {
    /* VALKUIL 6 EN 8 TEGELIJK. Zouden alle zestien op voorbereid staan, dan is
       óf de meting onjuist, óf er is een vinkje zonder grond gezet. De drie
       die niet kunnen, vragen een uitrolbesluit en staan met die reden in het
       plan; zij horen zichtbaar te blijven. */
    const r = meet();
    assert.ok(r.niet_voorbereid > 0,
      'elk §59-onderdeel heet voorbereid; controleer of de scheduler, de workers en de '
      + 'monitoring werkelijk een servicedefinitie hebben gekregen');
    assert.ok(r.voorbereid > r.niet_voorbereid,
      `${r.voorbereid} voorbereid tegen ${r.niet_voorbereid} niet; dan is §59 niet "waar dat kan" gedaan`);
  });

  test('de som van de toestanden is het aantal §59-onderdelen', () => {
    const r = meet();
    assert.equal(r.voorbereid + r.niet_voorbereid, r.totaal,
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
     een vastgepinde vindplaats. Daarom toetst zij nu de EIGENSCHAP: er is
     minstens één onderdeel dat niet is voorbereid (het plan mag niet te mooi
     zijn), en elk niet-voorbereid onderdeel noemt een reden die zegt waarom het
     hier niet af te maken is. Het AANTAL staat in de uitvoer van de poort en
     niet in deze assertie.
     ====================================================================== */
  test('het plan is niet te mooi: minstens één onderdeel draagt een reden in plaats van een vinkje', () => {
    const r = meet();
    const niet = r.onderdelen.filter((x) => x.voorbereid === false).map((x) => x.naam).sort();
    assert.ok(niet.length >= 1,
      'elk §59-onderdeel heet voorbereid; controleer of dat werkelijk is gemeten en niet is aangenomen');
    assert.deepEqual(r.zonder_reden, [],
      `deze niet-voorbereide onderdelen dragen geen reden: ${r.zonder_reden.join(', ')}`);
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

  test('elke reden noemt WAAROM het een uitrolbesluit is', () => {
    const r = meet();
    for (const x of r.onderdelen.filter((y) => y.voorbereid === false)) {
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
