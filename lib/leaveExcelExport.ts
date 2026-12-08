import { ANNUAL_LEAVE_WORKING_DAYS } from "./leaveWorkingDays";

type CellAddress = { r: number; c: number };
type SheetMerge = { s: CellAddress; e: CellAddress };

export type LeaveExportRequest = {
  applicantUserId: string;
  applicantName: string;
  startDate: string;
  endDate: string;
  workingDays: number;
  leaveYear: number;
  status: "pending" | "approved" | "rejected";
};

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const MONTH_FULL = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const STATUS_LABEL: Record<LeaveExportRequest["status"], string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
};

const STATUS_TINT: Record<LeaveExportRequest["status"], string> = {
  pending: "#FEF3C7",
  approved: "#D1FAE5",
  rejected: "#FEE2E2",
};

/** `YYYY-MM` → first day of month `YYYY-MM-01`. */
export function monthStart(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) {
    throw new Error("Invalid month format (expected YYYY-MM)");
  }
  return `${ym}-01`;
}

/** `YYYY-MM` → last calendar day of that month. */
export function monthEnd(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) {
    throw new Error("Invalid month format (expected YYYY-MM)");
  }
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(y!, m!, 0);
  const day = String(last.getDate()).padStart(2, "0");
  return `${y}-${String(m).padStart(2, "0")}-${day}`;
}

export function formatMonthLabel(ym: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!match) return ym;
  const month = Number(match[2]);
  return `${MONTH_FULL[month - 1] ?? match[2]} ${match[1]}`;
}

export function formatLeaveDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const year = match[1]!;
  const month = Number(match[2]);
  const day = match[3]!;
  const label = MONTH_LABELS[month - 1] ?? match[2];
  return `${day} ${label} ${year}`;
}

export function formatLeavePeriodCell(leave: LeaveExportRequest): string {
  return `${formatLeaveDate(leave.startDate)} → ${formatLeaveDate(leave.endDate)} · ${STATUS_LABEL[leave.status]} · ${leave.workingDays} day${leave.workingDays === 1 ? "" : "s"}`;
}

function overlapsRange(
  startDate: string,
  endDate: string,
  rangeStart: string,
  rangeEnd: string
): boolean {
  return startDate <= rangeEnd && endDate >= rangeStart;
}

export function defaultExportFromMonth(now = new Date()): string {
  return `${now.getFullYear()}-01`;
}

