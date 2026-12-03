/**
 * Shared calculation functions for moltools.
 * Used by the Pages site and by test/verify.mjs — do not duplicate the math.
 *
 * Constants and formulas are documented on the calculator pages and in README.md.
 */

/** NEB Nucleic Acid Data: MW of dsDNA = (bp) × 650 daltons/base pair. */
export const DSDNA_G_PER_MOL_PER_BP = 650;

/** Avogadro constant, SI exact (2019). */
export const AVOGADRO = 6.02214076e23;

/** Gas constant used in SantaLucia Tm, cal·K⁻¹·mol⁻¹ (SantaLucia & Hicks 2004). */
export const R_CAL = 1.9872;

/**
 * Unified nearest-neighbour ΔH° (kcal/mol) and ΔS° (cal·K⁻¹·mol⁻¹)
 * in 1 M NaCl. SantaLucia 1998, PNAS 95:1460–1465, Table 2.
 * Keys are the 5′→3′ dinucleotide on one strand (the complement is implied).
 */
export const SANTALUCIA_1998_NN = Object.freeze({
  AA: { h: -7.9, s: -22.2 },
  TT: { h: -7.9, s: -22.2 },
  AT: { h: -7.2, s: -20.4 },
  TA: { h: -7.2, s: -21.3 },
  CA: { h: -8.5, s: -22.7 },
  TG: { h: -8.5, s: -22.7 },
  GT: { h: -8.4, s: -22.4 },
  AC: { h: -8.4, s: -22.4 },
  CT: { h: -7.8, s: -21.0 },
  AG: { h: -7.8, s: -21.0 },
  GA: { h: -8.2, s: -22.2 },
  TC: { h: -8.2, s: -22.2 },
  CG: { h: -10.6, s: -27.2 },
  GC: { h: -9.8, s: -24.4 },
  GG: { h: -8.0, s: -19.9 },
  CC: { h: -8.0, s: -19.9 },
});

/** Initiation terms, per terminal base pair. SantaLucia 1998, Table 2. */
export const SANTALUCIA_1998_INIT = Object.freeze({
  GC: { h: 0.1, s: -2.8 },
  AT: { h: 2.3, s: 4.1 },
});

/** Symmetry correction for a self-complementary duplex. SantaLucia 1998, Table 2. */
export const SANTALUCIA_1998_SYMMETRY = Object.freeze({ h: 0, s: -1.4 });

const COMPLEMENT = { A: "T", T: "A", G: "C", C: "G" };

export function assertPositive(name, value) {
  if (!(typeof value === "number" && Number.isFinite(value) && value > 0)) {
    throw new Error(`${name} must be a finite number greater than zero`);
  }
}

export function assertNonNegative(name, value) {
  if (!(typeof value === "number" && Number.isFinite(value) && value >= 0)) {
    throw new Error(`${name} must be a finite number ≥ 0`);
  }
}

/**
 * Molecular weight of a dsDNA molecule, g/mol.
 * MW = length_bp × 650 g·mol⁻¹·bp⁻¹
 * (NEB, Nucleic Acid Data: "MW of a double-stranded DNA molecule =
 * (# of base pairs) × (650 daltons/base pair)").
 */
export function dsdnaMw(lengthBp) {
  assertPositive("length", lengthBp);
  return lengthBp * DSDNA_G_PER_MOL_PER_BP;
}

/**
 * Mass (grams) → moles of dsDNA molecules.
 * moles = mass_g / (length_bp × 650 g·mol⁻¹·bp⁻¹)
 */
export function dsdnaMassToMoles(massG, lengthBp) {
  assertNonNegative("mass", massG);
  const mw = dsdnaMw(lengthBp);
  return { moles: massG / mw, mwGPerMol: mw };
}

/**
 * Moles of dsDNA molecules → mass (grams).
 * mass_g = moles × length_bp × 650 g·mol⁻¹·bp⁻¹
 */
export function dsdnaMolesToMass(moles, lengthBp) {
  assertNonNegative("moles", moles);
  const mw = dsdnaMw(lengthBp);
  return { massG: moles * mw, mwGPerMol: mw };
}

/**
 * Moles of ends for linear dsDNA = 2 × moles of molecules
 * (NEB Nucleic Acid Data).
 */
export function linearDsdnaMolesOfEnds(molesMolecules) {
  assertNonNegative("moles", molesMolecules);
  return 2 * molesMolecules;
}

/**
 * Molarity of ends (mol/L) for linear dsDNA at a given mass concentration.
 * NEB FAQ: Molarity of ends = [(µg/µL) ÷ (bp × 650)] × 2
 * which is 2 × (mass concentration in g/L) / MW.
 * massConcGL is grams per litre (equivalent to µg/µL).
 */
export function linearDsdnaEndMolarity(massConcGL, lengthBp) {
  assertNonNegative("mass concentration", massConcGL);
  const mw = dsdnaMw(lengthBp);
  const molarityMolecules = massConcGL / mw;
  return {
    molarityMolecules,
    molarityEnds: 2 * molarityMolecules,
    mwGPerMol: mw,
  };
}

/**
 * Insert mass required for a chosen insert:vector molar ratio.
 *
 * insert_ng = vector_ng × (insert_bp / vector_bp) × ratio
 *
 * This is the standard rearrangement of
 *   moles_insert / moles_vector = ratio
 * with moles = mass / (bp × 650). The 650 cancels, so the mass ratio
 * depends only on lengths and the molar ratio (NEB T4 DNA Ligase protocol
 * example and NEB "How to calculate the molarity of ends?" FAQ).
 *
 * ratio is insert:vector, so 3 means 3 insert molecules per vector molecule.
 */
export function ligationInsertMass({ vectorNg, vectorBp, insertBp, ratio }) {
  assertPositive("vector mass", vectorNg);
  assertPositive("vector length", vectorBp);
  assertPositive("insert length", insertBp);
  assertPositive("insert:vector molar ratio", ratio);

  const insertNg = vectorNg * (insertBp / vectorBp) * ratio;
  const vectorMoles = dsdnaMassToMoles(vectorNg * 1e-9, vectorBp).moles;
  const insertMoles = dsdnaMassToMoles(insertNg * 1e-9, insertBp).moles;
  const actualRatio = insertMoles / vectorMoles;

  return {
    insertNg,
    vectorMoles,
    insertMoles,
    actualRatio,
  };
}

/**
 * Volume (µL) from mass (ng) and concentration (ng/µL).
 */
export function volumeUlFromMassNg(massNg, concNgPerUl) {
  assertNonNegative("mass", massNg);
  assertPositive("concentration", concNgPerUl);
  return massNg / concNgPerUl;
}

/**
 * Apply ligationInsertMass independently to each insert against one vector.
 *
 * For insert i:
 *   insert_ng_i = vector_ng × (insert_bp_i / vector_bp) × ratio_i
 *   moles_i = mass_i / (bp_i × 650)
 *   volume_µL_i = mass_ng_i / conc_i   (if a concentration is supplied)
 *
 * Totals are sums of those independent results. This is the same published
 * two-partner mass formula, used once per insert; it is not a multi-fragment
 * assembly protocol.
 *
 * @param {object} args
 * @param {number} args.vectorNg
 * @param {number} args.vectorBp
 * @param {number} [args.vectorConcNgPerUl]
 * @param {number} [args.reactionUl]
 * @param {Array<{label?: string, insertBp: number, ratio: number, concNgPerUl?: number}>} args.inserts
 */
