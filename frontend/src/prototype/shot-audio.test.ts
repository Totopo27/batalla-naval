import { afterEach, describe, expect, it, vi } from "vitest";

import { createShotAudio } from "./shot-audio";

const buffers = { miss: { name: "underwater" }, hit: { name: "explosion" } };
const voices: { buffer: unknown; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn>; onended: (() => void) | null }[] = [];

function setup() {
  voices.length = 0;
  const context = {
    state: "running",
    onstatechange: null as (() => void) | null,
    destination: {},
    resume: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
    decodeAudioData: vi.fn().mockImplementation(async (value) => value),
    createGain: () => ({ gain: { value: 0 }, connect: vi.fn(), disconnect: vi.fn() }),
    createBufferSource: () => {
      const voice = { buffer: null, start: vi.fn(), stop: vi.fn(), disconnect: vi.fn(), connect: vi.fn(), onended: null };
      voices.push(voice);
      return voice;
    },
  };
  vi.stubGlobal("AudioContext", vi.fn(function () { return context; }));
  vi.stubGlobal("fetch", vi.fn(async (url: string) => ({
    ok: true,
    arrayBuffer: async () => url === "/underwater.mp3" ? buffers.miss : buffers.hit,
  })));
  return { context, audio: createShotAudio({ miss: "/underwater.mp3", hit: "/explosion.mp3" }) };
}

afterEach(() => vi.unstubAllGlobals());

describe("user-provided shot samples", () => {
  it("stays silent until enabled and loads the two selected local files", async () => {
    const { audio } = setup();
    audio.play("miss");
    expect(fetch).not.toHaveBeenCalled();
    expect(voices).toHaveLength(0);
    expect(await audio.enable()).toBe(true);
    expect(fetch).toHaveBeenCalledWith("/underwater.mp3");
    expect(fetch).toHaveBeenCalledWith("/explosion.mp3");
    expect(voices).toHaveLength(0);
    audio.dispose();
  });

  it("maps miss to underwater and hit or sunk to the hit explosion", async () => {
    const { audio } = setup();
    await audio.enable();
    audio.play("miss");
    expect(voices.at(-1)!.buffer).toBe(buffers.miss);
    expect(voices.at(-1)!.start).toHaveBeenCalledOnce();
    audio.play("hit");
    expect(voices[0]!.stop).toHaveBeenCalledOnce();
    expect(voices.at(-1)!.buffer).toBe(buffers.hit);
    audio.play("sunk");
    expect(voices.at(-1)!.buffer).toBe(buffers.hit);
    audio.dispose();
  });

  it("plays only the first blast of the hit recording, including on sink", async () => {
    const { audio } = setup();
    await audio.enable();
    for (const outcome of ["hit", "sunk"] as const) {
      audio.play(outcome);
      const args = voices.at(-1)!.start.mock.calls[0]!;
      expect(args[1]).toBe(0);
      expect(args[2]).toBeGreaterThan(0.12);
      expect(args[2]).toBeLessThan(1.9);
    }
    audio.dispose();
  });

  it("drops suspended shots and discards a live tail instead of resuming it later", async () => {
    const { audio, context } = setup();
    await audio.enable();
    audio.play("miss");
    context.state = "suspended";
    context.onstatechange?.();
    expect(voices[0]!.stop).toHaveBeenCalledOnce();
    audio.play("hit");
    audio.play("miss");
    context.state = "running";
    context.onstatechange?.();
    expect(voices).toHaveLength(1);
    audio.play("sunk");
    expect(voices).toHaveLength(2);
    audio.dispose();
  });

  it("stops on mute/reset/disposal and does not replay when re-enabled", async () => {
    const { audio, context } = setup();
    await audio.enable();
    audio.play("hit");
    audio.disable();
    expect(voices[0]!.stop).toHaveBeenCalledOnce();
    audio.play("miss");
    expect(voices).toHaveLength(1);
    await audio.enable();
    expect(voices).toHaveLength(1);
    audio.play("miss");
    audio.stop();
    expect(voices[1]!.stop).toHaveBeenCalledOnce();
    audio.dispose();
    expect(context.close).toHaveBeenCalledOnce();
  });

  it("does not enable stale loading after mute or disposal", async () => {
    const { audio, context } = setup();
    let resume!: () => void;
    context.resume.mockReturnValue(new Promise<void>((resolve) => { resume = resolve; }));
    const loading = audio.enable();
    audio.disable();
    resume();
    expect(await loading).toBe(false);
    audio.play("hit");
    expect(voices).toHaveLength(0);
    audio.dispose();
    expect(await audio.enable()).toBe(false);
  });

  it("rejects failed sample loads without playing or permanently blocking retry", async () => {
    const { audio } = setup();
    vi.mocked(fetch).mockResolvedValueOnce({ ok: false } as Response);
    await expect(audio.enable()).rejects.toThrow();
    audio.play("miss");
    expect(voices).toHaveLength(0);
    expect(await audio.enable()).toBe(true);
    audio.dispose();
  });
});
