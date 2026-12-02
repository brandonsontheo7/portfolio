"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { Color, Group, InstancedMesh, MathUtils, Object3D, Vector3 } from "three";

/* ------------------------------------------------------------------ *
 * Token dari design.md
 * ------------------------------------------------------------------ */
const INK = "#141414"; // --ink: warna tile di latar terang
const ACCENT = "#C4512D"; // --accent: hanya untuk tile terdekat kursor
const TILE_ON_DARK = "#D9D6D1"; // --bg yang diredupkan: warna tile di latar --ink

/* ------------------------------------------------------------------ *
 * Grid tile
 * ------------------------------------------------------------------ */
const COLS = 5;
const ROWS = 5;
const COUNT = COLS * ROWS;
const SPACING = 1.15;
const TILE = 0.95;
const DEPTH = 0.18;

/* Spring (sama dengan design.md) */
const STIFFNESS = 150;
const DAMPING = 20;

/* Reaksi kursor */
const LOOK_DEPTH = 2.5;
const MAX_ANGLE = 0.9;
const SIGMA = 1.1;
const ACTIVE_MARGIN = 96;
const ACCENT_SPEED = 12;
const REST_EPS = 0.0005;

type PointerState = { x: number; y: number; active: boolean };

type TilesProps = {
  interactive: boolean;
  /** 0 = latar terang (tile --ink), 1 = latar gelap (tile terang). Diisi oleh SceneStage. */
  toneRef?: RefObject<number>;
};

