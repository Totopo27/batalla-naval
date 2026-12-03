import { describe, expect, it } from "vitest";

import {
  formatDate,
  formatDateTime,
  formatLedgerWindow,
  formatSeconds,
  shortAddress,
} from "./format";

describe("formatSeconds", () => {
  it("describes a full week", () => {
    expect(formatSeconds(7 * 24 * 60 * 60)).toBe("7 días");
  });

  it("picks the largest useful unit", () => {
    expect(formatSeconds(24 * 60 * 60)).toBe("1 día");
    expect(formatSeconds(3 * 60 * 60)).toBe("3 h");
    expect(formatSeconds(45 * 60)).toBe("45 min");
    expect(formatSeconds(45)).toBe("45 s");
  });

  it("calls an expired window what it is", () => {
    expect(formatSeconds(0)).toBe("agotado");
    expect(formatSeconds(-10)).toBe("agotado");
    expect(formatSeconds(Number.NaN)).toBe("agotado");
  });
});

describe("formatLedgerWindow", () => {
  it("converts the 7 day session TTL", () => {
    expect(formatLedgerWindow(120_960)).toBe("7 días");
  });

  it("converts a partially spent window", () => {
    expect(formatLedgerWindow(720)).toBe("1 h");
  });
});

describe("shortAddress", () => {
  it("keeps both ends of a stellar address", () => {
    expect(shortAddress("GB65EQY4QP2NCINYFMWGLHRIEOYJGUNXW7TSSSHM55IUJFR2JDLN4GXX")).toBe(
      "GB65…4GXX",
    );
  });

  it("leaves short values untouched", () => {
    expect(shortAddress("GABC")).toBe("GABC");
  });
});

describe("timestamps", () => {
  it("hides a missing timestamp", () => {
    expect(formatDateTime(0)).toBe("—");
    expect(formatDate(0)).toBe("—");
  });

  it("renders a real ledger time", () => {
    const rendered = formatDateTime(1_767_225_600);
    expect(rendered.length).toBeGreaterThan(5);
    expect(formatDate(1_767_225_600)).not.toBe("—");
  });
});
