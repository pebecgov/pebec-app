"use client";

import { useEffect } from "react";
import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  countPendingEntries,
  requestPersistentStorage,
  resolveMonitorUserId,
  resumeAfterLogin,
  startSyncRunner,
  writeCachedProfile,
} from "@/lib/fieldMonitor";
import {
  useAuthSyncPause,
  useOnlineStatus,
  usePendingQueueCount,
} from "@/hooks/useFieldMonitorQueue";
import { SignInButton } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";

/**
 * Boots the offline sync runner, persistent storage request, beforeunload
 * guard, and auth-pause banner for the Field Monitor shell.
 *
 * Sync only flushes queue entries tagged with the current monitor's user id.
 * Entries from another account on this device stay locked until that account
 * signs in again (they are never submitted under a different session).
 *
 * When Convex is unreachable offline, ownership uses the cached profile id
 * from localStorage (written on the last successful online profile load).
 */
export default function FieldMonitorSyncProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const submitEntry = useMutation(api.fieldMonitor.submitEntry);
  const generateUploadUrl = useMutation(api.tickets.generateUploadUrl);
  const saveUploadedFile = useMutation(api.tickets.saveUploadedFile);
  const profile = useQuery(api.fieldMonitor.getMyProfile);
  const monitorUserId = resolveMonitorUserId(profile?._id);
  const { isSignedIn } = useAuth();
  const { paused, pendingCount, reason } = useAuthSyncPause();
  const pending = usePendingQueueCount(monitorUserId);
  const online = useOnlineStatus();

  useEffect(() => {
    if (!profile) return;
    writeCachedProfile({
      _id: profile._id,
      locationName: profile.locationName,
      locationState: profile.locationState,
    });
  }, [profile]);

  useEffect(() => {
    void requestPersistentStorage();
    const ownerId = resolveMonitorUserId(profile?._id);
    if (!ownerId) return;
    startSyncRunner({
      monitorUserId: ownerId,
      submitFn: (p) =>
        submitEntry({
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
  }, [submitEntry, generateUploadUrl, saveUploadedFile, profile?._id]);

  useEffect(() => {
    if (isSignedIn && paused) {
      resumeAfterLogin();
    }
  }, [isSignedIn, paused]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (pending > 0) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [pending]);

  useEffect(() => {
    void countPendingEntries(resolveMonitorUserId(profile?._id));
  }, [pending, profile?._id]);

  return (
    <>
      {paused && (
        <div className="border-b border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <div className="mx-auto flex max-w-3xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p>
              {reason || "Sign in again to sync pending entries."}{" "}
              <strong>{pendingCount || pending}</strong> entr
              {(pendingCount || pending) === 1 ? "y" : "ies"} kept safely on
              this device.
            </p>
            <SignInButton mode="modal">
              <Button type="button" className="h-10 bg-amber-700 hover:bg-amber-800">
                Sign in again
              </Button>
            </SignInButton>
          </div>
        </div>
      )}
      {!online && (
        <div className="border-b border-slate-300 bg-slate-100 px-4 py-2 text-center text-xs font-medium text-slate-700">
          You are offline — new captures will queue on this device until you
          reconnect.
        </div>
      )}
      {children}
    </>
  );
}

export function OnlineIndicator() {
  const online = useOnlineStatus();
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
        online
          ? "bg-green-100 text-green-800"
          : "bg-slate-200 text-slate-700"
      }`}
      title={online ? "Online" : "Offline"}
    >
      <span
        className={`h-2 w-2 rounded-full ${online ? "bg-green-600" : "bg-slate-500"}`}
      />
      {online ? "Online" : "Offline"}
    </span>
  );
}
