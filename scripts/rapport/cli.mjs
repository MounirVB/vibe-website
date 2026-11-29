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

async function een(aanvraag, bestand, map, opties) {
  const zonder = String(vlag('zonder', '') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const { rapport, feiten, bewaarMomentopname } = await maakRapport(aanvraag, {
    uit: zonder, momentopnameMap: join(map, 'momentopnamen'),
  });

  const t = toets(rapport);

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

  const r = {
    bestand, type: aanvraag.vastgoedtype, status: rapport.status,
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
    for (const b of u.bevindingen || []) console.log(`              ${b.code} in ${b.pad}: …${b.fragment}…`);
    if (u.pdfmeting) {
      const m = u.pdfmeting;
      console.log(`  pdf         ${m.paginas} pagina's · ${m.mediabox ? `${m.mediabox.breedte.toFixed(1)}×${m.mediabox.hoogte.toFixed(1)} pt` : 'geen mediabox'} · fonts ${m.fontTypes.join(', ') || 'geen'}`);
      console.log(`  pdfkeuring  ${u.pdfbevindingen.length === 0 ? 'PASS' : 'FAIL'}`);
      for (const b of u.pdfbevindingen) console.log(`              · ${b}`);
    }
  }
  const stuk = uitslagen.filter((u) => u.status === 'FOUT' || (u.bevindingen || []).length || (u.pdfbevindingen || []).length);
  console.log(`\nEINDOORDEEL = ${stuk.length === 0 ? 'PASS' : `FAIL (${stuk.length} van ${uitslagen.length})`}`);
  process.exit(stuk.length === 0 ? 0 : 1);
}

/** "Utrechtseweg 310 Arnhem" → {straat, huisnummer, plaats} */
export function ontleedAdres(s) {
  const m = String(s).match(/^(.+?)\s+(\d+[a-zA-Z]?(?:-\d+)?)\s*,?\s*(?:(\d{4}\s?[A-Za-z]{2})\s*)?(.*)$/);
  if (!m) return { plaats: s };
  return {
    straat: m[1].trim(),
    huisnummer: m[2].replace(/\D.*$/, ''),
    toevoeging: (m[2].match(/\d+(.+)$/) || [])[1] || undefined,
    postcode: m[3] ? m[3].replace(/\s/g, '') : undefined,
    plaats: m[4]?.trim() || undefined,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  hoofd().catch((e) => { console.error(e); process.exit(1); });
}
