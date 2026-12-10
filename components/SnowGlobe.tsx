"use client";

import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, useGLTF, useProgress } from "@react-three/drei";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { AGENDA } from "@/lib/agenda";
import { playPuff } from "@/lib/sfx";

const MODEL = "/models/snow-globe.glb";
// Agenda scenes: alternative figures (public/models/scene-<name>.glb) shown instead of the default people
const SCENES = [...new Set(AGENDA.flatMap((a) => (a.scene ? [a.scene] : [])))];
const sceneUrl = (name: string) => `/models/scene-${name}.glb`;
const POP_S = 0.6; // seconds for newly shown figures to pop up
const POP_DELAY = 0.18; // new figures wait a beat so they rise out of the puff
const SHRINK_S = 0.25; // old figures shrink away inside the puff
const GROUND = -0.5; // snow surface (matches blender/snow_globe.py)
const RADIUS = 0.9; // flakes stay inside the glass
const FLAKES = 450;

// zoom: camera inside the globe, input locked. scene: which agenda scene's figures to show (none = default people)
type Props = { shake: number; onShake: () => void; zoom: boolean; scene?: string };

type Figure = { o: THREE.Object3D; y: number; rx: number; ry: number; s: number };

/** Figures (nodes named *Person*) under root, remembering their rest pose so animation can add on top of it.
 * The pose is kept in userData because useGLTF caches the scene: after leaving and returning to the page the
 * nodes still carry the last animated (possibly shrunk-to-nothing) transform. */
function figures(root: THREE.Object3D): Figure[] {
  return root.children
    .filter((o) => o.name.includes("Person"))
    .map((o) => (o.userData.rest ??= { o, y: o.position.y, rx: o.rotation.x, ry: o.rotation.y, s: o.scale.x }));
}

const easeOutBack = (k: number) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;

// Puff-and-sparkle bursts played when figures swap. ponytail: module-level pool like FLAKE_STATE, one globe per page.
const PUFFS = 240, SPARKS = 320;
const pool = (n: number) => ({
  p: new Float32Array(n * 3), v: new Float32Array(n * 3), t0: new Float32Array(n).fill(-99),
  life: new Float32Array(n).fill(1), size: new Float32Array(n), next: 0,
});
const FX = { puff: pool(PUFFS), spark: pool(SPARKS) };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** A cloud of puffs around a figure standing at (x, y, z), and a spray of sparkles out of it. */
function burst(x: number, y: number, z: number, t: number) {
  const add = (P: ReturnType<typeof pool>, n: number, init: (i: number) => void) => {
    for (let k = 0; k < n; k++) {
      const i = P.next++ % P.t0.length;
      P.t0[i] = t;
      init(i);
    }
  };
  add(FX.puff, 7, (i) => {
    FX.puff.p.set([x + rnd(-0.04, 0.04), y + rnd(0.02, 0.26), z + rnd(-0.04, 0.04)], i * 3);
    FX.puff.v.set([rnd(-0.1, 0.1), rnd(0.04, 0.12), rnd(-0.1, 0.1)], i * 3);
    FX.puff.life[i] = rnd(0.55, 0.85);
    FX.puff.size[i] = rnd(0.032, 0.058);
  });
  add(FX.spark, 12, (i) => {
    const a = rnd(0, Math.PI * 2), sp = rnd(0.25, 0.5);
    FX.spark.p.set([x, y + rnd(0.08, 0.22), z], i * 3);
    FX.spark.v.set([Math.cos(a) * sp, rnd(0.25, 0.55), Math.sin(a) * sp], i * 3);
    FX.spark.life[i] = rnd(0.7, 1.15);
    FX.spark.size[i] = rnd(0.016, 0.028);
  });
}

const dummy = new THREE.Object3D();

