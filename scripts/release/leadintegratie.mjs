#!/usr/bin/env node
/* ============================================================================
   DE GECONTROLEERDE INTEGRATIETEST VAN DE CRM-LEADKETEN
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/release/leadintegratie.mjs --droog
         bouw het verzoek en druk het af; er gaat NIETS het netwerk op

     railway run --service costa-select-dashboard -- \
       node scripts/release/leadintegratie.mjs --verstuur
         bied één synthetische testlead aan de ECHTE leadroute aan

   ══ WAAROM DIT SCRIPT BESTAAT EN WAAROM HET ZO IS GEGRENDELD ════════════════

   §3 van de opdracht vraagt een gecontroleerde integratietest met een
   herkenbare synthetische testlead, "uitsluitend wanneer dit veilig geïsoleerd
   kan", en voegt toe: "Een HTTP 200 zonder aantoonbaar geregistreerde lead is
   onvoldoende."

   WAT ISOLATIE AAN DEZE ROUTE BETEKENT — GEMETEN, NIET AANGENOMEN. De
   ontvangende route bepaalt haar uitvoeringsmodus SERVER-AUTORITATIEF uit de
   ondertekende kopregel `x-vibe-qa` (`bepaalContext()` in
   lib/test-context/index.ts van costa-select-dashboard). Zij leest NIETS uit
   het lichaam: `body.isTest` heeft daar geen gezag, en het veld
   `onderdruk_notificaties` dat onze adapter meestuurt komt in haar broncode
   nul keer voor. Drie uitkomsten, en de derde is waarom dit veilig is:

     geen kopregel      -> PRODUCTION   de lead is een ECHTE lead
     geldige kopregel   -> TEST         is_test=true, melding met [TEST] ervoor
     ONgeldige kopregel -> 403          er wordt NIETS uitgevoerd

   Een testlead zonder geldige kopregel is dus geen testlead maar een echte
   lead in het CRM van de verkoop, plus een interne melding die niet als test
   is gemarkeerd. Daarom WEIGERT dit script zonder `QA_HARNESS_SECRET` in de
   omgeving. Dat is geen gemak maar de enige veilige richting.

   HET GEHEIM KOMT UIT DE OMGEVING EN GAAT NERGENS ANDERS HEEN. Niet in argv,
   niet in de shellgeschiedenis, niet in de uitvoer, niet in een bestand. Het
   token dat eruit volgt wordt in DIT proces gemaakt en gebruikt en evenmin
   afgedrukt: het is twee uur geldig en is daarmee zelf een kortlevend geheim.
   `railway run` zet de variabelen van de dienst in de omgeving van dit proces
   en nergens anders; dat is dezelfde weg als `--set-from-stdin` bij het zetten.

   WAT HET WEL EN NIET AANTOONT. Het antwoord van de route draagt op het
   CRM-pad `leadId: rij.lead_id`, en dat getal komt uit de databasefunctie
   `maak_website_lead()`; mislukt die schrijfactie, dan antwoordt de route 500
   en geen 200. Een 200 MET een leadId is dus al meer dan een 200. Maar het
   blijft de route die over zichzelf rapporteert, en daarom leest stap 3 de rij
   ONAFHANKELIJK terug met de service-role sleutel van de dienst — en meldt
   NIET GEMETEN met de reden erbij wanneer die sleutel er niet is.
   ========================================================================== */
import { createHmac, randomUUID } from 'node:crypto';

import { naarLead } from '../../api/rapport/leadmapping.js';
import { naarVerzoek, pastBinnenGrens } from '../../api/adapters/crm.js';

const argv = process.argv.slice(2);
const DROOG = argv.includes('--droog');
const VERSTUUR = argv.includes('--verstuur');
/* ── DE TEGENPROEF ────────────────────────────────────────────────────────────
   `--oude-vorm` haalt precies de velden weg die op 7 december 2026 aan het
   verzoek zijn toegevoegd, en biedt het lichaam aan zoals het ervóór was. Dat
   is de enige manier om te BEWIJZEN dat de reparatie nodig was in plaats van
   het te beweren — en hij is gratis: een afgekeurd verzoek schrijft NIETS weg,
   dus laat deze proef geen rij achter. */
