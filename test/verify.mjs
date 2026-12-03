#!/usr/bin/env node
/**
 * Verification of the same functions the site uses (js/calc.js).
 * Run from the repo root: node test/verify.mjs
 * Exits non-zero if any case fails.
 */

import {
  DSDNA_G_PER_MOL_PER_BP,
  AVOGADRO,
  R_CAL,
  dsdnaMassToMoles,
  dsdnaMolesToMass,
  linearDsdnaMolesOfEnds,
  linearDsdnaEndMolarity,
  ligationInsertMass,
  ligationReaction,
  ligationMix5uL,
  LIGATION_MIX_TOTAL_UL,
  LIGATION_MIX_BUFFER_UL,
  LIGATION_MIX_LIGASE_UL,
  volumeUlFromMassNg,
  dilution,
  molaritySolve,
  solidMass,
  stockVolume,
  reagentPreparation,
  postedRecipeValidation,
  buildPostedRecipe,
  postedRecipePlainText,
  postedRecipeJSON,
  parsePostedRecipeList,
  removePostedRecipe,
  POSTED_RECIPE_ORIGIN,
  POSTED_RECIPE_ORIGIN_LABEL,
  recipeArticleId,
  recipeNavItems,
  postedProtocolValidation,
  buildPostedProtocol,
  postedProtocolPlainText,
  postedProtocolJSON,
  parsePostedProtocolList,
  removePostedProtocol,
  POSTED_PROTOCOL_ORIGIN,
  POSTED_PROTOCOL_ORIGIN_LABEL,
  protocolArticleId,
  protocolNavItems,
  ngsMix,
  ngsMixConcNmFromQubit,
  ngsMixQubitFromConcNm,
  NGS_MIX_FRAGMENT_BP,
  NGS_MIX_G_PER_MOL_PER_BP,
  NGS_MIX_WATER_TARGET_UL,
  tmWallace,
  tmSantaLucia1998,
} from "../js/calc.js";
import { readFileSync } from "node:fs";

const results = [];

function nearlyEqual(got, expected, tol) {
  if (!Number.isFinite(got) || !Number.isFinite(expected)) return false;
  return Math.abs(got - expected) <= tol;
}

function check(example, source, expected, got, tol, extra = "") {
  const pass = nearlyEqual(got, expected, tol);
  results.push({
    example,
    source,
    expected,
    got,
    tol,
    pass,
    extra,
  });
  const flag = pass ? "PASS" : "FAIL";
  const line = `${flag}  ${example}\n      source:    ${source}\n      expected:  ${expected}\n      got:       ${got}\n      tolerance: ${tol}${extra ? `\n      ${extra}` : ""}`;
  console.log(line);
  if (!pass) {
    console.log("");
  }
}

function expectThrow(example, source, fn, messageIncludes) {
  let threw = false;
  let msg = "";
  try {
    fn();
  } catch (e) {
    threw = true;
    msg = e.message || String(e);
  }
  const pass = threw && (!messageIncludes || msg.includes(messageIncludes));
  results.push({
    example,
    source,
    expected: `throws: ${messageIncludes || "Error"}`,
    got: threw ? `threw: ${msg}` : "no throw",
    tol: 0,
    pass,
    extra: "",
  });
  console.log(
    `${pass ? "PASS" : "FAIL"}  ${example}\n      source:    ${source}\n      expected:  throws (${messageIncludes || "Error"})\n      got:       ${threw ? msg : "no throw"}`
  );
}

console.log("moltools formula verification\n");

// ---------------------------------------------------------------------------
// Constant
// ---------------------------------------------------------------------------
check(
  "dsDNA average mass constant is 650 g·mol⁻¹·bp⁻¹",
  "NEB Nucleic Acid Data: MW of dsDNA = (# bp) × (650 daltons/base pair); also NEB FAQ 'How to calculate the molarity of ends?'",
  650,
  DSDNA_G_PER_MOL_PER_BP,
  0
);

check(
  "Avogadro constant (SI exact, 2019)",
  "BIPM SI Brochure, 9th ed.: N_A = 6.02214076 × 10²³ mol⁻¹",
  6.02214076e23,
  AVOGADRO,
  0
);

// ---------------------------------------------------------------------------
// dsDNA mass/moles — NEB FAQ and protocol numbers use 650
// ---------------------------------------------------------------------------
{
  // 50 ng of 4 kb vector. NEB T4 ligase protocol reports 0.020 pmol.
  // Exact with 650: 50e-9 / (4000 × 650) = 1.9230769e-14 mol = 0.019230769 pmol.
  const r = dsdnaMassToMoles(50e-9, 4000);
  check(
    "50 ng of 4 kb dsDNA → moles (exact 650)",
    "Derived from NEB 650 Da/bp: 50×10⁻⁹ g / (4000 × 650 g·mol⁻¹) = 1.9230769×10⁻¹⁴ mol. NEB T4 DNA Ligase protocol (M0202) reports this as 0.020 pmol (rounded).",
    1.923076923076923e-14,
    r.moles,
    1e-20,
    `NEB published rounding: 0.020 pmol; got pmol = ${r.moles * 1e12}`
  );
  check(
    "50 ng of 4 kb dsDNA is within 0.001 pmol of NEB's 0.020 pmol",
    "NEB T4 DNA Ligase protocol (M0202): Vector DNA (4 kb) 50 ng (0.020 pmol)",
    0.02,
    r.moles * 1e12,
    0.001
  );
}

{
  // 37.5 ng of 1 kb. NEB reports 0.060 pmol.
  const r = dsdnaMassToMoles(37.5e-9, 1000);
  check(
    "37.5 ng of 1 kb dsDNA → moles (exact 650)",
    "Derived: 37.5×10⁻⁹ / (1000 × 650) = 5.7692308×10⁻¹⁴ mol. NEB M0202 reports 0.060 pmol (rounded).",
    5.769230769230769e-14,
    r.moles,
    1e-20
  );
  check(
    "37.5 ng of 1 kb dsDNA is within 0.003 pmol of NEB's 0.060 pmol",
    "NEB T4 DNA Ligase protocol (M0202): Insert DNA (1 kb) 37.5 ng (0.060 pmol)",
    0.06,
    r.moles * 1e12,
    0.003
  );
}

{
  // Reverse: 0.020 pmol of 4 kb → mass. Exact 0.020 pmol × 4000 × 650 = 52 ng.
  // 50 ng was rounded to 0.020 pmol; the exact inverse of 0.020 pmol is 52 ng.
  const r = dsdnaMolesToMass(0.02e-12, 4000);
  check(
    "0.020 pmol of 4 kb dsDNA → mass (exact 650)",
    "Derived from 650 Da/bp: 0.020×10⁻¹² mol × 4000 × 650 = 5.2×10⁻⁸ g = 52 ng. (The protocol's 50 ng is the input they rounded to 0.020 pmol.)",
    52e-9,
    r.massG,
    1e-18
  );
}

{
  // 1 µg of 1000 bp with 650: 1e-6 / 650000 = 1.5384615 pmol.
  // Note: NEB's tabulated '1 µg of 1000 bp DNA = 1.52 pmol' and
  // '1 pmol of 1000 bp DNA = 0.66 µg' are consistent with 660 Da/bp,
  // not the 650 stated on the same page. We follow the stated 650 formula
  // and do not treat 1.52 pmol as the expected value for this calculator.
  const r = dsdnaMassToMoles(1e-6, 1000);
  check(
    "1 µg of 1000 bp dsDNA → pmol (650, not the 1.52 pmol table entry)",
    "Derived from the stated NEB 650 formula: 1×10⁻⁶ g / (1000 × 650) = 1.5384615 pmol. (NEB table 1.52 pmol matches 660 Da/bp; see README.)",
    1.5384615384615385e-12,
    r.moles,
    1e-18
  );

  const r2 = dsdnaMolesToMass(1e-12, 1000);
  check(
    "1 pmol of 1000 bp dsDNA → µg (650)",
    "Derived: 1×10⁻¹² × 1000 × 650 = 6.5×10⁻⁷ g = 0.65 µg (NEB table 0.66 µg matches 660).",
    0.65e-6,
    r2.massG,
    1e-18
  );
}

{
  // pUC18/19, 2686 bp, 1 µg with 650: 1e-6 / (2686*650) = 5.7277e-13 mol = 0.5728 pmol
  const r = dsdnaMassToMoles(1e-6, 2686);
  const expected = 1e-6 / (2686 * 650);
  check(
    "1 µg of 2686 bp (pUC18/19) → pmol (650)",
    "Derived from 650: 1×10⁻⁶ / (2686 × 650) = 0.57277 pmol. NEB table lists 0.57 pmol (agrees to two decimals).",
    expected,
    r.moles,
    1e-20
  );
}

{
  // NEB FAQ end molarity, 650 explicit.
  // 250 ng/µL = 0.25 µg/µL = 0.25 g/L of 5 kb linear DNA.
  // [(0.25) / (5000 × 650)] × 2 = 1.5384615e-7 M = 153.846 nM ≈ 154 nM.
  const r = linearDsdnaEndMolarity(0.25, 5000);
  check(
    "End molarity of 250 ng/µL linear 5 kb DNA",
    "NEB FAQ 'How to calculate the molarity of ends?': [(0.25 µg/µL) ÷ (5000 × 650)] × 2 = 154 nM",
    154e-9,
    r.molarityEnds,
    0.2e-9,
    `exact ${r.molarityEnds * 1e9} nM`
  );

  // 50 ng in 20 µL: 50/20 = 2.5 ng/µL = 0.0025 µg/µL → 1.54 nM ends
  const r2 = linearDsdnaEndMolarity(0.0025, 5000);
  check(
    "End molarity of 50 ng of 5 kb vector in 20 µL",
    "NEB FAQ: 50 ng ÷ 20 µL = 0.0025 µg/µL; [(0.0025) ÷ (5000 × 650)] × 2 = 1.54 nM",
    1.54e-9,
    r2.molarityEnds,
    0.005e-9,
    `exact ${r2.molarityEnds * 1e9} nM`
  );

  const ends = linearDsdnaMolesOfEnds(1e-12);
  check(
    "Moles of ends of linear dsDNA = 2 × moles of molecules",
    "NEB Nucleic Acid Data: moles of ends of a dsDNA molecule = 2 × (grams of DNA) / MW",
    2e-12,
    ends,
    0
  );
}

{
  const r = dsdnaMassToMoles(1e-6, 1000);
  const molecules = r.moles * AVOGADRO;
  // 1.5384615e-12 * 6.02214076e23 = 9.2648e11
  check(
    "1 µg of 1000 bp → molecule count (650 × N_A)",
    "Derived: moles × 6.02214076×10²³. (NEB table 9.1×10¹¹ uses the 1.52 pmol / 660 rounding.)",
    1.5384615384615385e-12 * 6.02214076e23,
    molecules,
    1e4
  );
}

// ---------------------------------------------------------------------------
// Ligation
// ---------------------------------------------------------------------------
{
  const r = ligationInsertMass({
    vectorNg: 50,
    vectorBp: 4000,
    insertBp: 1000,
    ratio: 3,
  });
  check(
    "Ligation insert mass: 50 ng of 4 kb vector, 1 kb insert, 3:1",
    "NEB T4 DNA Ligase protocol (M0202): 50 ng vector (4 kb) with 1:3 vector:insert → 37.5 ng insert (0.060 pmol). Formula: 50 × (1000/4000) × 3 = 37.5 ng",
    37.5,
    r.insertNg,
    1e-12
  );
  check(
    "Ligation 3:1 recovers the molar ratio",
    "By construction of insert_ng = vector_ng × (insert_bp/vector_bp) × ratio, with MW = bp × 650",
    3,
    r.actualRatio,
    1e-12
  );
}

{
  const r = ligationInsertMass({
    vectorNg: 50,
    vectorBp: 5000,
    insertBp: 1000,
    ratio: 3,
  });
  check(
    "Ligation insert mass: 50 ng of 5 kb vector, 1 kb insert, 3:1",
    "NEB FAQ 'How to calculate the molarity of ends?': 3:1 insert:vector → 30 ng of 1 kb insert. 50 × (1000/5000) × 3 = 30 ng",
    30,
    r.insertNg,
    1e-12
  );
}

{
  const r = ligationInsertMass({
    vectorNg: 50,
    vectorBp: 3000,
    insertBp: 1000,
    ratio: 3,
  });
  check(
    "Ligation insert mass: 50 ng of 3 kb vector, 1 kb insert, 3:1",
    "Derived from the same formula: 50 × (1000/3000) × 3 = 50 ng",
    50,
    r.insertNg,
    1e-12
  );
}

{
  const r = ligationInsertMass({
    vectorNg: 100.1,
    vectorBp: 6000,
    insertBp: 2000,
    ratio: 3,
  });
  // NEBioCalculator tutorial uses 100.1 ng of 6 kb at 1:3 vector:insert
  // 100.1 × (2000/6000) × 3 = 100.1 ng
  check(
    "Ligation insert mass: 100.1 ng of 6 kb vector, 2 kb insert, 3:1",
    "Derived (NEBioCalculator ligation-module tutorial uses these lengths and 100.1 ng vector at a 1:3 vector:insert starting ratio): 100.1 × (2000/6000) × 3 = 100.1 ng",
    100.1,
    r.insertNg,
    1e-12
  );
}

{
  const r = ligationInsertMass({
    vectorNg: 50,
    vectorBp: 4000,
    insertBp: 1000,
    ratio: 1,
  });
  check(
    "Ligation insert mass: 1:1 with 50 ng of 4 kb, 1 kb insert",
    "Derived: 50 × (1000/4000) × 1 = 12.5 ng",
    12.5,
    r.insertNg,
    1e-12
  );
}

{
  const r = ligationInsertMass({
    vectorNg: 50,
    vectorBp: 4000,
    insertBp: 1000,
    ratio: 5,
  });
  check(
    "Ligation insert mass: 5:1 with 50 ng of 4 kb, 1 kb insert",
    "Derived: 50 × (1000/4000) × 5 = 62.5 ng",
    62.5,
    r.insertNg,
    1e-12
  );
}

{
  const vol = volumeUlFromMassNg(37.5, 25);
  check(
    "Volume from mass and concentration: 37.5 ng at 25 ng/µL",
    "Derived: V = m / c = 37.5 / 25 = 1.5 µL",
    1.5,
    vol,
    1e-12
  );
}

// Multi-insert: the published formula applied independently to each insert.
{
  const r = ligationReaction({
    vectorNg: 50,
    vectorBp: 4000,
    inserts: [{ label: "Insert 1", insertBp: 1000, ratio: 3 }],
  });
  check(
    "Multi-insert API, single insert, regresses NEB 4 kb / 1 kb / 3:1 mass",
    "Regression: ligationReaction with one insert must match ligationInsertMass and the NEB M0202 example 50 × (1000/4000) × 3 = 37.5 ng",
    37.5,
    r.inserts[0].insertNg,
    1e-12
  );
  check(
    "Multi-insert API, single insert, total insert mass equals that insert",
    "Derived: totalInsertNg is the sum of one term, 37.5 ng",
    37.5,
    r.totalInsertNg,
    1e-12
  );
  const single = ligationInsertMass({
    vectorNg: 50,
    vectorBp: 4000,
    insertBp: 1000,
    ratio: 3,
  });
  check(
    "Multi-insert API, single insert moles match ligationInsertMass",
    "Regression: same 650 formula, one insert",
    single.insertMoles,
    r.inserts[0].insertMoles,
    1e-20
  );
}

{
  const r = ligationReaction({
    vectorNg: 50,
    vectorBp: 5000,
    inserts: [{ insertBp: 1000, ratio: 3 }],
  });
  check(
    "Multi-insert API, single insert, regresses NEB 5 kb / 1 kb / 3:1 mass",
    "Regression: NEB FAQ 50 × (1000/5000) × 3 = 30 ng, via ligationReaction with one insert",
    30,
    r.totalInsertNg,
    1e-12
  );
}

