#!/usr/bin/env node
/* ============================================================================
   BACK-UP EN TERUGZETTEN VAN DE PLATFORMGEGEVENS — §60, PROD-04
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT. Er was geen back-upvoorziening. Gemeten op 3 december
   2026 in deze werkboom: een zoektocht over `scripts/` en `api/` op de woorden
   back-up, herstel en restore levert `scripts/release/herstelproef.mjs` (een
   PROEFHARNAS dat zijn eigen wegwerpmappen vult en daarna rondzet) en
   `scripts/seo/herstel-bestaand.mjs` (iets anders: paginaherstel). Geen
   commando dat de schedulerwerkmap, de rapportopslag of `data/` wegschrijft,
   geen terugzetcommando, geen retentie en geen bestemming.

   Een proefharnas dat zijn eigen gegevens maakt, bewijst dat de PROEF werkt.
   Het bewijst niet dat er een back-up van de echte gegevens bestaat, want die
   wordt nooit gemaakt. Dat verschil is het hele gat.

   VIER DINGEN DIE HIER IN CODE STAAN, en elk is een eis uit §60

   1. EEN BESTEMMING IS VERPLICHT EN WORDT GECONTROLEERD. Er is geen standaard.
      Een standaardbestemming binnen de werkboom zou de twee gegevensbronnen
      met persoonsgegevens — de rapportopslag draagt pand- en woonadressen —
      in een pad zetten dat `git add -A` kan meenemen; dat is in commit 23def60
      al een keer gebeurd. `bepaalBestemming()` WEIGERT daarom elk pad binnen
      de repowortel, en noemt de reden.

   2. EEN VERDWENEN ONDERDEEL IS EEN BEVINDING EN GEEN OVERSLAG. Elk onderdeel
      draagt een ONDERGRENS (minimaal aantal bestanden, minimaal aantal bytes)
      en een lijst VERWACHTE PADEN. Ontbreekt er een, dan is het oordeel
      INCOMPLEET met de reden erbij. Stil doorlopen op een ontbrekend pad is
      precies hoe een back-up groen blijft terwijl er niets meer in zit.

   3. DE VINGERAFDRUK STAAT OP INHOUD. Per bestand een SHA-256 over de bytes,
      per map een eigen regel zodat een LEGE map te onderscheiden is van een
      ONTBREKENDE map, per symbolische koppeling het doel. Een telling van
      bestanden zou gelijk blijven terwijl de inhoud verandert.

   4. TERUGZETTEN CONTROLEERT ZICHZELF, VOOR EN NA. Vooraf wordt de bewaarde
      boom opnieuw gehasht en met het manifest vergeleken — een beschadigde
      back-up wordt NIET teruggezet. Achteraf wordt het doel gehasht en weer
      vergeleken; die tweede vergelijking is het herstelbewijs dat PROD-04
      vraagt ('een beschreven procedure zonder testbewijs is onvoldoende').

   WAT DEZE VOORZIENING NIET IS, en dat staat hier zodat niemand het
   verkeerd leest:

     - Geen externe bestemming. Er wordt naar een PAD geschreven; of dat pad op
       een andere schijf, een netwerkmap of een ander werelddeel staat, is een
       keuze van wie het commando geeft. Een koppeling met een
       opslagdienst vraagt externe toegang en staat hier niet.
     - Geen databaseback-up. Dit platform heeft geen database — gemeten: de
       wortel-`package.json` draagt nul afhankelijkheden. De PostgreSQL-keten
       die elders in deze repository bestaat, hoort bij een ander subsysteem en
       wordt hier niet nagebouwd.
     - Geen planning. Dit is een commando, geen cron. Wie het periodiek wil,
       roept het periodiek aan.

   GEBRUIK

     node scripts/sync/backup.mjs --controleer
     node scripts/sync/backup.mjs --maak      --bestemming <pad> [--label x]
     node scripts/sync/backup.mjs --lijst     --bestemming <pad>
     node scripts/sync/backup.mjs --retentie  --bestemming <pad> --bewaar 7
     node scripts/sync/backup.mjs --zet-terug --bestemming <pad> --stempel <s>
                                  --doel <naam>=<pad> [--doel ...]

   TOETSEN:  node --test "scripts/sync/test/backup.test.mjs"
   ========================================================================== */
import { createHash } from 'node:crypto';
import {
  existsSync, readdirSync, readlinkSync, readFileSync,
  mkdirSync, rmSync, cpSync, writeFileSync, renameSync,
} from 'node:fs';
import { join, relative, resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));

/** De repowortel. `scripts/sync/` zit twee niveaus diep. */
export const WORTEL = resolve(join(HIER, '..', '..'));

/* ============================================================== onderdelen */

