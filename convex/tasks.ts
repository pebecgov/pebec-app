// 🚨 This project contains licensed components. Unauthorized use outside this project is prohibited and may result in legal action.
//@ts-nocheck

import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import { getCurrentUserOrThrow, getCurrentUser } from "./users";
import { Id } from "./_generated/dataModel";
import {
    AUTHORIZED_TASK_ADMIN_EMAILS,
    canManageAllTasks,
    isAuthorizedTaskAdmin,
} from "../lib/authorizedTaskAdmins";
import { formatWorkstream } from "../lib/formatters";
import { auditDisplayName, logAuditEvent } from "./utils/auditLog";

const completionDocumentValidator = v.object({
    storageId: v.id("_storage"),
    fileName: v.string(),
    uploadedBy: v.optional(v.id("users")),
    uploadedByName: v.optional(v.string())
});

type CompletionDocument = {
    storageId: Id<"_storage">;
    fileName: string;
    uploadedBy?: Id<"users">;
    uploadedByName?: string;
};

function staffDisplayName(user: { firstName?: string; lastName?: string; email?: string }) {
    return `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email || "Staff";
}

function getTaskCompletionDocuments(task: {
    completionDocuments?: CompletionDocument[];
    completionDocumentId?: Id<"_storage">;
    completionDocumentName?: string;
}): CompletionDocument[] {
    if (task.completionDocuments) {
        return task.completionDocuments;
    }
    if (task.completionDocumentId && task.completionDocumentName) {
        return [{ storageId: task.completionDocumentId, fileName: task.completionDocumentName }];
    }
    return [];
}

function isOwnCompletionDocument(
    doc: CompletionDocument,
    userId: Id<"users">,
    fallbackOwnerId?: Id<"users">
) {
    if (doc.uploadedBy) {
        return String(doc.uploadedBy) === String(userId);
    }
    if (fallbackOwnerId) {
        return String(fallbackOwnerId) === String(userId);
    }
    return false;
}

function stampCompletionDocument(
    doc: { storageId: Id<"_storage">; fileName: string },
    user: { _id: Id<"users">; firstName?: string; lastName?: string; email?: string }
): CompletionDocument {
    return {
        storageId: doc.storageId,
        fileName: doc.fileName,
        uploadedBy: user._id,
        uploadedByName: staffDisplayName(user)
    };
}

function mergeCompletionDocuments(args: {
    existing: CompletionDocument[];
    incoming: CompletionDocument[];
    user: { _id: Id<"users">; firstName?: string; lastName?: string; email?: string };
    fallbackOwnerId?: Id<"users">;
}): CompletionDocument[] {
    const { existing, incoming, user, fallbackOwnerId } = args;
    const existingById = new Map(existing.map((doc) => [String(doc.storageId), doc]));
    const placedOtherIds = new Set<string>();
    const merged: CompletionDocument[] = [];

    for (const item of incoming) {
        const existingDoc = existingById.get(String(item.storageId));
        if (existingDoc) {
            merged.push(existingDoc);
            if (!isOwnCompletionDocument(existingDoc, user._id, fallbackOwnerId)) {
                placedOtherIds.add(String(existingDoc.storageId));
            }
            continue;
        }
        merged.push(stampCompletionDocument(item, user));
    }

    for (const doc of existing) {
        if (isOwnCompletionDocument(doc, user._id, fallbackOwnerId)) continue;
        if (placedOtherIds.has(String(doc.storageId))) continue;
        merged.push(doc);
    }

    return merged;
}

function completionDocumentsPatch(docs: CompletionDocument[]) {
    return {
        completionDocuments: docs,
        completionDocumentId: docs[0]?.storageId,
        completionDocumentName: docs[0]?.fileName
    };
}

function assertTaskDocumentsEditable(task: {
    status?: string;
    completionRequestStatus?: string;
}) {
    if (task.status === "done" || task.completionRequestStatus === "approved") {
        throw new Error("Documents cannot be changed after this task is completed");
    }
}

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function canUploadScannedLetters(user: { role?: string }): boolean {
    return user.role === "staff" || user.role === "admin";
}

const RECEPTIONIST_STREAM = "receptionist";

function isReceptionistStaff(user: { role?: string; staffStream?: string }): boolean {
    return user.role === "staff" && user.staffStream === RECEPTIONIST_STREAM;
}

async function canStaffAccessReceptionDocument(
    ctx: any,
    user: { _id: Id<"users">; role?: string; staffStream?: string },
    doc: { uploadedBy: Id<"users"> }
): Promise<boolean> {
    if (user.role === "admin" || isAuthorizedTaskAdmin(user)) {
        return true;
    }
    if (!canUploadScannedLetters(user)) {
        return false;
    }
    if (isReceptionistStaff(user)) {
        const uploader = await ctx.db.get(doc.uploadedBy);
        return uploader?.staffStream === RECEPTIONIST_STREAM;
    }
    return doc.uploadedBy === user._id;
}

async function listAccessibleReceptionDocumentsForUser(
    ctx: any,
    user: { _id: Id<"users">; role?: string; staffStream?: string }
) {
    if (user.role === "admin" || isAuthorizedTaskAdmin(user)) {
        return await ctx.db.query("reception_admin_documents").order("desc").collect();
    }
    if (isReceptionistStaff(user)) {
        const receptionistUsers = await ctx.db
            .query("users")
            .filter((q: any) => q.eq(q.field("staffStream"), RECEPTIONIST_STREAM))
            .collect();
        const allRows: any[] = [];
        for (const receptionistUser of receptionistUsers) {
            const docs = await ctx.db
                .query("reception_admin_documents")
                .withIndex("byUploadedBy", (q: any) => q.eq("uploadedBy", receptionistUser._id))
                .collect();
            allRows.push(...docs);
        }
        allRows.sort((a, b) => b.createdAt - a.createdAt);
        return allRows;
    }
    const ownRows = await ctx.db
        .query("reception_admin_documents")
        .withIndex("byUploadedBy", (q: any) => q.eq("uploadedBy", user._id))
        .collect();
    ownRows.sort((a, b) => b.createdAt - a.createdAt);
    return ownRows;
}

async function userHasJointAssignment(
    ctx: any,
    taskId: Id<"tasks">,
    userId: Id<"users">
): Promise<boolean> {
    const row = await ctx.db
        .query("task_assignments")
        .withIndex("byTaskId", (q: any) => q.eq("taskId", taskId))
        .filter((q: any) => q.eq(q.field("userId"), userId))
        .first();
    return !!row;
}

/** Staff access: direct assignee, whole-stream task, or joint assignment row. */
async function isUserTaskParticipant(
    ctx: any,
    task: { _id: Id<"tasks">; assignedTo?: Id<"users">; assignedStream?: string },
    user: { _id: Id<"users">; staffStream?: string }
): Promise<boolean> {
    if (task.assignedTo === user._id) return true;
    if (task.assignedStream && user.staffStream && task.assignedStream === user.staffStream) {
        return true;
    }
    return userHasJointAssignment(ctx, task._id, user._id);
}

async function getTaskConsensusParticipantIds(
    ctx: any,
    task: { _id: Id<"tasks">; assignedTo?: Id<"users"> }
): Promise<Id<"users">[]> {
    const links = await ctx.db
        .query("task_assignments")
        .withIndex("byTaskId", (q: any) => q.eq("taskId", task._id))
        .collect();

    const ids = new Set<Id<"users">>();
    for (const link of links) {
        ids.add(link.userId);
    }

    if (ids.size === 0 && task.assignedTo) {
        ids.add(task.assignedTo);
    }

    return [...ids];
}

async function upsertCompletionVote(
    ctx: any,
    taskId: Id<"tasks">,
    userId: Id<"users">,
    vote: "approved" | "rejected",
    comment?: string
) {
    const existing = await ctx.db
        .query("task_completion_votes")
        .withIndex("byTaskAndUser", (q: any) => q.eq("taskId", taskId).eq("userId", userId))
        .first();

    if (existing) {
        await ctx.db.patch(existing._id, {
            vote,
            comment: comment?.trim() || undefined,
            actedAt: Date.now()
        });
        return;
    }

    await ctx.db.insert("task_completion_votes", {
        taskId,
        userId,
        vote,
        comment: comment?.trim() || undefined,
        actedAt: Date.now()
    });
}

async function clearTaskCompletionVotes(ctx: any, taskId: Id<"tasks">) {
    const votes = await ctx.db
        .query("task_completion_votes")
        .withIndex("byTaskId", (q: any) => q.eq("taskId", taskId))
        .collect();

    for (const vote of votes) {
        await ctx.db.delete(vote._id);
    }
}

type TaskParticipantInput =
    | { type: "workstream"; id: string }
    | { type: "staff"; userId: Id<"users"> };

const taskParticipantsArg = v.array(
    v.union(
        v.object({ type: v.literal("workstream"), id: v.string() }),
        v.object({ type: v.literal("staff"), userId: v.id("users") })
    )
);

async function resolveParticipantsToUserIds(
    ctx: any,
    participants: TaskParticipantInput[]
): Promise<Id<"users">[]> {
    const userIdSet = new Set<Id<"users">>();
    for (const p of participants) {
        if (p.type === "staff") {
            const u = await ctx.db.get(p.userId);
            if (!u) {
                throw new Error("Selected staff user not found");
            }
            userIdSet.add(p.userId);
        } else {
            const ids = await expandWorkstreamToUserIds(ctx, p.id);
            for (const id of ids) {
                userIdSet.add(id);
            }
        }
    }
    return [...userIdSet];
}

async function buildAssignedToNameFromUserIds(ctx: any, userIds: Id<"users">[]): Promise<string | undefined> {
    if (userIds.length === 0) {
        return undefined;
    }

    const nameParts: string[] = [];
    for (const uid of userIds) {
        const u = await ctx.db.get(uid);
        if (u) {
            nameParts.push(`${u.firstName || ""} ${u.lastName || ""}`.trim() || u.email || String(uid));
        }
    }
    nameParts.sort((a, b) => a.localeCompare(b));

    let assignedToName = nameParts.join(", ");
    if (assignedToName.length > 500) {
        assignedToName = `${assignedToName.slice(0, 497)}...`;
    }
    return assignedToName;
}

async function getCurrentTaskAssigneeIds(ctx: any, task: { _id: Id<"tasks">; assignedTo?: Id<"users">; assignedStream?: string }): Promise<Set<string>> {
    const ids = new Set<string>();
    const links = await ctx.db
        .query("task_assignments")
        .withIndex("byTaskId", (q: any) => q.eq("taskId", task._id))
        .collect();

    for (const link of links) {
        ids.add(String(link.userId));
    }

    if (links.length === 0) {
        if (task.assignedTo) {
            ids.add(String(task.assignedTo));
        }
        if (task.assignedStream) {
            const streamIds = await expandWorkstreamToUserIds(ctx, task.assignedStream);
            for (const id of streamIds) {
                ids.add(String(id));
            }
        }
    }

    return ids;
}

async function replaceTaskAssignments(ctx: any, taskId: Id<"tasks">, userIds: Id<"users">[]) {
    const links = await ctx.db
        .query("task_assignments")
        .withIndex("byTaskId", (q: any) => q.eq("taskId", taskId))
        .collect();

    for (const link of links) {
        await ctx.db.delete(link._id);
    }

    for (const uid of userIds) {
        await ctx.db.insert("task_assignments", {
            taskId,
            userId: uid
        });
    }
}

async function expandWorkstreamToUserIds(ctx: any, stream: string): Promise<Id<"users">[]> {
    const s = stream.trim();
    if (!s) return [];
    if (s === "admin") {
        return (await ctx.db.query("users").withIndex("byRole", (q: any) => q.eq("role", "admin")).collect()).map(
            (u: { _id: Id<"users"> }) => u._id
        );
    }
    return (
        await ctx.db
            .query("users")
            .withIndex("byRole", (q: any) => q.eq("role", "staff"))
            .filter((q: any) => q.eq(q.field("staffStream"), s))
            .collect()
    ).map((u: { _id: Id<"users"> }) => u._id);
}

export const getTasksByStatus = query({
    args: {
        status: v.union(v.literal("to_do"), v.literal("in_progress"), v.literal("done"), v.literal("assigned"))
    },
    handler: async (ctx, { status }) => {
        return await ctx.db.query("tasks").withIndex("byStatus", q => q.eq("status", status)).order("desc").collect();
    }
});

export const getAllTasks = query({
    handler: async ctx => {
        const tasks = await ctx.db.query("tasks").order("desc").collect();
        const assignmentLinks = await ctx.db.query("task_assignments").collect();
        const assigneeIdsByTaskId = new Map<string, Id<"users">[]>();

        for (const link of assignmentLinks) {
            const key = String(link.taskId);
            const existing = assigneeIdsByTaskId.get(key) ?? [];
            existing.push(link.userId);
            assigneeIdsByTaskId.set(key, existing);
        }

        return tasks.map((task) => {
            const fromLinks = assigneeIdsByTaskId.get(String(task._id)) ?? [];
            const assigneeUserIds =
                fromLinks.length > 0
                    ? fromLinks
                    : task.assignedTo
                      ? [task.assignedTo]
                      : [];

            return {
                ...task,
                assigneeUserIds
            };
        });
    }
});

// Get tasks assigned to the current user (for staff)
export const getMyTasks = query({
    handler: async (ctx) => {
        const user = await getCurrentUserOrThrow(ctx);

        // Get tasks assigned specifically to this user
        const individualTasks = await ctx.db
            .query("tasks")
            .withIndex("byAssignedTo", q => q.eq("assignedTo", user._id))
            .collect();

        // Get tasks assigned to the user's workstream
        let streamTasks: any[] = [];
        if (user.staffStream) {
            streamTasks = await ctx.db
                .query("tasks")
                .withIndex("byAssignedStream", q => q.eq("assignedStream", user.staffStream))
                .collect();
        }

        // Joint assignments (same task shared by multiple users)
        const jointLinks = await ctx.db
            .query("task_assignments")
            .withIndex("byUserId", (q) => q.eq("userId", user._id))
            .collect();
        const jointTasks: any[] = [];
        for (const link of jointLinks) {
            const t = await ctx.db.get(link.taskId);
            if (t) jointTasks.push(t);
        }

        // Combine and sort by creation time descending
        const allMyTasks = [...individualTasks, ...streamTasks, ...jointTasks];

        // Remove duplicates if any (a task shouldn't be assigned both ways normally, but safety first)
        const uniqueTasks = Array.from(new Map(allMyTasks.map(t => [t._id, t])).values());

        const sortedTasks = uniqueTasks.sort((a, b) => b.createdAt - a.createdAt);
        const enriched = [];

        for (const task of sortedTasks) {
            const participantIds = await getTaskConsensusParticipantIds(ctx, task);
            const votes = await ctx.db
                .query("task_completion_votes")
                .withIndex("byTaskId", (q: any) => q.eq("taskId", task._id))
                .collect();
            const approvedVotes = votes.filter((v: any) => v.vote === "approved");
            const hasCurrentUserApproved = approvedVotes.some((v: any) => v.userId === user._id);
            const requester = task.completionRequestedBy ? await ctx.db.get(task.completionRequestedBy) : null;
            const completionRequestedByName =
                requester
                    ? `${requester.firstName || ""} ${requester.lastName || ""}`.trim() || requester.email || "Staff"
                    : undefined;
            enriched.push({
                ...task,
                consensusTotalParticipants: participantIds.length,
                consensusApprovedCount: approvedVotes.length,
                consensusHasCurrentUserApproved: hasCurrentUserApproved,
                completionRequestedByName
            });
        }

        return enriched;
    }
});

// Get tasks created by the current user (for admins)
export const getTasksICreated = query({
    handler: async (ctx) => {
        const user = await getCurrentUserOrThrow(ctx);
        if (!canManageAllTasks(user)) {
            throw new Error("Only Task Management admins can view tasks they created");
        }
        return await ctx.db
            .query("tasks")
            .withIndex("byCreatedBy", q => q.eq("createdBy", user._id))
            .order("desc")
            .collect();
    }
});

export const getUsersByRole = query({
    args: {
        role: v.union(
            v.literal("user"),
            v.literal("admin"),
            v.literal("mda"),
            v.literal("staff"),
            v.literal("sub_national"),
            v.literal("federal"),
            v.literal("saber_agent"),
            v.literal("deputies"),
            v.literal("magistrates"),
            v.literal("state_governor"),
            v.literal("president"),
            v.literal("vice_president"),
            v.literal("world_bank"),
            v.literal("ngf"),
            v.literal("dmo"),
      v.literal("field_monitor")
        )
    },
    handler: async (ctx, { role }) => {
        return await ctx.db.query("users").withIndex("byRole", q => q.eq("role", role)).collect();
    }
});

type TaskAssignmentSlot = {
    assignedStream?: string;
    assignedTo?: Id<"users">;
    assignedToName?: string;
};

async function resolveAssignmentDocuments(
    ctx: any,
    user: { role?: string; email?: string; firstName?: string; lastName?: string; _id: Id<"users"> },
    args: {
        receptionInboxId?: Id<"reception_admin_documents">;
        assignmentDocumentId?: Id<"_storage">;
        assignmentDocumentName?: string;
    }
): Promise<{
    assignmentDocumentId?: Id<"_storage">;
    assignmentDocumentName?: string;
    sourceReceptionDocumentId?: Id<"reception_admin_documents">;
    receptionInboxId?: Id<"reception_admin_documents">;
}> {
    let assignmentDocumentId: Id<"_storage"> | undefined;
    let assignmentDocumentName: string | undefined;
    let sourceReceptionDocumentId: Id<"reception_admin_documents"> | undefined;

    if (args.receptionInboxId) {
        if (!isAuthorizedTaskAdmin(user)) {
            throw new Error("Only the designated admin can assign tasks from the reception inbox");
        }
        const inbox = await ctx.db.get(args.receptionInboxId);
        if (
            !inbox ||
            inbox.status === "stashed" ||
            inbox.status === "file" ||
            inbox.status === "linked" ||
            (inbox.status !== "pending" && inbox.status !== "acknowledged")
        ) {
            throw new Error("Reception document not found or cannot be assigned");
        }
        assignmentDocumentId = inbox.storageId;
        assignmentDocumentName = inbox.fileName;
        sourceReceptionDocumentId = inbox._id;
    } else if (args.assignmentDocumentId && args.assignmentDocumentName) {
        assignmentDocumentId = args.assignmentDocumentId;
        assignmentDocumentName = args.assignmentDocumentName;
    }

    return {
        assignmentDocumentId,
        assignmentDocumentName,
        sourceReceptionDocumentId,
        receptionInboxId: args.receptionInboxId
    };
}

function dedupeAssignmentSlots(slots: TaskAssignmentSlot[]): TaskAssignmentSlot[] {
    const seen = new Set<string>();
    const out: TaskAssignmentSlot[] = [];
    for (const s of slots) {
        const stream = (s.assignedStream ?? "").trim();
        const uid = s.assignedTo ? String(s.assignedTo) : "";
        const key = `${stream}\0${uid}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(s);
    }
    return out;
}

