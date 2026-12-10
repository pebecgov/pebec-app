"use client";

import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { format } from "date-fns";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import {
  Calendar,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  ImageIcon,
  Link2,
  MapPin,
} from "lucide-react";
import {
  FaFacebookF,
  FaInstagram,
  FaLinkedinIn,
  FaTiktok,
  FaTwitter,
} from "react-icons/fa";

const PEBEC_SOCIALS = [
  {
    label: "Instagram",
    href: "https://www.instagram.com/businessmadeeasyng",
    icon: FaInstagram,
    className: "bg-pink-500 hover:bg-pink-600",
  },
  {
    label: "X",
    href: "https://x.com/pebecgovng",
    icon: FaTwitter,
    className: "bg-slate-900 hover:bg-black",
  },
  {
    label: "Facebook",
    href: "https://www.facebook.com/profile.php?id=61578598705500",
    icon: FaFacebookF,
    className: "bg-blue-600 hover:bg-blue-700",
  },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/company/pebecgovng/posts/?feedView=all",
    icon: FaLinkedinIn,
    className: "bg-sky-700 hover:bg-sky-800",
  },
  {
    label: "TikTok",
    href: "https://www.tiktok.com/@pebecgovng",
    icon: FaTiktok,
    className: "bg-neutral-900 hover:bg-black",
  },
] as const;

function FileGlyph({
  contentType,
  downloadName,
}: {
  contentType: string | null;
  downloadName: string;
}) {
  const lower = `${contentType ?? ""} ${downloadName}`.toLowerCase();
  if (lower.includes("image") || /\.(png|jpe?g|webp|gif)$/.test(lower)) {
    return <ImageIcon className="h-4 w-4 sm:h-5 sm:w-5 text-sky-600" />;
  }
  if (
    lower.includes("sheet") ||
    lower.includes("excel") ||
    lower.includes("csv") ||
    /\.(xls|xlsx|csv)$/.test(lower)
  ) {
    return <FileSpreadsheet className="h-4 w-4 sm:h-5 sm:w-5 text-emerald-700" />;
  }
  return <FileText className="h-4 w-4 sm:h-5 sm:w-5 text-green-700" />;
}

/** Always 12-hour with AM/PM. */
function formatTime12(time: string) {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return time;
  const date = new Date();
  date.setHours(h, m, 0, 0);
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function formatTimeRange(from: string, to?: string | null) {
  const start = formatTime12(from);
  const end = to ? formatTime12(to) : "";
  if (start && end) return `${start} – ${end}`;
  return start || end;
}

async function downloadFile(url: string, fileName: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Download failed");
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}

function SocialMediaCard({
  customSocialLinks,
  delay = 0.05,
}: {
  customSocialLinks: Array<{ id: string; label: string; url: string }>;
  delay?: number;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay }}
      className="rounded-2xl sm:rounded-[28px] border border-white/80 bg-white/95 backdrop-blur-sm p-4 sm:p-8 shadow-[0_18px_40px_-30px_rgba(15,118,110,0.5)] space-y-3 sm:space-y-4"
    >
      <div>
        <p className="text-[10px] sm:text-[11px] font-semibold tracking-[0.16em] uppercase text-emerald-700/80">
          Stay connected
        </p>
        <h2 className="text-lg sm:text-2xl font-bold text-slate-900 mt-0.5 sm:mt-1">
          Follow PEBEC
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5 sm:mt-1">
          Tap a logo to open our handle.
        </p>
      </div>
      <div className="flex flex-wrap gap-2 sm:gap-3">
        {PEBEC_SOCIALS.map((social) => {
          const Icon = social.icon;
          return (
            <a
              key={social.label}
              href={social.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={social.label}
              title={social.label}
              className={`inline-flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl sm:rounded-2xl text-white shadow-sm transition-transform hover:-translate-y-0.5 ${social.className}`}
            >
              <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
            </a>
          );
        })}
        {customSocialLinks.map((link) => (
          <a
            key={link.id}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            title={link.label}
            className="inline-flex h-10 sm:h-12 items-center gap-1.5 sm:gap-2 rounded-xl sm:rounded-2xl border border-slate-200 bg-slate-50 px-3 sm:px-4 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-white hover:border-green-200 hover:text-green-800 transition-colors"
          >
            <Link2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            {link.label}
          </a>
        ))}
      </div>
    </motion.section>
  );
}

