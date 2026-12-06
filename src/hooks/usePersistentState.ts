import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { PersistedState } from "../types";
import { loadState, saveState } from "../lib/storage";

export function usePersistentState(
  onSaveError?: () => void,
): [PersistedState, Dispatch<SetStateAction<PersistedState>>] {
  const [state, setState] = useState<PersistedState>(loadState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const errorRef = useRef(onSaveError);
  errorRef.current = onSaveError;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!saveState(stateRef.current)) errorRef.current?.();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    const flush = () => {
      if (!saveState(stateRef.current)) errorRef.current?.();
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  return [state, setState];
}
