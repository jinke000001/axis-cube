/** Showcase material recipes for the U11 gallery. Sticker albedo is never retinted. */
export type Edition = "mercury" | "atelier";
export type GalleryTheme = "obsidian" | "glacier";
export type ArmRole = "alloy" | "shell" | "graphite" | "rubber" | "accent";

export interface GalleryLook {
  edition: Edition;
  theme: GalleryTheme;
  crystal: boolean;
  accurate: boolean;
}

export interface SurfaceRecipe {
  color?: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  transmission: number;
  thickness: number;
  ior: number;
  opacity: number;
  sheen: number;
  sheenColor: string;
  sheenRoughness: number;
  envMapIntensity: number;
  anisotropy: number;
  anisotropyRotation: number;
  attenuationColor: string;
  attenuationDistance: number;
  emissive: string;
  emissiveIntensity: number;
}

export interface StudioTone {
  background: string;
  exposure: number;
  environmentIntensity: number;
  sigma: number;
}

const base = (patch: Partial<SurfaceRecipe> & Pick<SurfaceRecipe, "metalness" | "roughness">): SurfaceRecipe => ({
  metalness: patch.metalness,
  roughness: patch.roughness,
  color: patch.color,
  clearcoat: patch.clearcoat ?? 0,
  clearcoatRoughness: patch.clearcoatRoughness ?? 0.12,
  transmission: patch.transmission ?? 0,
  thickness: patch.thickness ?? 0,
  ior: patch.ior ?? 1.5,
  opacity: patch.opacity ?? 1,
  sheen: patch.sheen ?? 0,
  sheenColor: patch.sheenColor ?? "#ffffff",
  sheenRoughness: patch.sheenRoughness ?? 1,
  envMapIntensity: patch.envMapIntensity ?? 1,
  anisotropy: patch.anisotropy ?? 0,
  anisotropyRotation: patch.anisotropyRotation ?? 0,
  attenuationColor: patch.attenuationColor ?? "#ffffff",
  attenuationDistance: patch.attenuationDistance ?? 1e6,
  emissive: patch.emissive ?? "#000000",
  emissiveIntensity: patch.emissiveIntensity ?? 0,
});

export function studioTone(theme: GalleryTheme): StudioTone {
  return theme === "obsidian"
    ? { background: "#07080c", exposure: 0.84, environmentIntensity: 1.0, sigma: 0.055 }
    : { background: "#e6edf4", exposure: 1.02, environmentIntensity: 0.92, sigma: 0.07 };
}

/** Liquid chrome reads as metal only when the base color is a mid silver, not white. */
export function handRecipe(edition: Edition, crystal: boolean): SurfaceRecipe {
  if (crystal) {
    return base({
      color: "#e8f3f8",
      metalness: 0,
      roughness: 0.03,
      clearcoat: 0.45,
      clearcoatRoughness: 0.04,
      transmission: 0.96,
      thickness: 0.018,
      ior: 1.47,
      opacity: 1,
      envMapIntensity: 1.15,
      attenuationColor: "#c5daf0",
      attenuationDistance: 0.22,
    });
  }
  if (edition === "atelier") {
    return base({
      color: "#f3e6d4",
      metalness: 0,
      roughness: 0.46,
      clearcoat: 0.48,
      clearcoatRoughness: 0.16,
      sheen: 0.55,
      sheenColor: "#ffd8b0",
      sheenRoughness: 0.4,
      envMapIntensity: 0.22,
      emissive: "#8a6848",
      emissiveIntensity: 0.28,
    });
  }
  return base({
    color: "#8d98a8",
    metalness: 1,
    roughness: 0.06,
    clearcoat: 0.62,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.05,
    anisotropy: 0.22,
    anisotropyRotation: 0.6,
  });
}

export function armRecipe(role: ArmRole): SurfaceRecipe {
  if (role === "graphite") {
    return base({
      color: "#2a3138",
      metalness: 1,
      roughness: 0.36,
      anisotropy: 0.86,
      anisotropyRotation: 1.15,
      envMapIntensity: 0.78,
    });
  }
  if (role === "rubber") {
    return base({ color: "#121416", metalness: 0, roughness: 0.74, envMapIntensity: 0.3 });
  }
  if (role === "accent") {
    return base({
      color: "#e7eef6",
      metalness: 1,
      roughness: 0.06,
      clearcoat: 0.4,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.3,
    });
  }
  return base({
    color: role === "shell" ? "#aeb8c4" : "#9aa6b4",
    metalness: 1,
    roughness: role === "shell" ? 0.09 : 0.055,
    clearcoat: 0.22,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.2,
    anisotropy: 0.12,
  });
}

export function diskRecipe(theme: GalleryTheme): SurfaceRecipe {
  return theme === "obsidian"
    ? base({
        color: "#161b24",
        metalness: 1,
        roughness: 0.08,
        clearcoat: 0.28,
        clearcoatRoughness: 0.1,
        envMapIntensity: 1.28,
      })
    : base({
        color: "#c5d0dc",
        metalness: 0.94,
        roughness: 0.22,
        clearcoat: 0.2,
        clearcoatRoughness: 0.14,
        envMapIntensity: 0.95,
      });
}

export function cubeBodyRecipe(edition: Edition): SurfaceRecipe {
  return edition === "atelier"
    ? base({
        color: "#1c1816",
        metalness: 0.14,
        roughness: 0.46,
        clearcoat: 0.28,
        clearcoatRoughness: 0.2,
        envMapIntensity: 0.45,
      })
    : base({
        color: "#12141a",
        metalness: 0.9,
        roughness: 0.3,
        clearcoat: 0.5,
        clearcoatRoughness: 0.16,
        envMapIntensity: 0.72,
      });
}

/** Metalness stays 0 so the six sticker hues are not pulled toward the environment. */
export function stickerRecipe(edition: Edition, accurate: boolean): SurfaceRecipe {
  if (accurate) {
    return base({
      metalness: 0,
      roughness: 0.42,
      clearcoat: 0.12,
      clearcoatRoughness: 0.3,
      envMapIntensity: 0.18,
    });
  }
  return edition === "atelier"
    ? base({
        metalness: 0,
        roughness: 0.32,
        clearcoat: 0.42,
        clearcoatRoughness: 0.16,
        envMapIntensity: 0.32,
      })
    : base({
        metalness: 0,
        roughness: 0.18,
        clearcoat: 0.82,
        clearcoatRoughness: 0.07,
        envMapIntensity: 0.48,
      });
}

export function fingerGlow(edition: Edition, crystal: boolean): { color: string; intensity: number } {
  if (crystal) return { color: "#d7f4ff", intensity: 0.16 };
  if (edition === "atelier") return { color: "#c5d5e2", intensity: 0.26 };
  return { color: "#9fd4ff", intensity: 0.4 };
}

export function armRoleFromHex(hex: string): ArmRole | null {
  switch (hex.toLowerCase()) {
    case "b8c0c0":
      return "alloy";
    case "dedfd5":
      return "shell";
    case "252c2e":
      return "graphite";
    case "151b1b":
      return "rubber";
    case "d3a46d":
      return "accent";
    default:
      return null;
  }
}
