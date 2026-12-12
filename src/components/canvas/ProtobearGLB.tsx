import { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF, useAnimations } from "@react-three/drei";
import * as THREE from "three";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { CharacterDefinition } from "@/content/characters";
import { LifeController, type LifeOutput } from "./characterLife";
import { lifePrefs } from "@/state/lifePrefs";
import { useMouseRef } from "@/hooks/useMouse";
import warbearUrl from "@/assets/models/warbear.glb";
import frostUrl from "@/assets/models/frost.glb";
import shadowUrl from "@/assets/models/shadow.glb";
import titanUrl from "@/assets/models/titan.glb";
import warbearSangarUrl from "@/assets/models/warbear-sangar.glb";
import frostSangarUrl from "@/assets/models/frost-sangar.glb";
import shadowSangarUrl from "@/assets/models/shadow-sangar.glb";
import titanSangarUrl from "@/assets/models/titan-sangar.glb";

/**
 * The authored MK1 — a rigged, skinned GLB from the Blender character
 * pipeline (tools/blender/build_bear.py) with a baked idle animation,
 * replacing the procedural primitive build in the scenes. The procedural
 * bear remains the fallback while the model streams (and lives on as the
 * MK0 hologram concept).
 *
 * LIFE PASS: a LifeController runs after the AnimationMixer every frame and
 * is the single writer of all procedural offsets — blink (eye meshes),
 * ear twitch (ear meshes), clamped head tracking, weapon-inspect and deploy
 * modes on the arm bones. Reduced-motion keeps the baked breath + blink and
 * drops tracking/inspect.
 */

const qTmp = new THREE.Quaternion();
const eTmp = new THREE.Euler();

const URLS: Record<string, string> = {
  warbear: warbearUrl,
  frost: frostUrl,
  shadow: shadowUrl,
  titan: titanUrl,
  "warbear-sangar": warbearSangarUrl,
  "frost-sangar": frostSangarUrl,
  "shadow-sangar": shadowSangarUrl,
  "titan-sangar": titanSangarUrl,
};