{
  const vector = { vectorNg: 50, vectorBp: 4000 };
  const a = { label: "A", insertBp: 1000, ratio: 3, concNgPerUl: 25 };
  const b = { label: "B", insertBp: 500, ratio: 5, concNgPerUl: 12.5 };
  const singleA = ligationInsertMass({ ...vector, insertBp: a.insertBp, ratio: a.ratio });
  const singleB = ligationInsertMass({ ...vector, insertBp: b.insertBp, ratio: b.ratio });
  const volA = volumeUlFromMassNg(singleA.insertNg, a.concNgPerUl);
  const volB = volumeUlFromMassNg(singleB.insertNg, b.concNgPerUl);
  const r = ligationReaction({
    ...vector,
    vectorConcNgPerUl: 50,
    reactionUl: 20,
    inserts: [a, b],
  });
  // A: 50 × (1000/4000) × 3 = 37.5 ng; 37.5/25 = 1.5 µL
  // B: 50 × (500/4000) × 5 = 31.25 ng; 31.25/12.5 = 2.5 µL
  // vector volume: 50/50 = 1 µL
  // totals: mass 68.75 ng; DNA volume 1+1.5+2.5 = 5 µL; leftover 20−5 = 15 µL
  check(
    "Two inserts: first mass equals an independent single-insert calculation",
    "Derived from the cited formula, applied independently: 50 ng × (1000/4000) × 3 = 37.5 ng, same as ligationInsertMass for insert A alone",
    singleA.insertNg,
    r.inserts[0].insertNg,
    1e-12
  );
  check(
    "Two inserts: second mass equals an independent single-insert calculation",
    "Derived: 50 ng × (500/4000) × 5 = 31.25 ng, same as ligationInsertMass for insert B alone",
    singleB.insertNg,
    r.inserts[1].insertNg,
    1e-12
  );
  check(
    "Two inserts: first volume equals the independent volume",
    "Derived: 37.5 ng / 25 ng·µL⁻¹ = 1.5 µL",
    volA,
    r.inserts[0].volumeUl,
    1e-12
  );
  check(
    "Two inserts: second volume equals the independent volume",
    "Derived: 31.25 ng / 12.5 ng·µL⁻¹ = 2.5 µL",
    volB,
    r.inserts[1].volumeUl,
    1e-12
  );
  check(
    "Two inserts: total insert mass is the sum of the independent masses",
    "Derived: 37.5 + 31.25 = 68.75 ng",
    singleA.insertNg + singleB.insertNg,
    r.totalInsertNg,
    1e-12
  );
  check(
    "Two inserts: total insert volume is the sum of the independent volumes",
    "Derived: 1.5 + 2.5 = 4 µL",
    volA + volB,
    r.totalInsertUl,
    1e-12
  );
  check(
    "Two inserts: vector volume from 50 ng at 50 ng/µL",
    "Derived: 50 / 50 = 1 µL",
    1,
    r.vectorUl,
    1e-12
  );
  check(
    "Two inserts: total DNA volume is vector plus inserts",
    "Derived: 1 + 1.5 + 2.5 = 5 µL",
    5,
    r.totalDnaUl,
    1e-12
  );
  check(
    "Two inserts: leftover volume in a 20 µL ligation",
    "Derived: leftover = V_reaction − (V_vector + Σ V_insert) = 20 − 5 = 15 µL. This is a remainder, not a buffer or enzyme recipe.",
    15,
    r.leftoverUl,
    1e-12
  );
  check(
    "Two inserts: each insert keeps its own molar ratio",
    "Derived: actualRatio for A is 3 and for B is 5, not a blended ratio",
    3,
    r.inserts[0].actualRatio,
    1e-12
  );
  check(
    "Two inserts: second insert molar ratio is 5",
    "Derived from the 5:1 input for insert B",
    5,
    r.inserts[1].actualRatio,
    1e-12
  );
}

{
  // Three inserts, mixed ratios, no concentrations: masses only.
  // 50 ng of 4 kb vector:
  //   800 bp at 1:1 → 50 × (800/4000) × 1 = 10 ng
  //   1200 bp at 3:1 → 50 × (1200/4000) × 3 = 45 ng
  //   200 bp at 10:1 → 50 × (200/4000) × 10 = 25 ng
  // total 80 ng
  const vector = { vectorNg: 50, vectorBp: 4000 };
  const specs = [
    { label: "short", insertBp: 800, ratio: 1 },
    { label: "mid", insertBp: 1200, ratio: 3 },
    { label: "adaptor", insertBp: 200, ratio: 10 },
  ];
  const singles = specs.map((s) =>
    ligationInsertMass({ ...vector, insertBp: s.insertBp, ratio: s.ratio })
  );
  const r = ligationReaction({ ...vector, inserts: specs });
  check(
    "Three inserts: first mass equals independent 1:1 calculation",
    "Derived: 50 × (800/4000) × 1 = 10 ng",
    10,
    r.inserts[0].insertNg,
    1e-12
  );
  check(
    "Three inserts: second mass equals independent 3:1 calculation",
    "Derived: 50 × (1200/4000) × 3 = 45 ng",
    45,
    r.inserts[1].insertNg,
    1e-12
  );
  check(
    "Three inserts: third mass equals independent 10:1 calculation",
    "Derived: 50 × (200/4000) × 10 = 25 ng",
    25,
    r.inserts[2].insertNg,
    1e-12
  );
  check(
    "Three inserts: total insert mass is the sum of the three independent masses",
    "Derived: 10 + 45 + 25 = 80 ng, also equal to Σ ligationInsertMass",
    singles[0].insertNg + singles[1].insertNg + singles[2].insertNg,
    r.totalInsertNg,
    1e-12
  );
  check(
    "Three inserts without concentrations leave volumes unset",
    "Derived: volume is only reported when a stock concentration is supplied; leftover is then also unset",
    0,
    r.totalInsertUl === null && r.leftoverUl === null && r.totalDnaUl === null ? 0 : 1,
    0
  );
}

expectThrow(
  "Multi-insert API rejects an empty insert list",
  "At least one insert is required; the single-insert formula is applied per fragment",
  () => ligationReaction({ vectorNg: 50, vectorBp: 4000, inserts: [] }),
  "at least one insert"
);

{
  const r = ligationReaction({
    vectorNg: 50,
    vectorBp: 4000,
    vectorConcNgPerUl: 10,
    reactionUl: 2,
    inserts: [{ insertBp: 1000, ratio: 3, concNgPerUl: 10 }],
  });
  // vector 50/10 = 5 µL; insert 37.5/10 = 3.75 µL; total DNA 8.75 µL; leftover 2 − 8.75 = −6.75 µL
  check(
    "Leftover volume may be negative when DNA volumes exceed the ligation volume",
    "Derived: 2 − (50/10 + 37.5/10) = 2 − 8.75 = −6.75 µL. Reported, not adjusted into a protocol.",
    -6.75,
    r.leftoverUl,
    1e-12
  );
}

// ---------------------------------------------------------------------------
// 5 µL ligation mix (user-supplied buffer 0.5 µL and ligase 0.25 µL)
// ---------------------------------------------------------------------------
check(
  "5 µL mix constants: total 5, buffer 0.5, ligase 0.25",
  "User-supplied volumes for this 5 µL mix, not taken from the NEB 20 µL protocol table",
  5,
  LIGATION_MIX_TOTAL_UL,
  0
);
check(
  "5 µL mix buffer volume is 0.5 µL",
  "User-supplied 10X T4 ligase buffer volume for the 5 µL mix (0.5/5 = 1X final)",
  0.5,
  LIGATION_MIX_BUFFER_UL,
  0
);
check(
  "5 µL mix ligase volume is 0.25 µL",
  "User-supplied T4 ligase volume for the 5 µL mix",
  0.25,
  LIGATION_MIX_LIGASE_UL,
  0
);

{
  // Vector 50 ng at 50 ng/µL = 1 µL; one insert 37.5 ng at 25 ng/µL = 1.5 µL.
  // V_DNA = 2.5 µL; V_water = 4.25 − 2.5 = 1.75 µL.
  // 1 + 1.5 + 0.5 + 0.25 + 1.75 = 5.
  const lig = ligationReaction({
    vectorNg: 50,
    vectorBp: 4000,
    vectorConcNgPerUl: 50,
    inserts: [{ label: "Insert 1", insertBp: 1000, ratio: 3, concNgPerUl: 25 }],
  });
  const mix = ligationMix5uL({
    vectorUl: lig.vectorUl,
    inserts: lig.inserts.map((ins) => ({ label: ins.label, volumeUl: ins.volumeUl })),
  });
  check(
    "5 µL mix, one insert: vector volume",
    "Derived from existing mass/concentration: 50 ng / 50 ng·µL⁻¹ = 1 µL",
    1,
    mix.vectorUl,
    1e-12
  );
  check(
    "5 µL mix, one insert: insert volume",
    "NEB M0202 mass 37.5 ng at 25 ng/µL: 37.5 / 25 = 1.5 µL",
    1.5,
    mix.inserts[0].volumeUl,
    1e-12
  );
  check(
    "5 µL mix, one insert: water is 4.25 − V_DNA",
    "Derived: V_water = 5 − 1 − 1.5 − 0.5 − 0.25 = 4.25 − 2.5 = 1.75 µL",
    1.75,
    mix.waterUl,
    1e-12
  );
  check(
    "5 µL mix, one insert: vector + insert + 0.5 + 0.25 + water = 5",
    "Derived: 1 + 1.5 + 0.5 + 0.25 + 1.75 = 5 µL",
    5,
    mix.sumUl,
    1e-12
  );
  check(
    "5 µL mix, one insert: water is not flagged as overflow",
    "1.75 µL remainder is positive",
    0,
    mix.waterOverflow ? 1 : 0,
    0
  );
}

{
  // Two inserts that fit in 5 µL.
  // Vector 50 ng / 50 ng·µL⁻¹ = 1 µL
  // A: 37.5 ng / 50 ng·µL⁻¹ = 0.75 µL
  // B: 31.25 ng / 50 ng·µL⁻¹ = 0.625 µL
  // V_DNA = 2.375 µL; V_water = 4.25 − 2.375 = 1.875 µL
  // 1 + 0.75 + 0.625 + 0.5 + 0.25 + 1.875 = 5
  const lig = ligationReaction({
    vectorNg: 50,
    vectorBp: 4000,
    vectorConcNgPerUl: 50,
    inserts: [
      { label: "A", insertBp: 1000, ratio: 3, concNgPerUl: 50 },
      { label: "B", insertBp: 500, ratio: 5, concNgPerUl: 50 },
    ],
  });
  const mix = ligationMix5uL({
    vectorUl: lig.vectorUl,
    inserts: lig.inserts.map((ins) => ({ label: ins.label, volumeUl: ins.volumeUl })),
  });
  check(
    "5 µL mix, two inserts: first insert line is the independent volume",
    "Derived: 37.5 ng / 50 ng·µL⁻¹ = 0.75 µL, listed separately from insert B",
    0.75,
    mix.inserts[0].volumeUl,
    1e-12
  );
  check(
    "5 µL mix, two inserts: second insert line is the independent volume",
    "Derived: 31.25 ng / 50 ng·µL⁻¹ = 0.625 µL",
    0.625,
    mix.inserts[1].volumeUl,
    1e-12
  );
  check(
    "5 µL mix, two inserts: labels are kept on each line",
    "Fragment labels A and B are not collapsed into a single Insert line",
    1,
    mix.inserts[0].label === "A" && mix.inserts[1].label === "B" ? 1 : 0,
    0
  );
  check(
    "5 µL mix, two inserts: fixed buffer and ligase are unchanged",
    "User-supplied 0.5 µL buffer and 0.25 µL ligase, independent of the number of inserts",
    0.75,
    mix.bufferUl + mix.ligaseUl,
    1e-12
  );
  check(
    "5 µL mix, two inserts: water = 4.25 − V_DNA",
    "Derived: V_DNA = 1 + 0.75 + 0.625 = 2.375 µL; V_water = 4.25 − 2.375 = 1.875 µL",
    1.875,
    mix.waterUl,
    1e-12
  );
  check(
    "5 µL mix, two inserts: all lines plus water sum to 5",
    "Derived: 1 + 0.75 + 0.625 + 0.5 + 0.25 + 1.875 = 5 µL",
    5,
    mix.sumUl,
    1e-12
  );
}

{
  // Overflow: DNA volumes + 0.75 > 5, water negative, not clamped.
  // Vector 1 µL, A 1.5 µL, B 2.5 µL, V_DNA = 5 µL, water = 4.25 − 5 = −0.75 µL
  // 1 + 1.5 + 2.5 + 0.5 + 0.25 + (−0.75) = 5
  const lig = ligationReaction({
    vectorNg: 50,
    vectorBp: 4000,
    vectorConcNgPerUl: 50,
    inserts: [
      { label: "A", insertBp: 1000, ratio: 3, concNgPerUl: 25 },
      { label: "B", insertBp: 500, ratio: 5, concNgPerUl: 12.5 },
    ],
  });
  const mix = ligationMix5uL({
    vectorUl: lig.vectorUl,
    inserts: lig.inserts.map((ins) => ({ label: ins.label, volumeUl: ins.volumeUl })),
  });
  check(
    "5 µL mix, negative water when DNA + 0.75 exceeds 5",
    "Derived: V_DNA = 1 + 1.5 + 2.5 = 5 µL; V_water = 4.25 − 5 = −0.75 µL. Not clamped.",
    -0.75,
    mix.waterUl,
    1e-12
  );
  check(
    "5 µL mix, overflow is flagged and DNA/enzyme volumes are not rescaled",
    "waterOverflow is true; vector remains 1 µL, inserts 1.5 and 2.5 µL, buffer 0.5, ligase 0.25",
    1,
    mix.waterOverflow &&
      mix.vectorUl === 1 &&
      mix.inserts[0].volumeUl === 1.5 &&
      mix.inserts[1].volumeUl === 2.5 &&
      mix.bufferUl === 0.5 &&
      mix.ligaseUl === 0.25
      ? 1
      : 0,
    0
  );
  check(
    "5 µL mix, including negative water still sums to 5",
    "Derived: 1 + 1.5 + 2.5 + 0.5 + 0.25 + (−0.75) = 5 µL",
    5,
    mix.sumUl,
    1e-12
  );
}

{
  // Missing vector concentration: vector volume not invented; buffer and ligase still shown.
  const lig = ligationReaction({
    vectorNg: 50,
    vectorBp: 4000,
    inserts: [{ label: "Insert 1", insertBp: 1000, ratio: 3, concNgPerUl: 25 }],
  });
  const mix = ligationMix5uL({
    vectorUl: lig.vectorUl,
    inserts: lig.inserts.map((ins) => ({ label: ins.label, volumeUl: ins.volumeUl })),
  });
  check(
    "5 µL mix, missing vector concentration: vector volume is not invented",
    "No vector stock concentration was supplied, so vectorUl is null",
    0,
    mix.vectorUl == null && mix.missingVector ? 0 : 1,
    0
  );
  check(
    "5 µL mix, missing vector concentration: water is not invented",
    "V_water cannot be filled without every DNA volume; waterUl is null, not a guessed remainder",
    0,
    mix.waterUl == null && mix.complete === false ? 0 : 1,
    0
  );
  check(
    "5 µL mix, missing vector concentration: fixed buffer and ligase are still listed",
    "User-supplied 0.5 µL and 0.25 µL are shown even when a DNA volume is missing",
    0.75,
    mix.bufferUl + mix.ligaseUl,
    1e-12
  );
  check(
    "5 µL mix, missing vector concentration: the known insert volume is still listed",
    "Insert 37.5 ng at 25 ng/µL remains 1.5 µL",
    1.5,
    mix.inserts[0].volumeUl,
    1e-12
  );
}