/**
 * WAT ER WORDT GEBACKUPT, en per onderdeel waaraan het moet voldoen.
 *
 * `pad` is een FUNCTIE van de omgeving EN van de wortel, en geen vaste tekst.
 * Twee van de drie paden zijn met een omgevingsvariabele te verzetten en elk
 * harnas doet dat ook; de derde (`data/`) hangt aan de wortel. Een vast pad zou
 * in een proefopstelling de ECHTE map van 419 bestanden treffen — en dan maakt
 * elke toets een kopie van 19 MB om iets over een manifest te bewijzen.
 *
 * DE WORTEL IS EEN NAAD VOOR DE ONDERDELEN EN NIET VOOR DE WEIGERING.
 * `bepaalBestemming()` rekent altijd met de ECHTE repowortel. Zou die ook
 * verzetbaar zijn, dan kon een toets de privacyweigering omzetten in een
 * weigering die nergens over gaat.
 *
 * `verplicht` zegt of het ontbreken van het onderdeel het oordeel op
 * INCOMPLEET zet. De schedulerwerkmap en de rapportopslag zijn met opzet NIET
 * verplicht: de eerste is wegwerpstaat per cyclus, de tweede bestaat alleen op
 * een opstelling waar rapportages zijn gemaakt. Ontbreken ze, dan staat dat in
 * het manifest als ONTBREEKT met de reden — en niet als stilte.
 *
 * `verwachte_paden` is de ondergrens die een telling niet kan geven. Verdwijnt
 * `data/prijzen`, dan blijft het aantal bestanden onder `data/` ruim boven elke
 * drempel en zou een drempelcontrole niets melden.
 */
export const ONDERDELEN = [
  {
    naam: 'sync',
    wat: 'de werkmap van de synchronisatiescheduler: journaal, taakstaat, dode letters, bronversies en de aanwijzers',
    pad: (omgeving, wortel) => omgeving.SYNC_WERKMAP || join(wortel, '.sync'),
    verplicht: false,
    persoonsgegevens: false,
    ondergrens: { bestanden: 1, bytes: 1 },
    verwachte_paden: [],
  },
  {
    naam: 'rapportopslag',
    wat: 'de opgeslagen rapportages: meta, HTML, PDF en de integratiestaat',
    pad: (omgeving, wortel) => omgeving.RAPPORT_OPSLAG || join(wortel, '.rapporten'),
    verplicht: false,
    /* DIT ONDERDEEL DRAAGT PERSOONSGEGEVENS: een rapportage bevat het adres van
       een pand, en bij een woonadres is dat een persoonsgegeven. Het manifest
       zegt dat, zodat wie de bestemming kiest weet wat hij kiest. */
    persoonsgegevens: true,
    ondergrens: { bestanden: 1, bytes: 1 },
    verwachte_paden: [],
  },
  {
    naam: 'data',
    wat: 'de gecommitte en gegenereerde gegevenslaag van het platform',
    pad: (omgeving, wortel) => join(wortel, 'data'),
    verplicht: true,
    persoonsgegevens: false,
    ondergrens: { bestanden: 1, bytes: 1 },
    /* GEMETEN op 3 december 2026 in deze werkboom; alle vier aanwezig en
       niet leeg. Zij staan hier omdat de ene de prijsregels draagt waar de
       subsidiemodule op staat, de andere het netbeheerderregister, de derde
       de gemeentelijst en de vierde de gebiedsprofielen. Verdwijnt er een,
       dan is de back-up INCOMPLEET en niet GROEN. */
    verwachte_paden: ['prijzen', 'netbeheerders', 'geo', 'gebiedsprofielen'],
  },
];

export function onderdeelMetNaam(naam) {
  const o = ONDERDELEN.find((x) => x.naam === naam);
  if (!o) {
    throw new Error(`onbekend back-uponderdeel "${naam}"; bekend zijn: ${ONDERDELEN.map((x) => x.naam).join(', ')}`);
  }
  return o;
}

/* ============================================================= bestemming */

/**
 * Een bestemming binnen de repowortel wordt GEWEIGERD.
 *
 * Twee redenen, en de eerste is de zwaarste. Een back-up van de rapportopslag
 * in de werkboom zet pand- en woonadressen in een pad dat met `git add -A`
 * meegaat; in git geldt geen bewaartermijn. De tweede: `scripts/release`
 * weigert bij een vuile werkboom, dus een back-up binnen de boom zou de
 * releasepoort blokkeren met zijn eigen uitvoer.
 *
 * De vergelijking gebeurt op het OPGELOSTE pad en met een padscheider erachter,
 * zodat een map die alleen met de naam begint (`<wortel>-backups`) niet ten
 * onrechte wordt geweigerd.
 */
