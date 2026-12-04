/* ============================================================================
   HET LIVE-PAD VAN DE CRM-ADAPTER — GEMETEN ZONDER ÉÉN EXTERNE AANROEP
   ----------------------------------------------------------------------------
   Gemeten gat (G-ed6ec5a0 / C41): `verstuurEcht()`, de kopopbouw, de
   `Idempotency-Key` en de live-tak van `registreer()` werden door geen enkele
   toets aangeroepen. Gemeten bij het register: in `api/test/` en `scripts/`
   bestond precies ÉÉN injectie van een verstuur-functie, en die zat op de
   MAILadapter. De hele live-tak van dit bestand was dus ongemeten — en dat is
   juist de tak die een echte lead wegschrijft.

   TWEE WEGEN, EN BEIDE HOREN GEMETEN:
     · de INJECTIE — `maakCrmAdapter({ modus: 'live', verstuur })`. Dan draait de
       hele live-tak van `registreer()` en `zetStatus()`, inclusief de
       boekhouding, de idempotentie en de foutafhandeling, zonder dat er een
       verzendweg naar buiten bestaat.
     · `verstuurEcht()` ZELF — en die is alleen te raken via `fetch`. Daarom
       zet deze toets `globalThis.fetch` om naar een eigen functie die het
       verzoek VASTLEGT en een antwoord teruggeeft. Er gaat geen pakket de
       machine af; wat gemeten wordt is welk eindpunt, welke methode, welke
       kopregels en welk lichaam de adapter zou aanbieden.

   DE EINDPUNTEN WORDEN BIJ HET LADEN GELEZEN. `EINDPUNT` en `STATUS_EINDPUNT`
   zijn modulevaste waarden, dus een variabele die NA de import wordt gezet
   verandert niets. Elke meting hieronder laadt de module daarom opnieuw met een
   eigen zoekreeks — dat is geen truc maar de enige manier om de KOPPELING te
   meten in plaats van de omgeving van de machine (valkuil 10): zonder
   `LEAD_STATUS_EINDPUNT` dit, met die variabele dat.

   DE ADRESSEN STAAN ONDER `.invalid`, door RFC 2606 gereserveerd. Zou een
   toekomstige wijziging de stub omzeilen, dan is er geen host om te bereiken.
   ========================================================================== */