{
  // Missing one of two insert concentrations: that volume is not invented.
  const lig = ligationReaction({
    vectorNg: 50,
    vectorBp: 4000,
    vectorConcNgPerUl: 50,
    inserts: [
      { label: "A", insertBp: 1000, ratio: 3, concNgPerUl: 25 },
      { label: "B", insertBp: 500, ratio: 5 },
    ],
  });
  const mix = ligationMix5uL({
    vectorUl: lig.vectorUl,
    inserts: lig.inserts.map((ins) => ({ label: ins.label, volumeUl: ins.volumeUl })),
  });
  check(
    "5 µL mix, missing insert concentration: that insert volume is not invented",
    "Insert B has no stock concentration, so its volume is null; insert A remains 1.5 µL",
    1,
    mix.inserts[0].volumeUl === 1.5 &&
      mix.inserts[1].volumeUl == null &&
      mix.missingInserts.includes("B") &&
      mix.waterUl == null
      ? 1
      : 0,
    0
  );
  check(
    "5 µL mix, missing insert concentration: buffer and ligase stay 0.5 and 0.25",
    "Fixed lines are independent of whether every DNA volume is known",
    0.5,
    mix.bufferUl,
    0
  );
}

// ---------------------------------------------------------------------------
// Dilution  C1 V1 = C2 V2
// ---------------------------------------------------------------------------
{
  const r = dilution({ c1: 10, c2: 1, v2: 100 });
  check(
    "Dilution: 10 mM stock → 1 mM in 100 µL, stock volume",
    "C1V1 = C2V2: V1 = (1 × 100) / 10 = 10 µL",
    10,
    r.v1,
    1e-12
  );
  check(
    "Dilution: 10 mM stock → 1 mM in 100 µL, diluent volume",
    "V_diluent = V2 − V1 = 100 − 10 = 90 µL",
    90,
    r.diluent,
    1e-12
  );
}

{
  const r = dilution({ c1: 50, c2: 10, v2: 50 });
  check(
    "Dilution: 50 ng/µL → 10 ng/µL in 50 µL, stock volume",
    "V1 = (10 × 50) / 50 = 10 µL",
    10,
    r.v1,
    1e-12
  );
  check(
    "Dilution: 50 ng/µL → 10 ng/µL in 50 µL, diluent volume",
    "V_diluent = 50 − 10 = 40 µL",
    40,
    r.diluent,
    1e-12
  );
}

{
  // 1/1000 dilution, 1 mL final
  const r = dilution({ c1: 1000, c2: 1, v2: 1000 });
  check(
    "Dilution: 1000-fold, 1 mL final, stock volume",
    "V1 = (1 × 1000) / 1000 = 1 (same volume unit)",
    1,
    r.v1,
    1e-12
  );
}

expectThrow(
  "Dilution rejects C2 > C1",
  "C1V1 = C2V2 is a dilution identity; concentrating is out of scope",
  () => dilution({ c1: 1, c2: 2, v2: 10 }),
  "concentration, not a dilution"
);

// ---------------------------------------------------------------------------
// Molarity
// ---------------------------------------------------------------------------
{
  // 58.44 g of a MW 58.44 g/mol solute in 1 L is 1 M.
  const r = molaritySolve({
    mass: { value: 58.44, unit: "g" },
    mw: { value: 58.44, unit: "g/mol" },
    volume: { value: 1, unit: "L" },
  });
  check(
    "Molarity: 58.44 g, MW 58.44 g/mol, 1 L → 1 M",
    "c = m / (MW × V) = 58.44 / (58.44 × 1) = 1 mol/L",
    1,
    r.molarityMolPerL,
    1e-12
  );
}

{
  const r = molaritySolve({
    mw: { value: 58.44, unit: "g/mol" },
    volume: { value: 1, unit: "L" },
    molarity: { value: 1, unit: "M" },
  });
  check(
    "Mass from 1 M, MW 58.44, 1 L",
    "m = c × V × MW = 1 × 1 × 58.44 = 58.44 g",
    58.44,
    r.massG,
    1e-12
  );
}

{
  const r = molaritySolve({
    mass: { value: 10, unit: "mg" },
    mw: { value: 50, unit: "kDa" },
    volume: { value: 1, unit: "mL" },
  });
  // 10 mg = 0.01 g; MW = 50000 g/mol; V = 0.001 L
  // c = 0.01 / (50000 × 0.001) = 0.0002 M = 0.2 mM
  check(
    "Molarity: 10 mg of 50 kDa protein in 1 mL",
    "c = 0.010 g / (50000 g·mol⁻¹ × 0.001 L) = 2×10⁻⁴ mol/L = 0.2 mM",
    0.0002,
    r.molarityMolPerL,
    1e-15
  );
}

{
  const r = molaritySolve({
    mass: { value: 58.44, unit: "g" },
    mw: { value: 58.44, unit: "g/mol" },
    molarity: { value: 1, unit: "M" },
  });
  check(
    "Volume from 58.44 g, MW 58.44, 1 M",
    "V = m / (MW × c) = 58.44 / (58.44 × 1) = 1 L",
    1,
    r.volumeL,
    1e-12
  );
}

{
  const r = molaritySolve({
    mass: { value: 58.44, unit: "g" },
    volume: { value: 1, unit: "L" },
    molarity: { value: 1, unit: "M" },
  });
  check(
    "MW from 58.44 g in 1 L at 1 M",
    "MW = m / (c × V) = 58.44 / 1 = 58.44 g/mol",
    58.44,
    r.mwGPerMol,
    1e-12
  );
}

// ---------------------------------------------------------------------------
// Tm — Wallace 2+4
// ---------------------------------------------------------------------------
{
  const r = tmWallace("ACGTTGCAATGCCGTA");
  check(
    "Wallace Tm of ACGTTGCAATGCCGTA",
    "Biopython Bio.SeqUtils.MeltingTemp.Tm_Wallace example (Thein & Wallace 1986 rule): Tm = 2(A+T)+4(G+C) = 48.0 °C",
    48,
    r.tmC,
    1e-12
  );
}

{
  const r = tmWallace("ATGCATGC");
  check(
    "Wallace Tm of ATGCATGC (8 nt, 4 AT + 4 GC)",
    "Derived from Tm = 2(A+T)+4(G+C) = 2×4 + 4×4 = 24 °C",
    24,
    r.tmC,
    0
  );
}

{
  const r = tmWallace("AAAAAAAAAA");
  check(
    "Wallace Tm of A₁₀",
    "Derived: 2×10 + 4×0 = 20 °C",
    20,
    r.tmC,
    0
  );
}

{
  const r = tmWallace("GGGGGGGGGG");
  check(
    "Wallace Tm of G₁₀",
    "Derived: 2×0 + 4×10 = 40 °C",
    40,
    r.tmC,
    0
  );
}

{
  const r = tmWallace("acgt tgca");
  check(
    "Wallace Tm ignores whitespace and case",
    "Derived: ACGT TGCA → 4 AT + 4 GC (wait: A,C,G,T,T,G,C,A = 2A 2T 2G 2C) → 2×4 + 4×4 = 24 °C",
    24,
    r.tmC,
    0
  );
}

expectThrow(
  "Wallace Tm rejects ambiguous bases",
  "Site policy: do not silently assume a value for N / IUPAC ambiguity",
  () => tmWallace("ACGTN"),
  "ambiguous"
);

// ---------------------------------------------------------------------------
// Tm — SantaLucia 1998, fully worked hexamer CGTTGA
// ---------------------------------------------------------------------------
{
  // Stacks: CG, GT, TT, TG, GA
  // CG/GC  −10.6 / −27.2
  // GT/CA   −8.4 / −22.4
  // TT/AA = AA/TT −7.9 / −22.2
  // TG/AC = CA/GT −8.5 / −22.7
  // GA/CT   −8.2 / −22.2
  // Init 5′ C (G·C): +0.1 / −2.8
  // Init 3′ A (A·T): +2.3 / +4.1
  // Not self-complementary (revcomp = TCAACG)
  // ΔH = −10.6−8.4−7.9−8.5−8.2 + 0.1 + 2.3 = −41.2 kcal/mol
  // ΔS(1 M) = −27.2−22.4−22.2−22.7−22.2 −2.8 + 4.1 = −115.4 cal·K⁻¹·mol⁻¹
  // At 1 M Na+, salt term = 0.368 × 5 × ln(1) = 0
  // Ct = 1×10⁻⁴ M, x = 4, ln(Ct/x) = ln(2.5×10⁻⁵)
  // Tm = ΔH_cal / (ΔS + R ln(Ct/x)) − 273.15
  const dH_cal = -41200;
  const dS = -115.4;
  const lnTerm = Math.log(1e-4 / 4);
  const tmExpected = dH_cal / (dS + R_CAL * lnTerm) - 273.15;

  const r = tmSantaLucia1998("CGTTGA", { ctMolPerL: 1e-4, sodiumMolPerL: 1 });
  check(
    "SantaLucia 1998 ΔH° of CGTTGA (stacks + initiation)",
    "Worked from SantaLucia 1998 Table 2 (the hexamer used in Fig. 1 of that paper): CG+GT+TT+TG+GA + init G·C + init A·T = −41.2 kcal/mol",
    -41.2,
    r.dH_kcal,
    1e-12
  );
  check(
    "SantaLucia 1998 ΔS°(1 M) of CGTTGA",
    "Worked from Table 2: −27.2−22.4−22.2−22.7−22.2 −2.8 + 4.1 = −115.4 cal·K⁻¹·mol⁻¹",
    -115.4,
    r.dS_1M,
    1e-12
  );
  check(
    "SantaLucia 1998 Tm of CGTTGA at 1 M Na+, Ct = 100 µM",
    "Worked: Tm = −41200 / (−115.4 + 1.9872×ln(2.5×10⁻⁵)) − 273.15 °C",
    tmExpected,
    r.tmC,
    1e-9,
    `hand-worked Tm = ${tmExpected.toFixed(6)} °C`
  );
  check(
    "CGTTGA is not self-complementary; x = 4",
    "Reverse complement of CGTTGA is TCAACG",
    4,
    r.x,
    0
  );
}

{
  // Salt correction at 50 mM Na+ for the same oligo: N = 5
  // ΔS_salt = −115.4 + 0.368 × 5 × ln(0.05)
  const dH_cal = -41200;
  const dS_salt = -115.4 + 0.368 * 5 * Math.log(0.05);
  const lnTerm = Math.log(2.5e-7 / 4); // Ct = 0.25 µM = 2.5e-7 M (a typical default)
  const tmExpected = dH_cal / (dS_salt + R_CAL * lnTerm) - 273.15;
  const r = tmSantaLucia1998("CGTTGA", {
    ctMolPerL: 2.5e-7,
    sodiumMolPerL: 0.05,
  });
  check(
    "SantaLucia 1998 salt-corrected Tm of CGTTGA at 50 mM Na+, Ct = 0.25 µM",
    "SantaLucia 1998 Eq. 8: ΔS([Na+]) = ΔS(1 M) + 0.368×N×ln[Na+], N = L−1 = 5, then Tm = ΔH / (ΔS + R ln(Ct/4)) − 273.15",
    tmExpected,
    r.tmC,
    1e-9,
    `hand-worked Tm = ${tmExpected.toFixed(6)} °C; ΔS_salt = ${dS_salt.toFixed(6)}`
  );
}

{
  // Self-complementary oligo: GCATGC (revcomp = GCATGC). x = 1, symmetry ΔS = −1.4
  // Stacks: GC, CA, AT, TG, GC
  // GC/CG −9.8 / −24.4
  // CA/GT −8.5 / −22.7
  // AT/TA −7.2 / −20.4
  // TG/AC = CA/GT −8.5 / −22.7
  // GC/CG −9.8 / −24.4
  // Init 5′ G and 3′ C: two G·C initiations: 0.1+0.1 / −2.8−2.8
  // Symmetry: 0 / −1.4
  // ΔH = −9.8−8.5−7.2−8.5−9.8 + 0.2 = −43.6 kcal/mol
  // ΔS(1 M) = −24.4−22.7−20.4−22.7−24.4 −5.6 −1.4 = −121.6 cal·K⁻¹·mol⁻¹
  const dH = -9.8 - 8.5 - 7.2 - 8.5 - 9.8 + 0.2;
  const dS = -24.4 - 22.7 - 20.4 - 22.7 - 24.4 - 5.6 - 1.4;
  check(
    "Hand-sum ΔH° of self-complementary GCATGC",
    "SantaLucia 1998 Table 2: five stacks + two G·C initiations + symmetry ΔH = 0 → −43.6 kcal/mol",
    -43.6,
    dH,
    1e-12
  );
  const r = tmSantaLucia1998("GCATGC", { ctMolPerL: 1e-4, sodiumMolPerL: 1 });
  check(
    "SantaLucia 1998 flags GCATGC as self-complementary (x = 1)",
    "Sequence equals its reverse complement; SantaLucia 1998 uses x = 1 and ΔS_sym = −1.4 cal·K⁻¹·mol⁻¹",
    1,
    r.x,
    0
  );
  check(
    "SantaLucia 1998 ΔH° of GCATGC",
    "Worked from Table 2 as above",
    -43.6,
    r.dH_kcal,
    1e-12
  );
  check(
    "SantaLucia 1998 ΔS°(1 M) of GCATGC including symmetry",
    "Worked: stack sum −114.6 + init −5.6 + symmetry −1.4 = −121.6 cal·K⁻¹·mol⁻¹",
    -121.6,
    r.dS_1M,
    1e-12
  );
  const tmExpected = (-43.6 * 1000) / (-121.6 + R_CAL * Math.log(1e-4 / 1)) - 273.15;
  check(
    "SantaLucia 1998 Tm of GCATGC at 1 M Na+, Ct = 100 µM",
    "Worked: Tm = −43600 / (−121.6 + 1.9872×ln(1×10⁻⁴)) − 273.15 °C",
    tmExpected,
    r.tmC,
    1e-9
  );
}

{
  // A 20-nt mixed primer used on OpenWetWare (values there are not used as
  // expected Tm because their salt/Ct were not stated). We still check a
  // fully worked 20-mer: AGAGAGAGAGAGAGAGAGAG
  // 10 × AG + 9 × GA, ends A and G.
  // AG/TC = CT/GA: −7.8 / −21.0  (10 of these)
  // GA/CT: −8.2 / −22.2           (9 of these)
  // Init A·T 2.3 / 4.1 + init G·C 0.1 / −2.8
  // ΔH = 10×(−7.8) + 9×(−8.2) + 2.4 = −78 − 73.8 + 2.4 = −149.4
  // ΔS = 10×(−21.0) + 9×(−22.2) + 4.1 − 2.8 = −210 − 199.8 + 1.3 = −408.5
  const r = tmSantaLucia1998("AGAGAGAGAGAGAGAGAGAG", {
    ctMolPerL: 1e-4,
    sodiumMolPerL: 1,
  });
  check(
    "SantaLucia 1998 ΔH° of (AG)₁₀",
    "Worked from Table 2: 10×AG + 9×GA + init A·T + init G·C = −149.4 kcal/mol",
    -149.4,
    r.dH_kcal,
    1e-12
  );
  check(
    "SantaLucia 1998 ΔS°(1 M) of (AG)₁₀",
    "Worked: 10×(−21.0) + 9×(−22.2) + 4.1 + (−2.8) = −408.5 cal·K⁻¹·mol⁻¹",
    -408.5,
    r.dS_1M,
    1e-12
  );
}