/** Inserts one task row and sends notifications for that assignment target. Does not patch reception inbox. */
async function insertTaskForAssignment(
    ctx: any,
    user: { role?: string; email?: string; firstName?: string; lastName?: string; _id: Id<"users"> },
    common: {
        customTaskId?: string;
        title: string;
        description?: string;
        dueDate?: number;
        assignmentDocumentId?: Id<"_storage">;
        assignmentDocumentName?: string;
        sourceReceptionDocumentId?: Id<"reception_admin_documents">;
    },
    slot: TaskAssignmentSlot
): Promise<Id<"tasks">> {
    let assignedRole = "staff";
    if (slot.assignedTo) {
        const assignedUser = await ctx.db.get(slot.assignedTo);
        if (!assignedUser) {
            throw new Error("Assigned user not found");
        }
        assignedRole = assignedUser.role || "staff";
    }

    const taskId = await ctx.db.insert("tasks", {
        customTaskId: common.customTaskId,
        title: common.title,
        description: common.description,
        status: "assigned",
        assignedTo: slot.assignedTo,
        assignedToName: slot.assignedToName,
        assignedStream: slot.assignedStream,
        assignedRole,
        progress: 0,
        comments: 0,
        attachments: common.assignmentDocumentId ? 1 : 0,
        dueDate: common.dueDate ?? undefined,
        createdBy: user._id,
        createdByName: `${user.firstName || ""} ${user.lastName || ""}`.trim() || "Admin",
        assignmentDocumentId: common.assignmentDocumentId,
        assignmentDocumentName: common.assignmentDocumentName,
        sourceReceptionDocumentId: common.sourceReceptionDocumentId,
        createdAt: Date.now()
    });

    if (slot.assignedTo) {
        await ctx.db.insert("notifications", {
            userId: slot.assignedTo,
            taskId,
            message: `You have been assigned a new task: "${common.title}"`,
            isRead: false,
            createdAt: Date.now(),
            type: "task_assignment"
        });

        const assignedUser = await ctx.db.get(slot.assignedTo);
        if (assignedUser?.email) {
            await ctx.scheduler.runAfter(0, internal.sendEmail.sendEmailInternal, {
                to: assignedUser.email,
                subject: `The DG Has Assigned You a Task: ${common.title}`,
                html: `
                        <div style="font-family: sans-serif; padding: 20px;">
                            <h2 style="color: #059669;">New Task Assigned</h2>
                            <p>Hello ${assignedUser.firstName || "Staff"},</p>
                            <p>You have been assigned a new task: <strong>"${common.title}"</strong></p>
                            ${common.dueDate ? `<p><strong>Due Date:</strong> ${new Date(common.dueDate).toLocaleDateString()}</p>` : ""}
                            ${common.description ? `<p><strong>Description:</strong> ${common.description}</p>` : ""}
                            <p style="margin-top: 20px;">Please log in to the portal to view the details and start working on it.</p>
                            <div style="margin-top: 20px;">
                                <a href="https://www.pebec.gov.ng/staff/tasks" style="background-color: #059669; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold;">View Task</a>
                            </div>
                        </div>
                    `
            });
        }
    } else if (slot.assignedStream) {
        const streamUsers = await ctx.db
            .query("users")
            .withIndex("byRole", q => q.eq("role", "staff"))
            .filter(q => q.eq(q.field("staffStream"), slot.assignedStream))
            .collect();

        for (const streamUser of streamUsers) {
            await ctx.db.insert("notifications", {
                userId: streamUser._id,
                taskId,
                message: `New task for your workstream (${slot.assignedStream}): "${common.title}"`,
                isRead: false,
                createdAt: Date.now(),
                type: "task_assignment"
            });

            if (streamUser.email) {
                await ctx.scheduler.runAfter(0, internal.sendEmail.sendEmailInternal, {
                    to: streamUser.email,
                    subject: `New Task for ${slot.assignedStream} Stream: ${common.title}`,
                    html: `
                            <div style="font-family: sans-serif; padding: 20px;">
                                <h2 style="color: #059669;">New Workstream Task</h2>
                                <p>Hello ${streamUser.firstName || "Staff"},</p>
                                <p>A new task has been assigned to your workstream (<strong>${slot.assignedStream}</strong>): <strong>"${common.title}"</strong></p>
                                ${common.dueDate ? `<p><strong>Due Date:</strong> ${new Date(common.dueDate).toLocaleDateString()}</p>` : ""}
                                <p style="margin-top: 20px;">Please log in to the portal to view the details.</p>
                                <div style="margin-top: 20px;">
                                    <a href="https://www.pebec.gov.ng/staff/tasks" style="background-color: #059669; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold;">View Task</a>
                                </div>
                            </div>
                        `
                });
            }
        }
    }

    return taskId;
}

