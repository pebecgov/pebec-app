import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import {
  isExcludedFromDashboardReport,
  isRankingExemptMda,
} from "./dashboardReportExclusions";

export type BfaLeagueMetric = "totalScore" | "efficiency" | "mysteryShopping";

type EfficiencyConfig = {
  slaPoints?: number;
  reportSubmissionPoints?: number;
  timelinessPoints?: number;
};

type LeagueRow = {
  mdaName: string;
  percentage: number;
};

function isExcluded(mda: any, metric: string): boolean {
  const excluded: string[] = Array.isArray(mda?.excludedMetrics) ? mda.excludedMetrics : [];
  return excluded.includes(metric);
}

/** Match Live Dashboard percentage color bands. */
function percentageRgb(pct: number): [number, number, number] {
  if (pct >= 90) return [22, 163, 74]; // green-600
  if (pct >= 80) return [37, 99, 235]; // blue-600
  if (pct >= 70) return [202, 138, 4]; // yellow-600
  if (pct >= 60) return [234, 88, 12]; // orange-600
  return [220, 38, 38]; // red-600
}

function metricLabel(metric: BfaLeagueMetric): string {
  if (metric === "totalScore") return "Total Score (100%)";
  if (metric === "efficiency") return "Efficiency (%)";
  return "Mystery Shopping (%)";
}

function metricFileSlug(metric: BfaLeagueMetric): string {
  if (metric === "totalScore") return "Total_Score";
  if (metric === "efficiency") return "Efficiency";
  return "Mystery_Shopping";
}

function displayMdaName(name: string): string {
  const raw = String(name || "").trim();
  // Prefer the human name after "ABBR - " when present.
  const parts = raw.split(" - ");
  if (parts.length >= 2 && parts[0].length <= 12) {
    return parts.slice(1).join(" - ").trim() || raw;
  }
  return raw;
}

function leaguePercentage(
  mda: any,
  metric: BfaLeagueMetric,
  efficiencyConfig?: EfficiencyConfig,
  year = 2026
): number | null {
  if (metric === "totalScore") {
    const pct = Number(mda.totalPercentage);
    if (Number.isFinite(pct)) return pct;
    const score = Number(mda.totalScore) || 0;
    const max = Number(mda.maxPossiblePoints) || 100;
    return max > 0 ? (score / max) * 100 : 0;
  }

  if (metric === "mysteryShopping") {
    if (isExcluded(mda, "mystery")) return null;
    const score = Number(mda.mysteryShopping?.score) || 0;
    const max =
      Number(mda.mysteryShopping?.maxPossibleScore) ||
      (year >= 2026 ? 40 : 20);
    return max > 0 ? (score / max) * 100 : 0;
  }

  // Efficiency = SLA + Monthly Report + Timeliness (same as Live Dashboard)
  if (
    isExcluded(mda, "sla") &&
    isExcluded(mda, "reportSubmission") &&
    isExcluded(mda, "timeliness")
  ) {
    return null;
  }
  const slaScore = isExcluded(mda, "sla") ? 0 : Number(mda.sla?.score) || 0;
  const reportScore = isExcluded(mda, "reportSubmission")
    ? 0
    : Number(mda.monthlyReport?.score) || 0;
  const timelinessScore = isExcluded(mda, "timeliness")
    ? 0
    : Number(mda.timeliness?.score) || 0;
  const score = slaScore + reportScore + timelinessScore;

  const slaMax = isExcluded(mda, "sla")
    ? 0
    : Number(mda.sla?.maxPossibleScore) ||
      efficiencyConfig?.slaPoints ||
      (year >= 2026 ? 5 : 30);
  const reportMax = isExcluded(mda, "reportSubmission")
    ? 0
    : Number(mda.monthlyReport?.maxPossibleScore) ||
      efficiencyConfig?.reportSubmissionPoints ||
      (year >= 2026 ? 2 : 3);
  const timelinessMax = isExcluded(mda, "timeliness")
    ? 0
    : Number(mda.timeliness?.maxPossibleScore) ||
      efficiencyConfig?.timelinessPoints ||
      (year >= 2026 ? 3 : 2);
  const max = slaMax + reportMax + timelinessMax;
  return max > 0 ? (score / max) * 100 : 0;
}