// ---------------------------------------------------------------------------
// Reagent preparation (solid mass and stock volume)
// ---------------------------------------------------------------------------
{
  const r = solidMass({
    finalConc: { value: 1, unit: "M" },
    volume: { value: 1, unit: "L" },
    mw: { value: 58.44, unit: "g/mol" },
  });
  check(
    "Solid: 1 M, MW 58.44 g/mol, 1 L → 58.44 g",
    "mass = c × V × MW = 1 mol·L⁻¹ × 1 L × 58.44 g·mol⁻¹ = 58.44 g. Same identity as the molarity calculator (58.44 g, MW 58.44, 1 L → 1 M inverted).",
    58.44,
    r.massG,
    1e-12
  );
  const viaMolarity = molaritySolve({
    mw: { value: 58.44, unit: "g/mol" },
    volume: { value: 1, unit: "L" },
    molarity: { value: 1, unit: "M" },
  });
  check(
    "Solid mass matches molaritySolve for the same inputs",
    "reagent solidMass is a wrapper around the existing molarity arithmetic",
    viaMolarity.massG,
    r.massG,
    0
  );
}

{
  const r = solidMass({
    finalConc: { value: 0.2, unit: "mM" },
    volume: { value: 1, unit: "mL" },
    mw: { value: 50, unit: "kDa" },
  });
  check(
    "Solid: 0.2 mM of 50 kDa in 1 mL → 10 mg",
    "Inverse of the existing molarity test (10 mg of 50 kDa in 1 mL → 0.2 mM): 0.0002 mol·L⁻¹ × 0.001 L × 50000 g·mol⁻¹ = 0.010 g",
    0.01,
    r.massG,
    1e-15
  );
}

{
  const prep = reagentPreparation({
    name: "1 M NaCl",
    finalVolume: { value: 1, unit: "L" },
    components: [
      {
        label: "NaCl",
        mode: "solid",
        finalConc: { value: 1, unit: "M" },
        mw: { value: 58.44, unit: "g/mol" },
      },
    ],
  });
  check(
    "Preparation, one solid: 1 M NaCl (MW 58.44) in 1 L",
    "Derived from mass = c × V × MW; no stock volumes, so V_water = V_final = 1 L",
    58.44,
    prep.components[0].massG,
    1e-12
  );
  check(
    "Preparation, solids only: water equals the final volume",
    "V_water = V_final − Σ V_stock, and there are no stock components, so water = 1 L",
    1,
    prep.waterL,
    1e-12
  );
}

{
  const r = stockVolume({
    stockConc: { value: 10, unit: "mM" },
    finalConc: { value: 1, unit: "mM" },
    finalVolume: { value: 100, unit: "uL" },
  });
  check(
    "Stock: 10 mM → 1 mM in 100 µL → 10 µL",
    "C1V1 = C2V2: V1 = (1 mM × 100 µL) / 10 mM = 10 µL, same as the dilution calculator example",
    10e-6,
    r.volumeL,
    1e-18
  );
}

{
  const prep = reagentPreparation({
    finalVolume: { value: 100, unit: "uL" },
    components: [
      {
        label: "stock A",
        mode: "stock",
        stockConc: { value: 10, unit: "mM" },
        finalConc: { value: 1, unit: "mM" },
      },
    ],
  });
  check(
    "Preparation, one stock: volume is 10 µL",
    "Same 10 mM → 1 mM in 100 µL case, via reagentPreparation",
    10e-6,
    prep.components[0].volumeL,
    1e-18
  );
  check(
    "Preparation, one stock: water = 100 − 10 = 90 µL",
    "V_water = V_final − Σ V_stock = 100 µL − 10 µL = 90 µL",
    90e-6,
    prep.waterL,
    1e-18
  );
}

{
  // Multi-component, mixed solid + two stocks, including M vs mM conversion.
  // Final 100 mL.
  // Solid NaCl 50 mM, MW 58.44: 0.05 mol·L⁻¹ × 0.1 L × 58.44 = 0.2922 g
  // Stock A: 10 mM → 1 mM → 10 mL
  // Stock B: 5 M → 150 mM → 3 mL
  // Water = 100 − 10 − 3 = 87 mL
  const prep = reagentPreparation({
    name: "worked mixed prep",
    finalVolume: { value: 100, unit: "mL" },
    components: [
      {
        label: "NaCl",
        mode: "solid",
        finalConc: { value: 50, unit: "mM" },
        mw: { value: 58.44, unit: "g/mol" },
      },
      {
        label: "A",
        mode: "stock",
        stockConc: { value: 10, unit: "mM" },
        finalConc: { value: 1, unit: "mM" },
      },
      {
        label: "B",
        mode: "stock",
        stockConc: { value: 5, unit: "M" },
        finalConc: { value: 150, unit: "mM" },
      },
    ],
  });
  check(
    "Multi-component: solid NaCl mass in 100 mL at 50 mM",
    "Derived: 0.05 mol·L⁻¹ × 0.100 L × 58.44 g·mol⁻¹ = 0.2922 g. This is arithmetic only, not a named buffer recipe.",
    0.2922,
    prep.components[0].massG,
    1e-12
  );
  check(
    "Multi-component: stock A 10 mM → 1 mM in 100 mL",
    "Derived: V = (1/10) × 100 mL = 10 mL",
    0.01,
    prep.components[1].volumeL,
    1e-15
  );
  check(
    "Multi-component: stock B 5 M → 150 mM in 100 mL",
    "Derived with explicit molar unit conversion: (0.150 mol·L⁻¹ × 0.100 L) / 5 mol·L⁻¹ = 0.003 L = 3 mL",
    0.003,
    prep.components[2].volumeL,
    1e-15
  );
  check(
    "Multi-component: water = V_final − Σ V_stock",
    "Derived: 100 mL − (10 mL + 3 mL) = 87 mL. The solid does not contribute a liquid volume.",
    0.087,
    prep.waterL,
    1e-15
  );
  check(
    "Multi-component: water plus stock volumes equals the final volume",
    "Derived: 10 + 3 + 87 = 100 mL",
    0.1,
    prep.waterL + prep.totalStockVolumeL,
    1e-15
  );
  check(
    "Multi-component: remainder is not flagged as overflow",
    "87 mL is positive",
    0,
    prep.waterOverflow ? 1 : 0,
    0
  );
}

{
  // Negative remainder, not clamped: 10 mM → 8 mM and 10 mM → 5 mM in 100 µL
  // 80 µL + 50 µL = 130 µL; water = 100 − 130 = −30 µL
  const prep = reagentPreparation({
    finalVolume: { value: 100, unit: "uL" },
    components: [
      {
        label: "A",
        mode: "stock",
        stockConc: { value: 10, unit: "mM" },
        finalConc: { value: 8, unit: "mM" },
      },
      {
        label: "B",
        mode: "stock",
        stockConc: { value: 10, unit: "mM" },
        finalConc: { value: 5, unit: "mM" },
      },
    ],
  });
  check(
    "Negative remainder: water is −30 µL and is not clamped",
    "Derived: V_stock = 80 µL + 50 µL = 130 µL; V_water = 100 − 130 = −30 µL. Flagged, not rescaled.",
    -30e-6,
    prep.waterL,
    1e-18
  );
  check(
    "Negative remainder is flagged as overflow",
    "waterOverflow is true; the two stock volumes remain 80 µL and 50 µL",
    1,
    prep.waterOverflow &&
      Math.abs(prep.components[0].volumeL - 80e-6) < 1e-18 &&
      Math.abs(prep.components[1].volumeL - 50e-6) < 1e-18
      ? 1
      : 0,
    0
  );
}

{
  const prep = reagentPreparation({
    finalVolume: { value: 100, unit: "mL" },
    components: [
      {
        label: "NaCl",
        mode: "solid",
        finalConc: { value: 1, unit: "M" },
        // MW omitted
      },
    ],
  });
  check(
    "Missing formula weight: solid mass is not invented",
    "MW was not supplied, so massG is null and the missing list names formula weight",
    0,
    prep.components[0].massG == null &&
      prep.components[0].missing.some((m) => m.includes("formula weight"))
      ? 0
      : 1,
    0
  );
}

{
  const prep = reagentPreparation({
    finalVolume: { value: 100, unit: "uL" },
    components: [
      {
        label: "A",
        mode: "stock",
        stockConc: { value: 10, unit: "mM" },
        finalConc: { value: 1, unit: "mM" },
      },
      {
        label: "B",
        mode: "stock",
        finalConc: { value: 1, unit: "mM" },
        // C1 omitted
      },
    ],
  });
  check(
    "Missing stock concentration: that volume is not invented",
    "Component B has no C1, so its volumeL is null",
    0,
    prep.components[1].volumeL == null &&
      prep.components[1].missing.some((m) => m.includes("stock concentration"))
      ? 0
      : 1,
    0
  );
  check(
    "Missing stock concentration: water is not invented",
    "V_water is null until every stock volume is known, even though A is 10 µL",
    0,
    prep.waterL == null && Math.abs(prep.components[0].volumeL - 10e-6) < 1e-18 ? 0 : 1,
    0
  );
}

expectThrow(
  "Stock volume rejects C2 > C1",
  "C1V1 = C2V2 is a dilution identity; concentrating is out of scope",
  () =>
    stockVolume({
      stockConc: { value: 1, unit: "mM" },
      finalConc: { value: 2, unit: "mM" },
      finalVolume: { value: 10, unit: "mL" },
    }),
  "concentration, not a dilution"
);

// ---------------------------------------------------------------------------
// Posted recipes: validate, build, serialize, parse, and remove
// ---------------------------------------------------------------------------

function flag(ok) {
  return ok ? 0 : 1;
}

function naclPrep() {
  return reagentPreparation({
    name: "1 M NaCl",
    finalVolume: { value: 1, unit: "L" },
    components: [
      {
        label: "NaCl",
        mode: "solid",
        finalConc: { value: 1, unit: "M" },
        mw: { value: 58.44, unit: "g/mol" },
      },
    ],
  });
}

function mixedPrep() {
  return reagentPreparation({
    name: "worked mixed prep",
    finalVolume: { value: 100, unit: "mL" },
    components: [
      {
        label: "NaCl",
        mode: "solid",
        finalConc: { value: 50, unit: "mM" },
        mw: { value: 58.44, unit: "g/mol" },
      },
      {
        label: "A",
        mode: "stock",
        stockConc: { value: 10, unit: "mM" },
        finalConc: { value: 1, unit: "mM" },
      },
      {
        label: "B",
        mode: "stock",
        stockConc: { value: 5, unit: "M" },
        finalConc: { value: 150, unit: "mM" },
      },
    ],
  });
}

function overflowPrep() {
  // 80 µL + 50 µL = 130 µL in 100 µL; water = −30 µL, not rescaled
  return reagentPreparation({
    finalVolume: { value: 100, unit: "uL" },
    components: [
      {
        label: "A",
        mode: "stock",
        stockConc: { value: 10, unit: "mM" },
        finalConc: { value: 8, unit: "mM" },
      },
      {
        label: "B",
        mode: "stock",
        stockConc: { value: 10, unit: "mM" },
        finalConc: { value: 5, unit: "mM" },
      },
    ],
  });
}

{
  const v = postedRecipeValidation(naclPrep(), { name: "" });
  check(
    "Post validation rejects a missing preparation name",
    "A name is required; values are not invented",
    0,
    flag(!v.ok && v.missing.includes("preparation name")),
    0
  );
}

{
  const v = postedRecipeValidation(naclPrep(), { name: "   \t  " });
  check(
    "Post validation rejects a whitespace-only preparation name",
    "Trimmed name is empty, so the post is rejected",
    0,
    flag(!v.ok && v.missing.includes("preparation name")),
    0
  );
}

{
  const v = postedRecipeValidation(null, { name: "named" });
  check(
    "Post validation rejects a missing calculated preparation",
    "Nothing is posted if the calculator has no result",
    0,
    flag(!v.ok && v.missing.includes("calculated preparation")),
    0
  );
}

{
  const incompleteSolid = reagentPreparation({
    finalVolume: { value: 100, unit: "mL" },
    components: [
      {
        label: "NaCl",
        mode: "solid",
        finalConc: { value: 1, unit: "M" },
        // MW omitted
      },
    ],
  });
  const v = postedRecipeValidation(incompleteSolid, { name: "incomplete solid" });
  check(
    "Post validation rejects a solid component with no formula weight",
    "Mass is not invented; missing formula weight is reported",
    0,
    flag(
      !v.ok &&
        v.missing.some((m) => m.includes("NaCl") && m.includes("formula weight"))
    ),
    0
  );
}

{
  const incompleteStock = reagentPreparation({
    finalVolume: { value: 100, unit: "uL" },
    components: [
      {
        label: "A",
        mode: "stock",
        stockConc: { value: 10, unit: "mM" },
        finalConc: { value: 1, unit: "mM" },
      },
      {
        label: "B",
        mode: "stock",
        finalConc: { value: 1, unit: "mM" },
        // C1 omitted
      },
    ],
  });
  const v = postedRecipeValidation(incompleteStock, { name: "incomplete stock" });
  check(
    "Post validation rejects a stock component with no C1",
    "Volume is not invented; water is also unknown until every stock volume is known",
    0,
    flag(
      !v.ok &&
        v.missing.some((m) => m.includes("B") && m.includes("stock concentration")) &&
        v.missing.some((m) => m.includes("water"))
    ),
    0
  );
}

{
  const v = postedRecipeValidation(naclPrep(), { name: "1 M NaCl" });
  check(
    "Post validation accepts a complete named solid preparation",
    "1 M NaCl, MW 58.44, 1 L: name, final volume, mass, and water are all known",
    1,
    flag(v.ok && v.missing.length === 0) === 0 ? 1 : 0,
    0
  );
}

{
  const v = postedRecipeValidation(overflowPrep(), { name: "overflow mix" });
  check(
    "Post validation allows a complete preparation with negative water",
    "Inputs are complete; overflow is flagged later, not treated as missing",
    1,
    v.ok ? 1 : 0,
    0
  );
}

expectThrow(
  "buildPostedRecipe throws when the name is missing",
  "Does not invent a name or post an incomplete recipe",
  () => buildPostedRecipe(naclPrep(), { name: "" }),
  "Cannot post recipe:"
);

expectThrow(
  "buildPostedRecipe throws when a component input is missing",
  "Does not invent a formula weight",
  () =>
    buildPostedRecipe(
      reagentPreparation({
        finalVolume: { value: 1, unit: "L" },
        components: [
          {
            label: "NaCl",
            mode: "solid",
            finalConc: { value: 1, unit: "M" },
          },
        ],
      }),
      { name: "no MW" }
    ),
  "Cannot post recipe:"
);

