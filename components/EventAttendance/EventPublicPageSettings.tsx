"use client";

import { ChangeEvent, useEffect, useId, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { toast } from "sonner";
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
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  ImageIcon,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AttendanceEvent } from "./types";

type AmPm = "AM" | "PM";

const HOURS_12 = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTES = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0")
);

function parse24ToParts(value: string): {
  hour12: string;
  minute: string;
  ampm: AmPm;
} | null {
  if (!value.trim()) return null;
  const [hRaw, mRaw] = value.split(":");
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const ampm: AmPm = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return {
    hour12: String(hour12),
    minute: String(m).padStart(2, "0"),
    ampm,
  };
}

function partsTo24(hour12: string, minute: string, ampm: AmPm): string {
  const h12 = Number(hour12);
  const mins = Number(minute);
  let h24 = h12 % 12;
  if (ampm === "PM") h24 += 12;
  if (h12 === 12) h24 = ampm === "AM" ? 0 : 12;
  return `${String(h24).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function Time12Picker({
  value,
  onChange,
  disabled,
  allowClear,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  allowClear?: boolean;
}) {
  const parts = parse24ToParts(value);
  const hour12 = parts?.hour12 ?? "";
  const minute = parts?.minute ?? "";
  const ampm = parts?.ampm ?? "";

  const commit = (nextHour: string, nextMinute: string, nextAmPm: AmPm | "") => {
    if (!nextHour || !nextMinute || !nextAmPm) {
      // Keep incomplete selections in local UI only by writing once complete.
      // If clearing mid-edit with missing piece, don't wipe a valid value unless clear pressed.
      if (!nextHour && !nextMinute && !nextAmPm) onChange("");
      return;
    }
    onChange(partsTo24(nextHour, nextMinute, nextAmPm));
  };

  return (
    <div className="flex items-center gap-1.5 min-w-0">
      <Select
        disabled={disabled}
        value={hour12 || undefined}
        onValueChange={(h) =>
          commit(h, minute || "00", (ampm as AmPm) || "AM")
        }
      >
        <SelectTrigger className="h-9 w-[4.25rem] rounded-xl bg-white px-2 text-xs">
          <SelectValue placeholder="Hr" />
        </SelectTrigger>
        <SelectContent className="max-h-56">
          {HOURS_12.map((h) => (
            <SelectItem key={h} value={h}>
              {h}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span className="text-slate-400 text-xs font-semibold">:</span>
      <Select
        disabled={disabled}
        value={minute || undefined}
        onValueChange={(m) =>
          commit(hour12 || "12", m, (ampm as AmPm) || "AM")
        }
      >
        <SelectTrigger className="h-9 w-[4.5rem] rounded-xl bg-white px-2 text-xs">
          <SelectValue placeholder="Min" />
        </SelectTrigger>
        <SelectContent className="max-h-56">
          {MINUTES.map((m) => (
            <SelectItem key={m} value={m}>
              {m}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        disabled={disabled}
        value={ampm || undefined}
        onValueChange={(period) =>
          commit(hour12 || "12", minute || "00", period as AmPm)
        }
      >
        <SelectTrigger className="h-9 w-[4.5rem] rounded-xl bg-white px-2 text-xs font-semibold">
          <SelectValue placeholder="AM" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="AM">AM</SelectItem>
          <SelectItem value="PM">PM</SelectItem>
        </SelectContent>
      </Select>
      {allowClear && value && !disabled ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0 text-slate-400 hover:text-slate-700"
          onClick={() => onChange("")}
          title="Clear time"
        >
          <X className="w-3.5 h-3.5" />
        </Button>
      ) : null}
    </div>
  );
}

const ACCEPT_ATTR =
  ".pdf,.png,.jpg,.jpeg,.webp,.gif,.xls,.xlsx,.csv,application/pdf,image/*,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";

const HARDCODED_SOCIALS = [
  { label: "Instagram", url: "https://www.instagram.com/businessmadeeasyng" },
  { label: "X", url: "https://x.com/pebecgovng" },
  {
    label: "Facebook",
    url: "https://www.facebook.com/profile.php?id=61578598705500",
  },
  {
    label: "LinkedIn",
    url: "https://www.linkedin.com/company/pebecgovng/posts/?feedView=all",
  },
  { label: "TikTok", url: "https://www.tiktok.com/@pebecgovng" },
] as const;

type AgendaFile = NonNullable<AttendanceEvent["agendaFiles"]>[number];
type CustomSocial = NonNullable<AttendanceEvent["customSocialLinks"]>[number];
type AgendaItem = NonNullable<AttendanceEvent["agendaItems"]>[number];

function FileGlyph({ name }: { name: string }) {
  const lower = name.toLowerCase();
  if (/\.(png|jpe?g|webp|gif)$/.test(lower)) {
    return <ImageIcon className="h-4 w-4 text-sky-600" />;
  }
  if (/\.(xls|xlsx|csv)$/.test(lower)) {
    return <FileSpreadsheet className="h-4 w-4 text-emerald-700" />;
  }
  return <FileText className="h-4 w-4 text-violet-700" />;
}

function isAllowedFile(file: File) {
  const name = file.name.toLowerCase();
  if (
    name.endsWith(".pdf") ||
    name.endsWith(".png") ||
    name.endsWith(".jpg") ||
    name.endsWith(".jpeg") ||
    name.endsWith(".webp") ||
    name.endsWith(".gif") ||
    name.endsWith(".xls") ||
    name.endsWith(".xlsx") ||
    name.endsWith(".csv")
  ) {
    return true;
  }
  return (
    file.type === "application/pdf" ||
    file.type.startsWith("image/") ||
    file.type === "application/vnd.ms-excel" ||
    file.type ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    file.type === "text/csv"
  );
}

function emptyAgendaItem(): AgendaItem {
  return {
    id: `agenda_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    time: "",
    timeTo: "",
    title: "",
    detail: "",
  };
}

