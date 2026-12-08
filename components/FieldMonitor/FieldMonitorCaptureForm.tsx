"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import FieldMonitorLocalAttachments from "@/components/FieldMonitor/FieldMonitorLocalAttachments";
import {
  useOnlineStatus,
  usePendingQueueCount,
} from "@/hooks/useFieldMonitorQueue";
import {
  useFieldMonitorNavClick,
  useFieldMonitorPaths,
} from "@/components/FieldMonitor/FieldMonitorBasePath";
import {
  readCachedMdaNames,
  readCachedProfile,
  submitCapturedEntry,
  writeCachedMdaNames,
  writeCachedProfile,
  type CachedFmProfile,
  type CapturedEntryPayload,
  type CapturedLocalFile,
  type FieldMonitorEntryType,
  type QueuedCaptureResult,
} from "@/lib/fieldMonitor";
import {
  AlertCircle,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Mail,
  MapPin,
  MessageSquarePlus,
  Paperclip,
  Phone,
  ThumbsDown,
  ThumbsUp,
  User,
} from "lucide-react";
import FieldMonitorLocationSetup from "@/components/FieldMonitor/FieldMonitorLocationSetup";

function newClientId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `fm_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function toDatetimeLocalValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseDatetimeLocal(value: string): number | null {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

type FieldErrors = Partial<
  Record<
    | "entryType"
    | "citizenName"
    | "citizenEmail"
    | "citizenPhone"
    | "consent"
    | "mda"
    | "title"
    | "description"
    | "incidentDate"
    | "form",
    string
  >
>;

const ENTRY_TYPES: {
  value: FieldMonitorEntryType;
  label: string;
  hint: string;
}[] = [
  {
    value: "complaint",
    label: "Complaint",
    hint: "Creates a formal ReportGov ticket and emails a tracking link to the citizen.",
  },
  {
    value: "positive",
    label: "Positive Feedback",
    hint: "Records appreciation or a positive service experience at this site.",
  },
  {
    value: "negative",
    label: "Negative Feedback",
    hint: "Logs an issue for admin review — can be escalated to a formal ticket later.",
  },
];

export default function FieldMonitorCaptureForm() {
  const online = useOnlineStatus();
  const onNavClick = useFieldMonitorNavClick();
  const paths = useFieldMonitorPaths();
  const profile = useQuery(api.fieldMonitor.getMyProfile);
  const liveMdaNames = useQuery(
    api.users.listMdaNamesForForms,
    online ? {} : "skip",
  );
  const submitEntryMutation = useMutation(api.fieldMonitor.submitEntry);
  const generateUploadUrl = useMutation(api.tickets.generateUploadUrl);
  const saveUploadedFile = useMutation(api.tickets.saveUploadedFile);
  const pendingCount = usePendingQueueCount(profile?._id ?? null);
  const [cachedProfile, setCachedProfile] = useState<CachedFmProfile | null>(
    null,
  );
  const [cachedMdaNames, setCachedMdaNames] = useState<string[]>([]);

  useEffect(() => {
    setCachedProfile(readCachedProfile());
    setCachedMdaNames(readCachedMdaNames());
  }, []);

  useEffect(() => {
    if (!profile) return;
    const next: CachedFmProfile = {
      _id: profile._id,
      locationName: profile.locationName,
      locationState: profile.locationState,
    };
    setCachedProfile(next);
    writeCachedProfile(next);
  }, [profile]);

  useEffect(() => {
    if (!liveMdaNames?.length) return;
    setCachedMdaNames(liveMdaNames);
    writeCachedMdaNames(liveMdaNames);
  }, [liveMdaNames]);

  const mdaNames =
    liveMdaNames && liveMdaNames.length > 0 ? liveMdaNames : cachedMdaNames;
  const effectiveProfile = profile ?? cachedProfile;

  const [clientId, setClientId] = useState(newClientId);
  const [entryType, setEntryType] = useState<FieldMonitorEntryType | "">("");
  const [citizenName, setCitizenName] = useState("");
  const [citizenEmail, setCitizenEmail] = useState("");
  const [citizenPhone, setCitizenPhone] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);
  const [mdaName, setMdaName] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [incidentDate, setIncidentDate] = useState(() =>
    toDatetimeLocalValue(Date.now()),
  );
  const [localFiles, setLocalFiles] = useState<CapturedLocalFile[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [success, setSuccess] = useState<QueuedCaptureResult | null>(null);

  const resetForm = useCallback(() => {
    setClientId(newClientId());
    setEntryType("");
    setCitizenName("");
    setCitizenEmail("");
    setCitizenPhone("");
    setConsentGiven(false);
    setMdaName("");
    setTitle("");
    setDescription("");
    setIncidentDate(toDatetimeLocalValue(Date.now()));
    setLocalFiles([]);
    setErrors({});
    setSuccess(null);
    submittingRef.current = false;
    setSubmitting(false);
  }, []);

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    const name = citizenName.trim();
    const email = citizenEmail.trim().toLowerCase();
    const phone = citizenPhone.trim();

    if (!entryType) {
      next.entryType = "Please select a category type";
    }
    if (!name) next.citizenName = "Full name is required";
    if (!email || !email.includes("@")) {
      next.citizenEmail = "A valid email is required";
    }
    if (phone && !/^\d{11}$/.test(phone)) {
      next.citizenPhone = "Phone must be exactly 11 digits when provided";
    }
    if (!consentGiven) {
      next.consent =
        "Citizen consent is required before you can submit on their behalf";
    }
    if (entryType === "complaint" && !mdaName.trim()) {
      next.mda = "Select an MDA for complaints";
    }
    if (entryType === "complaint" && !title.trim()) {
      next.title = "Title is required for complaints";
    }
    if (!description.trim()) {
      next.description = "Description is required";
    }
    const incidentMs = parseDatetimeLocal(incidentDate);
    if (!incidentMs) {
      next.incidentDate = "Enter a valid date and time";
    } else if (incidentMs > Date.now() + 60_000) {
      next.incidentDate = "Date/time cannot be in the future";
    }
    return next;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;

    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !entryType) {
      const first = Object.values(nextErrors)[0];
      toast.error(first || "Please fix the highlighted fields");
      return;
    }

    const incidentMs = parseDatetimeLocal(incidentDate)!;
    const payload: CapturedEntryPayload = {
      clientId,
      type: entryType,
      citizen: {
        name: citizenName.trim(),
        email: citizenEmail.trim().toLowerCase(),
        phone: citizenPhone.trim(),
      },
      consentGiven: true,
      mdaName: mdaName.trim() || undefined,
      title: entryType === "complaint" ? title.trim() : undefined,
      description: description.trim(),
      incidentDate: incidentMs,
      localFiles,
    };

    submittingRef.current = true;
    setSubmitting(true);
    setErrors((prev) => ({ ...prev, form: undefined }));

    try {
      const monitorUserId = effectiveProfile?._id;
      if (!monitorUserId) {
        throw new Error(
          "Field Monitor profile is required before capturing. Open this page once while online.",
        );
      }
      const result = await submitCapturedEntry(payload, {
        monitorUserId,
        submitFn: (p) =>
          submitEntryMutation({
            clientId: p.clientId,
            type: p.type,
            citizen: p.citizen,
            consentGiven: p.consentGiven,
            mdaName: p.mdaName,
            title: p.title,
            description: p.description,
            incidentDate: p.incidentDate,
            attachments: p.attachments,
          }),
        generateUploadUrl: () => generateUploadUrl(),
        saveUploadedFile: (args) => saveUploadedFile(args),
      });
      setSuccess(result);
      toast.success("Saved. The citizen will get an email once this syncs.");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to save entry";
      setErrors((prev) => ({ ...prev, form: message }));
      toast.error(message);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (profile === undefined && !cachedProfile) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
        {online
          ? "Loading your Field Monitor profile…"
          : "Offline and no cached profile yet. Connect once while signed in, then you can submit offline."}
      </div>
    );
  }

  if (profile === null && !cachedProfile) {
    return <FieldMonitorLocationSetup />;
  }

  if (!effectiveProfile) {
    return null;
  }

  if (success) {
    const synced = success.syncedResult;
    return (
      <div className="mx-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/60">
            <CheckCircle2 className="h-9 w-9" aria-hidden />
          </div>
          <h2 className="mt-5 text-xl font-bold text-slate-900">
            Submission Saved Successfully
          </h2>
          <p className="mt-2 max-w-md text-sm text-slate-600">
            The citizen will receive a confirmation email as soon as this record
            syncs with the server.
          </p>

          {synced?.ticketNumber && (
            <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">
              <span className="font-medium">Ticket Reference:</span>
              <span className="font-bold tracking-wide">
                {synced.ticketNumber}
              </span>
            </div>
          )}

          <div className="mt-7 flex w-full flex-col gap-3 sm:flex-row">
            <Button
              type="button"
              className="h-11 flex-1 bg-emerald-600 text-sm font-semibold hover:bg-emerald-700"
              onClick={resetForm}
            >
              Record Another Entry
            </Button>
            <Button asChild variant="outline" className="h-11 flex-1 text-sm">
              <Link
                href={paths.pending}
                onClick={(event) => onNavClick(event, paths.pending, "pending")}
              >
                View Pending Sync
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const selectedTypeMeta = ENTRY_TYPES.find((opt) => opt.value === entryType);
  const inputClass =
    "h-11 rounded-xl border-slate-200 bg-white text-sm focus-visible:ring-emerald-600";
  const labelClass = "text-xs font-semibold uppercase tracking-wide text-slate-600";

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm"
      noValidate
    >
      {/* Top form header */}
      <div className="border-b border-slate-100 bg-gradient-to-r from-emerald-50/70 via-white to-white px-5 py-5 sm:px-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <MessageSquarePlus className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 sm:text-xl">
                New Field Entry
              </h1>
              <p className="mt-0.5 text-sm text-slate-600">
                Submit a complaint or feedback on behalf of a citizen at your
                assigned site.
              </p>
            </div>
          </div>
        </div>

        {/* Assigned Location Pill */}
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200/70 bg-white px-3.5 py-2.5 text-sm shadow-xs">
          <MapPin className="h-4 w-4 shrink-0 text-emerald-600" />
          <span className="font-medium text-slate-500">Assigned Site:</span>
          <span className="font-semibold text-slate-900">
            {effectiveProfile.locationName}
          </span>
          {effectiveProfile.locationState && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
              {effectiveProfile.locationState}
            </span>
          )}
        </div>

        {pendingCount > 0 && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>{pendingCount}</strong> entr
                {pendingCount === 1 ? "y" : "ies"} queued on this device awaiting
                sync.
              </span>
            </div>
            <Link
              href={paths.pending}
              className="shrink-0 font-semibold text-amber-950 underline underline-offset-2 hover:text-amber-700"
              onClick={(event) => onNavClick(event, paths.pending, "pending")}
            >
              View queue
            </Link>
          </div>
        )}
      </div>

      <div className="space-y-7 p-5 sm:p-7">
        {/* Section 1: Category & Agency */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <ClipboardCheck className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Entry Classification
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="fm-category-type" className={labelClass}>
                Category Type <span className="text-red-600">*</span>
              </Label>
              <Select
                key={`entry-type-${clientId}`}
                value={entryType || undefined}
                onValueChange={(value) => {
                  setEntryType(value as FieldMonitorEntryType);
                  setErrors((prev) => ({
                    ...prev,
                    entryType: undefined,
                    title: undefined,
                    mda: undefined,
                  }));
                }}
              >
                <SelectTrigger
                  id="fm-category-type"
                  className={`${inputClass} ${
                    errors.entryType ? "border-red-400 focus:ring-red-500" : ""
                  }`}
                >
                  <SelectValue placeholder="Select category type" />
                </SelectTrigger>
                <SelectContent>
                  {ENTRY_TYPES.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <span className="flex items-center gap-2">
                        {opt.value === "complaint" && (
                          <AlertCircle className="h-4 w-4 text-amber-600" />
                        )}
                        {opt.value === "positive" && (
                          <ThumbsUp className="h-4 w-4 text-emerald-600" />
                        )}
                        {opt.value === "negative" && (
                          <ThumbsDown className="h-4 w-4 text-rose-600" />
                        )}
                        <span>{opt.label}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.entryType && (
                <p className="text-xs font-medium text-red-600">
                  {errors.entryType}
                </p>
              )}
              {selectedTypeMeta && (
                <div
                  className={`mt-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                    selectedTypeMeta.value === "complaint"
                      ? "border-amber-200 bg-amber-50/70 text-amber-900"
                      : selectedTypeMeta.value === "positive"
                        ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                        : "border-rose-200 bg-rose-50/70 text-rose-900"
                  }`}
                >
                  {selectedTypeMeta.hint}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className={labelClass}>
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  Assigned MDA
                  {entryType === "complaint" ? (
                    <span className="text-red-600">*</span>
                  ) : (
                    <span className="normal-case font-normal text-slate-400">
                      (optional)
                    </span>
                  )}
                </span>
              </Label>
              <Select
                key={`mda-${clientId}`}
                value={mdaName || undefined}
                onValueChange={(value) => {
                  setMdaName(value);
                  setErrors((p) => ({ ...p, mda: undefined }));
                }}
              >
                <SelectTrigger
                  className={`${inputClass} ${
                    errors.mda ? "border-red-400 focus:ring-red-500" : ""
                  }`}
                >
                  <SelectValue placeholder="Select MDA" />
                </SelectTrigger>
                <SelectContent>
                  {mdaNames.map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.mda && (
                <p className="text-xs font-medium text-red-600">{errors.mda}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fm-incident-date" className={labelClass}>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5 text-slate-400" />
                  Date & Time <span className="text-red-600">*</span>
                </span>
              </Label>
              <Input
                id="fm-incident-date"
                type="datetime-local"
                value={incidentDate}
                onChange={(e) => {
                  setIncidentDate(e.target.value);
                  setErrors((p) => ({ ...p, incidentDate: undefined }));
                }}
                className={inputClass}
              />
              {errors.incidentDate && (
                <p className="text-xs font-medium text-red-600">
                  {errors.incidentDate}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Section 2: Citizen Information */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <User className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Citizen Information
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="fm-citizen-name" className={labelClass}>
                Full Name <span className="text-red-600">*</span>
              </Label>
              <Input
                id="fm-citizen-name"
                value={citizenName}
                onChange={(e) => {
                  setCitizenName(e.target.value);
                  setErrors((p) => ({ ...p, citizenName: undefined }));
                }}
                placeholder="e.g. Amina Bello"
                className={`${inputClass} ${
                  errors.citizenName ? "border-red-400" : ""
                }`}
                autoComplete="name"
              />
              {errors.citizenName && (
                <p className="text-xs font-medium text-red-600">
                  {errors.citizenName}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fm-citizen-email" className={labelClass}>
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  Email Address <span className="text-red-600">*</span>
                </span>
              </Label>
              <Input
                id="fm-citizen-email"
                type="email"
                inputMode="email"
                value={citizenEmail}
                onChange={(e) => {
                  setCitizenEmail(e.target.value);
                  setErrors((p) => ({ ...p, citizenEmail: undefined }));
                }}
                placeholder="citizen@example.com"
                className={`${inputClass} ${
                  errors.citizenEmail ? "border-red-400" : ""
                }`}
                autoComplete="email"
              />
              {errors.citizenEmail && (
                <p className="text-xs font-medium text-red-600">
                  {errors.citizenEmail}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fm-citizen-phone" className={labelClass}>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  Phone Number{" "}
                  <span className="normal-case font-normal text-slate-400">
                    (optional, 11 digits)
                  </span>
                </span>
              </Label>
              <Input
                id="fm-citizen-phone"
                inputMode="numeric"
                maxLength={11}
                value={citizenPhone}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 11);
                  setCitizenPhone(digits);
                  setErrors((p) => ({ ...p, citizenPhone: undefined }));
                }}
                className={`${inputClass} ${
                  errors.citizenPhone ? "border-red-400" : ""
                }`}
                autoComplete="tel"
                placeholder="08012345678"
              />
              {errors.citizenPhone && (
                <p className="text-xs font-medium text-red-600">
                  {errors.citizenPhone}
                </p>
              )}
            </div>
          </div>

          <div
            className={`flex items-start gap-3 rounded-xl border p-3.5 transition ${
              errors.consent
                ? "border-red-300 bg-red-50/70"
                : consentGiven
                  ? "border-emerald-300 bg-emerald-50/60"
                  : "border-slate-200 bg-slate-50/70"
            }`}
          >
            <Checkbox
              id="fm-consent"
              checked={consentGiven}
              onCheckedChange={(v) => {
                setConsentGiven(v === true);
                setErrors((p) => ({ ...p, consent: undefined }));
              }}
              className="mt-0.5 h-5 w-5"
            />
            <Label
              htmlFor="fm-consent"
              className="cursor-pointer text-sm font-medium leading-snug text-slate-800"
            >
              The citizen confirms and consents that I am submitting this entry
              on their behalf. <span className="text-red-600">*</span>
            </Label>
          </div>
          {errors.consent && (
            <p className="text-xs font-medium text-red-600">{errors.consent}</p>
          )}
        </section>

        {/* Section 3: Submission Details & Evidence */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <FileText className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Submission Details
            </h2>
          </div>

          {entryType === "complaint" && (
            <div className="space-y-1.5">
              <Label htmlFor="fm-title" className={labelClass}>
                Complaint Subject / Title{" "}
                <span className="text-red-600">*</span>
              </Label>
              <Input
                id="fm-title"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setErrors((p) => ({ ...p, title: undefined }));
                }}
                placeholder="Brief summary of the complaint"
                className={`${inputClass} ${
                  errors.title ? "border-red-400" : ""
                }`}
              />
              {errors.title && (
                <p className="text-xs font-medium text-red-600">
                  {errors.title}
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="fm-description" className={labelClass}>
              Description <span className="text-red-600">*</span>
            </Label>
            <Textarea
              id="fm-description"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setErrors((p) => ({ ...p, description: undefined }));
              }}
              placeholder="Provide clear details about what happened, staff interaction, or service experience…"
              className={`min-h-[130px] rounded-xl border-slate-200 text-sm focus-visible:ring-emerald-600 ${
                errors.description ? "border-red-400" : ""
              }`}
              rows={5}
            />
            {errors.description && (
              <p className="text-xs font-medium text-red-600">
                {errors.description}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label className={labelClass}>
              <span className="inline-flex items-center gap-1.5">
                <Paperclip className="h-3.5 w-3.5 text-slate-400" />
                Supporting Evidence{" "}
                <span className="normal-case font-normal text-slate-400">
                  (optional)
                </span>
              </span>
            </Label>
            <FieldMonitorLocalAttachments
              files={localFiles}
              onChange={setLocalFiles}
            />
          </div>
        </section>

        {errors.form && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errors.form}</span>
          </div>
        )}

        <div className="pt-1">
          <Button
            type="submit"
            disabled={submitting}
            className="h-12 w-full rounded-xl bg-emerald-600 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting ? "Submitting Entry…" : "Submit Entry"}
          </Button>
        </div>
      </div>
    </form>
  );
}
