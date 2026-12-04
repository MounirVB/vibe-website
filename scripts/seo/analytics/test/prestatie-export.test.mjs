/* ============================================================================
   POORT — EEN PRESTATIE-EXPORT WORDT NOOIT GERADEN
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETSEN BESTAAN.

   `scripts/seo/analytics/prestatie-export.mjs` zet verkeersgetallen onder een
   landingspagina, en op die cijfers wordt besloten welke pagina's aandacht
   krijgen. Eén verkeerd gelezen kolom betekent dus niet "een foutje in een
   rapport" maar beleid op de verkeerde pagina — en niemand merkt het, want een
   verkeerd gelezen kolom levert gewoon getallen op.

   DE VIER DINGEN DIE HIER ONVERANDERLIJK MOETEN BLIJVEN:

     1. EEN ONBEKENDE KOPREGEL WORDT GEWEIGERD, met de gevonden kopregel in de
        uitkomst. Zonder die kopregel moet degene die de export maakte zelf
        gaan zoeken wat er mis was; mét die kopregel ziet hij het in één blik.
     2. EEN AFGEKAPTE EXPORT DRAAGT `afgekapt: true` en het label ONDERGRENS.
        Dit is de les uit `gsc-import.mjs`: het rapportcijfer was 7.728 en een
        export levert er 1.000 per reden. Wie die twee door elkaar haalt,
        denkt dat hij 13 procent van het probleem ziet en denkt dat het alles
        is.
     3. EEN ONTBREKENDE KOLOM WORDT null EN NOOIT 0. Een GA4-export heeft geen
        vertoningenkolom; een nul daar zou betekenen "deze pagina heeft geen
        vertoningen", en dat is een uitspraak die geen export doet.
     4. ER WORDT GEEN TWEEDE CSV-ONTLEDER GEBOUWD. De leesfuncties komen uit
        `../gsc-import.mjs`; deze toets houdt dat vast, want een tweede
        ontleder loopt op een dag uit elkaar met de eerste.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import {
  leesPrestatieExport, voegExportsSamen, duidKopregel, kiesProfiel,
  PROFIELEN, KOLOMNAMEN, GA4_AFKAPGRENS, GA4_AFKAPGRENS_REDEN, GSC_AFKAPGRENS,
  splitsAanloop, BEKENDE_NIET_PAGINAS, MATEN,
} from '../prestatie-export.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const ANALYTICS = join(HIER, '..');

/* Een eigen wegwerpmap per toets. Geen gedeelde map: twee toetsen die
   hetzelfde bestand schrijven, zijn twee toetsen die elkaar kunnen laten
   falen op iets dat niets met hun eigen bewering te maken heeft. */
function metMap(fn) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-int05-export-'));
  try { return fn(map); } finally { rmSync(map, { recursive: true, force: true }); }
}
const schrijf = (map, naam, inhoud) => {
  const pad = join(map, naam);
  writeFileSync(pad, inhoud);
  return pad;
};