function buildLeagueRows(
  liveDashboardData: any[],
  metric: BfaLeagueMetric,
  year: number,
  efficiencyConfig?: EfficiencyConfig
): LeagueRow[] {
  const rows: LeagueRow[] = [];
  for (const mda of liveDashboardData || []) {
    const name = String(mda?.mdaName || mda?.name || "").trim();
    if (!name) continue;
    if (isExcludedFromDashboardReport(name)) continue;
    if (isRankingExemptMda(name)) continue;
    const percentage = leaguePercentage(mda, metric, efficiencyConfig, year);
    if (percentage == null || !Number.isFinite(percentage)) continue;
    rows.push({ mdaName: displayMdaName(name), percentage });
  }
  return rows.sort((a, b) => {
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return a.mdaName.localeCompare(b.mdaName);
  });
}

async function addPebecLogo(doc: jsPDF, pageWidth: number): Promise<number> {
  try {
    const img = new Image();
    img.src = "/images/logo/logo_pebec1.PNG";
    img.crossOrigin = "anonymous";
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      setTimeout(() => reject(new Error("Logo load timeout")), 4000);
    });
    const logoWidth = 48;
    const logoHeight = 14;
    doc.addImage(img, "PNG", (pageWidth - logoWidth) / 2, 10, logoWidth, logoHeight);
    return 28;
  } catch {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(0, 107, 63);
    doc.text("PEBEC", pageWidth / 2, 16, { align: "center" });
    doc.setTextColor(0, 0, 0);
    return 22;
  }
}

/**
 * Portrait league table: Rank | MDA Name | Score (%) with color-coded percentages.
 */
export async function generateBfaLeaguePdf({
  liveDashboardData,
  metric,
  year,
  efficiencyConfig,
}: {
  liveDashboardData: any[];
  metric: BfaLeagueMetric;
  year: number;
  efficiencyConfig?: EfficiencyConfig;
}): Promise<void> {
  const rows = buildLeagueRows(liveDashboardData, metric, year, efficiencyConfig);
  if (rows.length === 0) {
    toast.error(`No data available for ${metricLabel(metric)}`);
    return;
  }

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  let y = await addPebecLogo(doc, pageWidth);
  y += 4;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(0, 107, 63);
  doc.text(`BFA ${metricLabel(metric)}`, pageWidth / 2, y, { align: "center" });
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(60);
  doc.text(`Year: ${year}  ·  ${rows.length} MDAs`, pageWidth / 2, y, { align: "center" });
  y += 8;
  doc.setTextColor(0, 0, 0);

  const body = rows.map((row, index) => [
    String(index + 1),
    row.mdaName,
    `${row.percentage.toFixed(1)}%`,
  ]);

  autoTable(doc, {
    startY: y,
    head: [["Rank", "MDA Name", metricLabel(metric)]],
    body,
    theme: "grid",
    styles: {
      fontSize: 9,
      cellPadding: 2.2,
      textColor: [20, 20, 20],
      lineColor: [210, 210, 210],
      lineWidth: 0.2,
      valign: "middle",
    },
    headStyles: {
      fillColor: [0, 125, 83],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 9,
      halign: "left",
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 16, halign: "center", fontStyle: "bold" },
      1: { cellWidth: "auto" },
      2: { cellWidth: 42, halign: "right", fontStyle: "bold" },
    },
    margin: { left: 12, right: 12 },
    didParseCell: (data) => {
      if (data.section !== "body" || data.column.index !== 2) return;
      const raw = String(data.cell.raw ?? "");
      const pct = Number.parseFloat(raw.replace("%", ""));
      if (!Number.isFinite(pct)) return;
      data.cell.styles.textColor = percentageRgb(pct);
    },
    didDrawPage: (data) => {
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(`Page ${data.pageNumber}`, pageWidth / 2, pageHeight - 8, {
        align: "center",
      });
      doc.setTextColor(0, 0, 0);
    },
  });

  doc.save(`BFA_${metricFileSlug(metric)}_League_${year}.pdf`);
}

/** Download Total Score, Efficiency, and Mystery Shopping league PDFs. */
export async function generateBfaLeaguePdfs({
  liveDashboardData,
  year,
  efficiencyConfig,
}: {
  liveDashboardData: any[];
  year: number;
  efficiencyConfig?: EfficiencyConfig;
}): Promise<void> {
  if (!liveDashboardData?.length) {
    toast.error("No dashboard data available");
    return;
  }

  const metrics: BfaLeagueMetric[] = ["totalScore", "efficiency", "mysteryShopping"];
  for (const metric of metrics) {
    await generateBfaLeaguePdf({
      liveDashboardData,
      metric,
      year,
      efficiencyConfig,
    });
    // Brief pause so the browser can finish each download.
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  toast.success("Downloaded Total Score, Efficiency, and Mystery Shopping league PDFs");
}
