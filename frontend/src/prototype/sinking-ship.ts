import * as T from "three";
import { BOARD_SIZE, colOf, rowOf } from "../lib/battleship";
import type { Wreck } from "./model";

const progress = (t: number, start: number, end: number) => T.MathUtils.smoothstep(t, start, end);

/** Two decked half-hulls share a midship seam until impact. Local +X points to the bow. */
export function createSinkingShip({ cells, impact }: Wreck) {
  const root = new T.Group(), bow = new T.Group(), stern = new T.Group();
  const first = cells[0]!, last = cells[cells.length - 1]!;
  const vertical = colOf(first) === colOf(last);
  const origin = (BOARD_SIZE - 1) / 2;
  root.position.set((colOf(first) + colOf(last)) / 2 - origin, 0, (rowOf(first) + rowOf(last)) / 2 - origin);
  root.rotation.y = vertical ? -Math.PI / 2 : 0;
  root.add(stern, bow);
  const length = cells.length - 0.12;
  const wood = new T.MeshStandardMaterial({ color: 0x613b27, flatShading: true, side: T.DoubleSide });
  const deck = new T.MeshStandardMaterial({ color: 0xce9c5d, side: T.DoubleSide });
  const iron = new T.MeshStandardMaterial({ color: 0x252d30 });
  const linen = new T.MeshStandardMaterial({ color: 0xffe9be, side: T.DoubleSide });
  const pennant = new T.MeshStandardMaterial({ color: 0x963727, side: T.DoubleSide });
  const ember = new T.MeshBasicMaterial({ color: 0xffa433 });
  function mesh(parent: T.Group, geometry: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0) {
    const part = new T.Mesh(geometry, material);
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }
  function surface(vertices: number[], indices: number[]) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  for (const [half, sign] of [[stern, -1], [bow, 1]] as const) {
    const hull: number[] = [], top: number[] = [], sides: number[] = [], planks: number[] = [];
    for (const [i, u] of [0, 0.48, 0.8, 1].entries()) {
      const x = sign * length * 0.5 * u;
      const w = 0.39 * (1 - (sign === 1 ? 0.96 : 0.62) * u ** 2.5);
      const sheer = 0.14 * u ** 2;
      hull.push(x, sheer + 0.24, -w, x, sheer - 0.05, -w * 0.71, x, sheer - 0.19, 0,
        x, sheer - 0.05, w * 0.71, x, sheer + 0.24, w);
      top.push(x, sheer + 0.24, -w, x, sheer + 0.24, w);
      if (!i) continue;
      for (let j = 0; j < 4; j++) {
        const a = (i - 1) * 5 + j;
        sides.push(a, a + 1, a + 5, a + 5, a + 1, a + 6);
      }
      const k = i * 2;
      planks.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
    sides.push(0, 1, 2, 0, 2, 4, 4, 2, 3, 15, 17, 16, 15, 19, 17, 19, 18, 17);
    mesh(half, surface(hull, sides), wood).castShadow = true;
    mesh(half, surface(top, planks), deck);
    const mastX = sign * length * 0.22, h = Math.min(1.3, length * 0.35) * (sign === 1 ? 0.85 : 1);
    mesh(half, new T.CylinderGeometry(0.019, 0.038, h, 8), wood, mastX, 0.25 + h / 2);
    const sail = new T.Group();
    sail.position.set(mastX, 0.25 + h * 0.79, 0);
    sail.rotation.y = -0.48;
    half.add(sail);
    const width = Math.min(0.48, length * 0.18);
    mesh(sail, surface([0,0,-width, 0,0,width, 0.16,-h*0.23,-width*0.95, 0.16,-h*0.23,width*0.95,
      0.06,-h*0.45,-width*0.76, 0.06,-h*0.45,width*0.76], [0,1,2,1,3,2,2,3,4,3,5,4]), linen);
    mesh(sail, new T.BoxGeometry(0.045, 0.045, width * 2.15), wood);
    mesh(half, surface([0,0,0, 0,0.15,0, -0.27,0.07,0.06], [0,1,2]), pennant, mastX, 0.24 + h);
  }
  const target = cells.indexOf(impact) - (cells.length - 1) / 2;
  const ball = mesh(root, new T.SphereGeometry(0.14, 12, 8), iron);
  const spark = mesh(root, new T.IcosahedronGeometry(0.38), ember, target, 0.68);
  function update(t: number) {
    const rise = progress(t, 0, 0.72), split = progress(t, 1.22, 1.85), sink = progress(t, 1.63, 3.05);
    for (const [half, sign] of [[stern, -1], [bow, 1]] as const) {
      half.position.set(sign * split * 0.28, -1.75 + 2.15 * rise - 2.6 * sink, 0);
      half.rotation.z = sign * (0.34 * split + 0.24 * sink);
      half.rotation.x = sign * sink * 0.62;
      half.scale.setScalar(1 - sink * 0.48);
    }
    const flight = T.MathUtils.clamp((t - 0.82) / 0.4, 0, 1);
    ball.visible = t >= 0.82 && t < 1.22;
    ball.position.set(target - (1 - flight) * 0.7, 0.68 + (1 - flight) * 1.55, (1 - flight) * 2.1);
    spark.visible = t >= 1.22 && t < 1.47;
    spark.scale.setScalar(1 - progress(t, 1.24, 1.47));
    return t < 3.05;
  }
  update(0);
  return { root, stern, bow, ball, update, dispose() {
    root.removeFromParent();
    root.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
    for (const m of [wood, deck, iron, linen, pennant, ember]) m.dispose();
  } };
}
