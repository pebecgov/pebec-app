"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Sparkles,
  Upload,
} from "lucide-react";
import { EventStatus } from "./types";
import { AttendanceLoadingState } from "./AttendancePrimitives";
import { cn } from "@/lib/utils";

type CsvRow = Record<string, string>;
type Step = "upload" | "map" | "preview" | "done";

function parseCSV(text: string): { headers: string[]; rows: CsvRow[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length === 0) return { headers: [], rows: [] };

  const parseLine = (line: string): string[] => {
    const row: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === "," && !inQuotes) {
        row.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }
    row.push(current.trim());
    return row;
  };

  const headers = parseLine(lines[0]);
  const rows = lines.slice(1).map((line) => {
    const values = parseLine(line);
    const obj: CsvRow = {};
    headers.forEach((h, i) => {
      obj[h] = values[i] ?? "";
    });
    return obj;
  });
  return { headers, rows };
}

function downloadRejectedCsv(
  headers: string[],
  rejected: Array<{ rowIndex: number; row?: CsvRow; reasons: string[] }>,
  rows: CsvRow[]
) {
  const outHeaders = [...headers, "Rejection reasons"];
  const lines = [outHeaders.join(",")];
  for (const item of rejected) {
    const row = item.row ?? rows[item.rowIndex] ?? {};
    const cells = headers.map((h) => {
      const val = String(row[h] ?? "");
      return `"${val.replace(/"/g, '""')}"`;
    });
    cells.push(`"${item.reasons.join("; ").replace(/"/g, '""')}"`);
    lines.push(cells.join(","));
  }
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "rejected-guests.csv";
  a.click();
  URL.revokeObjectURL(url);
}

const STEPS: Array<{ key: Step; num: number; label: string }> = [
  { key: "upload", num: 1, label: "Upload CSV" },
  { key: "map", num: 2, label: "Map columns" },
  { key: "preview", num: 3, label: "Validate" },
  { key: "done", num: 4, label: "Complete" },
];