describe('de kopregel bepaalt alles, en een onbekende kopregel wordt geweigerd', () => {
  test('een onbekende kopregel wordt geweigerd MET de gevonden kopregel erbij', () => {
    metMap((map) => {
      const pad = schrijf(map, 'onbekend.csv', 'Mijn eigen kolom;Nog een kolom\nwat;dan ook\n');
      const u = leesPrestatieExport(pad);

      assert.equal(u.ok, false,
        'Een kopregel die deze lezer niet kent, MOET worden geweigerd. Staat hier true, dan is er '
        + 'een profiel dat te ruim matcht en worden er cijfers onder een verkeerde kolom gezet.');
      assert.equal(u.onbekende_kop, true,
        'De weigering moet zich als ONBEKENDE KOP melden, zodat de CLI de lijst herkende '
        + 'kolomnamen kan afdrukken in plaats van alleen "geweigerd".');
      assert.equal(u.kopregel, 'Mijn eigen kolom;Nog een kolom',
        'De GEVONDEN kopregel moet letterlijk in de uitkomst staan. Doen: zet hem in `kopregel`, '
        + 'want zonder die regel moet de lezer zelf in het bestand gaan kijken wat er mis was.');
      assert.ok(u.herkende_kolomnamen,
        'De weigering moet de herkende kolomnamen meegeven. Doen: neem KOLOMNAMEN op in de '
        + 'uitkomst, zodat degene die de export maakte ziet welke naam hij wel kan gebruiken.');
    });
  });

  test('het tabblad Zoekopdrachten wordt HERKEND en als onbruikbaar geweigerd', () => {
    metMap((map) => {
      const pad = schrijf(map, 'queries.csv', 'Zoekopdracht,Klikken,Vertoningen\nnetcongestie oplossen,12,340\n');
      const u = leesPrestatieExport(pad);

      assert.equal(u.ok, false,
        'Een zoektermexport draagt geen landingspagina en mag dus geen pagina-attributie opleveren.');
      assert.equal(u.profiel, 'gsc-prestaties-zoekopdrachten',
        'Hij hoort HERKEND te worden en niet als onbekende kop te eindigen. Het verschil is de hulp '
        + 'die de lezer krijgt: "verkeerd tabblad" in plaats van "onbekende kolommen". Doen: houd '
        + 'het profiel gsc-prestaties-zoekopdrachten vooraan in PROFIELEN.');
      assert.match(u.weigering, /tabblad/i,
        'De weigering moet zeggen WELK tabblad hij nodig heeft.');
    });
  });

  test('een ZIP wordt geweigerd met de uitpakinstructie, en niet als onleesbare CSV', () => {
    metMap((map) => {
      const pad = join(map, 'prestaties.zip');
      /* De eerste twee bytes van elk ZIP-bestand: 'PK'. Meer is niet nodig —
         de lezer kijkt naar die twee bytes, precies zoals gsc-import.mjs. */
      writeFileSync(pad, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00]));
      const u = leesPrestatieExport(pad);

      assert.equal(u.ok, false);
      assert.match(u.weigering, /ZIP/,
        'Een ZIP moet als ZIP worden benoemd. Doen: laat de bytetest staan; zonder die test leest '
        + 'de ontleder binaire rommel en weigert hij met een reden die de lezer niets zegt.');
      assert.match(u.weigering, /Pages\.csv|Pagina/,
        'De weigering moet zeggen welk bestand uit de ZIP nodig is.');
    });
  });

  test('een bestand dat niet bestaat levert een weigering en geen uitzondering', () => {
    const u = leesPrestatieExport(join(tmpdir(), 'bestaat-echt-niet-int05.csv'));
    assert.equal(u.ok, false,
      'Doen: weiger met een reden. Een throw hier zou de CLI met een stacktrace laten eindigen, en '
      + 'dan is de reden dat een pad verkeerd is niet meer te zien.');
    assert.match(u.weigering, /bestaat niet/);
  });
});