export function bepaalBestemming(gegeven, omgeving = process.env) {
  const ruw = gegeven || omgeving.BACKUP_BESTEMMING || null;
  if (!ruw) {
    return {
      ok: false,
      waarom: 'er is geen bestemming opgegeven. Deze voorziening heeft met opzet geen standaard: '
        + 'een standaard binnen de werkboom zou de rapportopslag met haar adressen in git kunnen laten belanden. '
        + 'Geef --bestemming <pad> of zet BACKUP_BESTEMMING.',
    };
  }
  const pad = resolve(ruw);
  const binnen = pad === WORTEL || pad.startsWith(WORTEL + sep);
  if (binnen) {
    return {
      ok: false,
      pad,
      waarom: 'de bestemming ligt BINNEN de repowortel. De rapportopslag draagt pand- en woonadressen; '
        + 'een pad in de werkboom kan met één toevoeging in de geschiedenis belanden en daar geldt geen '
        + 'bewaartermijn. Kies een pad buiten de werkboom.',
    };
  }
  return { ok: true, pad };
}

/* ============================================================ vingerafdruk */

const SOORT = { MAP: 'D', BESTAND: 'F', KOPPELING: 'L' };

/**
 * De vingerafdruk van een boom, op INHOUD.
 *
 * Elke map krijgt een eigen regel. Dat is geen opmaak: zonder die regel is een
 * LEGE map niet te onderscheiden van een map die er niet is, en dat is precies
 * het verschil dat een herstelproef moet kunnen zien.
 *
 * Symbolische koppelingen worden NIET gevolgd. Volgen zou in deze werkboom
 * `node_modules` meenemen — dat is een koppeling naar de hoofdwerkboom — en
 * dat is geen platformgegeven. Het DOEL van de koppeling staat in de regel,
 * zodat een gewijzigde koppeling de vingerafdruk verandert.
 */
export function vingerafdruk(wortel) {
  if (!existsSync(wortel)) {
    return { bestaat: false, bestanden: 0, mappen: 0, koppelingen: 0, bytes: 0, hash: null, regels: [] };
  }
  const regels = [];
  let bestanden = 0; let mappen = 0; let koppelingen = 0; let bytes = 0;

  const loop = (map) => {
    const items = readdirSync(map, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const item of items) {
      const pad = join(map, item.name);
      const rel = relative(wortel, pad).split(sep).join('/');
      if (item.isSymbolicLink()) {
        koppelingen += 1;
        regels.push(`${SOORT.KOPPELING} ${rel} ${readlinkSync(pad)}`);
        continue;
      }
      if (item.isDirectory()) {
        mappen += 1;
        regels.push(`${SOORT.MAP} ${rel}`);
        loop(pad);
        continue;
      }
      if (!item.isFile()) continue;      /* fifo, socket: geen gegeven */
      const inhoud = readFileSync(pad);
      bestanden += 1;
      bytes += inhoud.length;
      regels.push(`${SOORT.BESTAND} ${rel} ${createHash('sha256').update(inhoud).digest('hex')} ${inhoud.length}`);
    }
  };
  loop(wortel);

  return {
    bestaat: true,
    bestanden,
    mappen,
    koppelingen,
    bytes,
    hash: createHash('sha256').update(regels.join('\n')).digest('hex'),
    regels,
  };
}

/* ================================================================= oordeel */

export const OORDEEL = {
  VOLLEDIG: 'VOLLEDIG',
  ONTBREEKT: 'ONTBREEKT',
  LEEG: 'LEEG',
  ONDER_DE_ONDERGRENS: 'ONDER_DE_ONDERGRENS',
  PAD_ONTBREEKT: 'PAD_ONTBREEKT',
};

/**
 * Het oordeel over één onderdeel, uit zijn eigen vingerafdruk.
 *
 * De vier uitkomsten zijn met opzet niet samengevat in een booleaan. ONTBREEKT
 * (het pad is er niet), LEEG (het pad is er en er staat niets in),
 * ONDER_DE_ONDERGRENS (er staat iets, maar minder dan het minimum) en
 * PAD_ONTBREEKT (alles staat er, behalve een verwacht onderpad) hebben elk een
 * andere oorzaak en een andere reparatie.
 */