export function ligationReaction({
  vectorNg,
  vectorBp,
  vectorConcNgPerUl,
  reactionUl,
  inserts,
}) {
  assertPositive("vector mass", vectorNg);
  assertPositive("vector length", vectorBp);
  if (!Array.isArray(inserts) || inserts.length < 1) {
    throw new Error("Provide at least one insert");
  }

  const vectorMoles = dsdnaMassToMoles(vectorNg * 1e-9, vectorBp).moles;
  let vectorUl = null;
  if (vectorConcNgPerUl != null) {
    vectorUl = volumeUlFromMassNg(vectorNg, vectorConcNgPerUl);
  }

  const insertResults = inserts.map((ins, i) => {
    const labelRaw = ins.label != null ? String(ins.label).trim() : "";
    const label = labelRaw || `Insert ${i + 1}`;
    const one = ligationInsertMass({
      vectorNg,
      vectorBp,
      insertBp: ins.insertBp,
      ratio: ins.ratio,
    });
    let volumeUl = null;
    if (ins.concNgPerUl != null) {
      volumeUl = volumeUlFromMassNg(one.insertNg, ins.concNgPerUl);
    }
    return {
      index: i + 1,
      label,
      insertBp: ins.insertBp,
      ratio: ins.ratio,
      insertNg: one.insertNg,
      insertMoles: one.insertMoles,
      actualRatio: one.actualRatio,
      concNgPerUl: ins.concNgPerUl != null ? ins.concNgPerUl : null,
      volumeUl,
    };
  });

  const totalInsertNg = insertResults.reduce((s, r) => s + r.insertNg, 0);
  const totalInsertMoles = insertResults.reduce((s, r) => s + r.insertMoles, 0);
  const volumesKnown = insertResults.every((r) => r.volumeUl != null);
  const totalInsertUl = volumesKnown
    ? insertResults.reduce((s, r) => s + r.volumeUl, 0)
    : null;
  const totalDnaUl =
    vectorUl != null && totalInsertUl != null ? vectorUl + totalInsertUl : null;
  const leftoverUl =
    reactionUl != null && totalDnaUl != null ? reactionUl - totalDnaUl : null;
  const totalDnaNg = vectorNg + totalInsertNg;
  let dnaNgPerUl = null;
  if (reactionUl != null) {
    assertPositive("reaction volume", reactionUl);
    dnaNgPerUl = totalDnaNg / reactionUl;
  }

  return {
    vectorNg,
    vectorBp,
    vectorMoles,
    vectorUl,
    inserts: insertResults,
    totalInsertNg,
    totalInsertMoles,
    totalInsertUl,
    totalDnaNg,
    totalDnaUl,
    reactionUl: reactionUl != null ? reactionUl : null,
    leftoverUl,
    dnaNgPerUl,
  };
}

/** User-supplied 5 µL ligation mix: total and fixed buffer/ligase volumes (µL). */
export const LIGATION_MIX_TOTAL_UL = 5;
export const LIGATION_MIX_BUFFER_UL = 0.5;
export const LIGATION_MIX_LIGASE_UL = 0.25;
export const LIGATION_MIX_FIXED_UL =
  LIGATION_MIX_BUFFER_UL + LIGATION_MIX_LIGASE_UL; // 0.75

/**
 * Build the 5 µL ligation mix from already-calculated DNA volumes.
 *
 *   V_water = 5 − V_vector − Σ V_insert − 0.5 − 0.25
 *           = 4.25 − V_DNA
 *
 * 10X T4 ligase buffer is 0.5 µL and T4 ligase is 0.25 µL, as supplied for
 * this 5 µL mix (0.5/5 = 1X final buffer). Water is the remainder and is
 * not clamped if it is negative. A missing DNA volume is left blank; it is
 * not invented.
 *
 * @param {object} args
 * @param {number|null} [args.vectorUl]
 * @param {Array<{label?: string, volumeUl?: number|null}>} args.inserts
 */
export function ligationMix5uL({ vectorUl = null, inserts = [] }) {
  if (!Array.isArray(inserts)) {
    throw new Error("inserts must be an array");
  }
  if (vectorUl != null) assertNonNegative("vector volume", vectorUl);

  const insertLines = inserts.map((ins, i) => {
    const labelRaw = ins.label != null ? String(ins.label).trim() : "";
    const label = labelRaw || `Insert ${i + 1}`;
    let volumeUl = ins.volumeUl != null ? ins.volumeUl : null;
    if (volumeUl != null) assertNonNegative(`${label} volume`, volumeUl);
    return { index: i + 1, label, volumeUl };
  });

  const vectorKnown = vectorUl != null;
  const insertsKnown = insertLines.every((row) => row.volumeUl != null);
  const complete = vectorKnown && insertsKnown;

  let totalInsertUl = null;
  let totalDnaUl = null;
  let waterUl = null;
  let sumUl = null;
  if (insertsKnown) {
    totalInsertUl = insertLines.reduce((s, row) => s + row.volumeUl, 0);
  }
  if (complete) {
    totalDnaUl = vectorUl + totalInsertUl;
    waterUl = LIGATION_MIX_TOTAL_UL - totalDnaUl - LIGATION_MIX_FIXED_UL;
    sumUl = vectorUl + totalInsertUl + LIGATION_MIX_BUFFER_UL + LIGATION_MIX_LIGASE_UL + waterUl;
  }

  return {
    totalUl: LIGATION_MIX_TOTAL_UL,
    bufferUl: LIGATION_MIX_BUFFER_UL,
    ligaseUl: LIGATION_MIX_LIGASE_UL,
    fixedUl: LIGATION_MIX_FIXED_UL,
    vectorUl: vectorKnown ? vectorUl : null,
    inserts: insertLines,
    totalInsertUl,
    totalDnaUl,
    waterUl,
    waterOverflow: waterUl != null && waterUl < 0,
    complete,
    sumUl,
    missingVector: !vectorKnown,
    missingInserts: insertLines.filter((row) => row.volumeUl == null).map((row) => row.label),
  };
}

/**
 * Dilution: C1 V1 = C2 V2.
 * Concentrations must be in the same unit; volumes in the same unit.
 * Returns stock volume V1 and diluent volume (V2 − V1).
 */
export function dilution({ c1, c2, v2 }) {
  assertPositive("stock concentration C1", c1);
  assertPositive("final concentration C2", c2);
  assertPositive("final volume V2", v2);
  if (c2 > c1) {
    throw new Error("Final concentration C2 is higher than stock C1; this is a concentration, not a dilution");
  }
  const v1 = (c2 * v2) / c1;
  const diluent = v2 - v1;
  if (diluent < 0) {
    throw new Error("Required stock volume exceeds the final volume");
  }
  return { v1, diluent, v2 };
}

/**
 * Convert a quantity to a base SI unit.
 */
export const MASS_TO_G = Object.freeze({
  g: 1,
  mg: 1e-3,
  ug: 1e-6,
  µg: 1e-6,
  ng: 1e-9,
  pg: 1e-12,
});