// Create a new task (admin only)
export const createTask = mutation({
    args: {
        customTaskId: v.optional(v.string()),
        title: v.string(),
        description: v.optional(v.string()),
        assignedStream: v.optional(v.string()),
        assignedTo: v.optional(v.id("users")),
        assignedToName: v.optional(v.string()),
        dueDate: v.optional(v.number()),
        receptionInboxId: v.optional(v.id("reception_admin_documents")),
        assignmentDocumentId: v.optional(v.id("_storage")),
        assignmentDocumentName: v.optional(v.string())
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUserOrThrow(ctx);

        if (!canManageAllTasks(user)) {
            throw new Error("Only Task Management admins can create tasks");
        }

        const docs = await resolveAssignmentDocuments(ctx, user, {
            receptionInboxId: args.receptionInboxId,
            assignmentDocumentId: args.assignmentDocumentId,
            assignmentDocumentName: args.assignmentDocumentName
        });

        const slot: TaskAssignmentSlot = {
            assignedStream: args.assignedStream,
            assignedTo: args.assignedTo,
            assignedToName: args.assignedToName
        };

        const taskId = await insertTaskForAssignment(ctx, user, {
            customTaskId: args.customTaskId,
            title: args.title,
            description: args.description,
            dueDate: args.dueDate,
            assignmentDocumentId: docs.assignmentDocumentId,
            assignmentDocumentName: docs.assignmentDocumentName,
            sourceReceptionDocumentId: docs.sourceReceptionDocumentId
        }, slot);

        if (args.receptionInboxId && docs.sourceReceptionDocumentId) {
            await ctx.db.patch(args.receptionInboxId, {
                status: "linked",
                linkedTaskId: taskId
            });
        }

        return taskId;
    }
});

