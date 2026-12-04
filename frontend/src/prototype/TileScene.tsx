import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import type { BoardSquare, CellMark } from "../lib/battleship";
import type { Wreck } from "./model";
import { createSinkingShip } from "./sinking-ship";

type SceneState = {
  wrecks: Wreck[];
  squares: BoardSquare[];
  selected: number | null;
  pending: number | null;
  disabled: boolean;
};

type Props = SceneState & {
  onSelect: (cell: number) => void;
  onUnavailable: () => void;
};

const COLORS: Record<CellMark, string> = {
  empty: "#fafbf7",
  miss: "#23667e",
  hit: "#dc642d",
  sunk: "#b34822",
  afloat: "#71796e",
};

function createScene(host: HTMLElement, select: (cell: number) => void, unavailable: () => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.setClearColor(0xeff0ec, 0);
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-7, 7, 6, -6, 0.1, 80);
  camera.position.set(0, 20, 14);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x838c7d, 2.7));
  const light = new THREE.DirectionalLight(0xfffaf0, 3.5);
  light.position.set(-7, 13, 5);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.camera.left = light.shadow.camera.bottom = -8;
  light.shadow.camera.right = light.shadow.camera.top = 8;
  light.shadow.normalBias = 0.035;
  light.shadow.radius = 4;
  scene.add(light);

  const base = new THREE.Mesh(
    new RoundedBoxGeometry(10.7, 0.24, 10.7, 3, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xd0d4ca, roughness: 1 }),
  );
  base.position.y = -0.32;
  base.receiveShadow = true;
  scene.add(base);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.ShadowMaterial({ opacity: 0.12 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.46;
  ground.receiveShadow = true;
  scene.add(ground);

  const geometry = new RoundedBoxGeometry(0.87, 0.18, 0.87, 2, 0.045);
  const backGeometry = new THREE.PlaneGeometry(0.77, 0.77);
  const ringGeometry = new THREE.TorusGeometry(0.115, 0.027, 8, 24);
  const strokeGeometry = new THREE.BoxGeometry(0.35, 0.014, 0.065);
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const tiles = Array.from({ length: 100 }, (_, cell) => {
    const pivot = new THREE.Group();
    pivot.position.set(cell % 10 - 4.5, 0, Math.floor(cell / 10) - 4.5);
    const face = new THREE.MeshStandardMaterial({ color: COLORS.empty, roughness: 0.72 });
    const body = new THREE.Mesh(geometry, face);
    body.userData.cell = cell;
    body.castShadow = body.receiveShadow = true;
    pivot.add(body);
    const backMaterial = new THREE.MeshStandardMaterial({
      color: COLORS.empty,
      roughness: 0.8,
      side: THREE.DoubleSide,
    });
    const back = new THREE.Mesh(backGeometry, backMaterial);
    back.position.y = -0.096;
    back.rotation.x = Math.PI / 2;
    pivot.add(back);
    const ring = new THREE.Mesh(ringGeometry, white);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.109;
    pivot.add(ring);
    const cross = new THREE.Group();
    for (const angle of [-Math.PI / 4, Math.PI / 4]) {
      const stroke = new THREE.Mesh(strokeGeometry, white);
      stroke.rotation.y = angle;
      cross.add(stroke);
    }
    cross.position.y = -0.112;
    pivot.add(cross);
    ring.visible = cross.visible = false;
    scene.add(pivot);
    return { pivot, body, face, backMaterial, ring, cross };
  });

  const textures: THREE.CanvasTexture[] = [];
  for (let index = 0; index < 20; index += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#465043";
    context.font = "500 64px Arial";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(index < 10 ? String.fromCharCode(65 + index) : `${index - 9}`, 64, 64);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    textures.push(texture);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
    label.scale.set(0.6, 0.6, 1);
    label.position.set(index < 10 ? index - 4.5 : -5.55, 0.06, index < 10 ? -5.55 : index - 14.5);
    scene.add(label);
  }

  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let state: SceneState = { squares: [], selected: null, pending: null, disabled: true, wrecks: [] };
  let initialized = false;
  const seenWrecks = new Set<string>();
  const effects = new Map<ReturnType<typeof createSinkingShip>, number>();
  function clearShips() {
    for (const effect of effects.keys()) effect.dispose();
    effects.clear();
  }
  let hovered: number | null = null;
  let frame = 0;
  let previous = 0;
  let disposed = false;
  const schedule = () => {
    if (!frame && !disposed) frame = requestAnimationFrame(draw);
  };
  function draw(now: number) {
    frame = 0;
    const dt = Math.min((now - previous) / 1000, 0.04);
    previous = now;
    let moving = false;
    for (const [index, tile] of tiles.entries()) {
      const mark = state.squares[index]?.mark ?? "empty";
      const turn = mark === "empty" ? 0 : Math.PI;
      const active = state.selected === index || state.pending === index;
      const lift = active ? 0.48 : hovered === index && !state.disabled ? 0.2 : 0;
      const tilt = mark === "empty" && active ? -0.1 : turn;
      tile.pivot.rotation.x = motion.matches ? tilt : THREE.MathUtils.damp(tile.pivot.rotation.x, tilt, 10, dt);
      tile.pivot.position.y = motion.matches ? lift : THREE.MathUtils.damp(tile.pivot.position.y, lift, 14, dt);
      moving ||= Math.abs(tile.pivot.rotation.x - tilt) > 0.001 || Math.abs(tile.pivot.position.y - lift) > 0.001;
      tile.face.color.set(active ? "#e2e9df" : COLORS.empty);
      tile.backMaterial.color.set(COLORS[mark]);
      tile.ring.visible = mark === "miss" || mark === "afloat";
      tile.cross.visible = mark === "hit" || mark === "sunk";
    }
    if (motion.matches) clearShips();
    for (const [effect, start] of effects) {
      if (effect.update(Math.max(0, now - start) / 1000)) moving = true;
      else { effect.dispose(); effects.delete(effect); }
    }
    renderer.render(scene, camera);
    if (moving) schedule();
  }

  const resize = new ResizeObserver(() => {
    const { width, height } = host.getBoundingClientRect();
    const aspect = width / Math.max(height, 1);
    const span = Math.max(6.2, 6.2 / Math.max(aspect, 0.1));
    camera.left = -span * aspect;
    camera.right = span * aspect;
    camera.top = span;
    camera.bottom = -span;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    schedule();
  });
  resize.observe(host);
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pick = (event: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(tiles.map((tile) => tile.body))[0]?.object.userData.cell as number | undefined;
  };
  const move = (event: PointerEvent) => {
    hovered = state.disabled ? null : pick(event) ?? null;
    host.style.cursor = hovered !== null && state.squares[hovered]?.mark === "empty" ? "pointer" : "default";
    schedule();
  };
  const leave = () => { hovered = null; schedule(); };
  const click = (event: PointerEvent) => {
    const cell = pick(event);
    if (!state.disabled && cell !== undefined) select(cell);
  };
  const lost = (event: Event) => { event.preventDefault(); unavailable(); };
  renderer.domElement.addEventListener("pointermove", move);
  renderer.domElement.addEventListener("pointerleave", leave);
  renderer.domElement.addEventListener("pointerup", click);
  renderer.domElement.addEventListener("webglcontextlost", lost);
  motion.addEventListener("change", schedule);

  return {
    update(next: SceneState) {
      if (!next.wrecks.length && effects.size) clearShips();
      const nextKeys = new Set(next.wrecks.map((wreck) => wreck.cells.join(",")));
      for (const key of Array.from(seenWrecks)) {
        if (!nextKeys.has(key)) seenWrecks.delete(key);
      }
      for (const wreck of next.wrecks) {
        const key = wreck.cells.join(",");
        if (seenWrecks.has(key)) continue;
        seenWrecks.add(key);
        if (initialized && !motion.matches && wreck.animate !== false) {
          const effect = createSinkingShip(wreck);
          scene.add(effect.root);
          effects.set(effect, performance.now());
        }
      }
      initialized = true;
      state = next;
      schedule();
    },
    dispose() {
      disposed = true;
      clearShips();
      cancelAnimationFrame(frame);
      resize.disconnect();
      motion.removeEventListener("change", schedule);
      renderer.domElement.removeEventListener("pointermove", move);
      renderer.domElement.removeEventListener("pointerleave", leave);
      renderer.domElement.removeEventListener("pointerup", click);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      const resources = new Set<THREE.BufferGeometry | THREE.Material>();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          resources.add(object.geometry);
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) resources.add(material);
        } else if (object instanceof THREE.Sprite) resources.add(object.material);
      });
      for (const resource of resources) resource.dispose();
      for (const texture of textures) texture.dispose();
      light.shadow.map?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export function TileScene(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const controller = useRef<ReturnType<typeof createScene> | null>(null);
  const callbacks = useRef(props);
  callbacks.current = props;
  useEffect(() => {
    try {
      controller.current = createScene(
        host.current!,
        (cell) => callbacks.current.onSelect(cell),
        () => callbacks.current.onUnavailable(),
      );
      controller.current.update(callbacks.current);
    } catch {
      callbacks.current.onUnavailable();
    }
    return () => { controller.current?.dispose(); controller.current = null; };
  }, []);
  useEffect(() => { controller.current?.update(props); }, [props]);
  return <div className="tile-canvas" ref={host} />;
}
