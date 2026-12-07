/* ============================================================================
   REPORT ENGINE — TAALPOORTEN OP DE RAPPORTTEKST
   ----------------------------------------------------------------------------
   Acceptatiecriterium A1.5. De drie verboden gevolgtrekkingen uit het
   datacontract zijn hier een patroon dat de formulering AFKEURT, met per regel
   een negatieve test die bewijst dat hij afkeurt. Dat is de vorm van poort 17
   uit fase 0, en om dezelfde reden: een regel die alleen in een document staat,
   wordt een keer vergeten.

     T1  een ontbrekend energielabel is geen slecht label
     T2  gebiedscongestie is geen uitspraak over één aansluiting
     T3  een dakoppervlak is geen technische geschiktheid

   Een vierde, die uit de fase-0-review volgt:

     T4  geen onbewezen zekerheidstaal over een indicatie

   DE VALSTRIK DIE IK ERIN HEB GEBOUWD. Deze poorten moeten de WAARSCHUWING
   doorlaten en de BEWERING afkeuren, en die twee lijken op elkaar: "een
   ontbrekend label is geen slecht label" mag, "dit gebouw heeft geen label en
   dus een slecht label" niet. Daarom kijkt elke poort naar het VERBAND tussen
   twee zinsdelen en niet naar losse woorden, en kent elke poort een
   `vrijwaring`: staat de ontkenning in de buurt, dan is het een uitleg.
   ========================================================================== */

