/* ============================================================================
   TOETS — DE OPSLAGLAAG ZEGT WAAR HAAR GETALLEN OVER GAAN
   ----------------------------------------------------------------------------
   node --test api/test/opslag-afkapping-en-opruiming.test.mjs

   TWEE BEVINDINGEN VAN DE SCHAALBAARHEIDSREVIEW (3 december 2026).

   B6 · HET TOTAAL EN DE VERDELING GINGEN OVER VERSCHILLENDE VERZAMELINGEN.
   `lijst()` gaf `totaal` over ALLE rijen en `rapportages` over de eerste
   tweehonderd, zonder één veld dat zei dat er was afgekapt. Gemeten bij 5.000
   rapportages op schijf: `/overzicht` meldde `totaal 5000` naast een
   `per_status` die optelde tot 200. `overgeslagen` dekte dat niet — dat veld
   gaat over ONLEESBARE meta's en bleef nul.

   B7 · DE OPRUIMING BLOKKEERDE DE GEBEURTENISLUS. `ruimVerlopenOp()` is
   volledig synchroon en draait elke zestig seconden in het proces dat ook de
   publieke routes bedient. Gemeten op 5.000 mappen, met een lus die elke 10 ms
   hoort te tikken: 1.306 ms blokkade koud, 200 tot 242 ms warm; in een vers
   proces eenmaal 3.742 ms.

   WAAROM HIER GEEN MILLISECONDEN WORDEN GEËIST. Er werken negen andere sessies
   op deze machine, en een toets op een wandkloktijd is op een drukke dag rood
   zonder dat er iets kapot is — dat leert een lezer opnieuw draaien in plaats
   van kijken. Wat hier wordt gemeten, is het WERK per ronde: hoeveel mappen één
   ronde bekijkt, en of zij meldt dat zij niet klaar was. Dat is deterministisch.

   ER GAAT NIETS NAAR BUITEN, en er wordt uitsluitend in een eigen wegwerpmap
   onder de systeemtijdelijke map geschreven.
   ========================================================================== */
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

/* De opslagmap moet VOOR de import van `opslag.js` vaststaan: die leest
   `RAPPORT_OPSLAG` bij het laden van de module. */
const WERKMAP = mkdtempSync(join(tmpdir(), 'vibe-opslagschaal-'));
process.env.RAPPORT_OPSLAG = WERKMAP;

const opslag = await import('../rapport/opslag.js');

const STATUSSEN = ['GEREED', 'IN_BEHANDELING', 'MISLUKT', 'ONVOLDOENDE_DATA'];

/** Eén rapportagemap met een meta.json die deze engine ook werkelijk schrijft. */
function zetNeer({ status = 'GEREED', verlopen = false, i = 0 } = {}) {
  const id = randomBytes(16).toString('base64url');
  const map = join(WERKMAP, id);
  mkdirSync(map, { recursive: true });
  const nu = Date.now();
  writeFileSync(join(map, 'meta.json'), `${JSON.stringify({
    rapport_id: id,
    status,
    /* Oplopend, zodat 'nieuwste eerst' een betekenis heeft. */
    aangemaakt: new Date(nu - (10_000 - i)).toISOString(),
    vervalt: new Date(verlopen ? nu - 86_400_000 : nu + 86_400_000).toISOString(),
    aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar', plaats: 'Rotterdam' },
    modules: [],
  }, null, 2)}\n`);
  return id;
}

function leegDeMap() {
  for (const naam of readdirSync(WERKMAP)) rmSync(join(WERKMAP, naam), { recursive: true, force: true });
  /* OPTIONEEL AANGEROEPEN, en dat is geen slordigheid. Draait deze toets tegen
     een opslaglaag die de voortgangsmarkering niet kent, dan hoort hij te falen
     op de BEVINDING — dat één ronde alle mappen bekijkt en niets meldt — en
     niet op een ontbrekende toetshulp. Een opstelling die omvalt vóór de
     meting, bewijst niets over het defect. */
  opslag._zetRuimVoortgang?.(null);
}

after(() => {
  try { rmSync(WERKMAP, { recursive: true, force: true }); } catch { /* laat staan */ }
});

