#!/usr/bin/env node
/* ============================================================================
   REPORT ENGINE — OPDRACHTREGEL
   ----------------------------------------------------------------------------
   node scripts/rapport/cli.mjs --type bedrijfspand --adres "Utrechtseweg 310 Arnhem"
   node scripts/rapport/cli.mjs --type gebied --gemeente Arnhem
   node scripts/rapport/cli.mjs --voorbeelden            # de vier directierapporten
   node scripts/rapport/cli.mjs --uit <momentopname.json>  # herbouw, zonder netwerk

   Vlaggen: --map <uit>  --geen-pdf  --zonder <module,module>  --synthetisch
            --intentie <sleutel>  --kwalificatie '{"netbeperking":true}'
   ========================================================================== */
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { maakRapport, uitMomentopname, WORTEL } from './engine.mjs';
import { renderHtml, meetHtml, heeftBijlage } from './render.mjs';
import { meetSectiehoogtes } from './meet.mjs';
import { naarPdf, vindBrowser } from './pdf.mjs';
import { toets } from './taalpoorten.mjs';
import { toetsLicenties } from './licentiepoort.mjs';
import { toetsLek } from './financieel/lekpoort.mjs';

const argv = process.argv.slice(2);
const vlag = (n, d = null) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : (argv[i + 1]?.startsWith('--') ? true : argv[i + 1] ?? true);
};
const heeft = (n) => argv.includes(`--${n}`);

/* De vier voorbeelden voor directiebeoordeling. Elk adres is een BESTAAND,
   openbaar adres: een verzonnen adres levert een leeg rapport op en bewijst
   dus niets over de keten. De aanvrager is synthetisch. */
/* ============================================================================
   DE VOORBEELDENSET
   ----------------------------------------------------------------------------
   Veertien rapportages die samen de BREEDTE van de motor laten zien: tien van
   de dertien vastgoedtypen, acht van de negen rollen, beide uitkomsten van de
   toeschrijvingsregel, en een weigering.

   ELK ADRES IS GEMETEN. Geen van deze adressen is bedacht; alle zeven
   adresvoorbeelden zijn opgezocht in de BAG en het GEBRUIKSDOEL dat daar staat
   bepaalt welk vastgoedtype erbij hoort. Een kantoorpand dat wij 'supermarkt'
   noemen omdat die rij nog leeg was, is een verzinsel in een document dat
   bedoeld is om de kwaliteit te beoordelen.

   DRIE TYPEN ONTBREKEN daarom: `industrie`, `logistiek` en `supermarkt`. Voor
   die drie is in deze ronde geen adres gevonden waarvan de BAG een
   industriefunctie of winkelfunctie-met-supermarkt meldt. De typen WERKEN —
   zij doorlopen dezelfde modules als de andere pandtypen — maar er is geen
   voorbeeld van, en dat is iets anders dan een voorbeeld dat niet klopt.

   `synthetisch: true` zet het stempel op het document dat het een voorbeeld is
   en niet aan een klant is uitgebracht. ============================================================================ */
