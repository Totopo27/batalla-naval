type Outcome = "miss" | "hit" | "sunk";

/** One opt-in voice: an old explosion tail never stacks over the next shot. */
export function createShotAudio(urls: { miss: string; hit: string }) {
  let context: AudioContext | null = null;
  let gain: GainNode | null = null;
  let buffers: AudioBuffer[] = [];
  let loading: Promise<void> | null = null;
  let voice: AudioBufferSourceNode | null = null;
  let enabled = false;
  let disposed = false;
  let generation = 0;

  function stop() {
    if (!voice) return;
    voice.onended = null;
    voice.stop();
    voice.disconnect();
    voice = null;
  }

  function disable() {
    generation += 1;
    enabled = false;
    stop();
  }

  return {
    async enable(): Promise<boolean> {
      if (disposed) return false;
      const request = ++generation;
      context ??= new AudioContext();
      const current = context;
      current.onstatechange = () => { if (current.state !== "running") stop(); };
      // Resume within the button's user gesture, before any sample fetch.
      await current.resume();
      loading ??= Promise.all([urls.miss, urls.hit].map(async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error("Shot sample could not be loaded");
        return current.decodeAudioData(await response.arrayBuffer());
      })).then((decoded) => { buffers = decoded; }).catch((error: unknown) => {
        loading = null;
        throw error;
      });
      await loading;
      if (disposed || request !== generation) return false;
      gain ??= current.createGain();
      gain.gain.value = 0.35;
      gain.connect(current.destination);
      enabled = true;
      return true;
    },
    play(outcome: Outcome) {
      if (!enabled || context?.state !== "running" || !gain) return;
      stop();
      const source = context.createBufferSource();
      source.buffer = buffers[outcome === "miss" ? 0 : 1]!;
      source.connect(gain);
      voice = source;
      source.onended = () => {
        source.disconnect();
        if (voice === source) voice = null;
      };
      // The supplied hit recording has a second blast at 1.9 s.
      if (outcome === "miss") source.start();
      else source.start(0, 0, 1.5);
    },
    stop,
    disable,
    dispose() {
      disposed = true;
      disable();
      if (context) context.onstatechange = null;
      gain?.disconnect();
      void context?.close().catch(() => {});
    },
  };
}