/* ========================================================================== */
describe('B6 · de afkapping van lijst() is zichtbaar en de verdeling gaat over alles', () => {
  before(() => {
    leegDeMap();
    /* 250 mappen bij een standaardlimiet van 200: dan is er met zekerheid
       afgekapt, en dan hoort dat te blijken. */
    for (let i = 0; i < 250; i += 1) zetNeer({ status: STATUSSEN[i % STATUSSEN.length], i });
  });

  test('zonder afkapping meldt zij dat er niets is afgekapt', () => {
    /* `afgekapt: false` moet ook een MEETWAARDE zijn en niet alleen de
       afwezigheid van `true`: anders leest een lezer het ontbreken van het veld
       als 'niet afgekapt' terwijl het veld er gewoon nooit was. */
    const l = opslag.lijst({ limiet: 10_000 });
    assert.equal(l.afgekapt, false);
    assert.equal(l.rapportages.length, l.totaal);
    assert.equal(l.geteld_over, l.totaal);
    assert.match(String(l.telling_gaat_over), /niets afgekapt/);
  });

  test('NAAD · bij 250 mappen en limiet 200 staat `afgekapt` op waar, met de noemer erbij', () => {
    const l = opslag.lijst({});
    assert.equal(l.totaal, 250, 'het totaal klopt niet met wat er is neergezet');
    assert.equal(l.rapportages.length, 200, 'de lijst is niet afgekapt op de standaardlimiet');
    assert.equal(l.afgekapt, true,
      'de afkapping wordt niet gemeld; `totaal 250` staat dan naast een telling over 200');
    assert.equal(l.limiet, 200);
    assert.equal(l.geteld_over, 250);
    /* `overgeslagen` gaat over ONLEESBARE meta's en niet over de limiet. Dat
       onderscheid moet blijven bestaan, anders verdwijnt het ene signaal in het
       andere. */
    assert.equal(l.overgeslagen, 0);
  });

  test('NAAD · de statusverdeling over ALLES telt op tot het totaal', () => {
    const l = opslag.lijst({});
    const som = Object.values(l.per_status_over_alles).reduce((a, b) => a + b, 0);
    assert.equal(som, l.totaal,
      `de verdeling telt op tot ${som} terwijl het totaal ${l.totaal} is`);
    /* En de telling over de AFGEKAPTE verzameling is aantoonbaar iets anders —
       dat verschil is precies de bevinding, en het hoort nu leesbaar te zijn. */
    const overDeRijen = {};
    for (const r of l.rapportages) overDeRijen[r.status] = (overDeRijen[r.status] || 0) + 1;
    const somRijen = Object.values(overDeRijen).reduce((a, b) => a + b, 0);
    assert.equal(somRijen, 200);
    assert.notEqual(somRijen, l.totaal);
    assert.match(String(l.telling_gaat_over), /afgekapte verzameling/,
      'er staat niet bij dat een telling over `rapportages` over de afgekapte verzameling gaat');
  });

  test('een rapportage ZONDER status krijgt een eigen bak en niet die van een echte status', () => {
    /* `undefined` is geen status. Zo'n rij is een defect — gemeten in deze
       repository toen `STATUS.BEZIG` niet bestond — en mag niet samenvallen met
       een status die toevallig zo heet. */
    const id = randomBytes(16).toString('base64url');
    const map = join(WERKMAP, id);
    mkdirSync(map, { recursive: true });
    writeFileSync(join(map, 'meta.json'), `${JSON.stringify({
      rapport_id: id, aangemaakt: new Date().toISOString(), vervalt: new Date(Date.now() + 1000).toISOString(),
    })}\n`);
    try {
      const l = opslag.lijst({ limiet: 10_000 });
      assert.equal(l.per_status_over_alles.ZONDER_STATUS, 1);
      assert.equal(l.per_status_over_alles.undefined, undefined,
        'een rij zonder status komt in een bak met de naam "undefined"');
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('de leeskosten staan in de uitkomst, zodat de prijs van /overzicht zichtbaar is', () => {
    const l = opslag.lijst({});
    assert.equal(l.gelezen, 250, 'er staat niet hoeveel mappen er zijn gelezen');
    assert.equal(typeof l.duur_ms, 'number', 'er staat geen duur bij');
    assert.ok(l.duur_ms >= 0);
  });
});

/* ========================================================================== */
describe('B7 · één opruimronde is begrensd en meldt dat zij niet klaar was', () => {
  beforeEach(() => { leegDeMap(); });

  test('NAAD · bij 600 mappen bekijkt één ronde niet alle 600', () => {
    for (let i = 0; i < 600; i += 1) zetNeer({ i });
    const uit = opslag.ruimVerlopenOp({ maxPerRonde: 250 });
    assert.equal(uit.bekeken, 250,
      `één ronde bekeek ${uit.bekeken} mappen; een ongegrensde ronde blokkeert de gebeurtenislus `
      + 'van het proces dat ook de publieke routes bedient');
    assert.equal(uit.totaal, 600, 'de ronde zegt niet hoeveel mappen er in totaal staan');
    assert.equal(uit.klaar, false, 'de ronde meldt niet dat zij nog niet klaar was');
    assert.ok(uit.resterend > 0, `er staat geen rest: ${uit.resterend}`);
    assert.equal(uit.max_per_ronde, 250);
  });

  test('NAAD · opeenvolgende rondes gaan verder en komen uiteindelijk rond', () => {
    /* ZONDER VOORTGANG IS EEN GRENS EEN STILSTAND. Een ronde die altijd
       vooraan begint, bekijkt de 251e map nooit — dan is het bewaarbeleid
       uitgezet in plaats van begrensd. */
    const verlopen = [];
    for (let i = 0; i < 600; i += 1) verlopen.push(zetNeer({ i, verlopen: true }));
    let rondes = 0;
    let bekeken = 0;
    let uit;
    do {
      uit = opslag.ruimVerlopenOp({ maxPerRonde: 250 });
      bekeken += uit.bekeken;
      rondes += 1;
      assert.ok(rondes <= 10, 'de opruiming komt na tien rondes nog niet rond');
    } while (!uit.klaar);
    assert.equal(rondes, 3, `600 mappen bij 250 per ronde hoort drie rondes te zijn, niet ${rondes}`);
    assert.equal(bekeken, 600, `er zijn ${bekeken} mappen bekeken in plaats van 600`);
    for (const id of verlopen) {
      assert.equal(existsSync(join(WERKMAP, id)), false, 'een verlopen rapportage staat er nog');
    }
  });

  test('een geldige rapportage blijft staan en een onbekende map wordt niet aangeraakt', () => {
    const oud = zetNeer({ verlopen: true });
    const nieuw = zetNeer({ verlopen: false });
    const vreemd = join(WERKMAP, 'map-van-iets-anders');
    mkdirSync(vreemd, { recursive: true });
    writeFileSync(join(vreemd, 'belangrijk.txt'), 'niet van de engine');
    const uit = opslag.ruimVerlopenOp({});
    assert.equal(uit.verwijderd, 1);
    assert.equal(uit.klaar, true);
    assert.equal(existsSync(join(WERKMAP, oud)), false);
    assert.equal(existsSync(join(WERKMAP, nieuw)), true);
    assert.equal(existsSync(join(vreemd, 'belangrijk.txt')), true);
  });

  test('een grens van nul of een onleesbare grens zet het bewaarbeleid NIET uit', () => {
    /* `0` is iets anders dan `undefined`, en een stille ronde van nul mappen
       zou het bewaarbeleid uitschakelen zonder dat iemand het ziet. */
    const oud = zetNeer({ verlopen: true });
    /* EERST DE STANDAARD, en pas daarna de vergelijking. Zonder deze regel zou
       `uit.max_per_ronde === opslag.RUIM_MAX_PER_RONDE` ook kloppen als beide
       `undefined` zijn — twee afwezige waarden die als gelijkheid lezen. */
    assert.equal(typeof opslag.RUIM_MAX_PER_RONDE, 'number',
      'de opslaglaag kent geen standaardgrens per opruimronde');
    assert.ok(opslag.RUIM_MAX_PER_RONDE > 0);
    for (const grens of [0, -5, Number.NaN, null]) {
      opslag._zetRuimVoortgang?.(null);
      const uit = opslag.ruimVerlopenOp({ maxPerRonde: grens });
      assert.equal(uit.max_per_ronde, opslag.RUIM_MAX_PER_RONDE,
        `een grens van ${String(grens)} wordt overgenomen in plaats van afgewezen`);
    }
    assert.equal(existsSync(join(WERKMAP, oud)), false, 'de verlopen rapportage is niet opgeruimd');
  });

  test('een lege opslag is klaar en geen half werk', () => {
    const uit = opslag.ruimVerlopenOp({});
    assert.equal(uit.bekeken, 0);
    assert.equal(uit.klaar, true);
    assert.equal(uit.resterend, 0);
  });
});