export const VOLUME_TO_L = Object.freeze({
  L: 1,
  l: 1,
  mL: 1e-3,
  ml: 1e-3,
  uL: 1e-6,
  µL: 1e-6,
  nL: 1e-9,
});

export const CONC_TO_MOL_PER_L = Object.freeze({
  M: 1,
  mM: 1e-3,
  uM: 1e-6,
  µM: 1e-6,
  nM: 1e-9,
  pM: 1e-12,
});

export const MW_TO_G_PER_MOL = Object.freeze({
  "g/mol": 1,
  Da: 1,
  kDa: 1e3,
});

function factor(table, unit, kind) {
  if (!(unit in table)) {
    throw new Error(`Unknown ${kind} unit: ${unit}`);
  }
  return table[unit];
}

/**
 * Interconvert mass, MW, volume, and molarity.
 * Provide any three of {mass, mw, volume, molarity} (each with a unit).
 * The omitted one is solved from:
 *   moles = mass_g / MW_(g/mol)
 *   molarity_(mol/L) = moles / volume_L
 *   mass_g = molarity × volume_L × MW
 */
export function molaritySolve(input) {
  const has = {
    mass: input.mass != null && input.mass.value != null,
    mw: input.mw != null && input.mw.value != null,
    volume: input.volume != null && input.volume.value != null,
    molarity: input.molarity != null && input.molarity.value != null,
  };
  const provided = Object.keys(has).filter((k) => has[k]);
  if (provided.length !== 3) {
    throw new Error("Provide exactly three of mass, MW, volume, and molarity");
  }

  let massG = has.mass
    ? (assertNonNegative("mass", input.mass.value), input.mass.value * factor(MASS_TO_G, input.mass.unit, "mass"))
    : null;
  let mw = has.mw
    ? (assertPositive("MW", input.mw.value), input.mw.value * factor(MW_TO_G_PER_MOL, input.mw.unit, "MW"))
    : null;
  let volumeL = has.volume
    ? (assertPositive("volume", input.volume.value), input.volume.value * factor(VOLUME_TO_L, input.volume.unit, "volume"))
    : null;
  let molarity = has.molarity
    ? (assertNonNegative("molarity", input.molarity.value),
      input.molarity.value * factor(CONC_TO_MOL_PER_L, input.molarity.unit, "concentration"))
    : null;

  let solved;
  if (!has.mass) {
    massG = molarity * volumeL * mw;
    solved = "mass";
  } else if (!has.mw) {
    if (molarity * volumeL === 0) {
      throw new Error("Cannot solve for MW when moles are zero");
    }
    mw = massG / (molarity * volumeL);
    if (!(mw > 0) || !Number.isFinite(mw)) {
      throw new Error("Cannot solve for a positive MW from these values");
    }
    solved = "mw";
  } else if (!has.volume) {
    if (molarity === 0) {
      throw new Error("Cannot solve for volume when molarity is zero");
    }
    volumeL = massG / (mw * molarity);
    if (!(volumeL > 0) || !Number.isFinite(volumeL)) {
      throw new Error("Cannot solve for a positive volume from these values");
    }
    solved = "volume";
  } else {
    if (volumeL === 0) {
      throw new Error("Cannot solve for molarity when volume is zero");
    }
    molarity = massG / (mw * volumeL);
    solved = "molarity";
  }

  const moles = massG / mw;
  return {
    solved,
    massG,
    mwGPerMol: mw,
    volumeL,
    molarityMolPerL: molarity,
    moles,
  };
}

export function convertFromBase(value, unit, table) {
  return value / factor(table, unit, "unit");
}

/**
 * Stock volume from C1 V1 = C2 V2, for one component of a preparation.
 *
 * V_stock = (C2 × V_final) / C1
 *
 * The two concentrations must use the same unit, or both be molar units
 * listed in CONC_TO_MOL_PER_L (M, mM, µM, nM, pM), which are converted
 * before the division. Volume is converted via VOLUME_TO_L.
 * This does not compute a per-component diluent; water for a multi-component
 * recipe is handled by reagentPreparation.
 *
 * @param {{stockConc: {value: number, unit: string}, finalConc: {value: number, unit: string}, finalVolume: {value: number, unit: string}}} args
 */
export function stockVolume({ stockConc, finalConc, finalVolume }) {
  if (!stockConc || stockConc.value == null) throw new Error("Stock concentration C1 is missing");
  if (!finalConc || finalConc.value == null) throw new Error("Final concentration C2 is missing");
  if (!finalVolume || finalVolume.value == null) throw new Error("Final volume is missing");
  assertPositive("stock concentration C1", stockConc.value);
  assertPositive("final concentration C2", finalConc.value);
  assertPositive("final volume", finalVolume.value);

  const v2L = finalVolume.value * factor(VOLUME_TO_L, finalVolume.unit, "volume");
  let c1;
  let c2;
  if (stockConc.unit === finalConc.unit) {
    c1 = stockConc.value;
    c2 = finalConc.value;
  } else if (stockConc.unit in CONC_TO_MOL_PER_L && finalConc.unit in CONC_TO_MOL_PER_L) {
    c1 = stockConc.value * CONC_TO_MOL_PER_L[stockConc.unit];
    c2 = finalConc.value * CONC_TO_MOL_PER_L[finalConc.unit];
  } else {
    throw new Error("Stock and final concentrations must use the same unit, or both be molar units (M, mM, µM, nM, pM)");
  }
  if (c2 > c1) {
    throw new Error("Final concentration is higher than stock concentration; this is a concentration, not a dilution");
  }
  const volumeL = (c2 * v2L) / c1;
  return { volumeL, v2L, c1, c2 };
}

/**
 * Solid mass from formula weight: mass = c × V × MW.
 * Wraps molaritySolve so the reagents page and tests share that arithmetic.
 *
 * @param {{finalConc: {value: number, unit: string}, volume: {value: number, unit: string}, mw: {value: number, unit: string}}} args
 */
export function solidMass({ finalConc, volume, mw }) {
  if (!finalConc || finalConc.value == null) throw new Error("Final concentration is missing");
  if (!volume || volume.value == null) throw new Error("Volume is missing");
  if (!mw || mw.value == null) throw new Error("Formula weight (MW) is missing");
  return molaritySolve({
    molarity: finalConc,
    volume,
    mw,
  });
}

/**
 * Multi-component preparation for a shared final volume.
 *
 * Each component is one of two labeled modes, not mixed:
 *   - solid: mass = c × V × MW (via solidMass / molaritySolve)
 *   - stock: V_stock = (C2 × V_final) / C1 (via stockVolume)
 *
 * Water / diluent: V_water = V_final − Σ V_stock.
 * Solid components contribute mass only, not a liquid volume.
 * If V_water is negative it is returned and flagged, not clamped.
 * A missing parameter leaves that component's mass or volume unset;
 * water is unset if any stock volume is unknown. Values are not invented.
 *
 * @param {object} args
 * @param {string} [args.name]
 * @param {{value: number, unit: string}} args.finalVolume
 * @param {Array<object>} args.components
 */
