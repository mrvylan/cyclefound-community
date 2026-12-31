import { ImageResponse } from "next/og";

export const alt = "Cycle Found — Ask · Share · Ride";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#F8F7F4",
          padding: "72px",
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 28,
            letterSpacing: 4,
            textTransform: "uppercase",
            color: "#527D31",
            fontWeight: 600,
          }}
        >
          Ask · Share · Ride
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div
            style={{
              display: "flex",
              fontSize: 72,
              lineHeight: 1.05,
              color: "#10171B",
              fontWeight: 800,
            }}
          >
            Every bike has a story.
          </div>
          <div style={{ display: "flex", fontSize: 32, color: "#525651" }}>
            Park yours on Cycle Found.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
