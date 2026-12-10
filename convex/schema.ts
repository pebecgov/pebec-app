// 🚨 This project contains licensed components. Unauthorized use outside this project is prohibited and may result in legal action.
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { ingestionProcessingMetadataValidator } from "../lib/ingestionProcessingMetadata";
export default defineSchema({
  users: defineTable({
    email: v.string(),
    clerkUserId: v.string(),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    phoneNumber: v.optional(v.string()),
    state: v.optional(v.string()),
    address: v.optional(v.string()),
    businessName: v.optional(v.string()),
    industry: v.optional(v.string()),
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
    )),
    jobTitle: v.optional(v.string()),
    roleRequest: v.optional(v.object({
      requestedRole: v.string(),
      mdaName: v.optional(v.string()),
      mdaId: v.optional(v.id("mdas")),
      jobTitle: v.optional(v.string()),
      state: v.optional(v.string()),
      address: v.optional(v.string()),
      firstName: v.optional(v.string()),
      lastName: v.optional(v.string()),
      phoneNumber: v.optional(v.string()),
      status: v.union(v.literal("pending"), v.literal("approved"), v.literal("rejected")),
      submittedAt: v.number()
    })),
    mdaId: v.optional(v.id("mdas")),
    mdaName: v.optional(v.string()),
    locationId: v.optional(v.id("locations")),
    permissions: v.optional(v.array(v.string())),
    staffStream: v.optional(v.string()),
    ecConfirmed: v.optional(v.boolean()),
    roleApprovalHistory: v.optional(v.array(v.object({
      adminId: v.id("users"),
      adminName: v.optional(v.string()),
      approvedAt: v.number(),
      role: v.optional(v.string()),
      mdaName: v.optional(v.string())
    }))),
    searchText: v.optional(v.string()),
  })
    .index("byClerkUserId", ["clerkUserId"])
    .index("byRole", ["role"])
    .index("byMdaId", ["mdaId"])
    .index("byState", ["state"])
    .index("byEmail", ["email"])
    .index("byLocation", ["locationId"])
    .searchIndex("search_users", {
      searchField: "searchText",
      filterFields: ["role", "staffStream", "mdaName"],
    }),
  locations: defineTable({
    name: v.string(),
    state: v.string(),
    type: v.union(v.literal("airport"), v.literal("other")),
    active: v.boolean(),
    createdAt: v.number(),
  }).index("byState", ["state"]),
  mdas: defineTable({
    name: v.string(),
    description: v.optional(v.string()),
    email: v.optional(v.string()),
    phoneNumber: v.optional(v.string()),
    assignedUsers: v.array(v.id("users")),
    createdAt: v.number()
  }).index("byName", ["name"]),

  // New table for scoring history
  mda_scoring_history: defineTable({
    mdaId: v.optional(v.id("mdas")),
    mdaName: v.string(),
    scoringPeriod: v.string(), // e.g., "Q1 2025", "Monthly"
    scoredBy: v.id("users"), // Admin who did the scoring
    scoredAt: v.number(),
    // Individual metric scores
    serviceLevelAgreementScore: v.number(),
    mysteryShoppingScore: v.number(),
    controversialScore: v.number(),
    innovationScore: v.number(),
    stakeholderEngagementScore: v.number(),
    transparencyScore: v.number(),
    reportGovernanceResolutionScore: v.number(),
    monthlyReportSubmissionScore: v.number(),
    timelinessInSubmittingScore: v.number(),
    othersScore: v.optional(v.number()),
    penaltiesScore: v.optional(v.number()),
    bonusesScore: v.optional(v.number()),
    // Total scores
    totalScore: v.number(),
    totalPercentage: v.number(),
    maxPossiblePoints: v.optional(v.number()), // 100 or 85 (when Report Gov Resolution is skipped)
    scoringMethod: v.optional(v.string()), // "standard" or "skip_reportgov"
    grade: v.string(), // A, B, C, D, F
    status: v.string(), // Compliant, Non-Compliant
    // Performance data at time of scoring
    totalTickets: v.number(),
    resolvedTickets: v.number(),
    averageResponseTime: v.number(),
    averageResolutionTime: v.number(),
    resolutionRate: v.number(),
    // Notes and comments
    notes: v.optional(v.string()),
    recommendations: v.optional(v.string())
  }).index("byMda", ["mdaId"]).index("byMdaName", ["mdaName"]).index("byPeriod", ["scoringPeriod"]).index("byDate", ["scoredAt"]),

  mda_scorecard_entries: defineTable({
    mdaName: v.string(),
    scoringPeriod: v.string(),
    systemTotalTickets: v.number(),
    systemResolvedTickets: v.number(),
    manualTotalTickets: v.number(),
    manualResolvedTickets: v.number(),
    totalTickets: v.number(),
    resolvedTickets: v.number(),
    resolvedRate: v.number(),
    scorePercentage: v.number(),
    calculatedBy: v.id("users"),
    calculatedAt: v.number()
  }).index("byPeriod", ["scoringPeriod"]).index("byMdaPeriod", ["mdaName", "scoringPeriod"]),

  // New tables for dynamic scoring (2026+)
  saved_others_data: defineTable({
    mdaName: v.string(),
    scoringPeriod: v.string(),
    values: v.any(), // Record<itemId, boolean | number>
    scores: v.any(), // Record<itemId, number>
    totalScore: v.number(),
    updatedAt: v.number()
  }).index("byMdaPeriod", ["mdaName", "scoringPeriod"])
    .index("byPeriod", ["scoringPeriod"]),

  saved_penalties_data: defineTable({
    mdaName: v.string(),
    scoringPeriod: v.string(),
    values: v.any(), // Record<penaltyId, boolean>
    totalPenalty: v.number(),
    updatedAt: v.number()
  }).index("byMdaPeriod", ["mdaName", "scoringPeriod"])
    .index("byPeriod", ["scoringPeriod"]),

  saved_bonuses_data: defineTable({
    mdaName: v.string(),
    scoringPeriod: v.string(),
    values: v.any(), // Record<bonusId, boolean>
    totalBonus: v.number(),
    updatedAt: v.number()
  }).index("byMdaPeriod", ["mdaName", "scoringPeriod"])
    .index("byPeriod", ["scoringPeriod"]),

  // Per-MDA metric exclusions by year (supports partial exclusions, e.g. Efficiency only).
  mda_metric_exclusions: defineTable({
    year: v.number(),
    mdaName: v.string(),
    excludedMetrics: v.array(v.string()),
    updatedAt: v.number(),
    updatedBy: v.id("users")
  }).index("byYear", ["year"]).index("byYearMda", ["year", "mdaName"]),

  /**
   * Admin-controlled public tracker badge for a metric in a scoring period.
   * fullyScored=false → show "Not scored fully" even when partial scores exist.
   */
  bfa_metric_tracker_status: defineTable({
    year: v.number(),
    scoringPeriod: v.string(),
    metricKey: v.string(), // e.g. "mystery", "others:itemId", "sla"
    metricLabel: v.string(),
    fullyScored: v.boolean(),
    updatedAt: v.number(),
    updatedBy: v.id("users"),
  })
    .index("byPeriod", ["scoringPeriod"])
    .index("byPeriodAndMetric", ["scoringPeriod", "metricKey"])
    .index("byYear", ["year"]),

  // New table for monthly report tracking
  mda_monthly_reports: defineTable({
    mdaId: v.id("mdas"),
    mdaName: v.string(),
    month: v.string(), // e.g., "January 2025"
    year: v.number(),
    deadline: v.number(), // timestamp
    submittedDate: v.optional(v.number()), // timestamp when submitted
    submitted: v.boolean(),
    onTime: v.boolean(),
    reportFileId: v.optional(v.id("_storage")),
    reportFileName: v.optional(v.string()),
    submittedBy: v.optional(v.id("users")),
    status: v.union(v.literal("pending"), v.literal("submitted"), v.literal("late"), v.literal("overdue")),
    notes: v.optional(v.string())
  }).index("byMda", ["mdaId"]).index("byMonth", ["month", "year"]).index("byStatus", ["status"]),

  // Public tracker snapshot of monthly BFA report compliance (refreshed on the 30th)
  mda_report_compliance_snapshots: defineTable({
    year: v.number(),
    refreshedAt: v.number(),
    mdaName: v.string(),
    submitted: v.number(),
    due: v.number(),
    outstanding: v.number(),
    months: v.array(v.object({
      month: v.number(),
      year: v.number(),
      monthName: v.string(),
      status: v.union(
        v.literal("submitted"),
        v.literal("outstanding"),
        v.literal("upcoming")
      ),
      submitted: v.boolean(),
      onTime: v.optional(v.boolean())
    }))
  }).index("byYear", ["year"]).index("byYearMda", ["year", "mdaName"]),

  // SLA/BFA Excel processing outcome per MDA per reporting month (linked to submitted_reports)
  mda_report_ingestion_status: defineTable({
    submittedReportId: v.optional(v.id("submitted_reports")),
    mdaName: v.string(),
    reportPeriodMonth: v.number(),
    reportPeriodYear: v.number(),
    status: v.union(
      v.literal("pending"),
      v.literal("success"),
      v.literal("partial_success"),
      v.literal("failed")
    ),
    failureType: v.optional(
      v.union(
        v.literal("header_row_not_found"),
        v.literal("submission_date_column_missing"),
        v.literal("completion_date_column_missing"),
        v.literal("timeline_column_missing"),
        v.literal("unparseable_dates"),
        v.literal("insufficient_valid_rows"),
        v.literal("empty_file"),
        v.literal("unsupported_format"),
        v.literal("processing_timeout"),
        v.literal("cancelled"),
        v.literal("unknown")
      )
    ),
    failureDetail: v.optional(v.string()),
    invalidDateRowCount: v.optional(v.number()),
    validRowCount: v.optional(v.number()),
    totalRowCount: v.optional(v.number()),
    validRowPercent: v.optional(v.number()),
    skippedBlankRowCount: v.optional(v.number()),
    processedAt: v.optional(v.number()),
    pendingStartedAt: v.optional(v.number()),
    checkRunId: v.optional(v.string()),
    processingMetadata: v.optional(ingestionProcessingMetadataValidator),
  })
    .index("by_mda_period", ["mdaName", "reportPeriodYear", "reportPeriodMonth"])
    .index("by_submitted_report", ["submittedReportId"])
    .index("by_status", ["status"])
    .index("by_check_run", ["checkRunId"])
    .index("by_period", ["reportPeriodYear", "reportPeriodMonth"]),

  mda_report_ingestion_runs: defineTable({
    checkRunId: v.string(),
    fromMonthValue: v.string(),
    toMonthValue: v.string(),
    status: v.union(v.literal("running"), v.literal("cancelled"), v.literal("completed")),
    queuedCount: v.number(),
    startedAt: v.number(),
    cancelledAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
  }).index("by_check_run", ["checkRunId"]),

  tickets: defineTable({
    title: v.string(),
    description: v.string(),
    resolvedByAdmin: v.optional(v.boolean()),
    businessName: v.optional(v.string()),
    ticketNumber: v.string(),
    status: v.union(v.literal("open"), v.literal("in_progress"), v.literal("resolved"), v.literal("closed")),
    createdBy: v.id("users"),
    assignedMDA: v.optional(v.id("mdas")),
    assignedAgent: v.optional(v.id("users")),
    fullName: v.string(),
    email: v.string(),
    phoneNumber: v.string(),
    incidentDate: v.number(),
    location: v.optional(v.string()),
    state: v.string(),
    address: v.string(),
    supportingDocuments: v.optional(v.array(v.id("_storage"))),
    createdAt: v.number(),
    updatedAt: v.number(),
    resolutionNote: v.optional(v.string()),
    firstResponseAt: v.optional(v.number()),
    reassignedAt: v.optional(v.number()),
    lastCreatorReminderSentAt: v.optional(v.number()), // Track when last reminder was sent to ticket creator
    // AI-assisted MDA routing (optional; present on tickets processed by AI matching)
    aiConfidence: v.optional(v.number()),
    aiResult: v.optional(v.string()),
    aiStatus: v.optional(v.string()),
    explanation: v.optional(v.string()),
    nextSteps: v.optional(v.string()),
    processedAt: v.optional(v.number()),
    source: v.optional(
      v.union(
        v.literal("web"),
        v.literal("whatsapp"),
        v.literal("field_monitor"),
      ),
    ),
    whatsappPhone: v.optional(v.string()),
    submittedByFieldMonitorId: v.optional(v.id("users")),
    locationId: v.optional(v.id("locations")),
    trackingToken: v.optional(v.string()),
    clientId: v.optional(v.string()),
    escalatedFromFeedbackId: v.optional(v.id("citizen_feedback")),
  })
    .index("byUser", ["createdBy"])
    .index("byMDA", ["assignedMDA"])
    .index("byStatus", ["status"])
    .index("byTicketNumber", ["ticketNumber"])
    .index("byWhatsappPhone", ["whatsappPhone"])
    .index("byCreatedAt", ["createdAt"])
    .index("byTrackingToken", ["trackingToken"])
    .index("byClientId", ["clientId"])
    .index("byFieldMonitor", ["submittedByFieldMonitorId"]),
  citizen_feedback: defineTable({
    type: v.union(v.literal("positive"), v.literal("negative")),
    citizenName: v.string(),
    citizenEmail: v.string(),
    citizenPhone: v.string(),
    consentGiven: v.boolean(),
    mdaId: v.optional(v.id("mdas")),
    description: v.string(),
    attachments: v.array(v.id("_storage")),
    locationId: v.id("locations"),
    submittedByFieldMonitorId: v.id("users"),
    clientId: v.string(),
    status: v.union(
      v.literal("new"),
      v.literal("escalated"),
      v.literal("dismissed"),
    ),
    escalatedTicketId: v.optional(v.id("tickets")),
    createdAt: v.number(),
  })
    .index("byMonitor", ["submittedByFieldMonitorId"])
    .index("byLocation", ["locationId"])
    .index("byClientId", ["clientId"])
    .index("byMda", ["mdaId"])
    .index("byStatus", ["status"]),
  whatsapp_sessions: defineTable({
    phone: v.string(),
    step: v.union(
      v.literal("idle"),
      v.literal("collect_language"),
      v.literal("awaiting_complaint"),
      v.literal("collect_zone"),
      v.literal("collect_name"),
      v.literal("collect_state"),
      v.literal("collect_mda"),
      v.literal("confirm_mda"),
      v.literal("collect_title"),
      v.literal("collect_description"),
      v.literal("collect_incident_date"),
      v.literal("follow_up_select"),
      v.literal("follow_up_ticket"),
      v.literal("follow_up_view"),
      v.literal("follow_up_reply"),
      v.literal("follow_up_attach"),
      v.literal("status_select"),
      v.literal("ticket_select"),
      v.literal("collect_evidence")
    ),
    language: v.optional(
      v.union(
        v.literal("en"),
        v.literal("ha"),
        v.literal("ig"),
        v.literal("yo")
      )
    ),
    draft: v.object({
      fullName: v.optional(v.string()),
      zone: v.optional(v.string()),
      state: v.optional(v.string()),
      assignedMDA: v.optional(v.string()),
      mdaMatches: v.optional(v.array(v.string())),
      title: v.optional(v.string()),
      description: v.optional(v.string()),
      fileIds: v.optional(v.array(v.id("_storage"))),
      incidentDate: v.optional(v.number()),
    }),
    activeTicketId: v.optional(v.id("tickets")),
    lastInboundAt: v.number(),
    updatedAt: v.number()
  }).index("byPhone", ["phone"]),

  whatsapp_inbound_messages: defineTable({
    messageSid: v.string(),
    phone: v.string(),
    reply: v.string(),
    createdAt: v.number()
  }).index("byMessageSid", ["messageSid"]),

  whatsapp_outbound: defineTable({
    phone: v.string(),
    ticketId: v.optional(v.id("tickets")),
    kind: v.union(
      v.literal("status"),
      v.literal("needs_info"),
      v.literal("rate_limited"),
      v.literal("skipped_policy"),
    ),
    channel: v.union(
      v.literal("session"),
      v.literal("template"),
      v.literal("none"),
    ),
    sent: v.boolean(),
    error: v.optional(v.string()),
    bodyPreview: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("byPhone_createdAt", ["phone", "createdAt"])
    .index("byTicket_createdAt", ["ticketId", "createdAt"]),

  ticket_comments: defineTable({
    content: v.string(),
    ticketId: v.id("tickets"),
    authorId: v.optional(v.id("users")),
    clerkUserId: v.optional(v.string()),
    authorName: v.optional(v.string()),
    authorImage: v.optional(v.string()),
    createdAt: v.number(),
    fileIds: v.optional(v.array(v.id("_storage"))),
    /** Opt-in push to citizen WhatsApp ("needs info" / citizen update). */
    notifyWhatsApp: v.optional(v.boolean()),
  }).index("byTicket", ["ticketId"]),
  ticket_internal_notes: defineTable({
    content: v.string(),
    ticketId: v.id("tickets"),
    authorId: v.id("users"),
    authorName: v.string(),
    authorRole: v.string(),
    createdAt: v.number()
  }).index("byTicket", ["ticketId"]).index("byAuthor", ["authorId"]),
  images: defineTable({
    storageId: v.id("_storage"),
    ticketId: v.optional(v.id("tickets")),
    uploadedBy: v.id("users")
  }),
  posts: defineTable({
    title: v.string(),
    slug: v.string(),
    excerpt: v.string(),
    content: v.string(),
    coverImageId: v.optional(v.id("_storage")), // Main/featured image (for backward compatibility and thumbnail)
    galleryImages: v.optional(v.array(v.id("_storage"))), // Array of images for carousel
    authorId: v.id("users"),
    likes: v.number(),
    publishedDate: v.optional(v.number()), // Date the article was published/occurred, not when created
    homePageOrder: v.optional(v.number()) // Order for displaying on home page (lower numbers appear first)
  }).index("bySlug", ["slug"]).index("byHomePageOrder", ["homePageOrder"]),
  notifications: defineTable({
    userId: v.optional(v.id("users")),
    ticketId: v.optional(v.id("tickets")),
    meetingId: v.optional(v.id("meetings")),
    taskId: v.optional(v.id("tasks")),
    postId: v.optional(v.id("posts")),
    businessLetterId: v.optional(v.id("business_letters")),
    dmoReportId: v.optional(v.id("dmo_reports")),
    message: v.string(),
    isRead: v.boolean(),
    eventId: v.optional(v.id("events")),
    createdAt: v.number(),
    type: v.string(),
    // DLI reminder specific fields
    actionUrl: v.optional(v.string()),
    dliCategory: v.optional(v.string()),
    dliDeadline: v.optional(v.number()),
    dliItemName: v.optional(v.string()),
    reminderDate: v.optional(v.number()),
    style: v.optional(v.string()),
    metadata: v.optional(v.object({
      daysRemaining: v.optional(v.number()),
      deadline: v.optional(v.string()),
      state: v.optional(v.string()),
      status: v.optional(v.string()),
      reminderType: v.optional(v.string()),
      reportId: v.optional(v.string()),
      submittedBy: v.optional(v.string()),
      assessment: v.optional(v.string()),
      assessedBy: v.optional(v.string())
    }))
  }).index("byUser", ["userId"]).index("byUserAndIsRead", ["userId", "isRead"]).index("byType", ["type"]).index("byMeeting", ["meetingId"]).index("byTicket", ["ticketId"]).index("byTask", ["taskId"]).index("byUserAndTicket", ["userId", "ticketId"]).index("byDmoReport", ["dmoReportId"]),
  comments: defineTable({
    content: v.string(),
    postId: v.id("posts"),
    authorId: v.optional(v.id("users")),
    guestName: v.optional(v.string()),
    createdAt: v.number()
  }).index("byPost", ["postId"]),
  // Messaging System Tables
  conversations: defineTable({
    participants: v.array(v.id("users")), // Array of user IDs in the conversation
    lastMessageAt: v.number(), // Timestamp of the last message
    lastMessage: v.optional(v.string()), // Preview of the last message
    lastMessageSender: v.optional(v.id("users")), // Who sent the last message
    unreadCounts: v.optional(v.record(v.string(), v.number())), // userId -> unread messages in this conversation
    createdAt: v.number(),
    updatedAt: v.number()
  }).index("byParticipant", ["participants"]).index("byLastMessageAt", ["lastMessageAt"]),

  messages: defineTable({
    conversationId: v.id("conversations"),
    senderId: v.id("users"),
    content: v.string(), // This will store the encrypted message
    messageType: v.union(v.literal("text"), v.literal("image"), v.literal("file")),
    fileId: v.optional(v.id("_storage")), // For file/image messages
    fileName: v.optional(v.string()), // Original filename for file messages
    fileSize: v.optional(v.number()), // File size in bytes
    isRead: v.boolean(),
    readAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()), // Timestamp when message was last updated
    isEncrypted: v.optional(v.boolean()) // Flag to indicate if message is encrypted
  }).index("byConversation", ["conversationId"]).index("bySender", ["senderId"]).index("byCreatedAt", ["createdAt"]).index("byConversationAndRead", ["conversationId", "isRead"]).index("byConversationAndSender", ["conversationId", "senderId"]),

  message_read_status: defineTable({
    messageId: v.id("messages"),
    userId: v.id("users"),
    readAt: v.number()
  }).index("byMessage", ["messageId"]).index("byUser", ["userId"]),

  user_activity: defineTable({
    userId: v.id("users"),
    activityType: v.union(
      v.literal("login"),
      v.literal("page_view"),
      v.literal("action"),
      v.literal("logout")
    ),
    page: v.optional(v.string()),
    action: v.optional(v.string()),
    metadata: v.optional(v.object({
      userAgent: v.optional(v.string()),
      ipAddress: v.optional(v.string()),
      sessionDuration: v.optional(v.number()),
      staffStream: v.optional(v.string()),
      elementType: v.optional(v.string()),
      elementText: v.optional(v.string()),
      formName: v.optional(v.string()),
      messageType: v.optional(v.string()),
      hasFile: v.optional(v.boolean()),
      letterName: v.optional(v.string())
    })),
    timestamp: v.number()
  }).index("byUser", ["userId"]).index("byActivityType", ["activityType"]).index("byTimestamp", ["timestamp"])
  ,
  events: defineTable({
    title: v.string(),
    description: v.string(),
    eventDate: v.number(),
    registrationDeadline: v.optional(v.number()), // When registration closes (defaults to event date if not set)
    location: v.string(),
    host: v.string(),
    coverImageId: v.optional(v.id("_storage")),
    createdBy: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
    eventType: v.union(v.literal("vip"), v.literal("general"), v.literal("vip_and_general")),
    vipAccessCode: v.optional(v.string()),
    ticketLimit: v.optional(v.number()),
    vipTicketLimit: v.optional(v.number()),
    generalTicketLimit: v.optional(v.number()),
    signUpsDisabled: v.optional(v.boolean()),
    isVip: v.optional(v.boolean()),
    isSaberEvent: v.optional(v.boolean()),
    customUrl: v.optional(v.string()),
    isSpecialEvent: v.optional(v.boolean()), // Flag for special events with advanced forms
    hideOrganizationDesignation: v.optional(v.boolean()), // When true, registration form does not show org/designation (use form questions instead)
    requiresEligibilityModal: v.optional(v.boolean()) // When true, show participant info + foreign ownership pop-up before main form (e.g. Foreign Direct Investors Roundtable)
  }).index("byCreatedBy", ["createdBy"]).index("bySaberEvent", ["isSaberEvent"]).index("byCustomUrl", ["customUrl"]).index("bySpecialEvent", ["isSpecialEvent"]),
  // Submissions from the eligibility pop-up (participant info + foreign ownership); status: eligible = can proceed, pending_review = holding message
  event_eligibility_submissions: defineTable({
    eventId: v.id("events"),
    fullName: v.string(),
    companyName: v.string(),
    jobTitle: v.optional(v.string()),
    email: v.string(),
    phone: v.string(),
    foreignOwnershipAnswer: v.union(v.literal("yes"), v.literal("no"), v.literal("not_sure")),
    status: v.union(v.literal("eligible"), v.literal("pending_review")),
    submittedAt: v.number()
  }).index("byEvent", ["eventId"]).index("byEventAndEmail", ["eventId", "email"]),
  event_registrations: defineTable({
    eventId: v.id("events"),
    userId: v.optional(v.id("users")),
    ticketOwner: v.optional(v.id("users")),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    phone: v.optional(v.string()),
    organization: v.optional(v.string()),
    designation: v.optional(v.string()),
    questionnaireAnswers: v.array(v.string()), // Legacy format
    structuredResponses: v.optional(v.any()), // New format: { questionId: { answer: string | string[], questionText: string } }
    registeredAt: v.number(),
    ticketNumber: v.string(),
    qrCode: v.optional(v.string()),
    ticketPdfId: v.optional(v.id("_storage")),
    email: v.optional(v.string()),
    isVip: v.optional(v.boolean()),
    checkedInAt: v.optional(v.number()) // Timestamp when attendee was checked in via QR code
  }).index("byEvent", ["eventId"]).index("byUser", ["userId"]).index("byTicketNumber", ["ticketNumber"]),

  // Workshop registrations for Strategic Engagement event
  workshop_registrations: defineTable({
    name: v.string(),
    email: v.string(),
    phone: v.string(),
    organization: v.string(),
    designation: v.string(),
    sector: v.union(
      v.literal("Health"),
      v.literal("IT/FinTech/Artificial Intelligence"),
      v.literal("Agriculture"),
      v.literal("Shipping"),
      v.literal("Infrastructure and Real Estate Development"),
      v.literal("Renewable Energy")
    ),
    registrationNumber: v.string(),
    createdAt: v.number(),
    confirmedEntry: v.optional(v.boolean())
  }).index("byEmail", ["email"]).index("byRegistrationNumber", ["registrationNumber"]).index("byCreatedAt", ["createdAt"]).index("bySector", ["sector"]),
  event_questions: defineTable({
    eventId: v.id("events"),
    questionText: v.string(),
    questionType: v.union(v.literal("text"), v.literal("number"), v.literal("email"), v.literal("scale"), v.literal("radio"), v.literal("checkbox"), v.literal("textarea")),
    isRequired: v.optional(v.boolean()),
    options: v.optional(v.array(v.string())), // For radio and checkbox questions
    section: v.optional(v.string()), // Section name like "Section 1: General Information"
    order: v.optional(v.number()), // Order within section
    createdBy: v.id("users"),
    createdAt: v.number()
  }).index("byEvent", ["eventId"]).index("byCreatedBy", ["createdBy"]),
  reports: defineTable({
    title: v.string(),
    description: v.string(),
    fileId: v.id("_storage"),
    fileSize: v.number(),
    publishedAt: v.number(),
    reportCoverUrl: v.optional(v.id("_storage")),
    uploadedBy: v.id("users")
  }).index("byUploadedBy", ["uploadedBy"]),
  meetings: defineTable({
    title: v.string(),
    description: v.optional(v.string()),
    createdBy: v.id("users"),
    attendees: v.array(v.id("users")),
    acceptedAttendees: v.array(v.id("users")),
    declinedAttendees: v.array(v.id("users")),
    meetingDate: v.number(),
    duration: v.number(),
    status: v.union(v.literal("pending"), v.literal("confirmed"), v.literal("cancelled"), v.literal("declined")),
    createdAt: v.number()
  }).index("byCreatedBy", ["createdBy"]).index("byAttendee", ["attendees"]),
  report_templates: defineTable({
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
  }).index("byRole", ["role"]).index("byCreatedBy", ["createdBy"]),
  submitted_reports: defineTable({
    templateId: v.optional(v.id("report_templates")),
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
    data: v.optional(v.array(v.array(v.string()))),
    submittedAt: v.number(),
    fileId: v.optional(v.id("_storage")),
    fileUrl: v.optional(v.string()),
    fileName: v.optional(v.string()),
    reportName: v.optional(v.string()),
    mdaName: v.optional(v.string()),
    fileSize: v.optional(v.number()),
    totalRows: v.optional(v.number()),
    isDraft: v.optional(v.boolean()),
    updatedAt: v.optional(v.number()),
    reportPeriodMonth: v.optional(v.number()),
    reportPeriodYear: v.optional(v.number())
  }).index("byTemplate", ["templateId"]).index("bySubmittedBy", ["submittedBy"]).index("byDate", ["submittedAt"]).index("byDraft", ["isDraft"]).index("bySubmittedByAndDraft", ["submittedBy", "isDraft"]).index("byMdaName", ["mdaName"]).index("byMdaNameAndDraft", ["mdaName", "isDraft"]),
  tasks: defineTable({
    customTaskId: v.optional(v.string()), // Manual ID for the task
    title: v.string(),
    description: v.optional(v.string()),
    status: v.union(v.literal("to_do"), v.literal("in_progress"), v.literal("done"), v.literal("assigned")),
    assignedTo: v.optional(v.id("users")),
    assignedToName: v.optional(v.string()),
    assignedStream: v.optional(v.string()), // For workstream-based assignment
    assignedRole: v.optional(v.string()),
    priority: v.optional(v.string()),
    progress: v.optional(v.number()),
    comments: v.optional(v.number()),
    attachments: v.optional(v.number()),
    dueDate: v.optional(v.number()),
    createdBy: v.id("users"), // Admin who created/assigned the task
    createdByName: v.optional(v.string()), // Name of admin who created the task
    completionNotes: v.optional(v.string()), // Notes added by staff when completing/updating task
    taskDetails: v.optional(v.string()), // Additional details/updates from staff
    completedAt: v.optional(v.number()), // When the task was marked as done
    // Completion request fields
    completionRequestStatus: v.optional(v.union(v.literal("awaiting_consensus"), v.literal("pending"), v.literal("approved"), v.literal("rejected"))),
    completionRequestedAt: v.optional(v.number()), // When completion was requested
    completionRequestedBy: v.optional(v.id("users")), // Staff member who requested completion
    completionDocumentId: v.optional(v.id("_storage")), // Document uploaded with completion request
    completionDocumentName: v.optional(v.string()), // Name of the uploaded document
    completionDocuments: v.optional(
      v.array(
        v.object({
          storageId: v.id("_storage"),
          fileName: v.string(),
          uploadedBy: v.optional(v.id("users")),
          uploadedByName: v.optional(v.string())
        })
      )
    ),
    completionApprovedBy: v.optional(v.id("users")), // Admin who approved/rejected
    completionApprovedAt: v.optional(v.number()), // When completion was approved/rejected
    completionAdminComment: v.optional(v.string()), // Admin's comment when approving/rejecting
    // Document attached by admin when assigning (e.g. from reception inbox)
    assignmentDocumentId: v.optional(v.id("_storage")),
    assignmentDocumentName: v.optional(v.string()),
    sourceReceptionDocumentId: v.optional(v.id("reception_admin_documents")),
    createdAt: v.number(),
    updatedAt: v.optional(v.number())
  }).index("byStatus", ["status"]).index("byAssignedTo", ["assignedTo"]).index("byCreatedBy", ["createdBy"]).index("byAssignedStream", ["assignedStream"]).index("byCompletionRequestStatus", ["completionRequestStatus"]),
  /** Shared task: which users are jointly assigned (same task row). */
  task_assignments: defineTable({
    taskId: v.id("tasks"),
    userId: v.id("users")
  })
    .index("byUserId", ["userId"])
    .index("byTaskId", ["taskId"]),
  task_completion_votes: defineTable({
    taskId: v.id("tasks"),
    userId: v.id("users"),
    vote: v.union(v.literal("approved"), v.literal("rejected")),
    comment: v.optional(v.string()),
    actedAt: v.number()
  })
    .index("byTaskId", ["taskId"])
    .index("byUserId", ["userId"])
    .index("byTaskAndUser", ["taskId", "userId"]),
  reception_admin_documents: defineTable({
    storageId: v.optional(v.id("_storage")),
    fileName: v.string(),
    uploadedBy: v.id("users"),
    note: v.optional(v.string()),
    status: v.union(
      v.literal("pending"),
      v.literal("acknowledged"),
      v.literal("linked"),
      v.literal("file"),
      v.literal("stashed")
    ),
    linkedTaskId: v.optional(v.id("tasks")),
    viewedBy: v.optional(v.id("users")),
    viewedByName: v.optional(v.string()),
    viewedAt: v.optional(v.number()),
    createdAt: v.number()
  }).index("byStatus", ["status"]).index("byUploadedBy", ["uploadedBy"]),
  /** Driver fuel: request/approve by designated task admins; drivers enter purchase price when back. */
  fuel_requests: defineTable({
    driverKey: v.union(
      v.literal("dawi_ezra"),
      v.literal("nathan_james"),
      v.literal("seidu_isah")
    ),
    /** Vehicle car used for the trip (optional for backward compatibility). */
    carKey: v.optional(
      v.union(
        v.literal("land_cruiser"),
        v.literal("hilux"),
        v.literal("highlander"),
        v.literal("bus"),
        v.literal("camry"),
        v.literal("prado")
      )
    ),
    /** Calendar date (YYYY-MM-DD) in server local context at request time — "system date" for the trip. */
    requestDate: v.string(),
    status: v.union(
      v.literal("pending_approval"),
      v.literal("approved"),
      v.literal("completed")
    ),
    requestedBy: v.id("users"),
    requestedAt: v.number(),
    approvedBy: v.optional(v.id("users")),
    approvedAt: v.optional(v.number()),
    /** Amount paid for fuel (e.g. NGN). */
    priceAmount: v.optional(v.number()),
    priceEnteredAt: v.optional(v.number()),
    priceEnteredBy: v.optional(v.id("users"))
  })
    .index("by_status", ["status"])
    .index("by_driverKey", ["driverKey"]),
  reforms: defineTable({
    title: v.string(),
    description: v.string(),
    category: v.string(),
    implementedDate: v.number(),
    imageId: v.optional(v.id("_storage")),
    videoLink: v.optional(v.string()),
    impact: v.array(v.string()),
    outcome: v.array(v.string()),
    createdAt: v.number(),
    updatedAt: v.optional(v.number())
  }).index("byCategory", ["category"]).index("byCreatedAt", ["createdAt"]),
  dli_templates: defineTable({
    title: v.string(),
    description: v.optional(v.string()),
    guideFileId: v.id("_storage"),
    guideFileName: v.string(),
    guideFileUrl: v.string(),
    createdBy: v.id("users"),
    createdAt: v.number(),
    steps: v.array(v.string())
  }).index("byCreatedBy", ["createdBy"]),
  dli_submissions: defineTable({
    dliTemplateId: v.id("dli_templates"),
    submittedBy: v.id("users"),
    answers: v.array(v.object({
      stepTitle: v.string(),
      responses: v.array(v.object({
        question: v.string(),
        answer: v.optional(v.union(v.string(), v.array(v.string()), v.id("_storage")))
      }))
    })),
    submittedAt: v.number()
  }).index("byDliTemplate", ["dliTemplateId"]).index("bySubmittedBy", ["submittedBy"]),
  letters: defineTable({
    userId: v.id("users"),
    userFullName: v.optional(v.string()),
    userRole: v.optional(v.union(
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
    )),
    status: v.optional(v.union(v.literal("sent"), v.literal("acknowledged"), v.literal("in_progress"), v.literal("resolved"))),
    sentTo: v.optional(v.id("users")),
    assignedTo: v.optional(v.id("users")),
    letterName: v.string(),
    description: v.optional(v.string()),
    letterDate: v.number(),
    letterUploadId: v.optional(v.id("_storage"))
  }).index("byUser", ["userId"]).index("byRole", ["userRole"]),
  dli_progress: defineTable({
    userId: v.id("users"),
    dliTemplateId: v.id("dli_templates"),
    totalSteps: v.number(),
    state: v.string(),
    completedSteps: v.number(),
    steps: v.array(v.object({
      title: v.string(),
      completed: v.boolean(),
      completedAt: v.optional(v.number())
    })),
    status: v.union(v.literal("not_started"), v.literal("in_progress"), v.literal("completed")),
    createdAt: v.number(),
    updatedAt: v.optional(v.number())
  }).index("byUserAndDLI", ["userId", "dliTemplateId"]).index("byState", ["state"]),
  saber_materials: defineTable({
    title: v.string(),
    description: v.string(),
    fileSize: v.number(),
    roles: v.array(v.union(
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
      v.literal("field_monitor")
    )),
    materialUploadId: v.id("_storage"),
    thumbnailId: v.optional(v.id("_storage")),
    createdBy: v.optional(v.id("users")),
    createdAt: v.number(),
    reference: v.optional(v.union(v.literal("saber"), v.literal("website"), v.literal("internal-general"), v.literal("framework"))),
    isPublic: v.optional(v.boolean()),
    materialType: v.optional(v.union(
      v.literal("general"),
      v.literal("final_results"),
      v.literal("year2_results"),
      v.literal("prior_results")
    )),
    state: v.optional(v.string())
  }).index("byRoles", ["roles"]).index("byCreatedBy", ["createdBy"]).index("byReference", ["reference"]).index("byPublic", ["isPublic"]).index("byMaterialType", ["materialType"]),
  business_letters: defineTable({
    title: v.string(),
    companyName: v.string(),
    contactName: v.string(),
    email: v.string(),
    phone: v.string(),
    letterFileId: v.id("_storage"),
    supportingFileIds: v.array(v.id("_storage")),
    createdAt: v.number(),
    assignedTo: v.optional(v.array(v.id("users"))),
    assignedToName: v.optional(v.array(v.string())),
    assignedStream: v.optional(v.string()),
    status: v.optional(v.union(v.literal("pending"), v.literal("acknowledged"), v.literal("in_progress"), v.literal("resolved"))),
    viewedBy: v.optional(v.id("users")), // First person who viewed the files
    viewedByName: v.optional(v.string()), // Name of first viewer
    viewedAt: v.optional(v.number()) // Timestamp of first view
  }).index("byEmail", ["email"]).index("byStatus", ["status"]),
  contact_messages: defineTable({
    name: v.string(),
    email: v.string(),
    subject: v.string(),
    phone: v.optional(v.string()),
    message: v.string(),
    createdAt: v.number(),
    ipAddress: v.optional(v.string()),
    assignedTo: v.optional(v.array(v.id("users"))),
    assignedToName: v.optional(v.array(v.string())),
    status: v.optional(v.union(v.literal("pending"), v.literal("viewed"), v.literal("replied"), v.literal("acknowledged"), v.literal("in_progress"), v.literal("resolved")))
  })
    .index("byEmail", ["email"])
    .index("byStatus", ["status"])
    .index("byCreatedAt", ["createdAt"])
    .index("byIp", ["ipAddress"]),

  // ReportGov public feedback submissions
  feedback: defineTable({
    fullName: v.string(),
    email: v.string(),
    message: v.string(),
    createdAt: v.number(),
    status: v.union(
      v.literal("pending"),
      v.literal("viewed"),
      v.literal("replied"),
      v.literal("acknowledged"),
      v.literal("in_progress"),
      v.literal("resolved"),
      // legacy values from initial feedback schema
      v.literal("unread"),
      v.literal("read")
    ),
    userId: v.optional(v.id("users")),
    source: v.optional(v.string()),
  })
    .index("byCreatedAt", ["createdAt"])
    .index("byStatus", ["status"])
    .index("byEmail", ["email"]),

  newsletter_subscribers: defineTable({
    email: v.string(),
    name: v.optional(v.string()),
    organization: v.optional(v.string()),
    jobRole: v.optional(v.string()),
    isSubscribed: v.boolean(),
    subscribedAt: v.string(),
    unsubscribedAt: v.optional(v.string())
  }).index("by_email", ["email"]),
  newsletters: defineTable({
    subject: v.string(),
    message: v.string(),
    attachmentId: v.optional(v.id("_storage")),
    createdAt: v.string(),
    // Sending progress (optional for older rows)
    status: v.optional(v.union(v.literal("sending"), v.literal("completed"))),
    totalSubscribers: v.optional(v.number()),
    totalBatches: v.optional(v.number()),
    batchesCompleted: v.optional(v.number()),
    sentCount: v.optional(v.number()),
    failedCount: v.optional(v.number()),
    startedAt: v.optional(v.string()),
    finishedAt: v.optional(v.string())
  }),
  access_codes: defineTable({
    code: v.string(),
    generatedAt: v.number()
  }).index("byDate", ["generatedAt"]),
  holidayAnnouncements: defineTable({
    userId: v.id("users"),
    userName: v.string(),
    userRole: v.string(),
    staffStream: v.optional(v.string()),
    reason: v.union(v.literal("sick"), v.literal("official_assignment"), v.literal("leave")),
    startDate: v.string(),
    endDate: v.string(),
    startTime: v.optional(v.string()), // HH:mm format
    endTime: v.optional(v.string()), // HH:mm format
    description: v.optional(v.string()),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number()
  }).index("by_user", ["userId"])
    .index("by_active", ["isActive"])
    .index("by_date_range", ["startDate", "endDate"]),
  holidayAnnouncementLogs: defineTable({
    announcementId: v.id("holidayAnnouncements"),
    userId: v.id("users"),
    userName: v.string(),
    reason: v.union(v.literal("sick"), v.literal("official_assignment"), v.literal("leave")),
    startDate: v.string(),
    endDate: v.string(),
    startTime: v.optional(v.string()),
    endTime: v.optional(v.string()),
    description: v.optional(v.string()),
    action: v.union(v.literal("created"), v.literal("updated"), v.literal("ended"), v.literal("deleted")),
    performedBy: v.id("users"),
    performedByName: v.string(),
    performedByRole: v.optional(v.string()),
    createdAt: v.number()
  }).index("by_createdAt", ["createdAt"])
    .index("by_user", ["userId"])
    .index("by_action", ["action"]),

  projects: defineTable({
    name: v.string(),
    description: v.string(),
    createdBy: v.id("users"),
    creatorName: v.optional(v.string()),
    creatorWorkstream: v.optional(v.string()),
    progress: v.number(),
    status: v.union(v.literal("open"), v.literal("in_progress"), v.literal("completed")),
    steps: v.array(v.object({
      title: v.string(),
      completed: v.boolean(),
      completedBy: v.optional(v.id("users")),
      completedAt: v.optional(v.number()),
      assignedTo: v.optional(v.id("users")),
      assignedToName: v.optional(v.string()),
      dueDate: v.optional(v.number()),
      order: v.optional(v.number())
    })),
    updates: v.array(v.object({
      text: v.string(),
      timestamp: v.number(),
      authorId: v.optional(v.id("users")),
      authorName: v.optional(v.string())
    })),
    collaborators: v.optional(v.array(v.object({
      userId: v.id("users"),
      role: v.union(v.literal("owner"), v.literal("editor"), v.literal("viewer")),
      addedAt: v.number(),
      addedBy: v.id("users")
    }))),
    visibility: v.optional(v.union(v.literal("private"), v.literal("workstream"), v.literal("cross_workstream"), v.literal("public"))),
    allowedWorkstreams: v.optional(v.array(v.string())),
    primaryWorkstream: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    createdAt: v.number(),
    updatedAt: v.optional(v.number())
  }).index("byCreatedBy", ["createdBy"])
    .index("byPrimaryWorkstream", ["primaryWorkstream"])
    .index("byVisibility", ["visibility"])
    .index("byCollaborator", ["collaborators"]),
  availability: defineTable({
    userId: v.id("users"),
    day: v.string(),
    workstream: v.string(),
    date: v.string(),
    startTime: v.string(),
    duration: v.number(),
    createdAt: v.number(),
    deactivated: v.optional(v.boolean()),
    bookedBy: v.optional(v.id("users")),
    bookedAt: v.optional(v.number()),
    staffInfo: v.optional(v.object({
      firstName: v.optional(v.string()),
      lastName: v.optional(v.string()),
      jobTitle: v.optional(v.string()),
      role: v.optional(v.string()),
      email: v.string()
    })),
    mdaInfo: v.optional(v.object({
      firstName: v.optional(v.string()),
      lastName: v.optional(v.string()),
      jobTitle: v.optional(v.string()),
      role: v.optional(v.string()),
      mdaName: v.optional(v.string()),
      email: v.string()
    }))
  }),
  // Meeting room bookings for Staff Conference Room and DG Conference Room
  room_bookings: defineTable({
    room: v.union(
      v.literal("staff_conference"),
      v.literal("dg_conference")
    ),
    date: v.string(), // yyyy-MM-dd
    startTime: v.string(), // HH:mm (24h)
    endTime: v.string(),   // HH:mm (24h)
    createdBy: v.id("users"),
    createdAt: v.number(),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    meetingType: v.optional(v.union(v.literal("internal"), v.literal("external"))),
    attendees: v.optional(v.array(v.id("users")))
  })
    .index("byDate", ["date"])
    .index("byRoomAndDate", ["room", "date"])
    .index("byCreatedBy", ["createdBy"]),
  media: defineTable({
    userId: v.id("users"),
    title: v.string(),
    description: v.string(),
    pictureIds: v.array(v.id("_storage")),
    videoUrls: v.optional(v.array(v.string())),
    categoryId: v.id("mediaCategories"),
    eventDate: v.optional(v.number()),
    isSaber: v.optional(v.boolean()),
    createdAt: v.number()
  }),
  mediaCategories: defineTable({
    name: v.string(),
    createdAt: v.number()
  }),
  email_verifications: defineTable({
    email: v.string(),
    code: v.string(),
    createdAt: v.number(),
    /** Failed verify attempts; code is deleted after VERIFICATION_MAX_ATTEMPTS. */
    attempts: v.optional(v.number()),
  }).index("byEmail", ["email"]),
  dli: defineTable({
    number: v.number(),
    title: v.string(),
    summary: v.string(),
    icon: v.string(),
    content: v.string()
  }),
  berap: defineTable({
    year: v.number(),
    title: v.string(),
    description: v.string(),
    privateSectorNotes: v.optional(v.string()),
    progressReport: v.optional(v.string()),
    approvedByExco: v.boolean()
  }),
  materials: defineTable({
    parentId: v.union(v.id("dli"), v.id("berap")),
    parentType: v.union(v.literal("dli"), v.literal("berap")),
    name: v.string(),
    type: v.union(v.literal("note"), v.literal("video"), v.literal("document")),
    fileId: v.optional(v.id("_storage")),
    content: v.optional(v.string()),
    link: v.optional(v.string()),
    uploadedAt: v.number()
  }),
  uploaded_files: defineTable({
    storageId: v.id("_storage"),
    fileName: v.string(),
    uploadedAt: v.number()
  }).index("byStorageId", ["storageId"]),

  /** Cached public MDA tracker payload — avoids rebuilding the full dashboard per visitor. */
  public_mda_scores_cache: defineTable({
    year: v.number(),
    payload: v.any(),
    updatedAt: v.number(),
  }).index("byYear", ["year"]),
  saber_reports: defineTable({
    submittedBy: v.id("users"),
    userName: v.string(),
    title: v.string(),
    state: v.string(),
    fileId: v.optional(v.id("_storage")),
    fileUrl: v.optional(v.string()),
    fileSize: v.optional(v.number()),
    status: v.union(v.literal("pending"), v.literal("approved"), v.literal("rejected")),
    submittedAt: v.number(),
    updatedAt: v.optional(v.number()),
    comments: v.optional(v.string())
  }).index("bySubmittedBy", ["submittedBy"]).index("byState", ["state"]).index("byStatus", ["status"]).index("byDate", ["submittedAt"]),

  // DMO Reports - SABER agents submit DSA/DMS publication info for DMO review
  dmo_reports: defineTable({
    submittedBy: v.id("users"), // SABER agent who submitted
    state: v.string(), // Inferred from SABER agent's profile
    linkPublished: v.union(v.literal("yes"), v.literal("no")), // Whether link has been published
    webLink: v.optional(v.string()), // The published weblink
    publishedDate: v.optional(v.number()), // Date when link was published (timestamp)
    dmoAssessment: v.optional(v.union(v.literal("met"), v.literal("unmet"))), // DMO's assessment
    assessedBy: v.optional(v.id("users")), // DMO user who assessed
    assessedAt: v.optional(v.number()), // When DMO assessed (timestamp)
    deadline: v.number(), // Deadline timestamp (Nov 30, 2025)
    submittedAt: v.number(), // When SABER agent submitted
    updatedAt: v.optional(v.number())
  }).index("bySubmittedBy", ["submittedBy"]).index("byState", ["state"]).index("byAssessment", ["dmoAssessment"]).index("byDeadline", ["deadline"]).index("byDate", ["submittedAt"]),

  task_updates: defineTable({
    taskId: v.id("tasks"),
    authorId: v.id("users"),
    authorName: v.string(),
    content: v.string(),
    createdAt: v.number(),
  }).index("byTask", ["taskId"]),

  // SABER Deadline Management Tables
  saber_deadlines: defineTable({
    dliCategory: v.string(), // "BERAP", "DLI4", "DLI5", "DLI6", "DLI8"
    indicator: v.string(), // The specific indicator name
    deadline: v.number(), // Timestamp of the deadline
    description: v.string(), // Detailed description of what needs to be done
    comments: v.optional(v.string()), // Additional comments about the deadline
    isRecurring: v.boolean(), // Whether this is a recurring deadline (like monthly reports)
    recurringType: v.optional(v.union(
      v.literal("monthly"),
      v.literal("quarterly"),
      v.literal("yearly")
    )),
    states: v.array(v.string()), // Which states this deadline applies to (empty array = all states)
    priority: v.union(v.literal("high"), v.literal("medium"), v.literal("low")),
    actionUrl: v.optional(v.string()), // URL where SABER agents can take action
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
    isActive: v.boolean() // Whether this deadline is currently active
  }).index("byCategory", ["dliCategory"]).index("byDeadline", ["deadline"]).index("byActive", ["isActive"]),

  deadline_reminders: defineTable({
    deadlineId: v.id("saber_deadlines"),
    userId: v.id("users"), // SABER agent who should receive the reminder
    state: v.string(), // State the SABER agent is responsible for
    reminderType: v.union(
      v.literal("30_days"),
      v.literal("14_days"),
      v.literal("7_days"),
      v.literal("3_days")
    ),
    scheduledFor: v.number(), // When the reminder should be sent
    sentAt: v.optional(v.number()), // When the reminder was actually sent
    emailSent: v.boolean(), // Whether email was sent successfully
    notificationSent: v.boolean(), // Whether in-app notification was sent
    createdAt: v.number()
  }).index("byDeadline", ["deadlineId"]).index("byUser", ["userId"]).index("byScheduled", ["scheduledFor"]).index("byState", ["state"]),

  // Excel Upload Tables
  excelData: defineTable({
    data: v.any(), // Raw Excel row data
    headers: v.array(v.string()), // Column headers from Excel
    chunkIndex: v.number(), // Which chunk this data belongs to
    batchId: v.string(), // Unique identifier for the upload batch
    templateId: v.optional(v.id("report_templates")), // Reference to report template
    uploadedAt: v.number(), // When this chunk was uploaded
    processed: v.boolean(), // Whether this data has been processed
  }).index("byBatchId", ["batchId"]).index("byProcessed", ["processed"]).index("byUploadedAt", ["uploadedAt"]).index("byTemplateId", ["templateId"]),

  processedExcelData: defineTable({
    originalData: v.any(), // Original Excel data
    processedAt: v.number(), // When this data was processed
    batchId: v.string(), // Reference to the original batch
    templateId: v.optional(v.id("report_templates")), // Reference to report template
    // Add specific fields based on your Excel structure
    // Example fields (uncomment and modify as needed):
    // name: v.optional(v.string()),
    // email: v.optional(v.string()),
    // phone: v.optional(v.string()),
    // address: v.optional(v.string()),
    // state: v.optional(v.string()),
    // businessName: v.optional(v.string()),
    // industry: v.optional(v.string()),
  }).index("byBatchId", ["batchId"]).index("byProcessedAt", ["processedAt"]).index("byTemplateId", ["templateId"]),

  // State Scores Table - Clean normalized structure
  state_scores: defineTable({
    state: v.string(),
    indicator: v.string(),
    subIndicator: v.string(),
    value: v.string(), // descriptive string selected from form
    score: v.float64(), // numeric score derived from value mapping
    linkToSource: v.optional(v.string()), // optional link to source/documentation
    year: v.optional(v.number()), // Assessment year (e.g., 2025, 2026); optional for older documents
    createdAt: v.number()
  }).index("byState", ["state"]).index("byIndicator", ["indicator"]).index("bySubIndicator", ["subIndicator"]).index("byYear", ["year"]).index("byStateAndIndicator", ["state", "indicator"]).index("byStateIndicatorSubIndicator", ["state", "indicator", "subIndicator"]).index("byYearStateIndicatorSubIndicator", ["year", "state", "indicator", "subIndicator"]).index("byYearAndState", ["year", "state"]).index("byYearAndIndicator", ["year", "indicator"]).index("byCreatedAt", ["createdAt"]),
  // SLA Data Storage
  mda_sla_data: defineTable({
    mdaName: v.string(),
    scoringPeriod: v.string(),
    monthlySlaData: v.any(), // The monthly SLA data object
    totalScore: v.number(),
    monthsWithData: v.number(),
    totalMonths: v.number(),
    percentage: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users"),
    updatedBy: v.id("users")
  }).index("byMdaAndPeriod", ["mdaName", "scoringPeriod"]).index("byMdaName", ["mdaName"]).index("byPeriod", ["scoringPeriod"]),

  // Report Governance Data Storage
  mda_reportgov_data: defineTable({
    mdaName: v.string(),
    scoringPeriod: v.string(),
    totalTickets: v.number(),
    resolvedTickets: v.number(),
    averageResponseTime: v.number(),
    averageResolutionTime: v.number(),
    resolutionRate: v.number(),
    // 2026+: ((CR × RR) + (MT × ARR)) / (CR + MT)
    adjustedResolutionRate: v.optional(v.number()),
    systemAverageResolutionRate: v.optional(v.number()),
    minimumThreshold: v.optional(v.number()),
    score: v.number(),
    isManual: v.boolean(),
    isSkipped: v.optional(v.boolean()),
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users"),
    updatedBy: v.id("users")
  }).index("byMdaAndPeriod", ["mdaName", "scoringPeriod"]).index("byMdaName", ["mdaName"]).index("byPeriod", ["scoringPeriod"]),

  // Mystery Shopping Data Storage
  mda_mystery_shopping_data: defineTable({
    mdaName: v.string(),
    scoringPeriod: v.string(),
    mysteryType: v.string(), // 'hasReportGov' or 'noReportGov'
    ratings: v.any(), // Object containing all question ratings
    totalScore: v.number(),
    maxPossibleScore: v.number(),
    percentage: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users"),
    updatedBy: v.id("users")
  }).index("byMdaAndPeriod", ["mdaName", "scoringPeriod"]).index("byMdaName", ["mdaName"]).index("byPeriod", ["scoringPeriod"]),

  // Controversial Data Storage (Yes = 0 points, No = 5 points)
  mda_controversial_data: defineTable({
    mdaName: v.string(),
    scoringPeriod: v.string(),
    isControversial: v.boolean(), // true = Yes (0 points), false = No (5 points)
    score: v.number(), // Calculated score (No = 5 points, Yes = 0 points)
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users"),
    updatedBy: v.id("users")
  }).index("byMdaAndPeriod", ["mdaName", "scoringPeriod"]).index("byMdaName", ["mdaName"]).index("byPeriod", ["scoringPeriod"]),

  // Innovation Data Storage (Yes = 5 points, No = 0 points)
  mda_innovation_data: defineTable({
    mdaName: v.string(),
    scoringPeriod: v.string(),
    isInnovative: v.boolean(), // true = Yes (5 points), false = No (0 points)
    score: v.number(), // Calculated score (Yes = 5 points, No = 0 points)
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users"),
    updatedBy: v.id("users")
  }).index("byMdaAndPeriod", ["mdaName", "scoringPeriod"]).index("byMdaName", ["mdaName"]).index("byPeriod", ["scoringPeriod"]),

  // Stakeholder Engagement Data Storage
  mda_stakeholder_data: defineTable({
    mdaName: v.string(),
    scoringPeriod: v.string(),
    rate: v.number(), // 0-10 rating
    score: v.number(), // Calculated score (rate/10 * 10)
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users"),
    updatedBy: v.id("users")
  }).index("byMdaAndPeriod", ["mdaName", "scoringPeriod"]).index("byMdaName", ["mdaName"]).index("byPeriod", ["scoringPeriod"]),

  // Transparency Data Storage (two questions, 5 points each, optional metric)
  mda_transparency_data: defineTable({
    mdaName: v.string(),
    scoringPeriod: v.string(),
    responses: v.any(), // Object with question keys and boolean values
    score: v.number(), // Calculated score (each "true" is 5 points, total 10)
    isSkipped: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users"),
    updatedBy: v.id("users")
  }).index("byMdaAndPeriod", ["mdaName", "scoringPeriod"]).index("byMdaName", ["mdaName"]).index("byPeriod", ["scoringPeriod"]),

  // Monthly Report Submission Data Storage
  mda_monthly_report_data: defineTable({
    mdaName: v.string(),
    scoringPeriod: v.string(),
    manualMonthlyReports: v.any(), // Object with month keys and boolean values
    useManual: v.boolean(),
    score: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users"),
    updatedBy: v.id("users")
  }).index("byMdaAndPeriod", ["mdaName", "scoringPeriod"]).index("byMdaName", ["mdaName"]).index("byPeriod", ["scoringPeriod"]),

  // Timeliness Data Storage
  mda_timeliness_data: defineTable({
    mdaName: v.string(),
    scoringPeriod: v.string(),
    manualTimeliness: v.any(), // Object with month keys and boolean values
    useManual: v.boolean(),
    score: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users"),
    updatedBy: v.id("users")
  }).index("byMdaAndPeriod", ["mdaName", "scoringPeriod"]).index("byMdaName", ["mdaName"]).index("byPeriod", ["scoringPeriod"]),
  // Touting & Rentseeking Data Storage (Yes = -10 points, No = 0 points)
  mda_touting_rentseeking_data: defineTable({
    mdaName: v.string(),
    scoringPeriod: v.string(),
    isToutingRentseeking: v.boolean(), // true = Yes (-10 points), false = No (0 points)
    score: v.number(), // Calculated score
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users"),
    updatedBy: v.id("users")
  }).index("byMdaAndPeriod", ["mdaName", "scoringPeriod"]).index("byMdaName", ["mdaName"]).index("byPeriod", ["scoringPeriod"]),

  // Calendar Meetings - Team meetings visible to all staff
  calendar_meetings: defineTable({
    name: v.string(),
    date: v.string(), // yyyy-MM-dd format (Start Date)
    endDate: v.optional(v.string()), // yyyy-MM-dd format
    startTime: v.string(), // HH:mm format
    endTime: v.string(), // HH:mm format
    description: v.optional(v.string()),


    meetingType: v.optional(v.union(v.literal("internal"), v.literal("external"))),
    internalParticipants: v.optional(v.array(v.object({
      type: v.union(v.literal("staff"), v.literal("workstream")),
      id: v.string(),
      name: v.string()
    }))),
    externalParticipants: v.optional(v.array(v.string())),
    createdBy: v.id("users"),
    createdByName: v.optional(v.string()),
    createdByStaffStream: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.optional(v.number())
  }).index("byDate", ["date"]).index("byCreatedBy", ["createdBy"]),

  // ============================================
  // BFA SCORING CONFIGURATION TABLES (2026+)
  // ============================================

  // Year-based scoring configuration
  scoring_configurations: defineTable({
    year: v.number(),
    isActive: v.boolean(),
    isFullYear: v.boolean(), // false for partial years like 2025
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users")
  }).index("byYear", ["year"]),

  // Efficiency period configuration (flexible month ranges)
  efficiency_periods: defineTable({
    year: v.number(),
    periodName: v.string(),
    startMonth: v.string(), // "November"
    startYear: v.number(), // 2025
    endMonth: v.string(), // "October"
    endYear: v.number(), // 2026
    totalMonths: v.number(), // calculated
    slaPoints: v.number(), // e.g., 5
    reportSubmissionPoints: v.number(), // e.g., 2
    reportGovPoints: v.optional(v.number()), // e.g., 20 (Report Governance Resolution)
    reportGovMinimumThreshold: v.optional(v.number()), // MT in the adjusted resolution rate formula, defaults to 5
    timelinessPoints: v.number(), // e.g., 3
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users")
  }).index("byYear", ["year"]),



  // Mystery shopping types configuration
  mystery_shopping_types: defineTable({
    year: v.number(),
    typeId: v.string(),
    typeName: v.string(), // "Physical Visit", "Phone Call", "Online Service"
    order: v.number(),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users")
  }).index("byYear", ["year"])
    .index("byYearAndActive", ["year", "isActive"]),

  // Mystery shopping questions configuration
  mystery_shopping_questions: defineTable({
    year: v.number(),
    typeId: v.string(), // Links to mystery_shopping_types
    questionId: v.string(),
    questionText: v.string(),
    weight: v.number(), // points for this question
    answerType: v.union(
      v.literal("yes_no"),
      v.literal("scale_1_10")
    ),
    order: v.number(),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users")
  }).index("byYear", ["year"])
    .index("byYearAndActive", ["year", "isActive"])
    .index("byYearAndType", ["year", "typeId"])
    .index("byYearTypeAndActive", ["year", "typeId", "isActive"]),


  // Transparency items configuration
  transparency_items: defineTable({
    year: v.number(),
    itemId: v.string(),
    itemName: v.string(),
    weight: v.number(), // points for this item
    answerType: v.optional(v.union(
      v.literal("yes_no"),
      v.literal("scale_1_10")
    )),
    isActive: v.boolean(),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users")
  }).index("byYear", ["year"])
    .index("byYearAndActive", ["year", "isActive"]),

  // Penalty items configuration
  penalty_items: defineTable({
    year: v.number(),
    penaltyId: v.string(),
    penaltyName: v.string(),
    penaltyValue: v.number(), // negative points
    isActive: v.boolean(),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users")
  }).index("byYear", ["year"])
    .index("byYearAndActive", ["year", "isActive"]),

  // Bonus items configuration
  bonus_items: defineTable({
    year: v.number(),
    bonusId: v.string(),
    bonusName: v.string(),
    bonusValue: v.number(), // positive points
    isActive: v.boolean(),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users")
  }).index("byYear", ["year"])
    .index("byYearAndActive", ["year", "isActive"]),

  // Innovation and stakeholder engagement items configuration
  innovation_stakeholder_items: defineTable({
    year: v.number(),
    itemId: v.string(),
    itemType: v.union(
      v.literal("innovation"),
      v.literal("stakeholder")
    ),
    itemName: v.string(),
    weight: v.number(), // points for this item
    inputType: v.union(
      v.literal("yes_no"),
      v.literal("scale_1_10")
    ),
    isActive: v.boolean(),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.id("users")
  }).index("byYear", ["year"])
    .index("byYearAndType", ["year", "itemType"])
    .index("byYearTypeAndActive", ["year", "itemType", "isActive"]),

  leaveRequests: defineTable({
    subject: v.string(),
    bodyHtml: v.string(),
    applicantUserId: v.id("users"),
    applicantName: v.string(),
    toUserIds: v.array(v.id("users")),
    ccUserIds: v.array(v.id("users")),
    startDate: v.string(),
    endDate: v.string(),
    workingDays: v.number(),
    leaveYear: v.number(),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("rejected")
    ),
    attachmentIds: v.optional(v.array(v.id("_storage"))),
    attachmentNames: v.optional(v.array(v.string())),
    holidayAnnouncementId: v.optional(v.id("holidayAnnouncements")),
    reviewedBy: v.optional(v.id("users")),
    reviewedByName: v.optional(v.string()),
    reviewedAt: v.optional(v.number()),
    reviewNote: v.optional(v.string()),
    source: v.optional(
      v.union(v.literal("staff"), v.literal("admin"))
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_applicant", ["applicantUserId"])
    .index("by_status", ["status"])
    .index("by_applicant_year", ["applicantUserId", "leaveYear"]),

  audit_logs: defineTable({
    action: v.union(
      v.literal("user.role_changed"),
      v.literal("user.deleted"),
      v.literal("user.role_request_approved"),
      v.literal("user.role_request_rejected"),
      v.literal("user.location_changed"),
      v.literal("task.completion_reviewed"),
      v.literal("leave.reviewed"),
      v.literal("leave.admin_recorded"),
      v.literal("bfa.mda_score_saved"),
      v.literal("bfa.state_score_saved"),
      v.literal("location.created"),
      v.literal("location.updated"),
      v.literal("location.set_active"),
      v.literal("field_monitor.entry_created"),
      v.literal("field_monitor.feedback_escalated"),
      v.literal("field_monitor.feedback_dismissed"),
      v.literal("field_monitor.anomaly_flagged"),
      v.literal("ticket.deleted")
    ),
    category: v.union(
      v.literal("user"),
      v.literal("task"),
      v.literal("leave"),
      v.literal("bfa"),
      v.literal("location"),
      v.literal("field_monitor"),
      v.literal("ticket")
    ),
    summary: v.string(),
    actorUserId: v.optional(v.id("users")),
    actorName: v.string(),
    actorEmail: v.optional(v.string()),
    actorRole: v.optional(v.string()),
    targetType: v.optional(v.string()),
    targetId: v.optional(v.string()),
    targetLabel: v.optional(v.string()),
    metadata: v.optional(v.any()),
    createdAt: v.number(),
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_category", ["category", "createdAt"])
    .index("by_action", ["action", "createdAt"])
    .index("by_actor", ["actorUserId", "createdAt"]),

  company_asset_types: defineTable({
    name: v.string(),
    createdBy: v.id("users"),
    createdAt: v.number(),
  }).index("by_name", ["name"]),

  company_assets: defineTable({
    typeId: v.id("company_asset_types"),
    serialNumber: v.string(),
    serialNormalized: v.string(),
    label: v.optional(v.string()),
    status: v.union(v.literal("available"), v.literal("issued")),
    currentHolderUserId: v.optional(v.id("users")),
    currentHolderName: v.optional(v.string()),
    currentIssueId: v.optional(v.id("company_asset_issues")),
    createdBy: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_type", ["typeId"])
    .index("by_status", ["status"])
    .index("by_holder", ["currentHolderUserId"])
    .index("by_serial", ["serialNormalized"]),

  company_asset_issues: defineTable({
    assetId: v.id("company_assets"),
    userId: v.optional(v.id("users")),
    staffName: v.string(),
    dateIssued: v.string(),
    issueRemark: v.optional(v.string()),
    dateReturned: v.optional(v.string()),
    returnRemark: v.optional(v.string()),
    isReturned: v.boolean(),
    undertakingStorageId: v.optional(v.id("_storage")),
    undertakingFileName: v.optional(v.string()),
    issuedBy: v.id("users"),
    issuedByName: v.string(),
    returnedBy: v.optional(v.id("users")),
    returnedByName: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_asset", ["assetId"])
    .index("by_user", ["userId"])
    .index("by_user_and_returned", ["userId", "isReturned"]),

  // Admin-editable justifications shown on the public MDA/state trackers
  metric_justifications: defineTable({
    framework: v.union(v.literal("bfa"), v.literal("state")),
    year: v.number(),
    metricKey: v.string(), // e.g. "sla", "others:id", "bonus:id", "electricity:state_electricity_law"
    metricLabel: v.string(),
    justification: v.string(),
    updatedAt: v.number(),
    updatedBy: v.id("users"),
  })
    .index("byFrameworkYear", ["framework", "year"])
    .index("byFrameworkYearMetric", ["framework", "year", "metricKey"]),

  /** Anonymous public tracker visitors (MDA + state) for admin live monitoring. */
  tracker_presence: defineTable({
    sessionId: v.string(),
    path: v.string(),
    section: v.union(v.literal("mdas"), v.literal("states"), v.literal("other")),
    lastSeenAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_session", ["sessionId"])
    .index("by_lastSeen", ["lastSeenAt"])
    .index("by_section_lastSeen", ["section", "lastSeenAt"]),

  // ── Event Attendance (parallel to RSVP ticket events) ──
  attendanceEvents: defineTable({
    name: v.string(),
    date: v.number(),
    venue: v.string(),
    status: v.union(
      v.literal("draft"),
      v.literal("published"),
      v.literal("completed")
    ),
    vipEnabled: v.boolean(),
    /** When false, check-in is walk-up focused and expected guest counts are hidden. */
    showExpectedGuests: v.optional(v.boolean()),
    /** Organization directory for autocomplete (e.g. MDA list from CSV without person names). */
    knownOrganizations: v.optional(v.array(v.string())),
    /** Public self-attendance form (shareable link). */
    publicAttendanceEnabled: v.optional(v.boolean()),
    publicToken: v.optional(v.string()),
    /** Public event page (agenda, files, socials) — separate from attendance form. */
    publicEventPageEnabled: v.optional(v.boolean()),
    publicEventToken: v.optional(v.string()),
    /** @deprecated Prefer agendaItems; kept for older docs. */
    agendaText: v.optional(v.string()),
    agendaItems: v.optional(
      v.array(
        v.object({
          id: v.string(),
          /** Start time (HH:mm, 24h stored). */
          time: v.string(),
          /** Optional end time (HH:mm, 24h stored). */
          timeTo: v.optional(v.string()),
          title: v.string(),
          detail: v.string(),
          /** Private note visible only on Stage & Admin screens (never on public event page). */
          stageNote: v.optional(v.string()),
        })
      )
    ),
    agendaFiles: v.optional(
      v.array(
        v.object({
          storageId: v.id("_storage"),
          fileName: v.string(),
          /** Public-facing label; raw fileName stays for download only. */
          displayName: v.optional(v.string()),
          contentType: v.optional(v.string()),
          size: v.optional(v.number()),
        })
      )
    ),
    customSocialLinks: v.optional(
      v.array(
        v.object({
          id: v.string(),
          label: v.string(),
          url: v.string(),
        })
      )
    ),
    checkInStaffIds: v.optional(v.array(v.id("users"))),
    stageStaffIds: v.optional(v.array(v.id("users"))),
    /** Set after guest searchText backfill so desk open does not re-scan forever. */
    guestSearchBackfilled: v.optional(v.boolean()),
    createdBy: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
  })
    .index("by_status", ["status"])
    .index("by_createdBy", ["createdBy"])
    .index("by_date", ["date"])
    .index("by_publicToken", ["publicToken"])
    .index("by_publicEventToken", ["publicEventToken"]),

  eventFields: defineTable({
    eventId: v.id("attendanceEvents"),
    key: v.string(),
    label: v.string(),
    type: v.union(
      v.literal("text"),
      v.literal("email"),
      v.literal("phone"),
      v.literal("number"),
      v.literal("dropdown"),
      v.literal("checkbox"),
      v.literal("date"),
      v.literal("textarea")
    ),
    category: v.union(
      v.literal("standard"),
      v.literal("custom"),
      v.literal("system")
    ),
    required: v.boolean(),
    defaultValue: v.optional(v.string()),
    placeholder: v.optional(v.string()),
    options: v.optional(
      v.array(
        v.object({
          id: v.string(),
          label: v.string(),
        })
      )
    ),
    displayOrder: v.number(),
    visibility: v.object({
      checkIn: v.boolean(),
      stage: v.boolean(),
      admin: v.boolean(),
      /** Optional for older field docs; defaults to checkIn when omitted. */
      public: v.optional(v.boolean()),
    }),
    searchable: v.boolean(),
    csvImportable: v.boolean(),
    enabled: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
  })
    .index("by_event", ["eventId"])
    .index("by_event_key", ["eventId", "key"]),

  eventGuests: defineTable({
    eventId: v.id("attendanceEvents"),
    name: v.string(),
    organization: v.optional(v.string()),
    email: v.optional(v.string()),
    vip: v.boolean(),
    customValues: v.any(), // { [fieldKey]: string | number | boolean }
    /** Denormalized name/org/email/custom values for searchIndex typeahead. */
    searchText: v.optional(v.string()),
    source: v.union(
      v.literal("csv"),
      v.literal("manual"),
      v.literal("walkup"),
      v.literal("public")
    ),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
  })
    .index("by_event", ["eventId"])
    .index("by_event_email", ["eventId", "email"])
    .index("by_event_name", ["eventId", "name"])
    .index("by_event_vip", ["eventId", "vip"])
    .searchIndex("search_guests", {
      searchField: "searchText",
      filterFields: ["eventId"],
    }),

  eventAttendance: defineTable({
    eventId: v.id("attendanceEvents"),
    guestId: v.id("eventGuests"),
    checkedInAt: v.number(),
    /** Optional when guest self-submits via public attendance link. */
    checkedInBy: v.optional(v.id("users")),
    stageStatus: v.union(
      v.literal("waiting"),
      v.literal("called"),
      v.literal("seated"),
      v.literal("done")
    ),
    notes: v.optional(v.string()),
  })
    .index("by_event", ["eventId"])
    .index("by_guest", ["guestId"])
    .index("by_event_stage", ["eventId", "stageStatus"])
    .index("by_event_checkedInAt", ["eventId", "checkedInAt"]),

  eventCsvMappings: defineTable({
    eventId: v.id("attendanceEvents"),
    mappings: v.array(
      v.object({
        csvColumn: v.string(),
        fieldKey: v.string(),
      })
    ),
    updatedAt: v.number(),
    updatedBy: v.id("users"),
  }).index("by_event", ["eventId"]),

  eventChatMessages: defineTable({
    eventId: v.id("attendanceEvents"),
    senderId: v.id("users"),
    senderName: v.string(),
    senderScreen: v.union(
      v.literal("admin"),
      v.literal("checkIn"),
      v.literal("stage"),
      v.literal("dg")
    ),
    body: v.string(),
    createdAt: v.number(),
  }).index("by_event_createdAt", ["eventId", "createdAt"]),

  eventChatReads: defineTable({
    eventId: v.id("attendanceEvents"),
    userId: v.id("users"),
    lastReadAt: v.number(),
  }).index("by_event_user", ["eventId", "userId"]),

  /** Per-token attempt counters for public tracking endpoints. */
  tracking_rate_limits: defineTable({
    key: v.string(),
    windowStartedAt: v.number(),
    count: v.number(),
  }).index("byKey", ["key"]),
});