export function reagentPreparation({ name = "", finalVolume, components }) {
  if (!finalVolume || finalVolume.value == null) {
    throw new Error("Final volume is missing");
  }
  assertPositive("final volume", finalVolume.value);
  if (!Array.isArray(components) || components.length < 1) {
    throw new Error("Provide at least one component");
  }

  const finalVolumeL = finalVolume.value * factor(VOLUME_TO_L, finalVolume.unit, "volume");
  const prepName = name != null ? String(name).trim() : "";

  const rows = components.map((comp, i) => {
    const labelRaw = comp.label != null ? String(comp.label).trim() : "";
    const label = labelRaw || `Component ${i + 1}`;
    const mode = comp.mode;
    const base = { index: i + 1, label, mode, missing: [], error: null, massG: null, moles: null, volumeL: null };

    if (mode !== "solid" && mode !== "stock") {
      return { ...base, missing: ["mode"], error: "Each component must be mode \"solid\" or \"stock\"" };
    }

    if (mode === "solid") {
      const need = [];
      if (!comp.finalConc || comp.finalConc.value == null) need.push("final concentration");
      if (!comp.mw || comp.mw.value == null) need.push("formula weight (MW)");
      if (need.length) return { ...base, missing: need };
      try {
        const solved = solidMass({
          finalConc: comp.finalConc,
          volume: finalVolume,
          mw: comp.mw,
        });
        return {
          ...base,
          finalConc: comp.finalConc,
          mw: comp.mw,
          massG: solved.massG,
          moles: solved.moles,
          mwGPerMol: solved.mwGPerMol,
          molarityMolPerL: solved.molarityMolPerL,
        };
      } catch (err) {
        return { ...base, finalConc: comp.finalConc, mw: comp.mw, error: err.message };
      }
    }

    const need = [];
    if (!comp.stockConc || comp.stockConc.value == null) need.push("stock concentration (C1)");
    if (!comp.finalConc || comp.finalConc.value == null) need.push("final concentration (C2)");
    if (need.length) return { ...base, missing: need, stockConc: comp.stockConc, finalConc: comp.finalConc };
    try {
      const solved = stockVolume({
        stockConc: comp.stockConc,
        finalConc: comp.finalConc,
        finalVolume,
      });
      return {
        ...base,
        stockConc: comp.stockConc,
        finalConc: comp.finalConc,
        volumeL: solved.volumeL,
      };
    } catch (err) {
      return { ...base, stockConc: comp.stockConc, finalConc: comp.finalConc, error: err.message };
    }
  });

  const stockRows = rows.filter((row) => row.mode === "stock");
  const stocksKnown = stockRows.every((row) => row.volumeL != null);
  let totalStockVolumeL = null;
  let waterL = null;
  if (stocksKnown) {
    totalStockVolumeL = stockRows.reduce((s, row) => s + row.volumeL, 0);
    waterL = finalVolumeL - totalStockVolumeL;
  }

  const complete =
    rows.every((row) => row.missing.length === 0 && row.error == null) && stocksKnown;

  return {
    name: prepName,
    finalVolume,
    finalVolumeL,
    components: rows,
    totalStockVolumeL,
    waterL,
    waterOverflow: waterL != null && waterL < 0,
    complete,
  };
}

/** Posted recipes are stored in the browser only; they are not a published source. */
export const POSTED_RECIPE_ORIGIN = "user-posted-local";
export const POSTED_RECIPE_ORIGIN_LABEL =
  "User-posted on this browser. Not a cited published source.";
export const POSTED_RECIPES_STORAGE_KEY = "moltools.postedRecipes.v1";

const RECIPE_UNIT_LABEL = Object.freeze({
  L: "L",
  mL: "mL",
  uL: "µL",
  nL: "nL",
  M: "M",
  mM: "mM",
  uM: "µM",
  nM: "nM",
  pM: "pM",
  X: "×",
  "g/mol": "g/mol",
  Da: "Da",
  kDa: "kDa",
});

function recipeUnitLabel(unit) {
  return RECIPE_UNIT_LABEL[unit] || String(unit || "");
}

function trimQty(value) {
  if (value == null || !Number.isFinite(value)) return null;
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (abs !== 0 && (abs < 1e-4 || abs >= 1e6)) return value.toExponential(4);
  const s = String(Number(value.toPrecision(6)));
  return s;
}

function formatRecipeMassG(g) {
  if (g == null || !Number.isFinite(g)) return null;
  const abs = Math.abs(g);
  if (abs >= 1) return `${trimQty(g)} g`;
  if (abs >= 1e-3) return `${trimQty(g * 1e3)} mg`;
  if (abs >= 1e-6) return `${trimQty(g * 1e6)} µg`;
  if (abs >= 1e-9) return `${trimQty(g * 1e9)} ng`;
  return `${trimQty(g)} g`;
}

function formatRecipeVolume(volumeL, unit) {
  if (volumeL == null || !Number.isFinite(volumeL)) return null;
  if (unit && unit in VOLUME_TO_L) {
    const v = convertFromBase(volumeL, unit, VOLUME_TO_L);
    return `${trimQty(v)} ${recipeUnitLabel(unit)}`;
  }
  if (Math.abs(volumeL) >= 1) return `${trimQty(volumeL)} L`;
  if (Math.abs(volumeL) >= 1e-3) return `${trimQty(volumeL * 1e3)} mL`;
  if (Math.abs(volumeL) >= 1e-6) return `${trimQty(volumeL * 1e6)} µL`;
  return `${trimQty(volumeL)} L`;
}

function qtyText(q) {
  if (!q || q.value == null) return null;
  return `${trimQty(q.value)} ${recipeUnitLabel(q.unit)}`;
}

/**
 * Check whether a reagentPreparation result can be posted as a local recipe.
 * A preparation name and complete inputs for every component (and a final
 * volume) are required. Values are not invented. A negative water remainder
 * is allowed if the arithmetic is complete.
 *
 * @param {object|null} prep  result of reagentPreparation
 * @param {{name?: string}} [opts]
 * @returns {{ok: boolean, missing: string[]}}
 */
export function postedRecipeValidation(prep, opts = {}) {
  const missing = [];
  const name = (opts.name != null ? String(opts.name) : prep && prep.name ? prep.name : "").trim();
  if (!name) missing.push("preparation name");
  if (!prep) {
    missing.push("calculated preparation");
    return { ok: false, missing };
  }
  if (!prep.finalVolume || prep.finalVolume.value == null || !Number.isFinite(prep.finalVolumeL)) {
    missing.push("final volume");
  }
  if (!Array.isArray(prep.components) || prep.components.length < 1) {
    missing.push("at least one component");
  } else {
    for (const row of prep.components) {
      const label = row.label || "component";
      if (row.mode !== "solid" && row.mode !== "stock") {
        missing.push(`${label}: calculation mode`);
      }
      if (row.missing && row.missing.length) {
        missing.push(`${label}: ${row.missing.join(", ")}`);
      }
      if (row.error) missing.push(`${label}: ${row.error}`);
      if (row.mode === "solid" && row.massG == null && !(row.missing && row.missing.length) && !row.error) {
        missing.push(`${label}: mass`);
      }
      if (row.mode === "stock" && row.volumeL == null && !(row.missing && row.missing.length) && !row.error) {
        missing.push(`${label}: stock volume`);
      }
    }
  }
  if (prep.waterL == null) {
    missing.push("water / diluent (every stock volume must be known)");
  }
  return { ok: missing.length === 0, missing };
}