export function beoordeelOnderdeel(onderdeel, afdruk) {
  const ontbrekend = [];
  if (!afdruk.bestaat) {
    return {
      oordeel: OORDEEL.ONTBREEKT,
      waarom: `het pad bestaat niet${onderdeel.verplicht ? '' : ', en dit onderdeel is niet verplicht'}`,
      ontbrekende_paden: [],
    };
  }
  if (afdruk.bestanden === 0 && afdruk.mappen === 0 && afdruk.koppelingen === 0) {
    return { oordeel: OORDEEL.LEEG, waarom: 'het pad bestaat en er staat niets in', ontbrekende_paden: [] };
  }
  const aanwezigePaden = new Set(afdruk.regels.map((r) => r.split(' ')[1]));
  for (const p of onderdeel.verwachte_paden || []) {
    const treft = [...aanwezigePaden].some((a) => a === p || a.startsWith(`${p}/`));
    if (!treft) ontbrekend.push(p);
  }
  if (ontbrekend.length) {
    return {
      oordeel: OORDEEL.PAD_ONTBREEKT,
      waarom: `verwachte onderpaden ontbreken: ${ontbrekend.join(', ')}`,
      ontbrekende_paden: ontbrekend,
    };
  }
  const grens = onderdeel.ondergrens || {};
  if ((grens.bestanden && afdruk.bestanden < grens.bestanden) || (grens.bytes && afdruk.bytes < grens.bytes)) {
    return {
      oordeel: OORDEEL.ONDER_DE_ONDERGRENS,
      waarom: `${afdruk.bestanden} bestanden en ${afdruk.bytes} bytes, onder de ondergrens van `
        + `${grens.bestanden || 0} bestanden en ${grens.bytes || 0} bytes`,
      ontbrekende_paden: [],
    };
  }
  return { oordeel: OORDEEL.VOLLEDIG, waarom: null, ontbrekende_paden: [] };
}

/**
 * Wat er NU op schijf staat, zonder iets te schrijven.
 *
 * Dit is het commando dat je draait vóór je een bestemming kiest: het zegt wat
 * er te back-uppen valt en of een onderdeel al onder zijn ondergrens zit.
 */
export function controleer({ omgeving = process.env, wortel = WORTEL } = {}) {
  const onderdelen = ONDERDELEN.map((o) => {
    const pad = o.pad(omgeving, wortel);
    const afdruk = vingerafdruk(pad);
    const b = beoordeelOnderdeel(o, afdruk);
    return {
      naam: o.naam,
      wat: o.wat,
      /* HET PAD STAAT HIER RELATIEF AAN DE WORTEL waar dat kan. Een absoluut
         machinepad in de uitvoer belandt via een afschrift in de repository en
         wordt door de releasepoort geweigerd. */
      pad: pad.startsWith(wortel + sep) ? relative(wortel, pad).split(sep).join('/') : '(buiten de werkboom)',
      verplicht: o.verplicht,
      persoonsgegevens: o.persoonsgegevens,
      bestaat: afdruk.bestaat,
      bestanden: afdruk.bestanden,
      mappen: afdruk.mappen,
      koppelingen: afdruk.koppelingen,
      bytes: afdruk.bytes,
      vingerafdruk: afdruk.hash,
      oordeel: b.oordeel,
      waarom: b.waarom,
      ontbrekende_paden: b.ontbrekende_paden,
    };
  });
  const bezwaren = onderdelen
    .filter((o) => o.oordeel !== OORDEEL.VOLLEDIG && (o.verplicht || o.oordeel === OORDEEL.PAD_ONTBREEKT))
    .map((o) => `${o.naam}: ${o.oordeel} — ${o.waarom}`);
  return { onderdelen, oordeel: bezwaren.length ? 'INCOMPLEET' : 'VOLLEDIG', bezwaren };
}

/* ============================================================== een back-up */

export const MANIFEST = 'manifest.json';

/** De stempel is de identiteit van een back-up: sorteerbaar en uniek per seconde. */
export function stempelVoor(nu = Date.now(), label = null) {
  const t = new Date(nu).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const schoon = label ? String(label).replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 40) : null;
  return schoon ? `${t}-${schoon}` : t;
}

/**
 * Een back-up maken.
 *
 * DE SCHRIJFORDE IS EEN BESLISSING. Eerst de bomen, dan de vingerafdruk van wat
 * er WERKELIJK is aangekomen, en pas daarna het manifest. Zou het manifest
 * vooraan staan, dan draagt een halverwege afgebroken back-up een compleet
 * manifest — en dan leest de volgende terugzetactie hem als goed.
 */
