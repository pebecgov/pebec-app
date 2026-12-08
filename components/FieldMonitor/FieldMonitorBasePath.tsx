"use client";

import { createContext, useCallback, useContext, useMemo } from "react";

export type FieldMonitorBasePath = "/field_monitor" | "/staff/field-monitor";
export type FieldMonitorView = "capture" | "entries" | "pending";

type FieldMonitorNavContextValue = {
  basePath: FieldMonitorBasePath;
  /** When set (embedded staff workspace), offline-safe in-page navigation. */
  goToView?: (view: FieldMonitorView) => void;
};

const FieldMonitorNavContext = createContext<FieldMonitorNavContextValue>({
  basePath: "/field_monitor",
});

export function FieldMonitorBasePathProvider({
  basePath,
  goToView,
  children,
}: {
  basePath: FieldMonitorBasePath;
  goToView?: (view: FieldMonitorView) => void;
  children: React.ReactNode;
}) {
  const value = useMemo(
    () => ({ basePath, goToView }),
    [basePath, goToView],
  );
  return (
    <FieldMonitorNavContext.Provider value={value}>
      {children}
    </FieldMonitorNavContext.Provider>
  );
}

export function useFieldMonitorBasePath(): FieldMonitorBasePath {
  return useContext(FieldMonitorNavContext).basePath;
}

export function useFieldMonitorPaths() {
  const { basePath, goToView } = useContext(FieldMonitorNavContext);
  return useMemo(
    () => ({
      basePath,
      capture: basePath,
      entries: `${basePath}/entries`,
      pending: `${basePath}/pending`,
      offline: basePath === "/field_monitor" ? "/field_monitor/offline" : basePath,
      goToView,
    }),
    [basePath, goToView],
  );
}

/** Prefer in-page tab switch when embedded; otherwise soft/hard link navigation. */
export function useFieldMonitorNavClick() {
  const { goToView } = useContext(FieldMonitorNavContext);
  const online =
    typeof navigator === "undefined" ? true : navigator.onLine;

  return useCallback(
    (
      event: React.MouseEvent<HTMLAnchorElement>,
      href: string,
      view?: FieldMonitorView,
    ) => {
      if (goToView && view) {
        event.preventDefault();
        goToView(view);
        return;
      }
      if (online) return;
      event.preventDefault();
      window.location.assign(href);
    },
    [goToView, online],
  );
}