/** Create one shared task for all selected workstreams (expanded to staff) and/or individual staff (admin only). */
export const createTasks = mutation({
    args: {
        customTaskId: v.optional(v.string()),
        title: v.string(),
        description: v.optional(v.string()),
        dueDate: v.optional(v.number()),
        receptionInboxId: v.optional(v.id("reception_admin_documents")),
        assignmentDocumentId: v.optional(v.id("_storage")),
        assignmentDocumentName: v.optional(v.string()),
        participants: taskParticipantsArg
    },
    handler: async (ctx, args) => {
        const user = await getCurrentUserOrThrow(ctx);

        if (!canManageAllTasks(user)) {
            throw new Error("Only Task Management admins can create tasks");
        }

        if (args.participants.length === 0) {
            throw new Error("Add at least one participant");
        }
        if (args.participants.length > 60) {
            throw new Error("Too many participant entries in one request");
        }

        const docs = await resolveAssignmentDocuments(ctx, user, {
            receptionInboxId: args.receptionInboxId,
            assignmentDocumentId: args.assignmentDocumentId,
            assignmentDocumentName: args.assignmentDocumentName
        });

        const userIds = await resolveParticipantsToUserIds(ctx, args.participants);
        if (userIds.length === 0) {
            throw new Error("No staff matched your selection (check workstreams or add individuals)");
        }
        if (userIds.length > 250) {
            throw new Error("Too many assignees in one task");
        }

        const assignedToName = await buildAssignedToNameFromUserIds(ctx, userIds);
        const assignedTo: Id<"users"> | undefined = userIds.length === 1 ? userIds[0] : undefined;

        const taskId = await ctx.db.insert("tasks", {
            customTaskId: args.customTaskId,
            title: args.title,
            description: args.description,
            status: "assigned",
            assignedTo,
            assignedToName,
            assignedStream: undefined,
            assignedRole: "staff",
            progress: 0,
            comments: 0,
            attachments: docs.assignmentDocumentId ? 1 : 0,
            dueDate: args.dueDate ?? undefined,
            createdBy: user._id,
            createdByName: `${user.firstName || ""} ${user.lastName || ""}`.trim() || "Admin",
            assignmentDocumentId: docs.assignmentDocumentId,
            assignmentDocumentName: docs.assignmentDocumentName,
            sourceReceptionDocumentId: docs.sourceReceptionDocumentId,
            createdAt: Date.now()
        });

        for (const uid of userIds) {
            await ctx.db.insert("task_assignments", {
                taskId,
                userId: uid
            });
        }

        for (const uid of userIds) {
            await ctx.db.insert("notifications", {
                userId: uid,
                taskId,
                message: `You have been assigned a shared task: "${args.title}"`,
                isRead: false,
                createdAt: Date.now(),
                type: "task_assignment"
            });

            const assignee = await ctx.db.get(uid);
            if (assignee?.email) {
                await ctx.scheduler.runAfter(0, internal.sendEmail.sendEmailInternal, {
                    to: assignee.email,
                    subject: `The DG Has Assigned You a Shared Task: ${args.title}`,
                    html: `
                        <div style="font-family: sans-serif; padding: 20px;">
                            <h2 style="color: #059669;">New Task Assigned</h2>
                            <p>Hello ${assignee.firstName || "Staff"},</p>
                            <p>You have been assigned a shared task with ${userIds.length} participant(s): <strong>"${args.title}"</strong></p>
                            ${args.dueDate ? `<p><strong>Due Date:</strong> ${new Date(args.dueDate).toLocaleDateString()}</p>` : ""}
                            ${args.description ? `<p><strong>Description:</strong> ${args.description}</p>` : ""}
                            <p style="margin-top: 20px;">Please log in to the portal to view the details and start working on it.</p>
                            <div style="margin-top: 20px;">
                                <a href="https://www.pebec.gov.ng/staff/tasks" style="background-color: #059669; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold;">View Task</a>
                            </div>
                        </div>
                    `
                });
            }
        }

        if (args.receptionInboxId && docs.sourceReceptionDocumentId) {
            await ctx.db.patch(args.receptionInboxId, {
                status: "linked",
                linkedTaskId: taskId
            });
        }

        return [taskId];
    }
});

export const getTaskAssignees = query({
    args: {
        taskId: v.id("tasks")
    },
    handler: async (ctx, { taskId }) => {
        const user = await getCurrentUserOrThrow(ctx);
        if (!canManageAllTasks(user)) {
            throw new Error("Only Task Management admins can view task assignees");
        }

        const task = await ctx.db.get(taskId);
        if (!task) {
            throw new Error("Task not found");
        }

        const links = await ctx.db
            .query("task_assignments")
            .withIndex("byTaskId", (q: any) => q.eq("taskId", taskId))
            .collect();

        const participants: Array<
            | { type: "workstream"; id: string }
            | { type: "staff"; userId: Id<"users">; name: string }
        > = [];

        if (links.length > 0) {
            for (const link of links) {
                const assignee = await ctx.db.get(link.userId);
                participants.push({
                    type: "staff",
                    userId: link.userId,
                    name:
                        assignee
                            ? `${assignee.firstName || ""} ${assignee.lastName || ""}`.trim() ||
                              assignee.email ||
                              "Staff"
                            : "Staff"
                });
            }
        } else if (task.assignedStream) {
            participants.push({ type: "workstream", id: task.assignedStream });
        } else if (task.assignedTo) {
            const assignee = await ctx.db.get(task.assignedTo);
            participants.push({
                type: "staff",
                userId: task.assignedTo,
                name:
                    assignee
                        ? `${assignee.firstName || ""} ${assignee.lastName || ""}`.trim() ||
                          assignee.email ||
                          "Staff"
                        : task.assignedToName || "Staff"
            });
        }

        return {
            taskId,
            title: task.title,
            participants
        };
    }
});

export const updateTaskAssignees = mutation({
    args: {
        taskId: v.id("tasks"),
        participants: taskParticipantsArg
    },
    handler: async (ctx, { taskId, participants }) => {
        const user = await getCurrentUserOrThrow(ctx);
        if (!canManageAllTasks(user)) {
            throw new Error("Only Task Management admins can update task assignees");
        }

        if (participants.length > 60) {
            throw new Error("Too many participant entries in one request");
        }

        const task = await ctx.db.get(taskId);
        if (!task) {
            throw new Error("Task not found");
        }

        if (task.status === "done") {
            throw new Error("Cannot change assignees on a completed task");
        }

        const newUserIds = await resolveParticipantsToUserIds(ctx, participants);
        if (newUserIds.length > 250) {
            throw new Error("Too many assignees in one task");
        }

        const previousAssigneeIds = await getCurrentTaskAssigneeIds(ctx, task);
        const newAssigneeIdSet = new Set(newUserIds.map((id) => String(id)));
        const addedIds = newUserIds.filter((id) => !previousAssigneeIds.has(String(id)));
        const removedIds = [...previousAssigneeIds].filter((id) => !newAssigneeIdSet.has(id));

        await replaceTaskAssignments(ctx, taskId, newUserIds);

        const assignedToName = await buildAssignedToNameFromUserIds(ctx, newUserIds);
        const assignedTo: Id<"users"> | undefined = newUserIds.length === 1 ? newUserIds[0] : undefined;
        const now = Date.now();

        const patchData: any = {
            assignedTo: assignedTo ?? undefined,
            assignedToName: assignedToName ?? undefined,
            assignedStream: undefined,
            assignedRole: newUserIds.length > 0 ? "staff" : undefined,
            updatedAt: now
        };

        if (
            task.completionRequestStatus === "awaiting_consensus" ||
            task.completionRequestStatus === "pending"
        ) {
            await clearTaskCompletionVotes(ctx, taskId);
            patchData.completionRequestStatus = undefined;
            patchData.completionRequestedAt = undefined;
            patchData.completionRequestedBy = undefined;
            patchData.completionApprovedBy = undefined;
            patchData.completionApprovedAt = undefined;
            patchData.completionAdminComment = undefined;
        }

        if (newUserIds.length === 0) {
            patchData.assignedTo = undefined;
            patchData.assignedToName = undefined;
            patchData.assignedRole = undefined;
        }

        await ctx.db.patch(taskId, patchData);

        for (const uid of addedIds) {
            await ctx.db.insert("notifications", {
                userId: uid,
                taskId,
                message: `You have been assigned to task: "${task.title}"`,
                isRead: false,
                createdAt: now,
                type: "task_assignment"
            });

            const assignee = await ctx.db.get(uid);
            if (assignee?.email) {
                await ctx.scheduler.runAfter(0, internal.sendEmail.sendEmailInternal, {
                    to: assignee.email,
                    subject: `Task Assignment Updated: ${task.title}`,
                    html: `
                        <div style="font-family: sans-serif; padding: 20px;">
                            <h2 style="color: #059669;">Task Assignment Updated</h2>
                            <p>Hello ${assignee.firstName || "Staff"},</p>
                            <p>You have been assigned to the task: <strong>"${task.title}"</strong></p>
                            <p style="margin-top: 20px;">Please log in to the portal to view the details.</p>
                            <div style="margin-top: 20px;">
                                <a href="https://www.pebec.gov.ng/staff/tasks" style="background-color: #059669; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold;">View Task</a>
                            </div>
                        </div>
                    `
                });
            }
        }

        for (const idStr of removedIds) {
            const uid = idStr as Id<"users">;
            await ctx.db.insert("notifications", {
                userId: uid,
                taskId,
                message: `You have been removed from task: "${task.title}"`,
                isRead: false,
                createdAt: now,
                type: "task_assignment"
            });
        }

        return {
            addedCount: addedIds.length,
            removedCount: removedIds.length,
            totalAssignees: newUserIds.length
        };
    }
});

