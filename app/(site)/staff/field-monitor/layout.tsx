export default function StaffFieldMonitorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Workspace owns SyncProvider / base path; keep layout passthrough for
  // nested /entries and /pending URLs that all render the same client shell.
  return children;
}