/** Draws the puff/sparkle pool: puffs billow up and shrink away, sparkles fly out, fall and twinkle. */
function Bursts() {
  const puffs = useRef<THREE.InstancedMesh>(null!);
  const sparks = useRef<THREE.InstancedMesh>(null!);
  useEffect(() => {
    const gold = new THREE.Color("#ffd36b"), white = new THREE.Color("#ffffff");
    for (let i = 0; i < SPARKS; i++) sparks.current.setColorAt(i, i % 3 ? gold : white);
    sparks.current.instanceColor!.needsUpdate = true;
  }, []);
  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime, dt = Math.min(delta, 1 / 30);
    const step = (P: ReturnType<typeof pool>, mesh: THREE.InstancedMesh, drag: number, gravity: number,
      scaleAt: (k: number, size: number, i: number) => number) => {
      for (let i = 0; i < P.t0.length; i++) {
        const k = (t - P.t0[i]) / P.life[i];
        const j = i * 3;
        if (k < 0 || k > 1) {
          dummy.scale.setScalar(0);
        } else {
          P.v[j + 1] += gravity * dt;
          for (let a = 0; a < 3; a++) {
            P.v[j + a] *= Math.exp(-drag * dt);
            P.p[j + a] += P.v[j + a] * dt;
          }
          dummy.position.set(P.p[j], P.p[j + 1], P.p[j + 2]);
          dummy.rotation.set(t * 6 + i, t * 4 + i * 2, 0);
          dummy.scale.setScalar(scaleAt(k, P.size[i], i));
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    step(FX.puff, puffs.current, 2.2, 0, (k, size) => size * Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 0.7);
    step(FX.spark, sparks.current, 1.2, -0.7, (k, size, i) => size * (1 - k) * (0.55 + 0.45 * Math.sin(t * 28 + i)));
  });
  return (
    <>
      <instancedMesh ref={puffs} args={[undefined, undefined, PUFFS]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="white" emissive="white" emissiveIntensity={0.3} roughness={1} transparent opacity={0.92} />
      </instancedMesh>
      <instancedMesh ref={sparks} args={[undefined, undefined, SPARKS]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="white" toneMapped={false} />
      </instancedMesh>
    </>
  );
}

/**
 * One set of figures: the default people (own=false, they live in the globe model) or an agenda scene
 * (own=true, renders its model). Pops in with a bounce when it becomes active, hops when the globe is shaken;
 * scene figures also keep working (a slow chop/dig rock).
 */
function Figures({ root, active, own, energy }: { root: THREE.Object3D; active: boolean; own: boolean; energy: { current: number } }) {
  const figs = useRef<Figure[]>([]);
  const holder = useRef<THREE.Object3D | null>(null);
  const switchAt = useRef<number | null>(null); // when this set was last switched on or off
  const lastK = useRef(0); // its size at that moment, so a set that was showing shrinks from where it was
  const fromK = useRef(0);
  useEffect(() => {
    figs.current = figures(root);
    holder.current = own ? root : null;
  }, [root, own]);
  useEffect(() => {
    switchAt.current = null; // picked up on the next frame: start the swap animation and the puff
  }, [active]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime, e = energy.current;
    if (switchAt.current === null) {
      switchAt.current = t;
      fromK.current = lastK.current;
      if (active || lastK.current > 0.01) figs.current.forEach(({ o }) => burst(o.position.x, o.position.y, o.position.z, t));
      if (active) playPuff(POP_DELAY); // one poof per swap (only the incoming set plays it)
    }
    const age = t - switchAt.current;
    const k = active
      ? age < POP_DELAY ? 0 : easeOutBack(Math.min(1, (age - POP_DELAY) / POP_S))
      : fromK.current * Math.max(0, 1 - age / SHRINK_S) ** 2;
    lastK.current = k;
    if (holder.current) holder.current.visible = active ? age >= POP_DELAY : k > 0.001; // props swap under the puff
    figs.current.forEach(({ o, y, rx, ry, s }, i) => {
      o.visible = k > 0.001;
      o.scale.setScalar(s * Math.max(k, 0.001));
      const dancing = o.name.includes("Dance"); // dancers bounce to the beat and twist; everyone else rocks
      o.position.y = y + Math.abs(Math.sin(t * 11 + i * 1.3)) * 0.07 * e + (dancing ? Math.abs(Math.sin(t * 5 + i * 0.9)) * 0.018 : 0);
      o.rotation.y = ry + Math.sin(t * 9 + i) * 0.6 * e + (dancing ? Math.sin(t * 2.5 + i) * 0.4 : 0);
      if (own) o.rotation.x = rx + Math.sin(t * 5 + i * 1.7) * (dancing ? 0.02 : 0.06);
    });
  });
  return own ? <primitive object={root} /> : null;
}

/** "Pinecone Wrapped '26" title card for the big screen. Fonts are the page's next/font families (gip, moglan). */
async function paintWrapped() {
  await Promise.all([document.fonts.load("120px moglan"), document.fonts.load("500 60px gip")]).catch(() => {});
  const W = 1024, H = 552; // same aspect as the screen in the model
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const g = c.getContext("2d")!;
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#26185f");
  bg.addColorStop(0.55, "#6b3fd6");
  bg.addColorStop(1, "#e2569b");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  for (const [x, y, r, a] of [[180, 120, 220, 0.18], [860, 430, 260, 0.16], [640, 80, 120, 0.12]]) {
    const glow = g.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, `rgba(255,255,255,${a})`);
    glow.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
  }
  g.fillStyle = "#f5eedc";
  g.textAlign = "center";
  g.letterSpacing = "18px";
  g.font = "500 40px gip, sans-serif";
  g.fillText("PINECONE", W / 2 + 9, 150);
  g.letterSpacing = "0px";
  g.font = "150px moglan, serif"; // Moglan has no digits/apostrophe, so "'26" is set in GIP beside it
  const word = "Wrapped", tail = " ’26";
  const ww = g.measureText(word).width;
  g.font = "500 110px gip, sans-serif";
  const tw = g.measureText(tail).width;
  const x0 = W / 2 - (ww + tw) / 2;
  g.textAlign = "left";
  g.font = "150px moglan, serif";
  g.fillText(word, x0, 330);
  g.font = "500 110px gip, sans-serif";
  g.fillText(tail, x0 + ww, 330);
  g.fillStyle = "rgba(245,238,220,0.85)"; // little equaliser bars, a "your year in review" feel
  [0.4, 0.75, 0.55, 1, 0.65, 0.85, 0.45].forEach((h, i) => g.fillRect(W / 2 - 105 + i * 32, 470 - h * 70, 18, h * 70));
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false; // glTF UVs have v=0 at the top
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const SCREENS: Record<string, () => Promise<THREE.Texture>> = { Wrapped_Screen: paintWrapped };

/**
 * Give any screen meshes in a scene their painted picture (unlit, so it glows like a display).
 * UVs are rebuilt from the flat quad's extent (x → u, y → v, top = 0) because the model optimizer strips
 * texture coordinates from untextured meshes.
 */
function paintScreens(root: THREE.Object3D) {
  root.traverse((o) => {
    const paint = SCREENS[o.name];
    if (!paint || !(o instanceof THREE.Mesh)) return;
    const geo = o.geometry as THREE.BufferGeometry;
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox!;
    const pos = geo.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = (pos.getX(i) - min.x) / (max.x - min.x);
      uv[i * 2 + 1] = 1 - (pos.getY(i) - min.y) / (max.y - min.y);
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    paint().then((map) => (o.material = new THREE.MeshBasicMaterial({ map, toneMapped: false })));
  });
}

function SceneFigures({ name, active, energy }: { name: string; active: boolean; energy: { current: number } }) {
  const { scene } = useGLTF(sceneUrl(name));
  useEffect(() => paintScreens(scene), [scene]);
  return <Figures root={scene} active={active} own energy={energy} />;
}

/** One-time tweaks to the loaded GLB; returns the nodes animated on shake. */
function setup(scene: THREE.Object3D) {
  const glass = scene.getObjectByName("Glass") as THREE.Mesh;
  glass.material = new THREE.MeshPhysicalMaterial({
    color: "#e6ecff", transparent: true, opacity: 0.2, roughness: 0.04,
    clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 2, depthWrite: false,
  });
  scene.getObjectByName("Snowflake")!.visible = false;
  const logo = scene.getObjectByName("Logo") as THREE.Mesh;
  (logo.material as THREE.MeshStandardMaterial).envMapIntensity = 0.35; // keep it black, not grey
  return { logo, logoZ: logo.rotation.z };
}

// Snow simulation state. ponytail: module-level, so one globe per page; move into a ref if you ever render two.
const FLAKE_STATE = (() => {
  const p = new Float32Array(FLAKES * 3), v = new Float32Array(FLAKES * 3), s = new Float32Array(FLAKES);
  for (let i = 0; i < FLAKES; i++) {
    let x, y, z;
    do [x, y, z] = [Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1];
    while (Math.hypot(x, y, z) > RADIUS || y < GROUND);
    p.set([x, y, z], i * 3);
    s[i] = 0.5 + Math.random() * 0.8;
  }
  return { p, v, s };
})();

function kickFlakes() {
  const { v } = FLAKE_STATE;
  for (let i = 0; i < FLAKES * 3; i += 3) {
    v[i] = (Math.random() - 0.5) * 3;
    v[i + 1] = 0.5 + Math.random() * 2.5;
    v[i + 2] = (Math.random() - 0.5) * 3;
  }
}
const m = new THREE.Matrix4();

const SHAKE_SPEED = 3.5; // globe speed (world units/s) that counts as a shake
const MAX_OFFSET = { x: 0.6, y: 0.45 }; // how far the globe can be dragged or shaken off-centre
const PHONE_PUSH = 0.03; // globe velocity (units/s) added per m/s² of phone acceleration, per motion event
const SHAKE_KICK = 2.6; // velocity kick on every shake, so taps and phone shakes visibly throw the globe

function Globe({ shake, onShake, zoom, scene: sceneName, onReady }: Props & { onReady: () => void }) {
  const { scene } = useGLTF(MODEL);
  const { camera, size } = useThree();
  const group = useRef<THREE.Group>(null!);
  const snow = useRef<THREE.InstancedMesh>(null!);
  const energy = useRef(0.5);
  // drag: the globe springs toward `target` (pointer while held, centre when released)
  const target = useRef(new THREE.Vector2());
  const pos = useRef(new THREE.Vector2());
  const vel = useRef(new THREE.Vector2());
  const held = useRef(false);
  const push = useRef(new THREE.Vector2()); // phone motion collected between frames
  const locked = useRef(zoom);
  useEffect(() => {
    locked.current = zoom;
  }, [zoom]);

  // Phone motion moves the globe for real: the globe lags behind the phone (inertia) and springs back.
  // accelerationIncludingGravity is used with a high-pass filter because plain `acceleration` is null on some phones.
  useEffect(() => {
    const gravity = new THREE.Vector3();
    let primed = false;
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x == null || a.y == null) return;
      if (!primed) {
        gravity.set(a.x, a.y, a.z ?? 0);
        primed = true;
      }
      gravity.lerp(new THREE.Vector3(a.x, a.y, a.z ?? 0), 0.1);
      if (!locked.current && !held.current) push.current.add(new THREE.Vector2(a.x - gravity.x, a.y - gravity.y));
    };
    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, []);

  const parts = useRef<ReturnType<typeof setup>>(null);
  // the compressed GLB stores quantized vertices with the scale on the node, so bake that scale in
  const flakeGeometry = useMemo(() => {
    const flake = scene.getObjectByName("Snowflake") as THREE.Mesh;
    return flake.geometry.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(), flake.quaternion, flake.scale));
  }, [scene]);
  useEffect(() => {
    parts.current = setup(scene);
    onReady(); // runs once the model is decoded and mounted
  }, [scene, onReady]);

  useEffect(() => {
    if (!shake) return;
    energy.current = 1;
    kickFlakes();
    if (held.current) return; // mid-drag the mouse/finger is already shaking it; a kick would yank it off the pointer
    const angle = Math.random() * Math.PI * 2;
    vel.current.x += Math.cos(angle) * SHAKE_KICK;
    vel.current.y += Math.abs(Math.sin(angle)) * SHAKE_KICK * 0.6; // mostly sideways, a little hop up
  }, [shake]);

  const grab = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (zoom) return;
    const cam = camera as THREE.PerspectiveCamera;
    const k = (2 * cam.position.z * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) / size.height; // world per px
    const [sx, sy, ox, oy] = [e.clientX, e.clientY, target.current.x, target.current.y];
    held.current = true;
    const move = (ev: PointerEvent) =>
      target.current.set(
        THREE.MathUtils.clamp(ox + (ev.clientX - sx) * k, -MAX_OFFSET.x, MAX_OFFSET.x),
        THREE.MathUtils.clamp(oy - (ev.clientY - sy) * k, -MAX_OFFSET.y, MAX_OFFSET.y),
      );
    const release = () => {
      held.current = false;
      target.current.set(0, 0);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
  };

  useFrame((state, delta) => {
    if (!parts.current) return;
    const { logo, logoZ } = parts.current;
    const dt = Math.min(delta, 1 / 30);
    const t = state.clock.elapsedTime;

    // spring the globe toward the target; tight while held, bouncy when let go
    const [stiff, damp] = held.current ? [260, 24] : [110, 10];
    const ax = stiff * (target.current.x - pos.current.x) - damp * vel.current.x;
    const ay = stiff * (target.current.y - pos.current.y) - damp * vel.current.y;
    // phone shake: device x = screen right, y = screen up; the globe is thrown the opposite way (inertia)
    vel.current.x += ax * dt - push.current.x * PHONE_PUSH;
    vel.current.y += ay * dt - push.current.y * PHONE_PUSH;
    push.current.set(0, 0);
    pos.current.addScaledVector(vel.current, dt);
    pos.current.set(
      THREE.MathUtils.clamp(pos.current.x, -MAX_OFFSET.x, MAX_OFFSET.x),
      THREE.MathUtils.clamp(pos.current.y, -MAX_OFFSET.y, MAX_OFFSET.y),
    );
    if (!zoom && vel.current.length() > SHAKE_SPEED) onShake(); // fast drag, flick or release bounce (parent rate-limits)
    energy.current = Math.max(energy.current * Math.exp(-1.4 * dt), Math.min(1, vel.current.length() * 0.3));
    const e = energy.current;

    group.current.position.set(pos.current.x + Math.sin(t * 27) * 0.08 * e, 0.15 + pos.current.y, 0);
    group.current.rotation.z = THREE.MathUtils.clamp(-vel.current.x * 0.08, -0.35, 0.35) + Math.sin(t * 22) * 0.1 * e;
    logo.rotation.z = logoZ + Math.sin(t * 14) * 0.07 * e;

    // snow: slow gravity + water drag + inertia (lags behind the globe's movement),
    // rests on the snow, bounces off the glass
    const { p, v, s } = FLAKE_STATE;
    const drag = Math.exp(-1.3 * dt);
    const ix = -ax * 0.15 * dt, iy = -ay * 0.15 * dt;
    const lift = Math.hypot(ix, iy) > 0.02; // a hard jolt kicks settled flakes up
    for (let i = 0; i < FLAKES; i++) {
      const j = i * 3;
      const rest = p[j + 1] <= GROUND + 0.011;
      v[j] = (v[j] + ix + Math.sin(t * 0.7 + i) * 0.03 * dt) * drag;
      v[j + 1] = (v[j + 1] + iy - 0.25 * dt + (rest && lift ? Math.random() * 0.8 : 0)) * drag;
      v[j + 2] = (v[j + 2] + Math.cos(t * 0.6 + i) * 0.03 * dt + (rest && lift ? (Math.random() - 0.5) * 0.6 : 0)) * drag;
      let x = p[j] + v[j] * dt, y = p[j + 1] + v[j + 1] * dt, z = p[j + 2] + v[j + 2] * dt;
      if (y < GROUND + 0.01) {
        y = GROUND + 0.01;
        v[j] = v[j + 1] = v[j + 2] = 0;
      }
      const d = Math.hypot(x, y, z);
      if (d > RADIUS) {
        x *= RADIUS / d; y *= RADIUS / d; z *= RADIUS / d;
        v[j] *= -0.3; v[j + 1] *= -0.3; v[j + 2] *= -0.3;
      }
      p[j] = x; p[j + 1] = y; p[j + 2] = z;
      m.makeScale(s[i], s[i], s[i]).setPosition(x, y, z);
      snow.current.setMatrixAt(i, m);
    }
    snow.current.instanceMatrix.needsUpdate = true;
  });

  const tap = (ev: ThreeEvent<MouseEvent>) => {
    ev.stopPropagation();
    if (!zoom && ev.delta < 8) onShake(); // a plain tap/click shakes too; drags are handled by grab
  };

  return (
    <group ref={group} position={[0, 0.15, 0]} onPointerDown={grab} onClick={tap}
      onPointerOver={() => (document.body.style.cursor = "grab")} onPointerOut={() => (document.body.style.cursor = "")}>
      <primitive object={scene} />
      <Figures root={scene} active={!sceneName} own={false} energy={energy} />
      <Bursts />
      {/* each scene loads in the background: the globe shows as soon as its own model is in, not after all of them */}
      {SCENES.map((n) => (
        <Suspense key={n} fallback={null}>
          <SceneFigures name={n} active={sceneName === n} energy={energy} />
        </Suspense>
      ))}
      <instancedMesh ref={snow} args={[flakeGeometry, undefined, FLAKES]} frustumCulled={false}>
        <meshStandardMaterial color="white" emissive="white" emissiveIntensity={0.4} />
      </instancedMesh>
    </group>
  );
}

