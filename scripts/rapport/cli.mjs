#!/usr/bin/env node
/* ============================================================================
   REPORT ENGINE — OPDRACHTREGEL
   ----------------------------------------------------------------------------
   node scripts/rapport/cli.mjs --type bedrijfspand --adres "Utrechtseweg 310 Arnhem"
   node scripts/rapport/cli.mjs --type gebied --gemeente Arnhem
   node scripts/rapport/cli.mjs --voorbeelden            # de vier directierapporten
   node scripts/rapport/cli.mjs --uit <momentopname.json>  # herbouw, zonder netwerk

   Vlaggen: --map <uit>  --geen-pdf  --zonder <module,module>  --synthetisch
   ========================================================================== */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { maakRapport, uitMomentopname, WORTEL } from './engine.mjs';
import { renderHtml, meetHtml } from './render.mjs';
import { meetSectiehoogtes } from './meet.mjs';
import { naarPdf, vindBrowser } from './pdf.mjs';
import { toets } from './taalpoorten.mjs';
import { toetsLicenties } from './licentiepoort.mjs';

const argv = process.argv.slice(2);
const vlag = (n, d = null) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : (argv[i + 1]?.startsWith('--') ? true : argv[i + 1] ?? true);
};
const heeft = (n) => argv.includes(`--${n}`);

/* De vier voorbeelden voor directiebeoordeling. Elk adres is een BESTAAND,
   openbaar adres: een verzonnen adres levert een leeg rapport op en bewijst
   dus niets over de keten. De aanvrager is synthetisch. */
export const VOORBEELDEN = [
  {
    bestand: '1-gebiedsrapportage-arnhem',
    aanvraag: { vastgoedtype: 'gebied', gemeente: 'Arnhem', synthetisch: true },
  },
  {
    bestand: '2-bedrijfspand-utrechtseweg-310-arnhem',
    aanvraag: { vastgoedtype: 'bedrijfspand', straat: 'Utrechtseweg', huisnummer: 310, plaats: 'Arnhem', synthetisch: true },
  },
  /* Voorbeeld 3 en 4 delen MET OPZET hetzelfde adres. Het is een pand met 30
     verblijfsobjecten, en dat laat in één oogopslag zien wat de
     toeschrijvingsregel doet: als rapportage over één appartement weigert de
     dakmodule, als rapportage over het complex rekent zij het dak toe aan het
     hele gebouw. Zelfde data, andere vraag, ander antwoord. */
  {
    bestand: '3-individueel-appartement-nijmegen',
    aanvraag: { vastgoedtype: 'appartement', straat: 'Van Beethovenstraat', huisnummer: '4A-20', postcode: '6521EN', plaats: 'Nijmegen', synthetisch: true },
  },
  {
    bestand: '4-appartementencomplex-nijmegen',
    aanvraag: { vastgoedtype: 'complex', straat: 'Van Beethovenstraat', huisnummer: '4A-20', postcode: '6521EN', plaats: 'Nijmegen', synthetisch: true },
  },
];

/** De tekst van een gerenderd document, zonder stijl en zonder markup. */
function platteTekstUit(html) {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ');
}

/**
 * Een bestandsnaam die niet uit zijn map kan ontsnappen.
 * `--naam "../../ontsnapt"` schreef buiten de doelmap; zodra de naam uit een
 * aanvraag komt is dat een willekeurige bestandsschrijving.
 */