describe('de Search Console-prestatie-export', () => {
  test('de Nederlandse interface met puntkomma en 1.284 wordt goed gelezen', () => {
    metMap((map) => {
      const pad = schrijf(map, 'gsc-nl.csv',
        "Bovenste pagina's;Klikken;Vertoningen;Gemiddelde CTR;Gemiddelde positie\n"
        + 'https://www.vibeenergy.nl/netcongestie;41;1.284;3,19%;12,4\n');
      const u = leesPrestatieExport(pad);

      assert.equal(u.ok, true, u.weigering || '');
      assert.equal(u.profiel, 'gsc-prestaties-paginas');
      assert.equal(u.bron, 'SEARCH_CONSOLE');
      assert.equal(u.scheiding, ';',
        'Het scheidingsteken wordt GEMETEN op de kopregel en niet aangenomen: Excel met een '
        + 'Nederlandse landinstelling schrijft puntkomma.');
      assert.equal(u.rijen[0].vertoningen, 1284,
        '1.284 is in de Nederlandse interface duizendtweehonderdvierentachtig, niet 1,284. Doen: '
        + 'gebruik geheelGetal() uit gsc-import.mjs; die haalt alle punten en komma\'s weg.');
      assert.equal(u.rijen[0].ctr, 0.0319,
        '3,19% hoort 0,0319 te worden. Doen: gebruik kommaGetal() uit gsc-import.mjs.');
      assert.equal(u.rijen[0].positie, 12.4);
    });
  });

  test('een ontbrekende kolom levert null en NOOIT 0', () => {
    metMap((map) => {
      const pad = schrijf(map, 'gsc-zonder-positie.csv',
        'Page,Clicks,Impressions\nhttps://www.vibeenergy.nl/subsidies,7,463\n');
      const u = leesPrestatieExport(pad);

      assert.equal(u.ok, true, u.weigering || '');
      assert.equal(u.rijen[0].positie, null,
        'Er is geen positiekolom, dus de positie is NIET GEMETEN. Doen: houd null aan. Een 0 zou '
        + 'in het rapport lezen als "positie 0", en dat bestaat niet.');
      assert.equal(u.rijen[0].sessies, null,
        'Een Search Console-export draagt geen sessies. Doen: null. Een 0 zou lezen als '
        + '"nul sessies", en dat is een uitspraak die deze export niet doet.');
      assert.equal(u.rijen[0].klikken, 7, 'de kolom die er WEL is, moet gewoon gelezen worden');
    });
  });

  test('een export op de afkapgrens draagt afgekapt: true en het label ONDERGRENS', () => {
    metMap((map) => {
      let csv = 'Page,Clicks,Impressions\n';
      for (let i = 0; i < GSC_AFKAPGRENS; i += 1) csv += `https://www.vibeenergy.nl/p${i},1,${i + 1}\n`;
      const pad = schrijf(map, 'gsc-afgekapt.csv', csv);
      const u = leesPrestatieExport(pad);

      assert.equal(u.ok, true, u.weigering || '');
      assert.equal(u.aantal_paginas, GSC_AFKAPGRENS);
      assert.equal(u.afgekapt, true,
        `Een export met precies ${GSC_AFKAPGRENS} rijen raakt de afkapgrens, dus er zijn pagina's `
        + 'die er NIET in staan. Doen: zet afgekapt op true zodra het aantal de grens raakt.');
      assert.equal(u.telling_label, 'ONDERGRENS',
        'Het label hoort ONDERGRENS te zijn. Dit is de val uit gsc-import.mjs: wie een afgekapte '
        + 'telling als totaal leest, denkt dat hij het probleem in kaart heeft.');
      assert.match(u.reden_label, /afkapgrens/,
        'De reden moet de afkapgrens NOEMEN, zodat de lezer weet waarom het label ONDERGRENS is.');
    });
  });

  test('ook MET een gezaghebbend totaal blijft een export op de grens afgekapt', () => {
    metMap((map) => {
      let csv = 'Page,Clicks,Impressions\n';
      for (let i = 0; i < GSC_AFKAPGRENS; i += 1) csv += `https://www.vibeenergy.nl/p${i},1,1\n`;
      const pad = schrijf(map, 'gsc-grens.csv', csv);
      const u = leesPrestatieExport(pad, { totaal: GSC_AFKAPGRENS });

      assert.equal(u.afgekapt, true,
        'Zodra het aantal de grens RAAKT, is de export afgekapt — ook als het meegegeven totaal '
        + 'gelijk is. Doen: laat raaktGrens zwaarder wegen dan het totaal. Een totaal dat precies '
        + 'op de grens ligt, is bijna altijd ook door de interface afgekapt.');
    });
  });

  test('alleen een totaal dat ONDER de grens ligt en klopt, geeft VOLLEDIG', () => {
    metMap((map) => {
      const pad = schrijf(map, 'gsc-klein.csv',
        'Page,Clicks,Impressions\n'
        + 'https://www.vibeenergy.nl/a,1,10\nhttps://www.vibeenergy.nl/b,2,20\n');
      const u = leesPrestatieExport(pad, { totaal: 2 });

      assert.equal(u.afgekapt, false);
      assert.equal(u.telling_label, 'VOLLEDIG',
        'Twee rijen en een gezaghebbend totaal van twee: dan is de export volledig. Doen: eis '
        + 'gelijkheid tussen rijen en totaal, niet alleen "een totaal is meegegeven".');
      assert.equal(u.dekking_procent, 100);
    });
  });

  test('een export met ALLEEN pagina en vertoningen wordt aanvaard, niet als onbekend geweigerd', () => {
    metMap((map) => {
      const pad = schrijf(map, 'alleen-vertoningen.csv',
        "Bovenste pagina's;Vertoningen\nhttps://www.vibeenergy.nl/a;120\n");
      const u = leesPrestatieExport(pad);

      assert.equal(u.ok, true,
        'In het tabblad Pagina\'s kiest de eigenaar zelf welke maten meegaan; alleen vertoningen is '
        + 'een geldige keuze. Doen: houd minstens_een_van leeg voor gsc-prestaties-paginas. Een '
        + 'extra eis daar leverde een weigering met de ONWARE reden "onbekende kopregel" op een '
        + 'kopregel die volkomen herkenbaar was.');
      assert.equal(u.rijen[0].vertoningen, 120);
      assert.equal(u.rijen[0].klikken, null, 'geen klikkenkolom betekent null, nooit 0');
    });
  });

  test('zonder gezaghebbend totaal is elke telling een ONDERGRENS', () => {
    metMap((map) => {
      const pad = schrijf(map, 'gsc-zonder-totaal.csv',
        'Page,Clicks,Impressions\nhttps://www.vibeenergy.nl/a,1,10\n');
      const u = leesPrestatieExport(pad);

      assert.equal(u.afgekapt, true);
      assert.equal(u.gezaghebbend_totaal, null);
      assert.match(u.reden_label, /geen gezaghebbend totaal/,
        'De reden moet zeggen DAT er geen totaal is. Doen: neem die zin op; anders leest ONDERGRENS '
        + 'als een technisch detail in plaats van als een ontbrekend getal dat de eigenaar kan leveren.');
    });
  });
});

