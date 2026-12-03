# moltools

Molecular biology lab calculators. Static HTML, CSS, and JavaScript, served from the repository root.

**Site:** https://charlc89.github.io/moltools/  
**Repository:** https://github.com/charlc89/moltools

Each calculator shows its formula, the inputs, and the substitution with the current numbers. The pages report DNA amounts, concentrations, volumes, melting temperatures, reagent component amounts, and NGS library mixing volumes. They do not invent or ship sample wet-lab protocols. The Reagents page can store a user-posted recipe in that browser, and the Protocols page can store a user-posted protocol in that browser. The public Protocols list includes a user-supplied protocol from the attached document (XTT TROP2 ADC).

## Calculators

| Page | What it computes |
| --- | --- |
| [Ligation](https://charlc89.github.io/moltools/ligation.html) | Insert mass and pipette volumes from vector mass, lengths, and an insert:vector molar ratio, for one or more inserts |
| [Dilution](https://charlc89.github.io/moltools/dilution.html) | Stock and diluent volumes from C₁V₁ = C₂V₂ |
| [Molarity](https://charlc89.github.io/moltools/molarity.html) | Interconversion of mass, molecular weight, volume, and molarity |
| [dsDNA mass / moles](https://charlc89.github.io/moltools/dsdna.html) | Mass ↔ moles for double-stranded DNA, using 650 g·mol⁻¹·bp⁻¹ |
| [Melting temperature](https://charlc89.github.io/moltools/tm.html) | Wallace 2+4 and SantaLucia 1998, reported as two separate methods |
| [Reagents](https://charlc89.github.io/moltools/reagents.html) | Component amounts for a shared final volume (solid mass from MW, or stock volume from C₁V₁ = C₂V₂). A completed preparation can be posted to the Recipes list in that browser |
| [NGS mix](https://charlc89.github.io/moltools/ngs-mix.html) | Pool volumes from Qubit concentration (ng/µL) and desired reads, using the arithmetic in the attached mixing workbook |
| [Protocols](https://charlc89.github.io/moltools/protocols.html) | Enter a protocol (title, optional source, materials, and steps) and post it to a list on that page. The public list includes a user-supplied protocol from the attached document (XTT TROP2 ADC) |

This is a project GitHub Pages site, so the base path is `/moltools/`. Links and assets are relative to each page (all HTML files sit at the repository root).

## Formula sources

Do not treat these notes as a substitute for the cited pages. Each calculator page also lists the sources in place.

**Ligation.**  
For each insert *i*, independently:  
insert mass_i (ng) = vector mass (ng) × (insert bp_i / vector bp) × (insert:vector molar ratio_i).  
Moles_i = mass_i (g) / (bp_i × 650 g·mol⁻¹·bp⁻¹).  
Volume_i (µL) = mass_i (ng) / concentration_i (ng/µL).  
Totals are sums of those per-insert results.
The ligation reaction section is a fixed 5 µL mix: vector and each insert at their calculated volumes, 0.5 µL of 10X T4 ligase buffer, 0.25 µL of T4 ligase, and water as the remainder, V_water = 4.25 − V_DNA. If water is negative, that value is shown and is not clamped. A missing DNA stock concentration leaves that volume blank; it is not invented. The 0.5 µL of 10X buffer in 5 µL is a 1X final concentration (0.5/5).

- New England Biolabs, [Ligation Protocol with T4 DNA Ligase (NEB #M0202)](https://www.neb.com/en/protocols/dna-ligation-with-t4-dna-ligase-m0202). Example: 50 ng of a 4 kb vector with a 1 kb insert at 1:3 vector:insert → 37.5 ng insert. Guidance (not a hidden default): about 20–30 fmol of vector, insert:vector ratios 1:1 to 1:10 for single insertions, combined DNA 1–10 ng/µL.
- New England Biolabs, [How to calculate the molarity of ends?](https://www.neb.com/en/faqs/how-to-calculate-the-molarity-of-ends). Example: 50 ng of a 5 kb vector, 1 kb insert, 3:1 → 30 ng insert.

Multiple inserts use the same published two-partner formula once per fragment; this is not an assembly protocol. The 0.5 µL buffer and 0.25 µL ligase volumes in the 5 µL mix were supplied for this calculator and are not taken from the NEB 20 µL protocol table. Incubation times and other protocol steps are not specified.

**Dilution.**  
C₁V₁ = C₂V₂; V₁ = (C₂ × V₂) / C₁; V_diluent = V₂ − V₁. Standard conservation of solute. C₁ and C₂ must share a unit, as must the volumes.

**Molarity.**  
n = m / M; c = n / V; m = c × V × M. Unit conversions are explicit (mg, µg, kDa, mL, µL, mM, µM, and so on). Da is treated as numerically equal to g/mol.

**Reagents.**  
For a preparation with a shared final volume, each component uses one labeled mode:
- Solid / from formula weight: mass = c × V × MW (the same identity as the molarity calculator).
- From a stock solution: V_stock = (C₂ × V_final) / C₁ (C₁V₁ = C₂V₂). Concentrations must share a unit, or both be molar units (M, mM, µM, nM, pM).
Water / diluent: V_water = V_final − Σ V_stock. Solids contribute mass only, not a liquid volume. A negative remainder is reported and is not clamped. Missing inputs are left blank.

After the amounts have been calculated, **Post recipe** adds the named preparation to the Recipes section on the same page. A name and complete inputs for every component (and a final volume) are required; missing values are not invented. A negative water remainder may be posted if the arithmetic is complete; it is shown as a flagged overflow and is not rescaled. Posted recipes are labeled as user-posted on that browser, not as a cited published source, and are stored in localStorage. This is a static GitHub Pages site and cannot publish a recipe to the public repository from the browser. Each locally posted recipe can be copied as plain text or downloaded as JSON, and can be removed from the local list. If only the local list is empty, the “No recipes yet.” state applies to those local entries; public recipes remain. A narrow left-hand list of recipe names jumps to that entry on the page; on a narrow screen the same links sit in a compact list above the calculator. The public Recipes list includes five user-supplied preparations (5X ISO Buffer, 2X Gibson Assembly MM, SAN digestion buffer, 30% Sucrose buffer, and 40% PEG8000 AAV Concentrator). They are component amounts as supplied, not a cited published source and not a protocol.

**Protocols.**  
The Protocols page is an input form only. A title and at least one non-empty step are required to post; materials, source / citation, and notes are optional. Missing text is not invented. **Post protocol** appends the entry to a list on the same page, labeled as user-posted on that browser, not as a cited published source (a source the user entered is shown as user-entered). Posted protocols are stored in localStorage. This is a static GitHub Pages site and cannot publish a protocol to the public repository from the browser. Each locally posted protocol can be copied as plain text or downloaded as JSON, and can be removed from the local list. A narrow left-hand list of protocol titles jumps to that entry; on a narrow screen the same links sit in a compact list above the form. The public list includes one user-supplied protocol from the attached document (XTT TROP2 ADC). It is presented as written, not as a cited published source, and is not a sample invented for the page.

**NGS sample mixing.**  
Taken from an attached Excel workbook with three sheets — Mixing (Flu), Mixing (Macrophage), and Mixing (All) — that share the same mixing formulas. There is no cited kit or literature source in the file.

For each sample *i*:  
B_i (nM) = (J_i × 1 000 000) / (400 × 660), where J_i is Qubit concentration in ng/µL (Mixing (Flu)!B3 = `(J3*1000000)/(400*660)`).  
C_i (µL) = H3 × G3 × F_i / F31 / B_i (Mixing (Flu)!C3 = `$H$3*$G$3*F3/$F$31/B3`). H3 is Conc. desired (nM), G3 is Vol desired (µL), F_i is reads desired (M), F31 = Σ F.  
D_i = B_i × C_i (header “mole” on Mixing (Flu); the product is in nM·µL).  
C31 = Σ C, H32 = (Σ D) / C31, J32 = H32 × (400 × 660) / 1 000 000 (ng/µL).

The numbers 400 and 660 are written into every B and J formula. The workbook does not label them. This calculator uses those written constants (400 as bp, 660 as g·mol⁻¹·bp⁻¹) and does not substitute the 650 g·mol⁻¹·bp⁻¹ used on the dsDNA page.

Mixing (All)!C33 (“+H2O”) is `=20-C31`. That 20 is a constant in the formula, not Vol desired (G3 is 30 µL on that sheet). H33 (“diluted”) = H32 × C31 / (C31 + C33); J33 = H33 × (400 × 660) / 1 000 000. A negative remainder is reported and is not rescaled. A hidden column I (“Conc. Used”) contains `=#REF!/C3` and is not calculated. Missing inputs are left blank.

**dsDNA mass / moles.**  
MW = length (bp) × 650 g·mol⁻¹·bp⁻¹.  
This is the constant stated on New England Biolabs, [Nucleic Acid Data](https://www.neb.com/en/tools-and-resources/usage-guidelines/nucleic-acid-data): “MW of a double-stranded DNA molecule = (# of base pairs) × (650 daltons/base pair).” The same page also gives 617.96 g/mol as the average molecular weight of a base pair excluding the water lost in polymerization, and its tabulated µg ↔ pmol examples (for example 1 pmol of 1000 bp DNA = 0.66 µg) are consistent with 660 Da/bp. This site follows the written 650 formula and does not switch to 660. Linear dsDNA moles of ends = 2 × moles of molecules. N_A = 6.02214076×10²³ mol⁻¹ (SI exact, 2019).

**Melting temperature — two methods, never mixed.**

1. *Wallace 2+4* (short oligos): Tm (°C) = 2(A+T) + 4(G+C). Thein, S. L. & Wallace, R. B. (1986), in *Human Genetic Diseases: A Practical Approach*, pp. 33–50. No salt or concentration term. Commonly applied to oligos of about 14 nt or shorter.
2. *SantaLucia 1998 nearest-neighbour:* unified ΔH° / ΔS° parameters in 1 M NaCl (SantaLucia, J., Jr. (1998) *Proc. Natl Acad. Sci. USA* 95:1460–1465, Table 2), initiation at each terminus, symmetry term if the oligo is self-complementary, salt correction ΔS°([Na⁺]) = ΔS°(1 M) + 0.368 × N × ln[Na⁺] with N = length − 1 (Eq. 8), and  
   Tm (°C) = ΔH° / (ΔS° + R ln(C_t / x)) − 273.15,  
   with R = 1.9872 cal·K⁻¹·mol⁻¹ (SantaLucia & Hicks, 2004, *Annu. Rev. Biophys. Biomol. Struct.* 33:415–440) and x = 4 (non-self-complementary) or 1 (self-complementary). C_t is total strand concentration. Defaults shown on the page, and changeable, are C_t = 250 nM and [Na⁺] = 50 mM. Magnesium is not modelled.

## Verification

Calculation lives in [`js/calc.js`](js/calc.js). The site and the tests import the same module so the arithmetic cannot drift.

```bash
node test/verify.mjs
```

The script exits non-zero if any case fails. Cases include NEB protocol and FAQ worked examples, exact rearrangements of the cited formulae, the Biopython `Tm_Wallace` example `ACGTTGCAATGCCGTA` → 48 °C, and fully expanded SantaLucia 1998 arithmetic for CGTTGA and the self-complementary hexamer GCATGC.

## Local preview

All pages are static. From the parent of this directory, so that the path prefix matches Pages:

```bash
python3 -m http.server 8080 --directory ..
```

Then open http://localhost:8080/moltools/ (if this folder is named `moltools`).

## License

MIT, Copyright © 2026 Wai Fong Chan.