// Request task completion (staff only - includes document upload)
export const requestTaskCompletion = mutation({
    args: {
        taskId: v.id("tasks"),
        completionNotes: v.optional(v.string()),
        completionDocumentId: v.optional(v.id("_storage")),
        completionDocumentName: v.optional(v.string()),
        completionDocuments: v.optional(v.array(completionDocumentValidator))
    },
    handler: async (ctx, { taskId, completionNotes, completionDocumentId, completionDocumentName, completionDocuments }) => {
        const user = await getCurrentUserOrThrow(ctx);
        const task = await ctx.db.get(taskId);

        if (!task) {
            throw new Error("Task not found");
        }

        const canComplete = await isUserTaskParticipant(ctx, task, user);
        if (!canComplete) {
            throw new Error("You can only request completion for tasks assigned to you or your workstream");
        }

        if (task.completionRequestStatus === "pending") {
            throw new Error("This task is already awaiting admin approval");
        }

        const existingDocs = getTaskCompletionDocuments(task);
        const incomingDocs =
            completionDocuments ??
            (completionDocumentId && completionDocumentName
                ? [{ storageId: completionDocumentId, fileName: completionDocumentName }]
                : undefined);

        if (
            task.completionNotes &&
            (task.completionRequestStatus === "awaiting_consensus" || task.completionRequestStatus === "pending") &&
            typeof completionNotes === "string" &&
            completionNotes.trim() !== task.completionNotes.trim()
        ) {
            throw new Error("Completion notes are locked until this request is rejected");
        }

        // Admin rejection starts a new consensus round.
        if (task.completionRequestStatus === "rejected") {
            await clearTaskCompletionVotes(ctx, taskId);
        }

        const participantIds = await getTaskConsensusParticipantIds(ctx, task);
        const consensusRequired = participantIds.length > 1;

        const now = Date.now();
        const updateData: any = {
            status: "in_progress",
            completionRequestedAt: now,
            completionRequestedBy: user._id,
            completionNotes: completionNotes,
            updatedAt: now
        };

        if (incomingDocs !== undefined) {
            const mergedDocs = mergeCompletionDocuments({
                existing: existingDocs,
                incoming: incomingDocs,
                user,
                fallbackOwnerId: task.completionRequestedBy
            });
            Object.assign(updateData, completionDocumentsPatch(mergedDocs));
        } else if (existingDocs.length > 0) {
            Object.assign(updateData, completionDocumentsPatch(existingDocs));
        }

        if (!consensusRequired) {
            updateData.completionRequestStatus = "pending";
            await ctx.db.patch(taskId, updateData);
        } else {
            await upsertCompletionVote(ctx, taskId, user._id, "approved");

            const votes = await ctx.db
                .query("task_completion_votes")
                .withIndex("byTaskId", (q: any) => q.eq("taskId", taskId))
                .collect();
            const approvedVoterIds = new Set(
                votes.filter((v: any) => v.vote === "approved").map((v: any) => String(v.userId))
            );

            const allApproved = participantIds.every(pid => approvedVoterIds.has(String(pid)));

            if (!allApproved) {
                updateData.completionRequestStatus = "awaiting_consensus";
                await ctx.db.patch(taskId, updateData);

                for (const participantId of participantIds) {
                    if (String(participantId) === String(user._id)) continue;
                    if (approvedVoterIds.has(String(participantId))) continue;
                    await ctx.db.insert("notifications", {
                        userId: participantId,
                        taskId,
                        message: `A teammate requested completion consensus for "${task.title}". Please review and approve.`,
                        isRead: false,
                        createdAt: now,
                        type: "task_completion_request"
                    });
                }

                return {
                    stage: "awaiting_consensus",
                    approvedCount: approvedVoterIds.size,
                    totalParticipants: participantIds.length
                };
            }

            updateData.completionRequestStatus = "pending";
            await ctx.db.patch(taskId, updateData);
        }

        // Send email to admins after consensus is complete (or for single-assignee tasks)
        const adminMessage = task.completionRequestStatus === "rejected"
            ? `Task resubmitted: "${task.title}" - Awaiting your approval`
            : `Task completion request: "${task.title}" - Awaiting your approval`;

        for (const adminEmail of AUTHORIZED_TASK_ADMIN_EMAILS) {
            const admin = await ctx.db
                .query("users")
                .withIndex("byEmail", q => q.eq("email", adminEmail))
                .filter(q => q.eq(q.field("role"), "admin"))
                .first();

            if (admin) {
                await ctx.db.insert("notifications", {
                    userId: admin._id,
                    taskId,
                    message: adminMessage,
                    isRead: false,
                    createdAt: Date.now(),
                    type: "task_completion_request"
                });
            }

            await ctx.scheduler.runAfter(0, internal.sendEmail.sendEmailInternal, {
                to: adminEmail,
                subject: task.completionRequestStatus === "rejected" ? `Task Resubmitted: ${task.title}` : `Task Completion Request: ${task.title}`,
                html: `
                <div style="font-family: sans-serif; padding: 20px;">
                    <h2 style="color: #2563eb;">${task.completionRequestStatus === "rejected" ? "Task Resubmitted" : "Completion Request"}</h2>
                    <p>Hello Admin,</p>
                    <p>Staff member <strong>${user.firstName || ""} ${user.lastName || ""}</strong> has ${task.completionRequestStatus === "rejected" ? "resubmitted" : "requested completion approval for"} the task: <strong>"${task.title}"</strong></p>
                    ${completionNotes ? `<p><strong>Notes:</strong> ${completionNotes}</p>` : ""}
                    <p style="margin-top: 20px;">Please log in to the admin portal to review the request.</p>
                    <div style="margin-top: 20px;">
                        <a href="https://www.pebec.gov.ng/admin/tasks" style="background-color: #2563eb; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold;">Review Task</a>
                    </div>
                </div>
            `
            });
        }

        return {
            stage: "pending_admin",
            approvedCount: participantIds.length > 1 ? participantIds.length : 1,
            totalParticipants: participantIds.length > 0 ? participantIds.length : 1
        };
    }
});

async function requireEditableTaskDocuments(
    ctx: any,
    taskId: Id<"tasks">,
    user: { _id: Id<"users">; staffStream?: string; firstName?: string; lastName?: string; email?: string }
) {
    const task = await ctx.db.get(taskId);
    if (!task) {
        throw new Error("Task not found");
    }
    const canEdit = await isUserTaskParticipant(ctx, task, user);
    if (!canEdit) {
        throw new Error("You can only update documents on tasks assigned to you or your workstream");
    }
    assertTaskDocumentsEditable(task);
    return task;
}

export const addTaskCompletionDocuments = mutation({
    args: {
        taskId: v.id("tasks"),
        documents: v.array(v.object({
            storageId: v.id("_storage"),
            fileName: v.string()
        }))
    },
    returns: v.object({
        documents: v.array(completionDocumentValidator)
    }),
    handler: async (ctx, { taskId, documents }) => {
        const user = await getCurrentUserOrThrow(ctx);
        const task = await requireEditableTaskDocuments(ctx, taskId, user);
        if (documents.length === 0) {
            throw new Error("Please choose at least one document to upload");
        }

        const existingDocs = getTaskCompletionDocuments(task);
        const nextDocs = [
            ...existingDocs,
            ...documents.map((doc) => stampCompletionDocument(doc, user))
        ];

        await ctx.db.patch(taskId, {
            ...completionDocumentsPatch(nextDocs),
            updatedAt: Date.now()
        });

        return { documents: nextDocs };
    }
});

export const deleteTaskCompletionDocument = mutation({
    args: {
        taskId: v.id("tasks"),
        storageId: v.id("_storage")
    },
    returns: v.object({
        documents: v.array(completionDocumentValidator)
    }),
    handler: async (ctx, { taskId, storageId }) => {
        const user = await getCurrentUserOrThrow(ctx);
        const task = await requireEditableTaskDocuments(ctx, taskId, user);
        const existingDocs = getTaskCompletionDocuments(task);
        const target = existingDocs.find((doc) => String(doc.storageId) === String(storageId));
        if (!target) {
            throw new Error("Document not found on this task");
        }
        if (!isOwnCompletionDocument(target, user._id, task.completionRequestedBy)) {
            throw new Error("You can only delete documents you uploaded");
        }

        const nextDocs = existingDocs.filter((doc) => String(doc.storageId) !== String(storageId));
        await ctx.db.patch(taskId, {
            ...completionDocumentsPatch(nextDocs),
            updatedAt: Date.now()
        });

        try {
            await ctx.storage.delete(storageId);
        } catch (error) {
            console.error("Failed to delete stored file after document removal", error);
        }

        return { documents: nextDocs };
    }
});

