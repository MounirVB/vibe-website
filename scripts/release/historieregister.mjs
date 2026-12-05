/* ============================================================================
   HET OORDEELSREGISTER OVER CREDENTIALVORMEN IN DE HISTORIE — DE GEGEVENS
   ----------------------------------------------------------------------------
   DIT BESTAND IMPORTEERT NIETS, EN DAT IS DE REDEN DAT HET BESTAAT.
   `secretaudit.mjs` heeft het register nodig om zijn eindoordeel te kunnen
   geven, en `historieoordeel.mjs` heeft `secretaudit.mjs` nodig om de historie
   te scannen. Zou het register in een van die twee staan, dan is er een
   kringverwijzing — en een kringverwijzing in ESM werkt totdat iemand een
   `const` op moduleniveau leest die nog in zijn TDZ staat. Een blad zonder
   imports kan dat niet overkomen.

   WAT HIER STAAT: de vier mogelijke oordelen, het register zelf, en de twee
   functies die een treffer aan een registerblok koppelen. De METING — de
   historie scannen en de oordelen ertegen leggen — staat in
   `historieoordeel.mjs`.
   ========================================================================== */

/* ----------------------------------------------------------------------------
   DE VIER MOGELIJKE OORDELEN
   ----------------------------------------------------------------------------
   `NIET_BEOORDEELD` STAAT ER MET OPZET BIJ. Een treffer zonder regel in dit
   register is niet "goedgekeurd" en ook niet "afgekeurd" — hij is onbeoordeeld,
   en dat is de derde waarde die in deze boom vier keer is weggelaten met een
   afwezige waarde die als waarde las.
-------------------------------------------------------------------------- */
export const OORDEEL = Object.freeze({
  SYNTHETISCH: 'SYNTHETISCH',
  ECHT_GEROTEERD: 'ECHT_GEROTEERD',
  ECHT_OPEN: 'ECHT_OPEN',
  NIET_BEOORDEELD: 'NIET_BEOORDEELD',
});

/* ----------------------------------------------------------------------------
   HET REGISTER
   ----------------------------------------------------------------------------
   Elk oordeel draagt: de blob (commit + pad + soort), het oordeel, de GROND,
   HOE het is gemeten, de datum, en door wie. Zonder `hoe_gemeten` is een
   oordeel een mening.

   DE WAARDE ZELF STAAT HIER NIET EN KOMT HIER OOK NIET. Een register dat de
   waarde citeert om haar vrij te pleiten, is zelf de blootstelling.
-------------------------------------------------------------------------- */
export const REGISTER = Object.freeze([
  {
    commit: '0b35ab0b594e',
    pad: 'intelligence/test/eenheid/kern.test.ts',
    soort: 'verbindings-URL met wachtwoord',
    oordeel: OORDEEL.SYNTHETISCH,
    grond:
      'de regel staat IN een toets met de naam "logafscherming verbergt een wachtwoord in een '
      + 'Postgres-DSN". De verbindingsreeks is het INVOERMATERIAAL van die toets: zij bestaat om '
      + 'te bewijzen dat `schoon()` het wachtwoord uit een logregel haalt. De gebruikersnaam en '
      + 'het wachtwoord zijn Nederlandse woorden, de host heet letterlijk "host", en de assertie '
      + 'op de volgende regel eist dat het wachtwoord NIET in de uitvoer staat. Er bestaat geen '
      + 'dienst waar deze reeks op past.',
    hoe_gemeten:
      'blob gelezen met `git show 0b35ab0b594e:intelligence/test/eenheid/kern.test.ts` op '
      + '5 december 2026, regel 148-156, met de wachtwoordpositie gemaskeerd bij het lezen. De '
      + 'omliggende toetsnaam en de assertie erna zijn in dezelfde leesactie vastgesteld.',
    blootstelling_bij_oordeel:
      'op 73 remote takken en voorouder van origin/main — dus deze vorm is al openbaar. Dat is '
      + 'precies de reden dat het oordeel hier moet staan en niet in een hoofd.',
    gevolg: 'geen rotatie: er is geen sleutel om te roteren',
    datum: '2026-12-05',
    door: 'security-release, §15',
  },
  {
    commit: '95a717c46914',
    pad: 'intelligence/test/integratie/uitgifte-melden.test.ts',
    soort: 'verbindings-URL met wachtwoord',
    oordeel: OORDEEL.SYNTHETISCH,
    grond:
      'de reeks staat in het veld `fout` van een MELDLADING die aan '
      + '`meldUitgifteStoring()` wordt meegegeven, in een toets over een stap die "zaak11-geheim" '
      + 'heet. De host is `db.intern`, een naam die buiten een netwerk niet resolvt, en de toets '
      + 'bestaat om te meten dat zo n foutboodschap afgeschermd naar buiten gaat. Dezelfde '
      + 'treffer in commit f3ed41b57284 is door `secretaudit.mjs` al VRIJGEGEVEN met de reden '
      + '"verzonnen verbindingsreeks naar een niet bestaande host"; dit is dezelfde regel in een '
      + 'EERDERE commit, waar de markering nog niet in de regel stond.',
    hoe_gemeten:
      'blob gelezen met `git show 95a717c46914:intelligence/test/integratie/'
      + 'uitgifte-melden.test.ts` op 5 december 2026, regel 500-512, met de wachtwoordpositie '
      + 'gemaskeerd bij het lezen. De vrijgavemarkering op de latere commit is in dezelfde '
      + 'secretaudit-run gelezen.',
    blootstelling_bij_oordeel: 'op 2 remote takken, geen voorouder van origin/main',
    gevolg: 'geen rotatie: er is geen sleutel om te roteren',
    datum: '2026-12-05',
    door: 'security-release, §15',
  },
]);

/** Hoort deze treffer bij dit registerblok? Commit mag kort of lang zijn. */
export function hoortBij(regel, treffer) {
  const a = String(treffer.commit);
  const b = String(regel.commit);
  const zelfdeCommit = a.startsWith(b) || b.startsWith(a);
  return zelfdeCommit && regel.pad === treffer.pad && regel.soort === treffer.soort;
}

/** Het oordeel bij één treffer, of NIET_BEOORDEELD. */
export function oordeelBij(treffer, register = REGISTER) {
  const r = register.find((x) => hoortBij(x, treffer));
  return r ? r.oordeel : OORDEEL.NIET_BEOORDEELD;
}

