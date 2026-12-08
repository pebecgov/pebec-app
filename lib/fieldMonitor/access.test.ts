import { describe, expect, it } from "vitest";
import {
  canActAsFieldMonitor,
  FIELD_MONITOR_PERMISSION,
  hasFieldMonitorPermission,
} from "./access";

describe("canActAsFieldMonitor", () => {
  it("allows dedicated field_monitor with location", () => {
    expect(
      canActAsFieldMonitor({
        role: "field_monitor",
        locationId: "loc_1",
      }),
    ).toBe(true);
  });

  it("rejects field_monitor without location", () => {
    expect(canActAsFieldMonitor({ role: "field_monitor" })).toBe(false);
  });

  it("rejects admin even with location (admin manages, does not capture)", () => {
    expect(
      canActAsFieldMonitor({ role: "admin", locationId: "loc_1" }),
    ).toBe(false);
  });

  it("allows staff with permission and location", () => {
    expect(
      canActAsFieldMonitor({
        role: "staff",
        locationId: "loc_1",
        permissions: [FIELD_MONITOR_PERMISSION],
      }),
    ).toBe(true);
  });

  it("rejects staff without permission", () => {
    expect(
      canActAsFieldMonitor({
        role: "staff",
        locationId: "loc_1",
        permissions: ["/admin/users"],
      }),
    ).toBe(false);
  });

  it("hasFieldMonitorPermission checks the path grant", () => {
    expect(hasFieldMonitorPermission(["/field_monitor"])).toBe(true);
    expect(hasFieldMonitorPermission([])).toBe(false);
  });
});
