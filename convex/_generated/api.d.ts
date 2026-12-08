/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";
import type * as ai_helper_scoring from "../ai_helper_scoring.js";
import type * as ai_helpers from "../ai_helpers.js";
import type * as attendanceEvents from "../attendanceEvents.js";
import type * as attendanceLib from "../attendanceLib.js";
import type * as auditLogs from "../auditLogs.js";
import type * as beepaImport from "../beepaImport.js";
import type * as bulkEfficiencyScoring from "../bulkEfficiencyScoring.js";
import type * as bulkImportStateScores from "../bulkImportStateScores.js";
import type * as bulkNationwideTourScores from "../bulkNationwideTourScores.js";
import type * as bulkSlaScoring from "../bulkSlaScoring.js";
import type * as bulkSlaScoringActions from "../bulkSlaScoringActions.js";
import type * as bulkTransparencyUpdate from "../bulkTransparencyUpdate.js";
import type * as business_letters from "../business_letters.js";
import type * as calendar from "../calendar.js";
import type * as chat from "../chat.js";
import type * as cleanup from "../cleanup.js";
import type * as clearMdaReports from "../clearMdaReports.js";
import type * as companyAssets from "../companyAssets.js";
import type * as config_indicators from "../config/indicators.js";
import type * as contact_messages from "../contact_messages.js";
import type * as crons from "../crons.js";
import type * as debugTransparency from "../debugTransparency.js";
import type * as dli from "../dli.js";
import type * as dmo_reports from "../dmo_reports.js";
import type * as email from "../email.js";
import type * as eventAttendance from "../eventAttendance.js";
import type * as eventFields from "../eventFields.js";
import type * as eventGuests from "../eventGuests.js";
import type * as events from "../events.js";
import type * as excel from "../excel.js";
import type * as feedback from "../feedback.js";
import type * as fieldMonitor from "../fieldMonitor.js";
import type * as findBeepaScores from "../findBeepaScores.js";
import type * as fuel_requests from "../fuel_requests.js";
import type * as holidayAnnouncements from "../holidayAnnouncements.js";
import type * as http from "../http.js";
import type * as images from "../images.js";
import type * as internal_notes from "../internal_notes.js";
import type * as internal_reports from "../internal_reports.js";
import type * as leaveRequests from "../leaveRequests.js";
import type * as letters from "../letters.js";
import type * as lib_commentSanitize from "../lib/commentSanitize.js";
import type * as lib_mdaReportCompliance from "../lib/mdaReportCompliance.js";
import type * as lib_resolveMda from "../lib/resolveMda.js";
import type * as lib_siteUrl from "../lib/siteUrl.js";
import type * as lib_ticketAccess from "../lib/ticketAccess.js";
import type * as lib_trackingRateLimit from "../lib/trackingRateLimit.js";
import type * as lib_uploadValidation from "../lib/uploadValidation.js";
import type * as lib_userSearch from "../lib/userSearch.js";
import type * as locations from "../locations.js";
import type * as mdaReportIngestion from "../mdaReportIngestion.js";
import type * as mdaReportIngestionActions from "../mdaReportIngestionActions.js";
import type * as mda_scoring from "../mda_scoring.js";
import type * as media from "../media.js";
import type * as meetings from "../meetings.js";
import type * as messages from "../messages.js";
import type * as metric_justifications from "../metric_justifications.js";
import type * as migrations_backfillUserSearchText from "../migrations/backfillUserSearchText.js";
import type * as migrations_cleanupGettingCredit from "../migrations/cleanupGettingCredit.js";
import type * as migrations_cleanupInfrastructure from "../migrations/cleanupInfrastructure.js";
import type * as migrations_cleanupInvalidStates from "../migrations/cleanupInvalidStates.js";
import type * as migrations_mergeFCTEntries from "../migrations/mergeFCTEntries.js";
import type * as migrations_migrateElectricityToSpreadsheetModel from "../migrations/migrateElectricityToSpreadsheetModel.js";
import type * as migrations_migrateExportImportFacilitation from "../migrations/migrateExportImportFacilitation.js";
import type * as migrations_migrateGrmBreakdown from "../migrations/migrateGrmBreakdown.js";
import type * as migrations_migrateHarmonizedTaxesBreakdown from "../migrations/migrateHarmonizedTaxesBreakdown.js";
import type * as migrations_migrateInfrastructureIndustrialSplit from "../migrations/migrateInfrastructureIndustrialSplit.js";
import type * as migrations_migrateLandRegistrationAutomation from "../migrations/migrateLandRegistrationAutomation.js";
import type * as migrations_migrateSkilledWorkersSheetTotals from "../migrations/migrateSkilledWorkersSheetTotals.js";
import type * as migrations_migrateTvetCentreTiers from "../migrations/migrateTvetCentreTiers.js";
import type * as migrations_renameMdaAgencies from "../migrations/renameMdaAgencies.js";
import type * as migrations_rescoreStateScoresFromValues from "../migrations/rescoreStateScoresFromValues.js";
import type * as migrations_resetAccessToSkilledLabour from "../migrations/resetAccessToSkilledLabour.js";
import type * as migrations_resetDigitalConnectivity from "../migrations/resetDigitalConnectivity.js";
import type * as migrations_resetInfrastructure from "../migrations/resetInfrastructure.js";
import type * as migrations_resetInvestorAftercare from "../migrations/resetInvestorAftercare.js";
import type * as migrations_resetLandRegistration from "../migrations/resetLandRegistration.js";
import type * as migrations_resetMarketAccess from "../migrations/resetMarketAccess.js";
import type * as migrations_resetStateScores from "../migrations/resetStateScores.js";
import type * as migrations_resetWorkforceDevelopment from "../migrations/resetWorkforceDevelopment.js";
import type * as migrations_seedUsersStressTest from "../migrations/seedUsersStressTest.js";
import type * as migrations_updateCrisisResilience from "../migrations/updateCrisisResilience.js";
import type * as migrations from "../migrations.js";
import type * as missingReportReminders from "../missingReportReminders.js";
import type * as newsletters from "../newsletters.js";
import type * as notifications from "../notifications.js";
import type * as patchBeepaPoints from "../patchBeepaPoints.js";
import type * as plainText from "../plainText.js";
import type * as posts from "../posts.js";
import type * as publicAttendance from "../publicAttendance.js";
import type * as publicEventPage from "../publicEventPage.js";
import type * as public_mda_reports from "../public_mda_reports.js";
import type * as public_scores from "../public_scores.js";
import type * as reforms from "../reforms.js";
import type * as reports from "../reports.js";
import type * as saber from "../saber.js";
import type * as saberMaterialUtils from "../saberMaterialUtils.js";
import type * as saber_deadlines from "../saber_deadlines.js";
import type * as saber_materials from "../saber_materials.js";
import type * as saber_reports from "../saber_reports.js";
import type * as saveStateScore from "../saveStateScore.js";
import type * as scoring_config from "../scoring_config.js";
import type * as seedTrackerDemo from "../seedTrackerDemo.js";
import type * as sendEmail from "../sendEmail.js";
import type * as sendTicketemail from "../sendTicketemail.js";
import type * as sendgridMail from "../sendgridMail.js";
import type * as staff_projects from "../staff_projects.js";
import type * as stateAudit from "../stateAudit.js";
import type * as stateUtils from "../stateUtils.js";
import type * as state_scores from "../state_scores.js";
import type * as tasks from "../tasks.js";
import type * as ticket_comments from "../ticket_comments.js";
import type * as tickets from "../tickets.js";
import type * as tracker_presence from "../tracker_presence.js";
import type * as tracking from "../tracking.js";
import type * as ungaThankYouEmail from "../ungaThankYouEmail.js";
import type * as upload from "../upload.js";
import type * as uploadTicketsPdf from "../uploadTicketsPdf.js";
import type * as users from "../users.js";
import type * as utils_appResult from "../utils/appResult.js";
import type * as utils_auditLog from "../utils/auditLog.js";
import type * as utils_efficiencyScoring from "../utils/efficiencyScoring.js";
import type * as whatsapp_cloud from "../whatsapp/cloud.js";
import type * as whatsapp_constants from "../whatsapp/constants.js";
import type * as whatsapp_handler from "../whatsapp/handler.js";
import type * as whatsapp_i18n from "../whatsapp/i18n.js";
import type * as whatsapp_outbound from "../whatsapp/outbound.js";
import type * as whatsapp_portsCustoms from "../whatsapp/portsCustoms.js";
import type * as whatsapp_simpleFlow from "../whatsapp/simpleFlow.js";
import type * as whatsapp_targets from "../whatsapp/targets.js";
import type * as whatsapp_twilio from "../whatsapp/twilio.js";
import type * as workshop from "../workshop.js";