{
  const recipe = buildPostedRecipe(naclPrep(), {
    name: "1 M NaCl",
    id: "r-nacl",
    postedAt: "2026-12-03T06:00:00.000Z",
  });
  check(
    "Posted 1 M NaCl recipe stores mass 58.44 g",
    "Derived from mass = c × V × MW = 1 mol·L⁻¹ × 1 L × 58.44 g·mol⁻¹",
    58.44,
    recipe.components[0].massG,
    1e-12
  );
  check(
    "Posted 1 M NaCl recipe stores water 1 L",
    "No stock volumes, so V_water = V_final = 1 L",
    1,
    recipe.waterL,
    1e-12
  );
  check(
    "Posted 1 M NaCl recipe stores the supplied final volume",
    "finalVolume is 1 L",
    1,
    recipe.finalVolume.value === 1 && recipe.finalVolume.unit === "L" ? 1 : 0,
    0
  );
  check(
    "Posted recipe origin is user-posted-local, not a cited published source",
    "POSTED_RECIPE_ORIGIN; originLabel states it is user-posted on this browser",
    0,
    flag(
      recipe.origin === POSTED_RECIPE_ORIGIN &&
        recipe.origin === "user-posted-local" &&
        recipe.originLabel === POSTED_RECIPE_ORIGIN_LABEL &&
        /user-posted/i.test(recipe.originLabel) &&
        /not a cited published source/i.test(recipe.originLabel)
    ),
    0
  );
  check(
    "buildPostedRecipe keeps the supplied id and postedAt",
    "Tests pass id r-nacl and postedAt 2026-12-03T06:00:00.000Z",
    0,
    flag(recipe.id === "r-nacl" && recipe.postedAt === "2026-12-03T06:00:00.000Z"),
    0
  );
  check(
    "Posted 1 M NaCl recipe records the solid mode and inputs",
    "Mode solid; c = 1 M; MW = 58.44 g/mol",
    0,
    flag(
      recipe.name === "1 M NaCl" &&
        recipe.components[0].label === "NaCl" &&
        recipe.components[0].mode === "solid" &&
        recipe.components[0].finalConc.value === 1 &&
        recipe.components[0].finalConc.unit === "M" &&
        recipe.components[0].mw.value === 58.44 &&
        recipe.components[0].mw.unit === "g/mol"
    ),
    0
  );
  check(
    "Posted 1 M NaCl recipe is not flagged as water overflow",
    "Water is +1 L",
    0,
    recipe.waterOverflow ? 1 : 0,
    0
  );

  const text = postedRecipePlainText(recipe);
  check(
    "Plain-text export includes name, volume, mass, water, total, and local origin",
    "Copy/download text is built from the posted object; no invented values",
    0,
    flag(
      text.includes("Name: 1 M NaCl") &&
        text.includes("Final volume: 1 L") &&
        text.includes("NaCl") &&
        text.includes("Solid / from formula weight") &&
        text.includes("c = 1 M") &&
        text.includes("MW = 58.44 g/mol") &&
        text.includes("mass = 58.44 g") &&
        text.includes("Water / diluent: 1 L") &&
        text.includes("Total volume: 1 L") &&
        text.includes(POSTED_RECIPE_ORIGIN_LABEL) &&
        text.includes("Posted: 2026-12-03T06:00:00.000Z") &&
        !text.includes("NEGATIVE")
    ),
    0
  );

  const parsedJson = JSON.parse(postedRecipeJSON(recipe));
  check(
    "JSON export round-trips the posted recipe object",
    "postedRecipeJSON is pretty-printed JSON of the same object",
    0,
    flag(
      parsedJson.id === "r-nacl" &&
        parsedJson.name === "1 M NaCl" &&
        parsedJson.origin === "user-posted-local" &&
        parsedJson.components[0].massG === recipe.components[0].massG &&
        parsedJson.waterL === 1
    ),
    0
  );
}

{
  const recipe = buildPostedRecipe(mixedPrep(), { name: "worked mixed prep", id: "r-mixed" });
  check(
    "Posted mixed recipe: solid NaCl mass is 0.2922 g",
    "Same arithmetic as the mixed preparation test: 0.05 mol·L⁻¹ × 0.100 L × 58.44",
    0.2922,
    recipe.components[0].massG,
    1e-12
  );
  check(
    "Posted mixed recipe: stock A volume is 10 mL",
    "V = (1/10) × 100 mL = 10 mL",
    0.01,
    recipe.components[1].volumeL,
    1e-15
  );
  check(
    "Posted mixed recipe: stock B volume is 3 mL",
    "(0.150 × 0.100) / 5 = 0.003 L",
    0.003,
    recipe.components[2].volumeL,
    1e-15
  );
  check(
    "Posted mixed recipe: water is 87 mL",
    "100 mL − (10 mL + 3 mL) = 87 mL",
    0.087,
    recipe.waterL,
    1e-15
  );
  check(
    "Posted mixed recipe records both modes and the unscaled total",
    "One solid and two stocks; waterOverflow is false; total is 100 mL",
    0,
    flag(
      recipe.components[0].mode === "solid" &&
        recipe.components[1].mode === "stock" &&
        recipe.components[2].mode === "stock" &&
        recipe.components[1].stockConc.value === 10 &&
        recipe.components[1].stockConc.unit === "mM" &&
        recipe.components[2].stockConc.unit === "M" &&
        recipe.finalVolume.value === 100 &&
        recipe.finalVolume.unit === "mL" &&
        recipe.waterOverflow === false
    ),
    0
  );

  const text = postedRecipePlainText(recipe);
  check(
    "Plain-text mixed recipe reports stock volumes in the final-volume unit",
    "V_stock A = 10 mL, V_stock B = 3 mL, water = 87 mL, total = 100 mL",
    0,
    flag(
      text.includes("V_stock = 10 mL") &&
        text.includes("V_stock = 3 mL") &&
        text.includes("Water / diluent: 87 mL") &&
        text.includes("Total volume: 100 mL") &&
        text.includes("mass = 292.2 mg")
    ),
    0
  );
}

{
  const recipe = buildPostedRecipe(overflowPrep(), { name: "overflow mix", id: "r-overflow" });
  check(
    "Posted overflow recipe keeps water at −30 µL",
    "V_water = 100 − 80 − 50 = −30 µL; not clamped and not rescaled",
    -30e-6,
    recipe.waterL,
    1e-18
  );
  check(
    "Posted overflow recipe keeps the unscaled stock volumes",
    "A remains 80 µL and B remains 50 µL; waterOverflow is true",
    1,
    recipe.waterOverflow &&
      Math.abs(recipe.components[0].volumeL - 80e-6) < 1e-18 &&
      Math.abs(recipe.components[1].volumeL - 50e-6) < 1e-18
      ? 1
      : 0,
    0
  );
  const text = postedRecipePlainText(recipe);
  check(
    "Plain-text overflow recipe flags the negative water and does not rescale",
    "Water is −30 µL and the text states amounts were not rescaled",
    0,
    flag(
      text.includes("Water / diluent: -30 µL") &&
        text.includes("NEGATIVE") &&
        text.includes("not rescaled") &&
        text.includes("V_stock = 80 µL") &&
        text.includes("V_stock = 50 µL") &&
        text.includes("Total volume: 100 µL")
    ),
    0
  );
}

{
  const a = buildPostedRecipe(naclPrep(), { name: "1 M NaCl", id: "r-a" });
  const b = buildPostedRecipe(mixedPrep(), { name: "worked mixed prep", id: "r-b" });
  const fromString = parsePostedRecipeList(JSON.stringify([a, b]));
  check(
    "parsePostedRecipeList accepts a JSON string of valid user-posted recipes",
    "Two complete recipes, origin user-posted-local",
    2,
    fromString.length === 2 && fromString[0].id === "r-a" && fromString[1].id === "r-b"
      ? 2
      : fromString.length,
    0
  );
  const fromArray = parsePostedRecipeList([a, b]);
  check(
    "parsePostedRecipeList accepts an already-parsed array",
    "Same two recipes passed as objects",
    2,
    fromArray.length,
    0
  );
}

{
  check(
    "parsePostedRecipeList returns [] for empty or invalid JSON",
    "Empty string, whitespace, and '{not json' do not invent a list",
    0,
    flag(
      parsePostedRecipeList("").length === 0 &&
        parsePostedRecipeList("   ").length === 0 &&
        parsePostedRecipeList("{not json").length === 0 &&
        parsePostedRecipeList(null).length === 0 &&
        parsePostedRecipeList({ name: "nope" }).length === 0
    ),
    0
  );
}

{
  const good = buildPostedRecipe(naclPrep(), { name: "1 M NaCl", id: "r-good" });
  const wrongOrigin = { ...good, id: "r-published", origin: "published-source" };
  const noName = { ...good, id: "r-noname", name: "   " };
  const badSolid = {
    ...good,
    id: "r-bad-solid",
    components: [{ label: "NaCl", mode: "solid", massG: null }],
  };
  const parsed = parsePostedRecipeList([good, wrongOrigin, noName, badSolid, 42, null]);
  check(
    "parsePostedRecipeList keeps only complete user-posted recipes",
    "Skips wrong origin, blank name, missing mass, and non-objects; does not invent replacements",
    1,
    parsed.length === 1 && parsed[0].id === "r-good" ? 1 : parsed.length,
    0
  );
}

{
  const overflow = buildPostedRecipe(overflowPrep(), { name: "overflow mix", id: "r-ov" });
  const parsed = parsePostedRecipeList(JSON.stringify([overflow]));
  check(
    "parsePostedRecipeList keeps a complete overflow recipe with negative water",
    "Negative waterL is finite and allowed; the list is not emptied",
    -30e-6,
    parsed.length === 1 ? parsed[0].waterL : NaN,
    1e-18
  );
}

{
  const a = buildPostedRecipe(naclPrep(), { name: "1 M NaCl", id: "r-a" });
  const b = buildPostedRecipe(mixedPrep(), { name: "worked mixed prep", id: "r-b" });
  const removed = removePostedRecipe([a, b], "r-a");
  check(
    "removePostedRecipe drops only the matching id",
    "r-a removed; r-b remains; the original array is not required to mutate",
    1,
    removed.length === 1 && removed[0].id === "r-b" && [a, b].length === 2 ? 1 : 0,
    0
  );
  const empty = removePostedRecipe(removed, "r-b");
  check(
    "removePostedRecipe of the last item returns an empty list",
    "The UI restores the empty state from an empty list",
    0,
    empty.length,
    0
  );
  check(
    "removePostedRecipe of a missing id leaves the list unchanged in length",
    "Unknown id is a no-op on membership",
    2,
    removePostedRecipe([a, b], "r-missing").length,
    0
  );
  check(
    "removePostedRecipe of a non-array returns []",
    "Corrupt storage is treated as empty, not invented recipes",
    0,
    removePostedRecipe(null, "r-a").length,
    0
  );
}


// ---------------------------------------------------------------------------
// Recipe navigation: article ids and jump-link items
// ---------------------------------------------------------------------------

{
  check(
    "recipeArticleId prefixes a bare posted id",
    "User-posted id r-nacl becomes the article id recipe-r-nacl",
    0,
    flag(recipeArticleId({ id: "r-nacl" }) === "recipe-r-nacl"),
    0
  );
  check(
    "recipeArticleId does not double-prefix an id that already starts with recipe-",
    "A public/cited article id recipe-pbs is reused as recipe-pbs",
    0,
    flag(recipeArticleId({ id: "recipe-pbs" }) === "recipe-pbs"),
    0
  );
  check(
    "recipeArticleId sanitizes characters that are not valid in an HTML id",
    "r foo! becomes recipe-rfoo; empty or symbol-only ids are rejected, not invented",
    0,
    flag(
      recipeArticleId({ id: "r foo!" }) === "recipe-rfoo" &&
        recipeArticleId(null) === "" &&
        recipeArticleId({ id: "!!" }) === "" &&
        recipeArticleId({ articleId: "recipe-custom", id: "r-x" }) === "recipe-custom"
    ),
    0
  );
}

{
  check(
    "recipeNavItems of an empty or invalid list is []",
    "No placeholder names are invented for an empty Recipes column",
    0,
    flag(
      recipeNavItems([]).length === 0 &&
        recipeNavItems(null).length === 0 &&
        recipeNavItems(undefined).length === 0 &&
        !recipeNavItems([]).some((item) => item.label)
    ),
    0
  );
}

{
  const items = recipeNavItems([
    { id: "r-nacl", name: "1 M NaCl" },
  ]);
  check(
    "recipeNavItems of one named recipe: id, label, and href",
    "href is # plus the stable article id",
    1,
    items.length === 1 &&
      items[0].id === "recipe-r-nacl" &&
      items[0].label === "1 M NaCl" &&
      items[0].href === "#recipe-r-nacl"
      ? 1
      : 0,
    0
  );
}

{
  const items = recipeNavItems([
    { id: "recipe-pbs", name: "PBS" },
    { id: "r-nacl", name: "1 M NaCl" },
  ]);
  check(
    "recipeNavItems includes public/cited and user-posted recipes, in order",
    "Public id recipe-pbs is not rewritten; posted r-nacl becomes recipe-r-nacl",
    2,
    items.length === 2 &&
      items[0].id === "recipe-pbs" &&
      items[0].href === "#recipe-pbs" &&
      items[0].label === "PBS" &&
      items[1].id === "recipe-r-nacl" &&
      items[1].href === "#recipe-r-nacl" &&
      items[1].label === "1 M NaCl"
      ? 2
      : items.length,
    0
  );
}

{
  const items = recipeNavItems([
    { id: "r-a", name: "1 M NaCl" },
    { id: "r-b", name: "1 M NaCl" },
  ]);
  check(
    "recipeNavItems disambiguates duplicate names but keeps unique hrefs",
    "Both entries are listed as 1 M NaCl (1) and 1 M NaCl (2); links go to recipe-r-a and recipe-r-b",
    0,
    flag(
      items.length === 2 &&
        items[0].label === "1 M NaCl (1)" &&
        items[1].label === "1 M NaCl (2)" &&
        items[0].href === "#recipe-r-a" &&
        items[1].href === "#recipe-r-b" &&
        items[0].href !== items[1].href
    ),
    0
  );
}

{
  const items = recipeNavItems([
    { id: "r-keep", name: "Kept" },
    { id: "r-blank", name: "   " },
    { name: "No id" },
    { id: "!!", name: "No usable id" },
    null,
    { id: "r-keep", name: "Duplicate id ignored" },
    { id: "r-two", name: "Second" },
  ]);
  check(
    "recipeNavItems skips blank names, unusable ids, and duplicate ids; does not invent replacements",
    "Only Kept and Second remain, in that order",
    2,
    items.length === 2 &&
      items[0].label === "Kept" &&
      items[0].href === "#recipe-r-keep" &&
      items[1].label === "Second" &&
      items[1].href === "#recipe-r-two"
      ? 2
      : items.length,
    0
  );
}

{
  const prep = reagentPreparation({
    name: "1 M NaCl",
    finalVolume: { value: 1, unit: "L" },
    components: [
      {
        label: "NaCl",
        mode: "solid",
        finalConc: { value: 1, unit: "M" },
        mw: { value: 58.44, unit: "g/mol" },
      },
    ],
  });
  const recipe = buildPostedRecipe(prep, { name: "1 M NaCl", id: "r-nacl" });
  const items = recipeNavItems([recipe]);
  check(
    "recipeNavItems href matches recipeArticleId of a built posted recipe",
    "The nav link target is the same stable id the article uses",
    0,
    flag(
      items.length === 1 &&
        items[0].id === recipeArticleId(recipe) &&
        items[0].href === `#${recipeArticleId(recipe)}` &&
        items[0].label === "1 M NaCl"
    ),
    0
  );
}


// ---------------------------------------------------------------------------
// Published public recipes (data/recipes): recompute from the supplied JSON
// ---------------------------------------------------------------------------

function loadPublishedRecipe(filename) {
  return JSON.parse(
    readFileSync(new URL(`../data/recipes/${filename}`, import.meta.url), "utf8")
  );
}

function recomputePublishedRecipe(recipe) {
  return reagentPreparation({
    name: recipe.name,
    finalVolume: recipe.finalVolume,
    components: recipe.components.map((row) => ({
      label: row.label,
      mode: row.mode,
      finalConc: row.finalConc,
      stockConc: row.stockConc,
      mw: row.mw,
    })),
  });
}