export function veiligeNaam(n) {
  const schoon = String(n || 'rapport')
    .replace(/[^\w.-]+/g, '-')
    .replace(/\.{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 120);
  return schoon || 'rapport';
}

async function een(aanvraag, bestandRuw, map, opties) {
  const bestand = veiligeNaam(bestandRuw);
  const zonder = String(vlag('zonder', '') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const { rapport, feiten, bewaarMomentopname } = await maakRapport(aanvraag, {
    uit: zonder, momentopnameMap: join(map, 'momentopnamen'),
  });

  /* TWEE PASSEN. Eerst laat de browser de werkelijke hoogte van elke sectie
     meten, daarna pakt de opmaak met die getallen. Zonder browser valt hij
     terug op de schatting — met een PDF-poort die alsnog meldt als dat misgaat. */
  let gemeten = null;
  if (!opties.geenPdf) {
    try { gemeten = await meetSectiehoogtes(meetHtml(rapport)); }
    catch (e) { process.stderr.write(`(meting mislukt, schatting gebruikt: ${e.message}) `); }
  }

  bewaarMomentopname(gemeten);
  const { html, bladen } = renderHtml(rapport, { metTelling: true, gemeten });
  mkdirSync(map, { recursive: true });
  const htmlPad = join(map, `${bestand}.html`);
  writeFileSync(htmlPad, html);
  writeFileSync(join(map, `${bestand}.json`), JSON.stringify(rapport, null, 2));

  /* De taalpoort toetst nu OOK de tekst die alleen in de renderer bestaat:
     de inleiding, de verantwoordingsbladen en de drie grenzen. Die ontbraken,
     en een mutatie die daar een verkoopzin neerzette bleef groen. */
  const t = toets(rapport, [platteTekstUit(html)]);
  const lic = toetsLicenties(rapport, html);

  const r = {
    bestand, type: aanvraag.vastgoedtype, status: rapport.status,
    licentiepoort: lic.ok ? `PASS (${lic.bronnen.length} bronnen)` : `FAIL — ${lic.bevindingen.length} bevinding(en)`,
    licentiebevindingen: lic.bevindingen,
    dataversie: rapport.dataversie,
    modules: (rapport.modules || []).map((m) => `${m.sleutel}=${m.status}`),
    taalpoorten: t.ok ? `PASS (${t.getoetst} tekstdelen)` : `FAIL — ${t.bevindingen.map((b) => b.code).join(', ')}`,
    bevindingen: t.bevindingen,
    html: htmlPad, feiten,
  };

  if (!opties.geenPdf) {
    const pdfPad = join(map, `${bestand}.pdf`);
    const { meting, bevindingen } = await naarPdf(resolve(htmlPad), resolve(pdfPad), { verwachteBladen: bladen });
    r.pdf = pdfPad;
    r.pdfmeting = meting;
    r.pdfbevindingen = bevindingen;
    r.bladen = bladen;
  }
  return r;
}

async function hoofd() {
  const map = resolve(String(vlag('map', join(WORTEL, 'uitvoer', 'rapporten'))));
  const opties = { geenPdf: heeft('geen-pdf') };

  if (!opties.geenPdf && !vindBrowser()) {
    console.error('Geen browser gevonden voor de PDF-stap. Draai met --geen-pdf of zet CHROME_PAD.');
    process.exit(2);
  }

  if (heeft('uit')) {
    const { rapport, gemeten } = uitMomentopname(resolve(String(vlag('uit'))));
    const html = renderHtml(rapport, { gemeten });
    mkdirSync(map, { recursive: true });
    const p = join(map, `herbouw-${rapport.dataversie}.html`);
    writeFileSync(p, html);
    console.log(`herbouwd uit momentopname · dataversie ${rapport.dataversie} · ${p}`);
    return;
  }

  const taken = heeft('voorbeelden')
    ? VOORBEELDEN
    : [{
        bestand: String(vlag('naam', 'rapport')),
        aanvraag: {
          vastgoedtype: String(vlag('type', 'bedrijfspand')),
          gemeente: vlag('gemeente') || undefined,
          plaats: vlag('plaats') || undefined,
          straat: vlag('straat') || undefined,
          huisnummer: vlag('huisnummer') || undefined,
          postcode: vlag('postcode') || undefined,
          synthetisch: heeft('synthetisch'),
          ...(vlag('adres') ? ontleedAdres(String(vlag('adres'))) : {}),
        },
      }];

  const uitslagen = [];
  for (const t of taken) {
    process.stderr.write(`· ${t.bestand} … `);
    try {
      const r = await een(t.aanvraag, t.bestand, map, opties);
      uitslagen.push(r);
      process.stderr.write(`${r.status} · ${r.taalpoorten}${r.pdf ? ` · PDF ${(r.pdfmeting.bytes / 1024).toFixed(0)} kB, ${r.pdfmeting.paginas} pagina's` : ''}\n`);
    } catch (e) {
      uitslagen.push({ bestand: t.bestand, status: 'FOUT', fout: String(e.message) });
      process.stderr.write(`FOUT — ${e.message}\n`);
    }
  }

  console.log('');
  console.log('RAPPORT-ENGINE — UITSLAG');
  for (const u of uitslagen) {
    console.log(`\n### ${u.bestand}`);
    console.log(`  status      ${u.status}${u.fout ? ` — ${u.fout}` : ''}`);
    if (u.dataversie) console.log(`  dataversie  ${u.dataversie}`);
    if (u.modules) console.log(`  modules     ${u.modules.join('  ')}`);
    if (u.taalpoorten) console.log(`  taalpoorten ${u.taalpoorten}`);
    if (u.licentiepoort) console.log(`  licenties   ${u.licentiepoort}`);
    for (const b of u.licentiebevindingen || []) console.log(`              ${b.code} ${b.bron}: ${b.waarom}`);
    for (const b of u.bevindingen || []) console.log(`              ${b.code} in ${b.pad}: …${b.fragment}…`);
    if (u.pdfmeting) {
      const m = u.pdfmeting;
      console.log(`  pdf         ${m.paginas} pagina's · ${m.mediabox ? `${m.mediabox.breedte.toFixed(1)}×${m.mediabox.hoogte.toFixed(1)} pt` : 'geen mediabox'} · fonts ${m.fontTypes.join(', ') || 'geen'}`);
      console.log(`  pdfkeuring  ${u.pdfbevindingen.length === 0 ? 'PASS' : 'FAIL'}`);
      for (const b of u.pdfbevindingen) console.log(`              · ${b}`);
    }
  }
  const stuk = uitslagen.filter((u) => u.status === 'FOUT' || (u.bevindingen || []).length || (u.pdfbevindingen || []).length || (u.licentiebevindingen || []).length);
  console.log(`\nEINDOORDEEL = ${stuk.length === 0 ? 'PASS' : `FAIL (${stuk.length} van ${uitslagen.length})`}`);
  process.exit(stuk.length === 0 ? 0 : 1);
}

/**
 * "Utrechtseweg 310 Arnhem" → {straat, huisnummer, plaats}
 *
 * TWEE GEMETEN FOUTEN IN DE VORIGE VERSIE, beide met echte adressen gevonden:
 *
 * 1. De toevoeging werd uit de CIJFERS van het huisnummer gehaald:
 *    `"170".match(/\d+(.+)$/)` geeft toevoeging `"0"`. Elk meercijferig
 *    huisnummer kreeg zo een verzonnen toevoeging, die vervolgens meeging in
 *    de zoekvraag naar de geocoder ("Esdoorn 118 8 Naaldwijk") en dus bepaalde
 *    wélke treffer bovenaan kwam. Een toevoeging is een LETTER of staat achter
 *    een streep; cijfers binnen het huisnummer zijn het huisnummer.
 *
 * 2. De straatnaam werd LUI gematcht. Bij "Plein 1944 12 Nijmegen" leverde dat
 *    straat "Plein", huisnummer 1944 en plaats "12 Nijmegen" — en daarmee een
 *    rapport over een ander gebouw. Gulzig matchen lost dat op: de regex neemt
 *    zoveel mogelijk voor de straatnaam en laat het LAATSTE getal het
 *    huisnummer zijn. Dat is ook juist voor "Utrechtseweg 310 Arnhem", want
 *    daar valt niets meer te nemen.
 */
export function ontleedAdres(s) {
  let rest = String(s).trim();
  if (!rest) return {};

  /* Stap 1 — de postcode eruit. Doe je dat niet eerst, dan leest de
     huisnummerregex de vier cijfers van de postcode als huisnummer:
     "Teststraat 12, 1234AB Amsterdam" werd straat "Teststraat 12," met
     huisnummer 1234. */
  let postcode;
  rest = rest.replace(/\b(\d{4})\s?([A-Za-z]{2})\b/, (heel, cijfers, letters) => {
    postcode = `${cijfers}${letters.toUpperCase()}`;
    return ' ';
  }).replace(/\s*,\s*/g, ' ').replace(/\s+/g, ' ').trim();

  /* Stap 2 — GULZIG naar de straatnaam, zodat het LAATSTE getal het
     huisnummer wordt. Lui matchen gaf bij "Plein 1944 12 Nijmegen" straat
     "Plein" en huisnummer 1944, en dus een rapport over een ander gebouw.

     De huisletter zit VAST aan het nummer en mag niet gevolgd worden door nog
     een letter — anders eet hij de eerste letter van de plaatsnaam
     ("Arnhem" → toevoeging "A", plaats "rnhem"). */
  const g = rest.match(/^(.+)\s+(\d+)([A-Za-z](?![A-Za-z]))?(?:\s*[-/]\s*([A-Za-z0-9]+))?(?:\s+(.*))?$/);
  if (!g) return { plaats: rest || undefined, postcode };

  const toevoeging = [g[3] || '', g[4] || ''].filter(Boolean).join('-') || undefined;
  return {
    straat: g[1].trim(),
    huisnummer: g[2],
    toevoeging,
    postcode,
    plaats: g[5]?.trim() || undefined,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  hoofd().catch((e) => { console.error(e); process.exit(1); });
}
