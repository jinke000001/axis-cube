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
  specularIntensity: number;
  specularColor: string;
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
  specularIntensity: patch.specularIntensity ?? 1,
  specularColor: patch.specularColor ?? "#ffffff",
});

export function studioTone(theme: GalleryTheme): StudioTone {
  return theme === "obsidian"
    ? { background: "#07080c", exposure: 0.74, environmentIntensity: 0.42, sigma: 0.14 }
    : { background: "#f4f8fb", exposure: 0.96, environmentIntensity: 0.62, sigma: 0.08 };
}

/** Liquid chrome stays dark silver. Crystal is a thin dielectric, not a mirror. */
export function handRecipe(edition: Edition, crystal: boolean, theme: GalleryTheme = "obsidian"): SurfaceRecipe {
  if (crystal) {
    return base({
      color: "#d5e4f0",
      metalness: 0,
      roughness: 0.06,
      clearcoat: 0.55,
      clearcoatRoughness: 0.08,
      transmission: 0.55,
      thickness: 0.02,
      ior: 1.45,
      opacity: 1,
      envMapIntensity: 1.25,
      attenuationColor: "#c5dced",
      attenuationDistance: 0.09,
      specularIntensity: 1,
      specularColor: "#f4fbff",
    });
  }
  if (edition === "atelier") {
    const light = theme === "glacier";
    return base({
      color: light ? "#f8e7d4" : "#f0c9a4",
      metalness: 0,
      roughness: light ? 0.3 : 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      sheen: 0.12,
      sheenColor: "#ffc48a",
      sheenRoughness: 0.35,
      envMapIntensity: light ? 0.34 : 0.48,
      emissive: "#a86840",
      emissiveIntensity: light ? 0.1 : 0.16,
      specularIntensity: 0.5,
      specularColor: "#ffe0c2",
    });
  }
  const light = theme === "glacier";
  return base({
    color: light ? "#242c36" : "#323b46",
    metalness: 1,
    roughness: light ? 0.38 : 0.34,
    clearcoat: 0,
    clearcoatRoughness: 0.3,
    envMapIntensity: light ? 0.28 : 0.4,
    anisotropy: 0.45,
    anisotropyRotation: 0.8,
    specularIntensity: light ? 0.45 : 0.55,
    specularColor: "#b7c4d2",
  });
}

export function armRecipe(role: ArmRole): SurfaceRecipe {
  if (role === "graphite") {
    return base({
      color: "#242a31",
      metalness: 1,
      roughness: 0.42,
      anisotropy: 0.9,
      anisotropyRotation: 1.15,
      envMapIntensity: 0.45,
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
    color: role === "shell" ? "#66717e" : "#5c6774",
    metalness: 1,
    roughness: role === "shell" ? 0.18 : 0.14,
    clearcoat: 0.1,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.58,
    anisotropy: 0.2,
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
