"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Color, Group, InstancedMesh, MathUtils, Object3D, Vector3 } from "three";

/* ------------------------------------------------------------------ *
 * Token dari design.md
 * ------------------------------------------------------------------ */
const INK = "#141414"; // --ink
const ACCENT = "#C4512D"; // --accent

/* ------------------------------------------------------------------ *
 * Grid tile
 * ------------------------------------------------------------------ */
const COLS = 5;
const ROWS = 5;
const COUNT = COLS * ROWS;
const SPACING = 1.15; // jarak antar pusat tile
const TILE = 0.95; // lebar/tinggi tile
const DEPTH = 0.18; // ketebalan tile

/* Spring (sama dengan spesifikasi design.md) */
const STIFFNESS = 150;
const DAMPING = 20;

/* Reaksi kursor */
const LOOK_DEPTH = 2.5; // makin kecil, makin tajam tile menoleh
const MAX_ANGLE = 0.9; // radian
const SIGMA = 1.1; // radius pengaruh (±1/3 lebar grid)
const ACTIVE_MARGIN = 96; // px di luar canvas yang masih dianggap "aktif"
const ACCENT_SPEED = 12; // kecepatan transisi warna aksen
const REST_EPS = 0.0005;

type PointerState = { x: number; y: number; active: boolean };

function Tiles({ interactive }: { interactive: boolean }) {
  const groupRef = useRef<Group>(null);
  const meshRef = useRef<InstancedMesh>(null);
  const pointer = useRef<PointerState>({ x: 0, y: 0, active: false });

  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);

  // Data per tile: posisi tetap, rotasi, kecepatan, nilai aksen.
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

  // Objek kerja yang dipakai ulang (hindari alokasi di setiap frame).
  const tmp = useMemo(
    () => ({
      dummy: new Object3D(),
      color: new Color(),
      ink: new Color(INK),
      accent: new Color(ACCENT),
      point: new Vector3(),
      dir: new Vector3(),
    }),
    []
  );

  // Listener kursor. Dengan frameloop="demand", setiap gerakan harus
  // memanggil invalidate() supaya satu frame baru dirender.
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
    const onScroll = () => {
      if (pointer.current.active) invalidate();
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);

    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", onScroll);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
    };
  }, [interactive, invalidate]);

  // Render pertama (pose diam).
  useLayoutEffect(() => {
    invalidate();
  }, [invalidate]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    const group = groupRef.current;
    if (!mesh || !group) return;

    const dt = Math.min(delta, 1 / 30);

    /* 1. Posisi kursor di bidang scene (z = 0), dalam ruang lokal grup */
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
      let best = SPACING * SPACING; // harus berada di dalam area tile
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

    /* 3. Spring per tile */
    let settled = true;
    const accentK = 1 - Math.exp(-ACCENT_SPEED * dt);

    for (let i = 0; i < COUNT; i++) {
      let targetX = 0;
      let targetY = 0;

      if (active) {
        const dx = cx - tiles.px[i];
        const dy = cy - tiles.py[i];
        const influence = Math.exp(-(dx * dx + dy * dy) / (2 * SIGMA * SIGMA));
        // Tile menoleh ke arah kursor; kuatnya mereda sesuai jarak.
        targetY = MathUtils.clamp(Math.atan2(dx, LOOK_DEPTH), -MAX_ANGLE, MAX_ANGLE) * influence;
        targetX = -MathUtils.clamp(Math.atan2(dy, LOOK_DEPTH), -MAX_ANGLE, MAX_ANGLE) * influence;
      }

      // Spring: a = -k(x - target) - c v  (semi-implicit Euler)
      tiles.velX[i] += (-STIFFNESS * (tiles.rotX[i] - targetX) - DAMPING * tiles.velX[i]) * dt;
      tiles.velY[i] += (-STIFFNESS * (tiles.rotY[i] - targetY) - DAMPING * tiles.velY[i]) * dt;
      tiles.rotX[i] += tiles.velX[i] * dt;
      tiles.rotY[i] += tiles.velY[i] * dt;

      // Aksen hanya untuk tile terdekat.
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

      /* 4. Tulis ke instance */
      tmp.dummy.position.set(tiles.px[i], tiles.py[i], 0);
      tmp.dummy.rotation.set(tiles.rotX[i], tiles.rotY[i], 0);
      tmp.dummy.updateMatrix();
      mesh.setMatrixAt(i, tmp.dummy.matrix);

      tmp.color.copy(tmp.ink).lerp(tmp.accent, tiles.accent[i]);
      mesh.setColorAt(i, tmp.color);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    // Lanjutkan render hanya selama masih ada gerak.
    if (!settled) invalidate();
  });

  return (
    // Kemiringan dasar tetap, supaya ketebalan tile terbaca saat idle.
    <group ref={groupRef} rotation={[-0.25, 0.35, 0]}>
      <instancedMesh
        ref={meshRef}
        args={[undefined, undefined, COUNT]}
        frustumCulled={false}
      >
        <boxGeometry args={[TILE, TILE, DEPTH]} />
        <meshStandardMaterial color="#ffffff" roughness={1} metalness={0} />
      </instancedMesh>
    </group>
  );
}

/**
 * Scene (Fase 2): grid tile 5×5 yang menoleh ke kursor.
 * `interactive={false}` menyiapkan pose statis untuk Fase 3
 * (reduced-motion dan perangkat sentuh).
 */
export default function Scene({ interactive = true }: { interactive?: boolean }) {
  return (
    <div aria-hidden="true" className="h-[320px] w-full md:h-[420px]">
      <Canvas
        dpr={[1, 1.5]}
        frameloop="demand"
        camera={{ position: [0, 0, 9], fov: 40 }}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={0.85} />
        <directionalLight position={[3, 4, 6]} intensity={1.1} />
        <Tiles interactive={interactive} />
      </Canvas>
    </div>
  );
}