export const VOORBEELDEN = [
  /* ---- gebied en portefeuille: geen adres, wel een gemeente ---- */
  {
    bestand: '01-gebiedsrapportage-arnhem',
    aanvraag: { vastgoedtype: 'gebied', gemeente: 'Arnhem', rol: 'gemeente', synthetisch: true },
  },
  {
    bestand: '02-bedrijventerrein-arnhem',
    aanvraag: { vastgoedtype: 'bedrijventerrein', gemeente: 'Arnhem', rol: 'parkmanager', synthetisch: true },
  },
  {
    /* ZONDER objectlijst — met opzet. Een corporatierapportage zonder bezit
       is een gemeenterapportage met een andere omslag, en de motor hoort dat
       te weigeren in plaats van tien bladen te vullen. */
    bestand: '03-corporatiebezit-nijmegen-WEIGERT-zonder-objectlijst',
    aanvraag: { vastgoedtype: 'corporatiebezit', gemeente: 'Nijmegen', rol: 'corporatie', synthetisch: true },
  },
  {
    /* MET objectlijst. De 124 regels in dat bestand zijn VERZONNEN en staan op
       straatnamen die in Rotterdam niet bestaan — anders zou 'Proefstraat 188,
       4.135 m² dak' te lezen zijn als een meting aan een bestaand pand. Er
       zitten met opzet een dubbele regel en twee onbruikbare regels in, zodat
       het blad 'Wat wij van uw bestand hebben gemaakt' iets te melden heeft. */
    bestand: '04-portefeuille-rotterdam-MET-objectlijst',
    aanvraag: {
      vastgoedtype: 'portefeuille', gemeente: 'Rotterdam', rol: 'ontwikkelaar', synthetisch: true,
      portefeuille_csv: readFileSync(join(WORTEL, 'data/voorbeeld/portefeuille-voorbeeld.csv'), 'utf8'),
      portefeuille_naam: 'portefeuille-voorbeeld.csv',
    },
  },

  /* ---- kantoor: één pand, en hetzelfde type in een andere rol ---- */
  {
    /* BAG: kantoorfunctie, 1 verblijfsobject. Het dak is van dit pand. */
    bestand: '05-kantoorpand-utrechtseweg-310-arnhem',
    aanvraag: { vastgoedtype: 'kantoorpand', straat: 'Utrechtseweg', huisnummer: 310, plaats: 'Arnhem', rol: 'eigenaar', synthetisch: true },
  },
  {
    /* BAG: kantoorfunctie, 1 verblijfsobject. Zelfde type, andere rol: een
       beheerder beslist niet over het dak en krijgt andere vervolgstappen. */
    bestand: '06-kantoorpand-westblaak-180-rotterdam-beheerder',
    aanvraag: { vastgoedtype: 'kantoorpand', straat: 'Westblaak', huisnummer: 180, plaats: 'Rotterdam', rol: 'beheerder', synthetisch: true },
  },
  {
    /* BAG: kantoorfunctie, 14 verblijfsobjecten — een verzamelgebouw. */
    bestand: '07-kantoorpand-vijzelstraat-68-amsterdam',
    aanvraag: { vastgoedtype: 'kantoorpand', straat: 'Vijzelstraat', huisnummer: 68, plaats: 'Amsterdam', rol: 'ondernemer', synthetisch: true },
  },

  /* ---- de toeschrijvingsregel: zelfde adres, andere vraag, ander antwoord ----
     Van Beethovenstraat 4A-20 is één pand met 30 verblijfsobjecten. Als
     rapportage over één appartement WEIGERT de dakmodule; als rapportage over
     het complex rekent zij het dak toe aan het hele gebouw. Dit paar is het
     bewijs van acceptatiecriterium A1.7 in documentvorm. */
  {
    bestand: '08-individueel-appartement-nijmegen-WEIGERT-dak',
    aanvraag: { vastgoedtype: 'appartement', straat: 'Van Beethovenstraat', huisnummer: '4A-20', postcode: '6521EN', plaats: 'Nijmegen', rol: 'bewoner', synthetisch: true },
  },
  {
    bestand: '09-appartementencomplex-nijmegen',
    aanvraag: { vastgoedtype: 'complex', straat: 'Van Beethovenstraat', huisnummer: '4A-20', postcode: '6521EN', plaats: 'Nijmegen', rol: 'vve_bestuurder', synthetisch: true },
  },
  {
    /* BAG: woonfunctie, 4 verblijfsobjecten. Een kleiner pand, dezelfde regel —
       de weigering hangt niet aan een grens van dertig. */
    bestand: '10-appartement-havenstraat-1-hilversum-WEIGERT-dak',
    aanvraag: { vastgoedtype: 'appartement', straat: 'Havenstraat', huisnummer: 1, plaats: 'Hilversum', rol: 'bewoner', synthetisch: true },
  },
  {
    bestand: '11-vve-van-beethovenstraat-nijmegen',
    aanvraag: { vastgoedtype: 'vve', straat: 'Van Beethovenstraat', huisnummer: '4A-20', postcode: '6521EN', plaats: 'Nijmegen', rol: 'vve_bestuurder', synthetisch: true },
  },

  /* ---- winkel en bijeenkomst ---- */
  {
    /* BAG: winkelfunctie, 8 verblijfsobjecten — meerdere units onder één dak. */
    bestand: '12-winkelcentrum-nieuwe-binnenweg-100-rotterdam',
    aanvraag: { vastgoedtype: 'winkelcentrum', straat: 'Nieuwe Binnenweg', huisnummer: 100, plaats: 'Rotterdam', rol: 'beheerder', synthetisch: true },
  },
  {
    /* BAG: bijeenkomstfunctie, 1 verblijfsobject. */
    bestand: '13-bedrijfspand-kerkstraat-1-cuijk',
    aanvraag: { vastgoedtype: 'bedrijfspand', straat: 'Kerkstraat', huisnummer: 1, plaats: 'Cuijk', rol: 'ondernemer', synthetisch: true },
  },

  /* ---- de weigering. Een voorbeeldenset die alleen geslaagde rapporten toont,
     verzwijgt de helft van wat de motor doet. ONVOLDOENDE_DATA is een geldige
     einduitkomst en hoort er met evenveel recht in. */
  {
    bestand: '14-WEIGERING-onbekende-gemeente',
    aanvraag: { vastgoedtype: 'bedrijfspand', gemeente: 'Middenmeer-aan-de-Vliet', rol: 'ondernemer', synthetisch: true },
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

  /* DE LEKPOORT DRAAIT VÓÓR HET SCHRIJVEN, en dat is het hele punt.

     De taalpoort en de licentiepoort draaien hieronder NA het wegschrijven, en
     voor die twee is dat onschuldig: zij rapporteren over een document dat
     mag bestaan. Voor een LEKPOORT is die volgorde fataal — zodra een intern
     bedrag op schijf staat, is het lek onomkeerbaar, en een melding achteraf
     verandert daar niets aan.

     De poort bestond al in scripts/rapport/financieel/lekpoort.mjs en werd
     door GEEN ENKELE aanroeper gebruikt; de koptekst van financieel/index.mjs
     beschreef de naad tot op de ankers. Een poort die niemand aanroept, is
     geen poort. Dit is de aansluiting. */
  const json = JSON.stringify(rapport, null, 2);
  const lek = toetsLek({ rapport, html, json, naam: bestand });
  const lekUitslag = (lek.bevindingen || []).length
    ? `FAIL — ${lek.bevindingen.length} bevinding(en)`
    : `PASS (${lek.getoetst?.zones ?? 0} zones)`;
  if ((lek.bevindingen || []).length) {
    /* Niets wegschrijven. Ook de bijlage en de JSON niet: die dragen dezelfde
       rekenopbouw, en een bijlage wordt juist minder vaak gelezen. */
    return {
      bestand, status: 'GEWEIGERD_LEKPOORT',
      lekbevindingen: lek.bevindingen,
      fout: `de lekpoort vond ${lek.bevindingen.length} bevinding(en); er is niets weggeschreven`,
    };
  }
  writeFileSync(htmlPad, html);

  /* DE TECHNISCHE BIJLAGE, als er modules zijn die er een hebben. Een apart
     document en niet een hoofdstuk: §28 vraagt dat hij afzonderlijk
     beschikbaar kan zijn, en een inkoper die alleen de onderbouwing wil,
     hoeft dan niet het hele kernrapport door te sturen. */
  let bijlagePad = null;
  let bijlageBladen = 0;
  if (heeftBijlage(rapport)) {
    /* Een EIGEN meting voor de bijlage: haar sectiesleutels komen in de
       meting van het kernrapport niet voor. */
    let gemetenBijlage = null;
    if (!opties.geenMeting && vindBrowser()) {
      try { gemetenBijlage = await meetSectiehoogtes(meetHtml(rapport, { bijlage: true })); }
      catch { gemetenBijlage = null; }
    }
    const b = renderHtml(rapport, { metTelling: true, gemeten: gemetenBijlage, bijlage: true });
    bijlagePad = join(map, `${bestand}-bijlage.html`);
    bijlageBladen = b.bladen;
    /* NAAD 2: een EIGEN aanroep en niet meeliften op de uitslag van het
       kernrapport. De bijlage draagt juist de rekenopbouw en wordt minder
       vaak gelezen — precies het document waarin een lek lang onopgemerkt
       blijft. */
    const lekBijlage = toetsLek({ rapport, html: b.html, naam: `${bestand}-bijlage` });
    if ((lekBijlage.bevindingen || []).length) {
      return {
        bestand, status: 'GEWEIGERD_LEKPOORT',
        lekbevindingen: lekBijlage.bevindingen,
        fout: `de lekpoort vond ${lekBijlage.bevindingen.length} bevinding(en) in de bijlage`,
      };
    }
    writeFileSync(bijlagePad, b.html);
  }
  writeFileSync(join(map, `${bestand}.json`), json);

  /* De taalpoort toetst nu OOK de tekst die alleen in de renderer bestaat:
     de inleiding, de verantwoordingsbladen en de drie grenzen. Die ontbraken,
     en een mutatie die daar een verkoopzin neerzette bleef groen. */
  const t = toets(rapport, [platteTekstUit(html)]);
  const lic = toetsLicenties(rapport, html);

  const r = {
    bestand, type: aanvraag.vastgoedtype, status: rapport.status,
    licentiepoort: lic.ok ? `PASS (${lic.bronnen.length} bronnen)` : `FAIL — ${lic.bevindingen.length} bevinding(en)`,
    licentiebevindingen: lic.bevindingen,
    lekpoort: lekUitslag,
    lekbevindingen: lek.bevindingen || [],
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

    if (bijlagePad) {
      const bPdf = join(map, `${bestand}-bijlage.pdf`);
      const b = await naarPdf(resolve(bijlagePad), resolve(bPdf), { verwachteBladen: bijlageBladen });
      r.bijlagePdf = bPdf;
      r.bijlagemeting = b.meting;
      /* De bijlage doorloopt DEZELFDE PDF-keuring als het kernrapport. Een
         bijlage die overloopt is net zo kapot; hij wordt alleen minder vaak
         gelezen, en dat is precies waarom een poort hem moet bewaken. */
      r.pdfbevindingen = [...r.pdfbevindingen, ...b.bevindingen.map((x) => `bijlage: ${x}`)];
      r.bijlageBladen = bijlageBladen;
    }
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
          /* De ROL stuurt de toerekening (wie beschikt over het dak) en de
             vervolgstappen. Hij ontbrak hier, en dus kon via de CLI geen
             rapport gemaakt worden zoals de aanvraagpagina het aanlevert —
             twee ingangen naar dezelfde motor met een ander aanbod. */
          rol: vlag('rol') || undefined,
          doelstelling: vlag('doelstelling') || undefined,
          /* De INHOUD van de objectlijst, niet het pad. De engine leest geen
             bestanden op aanwijzing van een aanvraag — zie de toelichting in
             `verzamelFeiten()`. Hier, in een opdracht die de gebruiker zelf
             intypt, is lezen van schijf wél op zijn plaats. */
          portefeuille_csv: vlag('portefeuille')
            ? readFileSync(resolve(String(vlag('portefeuille'))), 'utf8') : undefined,
          portefeuille_naam: vlag('portefeuille') ? basename(String(vlag('portefeuille'))) : undefined,
          gemeente: vlag('gemeente') || undefined,
          plaats: vlag('plaats') || undefined,
          straat: vlag('straat') || undefined,
          huisnummer: vlag('huisnummer') || undefined,
          postcode: vlag('postcode') || undefined,
          synthetisch: heeft('synthetisch'),
          /* ZOEKINTENTIE EN KWALIFICATIE, zoals de aanvraagpagina ze meestuurt.
             Zonder deze twee kon via de CLI geen rapportage worden gemaakt die
             gelijk is aan wat een bezoeker krijgt, en dus ook geen vergelijking
             van hetzelfde pand onder een andere intentie of met andere
             antwoorden. `schoonKwalificatie()` in de engine weigert hier
             evengoed een verboden veld — de CLI is geen achterdeur. */
          intentie: vlag('intentie') || undefined,
          kwalificatie: vlag('kwalificatie')
            ? JSON.parse(String(vlag('kwalificatie')))
            : undefined,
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
    /* De lekpoort hoort naast de andere twee te staan. Een poort die alleen
       bij een treffer iets zegt, is voor een lezer niet te onderscheiden van
       een poort die helemaal niet draait — en dat was deze tot vandaag. */
    if (u.lekpoort) console.log(`  lekpoort    ${u.lekpoort}`);
    for (const b of (u.lekbevindingen || []).slice(0, 5)) {
      console.log(`    ${b.code}  ${b.zone || ''}  ${b.waarom}`);
    }
    for (const b of u.licentiebevindingen || []) console.log(`              ${b.code} ${b.bron}: ${b.waarom}`);
    for (const b of u.bevindingen || []) console.log(`              ${b.code} in ${b.pad}: …${b.fragment}…`);
    if (u.pdfmeting) {
      const m = u.pdfmeting;
      console.log(`  pdf         ${m.paginas} pagina's · ${m.mediabox ? `${m.mediabox.breedte.toFixed(1)}×${m.mediabox.hoogte.toFixed(1)} pt` : 'geen mediabox'} · fonts ${m.fontTypes.join(', ') || 'geen'}`);
      if (u.bijlagemeting) {
        console.log(`  bijlage     ${u.bijlagemeting.paginas} pagina's · ${(u.bijlagemeting.bytes / 1024).toFixed(0)} kB`);
      }
      console.log(`  pdfkeuring  ${u.pdfbevindingen.length === 0 ? 'PASS' : 'FAIL'}`);
      for (const b of u.pdfbevindingen) console.log(`              · ${b}`);
    }
  }
  /* `lekbevindingen` hoort hier ook in — zonder die term drukt de CLI de
     bevindingen af en geeft hij exitcode 0, en dan is het geen poort maar een
     opmerking. De naadbeschrijving in financieel/index.mjs noemt dit
     uitdrukkelijk als de stap die wordt vergeten. */
  const stuk = uitslagen.filter((u) => u.status === 'FOUT' || u.status === 'GEWEIGERD_LEKPOORT' || (u.bevindingen || []).length || (u.pdfbevindingen || []).length || (u.licentiebevindingen || []).length || (u.lekbevindingen || []).length);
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