const OUDE_VORM = argv.includes('--oude-vorm');
const VELDEN_VAN_DE_REPARATIE = Object.freeze([
  'bericht', 'onderwerp', 'bedrijf', 'product',
  'postcode', 'huisnummer', 'toevoeging', 'attributie', 'landing_page',
]);
const vlag = (naam, standaard = null) => {
  const i = argv.indexOf(`--${naam}`);
  return i === -1 ? standaard : (argv[i + 1] ?? standaard);
};

/* ── DE HERKOMSTPAGINA IS EEN ARGUMENT EN GEEN LITERAL ───────────────────────
   Dit harnas had `/netcongestie` en `intentie: 'netcongestie'` vast in
   `proeflead()` staan. Daarmee bewijst het de attributieketen van precies ÉÉN
   pagina, en van geen enkele nieuwe — terwijl §3 van de achtste opdracht van
   IEDERE nieuwe landingspagina commerciële attributie eist en §6 vraagt die
   werkend te meten. Een harnas dat zijn meetpunt vastpint, kan de vraag die
   het moet beantwoorden niet stellen.

   `--van <route>` en `--intentie <tekst>` vullen de twee velden die de
   attributie dragen; zonder beide blijft het gedrag letterlijk zoals het was,
   zodat eerdere metingen vergelijkbaar blijven. De route gaat mee zoals de
   publieke CTA hem meegeeft: met een leidende slash en zonder host. */
const VAN = vlag('van', '/netcongestie');
const INTENTIE = vlag('intentie', 'netcongestie');

/* De ontvangende route. Geen vaste waarde met een stille terugval: wie een
   andere omgeving wil toetsen, geeft hem mee en ziet hem in de uitvoer terug. */
const EINDPUNT = vlag('eindpunt', process.env.LEAD_EINDPUNT
  || 'https://dashboard.vibeenergy.nl/api/public/site/lead');

/* ============================================================================
   DE SYNTHETISCHE LEAD — HERKENBAAR AAN ALLES WAT EEN MENS LEEST
   ----------------------------------------------------------------------------
   Het e-mailadres is het adres dat de testadresdetector van deze repository
   als test KENT (scripts/pakket.mjs, ADRESGRONDEN). Naam en bedrijf zeggen in
   gewone woorden dat dit een acceptatieproef is, want de rij belandt in een
   CRM waar een mens hem kan openslaan: `is_test=true` houdt hem uit de
   werkvoorraad, maar wie hem tóch ziet, hoort in één oogopslag te weten wat
   het is. Het telefoonnummer is 0612345678 — geen bestaand abonnee-nummer.
   ========================================================================== */
const PROEFCONTACT = Object.freeze({
  naam: 'ACCEPTATIEPROEF Vibe Report Engine',
  email: 'protest@attest.nl',
  telefoon: '0612345678',
  organisatie: 'ACCEPTATIEPROEF — geen echte klant',
});

/* Het adres is een BESTAAND BAG-adres, en dat is met opzet: de postcode gaat
   als planbaar leadveld mee en een verzonnen postcode zou in de slotmotor een
   werkgebied aanwijzen dat niet bestaat. Utrechtseweg 310 in Arnhem is het
   adres dat deze repository overal als voorbeeld gebruikt. */
