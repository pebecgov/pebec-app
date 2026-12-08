// 🚨 This project contains licensed components. Unauthorized use outside this project is prohibited and may result in legal action.
import { v } from "convex/values";
import { mutation, query, MutationCtx, QueryCtx } from "./_generated/server";
import { getCurrentUserOrThrow } from "./users";
import {
  isAllowedReformChampionUpload,
  reformChampionUploadRejectedMessage,
} from "../lib/reformChampionUpload";
import { api, internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import {
  formatBfaReportName,
  isBfaReportName,
  reportPeriodMatches,
} from "../lib/reportPeriod";
import { mdaNamesMatch } from "./lib/resolveMda";

type ReportsCtx = QueryCtx | MutationCtx;

/** Reform champion submissions belong to the MDA, not only the submitter. */
async function listReformChampionMdaReports(
  ctx: ReportsCtx,
  user: Doc<"users">
): Promise<Doc<"submitted_reports">[]> {
  if (!user.mdaName) return [];

  const seen = new Set<string>();
  const results: Doc<"submitted_reports">[] = [];

  const add = (reports: Doc<"submitted_reports">[]) => {
    for (const report of reports) {
      if (seen.has(report._id)) continue;
      if (
        report.mdaName &&
        !mdaNamesMatch(report.mdaName, user.mdaName!)
      ) {
        continue;
      }
      seen.add(report._id);
      results.push(report);
    }
  };

  // Orphaned / historical rows stamped with this MDA name (survive user deletion).
  add(
    await ctx.db
      .query("submitted_reports")
      .withIndex("byMdaName", (q) => q.eq("mdaName", user.mdaName!))
      .collect()
  );

  // Current champions in the same MDA (covers rows missing mdaName).
  const champions = await ctx.db
    .query("users")
    .withIndex("byRole", (q) => q.eq("role", "reform_champion"))
    .collect();
  const peers = champions.filter(
    (champion) =>
      champion.mdaName && mdaNamesMatch(champion.mdaName, user.mdaName!)
  );

  for (const peer of peers) {
    add(
      await ctx.db
        .query("submitted_reports")
        .withIndex("bySubmittedBy", (q) => q.eq("submittedBy", peer._id))
        .collect()
    );
  }

  return results;
}

async function listReportsForSubmitterScope(
  ctx: ReportsCtx,
  submittedBy: Id<"users">
): Promise<Doc<"submitted_reports">[]> {
  const user = await ctx.db.get(submittedBy);
  if (!user) return [];

  if (user.role === "reform_champion") {
    return listReformChampionMdaReports(ctx, user);
  }

  return await ctx.db
    .query("submitted_reports")
    .withIndex("bySubmittedBy", (q) => q.eq("submittedBy", submittedBy))
    .collect();
}

async function assertCanModifyReport(
  ctx: ReportsCtx,
  actorId: Id<"users">,
  report: Doc<"submitted_reports">
): Promise<Doc<"users">> {
  const actor = await ctx.db.get(actorId);
  if (!actor) throw new Error("User not found");

  if (report.submittedBy === actorId) return actor;

  if (actor.role === "reform_champion" && actor.mdaName) {
    if (report.mdaName && mdaNamesMatch(report.mdaName, actor.mdaName)) {
      return actor;
    }
    const submitter = await ctx.db.get(report.submittedBy);
    if (
      submitter?.mdaName &&
      mdaNamesMatch(submitter.mdaName, actor.mdaName)
    ) {
      return actor;
    }
  }

  throw new Error("You can only modify reports for your MDA.");
}

function buildReformChampionReportAckEmail({
  firstName,
  reportName,
  mdaName,
  submittedAt,
}: {
  firstName: string;
  reportName: string;
  mdaName?: string;
  submittedAt: number;
}) {
  const submittedOn = new Date(submittedAt).toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    dateStyle: "long",
    timeStyle: "short",
  });

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 8px;">
      <div style="background-color: #007D53; padding: 15px; text-align: center; color: white; font-size: 20px; border-radius: 8px 8px 0 0;">
        <strong>Report Received</strong>
      </div>
      <div style="padding: 20px; color: #333;">
        <p style="font-size: 16px;">Dear <strong>${firstName}</strong>,</p>
        <p>PEBEC has received your monthly report submission.</p>
        <div style="background-color: #f8f8f8; padding: 15px; border-left: 5px solid #007D53; margin: 15px 0;">
          <p style="margin: 0 0 8px;"><strong>Report:</strong> ${reportName}</p>
          ${mdaName ? `<p style="margin: 0 0 8px;"><strong>MDA:</strong> ${mdaName}</p>` : ""}
          <p style="margin: 0;"><strong>Submitted on:</strong> ${submittedOn}</p>
        </div>
        <p>This email confirms that your report was successfully received and is now on record with PEBEC.</p>
        <p style="color: #666; font-size: 14px; margin-top: 24px;">Thank you for your submission.</p>
      </div>
      <div style="background-color: #f1f1f1; padding: 10px; text-align: center; font-size: 12px; border-radius: 0 0 8px 8px;">
        <p>© ${new Date().getFullYear()} PEBEC GOV. | <a href="https://www.pebec.gov.ng" style="color: #007D53; text-decoration: none;">Visit Website</a></p>
      </div>
    </div>
  `;
}

async function sendReformChampionReportAcknowledgement(
  ctx: MutationCtx,
  {
    role,
    submittedBy,
    reportName,
    submittedAt,
  }: {
    role: string;
    submittedBy: Id<"users">;
    reportName: string;
    submittedAt: number;
  }
) {
  if (role !== "reform_champion") return;

  const user = await ctx.db.get(submittedBy) as Doc<"users"> | null;
  if (!user?.email) return;

  const firstName = user.firstName?.trim() || "Reform Champion";

  await ctx.scheduler.runAfter(0, internal.email.sendEmail, {
    to: user.email,
    subject: `PEBEC Received Your Report: ${reportName}`,
    html: buildReformChampionReportAckEmail({
      firstName,
      reportName,
      mdaName: user.mdaName,
      submittedAt,
    }),
  });
}
export const createReportTemplate = mutation({
  args: {
    title: v.string(),
    description: v.optional(v.string()),
    mdaName: v.optional(v.string()),
    role: v.union(
      v.literal("user"),
      v.literal("admin"),
      v.literal("mda"),
      v.literal("staff"),
      v.literal("reform_champion"),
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
    ),
    createdBy: v.id("users"),
    headers: v.array(v.object({
      name: v.string(),
      type: v.union(v.literal("text"), v.literal("number"), v.literal("textarea"), v.literal("dropdown"), v.literal("checkbox"), v.literal("date")),
      options: v.optional(v.array(v.string()))
    }))
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("report_templates", args);
    return {
      success: true
    };
  }
});
export const submitReport = mutation({
  args: {
    submittedBy: v.id("users"),
    role: v.union(
      v.literal("user"),
      v.literal("admin"),
      v.literal("mda"),
      v.literal("staff"),
      v.literal("reform_champion"),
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
    ),
    fileId: v.optional(v.id("_storage")),
    fileUrl: v.optional(v.string()),
    fileName: v.optional(v.string()),
    reportName: v.optional(v.string()),
    fileSize: v.optional(v.number()),
    templateId: v.optional(v.id("report_templates")),
    submittedAt: v.number(),
    reportPeriodMonth: v.optional(v.number()),
    reportPeriodYear: v.optional(v.number()),
    replaceReportId: v.optional(v.id("submitted_reports")),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.submittedBy);
    const mdaName = user?.mdaName ?? undefined;
    const submittedAt = Date.now();

    if (args.replaceReportId) {
      const existing = await ctx.db.get(args.replaceReportId);
      if (!existing || existing.isDraft) {
        throw new Error("Report to replace was not found.");
      }
      await assertCanModifyReport(ctx, args.submittedBy, existing);
      if (!isBfaReportName(existing.reportName)) {
        throw new Error("Only BFA reports can be replaced.");
      }
      await ctx.db.delete(args.replaceReportId);
    }

    const { replaceReportId: _replace, ...insertArgs } = args;

    await ctx.db.insert("submitted_reports", {
      ...insertArgs,
      mdaName,
      submittedAt,
    });
    await sendReformChampionReportAcknowledgement(ctx, {
      role: args.role,
      submittedBy: args.submittedBy,
      reportName: args.reportName ?? args.fileName ?? "Monthly Report",
      submittedAt,
    });
  }
});

export const getExistingBfaReportsForPeriod = query({
  args: {
    submittedBy: v.id("users"),
    reportPeriodMonth: v.number(),
    reportPeriodYear: v.number(),
  },
  handler: async (ctx, args) => {
    const reports = await listReportsForSubmitterScope(ctx, args.submittedBy);

    return reports
      .filter((r) => r.isDraft !== true && isBfaReportName(r.reportName))
      .filter((r) =>
        reportPeriodMatches(r, args.reportPeriodMonth, args.reportPeriodYear)
      )
      .map((r) => ({
        _id: r._id,
        reportName: r.reportName,
        fileName: r.fileName,
        submittedAt: r.submittedAt,
      }))
      .sort((a, b) => b.submittedAt - a.submittedAt);
  },
});

export const updateBfaReportPeriod = mutation({
  args: {
    reportId: v.id("submitted_reports"),
    reportPeriodMonth: v.number(),
    reportPeriodYear: v.number(),
  },
  handler: async (ctx, args) => {
    const admin = await getCurrentUserOrThrow(ctx);
    if (admin.role !== "admin") {
      throw new Error("Unauthorized: Only admins can edit report periods.");
    }

    if (args.reportPeriodMonth < 0 || args.reportPeriodMonth > 11) {
      throw new Error("Invalid report month.");
    }

    const report = await ctx.db.get(args.reportId);
    if (!report || report.isDraft) {
      throw new Error("Report not found.");
    }
    if (!isBfaReportName(report.reportName)) {
      throw new Error("Only BFA report periods can be edited.");
    }

    const reportName = formatBfaReportName(args.reportPeriodMonth, args.reportPeriodYear);

    await ctx.db.patch(args.reportId, {
      reportPeriodMonth: args.reportPeriodMonth,
      reportPeriodYear: args.reportPeriodYear,
      reportName,
    });

    return { success: true, reportName };
  },
});

export const getReportTemplates = query({
  args: {
    role: v.optional(v.union(
      v.literal("user"),
      v.literal("admin"),
      v.literal("mda"),
      v.literal("staff"),
      v.literal("reform_champion"),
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
    ))
  },
  handler: async (ctx, {
    role
  }) => {
    if (role) {
      return await ctx.db.query("report_templates").filter(q => q.eq(q.field("role"), role)).collect();
    }
    return await ctx.db.query("report_templates").collect();
  }
});

export const getSubmittedReports = query({
  args: v.object({}), // No submittedBy needed
  handler: async (ctx) => {
    const allReports = await ctx.db.query("submitted_reports").collect();
    // Filter out only drafts, keep everything else (including uploaded reports without isDraft field)
    return allReports.filter(report => report.isDraft !== true);
  },
});
export const deleteReportTemplate = mutation({
  args: {
    id: v.id("report_templates")
  },
  handler: async (ctx, {
    id
  }) => {
    await ctx.db.delete(id);
    return {
      success: true
    };
  }
});
export const deleteSubmittedReport = mutation({
  args: {
    id: v.id("submitted_reports")
  },
  handler: async (ctx, {
    id
  }) => {
    await ctx.db.delete(id);
    return {
      success: true
    };
  }
});
export const updateReportTemplate = mutation({
  args: {
    id: v.id("report_templates"),
    title: v.string(),
    description: v.optional(v.string()),
    mdaName: v.optional(v.string()),
    role: v.union(
      v.literal("user"),
      v.literal("admin"),
      v.literal("mda"),
      v.literal("staff"),
      v.literal("reform_champion"),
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
    ),
    headers: v.array(v.object({
      name: v.string(),
      type: v.union(v.literal("text"), v.literal("number"), v.literal("textarea"), v.literal("dropdown"), v.literal("checkbox"), v.literal("date")),
      options: v.optional(v.array(v.string()))
    }))
  },
  handler: async (ctx, {
    id,
    ...updates
  }) => {
    await ctx.db.patch(id, updates);
  }
});
export const getAllSubmittedReports = query({
  handler: async ctx => {
    const reports = await ctx.db.query("submitted_reports").collect();
    const enrichedReports = await Promise.all(reports.map(async report => {
      const user = await ctx.db.get(report.submittedBy);
      const fileUrl = report.fileId ? await ctx.storage.getUrl(report.fileId) : report.fileUrl || undefined;
      return {
        ...report,
        fileUrl,
        userName: user ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || "Unknown" : "Unknown",
        userImageUrl: user?.imageUrl ?? undefined,
        mdaName: user?.mdaName ?? report.mdaName ?? "Unknown"
      };
    }));
    return enrichedReports;
  }
});
export const getReportsByUser = query({
  handler: async ctx => {
    const user = await getCurrentUserOrThrow(ctx);
    return await listReportsForSubmitterScope(ctx, user._id);
  }
});
export const submitInternalReport = mutation({
  args: {
    templateId: v.id("report_templates"),
    submittedBy: v.id("users"),
    role: v.union(
      v.literal("user"),
      v.literal("admin"),
      v.literal("mda"),
      v.literal("staff"),
      v.literal("reform_champion"),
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
    ),
    data: v.array(v.array(v.string())),
    reportName: v.optional(v.string())
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.submittedBy);
    const mdaName = user?.mdaName ?? undefined;
    const submittedAt = Date.now();
    const template = await ctx.db.get(args.templateId);
    await ctx.db.insert("submitted_reports", {
      templateId: args.templateId,
      submittedBy: args.submittedBy,
      role: args.role,
      data: args.data,
      mdaName,
      submittedAt,
      isDraft: false,
      reportName: args.reportName
    });
    await sendReformChampionReportAcknowledgement(ctx, {
      role: args.role,
      submittedBy: args.submittedBy,
      reportName: args.reportName ?? template?.title ?? "Monthly Report",
      submittedAt,
    });
  }
});

// Save draft report
export const saveDraftReport = mutation({
  args: {
    templateId: v.id("report_templates"),
    submittedBy: v.id("users"),
    role: v.union(
      v.literal("user"),
      v.literal("admin"),
      v.literal("mda"),
      v.literal("staff"),
      v.literal("reform_champion"),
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
    ),
    data: v.array(v.array(v.string())),
    draftId: v.optional(v.id("submitted_reports"))
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.submittedBy);
    const mdaName = user?.mdaName ?? undefined;
    const now = Date.now();
    
    if (args.draftId) {
      const existingDraft = await ctx.db.get(args.draftId);
      if (!existingDraft || existingDraft.isDraft !== true) {
        throw new Error("Draft not found");
      }
      await assertCanModifyReport(ctx, args.submittedBy, existingDraft);
      // Update existing draft (any same-MDA reform champion may continue it)
      await ctx.db.patch(args.draftId, {
        data: args.data,
        updatedAt: now
      });
      return args.draftId;
    } else {
      // Create new draft
      const draftId = await ctx.db.insert("submitted_reports", {
        templateId: args.templateId,
        submittedBy: args.submittedBy,
        role: args.role,
        data: args.data,
        mdaName,
        submittedAt: now,
        updatedAt: now,
        isDraft: true
      });
      return draftId;
    }
  }
});

// Get draft reports for a user (MDA-scoped for reform champions)
export const getDraftReports = query({
  args: {
    submittedBy: v.id("users"),
    templateId: v.optional(v.id("report_templates"))
  },
  handler: async (ctx, { submittedBy, templateId }) => {
    const reports = await listReportsForSubmitterScope(ctx, submittedBy);
    const drafts = reports.filter((report) => report.isDraft === true);
    
    if (templateId) {
      return drafts.filter(draft => draft.templateId === templateId);
    }
    
    return drafts;
  }
});

// Submit draft as final report
export const submitDraftReport = mutation({
  args: {
    draftId: v.id("submitted_reports")
  },
  handler: async (ctx, { draftId }) => {
    const actor = await getCurrentUserOrThrow(ctx);
    const draft = await ctx.db.get(draftId);
    if (!draft || draft.isDraft !== true) throw new Error("Draft not found");
    await assertCanModifyReport(ctx, actor._id, draft);

    const submittedAt = Date.now();
    await ctx.db.patch(draftId, {
      isDraft: false,
      submittedAt,
      updatedAt: submittedAt,
      // Keep original submittedBy for audit; stamp MDA if missing
      ...(actor.mdaName && !draft.mdaName ? { mdaName: actor.mdaName } : {}),
    });

    const template = draft.templateId ? await ctx.db.get(draft.templateId) : null;
    await sendReformChampionReportAcknowledgement(ctx, {
      role: draft.role,
      submittedBy: actor._id,
      reportName: draft.reportName ?? template?.title ?? "Monthly Report",
      submittedAt,
    });
  }
});

// Delete draft
export const deleteDraftReport = mutation({
  args: {
    draftId: v.id("submitted_reports")
  },
  handler: async (ctx, { draftId }) => {
    const actor = await getCurrentUserOrThrow(ctx);
    const draft = await ctx.db.get(draftId);
    if (!draft || draft.isDraft !== true) throw new Error("Draft not found");
    await assertCanModifyReport(ctx, actor._id, draft);
    await ctx.db.delete(draftId);
  }
});
export const getSubmittedInternalReports = query({
  args: {
    submittedBy: v.id("users")
  },
  handler: async (ctx, {
    submittedBy
  }) => {
    const allReports = await listReportsForSubmitterScope(ctx, submittedBy);
    // Filter out only drafts, keep everything else (including uploaded reports without isDraft field)
    const nonDraftReports = allReports.filter(report => report.isDraft !== true);
    const enrichedReports = await Promise.all(nonDraftReports.map(async report => {
      const fileUrl = report.fileId ? await ctx.storage.getUrl(report.fileId) : report.fileUrl || undefined;
      return {
        ...report,
        fileUrl
      };
    }));
    return enrichedReports;
  }
});
export const generateUploadUrl = mutation({
  handler: async ctx => {
    return await ctx.storage.generateUploadUrl();
  }
});
// export const getAvailableReports = query({
//   args: {
//     role: v.union(
//       v.literal("user"),
//       v.literal("admin"),
//       v.literal("mda"),
//       v.literal("staff"),
//       v.literal("reform_champion"),
//       v.literal("federal"),
//       v.literal("saber_agent"),
//       v.literal("deputies"),
//       v.literal("magistrates"),
//       v.literal("state_governor"),
//       v.literal("president"),
//       v.literal("vice_president"),
//       v.literal("world_bank")
//     )
//   },
//   handler: async (ctx, {
//     role
//   }) => {
//     return await ctx.db.query("report_templates").filter(q => q.eq(q.field("role"), role)).collect();
//   }
// });
// export const getAvailableReports = query({
//   args: {
//     role: v.union(
//       v.literal("user"),
//       v.literal("admin"),
//       v.literal("mda"),
//       v.literal("staff"),
//       v.literal("reform_champion"),
//       v.literal("federal"),
//       v.literal("saber_agent"),
//       v.literal("deputies"),
//       v.literal("magistrates"),
//       v.literal("state_governor"),
//       v.literal("president"),
//       v.literal("vice_president"),
//       v.literal("world_bank")
//     ),
//     userId: v.id("users")
//   },
//   handler: async (ctx, { role, userId }) => {
//     const user = await ctx.db.get(userId);
//     if (!user) throw new Error("User not found");

//     const baseQuery = ctx.db.query("report_templates").filter(q => q.eq(q.field("role"), role));

//     if (["mda", "reform_champion"].includes(role)) {
//       return await baseQuery
//         .filter(q => q.eq(q.field("mdaName"), user.mdaName))
//         .collect();
//     }

//     return await baseQuery.collect();
//   }
// });
export const getAvailableReports = query({
  args: {
    role: v.union(
      v.literal("user"),
      v.literal("admin"),
      v.literal("mda"),
      v.literal("staff"),
      v.literal("reform_champion"),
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
    ),
    userId: v.optional(v.id("users"))
  },
  handler: async (ctx, { role, userId }) => {
    const baseQuery = ctx.db.query("report_templates").filter(q =>
      q.eq(q.field("role"), role)
    );

    if (["mda", "reform_champion"].includes(role)) {
      if (!userId) throw new Error("User ID is required for MDA roles");
      const user = await ctx.db.get(userId);
      if (!user || !user.mdaName) throw new Error("User MDA not found");
      return await baseQuery.filter(q => q.eq(q.field("mdaName"), user.mdaName)).collect();
    }

    return await baseQuery.collect();
  }
});


export const getAvailableReportsforAdmin = query({
  args: {
    role: v.optional(v.union(
      v.literal("user"),
      v.literal("admin"),
      v.literal("mda"),
      v.literal("staff"),
      v.literal("reform_champion"),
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
      v.literal("field_monitor"),
      v.literal("all")
    ))
  },
  handler: async (ctx, {
    role
  }) => {
    console.log("Fetching reports for role:", role);
    if (!role || role === "all") {
      return await ctx.db.query("report_templates").collect();
    }
    return await ctx.db.query("report_templates").filter(q => q.or(q.eq("role", role), q.eq("role", "all"))).collect();
  }
});
export const getSubmittedReportsByDateRange = query({
  args: {
    submittedBy: v.id("users"),
    startDate: v.number(),
    endDate: v.number()
  },
  handler: async (ctx, args) => {
    return await ctx.db.query("submitted_reports").filter(q => q.eq(q.field("submittedBy"), args.submittedBy)).filter(q => q.and(q.gte(q.field("submittedAt"), args.startDate), q.lte(q.field("submittedAt"), args.endDate))).collect();
  }
});
export const getStorageUrl = mutation({
  args: {
    storageId: v.id("_storage")
  },
  handler: async (ctx, {
    storageId
  }) => {
    const url = await ctx.storage.getUrl(storageId);
    if (!url) return null;
    // Indexed lookup — previously .filter scanned all uploaded_files (~64GB I/O).
    const fileRecord = await ctx.db
      .query("uploaded_files")
      .withIndex("byStorageId", (q) => q.eq("storageId", storageId))
      .first();
    return {
      url,
      fileName: fileRecord?.fileName || "downloaded_file"
    };
  }
});
export const getReportsByTemplateAndDateRange = query({
  args: {
    templateId: v.id("report_templates"),
    fromDate: v.number(),
    toDate: v.number()
  },
  handler: async (ctx, {
    templateId,
    fromDate,
    toDate
  }) => {
    const reports = await ctx.db.query("submitted_reports").withIndex("byTemplate", q => q.eq("templateId", templateId)).collect();
    return reports.filter(r => r.submittedAt >= fromDate && r.submittedAt <= toDate);
  }
});
export const getBFAReports = query({
  args: {},
  handler: async ctx => {
    const user = await getCurrentUserOrThrow(ctx);
    if (user.role !== "reform_champion") {
      throw new Error("Unauthorized Access: Only Reform Champions users can view BFA Reports.");
    }
    const reports = await ctx.db.query("submitted_reports").filter(q => q.eq(q.field("reportName"), "BFA Report")).collect();
    const enriched = await Promise.all(reports.map(async report => {
      const user = await ctx.db.get(report.submittedBy);
      const fileUrl = report.fileId ? await ctx.storage.getUrl(report.fileId) : report.fileUrl || undefined;
      return {
        ...report,
        userName: user ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || "Unknown" : "Unknown",
        mdaName: user?.mdaName ?? report.mdaName ?? "Unknown",
        state: user?.state ?? "Unknown",
        fileUrl
      };
    }));
    return enriched;
  }
});
export const getDeputyReports = query({
  handler: async ctx => {
    const all = await ctx.db.query("submitted_reports").collect();
    const filtered = all.filter(r => r.role === "deputies");
    return await Promise.all(filtered.map(async report => {
      const user = await ctx.db.get(report.submittedBy);
      const fileUrl = report.fileId ? await ctx.storage.getUrl(report.fileId) : report.fileUrl || undefined;
      return {
        ...report,
        fileUrl,
        userName: user ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() : "Unknown",
        userImageUrl: user?.imageUrl ?? undefined,
        mdaName: user?.mdaName ?? "Unknown",
        state: user?.state ?? "Unknown"
      };
    }));
  }
});
export const getMagistratesReports = query({
  handler: async ctx => {
    const all = await ctx.db.query("submitted_reports").collect();
    const filtered = all.filter(r => r.role === "magistrates");
    return await Promise.all(filtered.map(async report => {
      const user = await ctx.db.get(report.submittedBy);
      const fileUrl = report.fileId ? await ctx.storage.getUrl(report.fileId) : report.fileUrl || undefined;
      return {
        ...report,
        fileUrl,
        userName: user ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() : "Unknown",
        userImageUrl: user?.imageUrl ?? undefined,
        mdaName: user?.mdaName ?? "Unknown",
        state: user?.state ?? "Unknown"
      };
    }));
  }
});
export const getSubmittedReportsWithState = query({
  handler: async ctx => {
    const reports = await ctx.db.query("submitted_reports").collect();
    return await Promise.all(reports.map(async report => {
      const user = await ctx.db.get(report.submittedBy);
      return {
        ...report,
        userName: user ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() : "Unknown",
        state: user?.state ?? "Unknown",
        mdaName: user?.mdaName ?? "Unknown"
      };
    }));
  }
});

// Submit large report as file instead of array data
export const submitLargeReport = mutation({
  args: {
    templateId: v.id("report_templates"),
    submittedBy: v.id("users"),
    role: v.union(
      v.literal("user"),
      v.literal("admin"),
      v.literal("mda"),
      v.literal("staff"),
      v.literal("reform_champion"),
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
    ),
    fileId: v.id("_storage"),
    fileName: v.string(),
    fileSize: v.number(),
    reportName: v.optional(v.string()),
    totalRows: v.number()
  },
  handler: async (ctx, args) => {
    if (args.role === "reform_champion" && !isAllowedReformChampionUpload(args.fileName)) {
      throw new Error(reformChampionUploadRejectedMessage(args.fileName));
    }

    const user = await ctx.db.get(args.submittedBy);
    const mdaName = user?.mdaName ?? undefined;
    const submittedAt = Date.now();
    const template = await ctx.db.get(args.templateId);
    await ctx.db.insert("submitted_reports", {
      templateId: args.templateId,
      submittedBy: args.submittedBy,
      role: args.role,
      data: [], // Empty data since we're using file
      mdaName,
      submittedAt,
      isDraft: false,
      reportName: args.reportName,
      fileId: args.fileId,
      fileName: args.fileName,
      fileSize: args.fileSize,
      totalRows: args.totalRows
    });
    await sendReformChampionReportAcknowledgement(ctx, {
      role: args.role,
      submittedBy: args.submittedBy,
      reportName: args.reportName ?? template?.title ?? args.fileName ?? "Monthly Report",
      submittedAt,
    });
  }
});