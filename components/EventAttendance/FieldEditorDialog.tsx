"use client";

import { useEffect, useState } from "react";
import { EventField, FIELD_TYPE_LABELS, FieldType } from "./types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Link2,
  MonitorPlay,
  Plus,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type FieldEditorValues = {
  label: string;
  type: FieldType;
  required: boolean;
  defaultValue?: string;
  placeholder?: string;
  options?: Array<{ id: string; label: string }>;
  visibility: {
    checkIn: boolean;
    stage: boolean;
    admin: boolean;
    public?: boolean;
  };
  searchable: boolean;
  csvImportable: boolean;
  enabled: boolean;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  field?: EventField | null;
  readOnly?: boolean;
  onSave: (values: FieldEditorValues) => Promise<void>;
};

const EMPTY: FieldEditorValues = {
  label: "",
  type: "text",
  required: false,
  placeholder: "",
  defaultValue: "",
  options: [],
  visibility: { checkIn: true, stage: true, admin: true, public: true },
  searchable: false,
  csvImportable: true,
  enabled: true,
};

export default function FieldEditorDialog({
  open,
  onOpenChange,
  mode,
  field,
  readOnly,
  onSave,
}: Props) {
  const [values, setValues] = useState<FieldEditorValues>(EMPTY);
  const [saving, setSaving] = useState(false);
  const isStandard = field?.category === "standard";
  const isName = field?.key === "name";
  const isVip = field?.key === "vip";

  useEffect(() => {
    if (!open) return;
    if (mode === "edit" && field) {
      setValues({
        label: field.label,
        type: field.type,
        required: field.required,
        defaultValue: field.defaultValue ?? "",
        placeholder: field.placeholder ?? "",
        options: field.options ?? [],
        visibility: {
          ...field.visibility,
          public: field.visibility.public ?? field.visibility.checkIn,
        },
        searchable: field.searchable,
        csvImportable: field.csvImportable,
        enabled: field.enabled,
      });
    } else {
      setValues(EMPTY);
    }
  }, [open, mode, field]);

  const update = <K extends keyof FieldEditorValues>(
    key: K,
    value: FieldEditorValues[K]
  ) => setValues((prev) => ({ ...prev, [key]: value }));

  const handleSave = async () => {
    if (!values.label.trim()) return;
    setSaving(true);
    try {
      await onSave({
        ...values,
        label: values.label.trim(),
        options:
          values.type === "dropdown"
            ? (values.options ?? []).filter((o) => o.label.trim())
            : undefined,
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border-slate-200 p-0">
        <div className="bg-gradient-to-br from-green-50 via-emerald-50/50 to-white px-6 pt-6 pb-4 border-b border-green-100/80">
          <DialogHeader className="text-left">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-green-700 text-white shadow-sm">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  {mode === "create" ? "Add custom field" : "Configure field"}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500 mt-0.5">
                  Control how this field appears across check-in, stage, and admin views
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
        </div>

        <div className="space-y-5 px-6 py-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                Label
              </Label>
              <Input
                className="rounded-xl border-slate-200 focus-visible:ring-green-600"
                value={values.label}
                disabled={readOnly}
                onChange={(e) => update("label", e.target.value)}
                placeholder="e.g. Designation"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                Field type
              </Label>
              <Select
                value={values.type}
                disabled={readOnly || isStandard}
                onValueChange={(v) => update("type", v as FieldType)}
              >
                <SelectTrigger className="rounded-xl border-slate-200">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {(Object.keys(FIELD_TYPE_LABELS) as FieldType[]).map((t) => (
                    <SelectItem key={t} value={t}>
                      {FIELD_TYPE_LABELS[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {isStandard && (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2">
              Standard key{" "}
              <code className="bg-white border border-slate-200 px-1.5 py-0.5 rounded-md font-mono text-[11px] text-green-800">
                {field?.key}
              </code>{" "}
              is protected for CSV imports and attendance records.
            </p>
          )}

          {values.type === "dropdown" && (
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
              <Label className="text-xs font-semibold text-slate-700">
                Dropdown options
              </Label>
              <div className="space-y-2">
                {(values.options ?? []).map((opt, idx) => (
                  <div key={opt.id} className="flex gap-2">
                    <Input
                      className="rounded-xl bg-white border-slate-200"
                      placeholder={`Option ${idx + 1}`}
                      value={opt.label}
                      disabled={readOnly}
                      onChange={(e) => {
                        const next = [...(values.options ?? [])];
                        next[idx] = { ...opt, label: e.target.value };
                        update("options", next);
                      }}
                    />
                    {!readOnly && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        onClick={() =>
                          update(
                            "options",
                            (values.options ?? []).filter((_, i) => i !== idx)
                          )
                        }
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              {!readOnly && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl bg-white"
                  onClick={() =>
                    update("options", [
                      ...(values.options ?? []),
                      {
                        id: `opt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                        label: "",
                      },
                    ])
                  }
                >
                  <Plus className="w-4 h-4 mr-1.5" />
                  Add option
                </Button>
              )}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                Placeholder
              </Label>
              <Input
                className="rounded-xl border-slate-200"
                placeholder="Helpful hint…"
                value={values.placeholder ?? ""}
                disabled={readOnly}
                onChange={(e) => update("placeholder", e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                Default value
              </Label>
              <Input
                className="rounded-xl border-slate-200"
                placeholder="Optional default"
                value={values.defaultValue ?? ""}
                disabled={readOnly}
                onChange={(e) => update("defaultValue", e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-semibold text-slate-700">
              Field behavior
            </Label>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                <span className="text-xs font-medium text-slate-700">Required</span>
                <Switch
                  checked={values.required}
                  disabled={readOnly || isName}
                  onCheckedChange={(c) => update("required", c)}
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                <span className="text-xs font-medium text-slate-700">Searchable</span>
                <Switch
                  checked={values.searchable}
                  disabled={readOnly}
                  onCheckedChange={(c) => update("searchable", c)}
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                <span className="text-xs font-medium text-slate-700">CSV import</span>
                <Switch
                  checked={values.csvImportable}
                  disabled={readOnly}
                  onCheckedChange={(c) => update("csvImportable", c)}
                />
              </div>
              {(isVip || !isStandard) && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <span className="text-xs font-medium text-slate-700">Enabled</span>
                  <Switch
                    checked={values.enabled}
                    disabled={readOnly || isName}
                    onCheckedChange={(c) => update("enabled", c)}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-semibold text-slate-700">
              Screen visibility
            </Label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(
                [
                  ["checkIn", "Check-in", ScanLine],
                  ["stage", "Stage", MonitorPlay],
                  ["admin", "Admin", ShieldCheck],
                  ["public", "Public link", Link2],
                ] as const
              ).map(([key, label, Icon]) => {
                const active = Boolean(values.visibility[key]);
                return (
                  <div
                    key={key}
                    className={cn(
                      "flex flex-col gap-2 rounded-xl border px-3 py-2.5 transition-colors",
                      active
                        ? "border-green-200 bg-green-50/50"
                        : "border-slate-200 bg-slate-50/50"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <Icon
                        className={cn(
                          "w-3.5 h-3.5",
                          active ? "text-green-700" : "text-slate-400"
                        )}
                      />
                      <Switch
                        checked={active}
                        disabled={readOnly}
                        onCheckedChange={(c) =>
                          update("visibility", {
                            ...values.visibility,
                            [key]: c,
                          })
                        }
                      />
                    </div>
                    <span className="text-xs font-medium text-slate-700">
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <DialogFooter className="bg-slate-50/70 border-t border-slate-100 px-6 py-4 gap-2 sm:gap-2">
          <Button
            variant="outline"
            className="rounded-xl"
            onClick={() => onOpenChange(false)}
          >
            {readOnly ? "Close" : "Cancel"}
          </Button>
          {!readOnly && (
            <Button
              className="rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm"
              onClick={handleSave}
              disabled={saving || !values.label.trim()}
            >
              {saving ? "Saving…" : "Save field"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