export function maakBackup({
  bestemming, omgeving = process.env, nu = Date.now(), label = null, onderdelen = null, wortel = WORTEL,
} = {}) {
  const b = bepaalBestemming(bestemming, omgeving);
  if (!b.ok) return { ok: false, waarom: b.waarom };

  const gekozen = onderdelen
    ? onderdelen.map((n) => onderdeelMetNaam(n))
    : ONDERDELEN;

  const stempel = stempelVoor(nu, label);
  const map = join(b.pad, stempel);
  if (existsSync(map)) {
    return { ok: false, waarom: `er staat al een back-up met stempel ${stempel}; een bestaande back-up wordt nooit overschreven` };
  }
  mkdirSync(join(map, 'onderdelen'), { recursive: true });

  const regels = [];
  for (const o of gekozen) {
    const van = o.pad(omgeving, wortel);
    const naar = join(map, 'onderdelen', o.naam);
    const bron = vingerafdruk(van);
    const beoordeling = beoordeelOnderdeel(o, bron);

    if (bron.bestaat) {
      /* `dereference: false`: een koppeling wordt als koppeling gekopieerd. In
         deze werkboom is `node_modules` een koppeling naar de hoofdwerkboom;
         die volgen zou gigabytes aan afhankelijkheden in een gegevensback-up
         zetten. */
      cpSync(van, naar, { recursive: true, dereference: false, verbatimSymlinks: true });
    }
    const kopie = vingerafdruk(naar);

    regels.push({
      naam: o.naam,
      wat: o.wat,
      verplicht: o.verplicht,
      persoonsgegevens: o.persoonsgegevens,
      aanwezig: bron.bestaat,
      bestanden: bron.bestanden,
      mappen: bron.mappen,
      koppelingen: bron.koppelingen,
      bytes: bron.bytes,
      vingerafdruk: bron.hash,
      /* DE VINGERAFDRUK VAN DE KOPIE APART. Zijn deze twee ongelijk, dan is er
         tijdens het kopiëren iets veranderd of weggevallen; dat is een
         bevinding en geen detail. */
      vingerafdruk_kopie: kopie.hash,
      kopie_gelijk: bron.hash === kopie.hash,
      oordeel: beoordeling.oordeel,
      waarom: beoordeling.waarom,
      ontbrekende_paden: beoordeling.ontbrekende_paden,
    });
  }

  const bezwaren = [];
  for (const r of regels) {
    if (!r.kopie_gelijk) {
      bezwaren.push(`${r.naam}: de vingerafdruk van de kopie wijkt af van de bron — er is tijdens het kopiëren iets veranderd`);
    }
    if (r.oordeel === OORDEEL.VOLLEDIG) continue;
    if (r.verplicht || r.oordeel === OORDEEL.PAD_ONTBREEKT) {
      bezwaren.push(`${r.naam}: ${r.oordeel} — ${r.waarom}`);
    }
  }

  const manifest = {
    _wat: 'back-up van de platformgegevens; §60 / PROD-04. Per onderdeel een vingerafdruk op INHOUD.',
    versie: 1,
    stempel,
    label: label || null,
    gemaakt_op: new Date(nu).toISOString(),
    oordeel: bezwaren.length ? 'INCOMPLEET' : 'VOLLEDIG',
    bezwaren,
    onderdelen: regels,
  };
  /* Het manifest ALS LAATSTE, en via een tijdelijk bestand plus hernoemen zodat
     een afgebroken schrijfactie geen half manifest achterlaat. */
  const tijdelijk = join(map, `${MANIFEST}.nieuw`);
  writeFileSync(tijdelijk, `${JSON.stringify(manifest, null, 2)}\n`);
  renameSync(tijdelijk, join(map, MANIFEST));

  return { ok: true, stempel, map, manifest };
}

/* ================================================================== lijsten */

/**
 * Alle back-ups op een bestemming, oudste eerst.
 *
 * DE ORDE KOMT UIT HET MANIFEST en niet uit de mtime van de map. Een
 * gekopieerde of teruggezette bestemming heeft nieuwe mtimes en zou de orde
 * omgooien; `gemaakt_op` is vastgelegd op het moment dat de back-up werd
 * gemaakt.
 *
 * Een map ZONDER leesbaar manifest wordt niet stil overgeslagen maar als
 * `onbekend` teruggegeven. Wat we niet kunnen lezen, mag de retentie niet
 * weggooien.
 */
export function lijstBackups(bestemming, omgeving = process.env) {
  const b = bepaalBestemming(bestemming, omgeving);
  if (!b.ok) return { ok: false, waarom: b.waarom, backups: [], onbekend: [] };
  if (!existsSync(b.pad)) return { ok: true, pad: b.pad, backups: [], onbekend: [] };

  const backups = []; const onbekend = [];
  for (const item of readdirSync(b.pad, { withFileTypes: true })) {
    if (!item.isDirectory()) continue;
    const pad = join(b.pad, item.name);
    const manifestpad = join(pad, MANIFEST);
    if (!existsSync(manifestpad)) {
      onbekend.push({ naam: item.name, waarom: 'geen manifest.json; dit is geen back-up van deze voorziening of hij is afgebroken' });
      continue;
    }
    let m;
    try {
      m = JSON.parse(readFileSync(manifestpad, 'utf8'));
    } catch (e) {
      onbekend.push({ naam: item.name, waarom: `het manifest is geen geldige JSON (${e.message})` });
      continue;
    }
    if (!m?.gemaakt_op || !m?.stempel) {
      onbekend.push({ naam: item.name, waarom: 'het manifest draagt geen stempel of geen gemaakt_op' });
      continue;
    }
    backups.push({ stempel: m.stempel, naam: item.name, map: pad, gemaakt_op: m.gemaakt_op, oordeel: m.oordeel, label: m.label ?? null, manifest: m });
  }
  backups.sort((x, y) => (x.gemaakt_op < y.gemaakt_op ? -1 : x.gemaakt_op > y.gemaakt_op ? 1 : 0));
  return { ok: true, pad: b.pad, backups, onbekend };
}

