/* ============================================================================
   HET PROFIEL VAN EEN BEDRIJVENTERREIN — UITSPRAKEN MET EEN GEVOLG
   ----------------------------------------------------------------------------
   Deze module levert korte, op BRONGEGEVENS gebaseerde uitspraken over één
   terrein. Zij beslist niets en rendert geen HTML; `genereer-terreinen.mjs`
   verpakt de zinnen.

   WAT HIER NIET IN ZIT, EN WAAROM — dit is de dure les van 11 december 2026.

   Er zijn vier ontwerpen gemeten op de 400 paren met de hoogste onderlinge
   overlap (de paren die poort 11 rood maken):

     1 vaste alinea per band        45 rode paren landelijk, hoogste 0,6886.
                                    Een band-alinea slaat op de meerderheid aan
                                    en voegt dus IDENTIEKE tekst toe aan juist
                                    de paren die het meest op elkaar lijken.
     2 getalgedragen zinnen         0 rood, maar +383 tot 387 woorden per
                                    pagina terwijl de gemeten behoefte 59
                                    shingles was, met "715 m²" vier keer en
                                    "3 panden" acht keer op één pagina.
     3 rangschikking in de gemeente 72 paren STEGEN; in een gemeente met twee
                                    terreinen is elke uitspraak per constructie
                                    een uiterste ("de jongste voorraad van de
                                    twee terreinen van Renkum").
     4 DEZE, sober                  mediaan 2 zinnen en 60 woorden. Haalt de
                                    worst-case paren NIET onder de drempel
                                    (hoogste 0,7594) en is daar ook niet voor
                                    bedoeld.

   DE KEUZE IS ONTWERP 4, en de grond is een opdrachtregel en geen smaak: "Voeg
   geen tekst toe uitsluitend om overlappercentages te beïnvloeden." Ontwerp 2
   haalt de poort alléén doordat het veel getallen in korte zinnen zet, zodat de
   vijfwoordvensters per terrein verschillen. Dat is de maat bedienen, niet de
   lezer.

   DRIE UITSPRAKEN DIE HIER MET OPZET NIET STAAN
     - een landelijke rangschikking over de meetcache ("boven 56,9 procent van
       de terreinen"): die cache telt 953 terreinen en het register 3.646, dus
       zo'n zin is onwaar zodra hij wordt gepubliceerd;
     - de omhullende rechthoek en haar vullingsgraad: een karteringsartefact,
       geen eigenschap van het terrein;
     - afgeleide precisie die de bron niet draagt, zoals verblijfsobjecten per
       hectare op een terrein met drie panden.

   ELKE UITSPRAAK HEEFT EEN ONDERGRENS, zodat een klein terrein geen conclusie
   krijgt die zijn data niet dragen, en er komen er HOOGSTENS VIJF op een
   pagina. De grenswaarden zijn kwantielen uit het register zelf, gemeten op
   2026-12-11 over alle 3.646 terreinen:
     grondvlak_mediaan_m2  p25 128 · mediaan 253 · p75 510 · p90 989
     grootste / mediaan    p10 3,3 · mediaan 20,4 · p75 59,2 · p90 152,2
     bouwjaar_mediaan      p10 1974 · mediaan 1998 · p90 2021
     compactheid           langgerekt < 0,3785 · compact > 0,64
   ========================================================================== */

