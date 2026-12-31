import { QuestionPageClient } from "@/components/questions/QuestionPageClient";
import { JsonLd } from "@/components/seo/JsonLd";
import { loadPublicQuestionThread } from "@/lib/community/publicLoaders";
import { absoluteUrl, clipDescription, pageMetadata } from "@/lib/seo/site";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const thread = await loadPublicQuestionThread(id);
  if (!thread) {
    return pageMetadata({
      title: "Question",
      description: "This question is unavailable.",
      path: `/q/${id}`,
    });
  }
  const body =
    thread.question.body?.join(" ") || thread.question.excerpt || thread.question.title;
  return pageMetadata({
    title: thread.question.title,
    description: body,
    path: `/q/${id}`,
    image: absoluteUrl(`/q/${id}/opengraph-image`),
    imageAlt: thread.question.title,
    type: "article",
  });
}

export default async function QuestionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const thread = await loadPublicQuestionThread(id);
  if (!thread) {
    return <QuestionPageClient id={id} />;
  }

  const accepted = thread.answers.find((a) => a.accepted);
  const suggested = thread.answers.filter((a) => !a.accepted);
  const questionText =
    thread.question.body?.join("\n\n") || thread.question.excerpt || thread.question.title;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "QAPage",
    mainEntity: {
      "@type": "Question",
      name: thread.question.title,
      text: questionText,
      answerCount: thread.answers.length,
      author: {
        "@type": "Person",
        name: thread.question.asker,
      },
      ...(accepted
        ? {
            acceptedAnswer: {
              "@type": "Answer",
              text: accepted.body.join("\n\n"),
              upvoteCount: accepted.votes,
              author: { "@type": "Person", name: accepted.name },
            },
          }
        : {}),
      ...(suggested.length
        ? {
            suggestedAnswer: suggested.map((answer) => ({
              "@type": "Answer",
              text: answer.body.join("\n\n"),
              upvoteCount: answer.votes,
              author: { "@type": "Person", name: answer.name },
            })),
          }
        : {}),
    },
    url: absoluteUrl(`/q/${id}`),
    description: clipDescription(questionText),
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <QuestionPageClient
        id={id}
        initialQuestion={thread.question}
        initialAnswers={thread.answers}
      />
    </>
  );
}