/* ================================================================= retentie */

/**
 * Retentie: de `bewaar` nieuwste blijven staan, en de nieuwste VOLLEDIGE altijd.
 *
 * DIE TWEEDE REGEL IS DE BELANGRIJKSTE. Zonder haar wist een reeks van acht
 * incomplete back-ups de laatste goede, en dan is er niets meer om op terug te
 * vallen — een retentie die precies het enige bruikbare artefact opruimt.
 *
 * Mappen zonder leesbaar manifest worden NIET verwijderd. Een retentie die
 * alles opruimt wat zij niet begrijpt, is een wisfunctie.
 */
export function pasRetentieToe({ bestemming, bewaar = 7, omgeving = process.env, droog = false } = {}) {
  if (!Number.isInteger(bewaar) || bewaar < 1) {
    return { ok: false, waarom: `bewaar moet een geheel getal van minstens 1 zijn; gekregen: ${JSON.stringify(bewaar)}` };
  }
  const l = lijstBackups(bestemming, omgeving);
  if (!l.ok) return { ok: false, waarom: l.waarom };

  const nieuwsteEerst = [...l.backups].reverse();
  const behouden = new Set(nieuwsteEerst.slice(0, bewaar).map((b) => b.naam));
  const nieuwsteVolledige = nieuwsteEerst.find((b) => b.oordeel === 'VOLLEDIG');
  let gespaard = null;
  if (nieuwsteVolledige && !behouden.has(nieuwsteVolledige.naam)) {
    behouden.add(nieuwsteVolledige.naam);
    gespaard = nieuwsteVolledige.stempel;
  }

  const verwijderd = [];
  for (const b of l.backups) {
    if (behouden.has(b.naam)) continue;
    if (!droog) rmSync(b.map, { recursive: true, force: true });
    verwijderd.push(b.stempel);
  }
  return {
    ok: true,
    bewaar,
    behouden: [...behouden],
    verwijderd,
    /* De gespaarde nieuwste VOLLEDIGE staat apart in de uitkomst, zodat de
       uitvoer laat zien dát de regel heeft gevuurd en niet alleen dát er
       minder is verwijderd. */
    gespaard_want_nieuwste_volledige: gespaard,
    niet_aangeraakt_zonder_manifest: l.onbekend.map((o) => o.naam),
  };
}

/* ============================================================== terugzetten */

export const HERSTEL = {
  HERSTELD: 'HERSTELD',
  AFWIJKEND: 'AFWIJKEND',
  OVERGESLAGEN: 'OVERGESLAGEN',
  BACKUP_BESCHADIGD: 'BACKUP_BESCHADIGD',
};

/**
 * Een back-up terugzetten, met een controle vóór en een controle ná.
 *
 * `doelen` is een map van onderdeelnaam naar doelpad en is VERPLICHT per
 * onderdeel dat je wilt terugzetten. Er is met opzet geen terugval op het
 * oorspronkelijke pad: een terugzetactie die standaard over de echte
 * schedulerwerkmap heen gaat, is één typefout van dataverlies af.
 *
 * Een doel binnen de repowortel wordt geweigerd, om dezelfde reden als bij de
 * bestemming.
 *
 * `leeg_eerst` bepaalt wat er met een bestaand doel gebeurt. Standaard WEIGERT
 * de functie op een niet-leeg doel. Over een bestaande boom heen kopiëren laat
 * bestanden staan die in de back-up niet voorkomen, en dan is de vingerafdruk
 * achteraf per definitie afwijkend zonder dat iemand weet waarom.
 */
