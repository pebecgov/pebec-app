"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Calendar,
  CalendarPlus,
  Crown,
  MapPin,
  Plus,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

export default function CreateEventDialog({
  triggerLabel = "New attendance event",
  triggerClassName,
}: {
  triggerLabel?: string;
  triggerClassName?: string;
}) {
  const router = useRouter();
  const create = useMutation(api.attendanceEvents.create);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [venue, setVenue] = useState("");
  const [date, setDate] = useState("");
  const [vipEnabled, setVipEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setName("");
    setVenue("");
    setDate("");
    setVipEnabled(true);
  };

  const handleCreate = async () => {
    if (!name.trim() || !venue.trim() || !date) {
      toast.error("Name, venue, and date are required");
      return;
    }
    setSaving(true);
    try {
      const eventId = await create({
        name: name.trim(),
        venue: venue.trim(),
        date: new Date(date).getTime(),
        vipEnabled,
      });
      toast.success("Event created as draft");
      setOpen(false);
      reset();
      router.push(`/admin/attendance/${eventId}`);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to create event");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          className={cn(
            "rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm hover:shadow transition-all",
            triggerClassName
          )}
        >
          <Plus className="w-4 h-4 mr-2" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg rounded-2xl border-slate-200 p-0 overflow-hidden">
        <div className="bg-gradient-to-br from-green-50 via-emerald-50/60 to-white px-6 pt-6 pb-4 border-b border-green-100/80">
          <DialogHeader className="text-left space-y-2">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-green-600 to-green-700 text-white shadow-sm">
                <CalendarPlus className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-slate-900">
                  Create attendance event
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500 mt-0.5">
                  Starts as a draft so you can customize guest fields & staff first
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div className="space-y-1.5">
            <Label htmlFor="att-name" className="text-xs font-semibold text-slate-700">
              Event name
            </Label>
            <div className="relative">
              <Sparkles className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                id="att-name"
                className="pl-9 rounded-xl border-slate-200 focus-visible:ring-green-600"
                placeholder="e.g. PEBEC Stakeholders Summit 2026"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="att-venue" className="text-xs font-semibold text-slate-700">
              Venue
            </Label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                id="att-venue"
                className="pl-9 rounded-xl border-slate-200 focus-visible:ring-green-600"
                placeholder="e.g. Transcorp Hilton, Abuja"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="att-date" className="text-xs font-semibold text-slate-700">
              Date & time
            </Label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                id="att-date"
                type="datetime-local"
                className="pl-9 rounded-xl border-slate-200 focus-visible:ring-green-600"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>

          <div
            className={cn(
              "flex items-center justify-between rounded-2xl border px-4 py-3 transition-colors",
              vipEnabled
                ? "border-amber-200 bg-gradient-to-r from-amber-50/80 to-yellow-50/40"
                : "border-slate-200 bg-slate-50/50"
            )}
          >
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-xl border",
                  vipEnabled
                    ? "bg-amber-100 text-amber-700 border-amber-200"
                    : "bg-white text-slate-400 border-slate-200"
                )}
              >
                <Crown className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Enable VIP reception
                </p>
                <p className="text-xs text-slate-500">
                  VIP badges, priority filtering & stage spotlight
                </p>
              </div>
            </div>
            <Switch checked={vipEnabled} onCheckedChange={setVipEnabled} />
          </div>
        </div>

        <DialogFooter className="bg-slate-50/70 border-t border-slate-100 px-6 py-4 gap-2 sm:gap-2">
          <Button
            variant="outline"
            className="rounded-xl"
            onClick={() => setOpen(false)}
          >
            Cancel
          </Button>
          <Button
            className="rounded-xl bg-gradient-to-r from-green-700 to-green-600 hover:from-green-800 hover:to-green-700 text-white shadow-sm"
            onClick={handleCreate}
            disabled={saving}
          >
            {saving ? "Creating…" : "Create draft"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
