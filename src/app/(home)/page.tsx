import { AlliesMarquee } from "@/components/home/allies-marquee"
import { BuildersMap } from "@/components/home/builders-map"
import { CharlasStrip } from "@/components/home/charlas-strip"
import { Faq, HomeFooter, HomeNav, InPerson, JoinCta, Paths } from "@/components/home/home-sections"
import { CommunityJsonLd } from "@/components/json-ld"
import { getTalks } from "@/lib/charlas/luma-feed"
import { getSpeakerPhotos } from "@/lib/charlas/speaker-photos"

// La franja de charlas lee el calendario de Luma; se regenera cada hora.
export const revalidate = 3600

export default async function Home() {
  const [talks, photos] = await Promise.all([getTalks(), getSpeakerPhotos()])
  return (
    <>
      <CommunityJsonLd />
      <HomeNav />
      <main id="inicio">
        <BuildersMap />
        <CharlasStrip talks={talks} now={new Date()} photos={photos} />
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
