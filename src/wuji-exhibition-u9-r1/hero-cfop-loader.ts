import { getCaseFormulas } from "../demonstrator/catalog";

export function getHeroPresetFormula(id: "gan-pll-08" | "gan-pll-21") {
  return getCaseFormulas(id)[0] ?? null;
}
