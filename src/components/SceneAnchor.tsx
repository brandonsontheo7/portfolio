/**
 * SceneAnchor: ruang kosong yang "dipesan" untuk objek 3D.
 * Canvas tunggal di SceneStage akan bergerak ke posisi anchor ini.
 * Tidak berisi apa pun, jadi layout tidak berubah kalau 3D gagal dimuat.
 */
export default function SceneAnchor({ id }: { id: "about" | "contact" }) {
  return (
    <div
      aria-hidden="true"
      data-scene-anchor={id}
      className="h-[320px] w-full md:h-[420px]"
    />
  );
}
