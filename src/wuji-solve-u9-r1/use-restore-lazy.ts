import { useEffect, useMemo, useRef, useState } from "react";
import type { Palette } from "../core/cube";
import type { PersonalRestoreFlow, PersonalRestoreState } from "./flow";

const IDLE_RESTORE_STATE: PersonalRestoreState = {
  source: null,
  recovery: null,
  capturing: false,
  busy: false,
  phase: "idle",
  error: "",
  notice: "",
  motionFailed: false,
};

type RestoreRuntimePromise = Promise<PersonalRestoreFlow>;

export function useRestoreLazy(active = true) {
  const flowRef = useRef<PersonalRestoreFlow | null>(null);
  const promiseRef = useRef<RestoreRuntimePromise | null>(null);
  const disposedRef = useRef(false);
  const [state, setState] = useState<PersonalRestoreState>(IDLE_RESTORE_STATE);

  const ensureFlow = useMemo(
    () => () => {
      if (flowRef.current) return Promise.resolve(flowRef.current);
      if (!promiseRef.current) {
        promiseRef.current = import("./use-restore-runtime").then((m) => {
          const created = m.createRestoreRuntime(true);
          if (disposedRef.current) {
            created.dispose();
            return created;
          }
          flowRef.current = created;
          created.subscribe(() => {
            if (!disposedRef.current) setState(created.snapshot());
          });
          created.activate();
          setState(created.snapshot());
          return created;
        });
      }
      return promiseRef.current;
    },
    [],
  );

  useEffect(() => {
    disposedRef.current = false;
    if (active) {
      void ensureFlow();
    }
    return () => {
      disposedRef.current = true;
      flowRef.current?.dispose();
      flowRef.current = null;
      promiseRef.current = null;
    };
  }, [active, ensureFlow]);

  useEffect(() => {
    if (active) void ensureFlow();
  }, [active, ensureFlow]);

  const flow = useMemo(
    () => ({
      openCapture: () => {
        void ensureFlow().then((f) => f.openCapture());
      },
      closeCapture: () => {
        flowRef.current?.closeCapture();
      },
      cancel: () => {
        flowRef.current?.cancel();
      },
      inputChanged: () => {
        flowRef.current?.inputChanged();
      },
      submit: async (facelets: string, palette: Palette, name = "我的魔方") => {
        const f = await ensureFlow();
        return f.submit(facelets, palette, name);
      },
      importSession: async (file: File) => {
        const f = await ensureFlow();
        return f.importSession(file);
      },
      retryMotion: () => {
        flowRef.current?.retryMotion();
      },
    }),
    [ensureFlow],
  );

  return { flow, state };
}
