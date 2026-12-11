import { lazy, Suspense, useCallback, useState } from "react";
import { navigate, readRoute } from "../site/router";
import "../style.css";
import "../demonstrator/demonstrator.css";
import "../wuji-exhibition-u8-r1/solve.css";
import "./mobile-capture.css";
import HeroPoster from "./HeroPoster";

const HERO_SEEN_KEY = "axis.hero.seen.v12";

function shouldOpenHeroOnBoot(): boolean {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get("hero") === "0") return false;
  if (params.get("hero") === "1") return true;
  const route = readRoute();
  const isHome = route === "/" || route === "/index.html";
  if (!isHome) return false;
  try {
    return window.sessionStorage.getItem(HERO_SEEN_KEY) !== "1";
  } catch {
    return true;
  }
}

const INITIAL_HERO = shouldOpenHeroOnBoot();

// Pre-fire the active branch chunks immediately in parallel with the GLB preload.
if (typeof window !== "undefined") {
  if (INITIAL_HERO) {
    void import("./ShowcaseHeroApp");
    void import("./hero-solve54-data");
  } else {
    void import("./ExhibitionApp");
  }
}

const LazyShowcaseHeroApp = lazy(() => import("./ShowcaseHeroApp"));
const LazyExhibitionApp = lazy(() => import("./ExhibitionApp"));

function NothingBootShell() {
  if (INITIAL_HERO) {
    const hasEarlyPoster =
      typeof document !== "undefined" && document.getElementById("axis-boot-poster") != null;
    return (
      <div className="cd-boot-shell is-poster" role="status" aria-label="正在加载展台">
        {hasEarlyPoster ? null : <HeroPoster />}
      </div>
    );
  }
  return (
    <div className="cd-boot-shell" role="status" aria-label="正在加载展台">
      <div className="cd-boot-reticle" aria-hidden="true" />
      <div className="cd-boot-code">
        <span className="cd-boot-dot" aria-hidden="true" />
        <span>AXIS // WUJI-HAND // BOOT</span>
      </div>
    </div>
  );
}

export default function AppShell() {
  const [heroOpen, setHeroOpen] = useState(INITIAL_HERO);
  const [heroRunKey, setHeroRunKey] = useState(0);

  const exitHeroToLibrary = useCallback(() => {
    try {
      window.sessionStorage.setItem(HERO_SEEN_KEY, "1");
    } catch {
      // ignore storage errors
    }
    setHeroOpen(false);
  }, []);

  const exitHeroToSolve = useCallback(() => {
    try {
      window.sessionStorage.setItem(HERO_SEEN_KEY, "1");
    } catch {
      // ignore storage errors
    }
    navigate("/solve");
    setHeroOpen(false);
  }, []);

  const reopenHero = useCallback(() => {
    setHeroRunKey((n) => n + 1);
    setHeroOpen(true);
  }, []);

  return (
    <Suspense fallback={<NothingBootShell />}>
      {heroOpen ? (
        <LazyShowcaseHeroApp
          runKey={heroRunKey}
          onExitToLibrary={exitHeroToLibrary}
          onExitToSolve={exitHeroToSolve}
        />
      ) : (
        <LazyExhibitionApp onReopenHero={reopenHero} />
      )}
    </Suspense>
  );
}
