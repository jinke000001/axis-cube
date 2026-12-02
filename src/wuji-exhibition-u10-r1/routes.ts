import { useEffect, useState } from "react";
import { readRoute } from "../site/router";
import { formulaHref, resolveFormulaRoute } from "../wuji-exhibition-u8-r1/routes";

export { formulaHref };

export function resolveStudioRoute(raw: string) {
  const path = raw.split("?")[0].replace(/\/$/, "") || "/";
  const drill = path === "/drill";
  const personal = path === "/solve" || path.startsWith("/solve/");
  const base = resolveFormulaRoute(drill || personal ? "/library" : raw);
  return { ...base, drill, personal };
}

export function useStudioRoute() {
  const read = () => readRoute() + (location.hash.startsWith("#/") ? "" : location.search);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const update = () => setRoute(read());
    const events = ["popstate", "hashchange", "axis:navigate"];
    events.forEach((name) => window.addEventListener(name, update));
    return () => events.forEach((name) => window.removeEventListener(name, update));
  }, []);
  const parsed = resolveStudioRoute(route);
  const [last, setLast] = useState(parsed.formula);
  useEffect(() => {
    if (!parsed.personal && !parsed.drill) setLast(parsed.formula);
  }, [route, parsed.personal, parsed.drill, parsed.formula]);
  return { ...parsed, formula: parsed.personal || parsed.drill ? last : parsed.formula };
}