describe('de GA4-export', () => {
  test('de aanloopregels met # worden overgeslagen en WEL bewaard', () => {
    metMap((map) => {
      const pad = schrijf(map, 'ga4.csv',
        '# ----------\n# Start date: 20261001\n# End date: 20261031\n\n'
        + 'Landing page,Session default channel group,Sessions,Total users,Key events\n'
        + '/netcongestie,Organic Search,318,274,9\n');
      const u = leesPrestatieExport(pad);

      assert.equal(u.ok, true, u.weigering || '');
      assert.equal(u.profiel, 'ga4-landingspaginas');
      assert.equal(u.bron, 'GA4');
      assert.ok(u.aanloop.some((a) => a.includes('Start date')),
        'De aanloopregels dragen de PERIODE van de export, en zonder periode is een verkeersgetal '
        + 'niet te plaatsen. Doen: bewaar ze in `aanloop` in plaats van ze weg te gooien.');
      assert.equal(u.rijen[0].sessies, 318);
      /* DE KANAALGROEP HOORT MEE, en deze eis is SCHERPER geworden. Hier stond
         `u.rijen[0].kanaal === 'Organic Search'`: de naam van de EERSTE rij op
         paginaniveau. Dat is een halve waarheid zodra een pagina meerdere
         kanalen heeft, en het was precies de vorm waarin het kanaal verderop
         werd weggegooid. Wat er nu staat is de volledige uitsplitsing. */
      assert.deepEqual(u.rijen[0].kanaalnamen, ['Organic Search'],
        'De kanaalgroep hoort mee: §54 vraagt naar ORGANISCHE acquisitie, niet naar alle sessies.');
      assert.equal(u.rijen[0].per_kanaalklasse.ORGANISCH.sessies, 318,
        'Doen: houd de maten per kanaalklasse apart, zodat organisch verkeer te scheiden is zonder '
        + 'de naam van één rij voor de hele pagina te laten gelden.');
      assert.equal(u.rijen[0].kanaal, undefined,
        'Doen: zet GEEN rijveld op paginaniveau. Een pagina met drie kanalen zou dan één kanaal '
        + 'lijken te hebben.');
      assert.equal(u.rijen[0].vertoningen, null,
        'Een GA4-export draagt geen vertoningen. Doen: null, nooit 0.');
    });
  });

  test('een pad zonder host wordt genormaliseerd naar de hoofdhost', () => {
    metMap((map) => {
      const pad = schrijf(map, 'ga4-pad.csv',
        'Landingspagina,Sessies\n/netcongestie,318\n');
      const u = leesPrestatieExport(pad);

      assert.equal(u.ok, true, u.weigering || '');
      assert.equal(u.rijen[0].url, 'https://www.vibeenergy.nl/netcongestie',
        'GA4 exporteert een PAD en Search Console een volledige URL; `herkomst_url` in de opslag is '
        + 'ook een pad. Doen: gebruik normaliseerUrl() uit gsc-import.mjs, zodat alle drie dezelfde '
        + 'sleutel krijgen. Zonder die normalisatie koppelt de samenvoeging niets.');
    });
  });

  test('een totaalrij en (not set) worden HERKEND en niet als fout geteld', () => {
    metMap((map) => {
      const pad = schrijf(map, 'ga4-totaal.csv',
        'Landing page,Sessions\n/netcongestie,318\n(not set),3\nTotals,321\n');
      const u = leesPrestatieExport(pad);

      assert.equal(u.ok, true, u.weigering || '');
      assert.equal(u.aantal_paginas, 1,
        'Alleen /netcongestie is een pagina. Doen: houd BEKENDE_NIET_PAGINAS kort en expliciet.');
      assert.equal(u.overgeslagen.length, 2,
        'De twee herkende niet-paginarijen horen GETELD te worden, niet verzwegen: een lezer die ze '
        + 'niet ziet, mist dat er een dimensie leeg was.');
      assert.equal(u.geweigerd.length, 0,
        'Zij zijn GEEN fout. Doen: scheid "herkend maar geen pagina" van "onleesbaar"; anders kan '
        + 'de derde slotcontrole (meer onleesbaar dan leesbaar) op een nette export afgaan.');
    });
  });

  test('de GA4-afkapgrens is NIET GEMETEN en staat daarom op null', () => {
    assert.equal(GA4_AFKAPGRENS, null,
      'In dit project is geen rijgrens van een GA4-export gemeten. Doen: laat deze constante null. '
      + 'Een geschat getal hier zou in het rapport als een gemeten grens worden gelezen, en dan kan '
      + 'afgekapt: false opduiken op grond van een vergelijking met een verzinsel.');
    assert.match(GA4_AFKAPGRENS_REDEN, /niet gemeten/,
      'De null moet een REDEN bij zich dragen; een null zonder reden leest als een vergeten veld.');
    const ga4 = PROFIELEN.find((p) => p.naam === 'ga4-landingspaginas');
    assert.equal(ga4.afkapgrens, null);
  });

  test('een GA4-export is altijd ONDERGRENS zonder kloppend gezaghebbend totaal', () => {
    metMap((map) => {
      const pad = schrijf(map, 'ga4-twee.csv', 'Landing page,Sessions\n/a,10\n/b,20\n');
      assert.equal(leesPrestatieExport(pad).afgekapt, true,
        'Zonder gemeten rijgrens kan deze lezer niet weten of de export compleet is. Doen: afgekapt '
        + 'blijft true tenzij het totaal klopt.');
      assert.equal(leesPrestatieExport(pad, { totaal: 2 }).afgekapt, false,
        'Mét een kloppend totaal mag hij wel VOLLEDIG heten: dan is er een gezaghebbende bron die '
        + 'zegt dat het er twee zijn.');
    });
  });
});