{
  const recipe = loadPublishedRecipe("san-digestion-buffer.json");
  const prep = recomputePublishedRecipe(recipe);
  check(
    "Published SAN digestion buffer: identity and 20 mL final volume",
    "data/recipes/san-digestion-buffer.json, id r-mx7638h8-9s5n1d, as supplied",
    20,
    recipe.id === "r-mx7638h8-9s5n1d" &&
      recipe.name === "SAN digestion buffer" &&
      recipe.finalVolume.value === 20 &&
      recipe.finalVolume.unit === "mL"
      ? 20
      : 0,
    0
  );
  check(
    "Published SAN digestion buffer: NaCl 5 M → 500 mM in 20 mL is 2 mL",
    "V = (500 mM × 20 mL) / 5 M = 2 mL, via stockVolume / reagentPreparation",
    0.002,
    prep.components[0].volumeL,
    1e-18
  );
  check(
    "Published SAN digestion buffer: Tris 1 M → 40 mM in 20 mL is 0.8 mL",
    "V = (40 mM × 20 mL) / 1 M = 0.8 mL",
    0.0008,
    prep.components[1].volumeL,
    1e-18
  );
  check(
    "Published SAN digestion buffer: MgCl2*6H2O 1 M → 10 mM in 20 mL is 0.2 mL",
    "V = (10 mM × 20 mL) / 1 M = 0.2 mL; label kept as supplied",
    0.0002,
    prep.components[2].volumeL,
    1e-18
  );
  check(
    "Published SAN digestion buffer: water is 17 mL",
    "V_water = 20 − (2 + 0.8 + 0.2) = 17 mL",
    0.017,
    prep.waterL,
    1e-18
  );
  check(
    "Published SAN digestion buffer: recomputed amounts match the supplied JSON",
    "No composition was invented or altered",
    0,
    flag(
      Math.abs(prep.components[0].volumeL - recipe.components[0].volumeL) < 1e-18 &&
        Math.abs(prep.components[1].volumeL - recipe.components[1].volumeL) < 1e-18 &&
        Math.abs(prep.components[2].volumeL - recipe.components[2].volumeL) < 1e-18 &&
        Math.abs(prep.waterL - recipe.waterL) < 1e-18 &&
        recipe.components[2].label === "MgCl2*6H2O"
    ),
    0
  );
}

{
  const recipe = loadPublishedRecipe("5x-iso-buffer.json");
  const prep = recomputePublishedRecipe(recipe);
  check(
    "Published 5X ISO Buffer: identity and 6 mL final volume",
    "data/recipes/5x-iso-buffer.json, id r-mx76jyac-dfm4wf, as supplied",
    6,
    recipe.id === "r-mx76jyac-dfm4wf" &&
      recipe.name === "5X ISO Buffer" &&
      recipe.finalVolume.value === 6 &&
      recipe.finalVolume.unit === "mL"
      ? 6
      : 0,
    0
  );
  check(
    "Published 5X ISO Buffer: Tris-HCl pH 7.5 1 M → 500 mM in 6 mL is 3 mL",
    "V = (500 mM × 6 mL) / 1 M = 3 mL",
    0.003,
    prep.components[0].volumeL,
    1e-18
  );
  check(
    "Published 5X ISO Buffer: MgCl2*H2O 1 M → 50 mM in 6 mL is 0.3 mL",
    "V = (50 mM × 6 mL) / 1 M = 0.3 mL; label kept as supplied",
    0.0003,
    prep.components[1].volumeL,
    1e-16
  );
  check(
    "Published 5X ISO Buffer: dNTP mix 100 mM → 4 mM in 6 mL is 0.24 mL",
    "V = (4 mM × 6 mL) / 100 mM = 0.24 mL",
    0.00024,
    prep.components[2].volumeL,
    1e-18
  );
  check(
    "Published 5X ISO Buffer: DTT 1 M → 50 mM in 6 mL is 0.3 mL",
    "V = (50 mM × 6 mL) / 1 M = 0.3 mL",
    0.0003,
    prep.components[3].volumeL,
    1e-16
  );
  check(
    "Published 5X ISO Buffer: PEG-8000 31.25 mM, MW 8000, in 6 mL is 1.5 g",
    "mass = 0.03125 mol·L⁻¹ × 0.006 L × 8000 g·mol⁻¹ = 1.5 g, via solidMass / reagentPreparation",
    1.5,
    prep.components[4].massG,
    1e-12
  );
  check(
    "Published 5X ISO Buffer: NAD 100 mM → 5 mM in 6 mL is 0.3 mL",
    "V = (5 mM × 6 mL) / 100 mM = 0.3 mL",
    0.0003,
    prep.components[5].volumeL,
    1e-16
  );
  check(
    "Published 5X ISO Buffer: water is 1.86 mL",
    "V_water = 6 − (3 + 0.3 + 0.24 + 0.3 + 0.3) = 1.86 mL; PEG-8000 is a solid and does not contribute volume",
    0.00186,
    prep.waterL,
    1e-15
  );
  check(
    "Published 5X ISO Buffer: recomputed amounts match the supplied JSON",
    "No composition was invented or altered",
    0,
    flag(
      Math.abs(prep.components[0].volumeL - recipe.components[0].volumeL) < 1e-18 &&
        Math.abs(prep.components[1].volumeL - recipe.components[1].volumeL) < 1e-18 &&
        Math.abs(prep.components[2].volumeL - recipe.components[2].volumeL) < 1e-18 &&
        Math.abs(prep.components[3].volumeL - recipe.components[3].volumeL) < 1e-18 &&
        Math.abs(prep.components[4].massG - recipe.components[4].massG) < 1e-18 &&
        Math.abs(prep.components[5].volumeL - recipe.components[5].volumeL) < 1e-18 &&
        Math.abs(prep.waterL - recipe.waterL) < 1e-18 &&
        recipe.components[1].label === "MgCl2*H2O"
    ),
    0
  );
}

{
  const recipe = loadPublishedRecipe("2x-gibson-assembly-mm.json");
  const prep = recomputePublishedRecipe(recipe);
  check(
    "Published 2X Gibson Assembly MM: identity and 1.2 mL final volume",
    "data/recipes/2x-gibson-assembly-mm.json, id r-mx76se2t-stf336, as supplied",
    1.2,
    recipe.id === "r-mx76se2t-stf336" &&
      recipe.name === "2X Gibson Assembly MM" &&
      recipe.finalVolume.value === 1.2 &&
      recipe.finalVolume.unit === "mL"
      ? 1.2
      : 0,
    0
  );
  check(
    "Published 2X Gibson Assembly MM: 5X ISO Buffer 5× → 2× in 1.2 mL is 0.48 mL",
    "V = (2 / 5) × 1.2 mL = 0.48 mL; fold-X units as entered",
    0.00048,
    prep.components[0].volumeL,
    1e-16
  );
  check(
    "Published 2X Gibson Assembly MM: T5 exonuclease 10× → 0.008× in 1.2 mL is 0.96 µL",
    "V = (0.008 / 10) × 1.2 mL = 0.00096 mL = 0.96 µL. Stock 10 U/µL was entered as 10×; that encoding is kept as supplied.",
    9.6e-7,
    prep.components[1].volumeL,
    1e-18
  );
  check(
    "Published 2X Gibson Assembly MM: Phusion 2× → 0.05× in 1.2 mL is 0.03 mL",
    "V = (0.05 / 2) × 1.2 mL = 0.03 mL. Label 2 U/µL Phusion polymerase kept as supplied.",
    0.00003,
    prep.components[2].volumeL,
    1e-16
  );
  check(
    "Published 2X Gibson Assembly MM: Taq ligase 40× → 8× in 1.2 mL is 0.24 mL",
    "V = (8 / 40) × 1.2 mL = 0.24 mL. Label 40 U/µL Taq ligase kept as supplied.",
    0.00024,
    prep.components[3].volumeL,
    1e-16
  );
  check(
    "Published 2X Gibson Assembly MM: water is 0.44904 mL",
    "V_water = 1.2 − (0.48 + 0.00096 + 0.03 + 0.24) = 0.44904 mL",
    0.00044904,
    prep.waterL,
    1e-16
  );
  check(
    "Published 2X Gibson Assembly MM: enzyme components keep fold-X inputs as entered",
    "C1/C2 units are X; labels carry U/µL. This is the user’s encoding, not a cited unit conversion.",
    0,
    flag(
      recipe.components[1].label === "10 U/\u03bcl T5 exonuclease" &&
        recipe.components[1].stockConc.value === 10 &&
        recipe.components[1].stockConc.unit === "X" &&
        recipe.components[1].finalConc.value === 0.008 &&
        recipe.components[1].finalConc.unit === "X" &&
        recipe.components[2].stockConc.unit === "X" &&
        recipe.components[2].finalConc.value === 0.05 &&
        recipe.components[3].stockConc.value === 40 &&
        recipe.components[3].finalConc.value === 8 &&
        Math.abs(prep.components[0].volumeL - recipe.components[0].volumeL) < 1e-18 &&
        Math.abs(prep.components[1].volumeL - recipe.components[1].volumeL) < 1e-18 &&
        Math.abs(prep.components[2].volumeL - recipe.components[2].volumeL) < 1e-18 &&
        Math.abs(prep.components[3].volumeL - recipe.components[3].volumeL) < 1e-18 &&
        Math.abs(prep.waterL - recipe.waterL) < 1e-18
    ),
    0
  );
}

{
  const recipe = loadPublishedRecipe("30-percent-sucrose-buffer.json");
  const prep = recomputePublishedRecipe(recipe);
  check(
    "Published 30% Sucrose buffer: identity and 100 mL final volume",
    "data/recipes/30-percent-sucrose-buffer.json, id r-mx7c3qoc-nluwng, as supplied",
    100,
    recipe.id === "r-mx7c3qoc-nluwng" &&
      recipe.name === "30% Sucrose buffer" &&
      recipe.finalVolume.value === 100 &&
      recipe.finalVolume.unit === "mL"
      ? 100
      : 0,
    0
  );
  check(
    "Published 30% Sucrose buffer: Sucrose 876.5 mM, MW 342.3, in 100 mL is 30.002595 g",
    "mass = 0.8765 mol·L⁻¹ × 0.100 L × 342.3 g·mol⁻¹ = 30.002595 g, via solidMass / reagentPreparation",
    30.002595,
    prep.components[0].massG,
    1e-12
  );
  check(
    "Published 30% Sucrose buffer: 5M NaCl 5 M → 100 mM in 100 mL is 2 mL",
    "V = (100 mM × 100 mL) / 5 M = 2 mL; label kept as supplied",
    0.002,
    prep.components[1].volumeL,
    1e-15
  );
  check(
    "Published 30% Sucrose buffer: 1M Tris-HCl (pH 7.5) 1 M → 10 mM in 100 mL is 1 mL",
    "V = (10 mM × 100 mL) / 1 M = 1 mL; label kept as supplied",
    0.001,
    prep.components[2].volumeL,
    1e-18
  );
  check(
    "Published 30% Sucrose buffer: 0.5M EDTA 0.5 M → 1 mM in 100 mL is 0.2 mL",
    "V = (1 mM × 100 mL) / 0.5 M = 0.2 mL; label kept as supplied",
    0.0002,
    prep.components[3].volumeL,
    1e-18
  );
  check(
    "Published 30% Sucrose buffer: water is 96.8 mL",
    "V_water = 100 − (2 + 1 + 0.2) = 96.8 mL; Sucrose is a solid and does not contribute volume",
    0.0968,
    prep.waterL,
    1e-15
  );
  check(
    "Published 30% Sucrose buffer: recomputed amounts match the supplied JSON",
    "No composition was invented or altered",
    0,
    flag(
      Math.abs(prep.components[0].massG - recipe.components[0].massG) < 1e-18 &&
        Math.abs(prep.components[1].volumeL - recipe.components[1].volumeL) < 1e-18 &&
        Math.abs(prep.components[2].volumeL - recipe.components[2].volumeL) < 1e-18 &&
        Math.abs(prep.components[3].volumeL - recipe.components[3].volumeL) < 1e-18 &&
        Math.abs(prep.waterL - recipe.waterL) < 1e-18 &&
        recipe.components[0].label === "Sucrose" &&
        recipe.components[1].label === "5M NaCl" &&
        recipe.components[2].label === "1M Tris-HCl (pH 7.5)" &&
        recipe.components[3].label === "0.5M EDTA"
    ),
    0
  );
}

{
  const recipe = loadPublishedRecipe("40-percent-peg8000-aav-concentrator.json");
  const prep = recomputePublishedRecipe(recipe);
  check(
    "Published 40% PEG8000 AAV Concentrator: identity and 250 mL final volume",
    "data/recipes/40-percent-peg8000-aav-concentrator.json, id r-mx7burxq-3mamhz, as supplied",
    250,
    recipe.id === "r-mx7burxq-3mamhz" &&
      recipe.name === "40% PEG8000 AAV Concentrator" &&
      recipe.finalVolume.value === 250 &&
      recipe.finalVolume.unit === "mL"
      ? 250
      : 0,
    0
  );
  check(
    "Published 40% PEG8000 AAV Concentrator: PEG8000 50 mM, MW 8000, in 250 mL is 100 g",
    "mass = 0.050 mol·L⁻¹ × 0.250 L × 8000 g·mol⁻¹ = 100 g, via solidMass / reagentPreparation; label kept as supplied",
    100,
    prep.components[0].massG,
    1e-12
  );
  check(
    "Published 40% PEG8000 AAV Concentrator: NaCl 2.5 M, MW 58.44, in 250 mL is 36.525 g",
    "mass = 2.5 mol·L⁻¹ × 0.250 L × 58.44 g·mol⁻¹ = 36.525 g",
    36.525,
    prep.components[1].massG,
    1e-12
  );
  check(
    "Published 40% PEG8000 AAV Concentrator: water equals the 250 mL final volume",
    "Both components are solids, so V_water = V_final = 250 mL",
    0.25,
    prep.waterL,
    1e-18
  );
  check(
    "Published 40% PEG8000 AAV Concentrator: recomputed amounts match the supplied JSON",
    "No composition was invented or altered",
    0,
    flag(
      Math.abs(prep.components[0].massG - recipe.components[0].massG) < 1e-18 &&
        Math.abs(prep.components[1].massG - recipe.components[1].massG) < 1e-18 &&
        Math.abs(prep.waterL - recipe.waterL) < 1e-18 &&
        recipe.components[0].label === "PEG8000" &&
        recipe.components[1].label === "NaCl" &&
        recipe.totalStockVolumeL === 0
    ),
    0
  );
}

{
  const items = recipeNavItems([
    loadPublishedRecipe("5x-iso-buffer.json"),
    loadPublishedRecipe("2x-gibson-assembly-mm.json"),
    loadPublishedRecipe("san-digestion-buffer.json"),
    loadPublishedRecipe("30-percent-sucrose-buffer.json"),
    loadPublishedRecipe("40-percent-peg8000-aav-concentrator.json"),
  ]);
  check(
    "Published recipe nav order: five user-supplied recipes with stable anchors",
    "5X ISO Buffer, 2X Gibson Assembly MM, SAN digestion buffer, 30% Sucrose buffer, 40% PEG8000 AAV Concentrator",
    5,
    items.length === 5 &&
      items[0].label === "5X ISO Buffer" &&
      items[0].href === "#recipe-r-mx76jyac-dfm4wf" &&
      items[1].label === "2X Gibson Assembly MM" &&
      items[1].href === "#recipe-r-mx76se2t-stf336" &&
      items[2].label === "SAN digestion buffer" &&
      items[2].href === "#recipe-r-mx7638h8-9s5n1d" &&
      items[3].label === "30% Sucrose buffer" &&
      items[3].href === "#recipe-r-mx7c3qoc-nluwng" &&
      items[4].label === "40% PEG8000 AAV Concentrator" &&
      items[4].href === "#recipe-r-mx7burxq-3mamhz"
      ? 5
      : items.length,
    0
  );
}


// ---------------------------------------------------------------------------
// Posted protocols: validate, build, serialize, parse, remove, and nav ids
// ---------------------------------------------------------------------------

function sampleProtocolDraft(overrides = {}) {
  return {
    title: "Notebook entry",
    source: "Lab notebook, 2026-12-03",
    materials: [
      { name: "Tube", amount: "1", note: "" },
      { name: "Water", amount: "10 mL", note: "optional rinse" },
    ],
    steps: ["Label the tube.", "Add water."],
    notes: "User-entered note.",
    ...overrides,
  };
}

