import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { PersistedState } from "../types";
import { loadState, saveState } from "../lib/storage";

export function usePersistentState(): [PersistedState, Dispatch<SetStateAction<PersistedState>>] {
  const [state, setState] = useState<PersistedState>(loadState);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const timer = window.setTimeout(() => saveState(stateRef.current), 300);
    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    const flush = () => saveState(stateRef.current);
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  return [state, setState];
}