/** Normaliseert tekst voor patroonwerk: koppeltekens, dubbele witruimte, casus. */
export function plat(s) {
  return String(s)
    .replace(/[­​‌‍﻿]/g, '')
    .replace(/[‐-―]/g, '-')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/* De ontkenningen die van een bewering een uitleg maken. Komt een ervan binnen
   `VRIJWARINGSAFSTAND` tekens van de treffer voor, dan is het een waarschuwing. */
/* GEMETEN VAL. Hier stond eerst het losse `is geen`. Dat vrijwaarde de zin
   "Er IS GEEN energielabel bekend voor dit pand, dus het label is slecht" —
   precies de bewering die T1 moet tegenhouden. Een vrijwaring moet een
   ONTKENNING VAN EEN GEVOLGTREKKING zijn, niet zomaar een ontkenning. */
const VRIJWARING = /\b(betekent niet|betekent nog niet|zegt niets|zegt nog niets|niet dat|wil niet zeggen|hoeft niet|geen garantie|geen opbrengstgarantie|niet vastgesteld|niet onderzocht|is geen slecht label|is nog geen|vaak verkeerd (?:wordt )?gelezen|geen ontwerp|is een indicatie)\b/;
/* GEMETEN FOUT, en de ernstigste in dit bestand. De vrijwaring keek 220 tekens
   naar BEIDE kanten — ruim een hele alinea. Daardoor glipte elke verkoopzin
   erdoor die naast een voorbehoud stond:

     "Een dakoppervlak betekent niet dat het dak geschikt is voor zonnepanelen.
      Dit dak is uitstekend geschikt voor zonnepanelen."            -> PASS

   En drie van de vijf doorglippers gebruikten de voorbehoudtekst die de engine
   ZELF afdrukt als aanloop. Dat is precies het patroon dat een tekstschrijver
   produceert: "ja, maar".

   De vrijwaring kijkt nu binnen DE ZIN waarin de treffer staat, niet in de
   omgeving. Een ontkenning hoort bij de bewering die zij ontkent; staat zij in
   een andere zin, dan ontkent zij niets. */
export const VRIJWARINGSAFSTAND = 220; // behouden voor de tests die hem toetsen

/** Het zinsdeel rond een treffer: van het vorige zinseinde tot het volgende. */
export function zinRond(tekst, index, lengte) {
  let van = 0;
  for (const m of tekst.slice(0, index).matchAll(/[.!?:;\n]\s+/g)) van = m.index + m[0].length;
  const naIndex = index + lengte;
  const rest = tekst.slice(naIndex);
  const eind = rest.search(/[.!?\n]/);
  return tekst.slice(van, eind === -1 ? tekst.length : naIndex + eind + 1);
}

function vrijgewaard(tekst, index, lengte) {
  return VRIJWARING.test(zinRond(tekst, index, lengte));
}

export const TAALPOORTEN = [
  {
    code: 'T1',
    regel: 'Een ontbrekend energielabel betekent niet dat een gebouw een slecht label heeft.',
    /* Afgekeurd: een ontbrekend of onbekend label gekoppeld aan een kwalificatie
       of aan een gevolg. Toegestaan: het label staat er niet, punt. */
    patroon: new RegExp(
      String.raw`\b(?:geen|ontbrekend|onbekend|niet bekend|niet geregistreerd)\s+(?:energie)?label\b[^.]{0,120}?\b(?:slecht|laag|ongunstig|f\b|g\b|rood|dus|daarom|betekent dat|wijst (?:er )?op)\b` +
      '|' +
      String.raw`\b(?:label|energielabel)\s+(?:is\s+)?(?:onbekend|ontbreekt|niet bekend)\b[^.]{0,120}?\b(?:dus|daarom|slecht|laag|ongunstig)\b`,
      'gi'
    ),
  },
  {
    code: 'T2',
    regel: 'Gebiedsgebonden netcongestie betekent niet dat een individuele aansluiting geen transportcapaciteit heeft.',
    /* Afgekeurd: van congestie in een gebied naar een uitspraak over "uw"
       aansluiting, vermogen of aanvraag. */
    patroon: new RegExp(
      String.raw`\bcongestie(?:gebied|melding)?\b[^.]{0,140}?\b(?:uw|deze|dit)\s+(?:aansluiting|pand|adres|locatie)\b[^.]{0,80}?\b(?:geen|niet|onmogelijk|kan niet|is niet mogelijk)\b` +
      '|' +
      String.raw`\b(?:uw|deze|dit)\s+(?:aansluiting|pand|adres|locatie)\b[^.]{0,100}?\b(?:heeft|is)\s+(?:dus\s+)?geen\s+(?:transport|capaciteit|transportcapaciteit|ruimte)\b` +
      '|' +
      String.raw`\bin\s+congestiegebied\b[^.]{0,60}?\b(?:dus|daarom)\b[^.]{0,80}?\b(?:geen|niet)\b`,
      'gi'
    ),
  },
  {
    code: 'T3',
    regel: 'Een dakoppervlak betekent niet dat het dak technisch geschikt is voor zonnepanelen.',
    /* Afgekeurd: van oppervlak of aantal panelen naar geschiktheid, of een
       opbrengst zonder voorbehoud als toezegging. */
    /* GEMETEN VAL. Het eerste patroon eiste dat de drager (`is`, `dus`) pal
       vóór `geschikt` stond, met hooguit een bijwoord ertussen. Daar glipte
       "Met 600 m² dakoppervlak IS DIT DAK UITSTEKEND GESCHIKT voor
       zonnepanelen" doorheen, want tussen `is` en `geschikt` stonden drie
       woorden. Het gaat niet om de woordvolgorde maar om het VERBAND: dak en
       geschiktheid in dezelfde zin, tenzij de zin dat verband juist ontkent. */
    patroon: new RegExp(
      String.raw`\b(?:dak|dakoppervlak|dakvlak|dakvlakken)\b[^.]{0,130}?\bgeschikt\b` +
      '|' +
      String.raw`\bgeschikt\b[^.]{0,130}?\b(?:dak|dakoppervlak|dakvlak)\b` +
      '|' +
      String.raw`\b(?:er\s+)?(?:passen|kunnen)\s+\d[\d.]*\s+(?:zonne)?panelen\b` +
      '|' +
      String.raw`\b(?:levert|wekt)\b[^.]{0,40}?\b\d[\d.]*\s*kwh\b[^.]{0,40}?\b(?:op|per jaar)\b(?![^.]{0,200}?\b(?:indicat|aanname|schatting|geen garantie))`,
      'gi'
    ),
  },
  {
    code: 'T4',
    regel: 'Een indicatie mag niet als zekerheid worden gebracht.',
    /* `garanderen wij` ving de omkering "wij garanderen dat" niet. In het
       Nederlands staat het onderwerp net zo vaak vóór als achter het
       werkwoord; een patroon dat maar één volgorde kent, dekt de helft. */
    patroon: new RegExp(
      String.raw`\bgegarandeerd\b` +
      '|' +
      String.raw`\b(?:wij|we)\s+garanderen\b|\bgaranderen\s+(?:wij|we)\b|\bgaranderen\s+dat\b` +
      '|' +
      String.raw`\bzeker(?:heid)?\s+dat\s+u\b|\bu\s+verdient\s+(?:dit|het|de investering)\s+terug\b` +
      '|' +
      String.raw`\baltijd\s+rendabel\b|\bzonder\s+risico\b|\brisicoloos\b|\bverdient\s+zich\s+altijd\s+terug\b`,
      'gi'
    ),
  },
];

/**
 * Alle tekst uit een rapportobject, met het pad waar hij staat.
 *
 * `extraTekst` is voor tekst die alleen in de RENDERER bestaat: de inleiding,
 * de verantwoordingsbladen en de drie grenzen. Die werden nooit getoetst —
 * een mutatie die regel 1 van de drie grenzen verving door "Vibe Energy levert
 * turnkey" bleef groen.
 */
export function tekstenUit(rapport, extraTekst = []) {
  const uit = [];
  const duw = (pad, s) => { if (typeof s === 'string' && s.trim()) uit.push({ pad, tekst: s }); };
  duw('titel', rapport.titel);
  duw('ondertitel', rapport.ondertitel);
  duw('waarom', rapport.waarom);
  for (const m of rapport.modules || []) {
    duw(`${m.sleutel}.waarom`, m.waarom);
    for (const [i, b] of (m.blokken || []).entries()) {
      const p = `${m.sleutel}.blok${i}`;
      duw(`${p}.kop`, b.kop);
      duw(`${p}.tekst`, b.tekst);
      duw(`${p}.toelichting`, b.toelichting);
      duw(`${p}.voet`, b.voet);
      duw(`${p}.credit`, b.soort === 'credit' ? b.tekst : null);
      for (const [j, r] of (b.regels || []).entries()) duw(`${p}.regel${j}`, `${r.label}: ${r.waarde}`);
      for (const [j, s] of (b.stappen || []).entries()) {
        duw(`${p}.stap${j}.wat`, s.wat);
        duw(`${p}.stap${j}.waarom`, s.waarom);
        duw(`${p}.stap${j}.getal`, s.getal != null ? `${s.wat}: ${s.getal}` : null);
      }
      for (const [j, rij] of (b.rijen || []).entries()) duw(`${p}.rij${j}`, rij.join(' · '));
      for (const [j, c] of (b.cases || []).entries()) duw(`${p}.case${j}`, [c.titel, c.plaats, ...(c.assets || [])].join(' · '));
    }
  }
  for (const [i, t] of extraTekst.entries()) duw(`render.${i}`, t);
  return uit;
}

/**
 * Toetst een rapportobject (of een losse string) op de vier regels.
 * @returns {{ok: boolean, bevindingen: Array, getoetst: number}}
 */
export function toets(rapportOfTekst, extraTekst = []) {
  const stukken = typeof rapportOfTekst === 'string'
    ? [{ pad: 'tekst', tekst: rapportOfTekst }]
    : tekstenUit(rapportOfTekst, extraTekst);

  const bevindingen = [];
  for (const { pad, tekst } of stukken) {
    const p = plat(tekst);
    for (const poort of TAALPOORTEN) {
      poort.patroon.lastIndex = 0;
      let m;
      while ((m = poort.patroon.exec(p)) !== null) {
        if (m[0].length === 0) { poort.patroon.lastIndex += 1; continue; }
        if (vrijgewaard(p, m.index, m[0].length)) continue;
        bevindingen.push({
          code: poort.code, regel: poort.regel, pad,
          fragment: p.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).trim(),
        });
      }
    }
  }
  return { ok: bevindingen.length === 0, bevindingen, getoetst: stukken.length };
}
