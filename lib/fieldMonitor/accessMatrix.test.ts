import { describe, expect, it } from "vitest";
import {
  canRoleAccessPath,
  FIELD_MONITOR_BLOCKED_PATHS,
  OTHER_ROLES_BLOCKED_FROM_FIELD_MONITOR,
} from "./accessMatrix";

describe("middleware access matrix (field_monitor)", () => {
  it("field_monitor cannot reach other role routes or /admin", () => {
    for (const path of FIELD_MONITOR_BLOCKED_PATHS) {
      expect(canRoleAccessPath("field_monitor", path)).toBe(false);
    }
  });

  it("field_monitor can reach /field_monitor", () => {
    expect(canRoleAccessPath("field_monitor", "/field_monitor")).toBe(true);
    expect(canRoleAccessPath("field_monitor", "/field_monitor/history")).toBe(
      true,
    );
  });

  it("admin and staff cannot use the dedicated /field_monitor shell", () => {
    expect(canRoleAccessPath("admin", "/field_monitor")).toBe(false);
    expect(canRoleAccessPath("staff", "/field_monitor")).toBe(false);
    // Staff capture lives under /staff/field-monitor (staff route gate).
    expect(canRoleAccessPath("staff", "/staff/field-monitor")).toBe(true);
  });

  it("other roles cannot reach /field_monitor", () => {
    for (const role of OTHER_ROLES_BLOCKED_FROM_FIELD_MONITOR) {
      expect(canRoleAccessPath(role, "/field_monitor")).toBe(false);
      expect(canRoleAccessPath(role, "/field_monitor/capture")).toBe(false);
    }
  });

  it("user and field_monitor cannot reach /chat", () => {
    expect(canRoleAccessPath("user", "/chat")).toBe(false);
    expect(canRoleAccessPath("field_monitor", "/chat")).toBe(false);
    expect(canRoleAccessPath("admin", "/chat")).toBe(true);
    expect(canRoleAccessPath("staff", "/chat")).toBe(true);
  });
});