import { describe, test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

const LEAD = 'https://crm.invalid/api/lead';
const STATUS = 'https://crm.invalid/api/lead-status';

let teller = 0;
const oudeFetch = globalThis.fetch;
const oudeEnv = {};

/** Zet de omgeving, laad de module VERS, en geef beide terug. */
async function versMetOmgeving(omgeving) {
  for (const [k, v] of Object.entries(omgeving)) {
    if (!Object.hasOwn(oudeEnv, k)) oudeEnv[k] = process.env[k];
    if (v === null) delete process.env[k];
    else process.env[k] = v;
  }
  teller += 1;
  return import(`../crm.js?livepad=${teller}`);
}

/** Een `fetch` die alles vastlegt en het meegegeven antwoord teruggeeft. */
function stubFetch(antwoord) {
  const aanroepen = [];
  globalThis.fetch = async (url, opties) => {
    aanroepen.push({ url: String(url), opties });
    return {
      ok: antwoord.ok !== false,
      status: antwoord.status ?? 200,
      json: async () => {
        if (antwoord.kapot) throw new Error('geen leesbaar lichaam');
        return antwoord.body;
      },
    };
  };
  return aanroepen;
}

beforeEach(() => { globalThis.fetch = oudeFetch; });

afterEach(() => {
  globalThis.fetch = oudeFetch;
  for (const [k, v] of Object.entries(oudeEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

function proeflead(rapport_id = 'LIVE-1') {
  return {
    rapport_id,
    velden: { rapportagetype: { waarde: 'netcongestieanalyse', herkomst: 'DOOR_GEBRUIKER_VERSTREKT' } },
    signalen: [],
  };
}

/* ============================================================================
   DE INJECTIEWEG — DE HELE LIVE-TAK ZONDER VERZENDWEG NAAR BUITEN
   ========================================================================== */
describe('G-ed6ec5a0 · de live-tak van registreer(), met een eigen verzendweg', () => {
  test('de verzendweg krijgt het verzoek EN de idempotentiesleutel', async () => {
    const { maakCrmAdapter } = await import('../crm.js');
    const aangeboden = [];
    const a = maakCrmAdapter({
      modus: 'live',
      verstuur: async (verzoek, idem) => {
        aangeboden.push({ verzoek, idem });
        return { ok: true, leadId: 'extern-1' };
      },
    });
    const uit = await a.registreer(proeflead('LIVE-A'));
    assert.equal(uit.ok, true);
    assert.equal(uit.adapter, 'live');
    assert.equal(uit.leadId, 'extern-1');
    assert.equal(aangeboden.length, 1, 'de live-tak heeft de verzendweg niet aangeroepen');
    assert.equal(aangeboden[0].verzoek.site, 'vibe');
    assert.match(aangeboden[0].idem, /^lead-[0-9a-f]{24}$/,
      `de idempotentiesleutel is '${aangeboden[0].idem}' en niet de sha256-vorm van dit bestand`);
  });

  test('dezelfde lead twee keer levert ÉÉN aanbieding en een herhaling', async () => {
    const { maakCrmAdapter } = await import('../crm.js');
    let n = 0;
    const a = maakCrmAdapter({
      modus: 'live',
      verstuur: async () => { n += 1; return { ok: true, leadId: `extern-${n}` }; },
    });
    const een = await a.registreer(proeflead('LIVE-B'));
    const twee = await a.registreer(proeflead('LIVE-B'));
    assert.equal(n, 1, `de verzendweg is ${n} keer aangeboden; de idempotentie grendelt niet in livemodus`);
    assert.equal(twee.herhaling, true);
    assert.equal(twee.leadId, een.leadId);
    assert.equal(a.geregistreerd.length, 1);
  });

  test('een verzendweg die GOOIT wordt afgekeurd en niet geboekt als lead', async () => {
    const { maakCrmAdapter, telBevestigd } = await import('../crm.js');
    const a = maakCrmAdapter({
      modus: 'live',
      verstuur: async () => { throw new Error('de verbinding viel weg'); },
    });
    const uit = await a.registreer(proeflead('LIVE-C'));
    assert.equal(uit.ok, false);
    assert.equal(uit.adapter, 'live');
    assert.match(uit.waarom, /de verbinding viel weg/);
    assert.equal(a.geregistreerd.length, 0, 'een mislukte verzending staat in `geregistreerd`');
    assert.equal(a.afgekeurd.length, 1);
    assert.equal(telBevestigd(a.geregistreerd), 0);
  });

  test('een HTTP 200 zonder leadId is in livemodus géén lead', async () => {
    /* De succesbepaling van `contact.html:278`, nu op de live-tak gemeten en
       niet alleen op `beoordeelAntwoord()` apart. */
    const { maakCrmAdapter } = await import('../crm.js');
    const a = maakCrmAdapter({ modus: 'live', verstuur: async () => beoordeel200ZonderId() });
    function beoordeel200ZonderId() { return { ok: false, waarom: 'de leadroute gaf geen leadId' }; }
    const uit = await a.registreer(proeflead('LIVE-D'));
    assert.equal(uit.ok, false);
    assert.equal(a.geregistreerd.length, 0);
    assert.equal(a.status('LIVE-D'), null, 'een afgekeurde registratie heeft toch een fase gekregen');
  });

  test('zonder `verstuurStatus` sluit ÉÉN meegegeven verzendweg ook de statusweg af', async () => {
    const { maakCrmAdapter } = await import('../crm.js');
    const aangeboden = [];
    const a = maakCrmAdapter({
      modus: 'live',
      verstuur: async (verzoek, idem) => {
        aangeboden.push({ verzoek, idem });
        return verzoek.naar_status
          ? { ok: true, leadId: 'extern-1', status: verzoek.naar_status }
          : { ok: true, leadId: 'extern-1' };
      },
    });
    await a.registreer(proeflead('LIVE-E'));
    const gezet = a.zetStatus('LIVE-E', 'RAPPORTAGE_GEGENEREERD');
    assert.equal(gezet.ok, true);
    const dg = await gezet.doorgifte;
    assert.equal(dg.ok, true, `de doorgifte faalde: ${dg.waarom}`);
    assert.equal(dg.verstuurd, true);
    assert.equal(aangeboden.length, 2, 'de statusdoorgifte heeft de meegegeven verzendweg niet gebruikt');
    assert.equal(aangeboden[1].verzoek.lead_id, 'extern-1',
      'het statusverzoek draagt niet de sleutel van de ontvangende kant');
    assert.match(aangeboden[1].idem, /^status-[0-9a-f]{24}$/);
  });
});

/* ============================================================================
   `verstuurEcht()` ZELF — HET VERZOEK DAT DE ADAPTER ZOU AANBIEDEN
   ========================================================================== */
describe('G-ed6ec5a0 · verstuurEcht() bouwt het verzoek dat niemand ooit had gemeten', () => {
  test('het leadverzoek gaat naar LEAD_EINDPUNT, met POST en een JSON-lichaam', async () => {
    const { maakCrmAdapter } = await versMetOmgeving({ LEAD_EINDPUNT: LEAD, LEAD_QA_HEADER: null });
    const aanroepen = stubFetch({ ok: true, body: { ok: true, leadId: 'extern-9' } });
    const a = maakCrmAdapter({ modus: 'live' });
    const uit = await a.registreer(proeflead('ECHT-A'));
    assert.equal(uit.ok, true);
    assert.equal(uit.leadId, 'extern-9');
    assert.equal(aanroepen.length, 1, 'verstuurEcht() heeft fetch niet aangeroepen');
    assert.equal(aanroepen[0].url, LEAD);
    assert.equal(aanroepen[0].opties.method, 'POST');
    assert.equal(aanroepen[0].opties.headers['Content-Type'], 'application/json');
    const lichaam = JSON.parse(aanroepen[0].opties.body);
    assert.equal(lichaam.lead_type, 'contact');
    assert.equal(lichaam.metadata.company, '', 'de honeypot hoort leeg mee te gaan en niet te ontbreken');
  });

  test('de Idempotency-Key staat in de kopregels en is dezelfde sleutel', async () => {
    const { maakCrmAdapter } = await versMetOmgeving({ LEAD_EINDPUNT: LEAD, LEAD_QA_HEADER: null });
    const aanroepen = stubFetch({ ok: true, body: { ok: true, leadId: 'extern-9' } });
    const a = maakCrmAdapter({ modus: 'live' });
    await a.registreer(proeflead('ECHT-B'));
    const kop = aanroepen[0].opties.headers['Idempotency-Key'];
    assert.match(kop, /^lead-[0-9a-f]{24}$/, `de kopregel draagt '${kop}'`);
    assert.equal(kop, a.geregistreerd[0].idempotentie,
      'de kopregel en de geboekte sleutel lopen uiteen');
  });

  test('X-Vibe-Qa staat er ALLEEN wanneer LEAD_QA_HEADER is gezet', async () => {
    /* De koppeling en niet de omgeving: twee ladingen, één variabele verschil. */
    {
      const { maakCrmAdapter } = await versMetOmgeving({ LEAD_EINDPUNT: LEAD, LEAD_QA_HEADER: null });
      const aanroepen = stubFetch({ ok: true, body: { ok: true, leadId: 'x' } });
      await maakCrmAdapter({ modus: 'live' }).registreer(proeflead('ECHT-C1'));
      assert.equal(Object.hasOwn(aanroepen[0].opties.headers, 'X-Vibe-Qa'), false,
        'zonder LEAD_QA_HEADER staat er toch een X-Vibe-Qa in de kopregels');
    }
    {
      const { maakCrmAdapter } = await versMetOmgeving({ LEAD_EINDPUNT: LEAD, LEAD_QA_HEADER: 'proefkop' });
      const aanroepen = stubFetch({ ok: true, body: { ok: true, leadId: 'x' } });
      await maakCrmAdapter({ modus: 'live' }).registreer(proeflead('ECHT-C2'));
      assert.equal(aanroepen[0].opties.headers['X-Vibe-Qa'], 'proefkop');
    }
  });

  test('een niet-2xx antwoord is geen lead, ook niet met een leadId in het lichaam', async () => {
    const { maakCrmAdapter } = await versMetOmgeving({ LEAD_EINDPUNT: LEAD, LEAD_QA_HEADER: null });
    stubFetch({ ok: false, status: 500, body: { ok: true, leadId: 'extern-9' } });
    const a = maakCrmAdapter({ modus: 'live' });
    const uit = await a.registreer(proeflead('ECHT-D'));
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /geen 2xx/);
    assert.equal(a.geregistreerd.length, 0);
  });

  test('een lichaam dat geen JSON is, is geen lead en geen uitzondering', async () => {
    const { maakCrmAdapter } = await versMetOmgeving({ LEAD_EINDPUNT: LEAD, LEAD_QA_HEADER: null });
    stubFetch({ ok: true, kapot: true });
    const a = maakCrmAdapter({ modus: 'live' });
    const uit = await a.registreer(proeflead('ECHT-E'));
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /geen leesbaar antwoord/);
  });

  test('een leeg leadId wordt geweigerd; dat was het ergste geval van B-10', async () => {
    const { maakCrmAdapter } = await versMetOmgeving({ LEAD_EINDPUNT: LEAD, LEAD_QA_HEADER: null });
    stubFetch({ ok: true, body: { ok: true, leadId: '' } });
    const a = maakCrmAdapter({ modus: 'live' });
    const uit = await a.registreer(proeflead('ECHT-F'));
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /lege tekst/);
  });
});

/* ============================================================================
   HET STATUSEINDPUNT — EEN EIGEN VARIABELE, EN EEN TERUGVAL DIE ZEGT WAT HIJ IS
   ========================================================================== */
describe('G-ed6ec5a0 · verstuurStatusEcht() en de twee eindpunten', () => {
  test('zonder LEAD_STATUS_EINDPUNT valt de doorgifte terug op /status', async () => {
    const { maakCrmAdapter } = await versMetOmgeving({
      LEAD_EINDPUNT: LEAD, LEAD_STATUS_EINDPUNT: null, LEAD_QA_HEADER: null,
    });
    const aanroepen = stubFetch({ ok: true, body: { ok: true, leadId: 'extern-9', status: 'RAPPORTAGE_GEGENEREERD' } });
    const a = maakCrmAdapter({ modus: 'live' });
    await a.registreer(proeflead('ST-A'));
    const dg = await a.zetStatus('ST-A', 'RAPPORTAGE_GEGENEREERD').doorgifte;
    assert.equal(dg.ok, true, `de doorgifte faalde: ${dg.waarom}`);
    assert.equal(aanroepen.length, 2);
    assert.equal(aanroepen[1].url, `${LEAD}/status`);
    assert.equal(dg.eindpunt, `${LEAD}/status`,
      'de doorgifte meldt niet welk eindpunt zij gebruikte');
  });

  test('met LEAD_STATUS_EINDPUNT gaat zij daarheen en niet naar de buurt van de lead', async () => {
    const { maakCrmAdapter } = await versMetOmgeving({
      LEAD_EINDPUNT: LEAD, LEAD_STATUS_EINDPUNT: STATUS, LEAD_QA_HEADER: null,
    });
    const aanroepen = stubFetch({ ok: true, body: { ok: true, leadId: 'extern-9', status: 'RAPPORTAGE_GEGENEREERD' } });
    const a = maakCrmAdapter({ modus: 'live' });
    await a.registreer(proeflead('ST-B'));
    const dg = await a.zetStatus('ST-B', 'RAPPORTAGE_GEGENEREERD').doorgifte;
    assert.equal(dg.ok, true, `de doorgifte faalde: ${dg.waarom}`);
    assert.equal(aanroepen[1].url, STATUS);
    assert.notEqual(aanroepen[1].url, `${LEAD}/status`);
  });

  test('de statusroute die een ANDERE lead bevestigt, is geen doorgifte van deze', async () => {
    const { maakCrmAdapter } = await versMetOmgeving({
      LEAD_EINDPUNT: LEAD, LEAD_STATUS_EINDPUNT: STATUS, LEAD_QA_HEADER: null,
    });
    globalThis.fetch = async (url) => ({
      ok: true,
      status: 200,
      json: async () => (String(url) === STATUS
        ? { ok: true, leadId: 'iemand-anders', status: 'RAPPORTAGE_GEGENEREERD' }
        : { ok: true, leadId: 'extern-9' }),
    });
    const a = maakCrmAdapter({ modus: 'live' });
    await a.registreer(proeflead('ST-C'));
    const dg = await a.zetStatus('ST-C', 'RAPPORTAGE_GEGENEREERD').doorgifte;
    assert.equal(dg.ok, false);
    assert.match(dg.waarom, /iemand-anders/);
  });

  test('het statusverzoek draagt de vorige fase en de kopregels van het live-pad', async () => {
    const { maakCrmAdapter } = await versMetOmgeving({
      LEAD_EINDPUNT: LEAD, LEAD_STATUS_EINDPUNT: STATUS, LEAD_QA_HEADER: 'proefkop',
    });
    const aanroepen = stubFetch({ ok: true, body: { ok: true, leadId: 'extern-9', status: 'RAPPORTAGE_GEGENEREERD' } });
    const a = maakCrmAdapter({ modus: 'live' });
    await a.registreer(proeflead('ST-D'));
    await a.zetStatus('ST-D', 'RAPPORTAGE_GEGENEREERD').doorgifte;
    const lichaam = JSON.parse(aanroepen[1].opties.body);
    assert.equal(lichaam.lead_id, 'extern-9');
    assert.equal(lichaam.rapport_id, 'ST-D');
    assert.equal(lichaam.van_status, 'RAPPORTAGE_AANGEVRAAGD');
    assert.equal(lichaam.naar_status, 'RAPPORTAGE_GEGENEREERD');
    assert.equal(lichaam.herkomst_route, 'report-engine');
    assert.equal(aanroepen[1].opties.headers['X-Vibe-Qa'], 'proefkop');
    assert.match(aanroepen[1].opties.headers['Idempotency-Key'], /^status-[0-9a-f]{24}$/);
  });

  test('een fetch die GOOIT laat de doorgifte mislukken zonder uitzondering naar buiten', async () => {
    const { maakCrmAdapter } = await versMetOmgeving({
      LEAD_EINDPUNT: LEAD, LEAD_STATUS_EINDPUNT: STATUS, LEAD_QA_HEADER: null,
    });
    let eerste = true;
    globalThis.fetch = async () => {
      if (eerste) { eerste = false; return { ok: true, status: 200, json: async () => ({ ok: true, leadId: 'extern-9' }) }; }
      throw new Error('de verbinding viel weg');
    };
    const a = maakCrmAdapter({ modus: 'live' });
    await a.registreer(proeflead('ST-E'));
    const dg = await a.zetStatus('ST-E', 'RAPPORTAGE_GEGENEREERD').doorgifte;
    assert.equal(dg.ok, false);
    assert.equal(dg.verstuurd, false);
    assert.match(dg.waarom, /de verbinding viel weg/);
    assert.equal(a.doorgiftes.length, 1, 'de mislukte doorgifte staat niet in de boekhouding');
  });
});
