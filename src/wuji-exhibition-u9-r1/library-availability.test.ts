import { describe, expect, it } from "vitest";
import { FORMULAS } from "../demonstrator/catalog";
import {
  availableDemonstrationCount as legacyCount,
  isDemonstrationAvailable as legacyAvailable,
  approvedEntry as legacyEntry,
} from "../wuji-exhibition-u8-r1/availability";
import {
  approvedEntry,
  availableDemonstrationCount,
  isDemonstrationAvailable,
} from "./library-availability";

describe("compact-demonstrations library-availability parity", () => {
  it("matches u8-r1/availability across all 121 formulas and invalid IDs", () => {
    expect(availableDemonstrationCount).toBe(legacyCount);
    for (const formula of FORMULAS) {
      expect(isDemonstrationAvailable(formula.id)).toBe(
        legacyAvailable(formula.id),
      );
      const compact = approvedEntry(formula.id);
      const legacy = legacyEntry(formula.id);
      expect(!!compact).toBe(!!legacy);
      if (compact && legacy) {
        expect(compact.u4Export).toBe(legacy.u4Export);
      }
    }
    expect(isDemonstrationAvailable("missing-case")).toBe(false);
    expect(approvedEntry("missing-case")).toBeUndefined();
  });
});
