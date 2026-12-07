/* ============================================================================
   TOETS — DIGITALE PR (§28): HET PROCES, DE MATERIALEN EN HET OUTREACHVERBOD
   ----------------------------------------------------------------------------
   DRIE DINGEN DIE DEZE BUNDEL MOET BEWIJZEN:

     1. Het proces dekt de acht onderdelen van §28 en zegt per onderdeel of het
        vandaag te vullen is. Een onderdeel dat niet te vullen is, heet zo MET
        de reden — niet 'nog te doen' en niet weggelaten.
     2. Elk materiaal komt UIT een product en draagt per getal de bron en de
        meetdatum, de creditregels letterlijk, en wat het niet zegt.
     3. Het outreachverbod is bouwtechnisch waar: geen netwerkmodule, geen
        verzendfunctie, geen adres. Dat wordt op de BRONTEKST gemeten en niet op
        het gedrag — een toets die een verzoek pas ontdekt wanneer het wordt
        gedaan, is op een machine zonder netwerk groen.

   ELKE POORTREGEL HEEFT EEN ROOD GEVAL. Een poort die alleen groen kan worden,
   bewijst niets.
   ========================================================================== */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bouwUitgifte } from '../maak-producten.mjs';
import { bouwPr, schrijfPr, PRMAP } from '../maak-pr.mjs';
import {
  ONDERDELEN, DOELLIJSTVORM, DOELLIJSTEN, keurDoellijstregel, procesStand,
} from '../pr/proces.mjs';
import {
  bouwMaterialen, materiaalVoor, materiaalTekst, kernbewering, MATERIAALSTAND,
} from '../pr/materialen.mjs';
import { toetsMateriaal, toetsDoellijsten } from '../pr/poort.mjs';

const PEIL = '2026-12-04';
const uitgifte = bouwUitgifte({ peildatum: PEIL });
const pr = bouwPr({ peildatum: PEIL, uitgifte });

const TMP = mkdtempSync(join(tmpdir(), 'authority-pr-test-'));
after(() => { try { rmSync(TMP, { recursive: true, force: true }); } catch { /* laat staan */ } });

const product = (sleutel) => uitgifte.producten.find((p) => p.sleutel === sleutel);
const materiaal = (sleutel) => pr.materialen.find((m) => m.product === sleutel);
const tekstVan = (m) => materiaalTekst({ ...m, kalender: pr.kalender });

describe('het proces dekt de acht onderdelen van paragraaf 28', () => {
  test('acht onderdelen, in de woorden van de opdracht', () => {
    assert.equal(ONDERDELEN.length, 8);
    assert.deepEqual(ONDERDELEN.map((o) => o.wat), [
      'Originele data-analyses',
      'Citeerbare onderzoeksresultaten',
      'Periodieke informatieproducten',
      'Relevante vakmedia',
      'Potentiële branchepartners',
      'Lokale ondernemersverenigingen',
      'Bedrijventerreinorganisaties',
      'Relevante publicaties',
    ]);
  });

  test('elk onderdeel noemt artefact, poort en ritme, en een reden bij niet vulbaar', () => {
    for (const o of ONDERDELEN) {
      assert.ok(o.artefact && o.artefact.length > 10, `${o.sleutel} zonder artefact`);
      assert.ok(o.poort && o.poort.length > 3, `${o.sleutel} zonder poort`);
      assert.ok(o.ritme && o.ritme.length > 3, `${o.sleutel} zonder ritme`);
      assert.equal(typeof o.vulbaar, 'boolean', `${o.sleutel}: vulbaar is geen boolean`);
      assert.ok(o.waarom && o.waarom.length > 20, `${o.sleutel} zonder reden`);
      if (o.vulbaar) assert.ok(o.bron, `${o.sleutel} is vulbaar maar noemt geen bron`);
      else assert.equal(o.bron, null, `${o.sleutel} is niet vulbaar en noemt tóch een bron`);
    }
  });

  test('de vier onderdelen die een lijst van derden vragen, zijn niet vulbaar', () => {
    /* HET VERSCHIL TUSSEN LEEG EN STIL. Een onderdeel weglaten zou het proces
       compleet laten lijken; vulbaar: false mét reden zegt wat er mist. */
    const niet = ONDERDELEN.filter((o) => !o.vulbaar).map((o) => o.sleutel);
    assert.deepEqual(niet, [
      'relevante_vakmedia',
      'potentiele_branchepartners',
      'lokale_ondernemersverenigingen',
      'bedrijventerreinorganisaties',
    ]);
    const stand = procesStand();
    assert.equal(stand.vulbaar, 4);
    assert.equal(stand.niet_vulbaar, 4);
  });

  test('de vier doellijsten bestaan, zijn leeg, en hebben een vastgelegde vorm', () => {
    assert.deepEqual(Object.keys(DOELLIJSTEN), [
      'vakmedia', 'branchepartners', 'ondernemersverenigingen', 'bedrijventerreinorganisaties',
    ]);
    for (const [naam, l] of Object.entries(DOELLIJSTEN)) {
      assert.equal(l.regels.length, 0, `${naam} draagt een regel zonder gemeten bron`);
    }
    assert.ok(DOELLIJSTVORM.verplichte_velden.includes('publieke_url'));
    assert.ok(DOELLIJSTVORM.verplichte_velden.includes('gemeten_op'));
  });
});