describe('de slotcontrole op de uitkomst zelf', () => {
  test('meer onleesbare dan leesbare waarden in de paginakolom levert een weigering', () => {
    metMap((map) => {
      /* Een overzichtsblad: de kolom heet "Pagina's" maar bevat TELLINGEN.
         Dit is de val die gsc-import.mjs beschrijft: 7728 werd eerder netjes
         "genormaliseerd" naar https://www.vibeenergy.nl/7728. */
      const pad = schrijf(map, 'overzicht.csv',
        "Pagina's,Vertoningen,Klikken\n7728,10,1\n431,20,2\n17,30,3\nhttps://www.vibeenergy.nl/a,40,4\n");
      const u = leesPrestatieExport(pad);

      assert.equal(u.ok, false,
        'Drie onleesbare tegen één leesbare waarde: dan is dit geen paginakolom. Doen: weiger. Een '
        + 'halve reeks ziet er in een rapport uit als een volledige, en dat is erger dan geen reeks.');
      assert.match(u.weigering, /paginakolom/,
        'De weigering moet zeggen WELKE kolom verkeerd is gelezen, met zijn naam erbij.');
    });
  });

  test('een telling wordt nooit een URL — normaliseerUrl weigert alles zonder http(s) of /', () => {
    metMap((map) => {
      const pad = schrijf(map, 'telling.csv', "Pagina's,Vertoningen,Klikken\n7728,10,1\n");
      const u = leesPrestatieExport(pad);
      assert.equal(u.ok, false,
        'Doen: laat normaliseerUrl() uit gsc-import.mjs het werk doen. Die functie weigert alles wat '
        + 'niet met http(s):// of / begint, precies om deze val te dichten.');
      assert.ok(!JSON.stringify(u).includes('vibeenergy.nl/7728'),
        'Er mag NERGENS een URL https://www.vibeenergy.nl/7728 in de uitkomst staan. Als dat wel zo '
        + 'is, is een telling een URL geworden en staat er een verzonnen pagina in het datacontract.');
    });
  });
});