function proeflead(merk) {
  return naarLead({
    rapport_id: `ACCEPTATIE-${merk}`,
    correlatie: `cor-${merk}`,
    aanvraag: {
      vastgoedtype: 'kantoorpand', rol: 'eigenaar', intentie: INTENTIE,
      doelstelling: 'uitbreiden', herkomst_url: VAN,
      campagne: 'acceptatieproef',
    },
    contact: PROEFCONTACT,
    rapport: {
      titel: 'Utrechtseweg 310', dataversie: `VR-ACCEPTATIE-${merk}`,
      pand_id: '0202100000000001', matchkwaliteit: 'A',
      adres: {
        adresregel: 'Utrechtseweg 310, 6812AR Arnhem', postcode: '6812AR',
        woonplaats: 'Arnhem', huisnummer: '310', toevoeging: null,
      },
      gemeente: { naam: 'Arnhem', provincie: 'Gelderland' },
      modules: [
        {
          sleutel: 'gebouwkenmerken', status: 'GEREED',
          blokken: [{ regels: [
            { label: 'Bouwjaar', waarde: 1978, bron: 'BAG' },
            { label: 'Gebruiksdoel', waarde: 'kantoorfunctie', bron: 'BAG' },
            { label: 'Oppervlakte', waarde: 4199, bron: 'BAG' },
          ] }],
        },
        {
          sleutel: 'netbeheerder', status: 'GEREED',
          blokken: [{ regels: [{ label: 'Netbeheerder', waarde: 'Liander', bron: 'EAN-register' }] }],
        },
      ],
    },
  });
}

/** Het QA-token, volgens de constructie van lib/test-context/index.ts. */
function qaToken(testRunId) {
  const geheim = process.env.QA_HARNESS_SECRET;
  if (!geheim) return null;
  const payload = Buffer
    .from(JSON.stringify({ testRunId, uitgegevenOp: Date.now() }), 'utf8')
    .toString('base64url');
  return `${payload}.${createHmac('sha256', geheim).update(payload).digest('base64url')}`;
}

/**
 * Leest één leadrij ONAFHANKELIJK terug, met de service-role sleutel.
 *
 * EEN EIGEN FUNCTIE, omdat `--lees <id>` hem gebruikt zonder iets te
 * versturen: elke proef laat een rij achter, en wie alleen wil controleren of
 * een eerdere proef werkelijk is vastgelegd, hoort daarvoor geen tweede rij te
 * maken.
 */
async function leesRij(leadId) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const sleutel = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !sleutel) {
    regel('uitkomst', 'NIET GEMETEN — NEXT_PUBLIC_SUPABASE_URL of SUPABASE_SERVICE_ROLE_KEY ontbreekt');
    regel('reden', 'draai dit script binnen `railway run --service costa-select-dashboard --`');
    return;
  }
  const r = await fetch(
    /* DE KOLOMMEN ZIJN GEMETEN EN NIET GERADEN. `supabase-website-lead.sql`
       r174 vult `public.crm_leads` met (titel, bron, status, persoon_id,
       notitie, entiteit_id, is_test, test_run_id). Een eerste versie van deze
       leesactie vroeg `aangemaakt_op` en kreeg HTTP 400 — en 400 leest in een
       uitslag als 'de rij staat er niet' terwijl hij er wel staat. */
    `${url.replace(/\/$/, '')}/rest/v1/crm_leads?id=eq.${encodeURIComponent(leadId)}`
    + '&select=id,titel,bron,status,is_test,test_run_id,notitie',
    { headers: { apikey: sleutel, authorization: `Bearer ${sleutel}` } },
  ).catch((e) => ({ ok: false, status: 0, _fout: String(e?.message || e) }));
  if (!r.ok) {
    regel('uitkomst', `NIET GEMETEN — de leesactie gaf ${r.status}${r._fout ? ` (${r._fout})` : ''}`);
    regel('let op', 'een leesfout is GEEN bewijs dat de rij er niet staat');
    return;
  }
  const rijen = await r.json().catch(() => null);
  if (!Array.isArray(rijen) || rijen.length === 0) {
    regel('uitkomst', 'GEEN RIJ GEVONDEN op dit id — een HTTP 200 zonder lead is onvoldoende');
    return;
  }
  const rij = rijen[0];
  regel('uitkomst', 'RIJ GEVONDEN');
  regel('id', rij.id);
  regel('titel', rij.titel);
  regel('bron', rij.bron);
  regel('status', rij.status);
  regel('is_test', rij.is_test);
  regel('test_run_id', rij.test_run_id);
  /* DE NOTITIE IS WAT DE OPVOLGER WERKELIJK LEEST. Hem afdrukken is de enige
     manier om te zien dat het bericht uit onze adapter daadwerkelijk is
     aangekomen en niet stil op 2000 tekens is afgekapt. */
  if (rij.notitie) {
    console.log('\n  ── de notitie die de opvolger leest ──');
    for (const l of String(rij.notitie).split('\n')) console.log(`  ${l}`);
  }
  if (rij.is_test !== true) {
    console.log('\n  LET OP: de rij staat NIET als test gemarkeerd. Dan is deze proef niet');
    console.log('  geïsoleerd geweest en hoort de rij met de hand te worden opgeruimd.');
  }
}

