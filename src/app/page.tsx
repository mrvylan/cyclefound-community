import { Suspense } from "react";
import { HomeAskBox } from "@/components/HomeAskBox";
import { HomeFeed } from "@/components/HomeFeed";
import { HomeGarages } from "@/components/HomeGarages";
import { HomeHero } from "@/components/HomeHero";
import { HomeOnboardedBanner } from "@/components/HomeOnboardedBanner";
import { HomeFoundingSpots } from "@/components/HomeFoundingSpots";
import {
  HomeBrowseExpertise,
  HomeRecentlyListed,
  HomeTopContributors,
  HomeTopHelpers,
  HomeUnansweredForYou,
  HomeWantedBoard,
  HomeYourQuestions,
} from "@/components/HomeMockPanels";
import { Feature } from "@/components/Feature";
import {
  loadPublicGarages,
  loadPublicQuestions,
} from "@/lib/community/publicLoaders";
import { pageMetadata } from "@/lib/seo/site";

export const metadata = pageMetadata({
  title: "Every bike has a story",
  description:
    "Show your collection, track down rare parts, and get help from people who own and work on the same bikes.",
  path: "/",
});

export default async function HomePage() {
  const [questions, garages] = await Promise.all([
    loadPublicQuestions(),
    loadPublicGarages(),
  ]);
  const heroPhotos: string[] = [];
  for (const garage of garages) {
    for (const src of garage.photos) {
      if (!heroPhotos.includes(src)) heroPhotos.push(src);
      if (heroPhotos.length >= 3) break;
    }
    if (heroPhotos.length >= 3) break;
  }

  return (
    <>
      <Suspense fallback={null}>
        <HomeOnboardedBanner />
      </Suspense>

      <HomeHero initialPhotos={heroPhotos} />

      <div className="mx-auto max-w-[1280px] px-8 pt-3">
        <HomeFoundingSpots />
      </div>

      <HomeGarages initialGarages={garages} serverLoaded />

      <section className="border-y border-line bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-8 py-12">
          <div>
            <p className="eyebrow m-0">Ask the community</p>
            <h2 className="section-title m-0 mt-1 text-[clamp(24px,3vw,32px)]">
              Get help from people who own the same bikes
            </h2>
          </div>
          <HomeAskBox />
        </div>
      </section>

      <section className="mx-auto flex max-w-[1280px] flex-wrap items-start gap-8 px-8 py-10">
        <HomeFeed initialQuestions={questions} serverLoaded />

        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
          <HomeYourQuestions />

          <HomeUnansweredForYou />

          <Feature name="topContributors">
            <HomeTopContributors />
          </Feature>

          <HomeTopHelpers />

          <HomeRecentlyListed />

          <Feature name="homeWantedBoard">
            <HomeWantedBoard />
          </Feature>

          <HomeBrowseExpertise />
        </aside>
      </section>
    </>
  );
}
