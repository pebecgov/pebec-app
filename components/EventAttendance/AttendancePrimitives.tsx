"use client";

import React from "react";
import {
  CheckCircle2,
  Crown,
  FileEdit,
  Loader2,
  Sparkles,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { EventStatus, STATUS_LABELS, getInitials } from "./types";
import { cn } from "@/lib/utils";

export function StatusBadge({
  status,
  className,
}: {
  status: EventStatus;
  className?: string;
}) {
  if (status === "published") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50/90 px-2.5 py-0.5 text-xs font-semibold text-green-800 shadow-sm",
          className
        )}
      >
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-500 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-green-600" />
        </span>
        {STATUS_LABELS[status]}
      </span>
    );
  }

  if (status === "completed") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50/90 px-2.5 py-0.5 text-xs font-semibold text-sky-800",
          className
        )}
      >
        <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" />
        {STATUS_LABELS[status]}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100/90 px-2.5 py-0.5 text-xs font-semibold text-slate-600",
        className
      )}
    >
      <FileEdit className="w-3 h-3 text-slate-500" />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function VipBadge({
  label = "VIP",
  size = "sm",
  className,
}: {
  label?: string;
  size?: "xs" | "sm";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-gradient-to-r from-amber-50 via-yellow-50 to-amber-100/80 font-semibold text-amber-900 shadow-sm",
        size === "xs" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs",
        className
      )}
    >
      <Crown
        className={cn(
          "text-amber-600 fill-amber-400/40",
          size === "xs" ? "w-3 h-3" : "w-3.5 h-3.5"
        )}
      />
      {label}
    </span>
  );
}

export function GuestAvatar({
  name,
  vip,
  size = "md",
  className,
}: {
  name: string;
  vip?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizeClass =
    size === "sm"
      ? "h-8 w-8 text-xs rounded-xl"
      : size === "lg"
        ? "h-12 w-12 text-sm rounded-2xl"
        : "h-10 w-10 text-xs rounded-2xl";

  return (
    <div className={cn("relative shrink-0", className)}>
      <div
        className={cn(
          "flex items-center justify-center font-bold tracking-tight border shadow-sm select-none",
          sizeClass,
          vip
            ? "bg-gradient-to-br from-amber-100 via-yellow-50 to-amber-200/70 text-amber-900 border-amber-300/80"
            : "bg-gradient-to-br from-green-50 via-emerald-50 to-green-100/80 text-green-800 border-green-200/80"
        )}
      >
        {getInitials(name)}
      </div>
      {vip && (
        <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-white shadow-sm ring-2 ring-white">
          <Crown className="h-2.5 w-2.5 fill-white" />
        </span>
      )}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  sublabel,
  icon,
  tone = "green",
  progress,
}: {
  label: string;
  value: React.ReactNode;
  sublabel?: string;
  icon?: React.ReactNode;
  tone?: "green" | "amber" | "sky" | "slate";
  progress?: number;
}) {
  const toneClasses: Record<typeof tone, string> = {
    green: "bg-green-50 text-green-700 border-green-100",
    amber: "bg-amber-50 text-amber-700 border-amber-100",
    sky: "bg-sky-50 text-sky-700 border-sky-100",
    slate: "bg-slate-100 text-slate-700 border-slate-200",
  };

  const barColor: Record<typeof tone, string> = {
    green: "bg-green-600",
    amber: "bg-amber-500",
    sky: "bg-sky-500",
    slate: "bg-slate-500",
  };

  return (
    <div className="group rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all duration-200 hover:shadow-md hover:border-green-200/80">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 tracking-wide">
            {label}
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {value}
          </p>
          {sublabel && (
            <p className="mt-0.5 text-xs text-slate-500 truncate">{sublabel}</p>
          )}
        </div>
        {icon && (
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-105",
              toneClasses[tone]
            )}
          >
            {icon}
          </div>
        )}
      </div>
      {typeof progress === "number" && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-500",
              barColor[tone]
            )}
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      )}
    </div>
  );
}

export function EmptyStateCard({
  icon,
  title,
  description,
  action,
  tone = "green",
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  tone?: "green" | "amber" | "slate";
}) {
  const halo =
    tone === "amber"
      ? "from-amber-100/80 to-amber-50 text-amber-600 border-amber-200/70"
      : tone === "slate"
        ? "from-slate-100 to-slate-50 text-slate-600 border-slate-200"
        : "from-green-100/80 to-emerald-50 text-green-700 border-green-200/70";

  return (
    <div className="rounded-2xl border border-dashed border-slate-200 bg-gradient-to-b from-white to-slate-50/50 px-6 py-12 text-center">
      <div className="relative mx-auto mb-4 flex h-16 w-16 items-center justify-center">
        <div
          className={cn(
            "absolute inset-0 rounded-2xl rotate-6 opacity-50 bg-gradient-to-br border",
            halo
          )}
        />
        <div
          className={cn(
            "relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br border shadow-sm",
            halo
          )}
        >
          {icon ?? <Sparkles className="h-6 w-6" />}
        </div>
      </div>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500 leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function AttendanceLoadingState({
  label = "Loading…",
  cards = 3,
}: {
  label?: string;
  cards?: number;
}) {
  return (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200/80 px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-sm">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-green-600" />
        <span>{label}</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: cards }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-slate-200/70 bg-white p-5 space-y-3 animate-pulse"
          >
            <div className="flex items-center justify-between">
              <div className="h-4 w-24 rounded-full bg-slate-100" />
              <div className="h-5 w-16 rounded-full bg-slate-100" />
            </div>
            <div className="h-5 w-3/4 rounded-lg bg-slate-100" />
            <div className="h-3.5 w-1/2 rounded-lg bg-slate-100" />
            <div className="h-2 w-full rounded-full bg-slate-100 mt-4" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ConfirmActionDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  busy = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl border-slate-200 p-6">
        <DialogHeader className="space-y-2 text-left">
          <DialogTitle className="text-lg font-semibold text-slate-900">
            {title}
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-600 leading-relaxed">
            {description}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-4 gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            className="rounded-xl"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            className={cn(
              "rounded-xl",
              !destructive &&
                "bg-green-700 hover:bg-green-800 text-white shadow-sm"
            )}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? "Please wait…" : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