const BASE_FOV = 32;
const GOAL = new THREE.Vector3();
const AIM = new THREE.Vector3();
const LOOK = new THREE.Vector3();

/** Frames the whole globe (pulled back on portrait screens), or glides inside it when zoomed. */
function Rig({ zoom }: { zoom: boolean }) {
  useFrame(({ camera, size }, delta) => {
    const cam = camera as THREE.PerspectiveCamera;
    const tan = Math.tan(THREE.MathUtils.degToRad(BASE_FOV / 2));
    const far = Math.max(1.4 / tan, 1.2 / (tan * (size.width / size.height)));
    // zoomed: right up against the glass, wide lens: the logo arches over the people with snow falling between
    GOAL.set(0, zoom ? 0.3 : 0.2, zoom ? 1.45 : far);
    AIM.set(0, zoom ? 0.12 : 0, 0);
    const k = 1 - Math.exp(-(zoom ? 2.2 : 3) * delta);
    cam.fov = THREE.MathUtils.lerp(cam.fov, zoom ? 55 : BASE_FOV, k);
    cam.updateProjectionMatrix();
    cam.position.lerp(GOAL, k);
    LOOK.lerp(AIM, k);
    cam.lookAt(LOOK);
  });
  return null;
}

/** Spinning snowflake with download percentage (page.tsx shows a plain one while this code loads). */
function GlobeLoader({ progress }: { progress: number }) {
  return (
    <div role="status" className="absolute inset-0 grid place-items-center">
      <div className="flex flex-col items-center gap-2 text-white/90">
        <span className="text-5xl motion-safe:animate-spin [animation-duration:2.5s]">❄</span>
        <span className="text-sm font-medium">
          Loading… {Math.round(progress)}%
        </span>
      </div>
    </div>
  );
}