/**
 * Build a serializable, user-posted recipe object from a completed
 * reagentPreparation result. Throws if validation fails; does not invent values.
 *
 * @param {object} prep
 * @param {{name?: string, id?: string, postedAt?: string}} [opts]
 */
export function buildPostedRecipe(prep, opts = {}) {
  const name = (opts.name != null ? String(opts.name) : prep && prep.name ? prep.name : "").trim();
  const check = postedRecipeValidation(prep, { name });
  if (!check.ok) {
    throw new Error(`Cannot post recipe: ${check.missing.join("; ")}`);
  }
  const volUnit = prep.finalVolume.unit;
  const components = prep.components.map((row) => {
    const item = {
      label: row.label,
      mode: row.mode,
    };
    if (row.mode === "solid") {
      item.finalConc = { value: row.finalConc.value, unit: row.finalConc.unit };
      item.mw = { value: row.mw.value, unit: row.mw.unit };
      item.massG = row.massG;
      item.moles = row.moles;
    } else {
      item.stockConc = { value: row.stockConc.value, unit: row.stockConc.unit };
      item.finalConc = { value: row.finalConc.value, unit: row.finalConc.unit };
      item.volumeL = row.volumeL;
    }
    return item;
  });
  return {
    id: opts.id != null && String(opts.id) !== "" ? String(opts.id) : `recipe-${Date.now()}`,
    name,
    origin: POSTED_RECIPE_ORIGIN,
    originLabel: POSTED_RECIPE_ORIGIN_LABEL,
    postedAt: opts.postedAt != null ? String(opts.postedAt) : null,
    finalVolume: { value: prep.finalVolume.value, unit: volUnit },
    finalVolumeL: prep.finalVolumeL,
    components,
    waterL: prep.waterL,
    waterOverflow: Boolean(prep.waterOverflow),
    totalStockVolumeL: prep.totalStockVolumeL,
  };
}

/**
 * Plain-text export of a posted recipe, for copy or download.
 */
export function postedRecipePlainText(recipe) {
  const volUnit = recipe.finalVolume && recipe.finalVolume.unit;
  const lines = [
    `Name: ${recipe.name}`,
    `Origin: ${recipe.originLabel || POSTED_RECIPE_ORIGIN_LABEL}`,
    `Final volume: ${trimQty(recipe.finalVolume.value)} ${recipeUnitLabel(volUnit)}`,
    "Components:",
  ];
  for (const row of recipe.components) {
    if (row.mode === "solid") {
      lines.push(
        `- ${row.label} (Solid / from formula weight): c = ${qtyText(row.finalConc)}; MW = ${qtyText(row.mw)}; mass = ${formatRecipeMassG(row.massG)}`
      );
    } else {
      lines.push(
        `- ${row.label} (From a stock solution): C1 = ${qtyText(row.stockConc)}; C2 = ${qtyText(row.finalConc)}; V_stock = ${formatRecipeVolume(row.volumeL, volUnit)}`
      );
    }
  }
  let waterLine = `Water / diluent: ${formatRecipeVolume(recipe.waterL, volUnit)}`;
  if (recipe.waterOverflow) {
    waterLine += " [NEGATIVE — stock volumes exceed the final volume; amounts were not rescaled]";
  }
  lines.push(waterLine);
  lines.push(`Total volume: ${trimQty(recipe.finalVolume.value)} ${recipeUnitLabel(volUnit)}`);
  if (recipe.postedAt) lines.push(`Posted: ${recipe.postedAt}`);
  return lines.join("\n");
}

/**
 * JSON export of a posted recipe (stable, pretty-printed).
 */
export function postedRecipeJSON(recipe) {
  return JSON.stringify(recipe, null, 2);
}

/**
 * Parse a stored recipe list (JSON string or array). Invalid data yields [].
 * Entries that are not user-posted recipe objects are skipped; nothing is invented.
 */
export function parsePostedRecipeList(raw) {
  let list = raw;
  if (typeof raw === "string") {
    const s = raw.trim();
    if (!s) return [];
    try {
      list = JSON.parse(s);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list.filter((item) => {
    if (!item || typeof item !== "object") return false;
    if (!item.name || typeof item.name !== "string" || !item.name.trim()) return false;
    if (item.origin !== POSTED_RECIPE_ORIGIN) return false;
    if (!item.finalVolume || item.finalVolume.value == null) return false;
    if (!Array.isArray(item.components) || item.components.length < 1) return false;
    if (item.waterL == null || !Number.isFinite(item.waterL)) return false;
    return item.components.every(
      (row) =>
        row &&
        (row.mode === "solid" || row.mode === "stock") &&
        (row.mode !== "solid" || Number.isFinite(row.massG)) &&
        (row.mode !== "stock" || Number.isFinite(row.volumeL))
    );
  });
}

/**
 * Return a new list without the recipe with the given id.
 */
export function removePostedRecipe(list, id) {
  if (!Array.isArray(list)) return [];
  return list.filter((item) => item && item.id !== id);
}

/**
 * Stable in-page id for a recipe article. Uses the recipe's own id (or an
 * explicit articleId). Does not invent a name or id. If the value already
 * begins with "recipe-", it is reused after sanitizing to [A-Za-z0-9_-].
 *
 * @param {object|string|null} recipe
 * @returns {string}
 */
export function recipeArticleId(recipe) {
  if (recipe == null) return "";
  const raw =
    typeof recipe === "string"
      ? recipe
      : recipe.articleId != null && String(recipe.articleId) !== ""
        ? recipe.articleId
        : recipe.id != null
          ? recipe.id
          : "";
  const cleaned = String(raw).replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleaned) return "";
  return cleaned.startsWith("recipe-") ? cleaned : `recipe-${cleaned}`;
}

/**
 * Build jump-link items for a recipe navigation list from the recipes
 * currently shown (user-posted or public/cited). Each item is
 * { id, label, href }. Duplicate names are numbered so each link stays
 * distinguishable; hrefs use the unique article id. Entries without a
 * usable name or id are skipped. Names are not invented.
 *
 * @param {Array<object|null>} recipes
 * @returns {{id: string, label: string, href: string}[]}
 */
export function recipeNavItems(recipes) {
  if (!Array.isArray(recipes)) return [];
  const pending = [];
  const seen = new Set();
  const nameCount = new Map();
  for (const recipe of recipes) {
    if (!recipe || typeof recipe !== "object") continue;
    const name = (recipe.name != null ? String(recipe.name) : "").trim();
    if (!name) continue;
    const id = recipeArticleId(recipe);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const occurrence = (nameCount.get(name) || 0) + 1;
    nameCount.set(name, occurrence);
    pending.push({ id, name, href: `#${id}`, occurrence });
  }
  return pending.map((item) => ({
    id: item.id,
    label: nameCount.get(item.name) > 1 ? `${item.name} (${item.occurrence})` : item.name,
    href: item.href,
  }));
}

/**
 * Stable in-page id: sanitize to [A-Za-z0-9_-] and prefix if needed.
 * Does not invent an id when the source is empty.
 */
function stableArticleId(rawValue, prefix) {
  const cleaned = String(rawValue ?? "").replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleaned) return "";
  return cleaned.startsWith(`${prefix}-`) ? cleaned : `${prefix}-${cleaned}`;
}

