import { describe, expect, it } from "vitest";
import { FORMULAS } from "../demonstrator/catalog";
import { formulaHref, resolveStudioRoute } from "./routes";

describe("U10 studio routes", () => {
  it("opens the recognition drill without retiring the formula library or personal solve", () => {
    const drill = resolveStudioRoute("/drill");
    expect(drill.drill).toBe(true);
    expect(drill.personal).toBe(false);
    expect(drill.retired).toBe(false);
    expect(drill.missing).toBe(false);
    const solve = resolveStudioRoute("/solve");
    expect(solve.personal).toBe(true);
    expect(solve.drill).toBe(false);
    expect(solve.retired).toBe(false);
  });

  it("keeps the existing formula deep links", () => {
    const route = formulaHref("gan-oll-01", 0);
    expect(resolveStudioRoute(route).formula.id).toBe("gan-oll-01");
    expect(resolveStudioRoute(formulaHref(FORMULAS[0].case.id, 1)).drill).toBe(false);
    expect(resolveStudioRoute("/library/cfop/gan-f2l-90").missing).toBe(true);
  });
});
