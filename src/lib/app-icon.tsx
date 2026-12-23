import { ImageResponse } from "next/og";

export function renderAppIcon(size: number) {
  const s = size;
  const stem = Math.max(4, Math.round(s * 0.16));
  const gap = Math.max(4, Math.round(s * 0.18));
  const floor = Math.max(5, Math.round(s * 0.14));
  const red = Math.max(3, Math.round(s * 0.08));
  const inset = Math.round(s * 0.18);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#000",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: s - inset * 2,
            height: s - inset * 2,
          }}
        >
          <div style={{ display: "flex", flex: 1, justifyContent: "space-between" }}>
            <div style={{ width: stem, height: "100%", background: "#fff" }} />
            <div style={{ width: gap }} />
            <div style={{ width: stem, height: "100%", background: "#fff" }} />
          </div>
          <div style={{ width: "100%", height: floor, background: "#fff", display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
            <div style={{ width: "100%", height: red, background: "#ff3b30" }} />
          </div>
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