/** Posted protocols are stored in the browser only; they are not a published source. */
export const POSTED_PROTOCOL_ORIGIN = "user-posted-local";
export const POSTED_PROTOCOL_ORIGIN_LABEL =
  "User-posted on this browser. Not a cited published source.";
export const POSTED_PROTOCOLS_STORAGE_KEY = "moltools.postedProtocols.v1";

function trimText(value) {
  if (value == null) return "";
  return String(value).trim();
}

/**
 * Keep material rows the user actually filled. A completely blank row is
 * dropped. Names, amounts, and notes are not invented.
 */
export function normalizeProtocolMaterials(materials) {
  if (!Array.isArray(materials)) return [];
  const out = [];
  for (const row of materials) {
    if (!row || typeof row !== "object") continue;
    const name = trimText(row.name);
    const amount = trimText(row.amount);
    const note = trimText(row.note);
    if (!name && !amount && !note) continue;
    out.push({ name, amount, note });
  }
  return out;
}

/**
 * Ordered non-empty steps. Whitespace-only entries are dropped, not invented.
 */
export function normalizeProtocolSteps(steps) {
  if (!Array.isArray(steps)) return [];
  const out = [];
  for (const step of steps) {
    const text = trimText(step && typeof step === "object" && "text" in step ? step.text : step);
    if (text) out.push(text);
  }
  return out;
}

/**
 * Check whether a protocol draft can be posted. A title and at least one
 * non-empty step are required. Values are not invented. Materials may be empty.
 *
 * @param {object|null} draft
 * @returns {{ok: boolean, missing: string[]}}
 */
export function postedProtocolValidation(draft) {
  const missing = [];
  if (!draft || typeof draft !== "object") {
    missing.push("protocol");
    return { ok: false, missing };
  }
  const title = trimText(draft.title);
  if (!title) missing.push("title");
  const steps = normalizeProtocolSteps(draft.steps);
  if (!steps.length) missing.push("at least one step");
  return { ok: missing.length === 0, missing };
}

/**
 * Build a serializable, user-posted protocol object. Throws if validation
 * fails; does not invent title, steps, materials, source, or notes.
 *
 * @param {object} draft
 * @param {{id?: string, postedAt?: string}} [opts]
 */
export function buildPostedProtocol(draft, opts = {}) {
  const title = trimText(draft && draft.title);
  const check = postedProtocolValidation(draft);
  if (!check.ok) {
    throw new Error(`Cannot post protocol: ${check.missing.join("; ")}`);
  }
  const source = trimText(draft.source);
  const notes = trimText(draft.notes);
  return {
    id: opts.id != null && String(opts.id) !== "" ? String(opts.id) : `p-${Date.now()}`,
    title,
    origin: POSTED_PROTOCOL_ORIGIN,
    originLabel: POSTED_PROTOCOL_ORIGIN_LABEL,
    source: source || null,
    postedAt: opts.postedAt != null ? String(opts.postedAt) : null,
    materials: normalizeProtocolMaterials(draft.materials),
    steps: normalizeProtocolSteps(draft.steps),
    notes: notes || null,
  };
}

/**
 * Plain-text export of a posted protocol, for copy or download.
 */
export function postedProtocolPlainText(protocol) {
  const lines = [
    `Title: ${protocol.title}`,
    `Origin: ${protocol.originLabel || POSTED_PROTOCOL_ORIGIN_LABEL}`,
  ];
  if (protocol.source) {
    lines.push(`Source (user-entered): ${protocol.source}`);
  }
  lines.push("Materials:");
  if (protocol.materials && protocol.materials.length) {
    for (const row of protocol.materials) {
      const parts = [];
      if (row.name) parts.push(row.name);
      if (row.amount) parts.push(row.amount);
      if (row.note) parts.push(row.note);
      lines.push(`- ${parts.join(" — ")}`);
    }
  } else {
    lines.push("- (none)");
  }
  lines.push("Steps:");
  (protocol.steps || []).forEach((step, i) => {
    lines.push(`${i + 1}. ${step}`);
  });
  if (protocol.notes) {
    lines.push("Notes:");
    lines.push(protocol.notes);
  }
  if (protocol.postedAt) lines.push(`Posted: ${protocol.postedAt}`);
  return lines.join("\n");
}

/**
 * JSON export of a posted protocol (stable, pretty-printed).
 */
export function postedProtocolJSON(protocol) {
  return JSON.stringify(protocol, null, 2);
}

/**
 * Parse a stored protocol list (JSON string or array). Invalid data yields [].
 * Entries that are not user-posted protocol objects are skipped; nothing is invented.
 */
