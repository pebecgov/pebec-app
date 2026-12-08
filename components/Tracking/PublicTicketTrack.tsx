"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import Image from "next/image";
import Link from "next/link";

const STATUS_STEPS = ["open", "in_progress", "resolved", "closed"] as const;

function statusIndex(status: string): number {
  const idx = STATUS_STEPS.indexOf(status as (typeof STATUS_STEPS)[number]);
  return idx >= 0 ? idx : 0;
}

function formatDate(ms: number): string {
  try {
    return new Date(ms).toLocaleString("en-NG", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return "—";
  }
}

export default function PublicTicketTrack({ token }: { token: string }) {
  const registerView = useMutation(api.tracking.registerTokenView);
  const addComment = useMutation(api.tracking.addCommentByToken);
  const ticket = useQuery(api.tracking.getByToken, { token });

  const [viewReady, setViewReady] = useState(false);
  const [viewError, setViewError] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await registerView({ token });
        if (!cancelled) {
          setViewReady(true);
          setViewError(null);
        }
      } catch (err) {
        if (!cancelled) {
          const message =
            err instanceof Error ? err.message : "Unable to open tracking link";
          setViewError(message);
          setViewReady(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, registerView]);

  const step = useMemo(
    () => (ticket ? statusIndex(ticket.status) : 0),
    [ticket],
  );

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reply.trim() || sending) return;
    setSending(true);
    try {
      await addComment({ token, content: reply });
      setReply("");
      toast.success("Your reply was sent");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to send reply";
      toast.error(message);
    } finally {
      setSending(false);
    }
  };

  if (viewError) {
    return (
      <TrackShell>
        <p className="text-center text-gray-700">
          This tracking link is invalid or temporarily unavailable. Please try
          again later or use the link from your email.
        </p>
      </TrackShell>
    );
  }

  if (!viewReady || ticket === undefined) {
    return (
      <TrackShell>
        <p className="text-center text-gray-600">Loading your report…</p>
      </TrackShell>
    );
  }

  if (ticket === null) {
    return (
      <TrackShell>
        <p className="text-center text-gray-700">
          This tracking link is invalid or no longer available.
        </p>
      </TrackShell>
    );
  }

  const needsInfoHint = ticket.comments.some(
    (c) => c.authorRole === "mda" || c.authorRole === "admin" || c.authorRole === "staff",
  );

  return (
    <TrackShell>
      <div className="space-y-6">
        <div>
          <p className="text-sm text-gray-500">Report status</p>
          <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">
            {ticket.title}
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            {ticket.ticketNumber} · {ticket.mdaName}
          </p>
        </div>

        {/* Status timeline */}
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STATUS_STEPS.map((s, i) => {
            const active = i <= step;
            const current = i === step;
            return (
              <li
                key={s}
                className={`rounded-md border px-2 py-3 text-center text-xs font-medium sm:text-sm ${
                  current
                    ? "border-green-600 bg-green-50 text-green-800"
                    : active
                      ? "border-green-200 bg-green-50/50 text-green-700"
                      : "border-gray-200 bg-white text-gray-400"
                }`}
              >
                {s.replace("_", " ")}
              </li>
            );
          })}
        </ol>

        {ticket.resolutionNote && (
          <div className="rounded-md border border-green-200 bg-green-50 p-4">
            <h2 className="font-semibold text-green-900">Resolution note</h2>
            <p className="mt-1 whitespace-pre-wrap text-sm text-green-900">
              {ticket.resolutionNote}
            </p>
          </div>
        )}

        <div>
          <h2 className="text-lg font-semibold text-gray-900">Conversation</h2>
          {needsInfoHint && (
            <p className="mt-1 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              An agency or PEBEC officer may have asked for more information.
              You can reply below without signing in.
            </p>
          )}
          <ul className="mt-3 space-y-3">
            {ticket.comments.length === 0 ? (
              <li className="text-sm text-gray-500">
                No messages yet. You will see updates here when the agency
                responds.
              </li>
            ) : (
              ticket.comments.map((c, idx) => (
                <li
                  key={`${c.createdAt}-${idx}`}
                  className={`rounded-lg border p-3 ${
                    c.authorRole === "citizen"
                      ? "border-blue-100 bg-blue-50"
                      : "border-gray-200 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
                    <span className="font-semibold text-gray-800">
                      {c.authorLabel}
                    </span>
                    <span>{formatDate(c.createdAt)}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-gray-800">
                    {c.content}
                  </p>
                  {c.fileUrls.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {c.fileUrls.map((url) => (
                        <li key={url}>
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-blue-700 underline"
                          >
                            Attachment
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))
            )}
          </ul>
        </div>

        {ticket.status !== "closed" && (
          <form onSubmit={handleReply} className="space-y-3 border-t pt-4">
            <label
              htmlFor="track-reply"
              className="block text-sm font-semibold text-gray-800"
            >
              Your reply
            </label>
            <Textarea
              id="track-reply"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              rows={4}
              className="min-h-[120px] text-base"
              placeholder="Answer an information request or add details…"
              maxLength={4000}
            />
            <Button
              type="submit"
              disabled={sending || !reply.trim()}
              className="h-12 w-full bg-green-600 text-base hover:bg-green-700 sm:w-auto"
            >
              {sending ? "Sending…" : "Send reply"}
            </Button>
          </form>
        )}

        <p className="text-xs text-gray-500">
          Submitted {formatDate(ticket.createdAt)}. Keep this link private —
          anyone with it can view this report.
        </p>
      </div>
    </TrackShell>
  );
}

function TrackShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50 px-4 py-6 sm:px-6">
      <div className="mx-auto w-full max-w-lg">
        <div className="mb-6 flex items-center justify-center">
          <Link href="/">
            <Image
              src="/images/logo/logo_pebec1.PNG"
              alt="PEBEC"
              width={120}
              height={48}
              className="h-10 w-auto"
              priority
            />
          </Link>
        </div>
        <div className="rounded-lg bg-white p-4 shadow-sm sm:p-6">{children}</div>
      </div>
    </div>
  );
}