export default function EventPublicPageSettings({
  event,
}: {
  event: AttendanceEvent;
}) {
  const inputId = useId();
  const setPublicEventPage = useMutation(api.publicEventPage.setPublicEventPage);
  const regenerateToken = useMutation(
    api.publicEventPage.regeneratePublicEventToken
  );
  const updateContent = useMutation(api.publicEventPage.updateEventPageContent);
  const generateUploadUrl = useMutation(api.publicEventPage.generateUploadUrl);
  const addAgendaFile = useMutation(api.publicEventPage.addAgendaFile);
  const removeAgendaFile = useMutation(api.publicEventPage.removeAgendaFile);

  const readOnly = event.status === "completed";

  const [enabled, setEnabled] = useState(event.publicEventPageEnabled ?? false);
  const [token, setToken] = useState(event.publicEventToken ?? "");
  const [agendaItems, setAgendaItems] = useState<AgendaItem[]>(
    event.agendaItems?.length
      ? event.agendaItems
      : [emptyAgendaItem()]
  );
  const [customSocials, setCustomSocials] = useState<CustomSocial[]>(
    event.customSocialLinks ?? []
  );
  const [files, setFiles] = useState<AgendaFile[]>(event.agendaFiles ?? []);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setEnabled(event.publicEventPageEnabled ?? false);
    setToken(event.publicEventToken ?? "");
    setAgendaItems(
      event.agendaItems?.length ? event.agendaItems : [emptyAgendaItem()]
    );
    setCustomSocials(event.customSocialLinks ?? []);
    setFiles(event.agendaFiles ?? []);
  }, [event]);

  const publicLink =
    typeof window !== "undefined" && token
      ? `${window.location.origin}/event/${token}`
      : token
        ? `/event/${token}`
        : "";

  const handleToggle = async (next: boolean) => {
    setBusy(true);
    try {
      const res = await setPublicEventPage({
        eventId: event._id,
        enabled: next,
      });
      setEnabled(res.enabled);
      setToken(res.publicEventToken ?? "");
      toast.success(
        next ? "Public event page enabled" : "Public event page disabled"
      );
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to update public event page");
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!publicLink) return;
    try {
      await navigator.clipboard.writeText(publicLink);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy link");
    }
  };

  const handleRegenerate = async () => {
    if (
      !window.confirm(
        "Regenerate the public event link? The old link will stop working immediately."
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await regenerateToken({ eventId: event._id });
      setToken(res.publicEventToken);
      toast.success("New public event link generated");
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to regenerate link");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveContent = async () => {
    setSaving(true);
    try {
      await updateContent({
        eventId: event._id,
        agendaItems: agendaItems.map((item) => ({
          ...item,
          timeTo: item.timeTo?.trim() ? item.timeTo : undefined,
        })),
        fileDisplayNames: files.map((file) => ({
          storageId: file.storageId,
          displayName: file.displayName?.trim() || "",
        })),
        customSocialLinks: customSocials,
      });
      toast.success("Event page content saved");
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to save event page");
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.currentTarget.files?.[0];
    e.target.value = "";
    if (!selected) return;

    if (!isAllowedFile(selected)) {
      toast.error("Only PDF, image, or Excel files are allowed");
      return;
    }
    if (selected.size > 25 * 1024 * 1024) {
      toast.error("File is too large. Max size is 25MB");
      return;
    }

    setUploading(true);
    try {
      const uploadUrl = await generateUploadUrl({});
      const result = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          "Content-Type": selected.type || "application/octet-stream",
        },
        body: selected,
      });
      if (!result.ok) throw new Error("Upload failed");
      const json = (await result.json()) as { storageId?: string };
      if (!json.storageId) throw new Error("No storage ID returned");

      const suggestedName =
        selected.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() ||
        "Document";

      await addAgendaFile({
        eventId: event._id,
        storageId: json.storageId as Id<"_storage">,
        fileName: selected.name,
        displayName: suggestedName,
        contentType: selected.type || undefined,
        size: selected.size,
      });

      setFiles((prev) => [
        ...prev,
        {
          storageId: json.storageId as Id<"_storage">,
          fileName: selected.name,
          displayName: suggestedName,
          contentType: selected.type || undefined,
          size: selected.size,
        },
      ]);
      toast.success("File attached — set a public name below");
    } catch (err: any) {
      toast.error(err?.message ?? "Could not upload file");
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveFile = async (storageId: Id<"_storage">) => {
    try {
      await removeAgendaFile({ eventId: event._id, storageId });
      setFiles((prev) => prev.filter((f) => f.storageId !== storageId));
      toast.success("File removed");
    } catch (err: any) {
      toast.error(err?.message ?? "Could not remove file");
    }
  };

  const addCustomSocial = () => {
    if (customSocials.length >= 5) {
      toast.error("You can add up to 5 custom social links");
      return;
    }
    setCustomSocials((prev) => [
      ...prev,
      { id: `social_${Date.now()}`, label: "", url: "" },
    ]);
  };

  const updateAgendaItem = (
    index: number,
    patch: Partial<Pick<AgendaItem, "time" | "timeTo" | "title" | "detail">>
  ) => {
    setAgendaItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item))
    );
  };

  return (
    <div className="space-y-6 min-w-0">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4 min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 inline-flex items-center gap-2">
              <ExternalLink className="w-4 h-4 text-emerald-600 shrink-0" />
              Public event page
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Share agenda, attachments, and PEBEC social links. Separate from
              the attendance form. Live only while the event is published.
            </p>
          </div>
          <Switch
            checked={enabled}
            disabled={readOnly || busy}
            onCheckedChange={handleToggle}
          />
        </div>

        {enabled && token ? (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2 min-w-0">
              <Input
                readOnly
                value={publicLink}
                className="rounded-xl border-slate-200 text-xs font-mono min-w-0"
              />
              <Button
                type="button"
                variant="outline"
                className="rounded-xl shrink-0"
                onClick={handleCopy}
              >
                <Copy className="w-4 h-4 mr-1.5" />
                Copy
              </Button>
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl"
                disabled={readOnly || busy}
                onClick={handleRegenerate}
              >
                <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                Regenerate link
              </Button>
              {event.status !== "published" && (
                <p className="text-xs text-amber-700">
                  Publish the event before sharing — the page only works while
                  published.
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Turn this on to generate a shareable `/event/…` link for agenda and
            files.
          </p>
        )}
      </div>

      {enabled && (
        <>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Agenda</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  From and To times, plus title and details. Uses hour, minute,
                  and AM/PM.
                </p>
              </div>
              {!readOnly && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl"
                  onClick={() =>
                    setAgendaItems((prev) => [...prev, emptyAgendaItem()])
                  }
                >
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  Add row
                </Button>
              )}
            </div>

            <div className="space-y-3">
              {agendaItems.map((item, index) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-2 min-w-0"
                >
                  <div className="flex flex-col gap-2 min-w-0">
                    <div className="flex flex-col lg:flex-row gap-3 min-w-0">
                      <div className="space-y-1 min-w-0">
                        <Label className="text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          From
                        </Label>
                        <Time12Picker
                          disabled={readOnly}
                          allowClear
                          value={item.time}
                          onChange={(next) =>
                            updateAgendaItem(index, { time: next })
                          }
                        />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <Label className="text-[11px] font-semibold text-slate-600">
                          To
                        </Label>
                        <Time12Picker
                          disabled={readOnly}
                          allowClear
                          value={item.timeTo ?? ""}
                          onChange={(next) =>
                            updateAgendaItem(index, { timeTo: next })
                          }
                        />
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2 min-w-0">
                      <div className="flex-1 min-w-0 space-y-1">
                        <Label className="text-[11px] font-semibold text-slate-600">
                          Title
                        </Label>
                        <Input
                          disabled={readOnly}
                          value={item.title}
                          placeholder="e.g. Opening remarks"
                          className="rounded-xl bg-white"
                          onChange={(e) =>
                            updateAgendaItem(index, { title: e.target.value })
                          }
                        />
                      </div>
                      {!readOnly && (
                        <Button
                          type="button"
                          variant="ghost"
                          className="sm:mt-6 rounded-xl text-rose-600 hover:text-rose-700 hover:bg-rose-50 shrink-0 self-start"
                          onClick={() =>
                            setAgendaItems((prev) =>
                              prev.length <= 1
                                ? [emptyAgendaItem()]
                                : prev.filter((_, i) => i !== index)
                            )
                          }
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1 min-w-0">
                    <Label className="text-[11px] font-semibold text-slate-600">
                      Details
                    </Label>
                    <Input
                      disabled={readOnly}
                      value={item.detail}
                      placeholder="e.g. Speaker name, room, notes"
                      className="rounded-xl bg-white"
                      onChange={(e) =>
                        updateAgendaItem(index, { detail: e.target.value })
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Attachments
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  PDF, images, or Excel. Set a public name — guests never see the
                  raw filename.
                </p>
              </div>
              {!readOnly && (
                <div>
                  <input
                    id={inputId}
                    type="file"
                    className="sr-only"
                    accept={ACCEPT_ATTR}
                    onChange={handleUpload}
                    disabled={uploading}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-xl"
                    disabled={uploading}
                    onClick={() => document.getElementById(inputId)?.click()}
                  >
                    {uploading ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    {uploading ? "Uploading…" : "Add file"}
                  </Button>
                </div>
              )}
            </div>

            {files.length === 0 ? (
              <p className="text-xs text-slate-500 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-4 text-center">
                No files attached yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {files.map((file) => (
                  <li
                    key={file.storageId}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 min-w-0 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <FileGlyph name={file.fileName} />
                        <span className="truncate text-[11px] text-slate-400">
                          Stored as {file.fileName}
                        </span>
                      </div>
                      {!readOnly && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50 shrink-0"
                          onClick={() => handleRemoveFile(file.storageId)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-slate-600">
                        Public name
                      </Label>
                      <Input
                        disabled={readOnly}
                        value={file.displayName ?? ""}
                        placeholder="e.g. Event programme"
                        className="rounded-xl bg-white"
                        onChange={(e) =>
                          setFiles((prev) =>
                            prev.map((f) =>
                              f.storageId === file.storageId
                                ? { ...f, displayName: e.target.value }
                                : f
                            )
                          )
                        }
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[11px] text-slate-400 inline-flex items-center gap-1">
              <Download className="w-3 h-3" />
              Guests see Open / Download with the public name only.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm space-y-4 min-w-0">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Social media
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                PEBEC handles are always shown. Optionally add another label +
                URL.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {HARDCODED_SOCIALS.map((s) => (
                <span
                  key={s.label}
                  className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600"
                >
                  <Link2 className="w-3 h-3 mr-1 text-slate-400" />
                  {s.label}
                </span>
              ))}
            </div>

            <div className="space-y-2">
              {customSocials.map((link, index) => (
                <div
                  key={link.id}
                  className="flex flex-col sm:flex-row gap-2 min-w-0"
                >
                  <Input
                    disabled={readOnly}
                    placeholder="Label (e.g. YouTube)"
                    value={link.label}
                    className="rounded-xl sm:w-44 shrink-0"
                    onChange={(e) =>
                      setCustomSocials((prev) =>
                        prev.map((item, i) =>
                          i === index ? { ...item, label: e.target.value } : item
                        )
                      )
                    }
                  />
                  <Input
                    disabled={readOnly}
                    placeholder="https://…"
                    value={link.url}
                    className="rounded-xl min-w-0 flex-1"
                    onChange={(e) =>
                      setCustomSocials((prev) =>
                        prev.map((item, i) =>
                          i === index ? { ...item, url: e.target.value } : item
                        )
                      )
                    }
                  />
                  {!readOnly && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="rounded-xl text-rose-600 hover:text-rose-700 hover:bg-rose-50 shrink-0"
                      onClick={() =>
                        setCustomSocials((prev) =>
                          prev.filter((_, i) => i !== index)
                        )
                      }
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              ))}
              {!readOnly && customSocials.length < 5 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl"
                  onClick={addCustomSocial}
                >
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  Add social link
                </Button>
              )}
            </div>
          </div>

          {!readOnly && (
            <div className="flex justify-end">
              <Button
                type="button"
                className="rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm"
                disabled={saving}
                onClick={handleSaveContent}
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                {saving ? "Saving…" : "Save agenda & socials"}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