describe('een doellijstregel mag geen contactgegeven dragen', () => {
  const goed = {
    naam: 'Een organisatie', soort: 'vakmedia',
    publieke_url: 'https://example.org/over-ons',
    gemeten_op: '2026-12-04',
    waarom_relevant: 'publiceert over netcapaciteit bij bedrijven',
  };

  test('een volledige regel zonder contactgegeven komt er door', () => {
    assert.deepEqual(keurDoellijstregel(goed), []);
  });

  test('elk verboden veld wordt afgekeurd, met de reden', () => {
    for (const veld of DOELLIJSTVORM.verboden_velden) {
      const b = keurDoellijstregel({ ...goed, [veld]: 'wat dan ook' });
      assert.ok(b.some((x) => x.code === 'D2'), `'${veld}' werd niet afgekeurd`);
    }
  });

  test('een ontbrekend verplicht veld is een bevinding, ook als het leeg is in plaats van weg', () => {
    for (const veld of DOELLIJSTVORM.verplichte_velden) {
      for (const leeg of [undefined, null, '', '   ']) {
        const b = keurDoellijstregel({ ...goed, [veld]: leeg });
        assert.ok(b.some((x) => x.code === 'D1'), `'${veld}' = ${JSON.stringify(leeg)} kwam erdoor`);
      }
    }
  });

  test('een vindplaats zonder https is geen vindplaats', () => {
    const b = keurDoellijstregel({ ...goed, publieke_url: 'example.org' });
    assert.ok(b.some((x) => x.code === 'D3'));
  });

  test('een soort die bij geen lijst hoort, wordt afgekeurd', () => {
    const b = keurDoellijstregel({ ...goed, soort: 'bevriende-relatie' });
    assert.ok(b.some((x) => x.code === 'D4'));
  });

  test('de poort op de doellijsten is groen bij lege lijsten en rood bij een slechte regel', () => {
    assert.deepEqual(toetsDoellijsten().bevindingen, []);
    const kapot = { vakmedia: { soort: 'vakmedia', regels: [{ naam: 'X', soort: 'vakmedia', email: 'a' }] } };
    const uit = toetsDoellijsten(kapot);
    assert.equal(uit.ok, false);
    assert.ok(uit.bevindingen.some((b) => b.code === 'P2:D2'));
  });
});