describe('dubbele rijen per pagina', () => {
  test('maten worden opgeteld; CTR en positie gaan op null met een markering', () => {
    metMap((map) => {
      const pad = schrijf(map, 'per-dag.csv',
        'Page,Date,Clicks,Impressions,Average CTR,Average position\n'
        + 'https://www.vibeenergy.nl/a,2026-10-01,2,100,2%,10\n'
        + 'https://www.vibeenergy.nl/a,2026-10-02,3,900,0,33%,20\n');
      const u = leesPrestatieExport(pad);

      assert.equal(u.ok, true, u.weigering || '');
      assert.equal(u.aantal_paginas, 1);
      assert.equal(u.rijen[0].klikken, 5,
        'Twee dagen van dezelfde pagina horen opgeteld te worden. Doen: tel de MATEN op; weggooien '
        + 'zou het verkeer van alle dagen op één na laten verdwijnen.');
      assert.equal(u.rijen[0].vertoningen, 1000);
      assert.equal(u.rijen[0].ctr, null,
        'Een gemiddelde van gemiddelden is fout zodra de dagen verschillende vertoningsaantallen '
        + 'hebben (100 tegen 900). Doen: zet CTR op null met een markering, in plaats van hem '
        + 'verkeerd te berekenen.');
      assert.equal(u.rijen[0].positie, null);
      assert.match(u.rijen[0].ctr_positie_weggelaten, /gemiddelde van gemiddelden/,
        'De null moet een reden bij zich dragen, anders leest hij als een ontbrekende kolom.');
    });
  });
});

