"use client";
import { useCallback, useEffect, useState } from "react";

/** Subscribe to an async request; ignore responses after navigation or refresh. */
export function useQuery<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data: T | null; error: string }>({ data: null, error: "" });
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    let active = true;
    load().then(data => { if (active) setState({ data, error: "" }); }).catch(error => {
      if (active) setState(previous => ({ ...previous, error: error instanceof Error ? error.message : "Could not load the ledger." }));
    });
    return () => { active = false; };
  }, [load, revision]);
  return { ...state, loaded: state.data !== null, refresh };
}