export function parsePostedProtocolList(raw) {
  let list = raw;
  if (typeof raw === "string") {
    const s = raw.trim();
    if (!s) return [];
    try {
      list = JSON.parse(s);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list.filter((item) => {
    if (!item || typeof item !== "object") return false;
    if (!item.title || typeof item.title !== "string" || !item.title.trim()) return false;
    if (item.origin !== POSTED_PROTOCOL_ORIGIN) return false;
    const steps = normalizeProtocolSteps(item.steps);
    if (!steps.length) return false;
    if (item.materials != null && !Array.isArray(item.materials)) return false;
    return true;
  });
}

/**
 * Return a new list without the protocol with the given id.
 */
export function removePostedProtocol(list, id) {
  if (!Array.isArray(list)) return [];
  return list.filter((item) => item && item.id !== id);
}

/**
 * Stable in-page id for a protocol article. Uses the protocol's own id (or an
 * explicit articleId). Does not invent a title or id. If the value already
 * begins with "protocol-", it is reused after sanitizing to [A-Za-z0-9_-].
 *
 * @param {object|string|null} protocol
 * @returns {string}
 */
export function protocolArticleId(protocol) {
  if (protocol == null) return "";
  const raw =
    typeof protocol === "string"
      ? protocol
      : protocol.articleId != null && String(protocol.articleId) !== ""
        ? protocol.articleId
        : protocol.id != null
          ? protocol.id
          : "";
  return stableArticleId(raw, "protocol");
}

/**
 * Build jump-link items for a protocol navigation list from the protocols
 * currently shown (user-posted or public). Each item is { id, label, href }.
 * Duplicate titles are numbered; hrefs use the unique article id. Entries
 * without a usable title or id are skipped. Titles are not invented.
 *
 * @param {Array<object|null>} protocols
 * @returns {{id: string, label: string, href: string}[]}
 */
export function protocolNavItems(protocols) {
  if (!Array.isArray(protocols)) return [];
  const pending = [];
  const seen = new Set();
  const titleCount = new Map();
  for (const protocol of protocols) {
    if (!protocol || typeof protocol !== "object") continue;
    const title = (protocol.title != null ? String(protocol.title) : protocol.name != null ? String(protocol.name) : "").trim();
    if (!title) continue;
    const id = protocolArticleId(protocol);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const occurrence = (titleCount.get(title) || 0) + 1;
    titleCount.set(title, occurrence);
    pending.push({ id, title, href: `#${id}`, occurrence });
  }
  return pending.map((item) => ({
    id: item.id,
    label: titleCount.get(item.title) > 1 ? `${item.title} (${item.occurrence})` : item.title,
    href: item.href,
  }));
}

/**
 * NGS sample-mixing arithmetic from the attached workbook
 * (sheets Mixing (Flu), Mixing (Macrophage), Mixing (All)).
 *
 * Every concentration formula writes the constants 400 and 660:
 *   B_i = (J_i * 1000000) / (400 * 660)
 * The workbook does not label those two numbers or cite a source.
 * 400 is used as a fragment length in bp and 660 as g·mol⁻¹·bp⁻¹ in
 * that written formula. This calculator does not substitute the 650
 * g·mol⁻¹·bp⁻¹ used on the dsDNA page.
 *
 * Mixing (All)!C33 writes the constant 20, not Vol desired (G3).
 */
export const NGS_MIX_FRAGMENT_BP = 400;
export const NGS_MIX_G_PER_MOL_PER_BP = 660;
export const NGS_MIX_WATER_TARGET_UL = 20;

/**
 * Sample concentration in nM from Qubit concentration in ng/µL.
 * Excel: B_i = (J_i * 1000000) / (400 * 660)
 * (Mixing (Flu)!B3 and the same formula on the other two sheets).
 */
export function ngsMixConcNmFromQubit(qubitNgPerUl) {
  if (qubitNgPerUl == null || !Number.isFinite(Number(qubitNgPerUl))) {
    throw new Error("Qubit concentration is missing");
  }
  const j = Number(qubitNgPerUl);
  if (j < 0) {
    throw new Error("Qubit concentration must be non-negative");
  }
  return (j * 1e6) / (NGS_MIX_FRAGMENT_BP * NGS_MIX_G_PER_MOL_PER_BP);
}

/**
 * Inverse of ngsMixConcNmFromQubit.
 * Excel: J32 = H32 * (400 * 660) / 1000000
 * (Mixing (Flu)!J32, Mixing (Macrophage)!J32, Mixing (All)!J32 and J33).
 */
export function ngsMixQubitFromConcNm(concNm) {
  if (concNm == null || !Number.isFinite(Number(concNm))) {
    throw new Error("Concentration (nM) is missing");
  }
  return (Number(concNm) * (NGS_MIX_FRAGMENT_BP * NGS_MIX_G_PER_MOL_PER_BP)) / 1e6;
}

/**
 * Pool mixing volumes from the workbook.
 *
 * Per sample i (rows 3–30 in the sheets):
 *   B_i = (J_i * 1000000) / (400 * 660)
 *   C_i = $H$3 * $G$3 * F_i / $F$31 / B_i
 *   D_i = B_i * C_i
 * Totals:
 *   C31 = SUM(C), F31 = SUM(F), H32 = SUM(D) / C31
 *   J32 = H32 * (400 * 660) / 1000000
 * Mixing (All) water / diluted row (optional if waterTargetUl is provided):
 *   C33 = waterTargetUl - C31   (the sheet writes 20, not G3)
 *   H33 = H32 * C31 / (C31 + C33)
 *   J33 = H33 * (400 * 660) / 1000000
 *
 * Missing inputs are left blank; values are not invented. A negative
 * water remainder is reported and is not clamped or rescaled.
 *
 * @param {{
 *   volDesiredUl: number|null,
 *   concDesiredNm: number|null,
 *   waterTargetUl?: number|null,
 *   samples: {label?: string, qubitNgPerUl?: number|null, readsDesiredM?: number|null}[]
 * }} input
 */
export function ngsMix(input) {
  const volDesiredUl = input && input.volDesiredUl;
  const concDesiredNm = input && input.concDesiredNm;
  const waterTargetUl = input && "waterTargetUl" in input ? input.waterTargetUl : null;
  const rawSamples = input && Array.isArray(input.samples) ? input.samples : [];

  const hasVolDesired = volDesiredUl != null && Number.isFinite(Number(volDesiredUl));
  const hasConcDesired = concDesiredNm != null && Number.isFinite(Number(concDesiredNm));
  if (hasVolDesired && Number(volDesiredUl) < 0) {
    throw new Error("Vol desired must be non-negative");
  }
  if (hasConcDesired && Number(concDesiredNm) < 0) {
    throw new Error("Conc. desired must be non-negative");
  }
  if (waterTargetUl != null && waterTargetUl !== "" && !Number.isFinite(Number(waterTargetUl))) {
    throw new Error("Water-adjustment target volume must be a finite number");
  }

  const samples = rawSamples.map((row, i) => {
    const label = (row && row.label != null && String(row.label).trim()) || `Sample ${i + 1}`;
    const qubit = row && row.qubitNgPerUl != null && row.qubitNgPerUl !== "" ? Number(row.qubitNgPerUl) : null;
    const reads = row && row.readsDesiredM != null && row.readsDesiredM !== "" ? Number(row.readsDesiredM) : null;
    const missing = [];
    let concNm = null;
    let error = null;
    if (qubit == null) missing.push("Qubit concentration (ng/µL)");
    else if (!Number.isFinite(qubit)) error = "Qubit concentration must be a finite number";
    else if (qubit < 0) error = "Qubit concentration must be non-negative";
    else concNm = ngsMixConcNmFromQubit(qubit);

    const readMissing = reads == null;
    if (readMissing) missing.push("reads desired (M)");
    else if (!Number.isFinite(reads)) error = error || "Reads desired must be a finite number";

    return {
      label,
      qubitNgPerUl: qubit,
      readsDesiredM: readMissing || !Number.isFinite(reads) ? null : reads,
      concNm,
      volUl: null,
      mole: null,
      missing,
      error,
    };
  });

  const knownReads = samples.filter((s) => s.readsDesiredM != null);
  const totalReadsM = knownReads.length
    ? knownReads.reduce((sum, s) => sum + s.readsDesiredM, 0)
    : null;
  const allReadsKnown =
    samples.length > 0 && samples.every((s) => s.readsDesiredM != null && !s.error);

  const canMix =
    hasVolDesired &&
    hasConcDesired &&
    allReadsKnown &&
    totalReadsM != null &&
    totalReadsM !== 0;

  if (samples.length > 0 && totalReadsM === 0 && allReadsKnown) {
    for (const s of samples) {
      if (!s.error) s.error = "Total reads (F31) is 0; volume C_i is not calculated";
    }
  }

  for (const s of samples) {
    if (!canMix || s.error) continue;
    if (s.concNm == null) continue;
    if (s.concNm === 0) {
      s.error = "Sample concentration (nM) is 0; volume C_i is not calculated";
      continue;
    }
    // C_i = $H$3 * $G$3 * F_i / $F$31 / B_i
    s.volUl = (Number(concDesiredNm) * Number(volDesiredUl) * s.readsDesiredM) / totalReadsM / s.concNm;
    s.mole = s.concNm * s.volUl;
  }

  const volumes = samples.map((s) => s.volUl);
  const allVolKnown = samples.length > 0 && volumes.every((v) => v != null && Number.isFinite(v));
  const totalVolUl = allVolKnown ? volumes.reduce((sum, v) => sum + v, 0) : null;
  const moles = samples.map((s) => s.mole);
  const allMoleKnown = samples.length > 0 && moles.every((m) => m != null && Number.isFinite(m));
  const totalMole = allMoleKnown ? moles.reduce((sum, m) => sum + m, 0) : null;

  let poolConcNm = null;
  let poolConcNgPerUl = null;
  if (totalVolUl != null && totalMole != null) {
    if (totalVolUl === 0) {
      // H32 = SUM(D)/C31 would be division by zero
    } else {
      poolConcNm = totalMole / totalVolUl;
      poolConcNgPerUl = ngsMixQubitFromConcNm(poolConcNm);
    }
  }

  let waterUl = null;
  let waterOverflow = false;
  let dilutedConcNm = null;
  let dilutedConcNgPerUl = null;
  const hasWaterTarget = waterTargetUl != null && waterTargetUl !== "" && Number.isFinite(Number(waterTargetUl));
  if (hasWaterTarget && totalVolUl != null) {
    const target = Number(waterTargetUl);
    waterUl = target - totalVolUl; // Mixing (All)!C33 = 20-C31
    waterOverflow = waterUl < 0;
    const denom = totalVolUl + waterUl; // equals target
    if (poolConcNm != null && denom !== 0) {
      dilutedConcNm = (poolConcNm * totalVolUl) / denom;
      dilutedConcNgPerUl = ngsMixQubitFromConcNm(dilutedConcNm);
    }
  }

  return {
    volDesiredUl: hasVolDesired ? Number(volDesiredUl) : null,
    concDesiredNm: hasConcDesired ? Number(concDesiredNm) : null,
    waterTargetUl: hasWaterTarget ? Number(waterTargetUl) : null,
    fragmentBp: NGS_MIX_FRAGMENT_BP,
    gPerMolPerBp: NGS_MIX_G_PER_MOL_PER_BP,
    samples,
    totalReadsM,
    totalVolUl,
    totalMole,
    poolConcNm,
    poolConcNgPerUl,
    waterUl,
    waterOverflow,
    dilutedConcNm,
    dilutedConcNgPerUl,
  };
}

/** Normalise a DNA sequence: strip whitespace, uppercase. */
export function normalizeSequence(raw) {
  if (typeof raw !== "string") {
    throw new Error("Sequence must be a string");
  }
  return raw.replace(/\s+/g, "").toUpperCase();
}

export function validateDnaSequence(seq) {
  if (seq.length === 0) {
    throw new Error("Sequence is empty");
  }
  if (!/^[ACGT]+$/.test(seq)) {
    throw new Error("Sequence must contain only A, C, G, and T (ambiguous bases are not handled)");
  }
  return seq;
}

export function countBases(seq) {
  const counts = { A: 0, C: 0, G: 0, T: 0 };
  for (const b of seq) counts[b]++;
  return counts;
}

export function reverseComplement(seq) {
  let out = "";
  for (let i = seq.length - 1; i >= 0; i--) {
    out += COMPLEMENT[seq[i]];
  }
  return out;
}

export function isSelfComplementary(seq) {
  return seq === reverseComplement(seq);
}

/**
 * Wallace 2+4 rule for short oligos:
 *   Tm (°C) = 2(A+T) + 4(G+C)
 *
 * Thein & Wallace (1986), in Human Genetic Diseases: A Practical Approach,
 * pp. 33–50. Commonly used for oligos of about 14 nt or shorter.
 * No salt or concentration term. This method is not mixed with any other.
 */
export function tmWallace(rawSequence) {
  const seq = validateDnaSequence(normalizeSequence(rawSequence));
  const n = countBases(seq);
  const at = n.A + n.T;
  const gc = n.G + n.C;
  const tmC = 2 * at + 4 * gc;
  return {
    sequence: seq,
    length: seq.length,
    counts: n,
    at,
    gc,
    tmC,
  };
}

function terminalInit(base) {
  return base === "G" || base === "C" ? SANTALUCIA_1998_INIT.GC : SANTALUCIA_1998_INIT.AT;
}

/**
 * SantaLucia 1998 nearest-neighbour Tm for a perfectly matched DNA/DNA duplex.
 *
 * ΔH° and ΔS° are summed over the 10 Watson–Crick stacks plus initiation
 * at each terminus and, if the oligo is self-complementary, the symmetry
 * term (SantaLucia 1998, Table 2; parameters referenced to 1 M NaCl).
 *
 * Salt (Eq. 8): ΔS°([Na+]) = ΔS°(1 M) + 0.368 × N × ln[Na+]
 *   where N = length − 1 (number of nearest-neighbour stacks / phosphates
 *   per strand, for an oligo without terminal phosphates). ΔH° is taken
 *   as salt-independent. [Na+] is in mol/L. No magnesium term is applied
 *   (the 1998 paper treats monovalent salt only).
 *
 * Tm (°C) = ΔH° / (ΔS° + R ln(Ct / x)) − 273.15
 *   ΔH° in cal/mol, ΔS° in cal·K⁻¹·mol⁻¹,
 *   R = 1.9872 cal·K⁻¹·mol⁻¹ (SantaLucia & Hicks 2004),
 *   Ct = total strand concentration (mol/L),
 *   x = 4 for a non-self-complementary duplex (equimolar complementary
 *   strands), x = 1 if the oligo is self-complementary.
 *
 * @param {string} rawSequence
 * @param {{ ctMolPerL: number, sodiumMolPerL: number }} conditions
 */
export function tmSantaLucia1998(rawSequence, conditions) {
  const seq = validateDnaSequence(normalizeSequence(rawSequence));
  if (seq.length < 2) {
    throw new Error("Nearest-neighbour Tm requires a sequence of at least 2 nt");
  }
  const ctMolPerL = conditions.ctMolPerL;
  const sodiumMolPerL = conditions.sodiumMolPerL;
  assertPositive("total strand concentration Ct", ctMolPerL);
  assertPositive("sodium concentration", sodiumMolPerL);

  let dH_kcal = 0;
  let dS = 0;
  const stacks = [];
  for (let i = 0; i < seq.length - 1; i++) {
    const dinuc = seq[i] + seq[i + 1];
    const param = SANTALUCIA_1998_NN[dinuc];
    dH_kcal += param.h;
    dS += param.s;
    stacks.push({ dinuc, h: param.h, s: param.s });
  }

  const init5 = terminalInit(seq[0]);
  const init3 = terminalInit(seq[seq.length - 1]);
  dH_kcal += init5.h + init3.h;
  dS += init5.s + init3.s;

  const selfComp = isSelfComplementary(seq);
  if (selfComp) {
    dH_kcal += SANTALUCIA_1998_SYMMETRY.h;
    dS += SANTALUCIA_1998_SYMMETRY.s;
  }

  const nStacks = seq.length - 1;
  const dS_1M = dS;
  const saltCorr = 0.368 * nStacks * Math.log(sodiumMolPerL);
  const dS_salt = dS_1M + saltCorr;

  const dH_cal = dH_kcal * 1000;
  const x = selfComp ? 1 : 4;
  const lnTerm = Math.log(ctMolPerL / x);
  const denom = dS_salt + R_CAL * lnTerm;
  if (denom === 0 || !Number.isFinite(denom)) {
    throw new Error("Tm denominator is zero or not finite; check Ct and thermodynamics");
  }
  const tmK = dH_cal / denom;
  const tmC = tmK - 273.15;

  return {
    sequence: seq,
    length: seq.length,
    selfComplementary: selfComp,
    stacks,
    init5,
    init3,
    dH_kcal,
    dS_1M,
    nStacks,
    sodiumMolPerL,
    saltCorr,
    dS_salt,
    ctMolPerL,
    x,
    lnTerm,
    tmK,
    tmC,
  };
}
