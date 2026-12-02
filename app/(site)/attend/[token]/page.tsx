"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { Calendar, CheckCircle2, MapPin, Sparkles } from "lucide-react";

type FormState = {
  name: string;
  organization: string;
  email: string;
  vip: boolean;
  customValues: Record<string, string>;
};

export default function PublicAttendancePage() {
  const params = useParams();
  const token = String(params.token ?? "");
  const formConfig = useQuery(api.publicAttendance.getFormByToken, { token });
  const submit = useMutation(api.publicAttendance.submitByToken);

  const [values, setValues] = useState<FormState>({
    name: "",
    organization: "",
    email: "",
    vip: false,
    customValues: {},
  });
  const [showOrgSuggestions, setShowOrgSuggestions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{
    alreadyCheckedIn: boolean;
    eventName: string;
  } | null>(null);

  const orgMatches = useQuery(
    api.publicAttendance.listOrganizationsByToken,
    values.organization.trim().length >= 1
      ? { token, query: values.organization.trim(), limit: 10 }
      : "skip"
  );

  const fields = formConfig?.fields ?? [];

  const sortedFields = useMemo(
    () => [...fields].sort((a, b) => a.displayOrder - b.displayOrder),
    [fields]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await submit({
        token,
        name: values.name,
        organization: values.organization || undefined,
        email: values.email || undefined,
        vip: values.vip,
        customValues: values.customValues,
      });
      setDone({
        alreadyCheckedIn: res.alreadyCheckedIn,
        eventName: res.eventName,
      });
    } catch (err: any) {
      toast.error(err?.message ?? "Could not submit attendance");
    } finally {
      setSubmitting(false);
    }
  };

  if (formConfig === undefined) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-slate-500">Loading attendance form…</p>
      </div>
    );
  }

  if (formConfig === null) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">Link unavailable</h1>
          <p className="text-sm text-slate-500 mt-2">
            This attendance link is invalid, disabled, or the event is not
            currently open for public submissions.
          </p>
        </div>
      </div>
    );
  }

  const resetForAnotherGuest = () => {
    setValues({
      name: "",
      organization: "",
      email: "",
      vip: false,
      customValues: {},
    });
    setShowOrgSuggestions(false);
    setDone(null);
  };

  if (done) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-green-50 via-white to-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-green-200 bg-white p-8 text-center shadow-sm space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-green-700 text-white">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-slate-900">
              {done.alreadyCheckedIn
                ? "Already recorded"
                : "Attendance recorded"}
            </h1>
            <p className="text-sm text-slate-600">
              {done.alreadyCheckedIn
                ? `This guest is already on the attendance list for ${done.eventName}.`
                : `Guest attendance for ${done.eventName} has been submitted successfully.`}
            </p>
          </div>
          <Button
            type="button"
            onClick={resetForAnotherGuest}
            className="w-full h-11 rounded-xl bg-green-700 hover:bg-green-800 text-white"
          >
            Record another guest
          </Button>
          <p className="text-xs text-slate-500">
            Use this to add more people from the same device — for example
            helpers recording attendance for visitors.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-green-50/80 via-white to-slate-50">
      <div className="max-w-lg mx-auto px-4 py-10 space-y-6">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-green-50 border border-green-200 px-2.5 py-1 text-[11px] font-semibold text-green-800">
            <Sparkles className="w-3 h-3" />
            Public attendance
          </div>
          <h1 className="text-2xl font-bold text-slate-900">{formConfig.name}</h1>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-green-700" />
              {format(new Date(formConfig.date), "EEE, MMM d · h:mm a")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-green-700" />
              {formConfig.venue}
            </span>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4"
        >
          {sortedFields.map((field) => {
            if (field.key === "name") {
              return (
                <div key={field.key} className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700">
                    {field.label}
                    {field.required ? " *" : ""}
                  </Label>
                  <Input
                    required={field.required}
                    value={values.name}
                    placeholder={field.placeholder || "Your full name"}
                    className="rounded-xl"
                    onChange={(e) =>
                      setValues((prev) => ({ ...prev, name: e.target.value }))
                    }
                  />
                </div>
              );
            }

            if (field.key === "organization") {
              return (
                <div key={field.key} className="space-y-1.5 relative">
                  <Label className="text-xs font-semibold text-slate-700">
                    {field.label}
                    {field.required ? " *" : ""}
                  </Label>
                  <Input
                    required={field.required}
                    autoComplete="off"
                    value={values.organization}
                    placeholder={
                      field.placeholder || "Organization / Ministry / Agency"
                    }
                    className="rounded-xl"
                    onChange={(e) => {
                      setValues((prev) => ({
                        ...prev,
                        organization: e.target.value,
                      }));
                      setShowOrgSuggestions(e.target.value.trim().length >= 1);
                    }}
                    onFocus={() => {
                      if (values.organization.trim().length >= 1) {
                        setShowOrgSuggestions(true);
                      }
                    }}
                    onBlur={() => {
                      window.setTimeout(() => setShowOrgSuggestions(false), 150);
                    }}
                  />
                  {showOrgSuggestions &&
                    values.organization.trim().length >= 1 &&
                    orgMatches &&
                    orgMatches.length > 0 && (
                      <div className="absolute z-20 left-0 right-0 top-full mt-1 rounded-xl border bg-white shadow-lg max-h-48 overflow-y-auto">
                        {orgMatches.map((org) => (
                          <button
                            key={org}
                            type="button"
                            className="w-full text-left px-3 py-2.5 text-sm hover:bg-green-50 border-b last:border-b-0"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setValues((prev) => ({
                                ...prev,
                                organization: org,
                              }));
                              setShowOrgSuggestions(false);
                            }}
                          >
                            {org}
                          </button>
                        ))}
                      </div>
                    )}
                </div>
              );
            }

            if (field.key === "email") {
              return (
                <div key={field.key} className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700">
                    {field.label}
                    {field.required ? " *" : ""}
                  </Label>
                  <Input
                    type="email"
                    required={field.required}
                    value={values.email}
                    placeholder={field.placeholder || "you@example.com"}
                    className="rounded-xl"
                    onChange={(e) =>
                      setValues((prev) => ({ ...prev, email: e.target.value }))
                    }
                  />
                </div>
              );
            }

            if (field.key === "vip") {
              return (
                <div
                  key={field.key}
                  className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/50 px-3 py-2.5"
                >
                  <div>
                    <Label className="text-sm font-medium text-slate-900">
                      {field.label}
                    </Label>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Mark if you are attending as a VIP guest
                    </p>
                  </div>
                  <Switch
                    checked={values.vip}
                    onCheckedChange={(c) =>
                      setValues((prev) => ({ ...prev, vip: c }))
                    }
                  />
                </div>
              );
            }

            const value = values.customValues[field.key] ?? "";

            if (field.type === "textarea") {
              return (
                <div key={field.key} className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700">
                    {field.label}
                    {field.required ? " *" : ""}
                  </Label>
                  <Textarea
                    required={field.required}
                    value={value}
                    placeholder={field.placeholder}
                    className="rounded-xl"
                    onChange={(e) =>
                      setValues((prev) => ({
                        ...prev,
                        customValues: {
                          ...prev.customValues,
                          [field.key]: e.target.value,
                        },
                      }))
                    }
                  />
                </div>
              );
            }

            if (field.type === "dropdown") {
              return (
                <div key={field.key} className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700">
                    {field.label}
                    {field.required ? " *" : ""}
                  </Label>
                  <Select
                    value={value || undefined}
                    onValueChange={(v) =>
                      setValues((prev) => ({
                        ...prev,
                        customValues: {
                          ...prev.customValues,
                          [field.key]: v,
                        },
                      }))
                    }
                  >
                    <SelectTrigger className="rounded-xl">
                      <SelectValue placeholder={field.placeholder || "Select…"} />
                    </SelectTrigger>
                    <SelectContent>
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
                  key={field.key}
                  className="flex items-center justify-between rounded-xl border px-3 py-2.5"
                >
                  <Label className="text-sm font-medium">
                    {field.label}
                    {field.required ? " *" : ""}
                  </Label>
                  <Switch
                    checked={checked}
                    onCheckedChange={(c) =>
                      setValues((prev) => ({
                        ...prev,
                        customValues: {
                          ...prev.customValues,
                          [field.key]: c ? "true" : "false",
                        },
                      }))
                    }
                  />
                </div>
              );
            }

            return (
              <div key={field.key} className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  {field.label}
                  {field.required ? " *" : ""}
                </Label>
                <Input
                  required={field.required}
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
                  className="rounded-xl"
                  onChange={(e) =>
                    setValues((prev) => ({
                      ...prev,
                      customValues: {
                        ...prev.customValues,
                        [field.key]: e.target.value,
                      },
                    }))
                  }
                />
              </div>
            );
          })}

          <Button
            type="submit"
            disabled={submitting || !values.name.trim()}
            className="w-full h-11 rounded-xl bg-green-700 hover:bg-green-800 text-white"
          >
            {submitting ? "Submitting…" : "Submit attendance"}
          </Button>
        </form>
      </div>
    </div>
  );
}
