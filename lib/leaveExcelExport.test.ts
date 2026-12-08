import { describe, expect, it } from "vitest";
import {
  buildLeaveExcelRows,
  formatLeaveDate,
  formatLeavePeriodCell,
  formatMonthLabel,
  monthEnd,
  monthStart,
} from "./leaveExcelExport";

const sampleRequests = [
  {
    applicantUserId: "u1",
    applicantName: "Ada Okoro",
    startDate: "2026-01-05",
    endDate: "2026-01-09",
    workingDays: 5,
    leaveYear: 2026,
    status: "approved" as const,
  },
  {
    applicantUserId: "u1",
    applicantName: "Ada Okoro",
    startDate: "2026-03-10",
    endDate: "2026-03-12",
    workingDays: 3,
    leaveYear: 2026,
    status: "pending" as const,
  },
  {
    applicantUserId: "u1",
    applicantName: "Ada Okoro",
    startDate: "2026-06-01",
    endDate: "2026-06-02",
    workingDays: 2,
    leaveYear: 2026,
    status: "rejected" as const,
  },
  {
    applicantUserId: "u2",
    applicantName: "Bola Ade",
    startDate: "2026-02-01",
    endDate: "2026-02-03",
    workingDays: 2,
    leaveYear: 2026,
    status: "approved" as const,
  },
  {
    applicantUserId: "u3",
    applicantName: "Outside Range",
    startDate: "2025-12-01",
    endDate: "2025-12-05",
    workingDays: 5,
    leaveYear: 2025,
    status: "approved" as const,
  },
];

describe("leaveExcelExport", () => {
  it("formats month bounds, dates, and period cells", () => {
    expect(monthStart("2026-01")).toBe("2026-01-01");
    expect(monthEnd("2026-02")).toBe("2026-02-28");
    expect(formatLeaveDate("2026-03-05")).toBe("05 Mar 2026");
    expect(formatMonthLabel("2026-01")).toBe("January 2026");
    expect(formatLeavePeriodCell(sampleRequests[0]!)).toBe(
      "05 Jan 2026 → 09 Jan 2026 · Approved · 5 days"
    );
  });

  it("exports only staff with leave in range, under a From–To group header", () => {
    const { rows, merges, rowCount, maxPeriods, fileName, rangeLabel } =
      buildLeaveExcelRows(sampleRequests, "2026-01", "2026-06");

    expect(fileName).toBe("leave-requests_2026-01_to_2026-06.xls");
    expect(rangeLabel).toBe("January 2026 – June 2026");
    expect(rowCount).toBe(2);
    expect(maxPeriods).toBe(3);
    expect(rows).toHaveLength(4);

    const headerTop = rows[0]!;
    const headerSub = rows[1]!;
    expect(headerTop[0]).toBe("Staff name");
    expect(headerTop[1]).toBe("Leave taken (From → To)");
    expect(headerSub[1]).toBe("Period 1");

    expect(merges).toEqual(
      expect.arrayContaining([
        { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
        { s: { r: 0, c: 1 }, e: { r: 0, c: 3 } },
      ])
    );

    const ada = rows[2]!;
    const bola = rows[3]!;
    expect(ada[0]).toBe("Ada Okoro");
    expect(String(ada[1])).toContain("Approved");
    expect(String(ada[2])).toContain("Pending");
    expect(String(ada[3])).toContain("Rejected");
    expect(ada[4]).toBe(5);
    expect(ada[5]).toBe(15);

    expect(bola[0]).toBe("Bola Ade");
    expect(bola[2]).toBe("—");
    expect(bola[4]).toBe(2);
    expect(bola[5]).toBe(18);
  });

  it("rejects inverted month range and empty results", () => {
    expect(() =>
      buildLeaveExcelRows(sampleRequests, "2026-06", "2026-01")
    ).toThrow(/From month/);
    expect(() =>
      buildLeaveExcelRows(
        [
          {
            applicantUserId: "u1",
            applicantName: "Ada",
            startDate: "2025-01-01",
            endDate: "2025-01-02",
            workingDays: 2,
            leaveYear: 2025,
            status: "approved",
          },
        ],
        "2026-01",
        "2026-06"
      )
    ).toThrow(/No leave requests/);
  });
});
