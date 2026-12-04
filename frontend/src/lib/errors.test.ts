import { describe, expect, it } from "vitest";

import { IncompatibleContractError } from "./contract";
import { contractNotice, describeError } from "./errors";
import { WalletError } from "./wallet";

const ADDRESS = "GB65EQY4QP2NCINYFMWGLHRIEOYJGUNXW7TSSSHM55IUJFR2JDLN4GXX";

describe("contractNotice", () => {
  it("recognises the variant name", () => {
    expect(contractNotice("OutOfBounds")?.title).toBe("Disparo fuera del tablero");
  });

  it("recognises the doc comment the SDK decodes", () => {
    expect(contractNotice("The cell is outside the 10x10 board.")?.title).toBe(
      "Disparo fuera del tablero",
    );
    expect(contractNotice("That cell was already fired at during this session.")?.title).toBe(
      "Ya disparaste ahí",
    );
    expect(
      contractNotice(
        "There is no live session for this address (never started, or the temporary storage entry already expired).",
      )?.title,
    ).toBe("No hay partida activa");
    expect(
      contractNotice("The session already ended (won or lost) and cannot accept more shots.")
        ?.title,
    ).toBe("La partida ya terminó");
  });

  it("returns null when nothing matches", () => {
    expect(contractNotice("Something else entirely")).toBeNull();
  });
});

describe("describeError", () => {
  it("explains a declined signature", () => {
    const notice = describeError(new WalletError("User declined transaction"));
    expect(notice.tone).toBe("warning");
    expect(notice.title).toBe("Cancelaste la firma");
    expect(notice.detail).not.toContain("Freighter");
  });

  it("offers Friendbot for an unfunded account", () => {
    const notice = describeError(new Error("Account not found: " + ADDRESS), ADDRESS);
    expect(notice.title).toBe("La cuenta no tiene fondos");
    expect(notice.action?.href).toContain("friendbot.stellar.org");
    expect(notice.action?.href).toContain(ADDRESS);
  });

  it("keeps contract copy above the generic fallback", () => {
    expect(describeError(new Error("RepeatedShot")).title).toBe("Ya disparaste ahí");
  });

  it("always returns actionable copy", () => {
    const notice = describeError(undefined);
    expect(notice.title).toBe("Algo salió mal");
    expect(notice.detail.length).toBeGreaterThan(10);
  });

  it("explains incompatible v1 contract deployments clearly", () => {
    const notice = describeError(new IncompatibleContractError("v1", 1));
    expect(notice.tone).toBe("warning");
    expect(notice.title).toContain("Contrato desactualizado");
  });
});