describe('de samenvoeging van meerdere exports', () => {
  test('het maximum per maat, niet de som — twee periodes zijn niet op te tellen', () => {
    metMap((map) => {
      const a = schrijf(map, 'okt.csv', 'Page,Clicks,Impressions\nhttps://www.vibeenergy.nl/a,10,100\n');
      const b = schrijf(map, 'nov.csv', 'Page,Clicks,Impressions\nhttps://www.vibeenergy.nl/a,4,40\n');
      const s = voegExportsSamen([leesPrestatieExport(a), leesPrestatieExport(b)]);

      assert.equal(s.aantal_paginas, 1);
      assert.equal(s.paginas[0].vertoningen, 100,
        'Twee exports kunnen dezelfde periode dekken; optellen zou dubbel tellen. Doen: neem het '
        + 'MAXIMUM. Dat is de veilige ondergrens, en het label zegt al dat het een ondergrens is.');
      assert.equal(s.paginas[0].klikken, 10);
      assert.deepEqual(s.paginas[0].bronbestanden, ['okt.csv', 'nov.csv'],
        'Beide bestandsnamen moeten mee, want de verzinselpoort eist per getal een bronbestand.');
    });
  });

  test('één afgekapte export maakt het geheel ONDERGRENS', () => {
    metMap((map) => {
      let groot = 'Page,Clicks,Impressions\n';
      for (let i = 0; i < GSC_AFKAPGRENS; i += 1) groot += `https://www.vibeenergy.nl/p${i},1,1\n`;
      const a = schrijf(map, 'klein.csv', 'Page,Clicks,Impressions\nhttps://www.vibeenergy.nl/a,1,1\n');
      const b = schrijf(map, 'groot.csv', groot);
      const s = voegExportsSamen([
        leesPrestatieExport(a, { totaal: 1 }),
        leesPrestatieExport(b),
      ]);

      assert.equal(s.afgekapt, true,
        'Doen: één afgekapte deelverzameling maakt het geheel afgekapt. Het tegendeel aannemen zou '
        + 'een ondergrens als totaal laten lezen.');
      assert.equal(s.telling_label, 'ONDERGRENS');
    });
  });

  test('nul bruikbare exports is ONDERGRENS en niet VOLLEDIG', () => {
    const s = voegExportsSamen([]);
    assert.equal(s.afgekapt, true,
      'Geen export is geen volledige export. Doen: afgekapt true bij nul bruikbare exports; anders '
      + 'zou een lege reeks als een complete meting lezen.');
    assert.equal(s.telling_label, 'ONDERGRENS');
    assert.equal(s.aantal_paginas, 0);
  });
});