/**
 * A utility for referencing Convex functions in your app's API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
declare const fullApi: ApiFromModules<{
  ai_helper_scoring: typeof ai_helper_scoring;
  ai_helpers: typeof ai_helpers;
  attendanceEvents: typeof attendanceEvents;
  attendanceLib: typeof attendanceLib;
  auditLogs: typeof auditLogs;
  beepaImport: typeof beepaImport;
  bulkEfficiencyScoring: typeof bulkEfficiencyScoring;
  bulkImportStateScores: typeof bulkImportStateScores;
  bulkNationwideTourScores: typeof bulkNationwideTourScores;
  bulkSlaScoring: typeof bulkSlaScoring;
  bulkSlaScoringActions: typeof bulkSlaScoringActions;
  bulkTransparencyUpdate: typeof bulkTransparencyUpdate;
  business_letters: typeof business_letters;
  calendar: typeof calendar;
  chat: typeof chat;
  cleanup: typeof cleanup;
  clearMdaReports: typeof clearMdaReports;
  companyAssets: typeof companyAssets;
  "config/indicators": typeof config_indicators;
  contact_messages: typeof contact_messages;
  crons: typeof crons;
  debugTransparency: typeof debugTransparency;
  dli: typeof dli;
  dmo_reports: typeof dmo_reports;
  email: typeof email;
  eventAttendance: typeof eventAttendance;
  eventFields: typeof eventFields;
  eventGuests: typeof eventGuests;
  events: typeof events;
  excel: typeof excel;
  feedback: typeof feedback;
  fieldMonitor: typeof fieldMonitor;
  findBeepaScores: typeof findBeepaScores;
  fuel_requests: typeof fuel_requests;
  holidayAnnouncements: typeof holidayAnnouncements;
  http: typeof http;
  images: typeof images;
  internal_notes: typeof internal_notes;
  internal_reports: typeof internal_reports;
  leaveRequests: typeof leaveRequests;
  letters: typeof letters;
  "lib/commentSanitize": typeof lib_commentSanitize;
  "lib/mdaReportCompliance": typeof lib_mdaReportCompliance;
  "lib/resolveMda": typeof lib_resolveMda;
  "lib/siteUrl": typeof lib_siteUrl;
  "lib/ticketAccess": typeof lib_ticketAccess;
  "lib/trackingRateLimit": typeof lib_trackingRateLimit;
  "lib/uploadValidation": typeof lib_uploadValidation;
  "lib/userSearch": typeof lib_userSearch;
  locations: typeof locations;
  mdaReportIngestion: typeof mdaReportIngestion;
  mdaReportIngestionActions: typeof mdaReportIngestionActions;
  mda_scoring: typeof mda_scoring;
  media: typeof media;
  meetings: typeof meetings;
  messages: typeof messages;
  metric_justifications: typeof metric_justifications;
  "migrations/backfillUserSearchText": typeof migrations_backfillUserSearchText;
  "migrations/cleanupGettingCredit": typeof migrations_cleanupGettingCredit;
  "migrations/cleanupInfrastructure": typeof migrations_cleanupInfrastructure;
  "migrations/cleanupInvalidStates": typeof migrations_cleanupInvalidStates;
  "migrations/mergeFCTEntries": typeof migrations_mergeFCTEntries;
  "migrations/migrateElectricityToSpreadsheetModel": typeof migrations_migrateElectricityToSpreadsheetModel;
  "migrations/migrateExportImportFacilitation": typeof migrations_migrateExportImportFacilitation;
  "migrations/migrateGrmBreakdown": typeof migrations_migrateGrmBreakdown;
  "migrations/migrateHarmonizedTaxesBreakdown": typeof migrations_migrateHarmonizedTaxesBreakdown;
  "migrations/migrateInfrastructureIndustrialSplit": typeof migrations_migrateInfrastructureIndustrialSplit;
  "migrations/migrateLandRegistrationAutomation": typeof migrations_migrateLandRegistrationAutomation;
  "migrations/migrateSkilledWorkersSheetTotals": typeof migrations_migrateSkilledWorkersSheetTotals;
  "migrations/migrateTvetCentreTiers": typeof migrations_migrateTvetCentreTiers;
  "migrations/renameMdaAgencies": typeof migrations_renameMdaAgencies;
  "migrations/rescoreStateScoresFromValues": typeof migrations_rescoreStateScoresFromValues;
  "migrations/resetAccessToSkilledLabour": typeof migrations_resetAccessToSkilledLabour;
  "migrations/resetDigitalConnectivity": typeof migrations_resetDigitalConnectivity;
  "migrations/resetInfrastructure": typeof migrations_resetInfrastructure;
  "migrations/resetInvestorAftercare": typeof migrations_resetInvestorAftercare;
  "migrations/resetLandRegistration": typeof migrations_resetLandRegistration;
  "migrations/resetMarketAccess": typeof migrations_resetMarketAccess;
  "migrations/resetStateScores": typeof migrations_resetStateScores;
  "migrations/resetWorkforceDevelopment": typeof migrations_resetWorkforceDevelopment;
  "migrations/seedUsersStressTest": typeof migrations_seedUsersStressTest;
  "migrations/updateCrisisResilience": typeof migrations_updateCrisisResilience;
  migrations: typeof migrations;
  missingReportReminders: typeof missingReportReminders;
  newsletters: typeof newsletters;
  notifications: typeof notifications;
  patchBeepaPoints: typeof patchBeepaPoints;
  plainText: typeof plainText;
  posts: typeof posts;
  publicAttendance: typeof publicAttendance;
  publicEventPage: typeof publicEventPage;
  public_mda_reports: typeof public_mda_reports;
  public_scores: typeof public_scores;
  reforms: typeof reforms;
  reports: typeof reports;
  saber: typeof saber;
  saberMaterialUtils: typeof saberMaterialUtils;
  saber_deadlines: typeof saber_deadlines;
  saber_materials: typeof saber_materials;
  saber_reports: typeof saber_reports;
  saveStateScore: typeof saveStateScore;
  scoring_config: typeof scoring_config;
  seedTrackerDemo: typeof seedTrackerDemo;
  sendEmail: typeof sendEmail;
  sendTicketemail: typeof sendTicketemail;
  sendgridMail: typeof sendgridMail;
  staff_projects: typeof staff_projects;
  stateAudit: typeof stateAudit;
  stateUtils: typeof stateUtils;
  state_scores: typeof state_scores;
  tasks: typeof tasks;
  ticket_comments: typeof ticket_comments;
  tickets: typeof tickets;
  tracker_presence: typeof tracker_presence;
  tracking: typeof tracking;
  ungaThankYouEmail: typeof ungaThankYouEmail;
  upload: typeof upload;
  uploadTicketsPdf: typeof uploadTicketsPdf;
  users: typeof users;
  "utils/appResult": typeof utils_appResult;
  "utils/auditLog": typeof utils_auditLog;
  "utils/efficiencyScoring": typeof utils_efficiencyScoring;
  "whatsapp/cloud": typeof whatsapp_cloud;
  "whatsapp/constants": typeof whatsapp_constants;
  "whatsapp/handler": typeof whatsapp_handler;
  "whatsapp/i18n": typeof whatsapp_i18n;
  "whatsapp/outbound": typeof whatsapp_outbound;
  "whatsapp/portsCustoms": typeof whatsapp_portsCustoms;
  "whatsapp/simpleFlow": typeof whatsapp_simpleFlow;
  "whatsapp/targets": typeof whatsapp_targets;
  "whatsapp/twilio": typeof whatsapp_twilio;
  workshop: typeof workshop;
}>;
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;