export default function GuestCsvImporter({
  eventId,
  status,
}: {
  eventId: Id<"attendanceEvents">;
  status: EventStatus;
}) {
  const fields = useQuery(api.eventFields.listByEvent, { eventId });
  const importGuests = useMutation(api.eventGuests.importGuests);
  const importOrganizations = useMutation(api.eventGuests.importOrganizations);
  const saveMappings = useMutation(api.eventGuests.saveMappings);

  const [step, setStep] = useState<Step>("upload");
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<CsvRow[]>([]);
  const [mappings, setMappings] = useState<
    Array<{ csvColumn: string; fieldKey: string }>
  >([]);
  const [duplicateMode, setDuplicateMode] = useState<"skip" | "update">("skip");
  const [importing, setImporting] = useState(false);
  const [mappingsSeeded, setMappingsSeeded] = useState(false);
  const [result, setResult] = useState<{
    mode: "guests" | "organizations";
    imported: number;
    updated: number;
    skipped: number;
    rejected: Array<{ rowIndex: number; reasons: string[] }>;
    totalOrganizations?: number;
  } | null>(null);

  const importableFields = useMemo(
    () => (fields ?? []).filter((f) => f.enabled && f.csvImportable),
    [fields]
  );

  const suggestions = useQuery(
    api.eventGuests.suggestMappings,
    headers.length > 0 ? { eventId, csvColumns: headers } : "skip"
  );

  const hasNameMapping = mappings.some((m) => m.fieldKey === "name");
  const hasOrgMapping = mappings.some((m) => m.fieldKey === "organization");
  /** Org directory import when Name is not mapped but Organization is. */
  const isOrgOnlyImport = !hasNameMapping && hasOrgMapping;

  const preview = useQuery(
    api.eventGuests.validateImport,
    step === "preview" &&
      mappings.some((m) => m.fieldKey) &&
      !isOrgOnlyImport
      ? { eventId, rows, mappings: mappings.filter((m) => m.fieldKey) }
      : "skip"
  );

  const orgPreview = useMemo(() => {
    if (!isOrgOnlyImport) return null;
    const orgCol = mappings.find((m) => m.fieldKey === "organization")?.csvColumn;
    if (!orgCol) return null;
    const values = rows
      .map((r) => String(r[orgCol] ?? "").trim())
      .filter(Boolean);
    const unique = new Set(values.map((v) => v.toLowerCase()));
    return {
      totalRows: rows.length,
      withValue: values.length,
      unique: unique.size,
      empty: rows.length - values.length,
      sample: values.slice(0, 5),
    };
  }, [isOrgOnlyImport, mappings, rows]);

  const readOnly = status === "completed";

  const handleFile = async (file: File) => {
    const text = await file.text();
    const parsed = parseCSV(text);
    if (!parsed.headers.length) {
      toast.error("Could not read CSV headers");
      return;
    }
    setFileName(file.name);
    setHeaders(parsed.headers);
    setRows(parsed.rows);
    setResult(null);
    setMappingsSeeded(false);
    setStep("map");
  };

  useEffect(() => {
    if (step !== "map" || !suggestions || mappingsSeeded) return;
    setMappings(
      suggestions.map((s) => ({
        csvColumn: s.csvColumn,
        fieldKey: s.fieldKey ?? "",
      }))
    );
    setMappingsSeeded(true);
  }, [suggestions, step, mappingsSeeded]);

  const mappedCount = mappings.filter((m) => m.fieldKey).length;
  const currentStepIdx = STEPS.findIndex((s) => s.key === step);

  const goPreview = async () => {
    if (!mappings.some((m) => m.fieldKey)) {
      toast.error("Map at least one column before continuing");
      return;
    }
    if (!hasNameMapping && !hasOrgMapping) {
      toast.error(
        "Map a column to Name (guest list) or Organization (org directory)"
      );
      return;
    }
    try {
      await saveMappings({
        eventId,
        mappings: mappings.filter((m) => m.fieldKey),
      });
    } catch {
      // non-fatal
    }
    setStep("preview");
  };

  const runImport = async () => {
    setImporting(true);
    try {
      const activeMappings = mappings.filter((m) => m.fieldKey);
      if (isOrgOnlyImport) {
        const res = await importOrganizations({
          eventId,
          rows,
          mappings: activeMappings,
        });
        setResult({
          mode: "organizations",
          imported: res.imported,
          updated: 0,
          skipped: res.skipped,
          rejected: [],
          totalOrganizations: res.totalOrganizations,
        });
        setStep("done");
        toast.success(
          `Imported ${res.imported} organizations for autocomplete`
        );
      } else {
        const res = await importGuests({
          eventId,
          rows,
          mappings: activeMappings,
          duplicateMode,
        });
        setResult({ mode: "guests", ...res });
        setStep("done");
        toast.success(
          `Imported ${res.imported}, updated ${res.updated}, skipped ${res.skipped}`
        );
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Import failed");
    } finally {
      setImporting(false);
    }
  };

  const reset = () => {
    setStep("upload");
    setFileName("");
    setHeaders([]);
    setRows([]);
    setMappings([]);
    setMappingsSeeded(false);
    setResult(null);
  };

  if (readOnly) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">
        This event is completed. CSV import is closed.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Visual Stepper */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Import CSV
            </h2>
            <p className="text-sm text-slate-500">
              Import a named guest list, or only an organization / MDA column for
              check-in autocomplete. Walk-ups can always be added live.
            </p>
          </div>
          {fileName && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 border border-green-200 px-3 py-1 text-xs font-medium text-green-800 self-start">
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {fileName}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEPS.map((s, idx) => {
            const done = idx < currentStepIdx || step === "done";
            const active = s.key === step && step !== "done";
            return (
              <div
                key={s.key}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all",
                  active
                    ? "border-green-300 bg-green-50 text-green-900 shadow-sm"
                    : done
                      ? "border-green-200/80 bg-green-50/40 text-green-800"
                      : "border-slate-200/70 bg-slate-50/70 text-slate-400"
                )}
              >
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                    done
                      ? "bg-green-700 text-white"
                      : active
                        ? "bg-green-700 text-white"
                        : "bg-slate-200 text-slate-600"
                  )}
                >
                  {done ? <Check className="w-3 h-3" /> : s.num}
                </span>
                <span className="truncate">{s.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {step === "upload" && (
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void handleFile(file);
          }}
          className={cn(
            "group flex flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed bg-white px-6 py-14 cursor-pointer transition-all",
            dragging
              ? "border-green-600 bg-green-50/60 shadow-md scale-[1.005]"
              : "border-slate-200 hover:border-green-400 hover:bg-green-50/20"
          )}
        >
          <div className="relative flex h-16 w-16 items-center justify-center">
            <div className="absolute inset-0 rounded-2xl rotate-6 bg-green-100/80 border border-green-200 transition-transform group-hover:rotate-12" />
            <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-green-600 to-green-700 text-white shadow-sm">
              <Upload className="w-6 h-6" />
            </div>
          </div>

          <div className="text-center space-y-1">
            <p className="text-base font-semibold text-slate-900">
              Drop your CSV file here, or{" "}
              <span className="text-green-700 underline decoration-green-300 underline-offset-4">
                browse
              </span>
            </p>
            <p className="text-xs text-slate-500 max-w-md">
              We’ll automatically suggest column mappings based on your event’s
              configured fields.
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200/80 px-3 py-1 text-[11px] font-medium text-slate-600">
            <Sparkles className="w-3 h-3 text-green-600" />
            Supports standard .csv spreadsheets
          </span>

          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
            }}
          />
        </label>
      )}

      {step === "map" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-sm">
            <div className="flex items-center gap-2 text-slate-700 font-medium">
              <FileText className="w-4 h-4 text-green-700" />
              <span>{rows.length} rows detected</span>
            </div>
            <span className="inline-flex items-center rounded-full bg-green-50 border border-green-200 px-2.5 py-0.5 text-xs font-semibold text-green-800">
              {mappedCount} of {mappings.length} columns mapped
            </span>
          </div>

          {isOrgOnlyImport ? (
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950">
              <p className="font-semibold">Organization directory import</p>
              <p className="text-sky-800/90 mt-0.5 text-xs">
                Name is not mapped, so this file will load organizations for
                check-in autocomplete (not expected named guests). Expected guest
                list will be turned off automatically — you can re-enable it in
                Settings.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              Map <strong>Name</strong> for a guest list, or only{" "}
              <strong>Organization</strong> (skip Name) for an MDA / ministry
              directory used at check-in.
            </div>
          )}

          <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50/80">
                <TableRow>
                  <TableHead className="text-xs font-semibold text-slate-600">
                    CSV column
                  </TableHead>
                  <TableHead className="w-8" />
                  <TableHead className="text-xs font-semibold text-slate-600">
                    Maps to event field
                  </TableHead>
                  <TableHead className="text-xs font-semibold text-slate-600">
                    First row sample
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {mappings.map((mapping, idx) => (
                  <TableRow key={mapping.csvColumn}>
                    <TableCell className="font-semibold text-slate-900">
                      {mapping.csvColumn}
                    </TableCell>
                    <TableCell className="text-slate-300">
                      <ArrowRight className="w-4 h-4" />
                    </TableCell>
                    <TableCell>
                      <Select
                        value={mapping.fieldKey || "__skip__"}
                        onValueChange={(v) => {
                          const next = [...mappings];
                          next[idx] = {
                            csvColumn: mapping.csvColumn,
                            fieldKey: v === "__skip__" ? "" : v,
                          };
                          setMappings(next);
                        }}
                      >
                        <SelectTrigger className="w-56 rounded-xl border-slate-200">
                          <SelectValue placeholder="Skip" />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          <SelectItem value="__skip__">Skip column</SelectItem>
                          {importableFields.map((f) => (
                            <SelectItem key={f._id} value={f.key}>
                              {f.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="text-xs text-slate-500 max-w-[220px] truncate">
                      {rows[0]?.[mapping.csvColumn] || "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-slate-700 mb-3">
              Sample rows preview (first 3)
            </p>
            <div className="overflow-x-auto text-xs rounded-xl border border-slate-100">
              <table className="min-w-full">
                <thead className="bg-slate-50">
                  <tr>
                    {headers.map((h) => (
                      <th
                        key={h}
                        className="text-left font-semibold text-slate-600 p-2.5 border-b"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.slice(0, 3).map((row, i) => (
                    <tr key={i} className="hover:bg-slate-50/60">
                      {headers.map((h) => (
                        <td key={h} className="p-2.5 text-slate-700">
                          {row[h] || <span className="text-slate-300">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <Button variant="outline" className="rounded-xl" onClick={reset}>
              Start over
            </Button>
            <Button
              className="rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm"
              onClick={goPreview}
            >
              Continue to validation
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </div>
      )}

      {step === "preview" && (
        <div className="space-y-5">
          {isOrgOnlyImport ? (
            orgPreview === null ? (
              <AttendanceLoadingState label="Preparing organization import…" cards={3} />
            ) : (
              <>
                <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950">
                  <p className="font-semibold">Importing organizations only</p>
                  <p className="text-xs text-sky-800/90 mt-0.5">
                    These will power organization autocomplete at check-in. No
                    expected guest records will be created.
                  </p>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <Stat label="Total rows" value={orgPreview.totalRows} />
                  <Stat label="With organization" value={orgPreview.withValue} ok />
                  <Stat label="Unique organizations" value={orgPreview.unique} ok />
                  <Stat label="Empty rows" value={orgPreview.empty} warn />
                </div>
                {orgPreview.sample.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
                    <p className="text-xs font-semibold text-slate-500 mb-2">
                      Sample organizations
                    </p>
                    <ul className="space-y-1 text-slate-800">
                      {orgPreview.sample.map((org) => (
                        <li key={org}>• {org}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="flex items-center justify-between pt-1">
                  <Button
                    variant="outline"
                    className="rounded-xl"
                    onClick={() => setStep("map")}
                  >
                    Back to mapping
                  </Button>
                  <Button
                    className="rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm px-6"
                    disabled={importing || orgPreview.unique === 0}
                    onClick={runImport}
                  >
                    {importing
                      ? "Importing…"
                      : `Import ${orgPreview.unique} organization${orgPreview.unique === 1 ? "" : "s"}`}
                  </Button>
                </div>
              </>
            )
          ) : preview === undefined ? (
            <AttendanceLoadingState label="Validating spreadsheet rows…" cards={3} />
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <Stat label="Total rows" value={preview.totalRows} />
                <Stat label="Ready to import" value={preview.valid} ok />
                <Stat
                  label="Missing required"
                  value={preview.missingRequired}
                  warn
                />
                <Stat label="Type errors" value={preview.typeErrors} warn />
                <Stat
                  label="Duplicates in CSV"
                  value={preview.duplicatesInFile}
                  warn
                />
                <Stat label="Already in event" value={preview.alreadyExists} />
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-2.5">
                <p className="text-sm font-semibold text-slate-900">
                  When a guest already exists in this event
                </p>
                <Select
                  value={duplicateMode}
                  onValueChange={(v) =>
                    setDuplicateMode(v as "skip" | "update")
                  }
                >
                  <SelectTrigger className="sm:w-80 rounded-xl border-slate-200">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="skip">
                      Skip existing guests (keep current data)
                    </SelectItem>
                    <SelectItem value="update">
                      Update existing guests with CSV values
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {preview.rejected.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                      <AlertTriangle className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-semibold text-amber-950">
                        {preview.rejected.length} row(s) have validation issues
                      </p>
                      <p className="text-xs text-amber-800/80 mt-0.5">
                        Valid rows will still import. Download the rejected rows
                        to fix and re-upload later.
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-xl bg-white border-amber-300 text-amber-900 hover:bg-amber-100 shrink-0"
                    onClick={() =>
                      downloadRejectedCsv(
                        headers,
                        preview.rejected as any,
                        rows
                      )
                    }
                  >
                    <Download className="w-3.5 h-3.5 mr-1.5" />
                    Download rejected CSV
                  </Button>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <Button
                  variant="outline"
                  className="rounded-xl"
                  onClick={() => setStep("map")}
                >
                  Back to mapping
                </Button>
                <Button
                  className="rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm px-6"
                  disabled={importing || preview.valid === 0}
                  onClick={runImport}
                >
                  {importing
                    ? "Importing…"
                    : `Import ${preview.valid} guest${preview.valid === 1 ? "" : "s"}`}
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {step === "done" && result && (
        <div className="rounded-2xl border border-green-200 bg-gradient-to-br from-green-50 via-emerald-50/60 to-white p-8 shadow-sm space-y-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white shadow-sm">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-900">
                Import complete!
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                {result.mode === "organizations"
                  ? "Organizations are ready for check-in autocomplete. Expected guest list was turned off — re-enable in Settings if needed."
                  : "Your guest directory has been updated and is ready for check-in."}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat
              label={
                result.mode === "organizations"
                  ? "Organizations added"
                  : "Imported"
              }
              value={result.imported}
              ok
            />
            {result.mode === "organizations" ? (
              <Stat
                label="Total in directory"
                value={result.totalOrganizations ?? result.imported}
              />
            ) : (
              <Stat label="Updated" value={result.updated} />
            )}
            <Stat label="Skipped" value={result.skipped} />
            <Stat label="Rejected" value={result.rejected.length} warn />
          </div>

          <div className="flex flex-wrap gap-2">
            {result.rejected.length > 0 && (
              <Button
                variant="outline"
                className="rounded-xl bg-white"
                onClick={() =>
                  downloadRejectedCsv(headers, result.rejected, rows)
                }
              >
                <Download className="w-4 h-4 mr-2" />
                Download rejected rows
              </Button>
            )}
            <Button
              onClick={reset}
              variant="outline"
              className="rounded-xl bg-white"
            >
              Import another CSV
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  ok,
  warn,
}: {
  label: string;
  value: number;
  ok?: boolean;
  warn?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-4 bg-white shadow-sm",
        ok
          ? "border-green-200 bg-green-50/40"
          : warn && value > 0
            ? "border-amber-200 bg-amber-50/50"
            : "border-slate-200/80"
      )}
    >
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p
        className={cn(
          "text-2xl font-bold mt-1 tabular-nums",
          ok
            ? "text-green-700"
            : warn && value > 0
              ? "text-amber-700"
              : "text-slate-900"
        )}
      >
        {value}
      </p>
    </div>
  );
}