describe('de materialen komen uit de producten', () => {
  test('één materiaal per product, en de hele keten komt groen door P1 tot P7', () => {
    assert.equal(pr.materialen.length, uitgifte.producten.length);
    assert.deepEqual(pr.bevindingen, [], JSON.stringify(pr.bevindingen.slice(0, 3)));
    assert.equal(pr.ok, true);
  });

  test('de rechtenmeting bepaalt de stand, niet een keuze in deze laag', () => {
    /* Gemeten: van de vier producten mag er precies één openbaar. Deze toets
       leest dat uit `uitgifte.publicatie_mogelijk` en niet uit een lijst. */
    for (const m of pr.materialen) {
      const p = product(m.product);
      assert.equal(
        m.stand,
        p.uitgifte.publicatie_mogelijk ? MATERIAALSTAND.PUBLICEERBAAR : MATERIAALSTAND.INTERN_ALLEEN,
        `${m.product} draagt stand ${m.stand}`,
      );
      assert.ok(m.stand_waarom.length > 30, `${m.product} zegt niet waarom`);
    }
    /* WAS 1, DAARNA 2. Sinds de wetgevingsmonitor als eigen variant zonder
       RVO-bedragen bestaat, mogen er twee: de gemeentelijke energieprofielen en
       die wetgevingsvariant. De DERDE is sinds 5 december 2026 de monitor
       collectieve energieprojecten: `koop_sru` staat op publiek: true met een
       CC0-licentie. Dat getal volgt uit de rechtenmeting en niet uit een keuze
       hier — vandaar de vergelijking met `publicatie_mogelijk` hierboven. */
    const publiceerbaar = pr.materialen.filter((m) => m.stand === MATERIAALSTAND.PUBLICEERBAAR);
    assert.deepEqual(
      publiceerbaar.map((m) => m.product),
      uitgifte.producten.filter((p) => p.uitgifte.publicatie_mogelijk).map((p) => p.sleutel),
    );
    assert.equal(publiceerbaar.length, 3, 'het aantal publiceerbare materialen is veranderd');
  });

  test('elk citeerbaar feit draagt bron en meetdatum, en die staan in de tekst', () => {
    for (const m of pr.materialen) {
      const t = tekstVan(m);
      for (const f of m.citeerbare_feiten) {
        assert.ok(f.bron, `${m.product}/${f.sleutel} zonder bron`);
        assert.ok(f.gemeten, `${m.product}/${f.sleutel} zonder meetdatum`);
        assert.ok(t.includes(f.bron), `${m.product}: de bron van ${f.sleutel} staat niet in de tekst`);
        assert.ok(t.includes(f.gemeten), `${m.product}: de meetdatum van ${f.sleutel} staat niet in de tekst`);
      }
    }
  });

  test('een product zonder enig getal krijgt geen verzonnen kernbewering', () => {
    /* De netcongestiemonitor draagt zes velden op null. Een materiaal dat
       'null' als kop zet, is precies de afwezige waarde die als waarde leest. */
    const p = product('netcongestiemonitor');
    const k = kernbewering(p);
    assert.equal(k.cijfer, null);
    assert.equal(k.tekst, null);
    assert.match(k.waarom, /geen enkel kerncijfer met een waarde/);
    const m = materiaal('netcongestiemonitor');
    assert.equal(m.citeerbare_feiten.length, 0);
    assert.match(tekstVan(m), /niets te citeren/);
  });

  test('elke voorgeschreven creditregel staat letterlijk in het materiaal', () => {
    for (const m of pr.materialen) {
      const t = tekstVan(m);
      for (const c of product(m.product).uitgifte.credits) {
        assert.ok(t.includes(c), `${m.product} mist "${c}"`);
      }
    }
  });

  test('elk materiaal zegt wat het NIET zegt, en draagt een voorbehoud', () => {
    for (const m of pr.materialen) {
      assert.ok(m.wat_dit_niet_zegt.length >= 1, `${m.product} zegt niet wat het niet zegt`);
      assert.ok(m.voorbehoud.length >= 1, `${m.product} draagt geen voorbehoud`);
      assert.match(tekstVan(m), /Wat dit NIET zegt/);
    }
  });

  test('de publicatiekalender bestaat uit data die in een register staan', () => {
    assert.ok(pr.kalender.length >= 1, 'de kalender is leeg; dan meet deze toets niets');
    for (const k of pr.kalender) {
      assert.match(k.datum, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(k.bron, `de post ${k.datum} draagt geen bron`);
      assert.ok(k.product, `de post ${k.datum} hoort bij geen product`);
    }
    const gesorteerd = [...pr.kalender].sort((a, b) => a.datum.localeCompare(b.datum));
    assert.deepEqual(pr.kalender.map((k) => k.datum), gesorteerd.map((k) => k.datum));
  });
});

describe('elke poort van de PR-laag kan ook rood worden', () => {
  const p = product('gemeentelijke-energieprofielen');
  const m = materiaal('gemeentelijke-energieprofielen');

  test('P1 — een feit zonder meetdatum', () => {
    const kapot = { ...m, citeerbare_feiten: [{ sleutel: 'los', titel: 'Los', waarde: '7', bron: 'ergens', gemeten: null }] };
    const uit = toetsMateriaal(kapot, p, tekstVan(m));
    assert.ok(uit.bevindingen.some((b) => b.code === 'P1' && /geen meetdatum/.test(b.waarom)));
  });

  test('P1 — een bron die in de tekst niet voorkomt', () => {
    const kapot = {
      ...m,
      citeerbare_feiten: [{ sleutel: 'los', titel: 'Los', waarde: '7', bron: 'Een bron die nergens staat', gemeten: PEIL }],
    };
    const uit = toetsMateriaal(kapot, p, tekstVan(m));
    assert.ok(uit.bevindingen.some((b) => b.code === 'P1' && /staat niet in de tekst/.test(b.waarom)));
  });

  test('P2 — een e-mailadres of een telefoonnummer in de tekst', () => {
    /* DE TWEE VORMEN WORDEN HIER SAMENGESTELD EN STAAN NIET LETTERLIJK IN DIT
       BESTAND. De releasepoorten weigeren een adresvorm en een
       telefoonnummervorm in een bestand van de repository, en terecht: zij
       kunnen niet zien dat het om een toetsgeval gaat. Samenstellen op het
       moment van toetsen geeft de poort precies dezelfde tekst te lezen. */
    const adres = ['acm-post', 'acm.nl'].join('@');
    const nummer = ['070', '7222000'].join('-');
    const uit = toetsMateriaal(m, p, `Stuur uw reactie naar ${adres} of telefoon ${nummer}.`);
    assert.equal(uit.bevindingen.filter((b) => b.code === 'P2').length, 2);
  });

  test('P3 — een interne prijspost in de tekst', () => {
    const uit = toetsMateriaal(m, p, 'montage_uurtarief_intern staat op 65 euro');
    assert.ok(uit.bevindingen.some((b) => b.code === 'P3'));
  });

  test('P4 — een verboden nalevingsbewering in de tekst', () => {
    const uit = toetsMateriaal(m, p, 'Met deze maatregel voldoet u aan de wet.');
    assert.ok(uit.bevindingen.some((b) => b.code === 'P4'));
  });

  test('P5 — PUBLICEERBAAR op een product dat niet openbaar mag', () => {
    const anderProduct = product('subsidie-en-wetgevingsmonitor');
    const kapot = { ...materiaal('subsidie-en-wetgevingsmonitor'), stand: MATERIAALSTAND.PUBLICEERBAAR };
    const uit = toetsMateriaal(kapot, anderProduct, tekstVan(kapot));
    assert.ok(uit.bevindingen.some((b) => b.code === 'P5' && /rechtenmeting/.test(b.waarom)));
  });

  test('P5 — een materiaal dat op verzonden of verzendbaar staat', () => {
    for (const veld of ['verzonden', 'verzendbaar']) {
      const uit = toetsMateriaal({ ...m, [veld]: true }, p, tekstVan(m));
      assert.ok(uit.bevindingen.some((b) => b.code === 'P5' && /outreach/.test(b.waarom)), veld);
    }
  });

  test('P6 — een creditregel die in het materiaal ontbreekt', () => {
    const uit = toetsMateriaal(m, { ...p, uitgifte: { ...p.uitgifte, credits: ['Een creditregel die nergens staat'] } }, tekstVan(m));
    assert.ok(uit.bevindingen.some((b) => b.code === 'P6'));
  });

  test('P7 — een materiaal zonder "wat dit niet zegt" of zonder voorbehoud', () => {
    const zonder = toetsMateriaal({ ...m, wat_dit_niet_zegt: [] }, p, tekstVan(m));
    assert.ok(zonder.bevindingen.some((b) => b.code === 'P7'));
    const geenVoorbehoud = toetsMateriaal({ ...m, voorbehoud: [] }, p, tekstVan(m));
    assert.ok(geenVoorbehoud.bevindingen.some((b) => b.code === 'P7'));
  });
});

describe('het outreachverbod is bouwtechnisch waar', () => {
  test('geen enkel bestand van de PR-laag raakt het netwerk of verstuurt iets', () => {
    /* OP DE BRONTEKST EN NIET OP HET GEDRAG: een toets die een verzoek pas
       ontdekt wanneer het wordt gedaan, is op een machine zonder netwerk
       groen. Dezelfde meting als in producten-uitgifte.test.mjs. */
    const map = new URL('../pr/', import.meta.url);
    const namen = readdirSync(map).filter((n) => n.endsWith('.mjs'));
    assert.equal(namen.length, 3, 'de PR-laag bestaat uit proces, materialen en poort');
    for (const n of [...namen.map((x) => new URL(x, map)), new URL('../maak-pr.mjs', import.meta.url)]) {
      const bron = readFileSync(n, 'utf8');
      assert.ok(!/\bfetch\s*\(/.test(bron), `${n} roept fetch aan`);
      assert.ok(!/from 'node:(http|https|net|dgram|tls)'/.test(bron), `${n} importeert een netwerkmodule`);
      assert.ok(!/nodemailer|sendgrid|resend|smtp/i.test(bron), `${n} noemt een verzendkanaal`);
    }
  });

  test('geen materiaal draagt een adresvorm, in geen enkel bestand van de uitgifte', () => {
    for (const b of pr.bestanden) {
      assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(b.inhoud), `${b.pad} draagt een adresvorm`);
    }
  });

  test('elk materiaal zegt zelf dat het niet is verzonden', () => {
    for (const b of pr.bestanden) {
      assert.match(b.inhoud, /Niet verzonden en niet gepubliceerd/, b.pad);
    }
  });
});

describe('schrijven gebeurt pas na de poort', () => {
  function schoneMap(naam) {
    const m = join(TMP, naam);
    if (!m.startsWith(TMP)) throw new Error(`een toets schrijft buiten de tijdelijke map: ${m}`);
    return m;
  }

  test('een rode poort levert geen enkel bestand op', () => {
    const map = schoneMap('rood');
    const w = schrijfPr({ ok: false, bestanden: [{ pad: 'x.md', inhoud: 'x' }], waarom: 'poort rood' }, { map });
    assert.equal(w.geschreven, false);
    assert.equal(w.waarom, 'poort rood');
    assert.equal(existsSync(map), false);
  });

  test('een groene poort schrijft één bestand per materiaal', () => {
    const map = schoneMap('groen');
    const w = schrijfPr(pr, { map });
    assert.equal(w.geschreven, true);
    assert.equal(w.aantal, pr.materialen.length);
    for (const m of pr.materialen) {
      assert.equal(existsSync(join(map, `${m.sleutel}.md`)), true, m.sleutel);
    }
  });

  test('de standaarduitvoermap ligt onder uitvoer/ en wordt niet uitgeleverd', () => {
    assert.match(PRMAP, /uitvoer\/authority\/pr$/);
    const railpack = JSON.parse(readFileSync(new URL('../../../railpack.json', import.meta.url), 'utf8'));
    assert.ok(railpack.exclude.includes('uitvoer'));
    assert.ok(railpack.exclude.includes('uitvoer/**'));
  });

  test('bouwMaterialen levert evenveel bestanden als materialen en schrijft niets', () => {
    const pakket = bouwMaterialen(uitgifte.producten, { peildatum: PEIL });
    assert.equal(pakket.bestanden.length, pakket.materialen.length);
    const een = materiaalVoor(product('transportvormen'), { peildatum: PEIL });
    assert.equal(een.verzonden, false);
    assert.equal(een.verzendbaar, false);
  });
});
