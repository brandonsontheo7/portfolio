/**
 * ScenePoster: pengganti statis objek 3D (reduced WebGL).
 * SVG inline, jadi tidak ada aset tambahan dan tidak ada permintaan jaringan.
 * Warna tile mengikuti variabel CSS --tile-color yang diatur SceneStage
 * (gelap di latar terang, terang di latar --ink).
 */
const COLS = 5;
const ROWS = 5;
const PITCH = 84;
const SIZE = 72;
const ACCENT_TILE = { r: 1, c: 3 }; // satu tile beraksen, sama seperti objek 3D

export default function ScenePoster() {
  const tiles = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = (c - (COLS - 1) / 2) * PITCH - SIZE / 2;
      const y = (r - (ROWS - 1) / 2) * PITCH - SIZE / 2;
      const isAccent = r === ACCENT_TILE.r && c === ACCENT_TILE.c;
      const fill = isAccent ? "var(--accent, #C4512D)" : "var(--tile-color, #141414)";
      tiles.push(
        <g key={`${r}-${c}`}>
          {/* ketebalan tile */}
          <rect x={x + 5} y={y + 6} width={SIZE} height={SIZE} fill={fill} opacity={0.35} />
          <rect x={x} y={y} width={SIZE} height={SIZE} fill={fill} />
        </g>
      );
    }
  }

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 520 420"
      preserveAspectRatio="xMidYMid meet"
      className="h-full w-full"
    >
      <g transform="translate(260 210) skewX(-6) skewY(4)">{tiles}</g>
    </svg>
  );
}
