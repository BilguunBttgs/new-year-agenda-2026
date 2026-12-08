"use client";

import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, PresentationControls, useGLTF } from "@react-three/drei";
import { useEffect, useRef } from "react";
import * as THREE from "three";

const MODEL = "/models/snow-globe.glb";
const GROUND = -0.5; // snow surface (matches blender/snow_globe.py)
const RADIUS = 0.9; // flakes stay inside the glass
const FLAKES = 450;

type Props = { shake: number; onTap: () => void };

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
  const people = scene.children
    .filter((o) => o.name.startsWith("Person_"))
    .map((o) => ({ o, y: o.position.y, ry: o.rotation.y }));
  return { logo, logoZ: logo.rotation.z, people };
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

function Globe({ shake, onTap }: Props) {
  const { scene } = useGLTF(MODEL);
  const group = useRef<THREE.Group>(null!);
  const snow = useRef<THREE.InstancedMesh>(null!);
  const energy = useRef(0.5);

  const parts = useRef<ReturnType<typeof setup>>(null);
  const flakeGeometry = (scene.getObjectByName("Snowflake") as THREE.Mesh).geometry;
  useEffect(() => {
    parts.current = setup(scene);
  }, [scene]);

  useEffect(() => {
    if (!shake) return;
    energy.current = 1;
    kickFlakes();
  }, [shake]);

  useFrame((state, delta) => {
    if (!parts.current) return;
    const { logo, logoZ, people } = parts.current;
    const dt = Math.min(delta, 1 / 30);
    const t = state.clock.elapsedTime;
    const e = (energy.current *= Math.exp(-1.4 * dt));

    group.current.rotation.z = Math.sin(t * 22) * 0.08 * e;
    group.current.position.x = Math.sin(t * 27) * 0.05 * e;
    logo.rotation.z = logoZ + Math.sin(t * 14) * 0.05 * e;
    people.forEach(({ o, y, ry }, i) => {
      o.position.y = y + Math.abs(Math.sin(t * 11 + i * 1.3)) * 0.07 * e;
      o.rotation.y = ry + Math.sin(t * 9 + i) * 0.6 * e;
    });

    // snow: slow gravity + water drag, rests on the snow, bounces off the glass
    const { p, v, s } = FLAKE_STATE;
    const drag = Math.exp(-1.3 * dt);
    for (let i = 0; i < FLAKES; i++) {
      const j = i * 3;
      v[j] = (v[j] + Math.sin(t * 0.7 + i) * 0.03 * dt) * drag;
      v[j + 1] = (v[j + 1] - 0.25 * dt) * drag;
      v[j + 2] = (v[j + 2] + Math.cos(t * 0.6 + i) * 0.03 * dt) * drag;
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
    if (ev.delta < 8) onTap(); // ignore drags
  };

  return (
    <group ref={group} position={[0, 0.15, 0]} onClick={tap}>
      <primitive object={scene} />
      <instancedMesh ref={snow} args={[flakeGeometry, undefined, FLAKES]} frustumCulled={false}>
        <meshStandardMaterial color="white" emissive="white" emissiveIntensity={0.4} />
      </instancedMesh>
    </group>
  );
}

/** Pull the camera back on narrow (portrait) screens so the whole globe fits. */
function Fit() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    cam.position.set(0, 0.2, Math.max(1.4 / tan, 1.2 / (tan * (size.width / size.height))));
    cam.lookAt(0, 0, 0);
  }, [camera, size]);
  return null;
}

export default function SnowGlobe(props: Props) {
  return (
    <Canvas dpr={[1, 2]} camera={{ fov: 32 }} style={{ touchAction: "none" }}>
      <Fit />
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
      <PresentationControls global={false} cursor snap polar={[-0.15, 0.25]} azimuth={[-0.7, 0.7]}>
        <Globe {...props} />
      </PresentationControls>
      <ContactShadows position={[0, -1.17, 0]} opacity={0.35} scale={4} blur={2.5} far={1.5} />
    </Canvas>
  );
}

useGLTF.preload(MODEL);
