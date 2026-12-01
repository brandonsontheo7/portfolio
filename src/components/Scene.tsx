"use client";

import { Canvas } from "@react-three/fiber";

// Warna dari token design.md
const INK = "#141414";

/**
 * Scene (Fase 1: uji pipeline).
 * Satu kubus matte untuk memastikan R3F jalan. Akan diganti grid tile di Fase 2.
 */
export default function Scene() {
  return (
    <div
      aria-hidden="true"
      className="h-[320px] w-full md:h-[420px]"
    >
      <Canvas
        dpr={[1, 1.5]}
        frameloop="demand"
        camera={{ position: [0, 0, 4], fov: 40 }}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={0.9} />
        <directionalLight position={[3, 4, 5]} intensity={1.1} />
        <mesh rotation={[0.5, 0.7, 0]}>
          <boxGeometry args={[1.4, 1.4, 1.4]} />
          <meshStandardMaterial color={INK} roughness={1} metalness={0} />
        </mesh>
      </Canvas>
    </div>
  );
}