{
  const v = postedProtocolValidation(sampleProtocolDraft({ title: "" }));
  check(
    "Protocol validation rejects a missing title",
    "A title is required; values are not invented",
    0,
    flag(!v.ok && v.missing.includes("title")),
    0
  );
}

{
  const v = postedProtocolValidation(sampleProtocolDraft({ title: "   \t  " }));
  check(
    "Protocol validation rejects a whitespace-only title",
    "Trimmed title is empty, so the post is rejected",
    0,
    flag(!v.ok && v.missing.includes("title")),
    0
  );
}

{
  const v = postedProtocolValidation(sampleProtocolDraft({ steps: [] }));
  check(
    "Protocol validation rejects a protocol with no steps",
    "At least one step is required",
    0,
    flag(!v.ok && v.missing.includes("at least one step")),
    0
  );
}

{
  const v = postedProtocolValidation(sampleProtocolDraft({ steps: ["   ", "\t", ""] }));
  check(
    "Protocol validation rejects whitespace-only steps",
    "Blank steps do not count; nothing is invented in their place",
    0,
    flag(!v.ok && v.missing.includes("at least one step")),
    0
  );
}

{
  const v = postedProtocolValidation(sampleProtocolDraft({ materials: [] }));
  check(
    "Protocol validation accepts a titled protocol with no materials",
    "Empty materials are allowed when title and steps are present",
    1,
    v.ok ? 1 : 0,
    0
  );
}

{
  const v = postedProtocolValidation(sampleProtocolDraft());
  check(
    "Protocol validation accepts a complete titled protocol with materials and steps",
    "Title, two materials, and two steps",
    1,
    v.ok && v.missing.length === 0 ? 1 : 0,
    0
  );
}

expectThrow(
  "buildPostedProtocol throws when the title is missing",
  "Does not invent a title",
  () => buildPostedProtocol(sampleProtocolDraft({ title: "" })),
  "Cannot post protocol:"
);

expectThrow(
  "buildPostedProtocol throws when steps are missing",
  "Does not invent steps",
  () => buildPostedProtocol(sampleProtocolDraft({ steps: ["  "] })),
  "Cannot post protocol:"
);

{
  const protocol = buildPostedProtocol(
    sampleProtocolDraft({
      steps: ["Label the tube.", "  ", "Add water.", ""],
      materials: [
        { name: "Tube", amount: "1", note: "" },
        { name: "", amount: "", note: "" },
        { name: "Water", amount: "10 mL", note: "optional rinse" },
      ],
    }),
    { id: "p-note", postedAt: "2026-12-03T07:00:00.000Z" }
  );
  check(
    "buildPostedProtocol keeps title, user-entered source, materials, and notes",
    "Source is stored as entered; origin is user-posted-local, not a cited published source",
    0,
    flag(
      protocol.id === "p-note" &&
        protocol.title === "Notebook entry" &&
        protocol.source === "Lab notebook, 2026-12-03" &&
        protocol.notes === "User-entered note." &&
        protocol.origin === POSTED_PROTOCOL_ORIGIN &&
        protocol.origin === "user-posted-local" &&
        protocol.originLabel === POSTED_PROTOCOL_ORIGIN_LABEL &&
        /user-posted/i.test(protocol.originLabel) &&
        /not a cited published source/i.test(protocol.originLabel) &&
        protocol.postedAt === "2026-12-03T07:00:00.000Z" &&
        protocol.materials.length === 2 &&
        protocol.materials[0].name === "Tube" &&
        protocol.materials[0].amount === "1" &&
        protocol.materials[1].name === "Water" &&
        protocol.materials[1].note === "optional rinse"
    ),
    0
  );
  check(
    "buildPostedProtocol drops blank steps and keeps the remaining order",
    "Two non-empty steps; whitespace-only entries are not kept or invented",
    2,
    protocol.steps.length === 2 &&
      protocol.steps[0] === "Label the tube." &&
      protocol.steps[1] === "Add water."
      ? 2
      : protocol.steps.length,
    0
  );

  const text = postedProtocolPlainText(protocol);
  check(
    "Plain-text protocol export includes title, user-entered source, materials, and numbered steps",
    "Copy/download text is built from the posted object; no invented protocol wording",
    0,
    flag(
      text.includes("Title: Notebook entry") &&
        text.includes("Source (user-entered): Lab notebook, 2026-12-03") &&
        text.includes(POSTED_PROTOCOL_ORIGIN_LABEL) &&
        text.includes("- Tube — 1") &&
        text.includes("- Water — 10 mL — optional rinse") &&
        text.includes("1. Label the tube.") &&
        text.includes("2. Add water.") &&
        text.includes("Notes:") &&
        text.includes("User-entered note.") &&
        text.includes("Posted: 2026-12-03T07:00:00.000Z")
    ),
    0
  );

  const parsedJson = JSON.parse(postedProtocolJSON(protocol));
  check(
    "JSON protocol export round-trips the posted object",
    "postedProtocolJSON is pretty-printed JSON of the same object",
    0,
    flag(
      parsedJson.id === "p-note" &&
        parsedJson.title === "Notebook entry" &&
        parsedJson.origin === "user-posted-local" &&
        parsedJson.steps.length === 2 &&
        parsedJson.steps[1] === "Add water." &&
        parsedJson.materials[1].amount === "10 mL"
    ),
    0
  );
}

{
  const protocol = buildPostedProtocol(
    sampleProtocolDraft({ source: "   ", notes: "", materials: [] }),
    { id: "p-nosource" }
  );
  check(
    "buildPostedProtocol does not invent a source or notes when they are blank",
    "source and notes are null; materials may be an empty list",
    0,
    flag(protocol.source == null && protocol.notes == null && protocol.materials.length === 0),
    0
  );
  const text = postedProtocolPlainText(protocol);
  check(
    "Plain-text export omits a source line when none was entered",
    "Does not present a blank source as a citation",
    0,
    flag(!text.includes("Source (user-entered):") && text.includes("- (none)")),
    0
  );
}

{
  const a = buildPostedProtocol(sampleProtocolDraft({ title: "Entry A" }), { id: "p-a" });
  const b = buildPostedProtocol(sampleProtocolDraft({ title: "Entry B" }), { id: "p-b" });
  const fromString = parsePostedProtocolList(JSON.stringify([a, b]));
  check(
    "parsePostedProtocolList accepts a JSON string of valid user-posted protocols",
    "Two complete protocols, origin user-posted-local",
    2,
    fromString.length === 2 && fromString[0].id === "p-a" && fromString[1].id === "p-b"
      ? 2
      : fromString.length,
    0
  );
}

{
  check(
    "parsePostedProtocolList returns [] for empty or invalid JSON",
    "Empty string, whitespace, and '{not json' do not invent a list",
    0,
    flag(
      parsePostedProtocolList("").length === 0 &&
        parsePostedProtocolList("   ").length === 0 &&
        parsePostedProtocolList("{not json").length === 0 &&
        parsePostedProtocolList(null).length === 0 &&
        parsePostedProtocolList({ title: "nope" }).length === 0
    ),
    0
  );
}

{
  const good = buildPostedProtocol(sampleProtocolDraft(), { id: "p-good" });
  const wrongOrigin = { ...good, id: "p-published", origin: "published-source" };
  const noTitle = { ...good, id: "p-notitle", title: "   " };
  const noSteps = { ...good, id: "p-nosteps", steps: ["  "] };
  const parsed = parsePostedProtocolList([good, wrongOrigin, noTitle, noSteps, 42, null]);
  check(
    "parsePostedProtocolList keeps only complete user-posted protocols",
    "Skips wrong origin, blank title, no steps, and non-objects; does not invent replacements",
    1,
    parsed.length === 1 && parsed[0].id === "p-good" ? 1 : parsed.length,
    0
  );
}

{
  const a = buildPostedProtocol(sampleProtocolDraft({ title: "Entry A" }), { id: "p-a" });
  const b = buildPostedProtocol(sampleProtocolDraft({ title: "Entry B" }), { id: "p-b" });
  const removed = removePostedProtocol([a, b], "p-a");
  check(
    "removePostedProtocol drops only the matching id",
    "p-a removed; p-b remains",
    1,
    removed.length === 1 && removed[0].id === "p-b" && [a, b].length === 2 ? 1 : 0,
    0
  );
  check(
    "removePostedProtocol of the last item returns an empty list",
    "The UI restores the empty state from an empty list if no public protocols remain",
    0,
    removePostedProtocol(removed, "p-b").length,
    0
  );
  check(
    "removePostedProtocol of a non-array returns []",
    "Corrupt storage is treated as empty, not invented protocols",
    0,
    removePostedProtocol(null, "p-a").length,
    0
  );
}

{
  check(
    "protocolArticleId prefixes a bare posted id and does not double-prefix",
    "p-note becomes protocol-p-note; protocol-public is reused",
    0,
    flag(
      protocolArticleId({ id: "p-note" }) === "protocol-p-note" &&
        protocolArticleId({ id: "protocol-public" }) === "protocol-public" &&
        protocolArticleId(null) === "" &&
        protocolArticleId({ id: "!!" }) === ""
    ),
    0
  );
}

{
  const items = protocolNavItems([
    { id: "p-a", title: "Notebook entry" },
    { id: "p-b", title: "Notebook entry" },
    { id: "protocol-public", title: "Public later" },
  ]);
  check(
    "protocolNavItems disambiguates duplicate titles and keeps unique hrefs",
    "Notebook entry (1) and (2) go to protocol-p-a and protocol-p-b; public id is reused",
    3,
    items.length === 3 &&
      items[0].label === "Notebook entry (1)" &&
      items[0].href === "#protocol-p-a" &&
      items[1].label === "Notebook entry (2)" &&
      items[1].href === "#protocol-p-b" &&
      items[2].label === "Public later" &&
      items[2].href === "#protocol-public"
      ? 3
      : items.length,
    0
  );
}

{
  check(
    "protocolNavItems of an empty or invalid list is []",
    "No placeholder titles are invented for an empty Protocols column",
    0,
    flag(
      protocolNavItems([]).length === 0 &&
        protocolNavItems(null).length === 0 &&
        protocolNavItems([{ id: "p-x", title: "  " }]).length === 0
    ),
    0
  );
}

{
  const protocol = buildPostedProtocol(sampleProtocolDraft(), { id: "p-note" });
  const items = protocolNavItems([protocol]);
  check(
    "protocolNavItems href matches protocolArticleId of a built posted protocol",
    "The nav link target is the same stable id the article uses",
    0,
    flag(
      items.length === 1 &&
        items[0].id === protocolArticleId(protocol) &&
        items[0].href === `#${protocolArticleId(protocol)}` &&
        items[0].label === "Notebook entry"
    ),
    0
  );
}


// ---------------------------------------------------------------------------
// NGS sample mixing (workbook: Mixing (Flu), Mixing (Macrophage), Mixing (All))
// ---------------------------------------------------------------------------

{
  check(
    "NGS mix constants are the numbers written in the workbook formulas",
    "Every B and J formula uses 400 and 660; Mixing (All)!C33 uses 20, not G3",
    0,
    flag(
      NGS_MIX_FRAGMENT_BP === 400 &&
        NGS_MIX_G_PER_MOL_PER_BP === 660 &&
        NGS_MIX_WATER_TARGET_UL === 20
    ),
    0
  );
}

{
  // Mixing (Flu)!B3 = (J3*1000000)/(400*660), J3 = 107
  const got = ngsMixConcNmFromQubit(107);
  check(
    "Mixing (Flu)!B3: Qubit 107 ng/µL → 405.3030303030303 nM",
    "B3 = (107*1000000)/(400*660); cached workbook value",
    405.3030303030303,
    got,
    1e-12
  );
  check(
    "Inverse J32 formula recovers ng/µL from nM",
    "J32 = H32*(400*660)/1000000 is the inverse of B = (J*1000000)/(400*660)",
    107,
    ngsMixQubitFromConcNm(got),
    1e-12
  );
}

{
  const mix = ngsMix({
    volDesiredUl: 20,
    concDesiredNm: 200,
    samples: [
      { label: "Inf-Ctr-N2", qubitNgPerUl: 107, readsDesiredM: 80 },
      { label: "Inf-Ctr-N4", qubitNgPerUl: 123, readsDesiredM: 80 },
      { label: "Inf-HK68-N2", qubitNgPerUl: 110, readsDesiredM: 80 },
      { label: "Inf-HK68-N4", qubitNgPerUl: 115, readsDesiredM: 80 },
    ],
  });
  check(
    "Mixing (Flu): Inf-Ctr-N2 volume C3",
    "C3 = $H$3*$G$3*F3/$F$31/B3 with G3=20, H3=200, F3=80, F31=320, J3=107; cached C3=2.467289719626168",
    2.467289719626168,
    mix.samples[0].volUl,
    1e-12
  );
  check(
    "Mixing (Flu): Inf-Ctr-N4 volume C4",
    "J4=123; cached C4=2.146341463414634",
    2.146341463414634,
    mix.samples[1].volUl,
    1e-12
  );
  check(
    "Mixing (Flu): Inf-HK68-N2 volume C5",
    "J5=110; cached C5=2.4",
    2.4,
    mix.samples[2].volUl,
    1e-12
  );
  check(
    "Mixing (Flu): Inf-HK68-N4 volume C6",
    "J6=115; cached C6=2.2956521739130435",
    2.2956521739130435,
    mix.samples[3].volUl,
    1e-12
  );
  check(
    "Mixing (Flu): mole D3 = B3*C3 is 1000 nM·µL",
    "Mixing (Flu)!D3 = B3*C3; cached D3=1000. For equal reads, D_i = H3*G3*F_i/F31 = 200*20*80/320 = 1000",
    1000,
    mix.samples[0].mole,
    1e-12
  );
  check(
    "Mixing (Flu): total volume C31",
    "C31 = SUM(C3:C30); cached 9.309283356953845 µL",
    9.309283356953845,
    mix.totalVolUl,
    1e-12
  );
  check(
    "Mixing (Flu): total reads F31",
    "F31 = SUM(F3:F30) = 80+80+80+80 = 320",
    320,
    mix.totalReadsM,
    0
  );
  check(
    "Mixing (Flu): pool concentration H32",
    "H32 = SUM(D3:D30)/$C$31; cached 429.6786172065631 nM",
    429.6786172065631,
    mix.poolConcNm,
    1e-12
  );
  check(
    "Mixing (Flu): pool J32 in ng/µL",
    "J32 = H32*(400*660)/1000000; cached 113.43515494253266 ng/µL",
    113.43515494253266,
    mix.poolConcNgPerUl,
    1e-12
  );
  check(
    "Mixing (Flu): no +H2O row when waterTargetUl is omitted",
    "The Flu and Macrophage sheets have no C33; water is not invented",
    0,
    flag(mix.waterUl == null && mix.dilutedConcNm == null),
    0
  );
}