export default function PublicEventPage() {
  const params = useParams();
  const token = String(params.token ?? "");
  const page = useQuery(api.publicEventPage.getPageByToken, { token });

  if (page === undefined) {
    return (
      <div className="min-h-screen bg-[#f3faf5] flex items-center justify-center p-6">
        <p className="text-slate-500">Loading event page…</p>
      </div>
    );
  }

  if (page === null) {
    return (
      <div className="min-h-screen bg-[#f3faf5] flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full rounded-2xl sm:rounded-3xl border border-green-100 bg-white p-6 sm:p-8 text-center shadow-sm">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900">Link unavailable</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1.5 sm:mt-2">
            This event link is invalid, disabled, or the event is not currently
            published.
          </p>
        </div>
      </div>
    );
  }

  const handleDownload = async (
    url: string | null,
    downloadName: string
  ) => {
    if (!url) {
      toast.error("File is unavailable");
      return;
    }
    try {
      await downloadFile(url, downloadName);
      toast.success("Download started");
    } catch {
      toast.error("Could not download file");
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-[#f3faf5]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(22,163,74,0.12),_transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(16,185,129,0.1),_transparent_45%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 right-[-10%] h-72 w-72 rounded-full bg-green-300/20 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-10 left-[-8%] h-64 w-64 rounded-full bg-emerald-200/30 blur-3xl"
      />

      <div className="relative max-w-2xl mx-auto px-3 sm:px-4 py-4 sm:py-14 space-y-3.5 sm:space-y-8">
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="rounded-2xl sm:rounded-[28px] border border-white/80 bg-white/90 backdrop-blur-sm p-4 sm:p-8 shadow-[0_20px_50px_-28px_rgba(22,101,52,0.45)]"
        >
          <p className="text-[10px] sm:text-[11px] font-semibold tracking-[0.18em] uppercase text-green-700/80">
            PEBEC Event
          </p>
          <h1 className="mt-1 sm:mt-2 text-xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-snug sm:leading-tight">
            {page.name}
          </h1>
          <div className="mt-3 sm:mt-4 flex flex-wrap gap-1.5 sm:gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 border border-green-100 px-2.5 py-1 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs font-medium text-green-900">
              <Calendar className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              {format(new Date(page.date), "EEEE, MMM d · h:mm a")}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-100 px-2.5 py-1 sm:px-3 sm:py-1.5 text-[11px] sm:text-xs font-medium text-emerald-900">
              <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              {page.venue}
            </span>
          </div>
        </motion.section>

        <SocialMediaCard
          customSocialLinks={page.customSocialLinks}
          delay={0.05}
        />

        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08 }}
          className="rounded-2xl sm:rounded-[28px] border border-white/80 bg-white/95 backdrop-blur-sm p-4 sm:p-8 shadow-[0_18px_40px_-30px_rgba(15,118,110,0.5)]"
        >
          <div className="flex items-end justify-between gap-3 mb-4 sm:mb-6">
            <div>
              <p className="text-[10px] sm:text-[11px] font-semibold tracking-[0.16em] uppercase text-emerald-700/80">
                Today&apos;s flow
              </p>
              <h2 className="text-lg sm:text-2xl font-bold text-slate-900 mt-0.5 sm:mt-1">Agenda</h2>
            </div>
            {page.agendaItems.length > 0 && (
              <span className="rounded-full bg-slate-50 border border-slate-100 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-semibold text-slate-500">
                {page.agendaItems.length}{" "}
                {page.agendaItems.length === 1 ? "item" : "items"}
              </span>
            )}
          </div>

          {page.agendaItems.length > 0 ? (
            <ol className="relative space-y-0">
              <div
                aria-hidden
                className="absolute left-[7px] sm:left-[19px] top-2.5 sm:top-3 bottom-2.5 sm:bottom-3 w-px bg-gradient-to-b from-green-300 via-emerald-200 to-transparent"
              />
              {page.agendaItems.map((item, index) => (
                <motion.li
                  key={item.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(0.04 * index, 0.32) }}
                  className="relative pl-6 sm:pl-12 pb-2.5 sm:pb-5 last:pb-0"
                >
                  <span className="absolute left-0 sm:left-2.5 top-2.5 sm:top-3 flex h-3.5 w-3.5 sm:h-4 sm:w-4 items-center justify-center">
                    <span className="absolute inset-0 rounded-full bg-green-400/30 animate-pulse" />
                    <span className="relative h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full bg-gradient-to-br from-green-500 to-emerald-600 ring-2 sm:ring-4 ring-white shadow-sm" />
                  </span>

                  <div className="rounded-xl sm:rounded-2xl border border-emerald-100/50 bg-gradient-to-br from-emerald-50/45 via-white/90 to-green-50/25 px-3 py-2 sm:px-4 sm:py-3 hover:border-emerald-200/70 hover:bg-emerald-50/60 transition-colors">
                    {formatTimeRange(item.time, item.timeTo) ? (
                      <span className="inline-flex items-center rounded-md bg-emerald-50/90 px-1.5 py-0.5 text-[9.5px] sm:text-[10.5px] font-medium tabular-nums tracking-tight text-emerald-700/90">
                        {formatTimeRange(item.time, item.timeTo)}
                      </span>
                    ) : null}
                    <h3
                      className={`${formatTimeRange(item.time, item.timeTo) ? "mt-1 sm:mt-1.5" : ""} text-[13.5px] sm:text-[16px] font-semibold sm:font-medium text-slate-900 sm:text-slate-800 leading-snug`}
                    >
                      {item.title}
                    </h3>
                    {item.detail ? (
                      <p className="mt-0.5 sm:mt-1 text-xs sm:text-sm font-normal leading-relaxed text-slate-500">
                        {item.detail}
                      </p>
                    ) : null}
                  </div>
                </motion.li>
              ))}
            </ol>
          ) : (
            <div className="rounded-xl sm:rounded-2xl border border-dashed border-green-200 bg-green-50/40 px-4 py-6 sm:py-8 text-center">
              <p className="text-xs sm:text-sm text-slate-500">
                Agenda details will appear here once published by the
                organizers.
              </p>
            </div>
          )}
        </motion.section>

        {page.files.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.14 }}
            className="rounded-2xl sm:rounded-[28px] border border-white/75 bg-white/90 backdrop-blur-sm p-4 sm:p-8 shadow-[0_12px_32px_-26px_rgba(15,118,110,0.35)] space-y-3 sm:space-y-4"
          >
            <div>
              <p className="text-[10px] sm:text-[11px] font-semibold tracking-[0.16em] uppercase text-emerald-700/80">
                Resources
              </p>
              <h2 className="text-lg sm:text-2xl font-bold text-slate-900 mt-0.5 sm:mt-1">
                Documents
              </h2>
            </div>
            <ul className="space-y-2 sm:space-y-2.5">
              {page.files.map((file) => (
                <li
                  key={file.storageId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 rounded-xl sm:rounded-2xl border border-slate-100/70 bg-slate-50/60 hover:bg-white/90 px-3 py-2.5 sm:px-4 sm:py-3 transition-colors"
                >
                  <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                    <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-white/90 border border-slate-100">
                      <FileGlyph
                        contentType={file.contentType}
                        downloadName={file.downloadName}
                      />
                    </div>
                    <span className="truncate text-[13px] sm:text-sm font-medium sm:font-semibold text-slate-700 sm:text-slate-800">
                      {file.displayName}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 sm:gap-2 shrink-0">
                    {file.url && (
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-8 sm:h-8 px-2.5 sm:px-3 text-xs rounded-lg sm:rounded-xl border-slate-200/70 bg-white/80 text-slate-600 hover:bg-white hover:text-slate-900 shadow-none"
                      >
                        <a
                          href={file.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink className="w-3 h-3 sm:w-3.5 sm:h-3.5 mr-1 sm:mr-1.5" />
                          Open
                        </a>
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 sm:h-8 px-2.5 sm:px-3 text-xs rounded-lg sm:rounded-xl bg-emerald-600/90 hover:bg-emerald-700 text-white shadow-none"
                      onClick={() =>
                        handleDownload(file.url, file.downloadName)
                      }
                    >
                      <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5 mr-1 sm:mr-1.5" />
                      Download
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </motion.section>
        )}

        <SocialMediaCard
          customSocialLinks={page.customSocialLinks}
          delay={0.18}
        />
      </div>
    </div>
  );
}
