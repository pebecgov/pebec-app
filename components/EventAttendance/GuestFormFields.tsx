"use client";

import { EventField } from "./types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Crown } from "lucide-react";
import { cn } from "@/lib/utils";

export type GuestFormState = {
  name: string;
  organization: string;
  email: string;
  vip: boolean;
  customValues: Record<string, string>;
};

export function emptyGuestForm(fields: EventField[]): GuestFormState {
  const customValues: Record<string, string> = {};
  for (const field of fields) {
    if (["name", "organization", "email", "vip"].includes(field.key)) continue;
    if (field.defaultValue) customValues[field.key] = field.defaultValue;
  }
  const vipDefault = fields.find((f) => f.key === "vip")?.defaultValue;
  return {
    name: "",
    organization: "",
    email: "",
    vip: vipDefault === "true" || vipDefault === "yes",
    customValues,
  };
}

type Props = {
  fields: EventField[];
  values: GuestFormState;
  onChange: (next: GuestFormState) => void;
  visibilityKey?: "checkIn" | "stage" | "admin" | "public";
  excludeKeys?: string[];
};

const inputCls =
  "rounded-xl border-slate-200 bg-white focus-visible:ring-green-600 focus-visible:border-green-600 transition-colors";

export default function GuestFormFields({
  fields,
  values,
  onChange,
  visibilityKey = "admin",
  excludeKeys = [],
}: Props) {
  const excluded = new Set(excludeKeys);
  const isVisible = (f: EventField) => {
    if (visibilityKey === "public") {
      return f.visibility.public ?? f.visibility.checkIn;
    }
    return f.visibility[visibilityKey];
  };
  const visible = fields
    .filter((f) => f.enabled && isVisible(f) && !excluded.has(f.key))
    .sort((a, b) => a.displayOrder - b.displayOrder);

  const setStandard = (key: keyof GuestFormState, value: string | boolean) => {
    onChange({ ...values, [key]: value });
  };

  const setCustom = (key: string, value: string) => {
    onChange({
      ...values,
      customValues: { ...values.customValues, [key]: value },
    });
  };

  const renderLabel = (label: string, required?: boolean) => (
    <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
      <span>{label}</span>
      {required && <span className="text-rose-500">*</span>}
    </Label>
  );

  return (
    <div className="space-y-4">
      {visible.map((field) => {
        if (field.key === "name") {
          return (
            <div key={field._id} className="space-y-1.5">
              {renderLabel(field.label, field.required)}
              <Input
                className={inputCls}
                value={values.name}
                placeholder={field.placeholder || "Full name"}
                onChange={(e) => setStandard("name", e.target.value)}
              />
            </div>
          );
        }
        if (field.key === "organization") {
          return (
            <div key={field._id} className="space-y-1.5">
              {renderLabel(field.label, field.required)}
              <Input
                className={inputCls}
                value={values.organization}
                placeholder={field.placeholder || "Organization / Ministry / Agency"}
                onChange={(e) => setStandard("organization", e.target.value)}
              />
            </div>
          );
        }
        if (field.key === "email") {
          return (
            <div key={field._id} className="space-y-1.5">
              {renderLabel(field.label, field.required)}
              <Input
                type="email"
                className={inputCls}
                value={values.email}
                placeholder={field.placeholder || "name@organization.gov.ng"}
                onChange={(e) => setStandard("email", e.target.value)}
              />
            </div>
          );
        }
        if (field.key === "vip") {
          return (
            <div
              key={field._id}
              className={cn(
                "flex items-center justify-between rounded-2xl border px-4 py-3 transition-all",
                values.vip
                  ? "border-amber-300 bg-gradient-to-r from-amber-50/90 via-yellow-50/50 to-white shadow-sm"
                  : "border-slate-200 bg-slate-50/60"
              )}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-xl border",
                    values.vip
                      ? "bg-amber-100 text-amber-700 border-amber-200"
                      : "bg-white text-slate-400 border-slate-200"
                  )}
                >
                  <Crown className="w-4 h-4" />
                </div>
                <div>
                  <Label className="text-sm font-semibold text-slate-900 cursor-pointer">
                    {field.label}
                  </Label>
                  <p className="text-[11px] text-slate-500">
                    Marks guest with priority VIP recognition
                  </p>
                </div>
              </div>
              <Switch
                checked={values.vip}
                onCheckedChange={(c) => setStandard("vip", c)}
              />
            </div>
          );
        }

        const value = values.customValues[field.key] ?? "";

        if (field.type === "textarea") {
          return (
            <div key={field._id} className="space-y-1.5">
              {renderLabel(field.label, field.required)}
              <Textarea
                className={cn(inputCls, "min-h-[84px]")}
                value={value}
                placeholder={field.placeholder}
                onChange={(e) => setCustom(field.key, e.target.value)}
              />
            </div>
          );
        }

        if (field.type === "dropdown") {
          return (
            <div key={field._id} className="space-y-1.5">
              {renderLabel(field.label, field.required)}
              <Select
                value={value || undefined}
                onValueChange={(v) => setCustom(field.key, v)}
              >
                <SelectTrigger className={inputCls}>
                  <SelectValue placeholder={field.placeholder || "Select an option…"} />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {(field.options ?? []).map((opt) => (
                    <SelectItem key={opt.id} value={opt.id}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          );
        }

        if (field.type === "checkbox") {
          const checked = value === "true" || value === "yes";
          return (
            <div
              key={field._id}
              className={cn(
                "flex items-center justify-between rounded-2xl border px-4 py-3 transition-colors",
                checked
                  ? "border-green-200 bg-green-50/50"
                  : "border-slate-200 bg-slate-50/60"
              )}
            >
              {renderLabel(field.label, field.required)}
              <Switch
                checked={checked}
                onCheckedChange={(c) => setCustom(field.key, c ? "true" : "false")}
              />
            </div>
          );
        }

        return (
          <div key={field._id} className="space-y-1.5">
            {renderLabel(field.label, field.required)}
            <Input
              className={inputCls}
              type={
                field.type === "number"
                  ? "number"
                  : field.type === "date"
                    ? "date"
                    : field.type === "email"
                      ? "email"
                      : field.type === "phone"
                        ? "tel"
                        : "text"
              }
              value={value}
              placeholder={field.placeholder}
              onChange={(e) => setCustom(field.key, e.target.value)}
            />
          </div>
        );
      })}
    </div>
  );
}
