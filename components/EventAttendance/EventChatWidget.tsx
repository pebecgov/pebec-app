"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  MessageSquare,
  Send,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

export type EventChatScreen = "admin" | "checkIn" | "stage";
type DisplayChatScreen = EventChatScreen | "dg";

const SCREEN_META: Record<
  DisplayChatScreen,
  { label: string; badgeClass: string }
> = {
  dg: {
    label: "DG",
    badgeClass: "bg-purple-100 text-purple-900 border-purple-200",
  },
  admin: {
    label: "Admin",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
  checkIn: {
    label: "Check-in",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  stage: {
    label: "Stage",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-200",
  },
};

const QUICK_REPLIES = [
  "VIP arrived",
  "Heading to stage",
  "Hold announcement",
  "Copy that",
];

function playNotificationPing() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.19);
  } catch {
    // Ignore autoplay or unsupported audio context errors.
  }
}

export default function EventChatWidget({
  eventId,
  screen,
}: {
  eventId: Id<"attendanceEvents">;
  screen: EventChatScreen;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [muted, setMuted] = useState(false);

  const summary = useQuery(api.eventChat.getUnreadSummary, { eventId });
  const chatData = useQuery(
    api.eventChat.listMessages,
    open ? { eventId, limit: 100 } : "skip"
  );
  const sendMessage = useMutation(api.eventChat.sendMessage);
  const markRead = useMutation(api.eventChat.markRead);

  const lastSeenMessageIdRef = useRef<string | null>(null);
  const initializedRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const unreadCount = open ? 0 : summary?.unreadCount ?? 0;

  // Trigger toast + optional soft ping when a new message arrives while closed.
  useEffect(() => {
    if (!summary) return;
    const latest = summary.latestMessage;

    if (!initializedRef.current) {
      initializedRef.current = true;
      lastSeenMessageIdRef.current = latest?._id ?? null;
      return;
    }

    if (!latest || latest._id === lastSeenMessageIdRef.current) return;
    lastSeenMessageIdRef.current = latest._id;

    if (latest.isMine) return;

    if (!open) {
      if (!muted) {
        playNotificationPing();
      }
      const meta = SCREEN_META[latest.senderScreen] ?? SCREEN_META.admin;
      const preview =
        latest.body.length > 90
          ? `${latest.body.slice(0, 90)}…`
          : latest.body;
      toast.custom(
        (t) => (
          <div className="w-[340px] max-w-[92vw] rounded-2xl border border-green-200 bg-white p-3.5 shadow-lg shadow-green-900/10 flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-green-700 text-white flex items-center justify-center shrink-0 mt-0.5">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-bold text-slate-900 truncate">
                  {latest.senderName}
                </span>
                <span
                  className={cn(
                    "text-[10px] font-semibold px-1.5 py-0.5 rounded-full border leading-none",
                    meta.badgeClass
                  )}
                >
                  {meta.label}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-snug">
                {preview}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  toast.dismiss(t);
                  setOpen(true);
                }}
                className="rounded-lg bg-green-700 hover:bg-green-800 text-white px-2.5 py-1.5 text-xs font-semibold transition-colors"
              >
                Open
              </button>
              <button
                type="button"
                onClick={() => toast.dismiss(t)}
                aria-label="Dismiss notification"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ),
        { duration: 6000 }
      );
    }
  }, [summary, open, muted]);

  // Mark as read whenever chat is open and messages update.
  useEffect(() => {
    if (!open) return;
    void markRead({ eventId }).catch(() => {});
  }, [open, eventId, markRead, chatData?.messages.length]);

  // Auto-scroll to bottom when opening or receiving messages.
  useEffect(() => {
    if (!open) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [open, chatData?.messages.length]);

  // Focus input when opening on desktop.
  useEffect(() => {
    if (open && window.innerWidth >= 640) {
      setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [open]);

  const handleSend = useCallback(
    async (text?: string) => {
      const body = (text ?? draft).trim();
      if (!body || sending) return;
      setSending(true);
      try {
        await sendMessage({
          eventId,
          body,
          senderScreen: screen,
        });
        if (!text) {
          setDraft("");
          if (inputRef.current) {
            inputRef.current.style.height = "auto";
          }
        }
      } catch (e: unknown) {
        const msg =
          e instanceof Error ? e.message : "Failed to send message";
        toast.error(msg);
      } finally {
        setSending(false);
      }
    },
    [draft, sending, sendMessage, eventId, screen]
  );

  return (
    <>
      {/* Mobile backdrop when open */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-[1px] sm:hidden"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Floating Chat Panel (Desktop) / Bottom Sheet (Mobile) */}
      {open && (
        <div
          role="dialog"
          aria-label="Event team chat"
          className={cn(
            "fixed z-50 flex flex-col bg-white shadow-2xl border border-slate-200 overflow-hidden",
            "inset-x-0 bottom-0 h-[78dvh] rounded-t-3xl",
            "sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[24rem] sm:h-[520px] sm:max-h-[80vh] sm:rounded-2xl"
          )}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-green-700 to-emerald-600 text-white shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight truncate">
                  Event Team Chat
                </p>
                <p className="text-[11px] text-emerald-100 leading-tight truncate">
                  Admin · Check-in · Stage
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                title={muted ? "Unmute alerts" : "Mute alerts"}
                className="p-1.5 rounded-lg text-white/85 hover:text-white hover:bg-white/15 transition-colors"
              >
                {muted ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Close chat"
                className="p-1.5 rounded-lg text-white/85 hover:text-white hover:bg-white/15 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 bg-slate-50/70">
            {chatData === undefined ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Loading messages…
              </div>
            ) : chatData.messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 text-slate-500">
                <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mb-2">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <p className="text-sm font-medium text-slate-700">
                  No messages yet
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Send a message here to coordinate live between Check-in,
                  Stage, and Admin.
                </p>
              </div>
            ) : (
              chatData.messages.map((msg) => {
                const isMine = msg.senderId === chatData.currentUserId;
                const meta = SCREEN_META[msg.senderScreen] ?? SCREEN_META.admin;
                return (
                  <div
                    key={msg._id}
                    className={cn(
                      "flex flex-col max-w-[85%]",
                      isMine ? "ml-auto items-end" : "mr-auto items-start"
                    )}
                  >
                    <div
                      className={cn(
                        "flex items-center gap-1.5 mb-1 px-1",
                        isMine && "flex-row-reverse"
                      )}
                    >
                      <span className="text-[11px] font-semibold text-slate-700">
                        {isMine ? "You" : msg.senderName}
                      </span>
                      <span
                        className={cn(
                          "text-[10px] font-semibold px-1.5 py-0.5 rounded-full border leading-none",
                          meta.badgeClass
                        )}
                      >
                        {meta.label}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {format(new Date(msg.createdAt), "h:mm a")}
                      </span>
                    </div>
                    <div
                      className={cn(
                        "rounded-2xl px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-xs",
                        isMine
                          ? "bg-green-700 text-white rounded-tr-sm"
                          : "bg-white text-slate-800 border border-slate-200/80 rounded-tl-sm"
                      )}
                    >
                      {msg.body}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick-tap chips */}
          <div className="px-3 pt-2 pb-1.5 bg-white border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto shrink-0">
            {QUICK_REPLIES.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={sending}
                onClick={() => void handleSend(chip)}
                className="shrink-0 rounded-full border border-slate-200 bg-slate-50 hover:bg-green-50 hover:border-green-300 hover:text-green-800 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Input bar (WhatsApp-style auto-growing textarea) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="flex items-end gap-2 px-3 py-2.5 bg-white border-t border-slate-100 shrink-0"
          >
            <textarea
              ref={inputRef}
              rows={1}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && window.innerWidth >= 640) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Message event team…"
              maxLength={1000}
              disabled={sending}
              className="flex-1 resize-none overflow-y-auto min-h-[40px] max-h-[120px] rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm leading-snug text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-green-600 focus:border-transparent disabled:opacity-50"
            />
            <Button
              type="submit"
              size="icon"
              disabled={sending || !draft.trim()}
              className="h-10 w-10 rounded-full bg-green-700 hover:bg-green-800 text-white shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </Button>
          </form>
        </div>
      )}

      {/* Floating Toggle Button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40",
            "inline-flex items-center gap-2 rounded-full px-4 py-3",
            "bg-green-700 hover:bg-green-800 active:scale-[0.98] text-white",
            "shadow-lg shadow-green-900/20 border border-green-600/40",
            "transition-all focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2"
          )}
          aria-label={
            unreadCount > 0
              ? `Open event team chat (${unreadCount} unread)`
              : "Open event team chat"
          }
        >
          <span className="relative flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-85" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-400" />
              </span>
            )}
          </span>
          <span className="text-sm font-semibold">Team Chat</span>
          {unreadCount > 0 && (
            <span className="ml-0.5 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-amber-400 text-slate-950 text-xs font-bold">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      )}
    </>
  );
}