export function zetTerug({
  bestemming, stempel, doelen = {}, omgeving = process.env, leeg_eerst = false,
} = {}) {
  const l = lijstBackups(bestemming, omgeving);
  if (!l.ok) return { ok: false, waarom: l.waarom };
  const gekozen = l.backups.find((b) => b.stempel === stempel);
  if (!gekozen) {
    return {
      ok: false,
      waarom: `er is geen back-up met stempel ${stempel} op deze bestemming; aanwezig: ${l.backups.map((b) => b.stempel).join(', ') || 'geen'}`,
    };
  }

  const uit = [];
  for (const regel of gekozen.manifest.onderdelen) {
    const doel = doelen[regel.naam];
    if (!doel) {
      uit.push({ naam: regel.naam, staat: HERSTEL.OVERGESLAGEN, waarom: 'geen doelpad opgegeven voor dit onderdeel' });
      continue;
    }
    const doelpad = resolve(doel);
    if (doelpad === WORTEL || doelpad.startsWith(WORTEL + sep)) {
      uit.push({
        naam: regel.naam,
        staat: HERSTEL.OVERGESLAGEN,
        waarom: 'het doelpad ligt BINNEN de repowortel; terugzetten in de werkboom wordt geweigerd',
      });
      continue;
    }

    const bewaard = join(gekozen.map, 'onderdelen', regel.naam);
    /* CONTROLE VOORAF. Een beschadigde back-up wordt niet teruggezet; hij zou
       het doel vervangen door iets wat slechter is dan wat er stond. Een
       onderdeel dat bij het maken al ontbrak, draagt vingerafdruk null en is
       geen beschadiging maar een vastgelegde afwezigheid. */
    const nu = vingerafdruk(bewaard);
    if (regel.aanwezig && nu.hash !== regel.vingerafdruk) {
      uit.push({
        naam: regel.naam,
        staat: HERSTEL.BACKUP_BESCHADIGD,
        waarom: `de bewaarde boom heeft vingerafdruk ${nu.hash} en het manifest noemt ${regel.vingerafdruk}`,
        verwacht: regel.vingerafdruk,
        gemeten: nu.hash,
      });
      continue;
    }
    if (!regel.aanwezig) {
      uit.push({
        naam: regel.naam,
        staat: HERSTEL.OVERGESLAGEN,
        waarom: 'dit onderdeel was bij het maken van de back-up niet aanwezig; er is niets om terug te zetten',
      });
      continue;
    }

    if (existsSync(doelpad)) {
      const bestaand = vingerafdruk(doelpad);
      const leeg = bestaand.bestanden === 0 && bestaand.mappen === 0 && bestaand.koppelingen === 0;
      if (!leeg && !leeg_eerst) {
        uit.push({
          naam: regel.naam,
          staat: HERSTEL.OVERGESLAGEN,
          waarom: `het doel is niet leeg (${bestaand.bestanden} bestanden). Geef leeg_eerst mee als het doel mag worden `
            + 'vervangen; over een bestaande boom heen kopiëren laat vreemde bestanden staan en maakt de nameting onbruikbaar',
        });
        continue;
      }
      if (!leeg) rmSync(doelpad, { recursive: true, force: true });
    }
    mkdirSync(dirname(doelpad), { recursive: true });
    cpSync(bewaard, doelpad, { recursive: true, dereference: false, verbatimSymlinks: true });

    /* CONTROLE ACHTERAF — dit is het herstelbewijs. */
    const na = vingerafdruk(doelpad);
    uit.push({
      naam: regel.naam,
      staat: na.hash === regel.vingerafdruk ? HERSTEL.HERSTELD : HERSTEL.AFWIJKEND,
      verwacht: regel.vingerafdruk,
      gemeten: na.hash,
      bestanden: na.bestanden,
      bytes: na.bytes,
      waarom: na.hash === regel.vingerafdruk ? null
        : 'de vingerafdruk na het terugzetten wijkt af van die in het manifest',
    });
  }

  const hersteld = uit.filter((r) => r.staat === HERSTEL.HERSTELD).length;
  const mislukt = uit.filter((r) => r.staat === HERSTEL.AFWIJKEND || r.staat === HERSTEL.BACKUP_BESCHADIGD);
  return {
    ok: mislukt.length === 0,
    stempel,
    hersteld,
    /* `gevraagd` telt alleen de onderdelen waarvoor een doel is opgegeven. Het
       aantal onderdelen in het manifest als noemer nemen zou een gerichte
       terugzetactie van één onderdeel als 1/3 laten lezen. */
    gevraagd: Object.keys(doelen).length,
    onderdelen: uit,
    mislukt: mislukt.map((r) => `${r.naam}: ${r.staat} — ${r.waarom}`),
  };
}

/* ====================================================================== cli */

