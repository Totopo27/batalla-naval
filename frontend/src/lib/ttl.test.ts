import { describe, expect, it } from "vitest";

import {
  INSTANCE_THRESHOLD_LEDGERS,
  INSTANCE_TTL_LEDGERS,
  LEDGERS_PER_DAY,
  PERSISTENT_THRESHOLD_LEDGERS,
  PERSISTENT_TTL_LEDGERS,
  SESSION_THRESHOLD_LEDGERS,
  SESSION_TTL_LEDGERS,
} from "./ttl";

describe("ttl windows", () => {
  it("derives a day from the 5-second ledger cadence", () => {
    expect(LEDGERS_PER_DAY).toBe((24 * 60 * 60) / 5);
  });

  it("keeps the session at 7 days and renews it from 1 day left", () => {
    expect(SESSION_TTL_LEDGERS).toBe(7 * LEDGERS_PER_DAY);
    expect(SESSION_THRESHOLD_LEDGERS).toBe(LEDGERS_PER_DAY);
  });

  it("keeps stats, ranking and config at 180 days with a 30-day threshold", () => {
    expect(PERSISTENT_TTL_LEDGERS).toBe(180 * LEDGERS_PER_DAY);
    expect(INSTANCE_TTL_LEDGERS).toBe(PERSISTENT_TTL_LEDGERS);
    expect(PERSISTENT_THRESHOLD_LEDGERS).toBe(30 * LEDGERS_PER_DAY);
    expect(INSTANCE_THRESHOLD_LEDGERS).toBe(PERSISTENT_THRESHOLD_LEDGERS);
  });

  it("keeps the persistent window longer than the session one", () => {
    expect(PERSISTENT_TTL_LEDGERS).toBeGreaterThan(SESSION_TTL_LEDGERS);
  });
});
