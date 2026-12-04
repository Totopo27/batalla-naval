import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Prototype } from "./Prototype";
import { MatchOutcome } from "./MatchOutcome";
import { createTrial, trialReducer, type TrialState } from "./model";

const occupied = [12, 13, 14, 15, 16, 31, 41, 51, 61, 38, 48, 58, 73, 74, 75, 86, 87];
function fire(state: TrialState, cell: number) {
  return trialReducer(trialReducer(trialReducer(state, { type: "select", cell }),
    { type: "attack" }), { type: "resolve" });
}
function render(state: TrialState) {
  return renderToStaticMarkup(createElement(MatchOutcome, { state, onReplay: () => {} }));
}

describe("match presentation", () => {
  it("keeps the default board without a manual 2D/3D switch", () => {
    const html = renderToStaticMarkup(createElement(Prototype));
    expect(html).not.toContain("Vista 2D");
    expect(html).not.toContain("Vista 3D");
    expect(html).toContain('class="tile-canvas"');
    expect(html).not.toContain('class="match-outcome"');
    expect(html).toContain("Atacar");
    expect(html).toContain("Reiniciar");
  });

  it("celebrates only after the last ship is confirmed and resets to an empty presentation", () => {
    let state = createTrial();
    for (const cell of occupied.slice(0, -1)) state = fire(state, cell);
    state = trialReducer(trialReducer(state, { type: "select", cell: 87 }), { type: "attack" });
    expect(render(state)).toBe("");
    state = trialReducer(state, { type: "resolve" });
    const html = render(state);
    expect(html).toContain('data-result="won"');
    expect(html).toContain("Victoria");
    expect(html).toContain("17 disparos");
    expect(html).toContain("Volver a jugar");
    expect(html).not.toContain("Derrota");
    expect(render(trialReducer(state, { type: "reset" }))).toBe("");
  });

  it("shows a distinct defeat only after the last available shot resolves", () => {
    let state = createTrial();
    const water = Array.from({ length: 100 }, (_, i) => i).filter(i => !occupied.includes(i));
    for (const cell of water.slice(0, 59)) state = fire(state, cell);
    state = trialReducer(trialReducer(state, { type: "select", cell: water[59]! }), { type: "attack" });
    expect(render(state)).toBe("");
    state = trialReducer(state, { type: "resolve" });
    const html = render(state);
    expect(html).toContain('data-result="lost"');
    expect(html).toContain("Derrota");
    expect(html).toContain("60 disparos");
    expect(html).toContain("5 barcos a flote");
    expect(html).not.toContain("Victoria");
    expect(render(trialReducer(state, { type: "reset" }))).toBe("");
  });

  it("supports immediate reload display and optional board inspection", () => {
    let state = createTrial();
    for (const cell of occupied) state = fire(state, cell);
    const html = renderToStaticMarkup(
      createElement(MatchOutcome, {
        state,
        immediate: true,
        onReplay: () => {},
        onInspect: () => {},
      }),
    );
    expect(html).toContain('data-immediate="true"');
    expect(html).toContain("Ver tablero");
    expect(html).toContain("Volver a jugar");
  });
});