const regel = (l, w) => console.log(`  ${String(l).padEnd(30)} ${w}`);

console.log('');
console.log('GECONTROLEERDE INTEGRATIETEST — CRM-LEADKETEN');
console.log('='.repeat(94));

/* ── STAP 1 · HET VERZOEK, uit de ECHTE adapter ───────────────────────────── */
const merk = vlag('merk', randomUUID().slice(0, 8));
const lead = proeflead(merk);
const verzoek = naarVerzoek(lead);
if (OUDE_VORM) for (const v of VELDEN_VAN_DE_REPARATIE) delete verzoek[v];
const grens = pastBinnenGrens(verzoek);

console.log(OUDE_VORM
  ? '\n1 · HET VERZOEK — IN DE OUDE VORM, zonder de velden van de reparatie'
  : '\n1 · HET VERZOEK — gebouwd door api/adapters/crm.js zelf');
if (OUDE_VORM) regel('weggelaten', VELDEN_VAN_DE_REPARATIE.join(', '));
regel('eindpunt', EINDPUNT);
regel('lead_type', verzoek.lead_type);
regel('site', verzoek.site);
regel('naam', verzoek.naam);
regel('email', verzoek.email);
regel('bedrijf', verzoek.bedrijf);
regel('postcode / huisnummer', `${verzoek.postcode} ${verzoek.huisnummer}`);
regel('product', verzoek.product);
regel('onderwerp', verzoek.onderwerp);
regel('bericht', verzoek.bericht === undefined
  ? 'AFWEZIG — dit is precies het veld waarop de route 422 geeft'
  : `${verzoek.bericht.length} tekens`);
regel('lichaam', `${grens.bytes} van ${grens.grens} bytes — ${grens.ok ? 'PAST' : 'TE GROOT'}`);
regel('honeypot (metadata.company)', JSON.stringify(verzoek.metadata.company));
regel('tijdsdrempel (elapsed_ms)', verzoek.metadata.elapsed_ms);

if (DROOG) {
  console.log('\nDROOGLOOP — er is NIETS verstuurd.');
  console.log('Draai met --verstuur BINNEN `railway run --service costa-select-dashboard --`,');
  console.log('zodat QA_HARNESS_SECRET in de omgeving staat en de lead als TEST wordt vastgelegd.');
  process.exit(0);
}

/* ── EEN BESTAANDE RIJ NAMETEN, ZONDER EEN NIEUWE LEAD TE MAKEN ───────────
   Elke proef laat een rij achter. Wie alleen wil controleren of een eerdere
   proef werkelijk is vastgelegd, hoort daarvoor geen tweede rij te maken. */
const LEES = vlag('lees', null);
if (LEES) {
  console.log('\n2 · EEN BESTAANDE RIJ NAGEMETEN — er wordt niets verstuurd');
  await leesRij(LEES);
  process.exit(0);
}