export const replaceTaskCompletionDocument = mutation({
    args: {
        taskId: v.id("tasks"),
        existingStorageId: v.id("_storage"),
        newStorageId: v.id("_storage"),
        newFileName: v.string()
    },
    returns: v.object({
        documents: v.array(completionDocumentValidator)
    }),
    handler: async (ctx, { taskId, existingStorageId, newStorageId, newFileName }) => {
        const user = await getCurrentUserOrThrow(ctx);
        const task = await requireEditableTaskDocuments(ctx, taskId, user);
        const existingDocs = getTaskCompletionDocuments(task);
        const targetIndex = existingDocs.findIndex(
            (doc) => String(doc.storageId) === String(existingStorageId)
        );
        if (targetIndex < 0) {
            throw new Error("Document not found on this task");
        }
        const target = existingDocs[targetIndex];
        if (!isOwnCompletionDocument(target, user._id, task.completionRequestedBy)) {
            throw new Error("You can only replace documents you uploaded");
        }

        const nextDocs = existingDocs.map((doc, index) =>
            index === targetIndex
                ? stampCompletionDocument({ storageId: newStorageId, fileName: newFileName }, user)
                : doc
        );

        await ctx.db.patch(taskId, {
            ...completionDocumentsPatch(nextDocs),
            updatedAt: Date.now()
        });

        if (String(existingStorageId) !== String(newStorageId)) {
            try {
                await ctx.storage.delete(existingStorageId);
            } catch (error) {
                console.error("Failed to delete replaced stored file", error);
            }
        }

        return { documents: nextDocs };
    }
});

export const reorderTaskCompletionDocuments = mutation({
    args: {
        taskId: v.id("tasks"),
        orderedStorageIds: v.array(v.id("_storage"))
    },
    returns: v.object({
        documents: v.array(completionDocumentValidator)
    }),
    handler: async (ctx, { taskId, orderedStorageIds }) => {
        const user = await getCurrentUserOrThrow(ctx);
        const task = await requireEditableTaskDocuments(ctx, taskId, user);
        const existingDocs = getTaskCompletionDocuments(task);
        if (existingDocs.length === 0) {
            throw new Error("This task has no documents to reorder");
        }
        if (orderedStorageIds.length !== existingDocs.length) {
            throw new Error("Document sequence must include every uploaded file");
        }

        const existingById = new Map(existingDocs.map((doc) => [String(doc.storageId), doc]));
        const seen = new Set<string>();
        const nextDocs: CompletionDocument[] = [];

        for (const storageId of orderedStorageIds) {
            const key = String(storageId);
            if (seen.has(key)) {
                throw new Error("Document sequence contains duplicates");
            }
            const existingDoc = existingById.get(key);
            if (!existingDoc) {
                throw new Error("Document sequence includes a file that is not on this task");
            }
            seen.add(key);
            nextDocs.push(existingDoc);
        }

        await ctx.db.patch(taskId, {
            ...completionDocumentsPatch(nextDocs),
            updatedAt: Date.now()
        });

        return { documents: nextDocs };
    }
});

// Reject a consensus request before it reaches admin review (staff participant only)
export const rejectTaskCompletionConsensus = mutation({
    args: {
        taskId: v.id("tasks"),
        reason: v.optional(v.string())
    },
    handler: async (ctx, { taskId, reason }) => {
        const user = await getCurrentUserOrThrow(ctx);
        const task = await ctx.db.get(taskId);

        if (!task) {
            throw new Error("Task not found");
        }

        const canReview = await isUserTaskParticipant(ctx, task, user);
        if (!canReview) {
            throw new Error("You can only review tasks assigned to you or your workstream");
        }

        if (task.completionRequestStatus !== "awaiting_consensus") {
            throw new Error("This task is not awaiting assignee consensus");
        }

        if (task.completionRequestedBy && String(task.completionRequestedBy) === String(user._id)) {
            throw new Error("You cannot reject your own completion submission");
        }

        const reasonText = reason?.trim();
        await clearTaskCompletionVotes(ctx, taskId);

        await ctx.db.patch(taskId, {
            completionRequestStatus: "rejected",
            completionAdminComment: reasonText
                ? `Rejected by an assignee during consensus: ${reasonText}`
                : "Rejected by an assignee during consensus. Please revise and resubmit.",
            updatedAt: Date.now()
        });

        if (task.completionRequestedBy) {
            await ctx.db.insert("notifications", {
                userId: task.completionRequestedBy,
                taskId,
                message: `Your completion request for "${task.title}" was rejected by a teammate during consensus.`,
                isRead: false,
                createdAt: Date.now(),
                type: "task_completion_rejected"
            });
        }

        return { ok: true };
    }
});

