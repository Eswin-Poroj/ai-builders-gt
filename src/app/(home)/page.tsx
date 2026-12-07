import { AlliesMarquee } from "@/components/home/allies-marquee"
import { BuildersMap } from "@/components/home/builders-map"
import { buildersWithSpeakers } from "@/content/home"
import { CharlasStrip } from "@/components/home/charlas-strip"
import { Faq, HomeFooter, HomeNav, InPerson, JoinCta, Paths } from "@/components/home/home-sections"
import { CommunityJsonLd } from "@/components/json-ld"
import { pastSpeakers } from "@/lib/charlas/feed"
import { getTalks } from "@/lib/charlas/luma-feed"
import { getSpeakerPhotos } from "@/lib/charlas/speaker-photos"

// La franja de charlas lee el calendario de Luma; se regenera cada hora.
export const revalidate = 3600

export default async function Home() {
  const [talks, photos] = await Promise.all([getTalks(), getSpeakerPhotos()])
  const now = new Date()
  const builders = buildersWithSpeakers(pastSpeakers(talks, now), photos)
  return (
    <>
      <CommunityJsonLd />
      <HomeNav />
      <main id="inicio">
        <BuildersMap builders={builders} />
        <CharlasStrip talks={talks} now={now} photos={photos} />
        <InPerson />
        <Paths />
        <AlliesMarquee />
        <Faq />
        <JoinCta />
      </main>
      <HomeFooter />
    </>
  )
}