export function defaultExportToMonth(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export type LeaveExcelBuildResult = {
  rows: (string | number)[][];
  merges: SheetMerge[];
  rowCount: number;
  fileName: string;
  maxPeriods: number;
  leaveYear: number;
  rangeLabel: string;
  periodLeaves: Array<Array<LeaveExportRequest | null>>;
};

/**
 * Two-row header:
 *   Staff name | Leave taken (From – To) … | Days used | Days remaining
 *              | Period 1 | Period 2 | …
 * One row per staff who has at least one leave record overlapping the range.
 */
export function buildLeaveExcelRows(
  requests: LeaveExportRequest[],
  fromMonth: string,
  toMonth: string
): LeaveExcelBuildResult {
  if (fromMonth > toMonth) {
    throw new Error("From month must be on or before To month");
  }

  const rangeStart = monthStart(fromMonth);
  const rangeEnd = monthEnd(toMonth);
  const leaveYear = Number(toMonth.slice(0, 4));

  const inRange = requests.filter((r) =>
    overlapsRange(r.startDate, r.endDate, rangeStart, rangeEnd)
  );

  if (inRange.length === 0) {
    throw new Error("No leave requests in the selected month range");
  }

  type Group = {
    name: string;
    leaves: LeaveExportRequest[];
  };

  const byStaff = new Map<string, Group>();
  for (const row of inRange) {
    const existing = byStaff.get(row.applicantUserId);
    if (existing) {
      existing.leaves.push(row);
      if (row.applicantName?.trim()) existing.name = row.applicantName;
    } else {
      byStaff.set(row.applicantUserId, {
        name: row.applicantName?.trim() || "Unknown",
        leaves: [row],
      });
    }
  }

  for (const group of byStaff.values()) {
    group.leaves.sort((a, b) =>
      a.startDate === b.startDate
        ? a.endDate.localeCompare(b.endDate)
        : a.startDate.localeCompare(b.startDate)
    );
  }

  const approvedDaysInYear = new Map<string, number>();
  for (const row of requests) {
    if (row.status !== "approved" || row.leaveYear !== leaveYear) continue;
    approvedDaysInYear.set(
      row.applicantUserId,
      (approvedDaysInYear.get(row.applicantUserId) ?? 0) + row.workingDays
    );
  }

  const maxPeriods = Math.max(
    1,
    ...[...byStaff.values()].map((g) => g.leaves.length)
  );

  const daysUsedCol = 1 + maxPeriods;
  const daysRemainingCol = 2 + maxPeriods;
  const lastCol = daysRemainingCol;

  const headerTop: (string | number)[] = Array(lastCol + 1).fill("");
  const headerSub: (string | number)[] = Array(lastCol + 1).fill("");

  headerTop[0] = "Staff name";
  headerTop[1] = "Leave taken (From → To)";
  headerTop[daysUsedCol] = "Days used (approved)";
  headerTop[daysRemainingCol] = "Days remaining";

  for (let i = 0; i < maxPeriods; i += 1) {
    headerSub[1 + i] = `Period ${i + 1}`;
  }

  const merges: SheetMerge[] = [
    { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
    { s: { r: 0, c: 1 }, e: { r: 0, c: maxPeriods } },
    { s: { r: 0, c: daysUsedCol }, e: { r: 1, c: daysUsedCol } },
    { s: { r: 0, c: daysRemainingCol }, e: { r: 1, c: daysRemainingCol } },
  ];

  const staffRows = [...byStaff.entries()].sort((a, b) =>
    a[1].name.localeCompare(b[1].name, undefined, { sensitivity: "base" })
  );

  const rows: (string | number)[][] = [headerTop, headerSub];
  const periodLeaves: Array<Array<LeaveExportRequest | null>> = [];

  for (const [userId, group] of staffRows) {
    const row: (string | number)[] = [group.name];
    const leaveSlots: Array<LeaveExportRequest | null> = [];

    for (let i = 0; i < maxPeriods; i += 1) {
      const leave = group.leaves[i] ?? null;
      leaveSlots.push(leave);
      row.push(leave ? formatLeavePeriodCell(leave) : "—");
    }

    const approvedInPeriod = group.leaves
      .filter((l) => l.status === "approved")
      .reduce((sum, l) => sum + l.workingDays, 0);
    const usedInYear = approvedDaysInYear.get(userId) ?? 0;
    const remaining = Math.max(0, ANNUAL_LEAVE_WORKING_DAYS - usedInYear);

    row.push(approvedInPeriod, remaining);
    rows.push(row);
    periodLeaves.push(leaveSlots);
  }

  return {
    rows,
    merges,
    rowCount: staffRows.length,
    fileName: `leave-requests_${fromMonth}_to_${toMonth}.xls`,
    maxPeriods,
    leaveYear,
    rangeLabel: `${formatMonthLabel(fromMonth)} – ${formatMonthLabel(toMonth)}`,
    periodLeaves,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildStyledLeaveHtml(result: LeaveExcelBuildResult): string {
  const { rows, maxPeriods, rowCount, rangeLabel, leaveYear, periodLeaves } =
    result;
  const headerSub = rows[1] as string[];
  const dataRows = rows.slice(2);

  const periodHeaders = Array.from({ length: maxPeriods }, (_, i) => {
    const label = escapeHtml(String(headerSub[1 + i] ?? `Period ${i + 1}`));
    return `<th style="background:#0F766E;color:#fff;padding:10px 12px;border:1px solid #0D9488;font-size:12px;font-weight:600;">${label}</th>`;
  }).join("");

  const body = dataRows
    .map((row, rowIndex) => {
      const zebra = rowIndex % 2 === 0 ? "#FFFFFF" : "#F0FDFA";
      const name = escapeHtml(String(row[0] ?? ""));
      const used = row[1 + maxPeriods] ?? 0;
      const remaining = row[2 + maxPeriods] ?? 0;
      const slots = periodLeaves[rowIndex] ?? [];

      const periodCells = Array.from({ length: maxPeriods }, (_, i) => {
        const leave = slots[i];
        if (!leave) {
          return `<td style="padding:10px 12px;border:1px solid #CCFBF1;color:#94A3B8;text-align:center;background:${zebra};">—</td>`;
        }
        const tint = STATUS_TINT[leave.status];
        const line1 = `${formatLeaveDate(leave.startDate)} → ${formatLeaveDate(leave.endDate)}`;
        const line2 = `${STATUS_LABEL[leave.status]} · ${leave.workingDays} day${leave.workingDays === 1 ? "" : "s"}`;
        return `<td style="padding:10px 12px;border:1px solid #CCFBF1;background:${tint};vertical-align:top;">
          <div style="font-weight:600;color:#134E4A;font-size:12px;">${escapeHtml(line1)}</div>
          <div style="margin-top:4px;font-size:11px;color:#475569;">${escapeHtml(line2)}</div>
        </td>`;
      }).join("");

      return `<tr>
        <td style="padding:10px 12px;border:1px solid #CCFBF1;background:${zebra};font-weight:600;color:#0F172A;white-space:nowrap;">${name}</td>
        ${periodCells}
        <td style="padding:10px 12px;border:1px solid #CCFBF1;background:${zebra};text-align:center;font-weight:600;color:#0F766E;">${used}</td>
        <td style="padding:10px 12px;border:1px solid #CCFBF1;background:${zebra};text-align:center;font-weight:600;color:#0369A1;">${remaining}</td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
<head>
  <meta charset="UTF-8" />
  <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>
  <x:Name>Leave requests</x:Name>
  <x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
  </x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
  <style>
    body { font-family: Calibri, Arial, sans-serif; }
    table { border-collapse: collapse; }
  </style>
</head>
<body>
  <table>
    <tr>
      <td colspan="${3 + maxPeriods}" style="padding:16px 12px 4px 12px;font-size:20px;font-weight:700;color:#0F766E;">
        PEBEC Leave Report
      </td>
    </tr>
    <tr>
      <td colspan="${3 + maxPeriods}" style="padding:0 12px 6px 12px;font-size:13px;color:#475569;">
        Period: <b>${escapeHtml(rangeLabel)}</b>
        &nbsp;·&nbsp; Staff with leave: <b>${rowCount}</b>
        &nbsp;·&nbsp; Annual balance year: <b>${leaveYear}</b>
        &nbsp;·&nbsp; Allowance: <b>${ANNUAL_LEAVE_WORKING_DAYS} working days</b>
      </td>
    </tr>
    <tr>
      <td colspan="${3 + maxPeriods}" style="padding:0 12px 14px 12px;font-size:11px;color:#64748B;">
        Period cells show From → To, status, and working days. Days remaining = ${ANNUAL_LEAVE_WORKING_DAYS} minus approved leave for ${leaveYear}.
      </td>
    </tr>
    <tr>
      <th rowspan="2" style="background:#115E59;color:#fff;padding:12px;border:1px solid #0D9488;text-align:left;vertical-align:middle;">Staff name</th>
      <th colspan="${maxPeriods}" style="background:#0F766E;color:#fff;padding:12px;border:1px solid #0D9488;text-align:center;">Leave taken (From → To)</th>
      <th rowspan="2" style="background:#115E59;color:#fff;padding:12px;border:1px solid #0D9488;vertical-align:middle;">Days used (approved)</th>
      <th rowspan="2" style="background:#115E59;color:#fff;padding:12px;border:1px solid #0D9488;vertical-align:middle;">Days remaining</th>
    </tr>
    <tr>
      ${periodHeaders}
    </tr>
    ${body}
  </table>
</body>
</html>`;
}

/**
 * Build and download a staff-grouped leave Excel for the selected month range.
 * Styled HTML workbook (.xls) so headers and status colors show clearly in Excel.
 */
export function exportLeaveRequestsToExcel(
  requests: LeaveExportRequest[],
  fromMonth: string,
  toMonth: string
): { rowCount: number; fileName: string } {
  const result = buildLeaveExcelRows(requests, fromMonth, toMonth);
  const html = buildStyledLeaveHtml(result);

  const blob = new Blob([html], {
    type: "application/vnd.ms-excel;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = result.fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  return { rowCount: result.rowCount, fileName: result.fileName };
}