// Withdraw a completion request before admin approval (original submitter only)
export const cancelTaskCompletionRequest = mutation({
    args: {
        taskId: v.id("tasks")
    },
    handler: async (ctx, { taskId }) => {
        const user = await getCurrentUserOrThrow(ctx);
        const task = await ctx.db.get(taskId);

        if (!task) {
            throw new Error("Task not found");
        }

        const canCancel = await isUserTaskParticipant(ctx, task, user);
        if (!canCancel) {
            throw new Error("You can only cancel requests for tasks assigned to you or your workstream");
        }

        if (
            task.completionRequestStatus !== "awaiting_consensus" &&
            task.completionRequestStatus !== "pending"
        ) {
            throw new Error("This task does not have a completion request that can be cancelled");
        }

        if (!task.completionRequestedBy || String(task.completionRequestedBy) !== String(user._id)) {
            throw new Error("Only the staff member who submitted this request can cancel it");
        }

        const participantIds = await getTaskConsensusParticipantIds(ctx, task);
        const requesterName = `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email || "A teammate";
        const now = Date.now();

        await clearTaskCompletionVotes(ctx, taskId);

        await ctx.db.patch(taskId, {
            completionRequestStatus: undefined,
            completionRequestedAt: undefined,
            completionRequestedBy: undefined,
            completionApprovedBy: undefined,
            completionApprovedAt: undefined,
            completionAdminComment: undefined,
            updatedAt: now
        });

        for (const participantId of participantIds) {
            if (String(participantId) === String(user._id)) continue;
            await ctx.db.insert("notifications", {
                userId: participantId,
                taskId,
                message: `${requesterName} cancelled the completion request for "${task.title}".`,
                isRead: false,
                createdAt: now,
                type: "task_completion_rejected"
            });
        }

        return { ok: true };
    }
});

// Update task status (staff can update their assigned tasks)
export const updateTaskStatus = mutation({
    args: {
        taskId: v.id("tasks"),
        status: v.union(v.literal("to_do"), v.literal("in_progress"), v.literal("done"))
    },
    handler: async (ctx, { taskId, status }) => {
        const user = await getCurrentUserOrThrow(ctx);
        const task = await ctx.db.get(taskId);

        if (!task) {
            throw new Error("Task not found");
        }

        const isParticipant = await isUserTaskParticipant(ctx, task, user);
        const isTaskManager = canManageAllTasks(user);

        if (!isParticipant && !isTaskManager) {
            throw new Error("You can only update tasks assigned to you or your workstream");
        }

        // If marking as done and not a task manager, redirect to completion request
        if (status === "done" && !isTaskManager) {
            throw new Error("Please use the 'Request Completion' button to submit for approval");
        }

        const updateData: any = {
            status,
            updatedAt: Date.now()
        };

        if (status === "done" && isAdmin) {
            // Admins can directly mark as done
            if (!task.completedAt) {
                updateData.completedAt = Date.now();
            }
        }

        return await ctx.db.patch(taskId, updateData);
    }
});

// Confirm task completion (only specific admin can approve)
export const confirmTaskCompletion = mutation({
    args: {
        taskId: v.id("tasks"),
        approved: v.boolean(), // true to approve, false to reject
        adminComment: v.optional(v.string()) // Admin's comment/note
    },
    handler: async (ctx, { taskId, approved, adminComment }) => {
        const user = await getCurrentUserOrThrow(ctx);
        const task = await ctx.db.get(taskId);

        if (!task) {
            throw new Error("Task not found");
        }

        // Only the specific admin can confirm task completion
        if (!isAuthorizedTaskAdmin(user)) {
            throw new Error("Only the designated admin can confirm task completion");
        }

        if (task.completionRequestStatus !== "pending") {
            throw new Error("This task does not have a pending completion request");
        }

        const updateData: any = {
            completionRequestStatus: approved ? "approved" : "rejected",
            completionApprovedBy: user._id,
            completionApprovedAt: Date.now(),
            updatedAt: Date.now()
        };

        // Store admin comment if provided
        if (adminComment) {
            updateData.completionAdminComment = adminComment.trim();
        }

        if (approved) {
            // Mark task as done
            updateData.status = "done";
            updateData.completedAt = Date.now();
        }

        // Close consensus round once admin takes action.
        await clearTaskCompletionVotes(ctx, taskId);

        // Notify and email the staff member
        if (task.completionRequestedBy) {
            const staff = await ctx.db.get(task.completionRequestedBy);
            const message = approved
                ? (adminComment ? `Your task completion request for "${task.title}" has been approved. Note: ${adminComment}` : `Your task completion request for "${task.title}" has been approved`)
                : (adminComment ? `Your task completion request for "${task.title}" has been rejected. Reason: ${adminComment}` : `Your task completion request for "${task.title}" has been rejected. Please review and resubmit.`);

            await ctx.db.insert("notifications", {
                userId: task.completionRequestedBy,
                taskId,
                message,
                isRead: false,
                createdAt: Date.now(),
                type: approved ? "task_completion_approved" : "task_completion_rejected"
            });

            // Send email to staff member
            if (staff?.email) {
                await ctx.scheduler.runAfter(0, internal.sendEmail.sendEmailInternal, {
                    to: staff.email,
                    subject: approved ? `Task Approved: ${task.title}` : `Task Rejected: ${task.title}`,
                    html: `
                        <div style="font-family: sans-serif; padding: 20px;">
                            <h2 style="color: ${approved ? "#059669" : "#dc2626"};">${approved ? "Task Approved" : "Task Rejected"}</h2>
                            <p>Hello ${staff.firstName || "Staff"},</p>
                            <p>Your completion request for the task <strong>"${task.title}"</strong> has been <strong>${approved ? "Approved" : "Rejected"}</strong>.</p>
                            ${adminComment ? `<p><strong>Admin Note:</strong> ${adminComment}</p>` : ""}
                            ${!approved ? `<p style="color: #6b7280; font-style: italic;">Please address the feedback and resubmit the task for approval.</p>` : ""}
                            <p style="margin-top: 20px;">View details in the staff portal.</p>
                            <div style="margin-top: 20px;">
                                <a href="https://www.pebec.gov.ng/staff/tasks" style="background-color: ${approved ? "#059669" : "#dc2626"}; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold;">View Task</a>
                            </div>
                        </div>
                    `
                });
            }
        }

        await logAuditEvent(ctx, {
            action: "task.completion_reviewed",
            category: "task",
            summary: `${approved ? "Approved" : "Rejected"} task completion for "${task.title}"`,
            actor: user,
            target: {
                type: "task",
                id: taskId,
                label: task.title,
            },
            metadata: {
                decision: approved ? "approved" : "rejected",
                adminComment: adminComment?.trim() || undefined,
                requestedBy: task.completionRequestedBy,
            },
        });

        return await ctx.db.patch(taskId, updateData);
    }
});

// Get tasks pending completion approval (for admin)
export const getPendingCompletionRequests = query({
    handler: async (ctx) => {
        const user = await getCurrentUser(ctx);

        // Only the specific admin can view pending requests
        // Return empty array for unauthorized users instead of throwing error
        if (!isAuthorizedTaskAdmin(user)) {
            return [];
        }

        return await ctx.db
            .query("tasks")
            .withIndex("byCompletionRequestStatus", q => q.eq("completionRequestStatus", "pending"))
            .order("desc")
            .collect();
    }
});

// Get storage URL for completion / assignment document on a task
export const getCompletionDocumentUrl = mutation({
    args: {
        storageId: v.id("_storage"),
        taskId: v.optional(v.id("tasks")) // Optional for admin-direct access or backwards compatibility
    },
    handler: async (ctx, { storageId, taskId }) => {
        const user = await getCurrentUser(ctx);
        if (!user) throw new Error("Unauthorized");

        // Task-scoped access: any admin or assigned staff when storageId matches the task record
        if (taskId) {
            const task = await ctx.db.get(taskId);
            if (task) {
                const completionDocs = getTaskCompletionDocuments(task);
                const matchesCompletion = completionDocs.some((doc) => doc.storageId === storageId);
                const matchesAssignment = task.assignmentDocumentId === storageId;
                if (matchesCompletion || matchesAssignment) {
                    if (canManageAllTasks(user)) {
                        return await ctx.storage.getUrl(storageId);
                    }
                    const canView = await isUserTaskParticipant(ctx, task, user);
                    if (canView) {
                        return await ctx.storage.getUrl(storageId);
                    }
                }
            }
        }

        if (isAuthorizedTaskAdmin(user)) {
            return await ctx.storage.getUrl(storageId);
        }

        throw new Error("You do not have permission to view this document");
    }
});

/** Convex upload URL for optional assignment attachment (any admin). */
export const generateTaskAssignmentUploadUrl = mutation({
    args: {},
    handler: async (ctx) => {
        const user = await getCurrentUserOrThrow(ctx);
        if (!canManageAllTasks(user)) {
            throw new Error("Only Task Management admins can upload task assignment documents");
        }
        return await ctx.storage.generateUploadUrl();
    }
});

export const generateReceptionUploadUrl = mutation({
    args: {},
    handler: async (ctx) => {
        const user = await getCurrentUserOrThrow(ctx);
        if (!canUploadScannedLetters(user)) {
            throw new Error("Only staff and admins can upload scanned letters here");
        }
        return await ctx.storage.generateUploadUrl();
    }
});

export const submitReceptionDocument = mutation({
    args: {
        storageId: v.id("_storage"),
        fileName: v.string(),
        note: v.optional(v.string())
    },
    handler: async (ctx, { storageId, fileName, note }) => {
        const user = await getCurrentUserOrThrow(ctx);
        if (!canUploadScannedLetters(user)) {
            throw new Error("Only staff and admins can submit scanned letters");
        }
        const docId = await ctx.db.insert("reception_admin_documents", {
            storageId,
            fileName,
            uploadedBy: user._id,
            note: note?.trim() || undefined,
            status: "pending",
            createdAt: Date.now()
        });

        const uploaderName =
            `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email || "Staff";
        const streamLabel =
            user.role === "admin"
                ? "Admin"
                : user.staffStream
                  ? formatWorkstream(user.staffStream)
                  : "Staff";
        const safeFile = escapeHtml(fileName);
        const safeUploader = escapeHtml(uploaderName);
        const safeStream = escapeHtml(streamLabel);
        const safeNote = note?.trim() ? escapeHtml(note.trim()) : "";
        const adminMessage = `New scanned letter uploaded: "${fileName}" (from ${uploaderName})`;

        for (const adminEmail of AUTHORIZED_TASK_ADMIN_EMAILS) {
            const taskAdmin = await ctx.db
                .query("users")
                .withIndex("byEmail", q => q.eq("email", adminEmail))
                .filter(q => q.eq(q.field("role"), "admin"))
                .first();

            if (taskAdmin) {
                await ctx.db.insert("notifications", {
                    userId: taskAdmin._id,
                    message: adminMessage,
                    isRead: false,
                    createdAt: Date.now(),
                    type: "reception_scanned_letter",
                    actionUrl: "/admin/tasks?tab=reception"
                });
            }

            await ctx.scheduler.runAfter(0, internal.sendEmail.sendEmailInternal, {
                to: adminEmail,
                subject: `New scanned letter: ${fileName}`,
                html: `
                <div style="font-family: sans-serif; padding: 20px;">
                    <h2 style="color: #0d9488;">New scanned letter</h2>
                    <p>Hello,</p>
                    <p><strong>${safeUploader}</strong> (${safeStream}) uploaded a scanned letter for the inbox.</p>
                    <p><strong>File:</strong> ${safeFile}</p>
                    ${safeNote ? `<p><strong>Note:</strong> ${safeNote}</p>` : ""}
                    <p style="margin-top: 20px;">Open the admin portal to review it under <strong>Receive Scanned Letters</strong>.</p>
                    <div style="margin-top: 20px;">
                        <a href="https://www.pebec.gov.ng/admin/tasks?tab=reception" style="background-color: #0d9488; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold;">View inbox</a>
                    </div>
                </div>
            `
            });
        }

        return docId;
    }
});

export const listReceptionInboxDocuments = query({
    handler: async (ctx) => {
        const user = await getCurrentUser(ctx);
        if (!isAuthorizedTaskAdmin(user)) {
            return [];
        }
        const rows = await ctx.db.query("reception_admin_documents").order("desc").collect();
        return await Promise.all(
            rows.map(async (row) => {
                const uploader = await ctx.db.get(row.uploadedBy);
                const uploaderName = uploader
                    ? `${uploader.firstName || ""} ${uploader.lastName || ""}`.trim() || uploader.email || "Unknown"
                    : "Unknown";
                const linkedTask = row.linkedTaskId ? await ctx.db.get(row.linkedTaskId) : null;
                return {
                    ...row,
                    uploaderName,
                    linkedTaskId: row.linkedTaskId ?? null,
                    linkedTaskTitle: linkedTask?.title ?? null,
                    linkedTaskStatus: linkedTask?.status ?? null,
                    linkedTaskAssignedToName: linkedTask?.assignedToName,
                    linkedTaskAssignedStream: linkedTask?.assignedStream
                };
            })
        );
    }
});

export const acknowledgeReceptionDocument = mutation({
    args: {
        receptionDocumentId: v.id("reception_admin_documents")
    },
    handler: async (ctx, { receptionDocumentId }) => {
        const user = await getCurrentUser(ctx);
        if (!isAuthorizedTaskAdmin(user)) {
            throw new Error("Only the designated admin can acknowledge reception documents");
        }
        const doc = await ctx.db.get(receptionDocumentId);
        if (!doc) throw new Error("Document not found");
        if (doc.status === "stashed" || doc.status === "file") {
            throw new Error("Filed documents cannot be acknowledged");
        }
        if (doc.status === "linked") {
            throw new Error("Linked documents cannot be acknowledged");
        }
        if (doc.status === "acknowledged") return;
        await ctx.db.patch(receptionDocumentId, {
            status: "acknowledged"
        });
    }
});