{
  const mix = ngsMix({
    volDesiredUl: 25,
    concDesiredNm: 200,
    samples: [
      { label: "R280K-veh-dp1", qubitNgPerUl: 108, readsDesiredM: 5 },
      { label: "R280K-veh-sp1", qubitNgPerUl: 114, readsDesiredM: 5 },
      { label: "R280K-dec-dp1", qubitNgPerUl: 91.4, readsDesiredM: 5 },
      { label: "R280K-dec-sp1", qubitNgPerUl: 109, readsDesiredM: 5 },
      { label: "R280K-veh-dp2", qubitNgPerUl: 98.2, readsDesiredM: 5 },
      { label: "R280K-veh-sp2", qubitNgPerUl: 94.9, readsDesiredM: 5 },
      { label: "R280K-dec-dp2", qubitNgPerUl: 91.9, readsDesiredM: 5 },
      { label: "R280K-dec-sp2", qubitNgPerUl: 124, readsDesiredM: 5 },
    ],
  });
  check(
    "Mixing (Macrophage): R280K-veh-dp1 volume C3",
    "G3=25, H3=200, F=5 each, F31=40, J3=108; cached C3=1.527777777777778",
    1.527777777777778,
    mix.samples[0].volUl,
    1e-12
  );
  check(
    "Mixing (Macrophage): R280K-dec-dp1 volume C5 (Qubit 91.4)",
    "cached C5=1.8052516411378556",
    1.8052516411378556,
    mix.samples[2].volUl,
    1e-12
  );
  check(
    "Mixing (Macrophage): R280K-dec-sp2 volume C10 (Qubit 124)",
    "cached C10=1.3306451612903225",
    1.3306451612903225,
    mix.samples[7].volUl,
    1e-12
  );
  check(
    "Mixing (Macrophage): each mole D_i is 625 nM·µL",
    "D_i = H3*G3*F_i/F31 = 200*25*5/40 = 625; cached D3…D10 = 625",
    625,
    mix.samples.every((s) => Math.abs(s.mole - 625) < 1e-12) ? 625 : mix.samples[0].mole,
    1e-12
  );
  check(
    "Mixing (Macrophage): total volume C31",
    "cached C31=12.839150969967644 µL",
    12.839150969967644,
    mix.totalVolUl,
    1e-12
  );
  check(
    "Mixing (Macrophage): pool H32",
    "cached H32=389.43385054787626 nM",
    389.43385054787626,
    mix.poolConcNm,
    1e-12
  );
  check(
    "Mixing (Macrophage): pool J32",
    "cached J32=102.81053654463933 ng/µL",
    102.81053654463933,
    mix.poolConcNgPerUl,
    1e-12
  );
}

{
  const mix = ngsMix({
    volDesiredUl: 30,
    concDesiredNm: 60,
    waterTargetUl: NGS_MIX_WATER_TARGET_UL,
    samples: [
      { label: "Flu", qubitNgPerUl: 130, readsDesiredM: 320 },
      { label: "Macrophage", qubitNgPerUl: 108, readsDesiredM: 40 },
      { label: "QS1", qubitNgPerUl: 6.88, readsDesiredM: 174 },
      { label: "QS2", qubitNgPerUl: 4.8, readsDesiredM: 78 },
    ],
  });
  check(
    "Mixing (All): Flu volume C3",
    "G3=30, H3=60, F3=320, F31=612, J3=130; cached C3=1.91131221719457",
    1.91131221719457,
    mix.samples[0].volUl,
    1e-12
  );
  check(
    "Mixing (All): Macrophage volume C4",
    "J4=108, F4=40; cached C4=0.2875816993464052",
    0.2875816993464052,
    mix.samples[1].volUl,
    1e-12
  );
  check(
    "Mixing (All): QS1 volume C5",
    "J5=6.88, F5=174; cached C5=19.637482900136796",
    19.637482900136796,
    mix.samples[2].volUl,
    1e-12
  );
  check(
    "Mixing (All): QS2 volume C6",
    "J6=4.8, F6=78; cached C6=12.617647058823527",
    12.617647058823527,
    mix.samples[3].volUl,
    1e-12
  );
  check(
    "Mixing (All): total volume C31",
    "cached C31=34.4540238755013 µL",
    34.4540238755013,
    mix.totalVolUl,
    1e-12
  );
  check(
    "Mixing (All): total reads F31",
    "320+40+174+78 = 612",
    612,
    mix.totalReadsM,
    0
  );
  check(
    "Mixing (All): pool H32",
    "cached H32=52.24353493525901 nM",
    52.24353493525901,
    mix.poolConcNm,
    1e-12
  );
  check(
    "Mixing (All): pool J32",
    "cached J32=13.792293222908377 ng/µL",
    13.792293222908377,
    mix.poolConcNgPerUl,
    1e-12
  );
  check(
    "Mixing (All): +H2O C33 = 20−C31 is negative and is not clamped",
    "C33 = 20-C31; cached −14.4540238755013 µL. The 20 is the constant in C33, not G3=30.",
    -14.4540238755013,
    mix.waterUl,
    1e-12
  );
  check(
    "Mixing (All): negative water is flagged as overflow, volumes not rescaled",
    "waterOverflow is true; C3 remains 1.91131221719457 µL",
    1,
    mix.waterOverflow && Math.abs(mix.samples[0].volUl - 1.91131221719457) < 1e-12 ? 1 : 0,
    0
  );
  check(
    "Mixing (All): diluted H33",
    "H33 = H32*C31/(C31+C33); cached 90 nM",
    90,
    mix.dilutedConcNm,
    1e-12
  );
  check(
    "Mixing (All): diluted J33",
    "J33 = H33*(400*660)/1000000; cached 23.76 ng/µL",
    23.76,
    mix.dilutedConcNgPerUl,
    1e-12
  );
}

{
  const mix = ngsMix({
    volDesiredUl: 20,
    concDesiredNm: 200,
    samples: [
      { label: "A", qubitNgPerUl: 107, readsDesiredM: 80 },
      { label: "B", readsDesiredM: 80 },
    ],
  });
  check(
    "Missing Qubit concentration: that volume is not invented",
    "Sample B has no J, so volUl is null and A is still calculated",
    0,
    flag(
      mix.samples[1].volUl == null &&
        mix.samples[1].concNm == null &&
        mix.samples[1].missing.some((m) => /Qubit/i.test(m)) &&
        mix.totalVolUl == null &&
        mix.samples[0].concNm != null
    ),
    0
  );
}

{
  const mix = ngsMix({
    volDesiredUl: 20,
    concDesiredNm: 200,
    samples: [{ label: "zero", qubitNgPerUl: 0, readsDesiredM: 80 }],
  });
  check(
    "Zero Qubit concentration: volume is not calculated (division by B_i)",
    "C_i = … / B_i is undefined when B_i = 0; the volume is not invented",
    0,
    flag(mix.samples[0].concNm === 0 && mix.samples[0].volUl == null && mix.samples[0].error),
    0
  );
}


// ---------------------------------------------------------------------------
// Published protocol from the attached document (XTT TROP2 ADC)
// ---------------------------------------------------------------------------

function loadPublishedProtocol(filename) {
  return JSON.parse(
    readFileSync(new URL(`../data/protocols/${filename}`, import.meta.url), "utf8")
  );
}

function publishedProtocolSteps(protocol) {
  if (Array.isArray(protocol.sections) && protocol.sections.length) {
    const steps = [];
    for (const section of protocol.sections) {
      for (const step of section.steps || []) {
        const text = typeof step === "string" ? step : step && step.text;
        if (text) steps.push(text);
      }
    }
    return steps;
  }
  return protocol.steps || [];
}

{
  const protocol = loadPublishedProtocol("xtt-trop2-adc.json");
  const steps = publishedProtocolSteps(protocol);
  const page = readFileSync(new URL("../protocols.html", import.meta.url), "utf8");
  const articleStart = page.indexOf('id="protocol-p-xtt-trop2-adc"');
  const postedList = page.indexOf('id="posted-protocol-list"');
  const layout = protocol.sections[0].steps[2].layout;
  const cells = layout.rows.flat();
  const row2 = layout.rows[2].map((c) => c.text);
  const items = protocolNavItems([protocol]);

  const materialNames = protocol.materials.map((row) => row.name);
  check(
    "Published XTT TROP2 ADC: identity, title, and no source citation",
    "data/protocols/xtt-trop2-adc.json, id p-xtt-trop2-adc; materials are taken from the protocol, not invented as a published source",
    0,
    flag(
      protocol.id === "p-xtt-trop2-adc" &&
        protocol.title === "XTT TROP2 ADC" &&
        protocol.source == null &&
        protocol.notes == null &&
        protocolArticleId(protocol) === "protocol-p-xtt-trop2-adc"
    ),
    0
  );
  check(
    "Published XTT TROP2 ADC: two day sections with five steps each, numbering restarting at 1",
    "Day 0 Cell seeding and Day 3 Add XTT Assay Buffer, headings as written",
    2,
    protocol.sections.length === 2 &&
      protocol.sections[0].heading === "Day 0 (Morning 24/11/26 11:30 AM): Cell seeding" &&
      protocol.sections[0].steps.length === 5 &&
      protocol.sections[1].heading === "Day 3 (Morning 27/11/26 11:00 AM): Add XTT Assay Buffer" &&
      protocol.sections[1].steps.length === 5
      ? 2
      : protocol.sections.length,
    0
  );
  const dilution =
    "Prepare the Sacituzumab govitecan 1:4 dilution series starting from 4 µM, prepared from 62.5 µM stock. Start with 400 µL (25.6 µL stock + 374.4 µL medium).";
  check(
    "Published XTT TROP2 ADC: Day 0 dilution sentence starts at 4 µM from 62.5 µM stock",
    "Volumes unchanged: 25.6 µL + 374.4 µL = 400 µL; 25.6/400 × 62.5 = 4. Other step wording kept as written",
    10,
    steps.length === 10 &&
      steps[0] === dilution &&
      steps[1] === "Prepare a master mix of cells at 60000 cells/mL. At least 3mL. 1.8x10^5 cells in total." &&
      steps[2] === "Seed 50ul of the cells according to the following layout:" &&
      steps[3] === "Add 50ul Sacituzumab govitecan diluent into each well." &&
      steps[4] === "For Veh and Untr, add 50ul medium. For DMSO, add 50ul 20% DMSO." &&
      steps[5] === "Thaw the XTT solution and add 1000X PMS." &&
      steps[6] === "Remove the medium." &&
      steps[7] === "Add 100ul XTT solution." &&
      steps[8] === "Incubate 4 hours at 37C incubator." &&
      steps[9] === "Read the plate at 450nm."
      ? 10
      : steps.length,
    0
  );
  const series = [
    "4 µM",
    "1 µM",
    "0.25 µM",
    "0.0625 µM",
    "0.015625 µM",
    "3.90625×10⁻³ µM",
    "9.765625×10⁻⁴ µM",
    "2.44140625×10⁻⁴ µM",
    "6.103515625×10⁻⁵ µM",
  ];
  const seriesValues = row2.slice(2, 11).map((label) => {
    const s = label
      .replace(" µM", "")
      .replaceAll("×10", "e")
      .replaceAll(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (ch) => ({
        "⁻": "-",
        "⁰": "0",
        "¹": "1",
        "²": "2",
        "³": "3",
        "⁴": "4",
        "⁵": "5",
        "⁶": "6",
        "⁷": "7",
        "⁸": "8",
        "⁹": "9",
      })[ch]);
    return Number(s);
  });
  check(
    "Published XTT TROP2 ADC: plate layout keeps structure and uses a 4-fold series from 4 µM",
    "Nine concentration columns after Veh.: 4, 1, 0.25, 0.0625, … µM; PBS border, blank/Untr./DMSO, Veh., blank row unchanged; no A–H or 1–12 headers",
    96,
    layout.rows.length === 8 &&
      layout.rows.every((row) => row.length === 12) &&
      cells.length === 96 &&
      cells.filter((c) => c.text === "PBS").length === 38 &&
      cells.filter((c) => c.text === "blank").length === 14 &&
      cells.filter((c) => c.text === "Untr.").length === 3 &&
      cells.filter((c) => c.text === "DMSO").length === 3 &&
      cells.filter((c) => c.text === "Veh.").length === 4 &&
      JSON.stringify(row2) === JSON.stringify(["PBS", "Veh.", ...series, "PBS"]) &&
      seriesValues.length === 9 &&
      seriesValues.every((v, i) => Math.abs(v - 4 / 4 ** i) < 1e-18) &&
      JSON.stringify(layout.rows[2]) === JSON.stringify(layout.rows[3]) &&
      JSON.stringify(layout.rows[2]) === JSON.stringify(layout.rows[4]) &&
      JSON.stringify(layout.rows[2]) === JSON.stringify(layout.rows[5]) &&
      cells.filter((c) => c.text === "PBS").every((c) => c.fill === "404040" && c.color === "FFFFFF")
      ? 96
      : cells.length,
    0
  );
  check(
    "Published XTT TROP2 ADC: materials list uses only reagents and amounts named in the protocol",
    "No catalog numbers or invented volumes; PBS and 1000X PMS listed without an amount; XTT Assay Buffer noted as the Day 3 name",
    8,
    protocol.materials.length === 8 &&
      JSON.stringify(materialNames) ===
        JSON.stringify([
          "Sacituzumab govitecan",
          "Medium",
          "Cells",
          "Plate",
          "PBS",
          "20% DMSO",
          "XTT solution",
          "1000X PMS",
        ]) &&
      protocol.materials[0].amount.includes("25.6 µL") &&
      protocol.materials[0].amount.includes("62.5 µM") &&
      protocol.materials[0].amount.includes("400 µL") &&
      protocol.materials[0].note.includes("4 µM") &&
      protocol.materials[2].amount.includes("60000 cells/mL") &&
      protocol.materials[2].amount.includes("3 mL") &&
      protocol.materials[2].amount.includes("1.8×10^5") &&
      protocol.materials[4].amount === "" &&
      protocol.materials[5].amount.includes("50 µL") &&
      protocol.materials[6].amount.includes("100 µL") &&
      protocol.materials[6].note.includes("XTT Assay Buffer") &&
      protocol.materials[7].amount === "" &&
      protocol.materials.every((row) => !/cat\.?\s*#|catalog|SKU|CatNo/i.test(`${row.amount} ${row.note}`))
      ? 8
      : protocol.materials.length,
    0
  );
  check(
    "Published XTT TROP2 ADC: public article and nav are static and outside the localStorage list",
    "protocols.html article id protocol-p-xtt-trop2-adc precedes #posted-protocol-list; revised wording, materials, and layout labels appear in the HTML",
    0,
    flag(
      articleStart > 0 &&
        postedList > articleStart &&
        page.includes('href="#protocol-p-xtt-trop2-adc"') &&
        page.includes("XTT TROP2 ADC") &&
        page.includes("User-supplied protocol from the attached document. Not a cited published source.") &&
        page.includes("Day 0 (Morning 24/11/26 11:30 AM): Cell seeding") &&
        page.includes("Day 3 (Morning 27/11/26 11:00 AM): Add XTT Assay Buffer") &&
        page.includes(dilution) &&
        page.includes("1.8x10^5 cells in total.") &&
        page.includes("Incubate 4 hours at 37C incubator.") &&
        page.includes(">Untr.<") &&
        page.includes(">4 µM<") &&
        page.includes(">6.103515625×10⁻⁵ µM<") &&
        !page.includes(">10uM<") &&
        !page.includes(">1.11uM<") &&
        !page.includes("No materials listed.") &&
        page.includes("<td>Sacituzumab govitecan</td>") &&
        page.includes("<td>1000X PMS</td>") &&
        items.length === 1 &&
        items[0].label === "XTT TROP2 ADC" &&
        items[0].href === "#protocol-p-xtt-trop2-adc"
    ),
    0
  );
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
const failed = results.filter((r) => !r.pass);
const passed = results.filter((r) => r.pass);
console.log("\n────────────────────────────────────────");
console.log(`Passed ${passed.length} / ${results.length}`);
if (failed.length) {
  console.log(`FAILED ${failed.length}:`);
  for (const f of failed) {
    console.log(`  - ${f.example}`);
  }
  process.exit(1);
}
console.log("All checks passed.");

// Machine-readable table for the report
const rows = results.map((r) => ({
  example: r.example,
  source: r.source,
  expected: r.expected,
  got: r.got,
  pass: r.pass ? "pass" : "fail",
}));
const { writeFileSync } = await import("node:fs");
writeFileSync(
  new URL("./last-results.json", import.meta.url),
  JSON.stringify({ passed: passed.length, total: results.length, rows }, null, 2)
);
