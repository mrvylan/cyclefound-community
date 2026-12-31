import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

export function brandedOgImage(opts: { eyebrow: string; title: string; detail?: string }) {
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
            fontSize: 26,
            letterSpacing: 3,
            textTransform: "uppercase",
            color: "#527D31",
            fontWeight: 600,
          }}
        >
          {opts.eyebrow}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            style={{
              display: "flex",
              fontSize: 56,
              lineHeight: 1.1,
              color: "#10171B",
              fontWeight: 700,
            }}
          >
            {opts.title.slice(0, 90)}
          </div>
          {opts.detail ? (
            <div style={{ display: "flex", fontSize: 28, color: "#525651" }}>
              {opts.detail.slice(0, 120)}
            </div>
          ) : null}
        </div>
      </div>
    ),
    OG_SIZE,
  );
}

export async function photoOgImage(opts: {
  photoUrl?: string | null;
  eyebrow: string;
  title: string;
  detail?: string;
}) {
  if (!opts.photoUrl) return brandedOgImage(opts);
  try {
    const res = await fetch(opts.photoUrl);
    if (!res.ok) return brandedOgImage(opts);
    const bytes = await res.arrayBuffer();
    const contentType = res.headers.get("content-type") || "image/jpeg";
    const src = `data:${contentType};base64,${Buffer.from(bytes).toString("base64")}`;
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            background: "#10171B",
            position: "relative",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt=""
            width={1200}
            height={630}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              display: "flex",
              flexDirection: "column",
              gap: 8,
              padding: "36px 48px",
              background: "linear-gradient(transparent, rgba(16,23,27,0.82))",
            }}
          >
            <div
              style={{
                display: "flex",
                fontSize: 22,
                letterSpacing: 2,
                textTransform: "uppercase",
                color: "#6F963B",
              }}
            >
              {opts.eyebrow}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 44,
                color: "#FFFFFF",
                fontWeight: 700,
              }}
            >
              {opts.title.slice(0, 80)}
            </div>
          </div>
        </div>
      ),
      OG_SIZE,
    );
  } catch {
    return brandedOgImage(opts);
  }
}
