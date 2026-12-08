// 🚨 This project contains licensed components. Unauthorized use outside this project is prohibited and may result in legal action.
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/contact(.*)",
  "/api/whatsapp/webhook(.*)",
  "/scores(.*)",
  // Public MDA / State tracker temporarily disabled (pages still public for unavailable stub)
  "/tracker(.*)",
  // Public self-attendance forms (tokenized per event)
  "/attend(.*)",
  // Public event agenda / files / socials page
  "/event(.*)",
  // Public Field Monitor / ReportGov tracking links (tokenized)
  "/track(.*)",
  // PWA assets for Field Monitor offline shell (must load without a session)
  "/manifest.webmanifest",
  "/field_monitor/sw.js",
  "/field_monitor/swe-worker(.*)",
]);
const isWhatsAppWebhookRoute = createRouteMatcher(["/api/whatsapp/webhook(.*)"]);
const isAdminRoute = createRouteMatcher(["/admin(.*)"]);
const isUserRoute = createRouteMatcher(["/user(.*)"]);
const isFeedbackRoute = createRouteMatcher(["/feedback(.*)"]);
const isReportGovRoute = createRouteMatcher(["/reportgov"]);
const isMdaRoute = createRouteMatcher(["/mda(.*)"]);
const isStaffRoute = createRouteMatcher(["/staff(.*)"]);
const isSubNationalRoute = createRouteMatcher(["/reform_champion(.*)"]);
const isFederalRoute = createRouteMatcher(["/federal(.*)"]);
const isDeputyRoute = createRouteMatcher(["/deputies(.*)"]);
const isStateGovernorRoute = createRouteMatcher(["/state_governor(.*)"]);
const isMagistratesRoute = createRouteMatcher(["/magistrates(.*)"]);
const isPresidentRoute = createRouteMatcher(["/president(.*)"]);
const isVicePresidentRoute = createRouteMatcher(["/vice_president(.*)"]);
const issaberAgent = createRouteMatcher(["/saber_agent(.*)"]);
const isWorldBankRoute = createRouteMatcher(["/world_bank(.*)"]);
const isDmoRoute = createRouteMatcher(["/dmo(.*)"]);
const isFieldMonitorRoute = createRouteMatcher(["/field_monitor(.*)"]);
const isChatRoute = createRouteMatcher(["/chat(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  // Meta webhook verification has no Clerk session. Skip auth entirely and
  // let the route validate WHATSAPP_VERIFY_TOKEN itself.
  if (isWhatsAppWebhookRoute(req)) {
    return NextResponse.next();
  }

  const session = await auth();
  const role = session?.sessionClaims?.metadata?.role;
  const staffStream = session?.sessionClaims?.metadata?.staffStream;

  // If not authenticated, redirect to home (except for public routes)
  if (!session) {
    if (!isPublicRoute(req)) {
      return NextResponse.redirect(new URL("/", req.url));
    }
  }

  // Staff redirects for specific streams
  if (role === "staff" && staffStream === "auditor" && req.nextUrl.pathname === "/staff") {
    const url = new URL("/staff/received-letters", req.url);
    return NextResponse.redirect(url);
  }

  // Enhanced admin route check - Allow both admin and staff users
  if (isAdminRoute(req) && role !== "admin" && role !== "staff") {
    return NextResponse.redirect(new URL("/", req.url));
  }

  // World Bank, NGF, and DMO roles: restrict to /world_bank and /dmo routes
  if ((role === "world_bank" || role === "ngf" || role === "dmo") && !isWorldBankRoute(req) && !isDmoRoute(req)) {
    return NextResponse.redirect(new URL("/world_bank", req.url));
  }

  // NGF and DMO roles: restrict access to letters routes
  if ((role === "ngf" || role === "dmo") &&
    (req.nextUrl.pathname === "/world_bank/send-letters" ||
      req.nextUrl.pathname === "/world_bank/received-letters")) {
    return NextResponse.redirect(new URL("/world_bank", req.url));
  }

  // Rest of the route checks remain the same
  if (isFeedbackRoute(req) && role && role !== "user") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  if (isReportGovRoute(req) && role && role !== "user") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  if (isMdaRoute(req) && role !== "mda") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  if (issaberAgent(req) && role !== "saber_agent") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  if (isStaffRoute(req) && role !== "staff") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  if (isSubNationalRoute(req) && role !== "reform_champion") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  if (isUserRoute(req) && role !== "user") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  if (isFederalRoute(req) && role !== "federal") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  if (isDeputyRoute(req) && role !== "deputies") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  if (isMagistratesRoute(req) && role !== "magistrates") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  if (isStateGovernorRoute(req) && role !== "state_governor") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  if (isPresidentRoute(req) && role !== "president") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  if (isVicePresidentRoute(req) && role !== "vice_president") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  // Dedicated Field Monitor PWA shell — staff with FM access use /staff/field-monitor.
  if (isFieldMonitorRoute(req) && role !== "field_monitor") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  // Messaging UI is for internal portal roles only — not citizens or Field Monitors.
  if (isChatRoute(req) && (role === "user" || role === "field_monitor" || !role)) {
    return NextResponse.redirect(new URL("/", req.url));
  }
});

export const config = {
  matcher: [
    "/((?!_next|api/whatsapp/webhook|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api(?!/whatsapp/webhook)|trpc)(.*)",
  ],
};