function Loader() {
  const { progress } = useProgress();
  return <GlobeLoader progress={Math.min(progress, 99)} />; // 100% = downloaded, not yet decoded/drawn
}

export default function SnowGlobe(props: Props) {
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []); // stable, so setup() runs once
  return (
    <div className="relative size-full">
      {!ready && <Loader />}
      <Scene {...props} onReady={onReady} />
    </div>
  );
}

function Scene(props: Props & { onReady: () => void }) {
  // resize: measure the layout size, not the slid/scaled box (the parent is transformed while the agenda list is
  // open), and don't re-measure on scroll, or scrolling the list would stretch the canvas and push the globe aside
  return (
    <Canvas dpr={[1, 2]} camera={{ fov: BASE_FOV }} style={{ touchAction: "none" }} resize={{ offsetSize: true, scroll: false }}>
      <Rig zoom={props.zoom} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[3, 5, 4]} intensity={2.2} />
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={3} position={[-3, 3, 4]} scale={[3, 2, 1]} />
        <Lightformer form="rect" intensity={2} position={[4, 1, 3]} scale={[2, 3, 1]} />
        <Lightformer form="ring" intensity={2} color="#b9b2ff" position={[0, 4, -3]} scale={3} />
        <Lightformer intensity={1} color="#7f8cff" position={[0, -3, 0]} rotation-x={Math.PI / 2} scale={10} />
        <Lightformer intensity={1.5} color="#fff4e0" position={[0, 0, 6]} scale={[12, 6, 1]} />
        <Lightformer intensity={1.2} color="#c9c4ff" position={[0, 0, -6]} scale={[12, 6, 1]} />
      </Environment>
      <Globe {...props} />
      <ContactShadows position={[0, -1.17, 0]} opacity={0.35} scale={4} blur={2.5} far={1.5} />
    </Canvas>
  );
}

useGLTF.preload(MODEL);
SCENES.forEach((n) => useGLTF.preload(sceneUrl(n)));
