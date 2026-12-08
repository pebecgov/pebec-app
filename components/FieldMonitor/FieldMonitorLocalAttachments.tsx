"use client";

import { ChangeEvent, useRef } from "react";
import { Button } from "@/components/ui/button";
import { FileText, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import type { CapturedLocalFile } from "@/lib/fieldMonitor";

const ACCEPT =
  ".pdf,.doc,.docx,.pptx,.xls,.xlsx,.jpeg,.jpg,.png,.mp4,.mov,.avi,.mkv,.webm,image/*,video/*";

function newLocalId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `file_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export default function FieldMonitorLocalAttachments({
  files,
  onChange,
}: {
  files: CapturedLocalFile[];
  onChange: (files: CapturedLocalFile[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const onPick = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.currentTarget.files;
    if (!selected?.length) return;
    const next = [...files];
    for (const file of Array.from(selected)) {
      if (file.size / 1024 / 1024 > 50) {
        toast.error(`File "${file.name}" is too big (max 50MB).`);
        continue;
      }
      next.push({
        localId: newLocalId(),
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        blob: file,
      });
    }
    onChange(next);
    event.currentTarget.value = "";
  };

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        multiple
        className="sr-only"
        onChange={onPick}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-emerald-300/90 bg-emerald-50/40 px-4 py-4 text-center transition hover:border-emerald-400 hover:bg-emerald-50/80"
      >
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <Upload className="h-4 w-4" />
        </div>
        <span className="text-sm font-semibold text-emerald-900">
          Attach Photos, Videos, or Documents
        </span>
        <span className="text-xs text-slate-500">
          Stored safely on this device until synced (max 50MB per file)
        </span>
      </button>

      {files.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
          {files.map((file) => (
            <li
              key={file.localId}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="truncate font-medium text-slate-800">
                  {file.fileName}
                </span>
                <span className="shrink-0 text-xs text-slate-500">
                  {Math.max(1, Math.round(file.size / 1024))} KB
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-slate-400 hover:bg-red-50 hover:text-red-600"
                aria-label={`Remove ${file.fileName}`}
                onClick={() =>
                  onChange(files.filter((f) => f.localId !== file.localId))
                }
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