function tekst(u) {
  const r = [];
  if (u.soort === 'controleer') {
    r.push(`CONTROLE — ${u.oordeel}`);
    for (const o of u.onderdelen) {
      r.push(`  ${o.naam.padEnd(14)} ${String(o.oordeel).padEnd(20)} ${o.bestanden} bestanden, ${o.bytes} bytes`
        + `${o.persoonsgegevens ? '  [persoonsgegevens]' : ''}`);
      if (o.waarom) r.push(`                 ${o.waarom}`);
    }
    for (const b of u.bezwaren) r.push(`  BEZWAAR: ${b}`);
  } else if (u.soort === 'maak') {
    if (!u.ok) { r.push(`GEWEIGERD — ${u.waarom}`); } else {
      r.push(`BACK-UP ${u.manifest.oordeel} — stempel ${u.stempel}`);
      for (const o of u.manifest.onderdelen) {
        r.push(`  ${o.naam.padEnd(14)} ${String(o.oordeel).padEnd(20)} ${o.bestanden} bestanden, ${o.bytes} bytes`);
      }
      for (const b of u.manifest.bezwaren) r.push(`  BEZWAAR: ${b}`);
    }
  } else if (u.soort === 'lijst') {
    if (!u.ok) { r.push(`GEWEIGERD — ${u.waarom}`); } else {
      r.push(`${u.backups.length} back-up(s)`);
      for (const b of u.backups) r.push(`  ${b.stempel}  ${b.oordeel}  ${b.gemaakt_op}`);
      for (const o of u.onbekend) r.push(`  ZONDER MANIFEST: ${o.naam} — ${o.waarom}`);
    }
  } else if (u.soort === 'retentie') {
    if (!u.ok) { r.push(`GEWEIGERD — ${u.waarom}`); } else {
      r.push(`RETENTIE bewaar=${u.bewaar}: ${u.verwijderd.length} verwijderd, ${u.behouden.length} behouden`);
      if (u.gespaard_want_nieuwste_volledige) r.push(`  GESPAARD (nieuwste VOLLEDIGE): ${u.gespaard_want_nieuwste_volledige}`);
      for (const n of u.niet_aangeraakt_zonder_manifest) r.push(`  NIET AANGERAAKT (geen manifest): ${n}`);
    }
  } else if (u.soort === 'zet-terug') {
    if (u.waarom && !u.onderdelen) { r.push(`GEWEIGERD — ${u.waarom}`); } else {
      r.push(`TERUGZETTEN ${u.ok ? 'GOED' : 'MISLUKT'} — ${u.hersteld} van ${u.gevraagd} gevraagd`);
      for (const o of u.onderdelen) r.push(`  ${o.naam.padEnd(14)} ${o.staat}${o.waarom ? ` — ${o.waarom}` : ''}`);
    }
  }
  return r.join('\n');
}

export function voerCliUit(args, { omgeving = process.env, nu = Date.now(), wortel = WORTEL } = {}) {
  const vlag = (naam) => args.includes(`--${naam}`);
  const waarde = (naam, terugval = null) => {
    const i = args.indexOf(`--${naam}`);
    return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : terugval;
  };
  const bestemming = waarde('bestemming');

  if (vlag('controleer')) return { soort: 'controleer', ...controleer({ omgeving, wortel }) };
  if (vlag('maak')) {
    return { soort: 'maak', ...maakBackup({ bestemming, omgeving, nu, wortel, label: waarde('label') }) };
  }
  if (vlag('lijst')) return { soort: 'lijst', ...lijstBackups(bestemming, omgeving) };
  if (vlag('retentie')) {
    const ruw = waarde('bewaar', '7');
    const bewaar = /^\d+$/.test(ruw) ? Number(ruw) : ruw;
    return { soort: 'retentie', ...pasRetentieToe({ bestemming, bewaar, omgeving, droog: vlag('droog') }) };
  }
  if (vlag('zet-terug')) {
    const doelen = {};
    for (let i = 0; i < args.length; i += 1) {
      if (args[i] !== '--doel' || !args[i + 1]) continue;
      const scheiding = args[i + 1].indexOf('=');
      if (scheiding <= 0) {
        return { soort: 'zet-terug', ok: false, waarom: `--doel verwacht <naam>=<pad>; gekregen: ${args[i + 1]}` };
      }
      doelen[args[i + 1].slice(0, scheiding)] = args[i + 1].slice(scheiding + 1);
    }
    return {
      soort: 'zet-terug',
      ...zetTerug({ bestemming, stempel: waarde('stempel'), doelen, omgeving, leeg_eerst: vlag('leeg-eerst') }),
    };
  }
  return { soort: 'hulp', ok: false, waarom: 'geen opdracht gegeven. Zie de kop van dit bestand voor de vijf opdrachten.' };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const uit = voerCliUit(args);
  if (args.includes('--json')) {
    process.stdout.write(`${JSON.stringify(uit, null, 2)}\n`);
  } else {
    process.stdout.write(`${tekst(uit)}\n`);
  }
  process.exit(uit.ok === false ? 1 : 0);
}
