import { AlliesMarquee } from "@/components/home/allies-marquee"
import { BuildersMap } from "@/components/home/builders-map"
import { CharlasStrip } from "@/components/home/charlas-strip"
import { Faq, HomeFooter, HomeNav, InPerson, JoinCta, Paths } from "@/components/home/home-sections"
import { CommunityJsonLd } from "@/components/json-ld"
import { JsonLdScript } from "@/components/json-ld-script"
import { community } from "@/content/community"
import { TALK_SERIES_NAME } from "@/content/home"
import { getConstellation, getTalkRecordings } from "@/lib/builders/data"
import { getTalks } from "@/lib/charlas/luma-feed"
import { getSpeakerPhotos } from "@/lib/charlas/speaker-photos"
import { talksJsonLd } from "@/lib/seo/structured-data"
import { SITE_URL } from "@/lib/site"

// La franja de charlas lee el calendario de Luma y la constelación la base; se regenera cada hora.
export const revalidate = 3600

export default async function Home() {
  const now = new Date()
  const [talks, photos, recordings] = await Promise.all([getTalks(), getSpeakerPhotos(), getTalkRecordings()])
  const { builders, total } = await getConstellation(now, talks)
  const faces = builders.map((b) => b.photo).filter(Boolean)
  // Las próximas charlas, para que Google las muestre como eventos en línea.
  const upcoming = talksJsonLd({ siteUrl: SITE_URL, orgName: community.name, seriesName: TALK_SERIES_NAME, talks, now })
  return (
    <>
      <CommunityJsonLd />
      {upcoming.length ? <JsonLdScript data={upcoming} /> : null}
      <HomeNav />
      <main id="inicio">
        <BuildersMap builders={builders} total={total} />
        <CharlasStrip talks={talks} now={now} photos={photos} recordings={recordings} />
        <InPerson />
        <Paths />
        <AlliesMarquee />
        <Faq />
        <JoinCta faces={faces} />
      </main>
      <HomeFooter />
    </>
  )
}