const nl = (v, d = 0) => new Intl.NumberFormat('nl-NL', {
  minimumFractionDigits: d, maximumFractionDigits: d,
}).format(v);
const pct = (v) => `${nl(v * 100, 1)} procent`;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function profielzinnen(t) {
  const r = t.rij || {};
  const p = t.panden || {};
  const g = t.grens || {};
  const d = t.dak || null;
  const naam = t.naam || t.route.split('/').pop();
  const uit = [];

  const panden = num(p.panden);
  const mediaan = num(p.grondvlak_mediaan_m2);
  const grootste = num(p.grondvlak_grootste_m2);
  const grondvlak = num(p.grondvlak_m2);
  const haBruto = num(r.ha_bruto);

  /* 1 KORREL — bepaalt of de winst bij één partij of bij het bundelen zit. */
  if (panden !== null && panden >= 4 && mediaan !== null && mediaan > 0) {
    if (mediaan <= 128) {
      uit.push(`Met ${nl(panden)} panden en een mediaan grondvlak van ${nl(mediaan)} m² is `
        + `${naam} kleinkorrelig: veel eigen aansluitingen en veel eigenaren, dus de winst zit `
        + 'hier eerder in het bundelen dan in één installatie.');
    } else if (mediaan >= 989) {
      uit.push(`Het mediane pand meet hier ${nl(mediaan)} m² grondvlak: grootschalig vastgoed met `
        + 'zware aansluitingen per pand, waar niet het dakoppervlak maar de dakconstructie de '
        + 'bepalende vraag is.');
    }
  }

  /* 2 ÉÉN DOMINANT PAND — maakt een collectief plan simpeler én kwetsbaarder. */
  if (panden !== null && panden >= 5 && mediaan > 0 && grootste !== null && grondvlak > 0) {
    const factor = grootste / mediaan;
    const aandeel = grootste / grondvlak;
    if (factor >= 59.2 && aandeel >= 0.1) {
      uit.push(`Eén pand van ${nl(grootste)} m² draagt ${pct(aandeel)} van het bebouwde oppervlak: `
        + 'het energieprofiel van dit terrein hangt grotendeels aan die ene partij, wat een '
        + 'collectief plan eenvoudiger maakt en tegelijk kwetsbaarder.');
    }
  }

  /* 3 VORM — bepaalt de kabelafstand, en dus wat collectief haalbaar is. */
  const compact = num(g.compactheid);
  const omtrek = num(g.omtrek_m);
  if (compact !== null && omtrek !== null && haBruto !== null && haBruto >= 5) {
    if (compact <= 0.3785) {
      uit.push(`De grens is langgerekt (compactheid ${nl(compact, 2)} over ${nl(omtrek)} m omtrek): `
        + 'de afstand tussen de uiteinden is hier de kostenpost van een gedeelde oplossing, niet '
        + 'het vermogen.');
    } else if (compact >= 0.64) {
      uit.push(`De grens is compact (compactheid ${nl(compact, 2)}): de panden liggen dicht bij `
        + 'elkaar, wat een gedeelde aansluiting of een kabel tussen twee daken kort en dus '
        + 'goedkoop houdt.');
    }
  }

  /* 4 RUIMTE — waar een batterij of veldopstelling fysiek kan staan. */
  if (grondvlak !== null && haBruto !== null && haBruto > 0 && panden >= 3) {
    const graad = grondvlak / (haBruto * 10000);
    if (graad > 0 && graad < 0.15) {
      uit.push(`Van de ${nl(haBruto, 1)} ha is ${pct(graad)} bebouwd: er is hier meer onbebouwde `
        + 'ruimte dan dak, dus een batterij of een veldopstelling hoeft niet op een constructie '
        + 'te wachten.');
    }
  }

  /* 5 FUNCTIEMIX — de vorm van het lastprofiel. */
  const mix = p.gebruiksmix || null;
  if (mix) {
    const paren = Object.entries(mix).filter(([k]) => k !== 'onbekend');
    const som = paren.reduce((s, [, n]) => s + n, 0);
    if (som >= 8) {
      const ind = (mix.industriefunctie || 0) / som;
      const kan = (mix.kantoorfunctie || 0) / som;
      const woon = (mix.woonfunctie || 0) / som;
      if (ind >= 0.85) {
        uit.push(`${pct(ind)} van de ${nl(som)} gemeten gebruiksdoelen is industrie: de pieken van `
          + 'de panden vallen hier grotendeels samen, dus een gedeelde aansluiting vlakt minder af '
          + 'dan bij een gemengd terrein.');
      } else if (woon >= 0.25 && ind >= 0.2) {
        uit.push(`Wonen en bedrijvigheid staan hier door elkaar (${pct(woon)} woonfunctie naast `
          + `${pct(ind)} industrie van ${nl(som)} gebruiksdoelen): die profielen piekken op `
          + 'verschillende uren, en dat is op één aansluiting een voordeel.');
      } else if (kan >= 0.3) {
        uit.push(`${pct(kan)} van de gemeten gebruiksdoelen is kantoor: een dagprofiel met een `
          + 'koellast in de zomer, en dat valt samen met wat een eigen dak op dat moment opwekt.');
      }
    }
  }

  /* 6 OUDERDOM — raakt de dakconstructie, niet de opbrengst. */
  const voor1992 = num(p.panden_voor_1992);
  const medJaar = num(p.bouwjaar_mediaan);
  if (panden !== null && panden >= 6 && voor1992 !== null && medJaar !== null) {
    const deel = voor1992 / panden;
    if (deel >= 0.6) {
      uit.push(`${nl(voor1992)} van de ${nl(panden)} panden zijn van vóór 1992 en het mediane `
        + `bouwjaar is ${medJaar}: bij die generatie is de draagkracht van het dak de eerste `
        + 'vraag, nog voor het oppervlak.');
    } else if (deel <= 0.1 && medJaar >= 2010) {
      uit.push(`De voorraad is jong (mediaan bouwjaar ${medJaar}): dakconstructie en isolatie zijn `
        + 'hier zelden de beperking, en de vraag verschuift naar wat de aansluiting nog overlaat.');
    }
  }

  /* 7 GROEIRICHTING — uit het register, en alleen als het iets uitsluit. */
  const uitgeefbaar = num(r.ha_uitgeefbaar);
  if (r.vol === true) {
    uit.push('Het register merkt dit terrein aan als vol: groei kan hier niet in oppervlak, dus '
      + 'zij moet uit de bestaande aansluiting komen.');
  } else if (uitgeefbaar !== null && uitgeefbaar >= 1 && haBruto >= 2) {
    uit.push(`Er is nog ${nl(uitgeefbaar, 1)} ha uitgeefbaar: elke vestiging die daar bij komt `
      + 'vraagt een eigen aansluiting, en dat is het moment waarop de capaciteitsvraag ontstaat.');
  }

  /* 8 HET DAK — alleen wanneer de daklaag er is. */
  if (d) {
    const plat = num(d.dak_plat_m2);
    const schuin = num(d.dak_schuin_m2);
    const hoogte = num(d.hoogte_mediaan_m);
    if (plat !== null && schuin !== null && plat + schuin > 0) {
      const deelPlat = plat / (plat + schuin);
      if (deelPlat <= 0.5) {
        uit.push(`Van het gemeten dak is maar ${pct(deelPlat)} plat: op schuin dak bepalen `
          + 'oriëntatie en helling de opbrengst, en dat maakt het bruikbare deel kleiner dan het '
          + 'oppervlak suggereert.');
      } else if (deelPlat >= 0.9 && hoogte !== null && hoogte > 0) {
        uit.push(`Bijna het hele gemeten dak is plat (${pct(deelPlat)}) bij een mediane hoogte van `
          + `${nl(hoogte, 1)} m: vlak dak op werkhoogte, waar opbouw en onderhoudspaden de `
          + 'beperking vormen en niet de vorm.');
      }
    }
  }

  /* HOOGSTENS VIJF. Meer dan dat is geen analyse maar een opsomming, en de
     gemeten behoefte was 59 shingles — niet 380 woorden. */
  return uit.slice(0, 5);
}
