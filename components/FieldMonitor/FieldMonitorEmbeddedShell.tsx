"use client";

import FieldMonitorWorkspace from "@/components/FieldMonitor/FieldMonitorWorkspace";
import type { FieldMonitorBasePath } from "@/components/FieldMonitor/FieldMonitorBasePath";

/** Staff-embedded Field Monitor shell (in-page Capture / Entries / Pending tabs). */
export default function FieldMonitorEmbeddedShell({
  basePath,
}: {
  basePath: FieldMonitorBasePath;
  children?: React.ReactNode;
}) {
  return <FieldMonitorWorkspace basePath={basePath} />;
}