function GLBInstance({ url, reduced, emissive }: { url: string; reduced: boolean; emissive: string }) {
  // skeleton-safe clone so the backdrop and the Archive can mount instances
  const { scene } = useGLTF(url);
  const cloned = useMemo(() => skeletonClone(scene), [scene]);
  const group = useRef<THREE.Group>(null);
  const { actions, names } = useAnimations(cloned.animations, group);
  const mouse = useMouseRef();

  // ---- life-layer targets, resolved once per instance ----
  const rig = useMemo(() => {
    const bones: Record<string, THREE.Bone> = {};
    const meshes: Record<string, THREE.Mesh> = {};
    const eyeBase: Record<string, number> = {};
    cloned.traverse((o) => {
      // v3 models are rigid bone-parented parts — bones arrive as plain
      // nodes (no SkinnedMesh), so traverse by isBone
      if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone;
      const m = o as THREE.Mesh;
      if (m.isMesh && /^(eyeL|eyeR|earL|earR)$/.test(m.name)) {
        meshes[m.name] = m;
        if (/^eye/.test(m.name)) eyeBase[m.name] = m.scale.y; // authored node scale
      }
    });
    // bones the baked action drives (tracks named "<bone>.<property>")
    const driven = new Set<string>(
      (cloned.animations[0]?.tracks ?? []).map((t) => t.name.split(".")[0]),
    );
    // rest quats for the bones the life layer offsets (captured BEFORE the
    // mixer's first update — the render-time skeleton sits at rest here)
    const rest: Record<string, THREE.Quaternion> = {};
    for (const name of ["head", "upArmR", "foreArmR"]) {
      const b = bones[name];
      if (b) rest[name] = b.quaternion.clone();
    }
    return { bones, meshes, eyeBase, driven, rest };
  }, [cloned]);

  const life = useMemo(() => new LifeController(), []);

  // emissive armor accents follow the variant's identity color
  useEffect(() => {
    cloned.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const mat = m as THREE.MeshStandardMaterial;
        if (mat?.name?.toLowerCase().includes("emit")) {
          mat.emissive.setStyle(emissive);
          mat.color.setStyle(emissive);
        }
      }
    });
  }, [cloned, emissive]);

  // base idle
  useEffect(() => {
    const idle = names.find((n) => /idle/i.test(n)) ?? names[0];
    const action = idle ? actions[idle] : undefined;
    if (action) {
      action.reset().fadeIn(0.4).play();
      if (reduced) action.paused = true;
    }
    return () => {
      if (action) action.stop();
    };
  }, [actions, names, reduced]);

  // deploy trigger comes from the arcade's launch flow
  useEffect(() => {
    const onDeploy = () => life.deploy();
    window.addEventListener("pbmk1:deploy-pose", onDeploy);
    return () => window.removeEventListener("pbmk1:deploy-pose", onDeploy);
  }, [life]);

  // ---- the life layer: runs after the mixer, one writer per bone ----
  const out = useRef<LifeOutput | null>(null);
  useFrame((_, dt) => {
    const wq = window as unknown as Record<string, number>;
    wq.__pbLifeFrames = (wq.__pbLifeFrames ?? 0) + 1;
    const d = Math.min(dt, 1 / 20);
    if (d <= 0) return;
    const o = life.update({
      pointerX: mouse.x, // already normalized -1..1 by MouseProvider
      pointerY: mouse.y,
      reduced,
      tracking: lifePrefs.get(),
      gameOpen: document.body.dataset.arcadeOpen === "1",
      dt: d,
      t: 0,
    });
    out.current = o; // persistent object from the controller

    // quaternion composition (skill: game bones use QUATERNION, never euler
    // accumulation — euler += on undriven bones winds up forever)
    let yaw = o.headYaw;
    let pitch = o.headPitch;
    let armZ = 0;
    let armX = 0;
    let foreX = 0;
    if (o.inspectWeight > 0.001) {
      yaw += o.inspectWeight * -0.25;
      pitch += o.inspectWeight * 0.12;
      armZ -= o.inspectWeight * 0.85;
      armX -= o.inspectWeight * 0.35;
      foreX += o.inspectWeight * 1.5;
    }
    if (o.deployWeight > 0.001) {
      armX -= o.deployWeight * 0.25;
      armZ += o.deployWeight * 0.15;
    }
    const head = rig.bones["head"];
    if (head) {
      eTmp.set(pitch, yaw, 0, "YXZ");
      qTmp.setFromEuler(eTmp);
      if (rig.driven.has("head")) {
        head.quaternion.multiply(qTmp); // mixer rewrites the base every frame
      } else {
        head.quaternion.copy(rig.rest.head).multiply(qTmp); // idempotent
      }
    }
    const ua = rig.bones["upArmR"];
    if (ua) {
      eTmp.set(armX, 0, armZ, "XYZ");
      qTmp.setFromEuler(eTmp);
      if (rig.driven.has("upArmR")) ua.quaternion.multiply(qTmp);
      else ua.quaternion.copy(rig.rest.upArmR).multiply(qTmp);
    }
    const fa = rig.bones["foreArmR"];
    if (fa) {
      eTmp.set(foreX, 0, 0, "XYZ");
      qTmp.setFromEuler(eTmp);
      if (rig.driven.has("foreArmR")) fa.quaternion.multiply(qTmp);
      else fa.quaternion.copy(rig.rest.foreArmR).multiply(qTmp);
    }
    // blink + ear twitch on the separate face meshes (scale multiplies the
    // authored node scale — never replaces it)
    const eyeL = rig.meshes["eyeL"];
    const eyeR = rig.meshes["eyeR"];
    if (eyeL) eyeL.scale.y = rig.eyeBase.eyeL * Math.max(0.06, o.blink);
    if (eyeR) eyeR.scale.y = rig.eyeBase.eyeR * Math.max(0.06, o.blink);
    const earL = rig.meshes["earL"];
    const earR = rig.meshes["earR"];
    if (earL) earL.rotation.z = o.earL;
    if (earR) earR.rotation.z = o.earR;
  });

  // QA hooks — live life-layer state for runtime verification probes
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__pbLife = life.output;
    w.__pbLifeBones = rig.bones;
    w.__pbLifeMeshes = rig.meshes;
    w.__pbLifeForceBlink = () => life.forceBlink();
    return () => {
      delete w.__pbLife;
      delete w.__pbLifeBones;
      delete w.__pbLifeMeshes;
      delete w.__pbLifeForceBlink;
    };
  }, [rig, life]);

  return (
    <group ref={group}>
      <primitive object={cloned} />
    </group>
  );
}

export function ProtobearGLB({
  character,
  reduced,
}: {
  character: CharacterDefinition;
  reduced: boolean;
}) {
  const url = URLS[character.id] ?? URLS.warbear;
  // pipeline models stand ~1.9 m on z=0 — the same footprint as the
  // procedural build, so scene placement is unchanged. The authored face
  // points −Z after the glTF export; the scenes stage the operative on +Z,
  // so turn him around to face the camera.
  return (
    <group scale={character.scale ?? 1}>
      <group rotation-y={Math.PI}>
        <Suspense fallback={null}>
          <GLBInstance key={character.id} url={url} reduced={reduced} emissive={character.emissive} />
        </Suspense>
      </group>
    </group>
  );
}

/**
 * Warm one variant's loader. The archive calls this on hover/focus so the
 * model a visitor is about to choose is already in flight, while the other
 * three stay off the wire until they are actually selected (audit 3D-001:
 * 2.0 MB of models used to load before first paint).
 */
export function preloadVariant(id: string) {
  const url = URLS[id];
  if (url) useGLTF.preload(url);
}

// The backdrop always shows WARBEAR, so that one model is worth its bytes.
useGLTF.preload(URLS.warbear);
