import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";

type Resource<T> = { path: string; value?: T; error?: ApiError; busy: boolean };
export function useResource<T>(path: string) {
  const [state, set] = useState<Resource<T>>({ path, busy: true });
  const active = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    active.current?.abort();
    const request = new AbortController();
    active.current = request;
    set((old) => ({
      path,
      busy: true,
      value: old.path === path ? old.value : undefined,
    }));
    try {
      const value = await api<T>(path, "GET", undefined, request.signal);
      if (active.current === request) set({ path, value, busy: false });
    } catch (error) {
      if (active.current === request)
        set((old) => ({
          ...old,
          value:
            (error as ApiError).problem.code === "NOT_FOUND"
              ? undefined
              : old.value,
          busy: false,
          error: error as ApiError,
        }));
    }
  }, [path]);
  useEffect(() => {
    const load = () => void refresh();
    const timer = setTimeout(load, 0);
    window.addEventListener("focus", load);
    window.addEventListener("pageshow", load);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", load);
      window.removeEventListener("pageshow", load);
      active.current?.abort();
      active.current = null;
    };
  }, [refresh]);
  function accept(value: T) {
    active.current?.abort();
    active.current = null;
    set({ path, value, busy: false });
  }
  return {
    accept,
    ...(state.path === path ? state : ({ path, busy: true } as Resource<T>)),
    refresh,
  };
}