function Tiles({ interactive, toneRef }: TilesProps) {
  const groupRef = useRef<Group>(null);
  const meshRef = useRef<InstancedMesh>(null);
  const pointer = useRef<PointerState>({ x: 0, y: 0, active: false });

  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);

  const tiles = useMemo(() => {
    const px = new Float32Array(COUNT);
    const py = new Float32Array(COUNT);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        px[i] = (c - (COLS - 1) / 2) * SPACING;
        py[i] = ((ROWS - 1) / 2 - r) * SPACING;
      }
    }
    return {
      px,
      py,
      rotX: new Float32Array(COUNT),
      rotY: new Float32Array(COUNT),
      velX: new Float32Array(COUNT),
      velY: new Float32Array(COUNT),
      accent: new Float32Array(COUNT),
    };
  }, []);

  const tmp = useMemo(
    () => ({
      dummy: new Object3D(),
      color: new Color(),
      base: new Color(),
      ink: new Color(INK),
      light: new Color(TILE_ON_DARK),
      accent: new Color(ACCENT),
      point: new Vector3(),
      dir: new Vector3(),
    }),
    []
  );

  // Kursor: dengan frameloop="demand", setiap gerakan perlu invalidate().
  useEffect(() => {
    if (!interactive) return;

    const onMove = (e: PointerEvent) => {
      pointer.current.x = e.clientX;
      pointer.current.y = e.clientY;
      pointer.current.active = true;
      invalidate();
    };
    const onLeave = () => {
      pointer.current.active = false;
      invalidate();
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);

    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
    };
  }, [interactive, invalidate]);

  // Scroll: canvas berpindah dan warna (tone) berubah, jadi render ulang,
  // tetapi hanya kalau canvas sedang terlihat.
  useEffect(() => {
    const onScroll = () => {
      const r = gl.domElement.getBoundingClientRect();
      if (r.bottom > -ACTIVE_MARGIN && r.top < window.innerHeight + ACTIVE_MARGIN) {
        invalidate();
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [gl, invalidate]);

  useLayoutEffect(() => {
    invalidate();
  }, [invalidate]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    const group = groupRef.current;
    if (!mesh || !group) return;

    const dt = Math.min(delta, 1 / 30);

    /* 1. Posisi kursor di bidang scene (z = 0), ruang lokal grup */
    let active = false;
    if (interactive && pointer.current.active) {
      const rect = gl.domElement.getBoundingClientRect();
      const { x, y } = pointer.current;
      const inside =
        x >= rect.left - ACTIVE_MARGIN &&
        x <= rect.right + ACTIVE_MARGIN &&
        y >= rect.top - ACTIVE_MARGIN &&
        y <= rect.bottom + ACTIVE_MARGIN;

      if (inside && rect.width > 0 && rect.height > 0) {
        const ndcX = ((x - rect.left) / rect.width) * 2 - 1;
        const ndcY = -(((y - rect.top) / rect.height) * 2 - 1);

        tmp.point.set(ndcX, ndcY, 0.5).unproject(camera);
        tmp.dir.copy(tmp.point).sub(camera.position).normalize();
        const t = -camera.position.z / tmp.dir.z;
        tmp.point.copy(camera.position).addScaledVector(tmp.dir, t);

        group.updateWorldMatrix(true, false);
        group.worldToLocal(tmp.point);
        active = true;
      }
    }

    const cx = tmp.point.x;
    const cy = tmp.point.y;

    /* 2. Tile terdekat (untuk aksen) */
    let nearest = -1;
    if (active) {
      let best = SPACING * SPACING;
      for (let i = 0; i < COUNT; i++) {
        const dx = cx - tiles.px[i];
        const dy = cy - tiles.py[i];
        const d2 = dx * dx + dy * dy;
        if (d2 < best) {
          best = d2;
          nearest = i;
        }
      }
    }

    /* 3. Warna dasar mengikuti latar (terang → gelap) */
    const tone = toneRef?.current ?? 0;
    tmp.base.copy(tmp.ink).lerp(tmp.light, tone);

    /* 4. Spring per tile */
    let settled = true;
    const accentK = 1 - Math.exp(-ACCENT_SPEED * dt);

    for (let i = 0; i < COUNT; i++) {
      let targetX = 0;
      let targetY = 0;

      if (active) {
        const dx = cx - tiles.px[i];
        const dy = cy - tiles.py[i];
        const influence = Math.exp(-(dx * dx + dy * dy) / (2 * SIGMA * SIGMA));
        targetY = MathUtils.clamp(Math.atan2(dx, LOOK_DEPTH), -MAX_ANGLE, MAX_ANGLE) * influence;
        targetX = -MathUtils.clamp(Math.atan2(dy, LOOK_DEPTH), -MAX_ANGLE, MAX_ANGLE) * influence;
      }

      tiles.velX[i] += (-STIFFNESS * (tiles.rotX[i] - targetX) - DAMPING * tiles.velX[i]) * dt;
      tiles.velY[i] += (-STIFFNESS * (tiles.rotY[i] - targetY) - DAMPING * tiles.velY[i]) * dt;
      tiles.rotX[i] += tiles.velX[i] * dt;
      tiles.rotY[i] += tiles.velY[i] * dt;

      const accentTarget = i === nearest ? 1 : 0;
      tiles.accent[i] += (accentTarget - tiles.accent[i]) * accentK;

      if (
        Math.abs(tiles.rotX[i] - targetX) > REST_EPS ||
        Math.abs(tiles.rotY[i] - targetY) > REST_EPS ||
        Math.abs(tiles.velX[i]) > REST_EPS ||
        Math.abs(tiles.velY[i]) > REST_EPS ||
        Math.abs(tiles.accent[i] - accentTarget) > 0.002
      ) {
        settled = false;
      }

      tmp.dummy.position.set(tiles.px[i], tiles.py[i], 0);
      tmp.dummy.rotation.set(tiles.rotX[i], tiles.rotY[i], 0);
      tmp.dummy.updateMatrix();
      mesh.setMatrixAt(i, tmp.dummy.matrix);

      tmp.color.copy(tmp.base).lerp(tmp.accent, tiles.accent[i]);
      mesh.setColorAt(i, tmp.color);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    if (!settled) invalidate();
  });

  return (
    <group ref={groupRef} rotation={[-0.25, 0.35, 0]}>
      <instancedMesh ref={meshRef} args={[undefined, undefined, COUNT]} frustumCulled={false}>
        <boxGeometry args={[TILE, TILE, DEPTH]} />
        <meshStandardMaterial color="#ffffff" roughness={1} metalness={0} />
      </instancedMesh>
    </group>
  );
}

/**
 * Scene: grid tile 5×5 yang menoleh ke kursor.
 * Mengisi 100% pembungkusnya; ukuran dan posisi diatur oleh SceneStage.
 */
export default function Scene({
  interactive = true,
  toneRef,
  onFail,
}: {
  interactive?: boolean;
  toneRef?: RefObject<number>;
  /** Dipanggil kalau konteks WebGL hilang; SceneStage lalu memakai poster. */
  onFail?: () => void;
}) {
  return (
    <div aria-hidden="true" className="h-full w-full">
      <Canvas
        dpr={[1, 1.5]}
        frameloop="demand"
        camera={{ position: [0, 0, 9], fov: 40 }}
        gl={{ antialias: true, alpha: true }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            onFail?.();
          });
        }}
      >
        <ambientLight intensity={0.85} />
        <directionalLight position={[3, 4, 6]} intensity={1.1} />
        <Tiles interactive={interactive} toneRef={toneRef} />
      </Canvas>
    </div>
  );
}
