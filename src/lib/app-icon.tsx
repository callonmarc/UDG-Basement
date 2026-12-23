import { ImageResponse } from "next/og";

export function renderAppIcon(size: number) {
  const border = Math.max(2, Math.round(size * 0.06));
  const fontSize = Math.round(size * 0.5);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#000",
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize,
          fontWeight: 700,
          border: `${border}px solid #ff3b30`,
          letterSpacing: "-0.04em",
        }}
      >
        U
      </div>
    ),
    { width: size, height: size },
  );
}