export const fileReceptionDocument = mutation({
    args: {
        receptionDocumentId: v.id("reception_admin_documents")
    },
    handler: async (ctx, { receptionDocumentId }) => {
        const user = await getCurrentUser(ctx);
        if (!isAuthorizedTaskAdmin(user)) {
            throw new Error("Only the designated admin can file reception documents");
        }
        const doc = await ctx.db.get(receptionDocumentId);
        if (!doc) throw new Error("Document not found");
        if (doc.status === "linked") {
            throw new Error("Cannot file a document that is already assigned to a task");
        }
        if (doc.status === "file" || doc.status === "stashed") return;
        await ctx.db.patch(receptionDocumentId, {
            status: "file"
        });
    }
});

export const markReceptionDocumentViewed = mutation({
    args: {
        receptionDocumentId: v.id("reception_admin_documents")
    },
    handler: async (ctx, { receptionDocumentId }) => {
        const user = await getCurrentUserOrThrow(ctx);
        if (!isAuthorizedTaskAdmin(user)) {
            throw new Error("Only the designated admin can mark reception documents as viewed");
        }
        const doc = await ctx.db.get(receptionDocumentId);
        if (!doc) throw new Error("Document not found");
        if (!doc.storageId) return;
        if (doc.viewedBy) return;
        const viewerName =
            `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email || "Admin";
        await ctx.db.patch(receptionDocumentId, {
            viewedBy: user._id,
            viewedByName: viewerName,
            viewedAt: Date.now()
        });
    }
});

export const listMyReceptionDocuments = query({
    args: {
        page: v.optional(v.number()),
        pageSize: v.optional(v.number()),
        search: v.optional(v.string())
    },
    handler: async (ctx, { page, pageSize, search }) => {
        const user = await getCurrentUserOrThrow(ctx);
        if (!canUploadScannedLetters(user)) {
            return {
                documents: [],
                totalCount: 0,
                totalPages: 0,
                currentPage: 1,
                pageSize: 20
            };
        }
        const resolvedPageSize = Math.min(Math.max(pageSize ?? 20, 1), 100);
        const resolvedPage = Math.max(page ?? 1, 1);
        const searchTerm = (search ?? "").trim().toLowerCase();
        const allRows = await listAccessibleReceptionDocumentsForUser(ctx, user);
        const rows =
            searchTerm === ""
                ? allRows
                : allRows.filter((row) => row.fileName.toLowerCase().includes(searchTerm));
        const totalCount = rows.length;
        const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / resolvedPageSize);
        const clampedPage = totalPages === 0 ? 1 : Math.min(resolvedPage, totalPages);
        const start = (clampedPage - 1) * resolvedPageSize;
        const pagedRows = rows.slice(start, start + resolvedPageSize);

        const documents = await Promise.all(
            pagedRows.map(async (row) => {
                const uploader = await ctx.db.get(row.uploadedBy);
                const submittedByName = uploader
                    ? `${uploader.firstName || ""} ${uploader.lastName || ""}`.trim() || uploader.email || "Unknown"
                    : "Unknown";
                return {
                    ...row,
                    submittedByName
                };
            })
        );
        return {
            documents,
            totalCount,
            totalPages,
            currentPage: clampedPage,
            pageSize: resolvedPageSize
        };
    }
});

export const getReceptionDocumentUrl = mutation({
    args: {
        receptionDocumentId: v.id("reception_admin_documents")
    },
    handler: async (ctx, { receptionDocumentId }) => {
        const user = await getCurrentUser(ctx);
        if (!user) throw new Error("Unauthorized");
        const row = await ctx.db.get(receptionDocumentId);
        if (!row) throw new Error("Document not found");
        if (!row.storageId) {
            throw new Error("File is no longer available");
        }
        if (await canStaffAccessReceptionDocument(ctx, user, row)) {
            return await ctx.storage.getUrl(row.storageId);
        }
        throw new Error("You do not have permission to open this document");
    }
});

export const deleteMyReceptionDocument = mutation({
    args: {
        receptionDocumentId: v.id("reception_admin_documents")
    },
    handler: async (ctx, { receptionDocumentId }) => {
        const user = await getCurrentUserOrThrow(ctx);
        if (!canUploadScannedLetters(user)) {
            throw new Error("Only staff and admins can delete uploaded letters");
        }

        const doc = await ctx.db.get(receptionDocumentId);
        if (!doc) throw new Error("Document not found");

        if (!(await canStaffAccessReceptionDocument(ctx, user, doc))) {
            throw new Error("You do not have permission to delete this document");
        }

        // Prevent deleting letters already linked to tasks for audit/history safety.
        if (doc.status === "linked" || doc.linkedTaskId) {
            throw new Error("Linked letters cannot be deleted");
        }

        // Staff may only delete their own uploads; admins may delete any accessible document.
        if (
            user.role !== "admin" &&
            !isAuthorizedTaskAdmin(user) &&
            doc.uploadedBy !== user._id
        ) {
            throw new Error("You can only delete letters you uploaded");
        }

        if (doc.storageId) {
            await ctx.storage.delete(doc.storageId);
        }
        await ctx.db.delete(receptionDocumentId);
    }
});

// Delete task (admin only)
export const deleteTask = mutation({
    args: {
        taskId: v.id("tasks")
    },
    handler: async (ctx, { taskId }) => {
        const user = await getCurrentUserOrThrow(ctx);

        // Only Task Management admins can delete tasks
        if (!canManageAllTasks(user)) {
            throw new Error("Only Task Management admins can delete tasks");
        }

        const joint = await ctx.db
            .query("task_assignments")
            .withIndex("byTaskId", (q) => q.eq("taskId", taskId))
            .collect();
        for (const row of joint) {
            await ctx.db.delete(row._id);
        }

        return await ctx.db.delete(taskId);
    }
});

// Add a new update/comment to a task
export const addTaskUpdate = mutation({
    args: {
        taskId: v.id("tasks"),
        content: v.string()
    },
    handler: async (ctx, { taskId, content }) => {
        const user = await getCurrentUserOrThrow(ctx);
        const task = await ctx.db.get(taskId);

        if (!task) {
            throw new Error("Task not found");
        }

        const authorName = `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email;

        // Insert the update
        await ctx.db.insert("task_updates", {
            taskId,
            authorId: user._id,
            authorName,
            content: content.trim(),
            createdAt: Date.now()
        });

        // Update task's comment count and updatedAt
        const currentComments = task.comments || 0;
        await ctx.db.patch(taskId, {
            comments: currentComments + 1,
            updatedAt: Date.now()
        });

        // Notify the relevant person
        // If staff posts, notify the admin who created it
        // If admin posts, notify the assigned staff/stream
        if (user.role === "staff") {
            await ctx.db.insert("notifications", {
                userId: task.createdBy,
                taskId,
                message: `New update on task "${task.title}" by ${authorName}`,
                isRead: false,
                createdAt: Date.now(),
                type: "task_update"
            });
        } else if (canManageAllTasks(user)) {
            const joint = await ctx.db
                .query("task_assignments")
                .withIndex("byTaskId", (q) => q.eq("taskId", taskId))
                .collect();
            if (joint.length > 0) {
                for (const row of joint) {
                    await ctx.db.insert("notifications", {
                        userId: row.userId,
                        taskId,
                        message: `Admin ${authorName} replied to your task: "${task.title}"`,
                        isRead: false,
                        createdAt: Date.now(),
                        type: "task_update"
                    });
                }
            } else if (task.assignedTo) {
                await ctx.db.insert("notifications", {
                    userId: task.assignedTo,
                    taskId,
                    message: `Admin ${authorName} replied to your task: "${task.title}"`,
                    isRead: false,
                    createdAt: Date.now(),
                    type: "task_update"
                });
            } else if (task.assignedStream) {
                const streamUsers = await ctx.db
                    .query("users")
                    .withIndex("byRole", q => q.eq("role", "staff"))
                    .filter(q => q.eq(q.field("staffStream"), task.assignedStream))
                    .collect();

                for (const streamUser of streamUsers) {
                    await ctx.db.insert("notifications", {
                        userId: streamUser._id,
                        taskId,
                        message: `Admin ${authorName} replied to a task in your workstream: "${task.title}"`,
                        isRead: false,
                        createdAt: Date.now(),
                        type: "task_update"
                    });
                }
            }
        }

        return taskId;
    }
});

// Get all updates for a task
export const getTaskUpdates = query({
    args: {
        taskId: v.id("tasks")
    },
    handler: async (ctx, { taskId }) => {
        return await ctx.db
            .query("task_updates")
            .withIndex("byTask", q => q.eq("taskId", taskId))
            .order("asc") // Oldest first for thread feel
            .collect();
    }
});