describe('er is geen tweede CSV-ontleder en geen tweede normalisatie', () => {
  test('de leesfuncties komen uit scripts/seo/gsc-import.mjs', () => {
    const bron = readFileSync(join(ANALYTICS, 'prestatie-export.mjs'), 'utf8');
    const geleend = ['leesCsv', 'kiesScheiding', 'geheelGetal', 'kommaGetal', 'normaliseerUrl', 'normaliseerKop'];
    const importblok = bron.slice(bron.indexOf("from '../gsc-import.mjs'") - 500, bron.indexOf("from '../gsc-import.mjs'"));
    for (const f of geleend) {
      assert.ok(importblok.includes(f),
        `${f} hoort uit ../gsc-import.mjs te komen en niet hier opnieuw te worden geschreven. `
        + 'Doen: importeer hem. Twee ontleders of twee normalisaties lopen op een dag uit elkaar, en '
        + 'dan herkent de ene lezer een kolomnaam die de andere weigert — zonder dat iemand ze '
        + 'naast elkaar legt.');
    }
    assert.ok(!/function\s+leesCsv/.test(bron),
      'Doen: definieer leesCsv hier NIET. De RFC 4180-ontleder staat in gsc-import.mjs.');
    assert.ok(!/function\s+normaliseerUrl/.test(bron),
      'Doen: definieer normaliseerUrl hier NIET. Het normalisatiebeleid staat in gsc-import.mjs en '
      + 'is daar met redenen per regel vastgelegd.');
  });

  test('elke herkende kolomnaam is kleingeletterd en ontdubbeld', () => {
    for (const [veld, namen] of Object.entries(KOLOMNAMEN)) {
      for (const n of namen) {
        assert.equal(n, n.toLowerCase(),
          `KOLOMNAMEN.${veld} bevat "${n}" met een hoofdletter. duidKopregel() vergelijkt tegen een `
          + 'kleingeletterde kopcel, dus een naam met een hoofdletter matcht NOOIT. Doen: schrijf '
          + 'hem klein.');
      }
      assert.equal(new Set(namen).size, namen.length,
        `KOLOMNAMEN.${veld} bevat een dubbele naam. Doen: haal hem eruit; een dubbele naam verbergt `
        + 'dat dezelfde naam voor twee velden bedoeld kan zijn.');
    }
  });

  test('duidKopregel en kiesProfiel zijn los te gebruiken en geven de kolomindex', () => {
    const kolomVan = duidKopregel(['Landing page', 'Sessions']);
    assert.deepEqual(kolomVan, { pagina: 0, sessies: 1 },
      'Doen: geef per logisch veld de KOLOMINDEX terug. Een boolean zou genoeg zijn om een profiel '
      + 'te kiezen en te weinig om de cel te lezen.');
    assert.equal(kiesProfiel(kolomVan).naam, 'ga4-landingspaginas');
  });

  test('splitsAanloop geeft de aanloop EN de rest, en gooit niets weg', () => {
    const { aanloop, rest } = splitsAanloop([['# a'], [''], ['Page', 'Clicks'], ['/x', '1']]);
    assert.equal(aanloop.length, 2);
    assert.deepEqual(rest[0], ['Page', 'Clicks'],
      'Doen: laat de kopregel de EERSTE rij van `rest` zijn. Als splitsAanloop hem opeet, weigert '
      + 'de lezer een nette export met "onbekende kopregel".');
  });

  test('BEKENDE_NIET_PAGINAS blijft kort — alles daarbuiten wordt geweigerd', () => {
    assert.ok(BEKENDE_NIET_PAGINAS.length <= 15,
      'Deze lijst is een UITZONDERING en geen vergaarbak. Doen: houd hem kort. Hoe langer hij '
      + 'wordt, hoe meer er stil wordt overgeslagen in plaats van geweigerd — en dan verdwijnen '
      + 'rijen zonder dat iemand het ziet.');
    for (const n of BEKENDE_NIET_PAGINAS) {
      assert.equal(n, n.toLowerCase(), `"${n}" moet kleingeletterd zijn; de test is kleingeletterd.`);
    }
  });

  test('MATEN en de rijvelden lopen niet uit elkaar', () => {
    metMap((map) => {
      const pad = schrijf(map, 'alles.csv',
        'Landing page,Sessions,Total users,Views,Engaged sessions,Key events,Event count\n'
        + '/a,1,2,3,4,5,6\n');
      const u = leesPrestatieExport(pad);
      assert.equal(u.ok, true, u.weigering || '');
      for (const m of MATEN) {
        assert.ok(Object.hasOwn(u.rijen[0], m),
          `De rij mist het veld ${m}, terwijl MATEN hem noemt. Doen: houd beide lijsten gelijk; `
          + 'anders telt voegExportsSamen() een maat op die in de rij niet bestaat en staat er '
          + 'stil null waar een getal hoorde.');
      }
    });
  });
});
