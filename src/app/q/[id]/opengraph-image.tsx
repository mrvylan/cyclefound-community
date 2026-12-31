import { ImageResponse } from "next/og";
import { loadPublicQuestionThread } from "@/lib/community/publicLoaders";

export const alt = "Cycle Found question";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function QuestionOpenGraphImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const thread = await loadPublicQuestionThread(id, { publicOnly: true });
  const title = thread?.question.title || "Question on Cycle Found";
  const excerpt =
    thread?.question.excerpt ||
    thread?.question.body?.[0] ||
    "Ask the community";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#10171B",
          padding: "72px",
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 26,
            letterSpacing: 3,
            textTransform: "uppercase",
            color: "#6F963B",
            fontWeight: 600,
          }}
        >
          Cycle Found · Question
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              display: "flex",
              fontSize: 56,
              lineHeight: 1.1,
              color: "#FFFFFF",
              fontWeight: 700,
            }}
          >
            {title.slice(0, 110)}
          </div>
          <div style={{ display: "flex", fontSize: 28, color: "#B8BCC2" }}>
            {excerpt.slice(0, 140)}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
