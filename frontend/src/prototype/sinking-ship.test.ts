import { describe, expect, it } from "vitest";
import { createSinkingShip } from "./sinking-ship";

describe("confirmed ship miniature", () => {
  it.each([
    { cells: [12, 13, 14, 15, 16], impact: 16, x: -0.5, z: -3.5, yaw: 0 },
    { cells: [31, 41, 51, 61], impact: 41, x: -3.5, z: 0, yaw: -Math.PI / 2 },
  ])("emerges on its footprint, is struck, splits and disappears: $cells", ({ cells, impact, x, z, yaw }) => {
    const ship = createSinkingShip({ cells, impact });
    const { root, bow, stern, ball } = ship;
    expect([root.position.x, root.position.z, root.rotation.y]).toEqual([x, z, yaw]);
    ship.update(0);
    const initial = bow.position.y;
    ship.update(0.9);
    expect(bow.position.y).toBeGreaterThan(initial);
    expect(ball.visible).toBe(true);
    expect(bow.position.x).toBe(0);
    ship.update(1.65);
    expect(ball.visible).toBe(false);
    expect(bow.position.x).toBeGreaterThan(stern.position.x);
    expect(bow.rotation.z * stern.rotation.z).toBeLessThan(0);
    expect(ship.update(3.4)).toBe(false);
    ship.dispose();
  });
});