if (!VERSTUUR) {
  console.log('\nGEEN STAND GEKOZEN. Gebruik --droog, --verstuur of --lees <leadId>.');
  process.exit(2);
}

/* ── STAP 2 · DE ISOLATIEGRENDEL ──────────────────────────────────────────── */
const testRunId = `acceptatie-leadketen-${merk}`;
const token = qaToken(testRunId);
console.log('\n2 · DE ISOLATIE');
if (!token) {
  regel('QA_HARNESS_SECRET', 'ONTBREEKT');
  console.log('\nGEWEIGERD. Zonder dit geheim kan de route dit verzoek niet als TEST herkennen,');
  console.log('en dan is de lead een ECHTE lead in het CRM van de verkoop plus een interne');
  console.log('melding die niet als test is gemarkeerd. Er is NIETS verstuurd.');
  console.log('\nDraai dit script binnen:');
  console.log('  railway run --service costa-select-dashboard -- node scripts/release/leadintegratie.mjs --verstuur');
  process.exit(1);
}
regel('QA_HARNESS_SECRET', 'aanwezig — waarde niet gelezen en niet afgedrukt');
regel('x-vibe-qa', `gemaakt, ${token.length} tekens, NIET afgedrukt`);
regel('testRunId', testRunId);

/* ── STAP 3 · VERSTUREN ───────────────────────────────────────────────────── */
console.log('\n3 · HET VERZOEK AAN DE ECHTE ROUTE');
let antwoord = null;
let status = null;
try {
  const r = await fetch(EINDPUNT, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-vibe-qa': token,
      'idempotency-key': `acceptatie-${merk}`,
    },
    body: JSON.stringify(verzoek),
  });
  status = r.status;
  antwoord = await r.json().catch(() => null);
} catch (e) {
  regel('HTTP', `MISLUKT — ${String(e?.message || e)}`);
  process.exit(1);
}
regel('HTTP', status);
regel('ok', antwoord?.ok);
regel('leadId', antwoord?.leadId ?? antwoord?.aanvraagId ?? '(geen)');
regel('hergebruikt', antwoord?.hergebruikt);
regel('bevestiging', antwoord?.bevestiging ? `"${antwoord.bevestiging}"` : '(geen)');
if (antwoord?.error) regel('error', antwoord.error);
if (Array.isArray(antwoord?.fouten)) for (const f of antwoord.fouten) regel('fout', f);

/* ── STAP 4 · ONAFHANKELIJK TERUGLEZEN ───────────────────────────────────── */
console.log('\n4 · DE RIJ ONAFHANKELIJK TERUGGELEZEN');
const leadId = antwoord?.leadId ?? null;
if (!leadId) {
  regel('uitkomst', 'NIET GEMETEN — de route gaf geen leadId terug, dus er is niets terug te lezen');
} else {
  await leesRij(leadId);
}

console.log('');
console.log('='.repeat(94));
if (OUDE_VORM) {
  /* BIJ DE TEGENPROEF IS AFKEURING DE GEWENSTE UITKOMST. Zou de oude vorm
     passeren, dan was de reparatie niet nodig geweest en klopt de bevinding
     niet — en dan hoort deze poort rood te zijn, niet groen. */
  const weerlegd = status === 422;
  console.log(`UITSLAG TEGENPROEF = ${weerlegd
    ? 'DE OUDE VORM WORDT AFGEKEURD (422) — de reparatie was nodig'
    : `DE OUDE VORM PASSEERT met HTTP ${status} — de bevinding klopt dan NIET`}`);
  console.log('');
  process.exit(weerlegd ? 0 : 1);
}
const geslaagd = status === 200 && antwoord?.ok === true && !!leadId;
console.log(`UITSLAG = ${geslaagd ? 'LEAD AANGEBODEN EN AANVAARD' : 'NIET AANVAARD'}`);
console.log('');
process.exit(geslaagd ? 0 : 1);
