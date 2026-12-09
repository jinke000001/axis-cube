import {
  BackSide,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PMREMGenerator,
  RingGeometry,
  Scene,
  SphereGeometry,
  TorusGeometry,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import type { StageEdition, ThemeMode } from "./types";

export interface StudioEnvironments {
  dark: WebGLRenderTarget;
  light: WebGLRenderTarget;
  dispose(): void;
}

/**
 * Generates high-contrast sculptural studio IBL environments entirely in code
 * (zero external HDRI fetches, 100% CSP 'self' compliant). High-contrast ribbon
 * softboxes create sweeping liquid-mercury specular flow across curved metal.
 */
export function createStudioEnvironments(
  renderer: WebGLRenderer,
): StudioEnvironments {
  const pmrem = new PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const build = (theme: ThemeMode): WebGLRenderTarget => {
    const env = new Scene();
    const isDark = theme === "dark";

    // Enclosing studio dome
    const dome = new Mesh(
      new SphereGeometry(12, 32, 24),
      new MeshBasicMaterial({
        color: isDark ? "#05070b" : "#dde4ec",
        side: BackSide,
      }),
    );
    env.add(dome);

    // Overhead main diffused softbox strip (creates the hero specular crown)
    const topStrip = new Mesh(
      new PlaneGeometry(10, 2.8),
      new MeshBasicMaterial({
        color: isDark ? new Color(3.6, 4.0, 4.7) : new Color(2.8, 2.95, 3.2),
      }),
    );
    topStrip.position.set(0.4, 6.2, 1.4);
    topStrip.lookAt(0, 0, 0);
    env.add(topStrip);

    // Left cool liquid-silver vertical ribbon
    const leftRibbon = new Mesh(
      new PlaneGeometry(2.2, 8.5),
      new MeshBasicMaterial({
        color: isDark ? new Color(2.1, 2.9, 4.1) : new Color(1.9, 2.3, 2.8),
      }),
    );
    leftRibbon.position.set(-6.5, 2.1, 2.6);
    leftRibbon.lookAt(0, 0.35, 0);
    env.add(leftRibbon);

    // Right warm platinum kicker strip for sculptural depth separation
    const rightRibbon = new Mesh(
      new PlaneGeometry(2.6, 6.8),
      new MeshBasicMaterial({
        color: isDark ? new Color(3.1, 2.85, 2.65) : new Color(2.4, 2.35, 2.25),
      }),
    );
    rightRibbon.position.set(6.4, 2.8, 1.8);
    rightRibbon.lookAt(0, 0.35, 0);
    env.add(rightRibbon);

    // Rear crisp chrome rim halo
    const rearStrip = new Mesh(
      new PlaneGeometry(9.5, 1.6),
      new MeshBasicMaterial({
        color: isDark ? new Color(2.4, 3.1, 3.9) : new Color(2.2, 2.4, 2.6),
      }),
    );
    rearStrip.position.set(0, 3.4, -6.5);
    rearStrip.lookAt(0, 0.35, 0);
    env.add(rearStrip);

    // Subtle lower horizon bounce ring so undersides of fingers stay sculpted, never pitch black
    const bounceRing = new Mesh(
      new RingGeometry(3.2, 7.2, 48),
      new MeshBasicMaterial({
        color: isDark ? new Color(0.42, 0.52, 0.66) : new Color(1.15, 1.2, 1.28),
      }),
    );
    bounceRing.rotation.x = -Math.PI / 2;
    bounceRing.position.y = -3.8;
    env.add(bounceRing);

    // Intentional dark negative-fill panels in light mode so liquid chrome keeps dramatic contrast!
    if (!isDark) {
      const negLeft = new Mesh(
        new PlaneGeometry(4.2, 7),
        new MeshBasicMaterial({ color: "#1c232d" }),
      );
      negLeft.position.set(-5.8, 1.2, -3.5);
      negLeft.lookAt(0, 0.35, 0);
      env.add(negLeft);

      const negRight = new Mesh(
        new PlaneGeometry(4.0, 6.5),
        new MeshBasicMaterial({ color: "#27303c" }),
      );
      negRight.position.set(5.4, 0.8, -3.8);
      negRight.lookAt(0, 0.35, 0);
      env.add(negRight);
    }

    const target = pmrem.fromScene(env, 0.025);
    env.traverse((obj) => {
      if (obj instanceof Mesh) {
        obj.geometry.dispose();
        (obj.material as MeshBasicMaterial).dispose();
      }
    });
    return target;
  };

  const dark = build("dark");
  const light = build("light");
  pmrem.dispose();

  return {
    dark,
    light,
    dispose() {
      dark.dispose();
      light.dispose();
    },
  };
}

export interface StudioPlinth {
  root: Group;
  applyTheme(theme: ThemeMode, edition: StageEdition): void;
  dispose(): void;
}

/**
 * Replaces the utilitarian GridHelper with a sculptural obsidian/glacier plinth
 * featuring a machined circular dais and concentric liquid-chrome inlay rings
 * floating cleanly over the infinite CSS studio atmosphere.
 */
export function createStudioPlinth(): StudioPlinth {
  const root = new Group();
  root.name = "u11-studio-plinth";

  const daisMat = new MeshPhysicalMaterial({
    color: "#11161f",
    metalness: 0.84,
    roughness: 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.15,
  });

  const dais = new Mesh(new CylinderGeometry(0.54, 0.58, 0.018, 96), daisMat);
  dais.position.set(0, 0.011, -0.04);
  root.add(dais);

  const rimMat = new MeshPhysicalMaterial({
    color: "#d9e4f0",
    metalness: 0.98,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.7,
  });

  const outerRim = new Mesh(new TorusGeometry(0.542, 0.0024, 16, 128), rimMat);
  outerRim.rotation.x = Math.PI / 2;
  outerRim.position.set(0, 0.02, -0.04);
  root.add(outerRim);

  const innerRingMat = new MeshStandardMaterial({
    color: "#768a9e",
    metalness: 0.92,
    roughness: 0.2,
    envMapIntensity: 1.2,
    transparent: true,
    opacity: 0.45,
  });

  const innerRing = new Mesh(
    new TorusGeometry(0.24, 0.0012, 12, 96),
    innerRingMat,
  );
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.set(0, 0.0205, -0.02);
  root.add(innerRing);

  const applyTheme = (theme: ThemeMode, edition: StageEdition) => {
    const isDark = theme === "dark";
    const isMercury = edition === "mercury";

    if (isDark) {
      daisMat.color.set(isMercury ? "#0b0f16" : "#10151d");
      daisMat.metalness = isMercury ? 0.82 : 0.58;
      daisMat.roughness = isMercury ? 0.26 : 0.34;
      daisMat.envMapIntensity = isMercury ? 0.92 : 0.72;

      rimMat.color.set(isMercury ? "#e2ecf7" : "#cdd7e0");
      rimMat.roughness = isMercury ? 0.07 : 0.14;
      innerRingMat.color.set(isMercury ? "#869db4" : "#6b7d8e");
      innerRingMat.opacity = isMercury ? 0.44 : 0.3;
    } else {
      daisMat.color.set(isMercury ? "#d5dde7" : "#e9edf2");
      daisMat.metalness = isMercury ? 0.42 : 0.16;
      daisMat.roughness = isMercury ? 0.22 : 0.36;
      daisMat.envMapIntensity = isMercury ? 0.85 : 0.6;

      rimMat.color.set(isMercury ? "#f5f8fc" : "#b8c4d1");
      rimMat.roughness = isMercury ? 0.06 : 0.16;
      innerRingMat.color.set("#8b99a8");
      innerRingMat.opacity = 0.4;
    }
  };

  return {
    root,
    applyTheme,
    dispose() {
      root.traverse((obj) => {
        if (obj instanceof Mesh) obj.geometry.dispose();
      });
      daisMat.dispose();
      rimMat.dispose();
      innerRingMat.dispose();
    },
  };
}
