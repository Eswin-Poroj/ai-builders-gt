import { ImageResponse } from "next/og"
import { community } from "@/content/community"
import { OG_COLORS as C, OG_LINKS, OG_SIZE, OG_SLOTS, ogMemberLine } from "@/lib/og/share-card"
import { getLogoDataUrl, getShareFaces, googleFont } from "@/lib/og/share-data"

export const alt = "AI Builders GT: caras de la comunidad de builders con IA en Guatemala, unidas como una constelación"
export const size = OG_SIZE
export const contentType = "image/png"
// Las caras nuevas entran una vez al día.
export const revalidate = 86400

const HEADLINE = "Pasar de usar la IA a construir con ella"
const LEDE = "La red de builders con IA en Guatemala."
const DOMAIN = "aibuildersgt.com"

export default async function OpengraphImage() {
  const [{ photos, count }, logo] = await Promise.all([getShareFaces(), getLogoDataUrl()])
  const members = ogMemberLine(count)
  const sansText = `${community.name}${LEDE}${members ?? ""}${DOMAIN}`
  const [serif, sans, sansBold] = await Promise.all([
    googleFont("Fraunces", 600, HEADLINE),
    googleFont("Figtree", 500, sansText),
    googleFont("Figtree", 600, community.name),
  ])
  const fonts = [
    ...(serif ? [{ name: "Fraunces", data: serif, weight: 600 as const, style: "normal" as const }] : []),
    ...(sans ? [{ name: "Figtree", data: sans, weight: 500 as const, style: "normal" as const }] : []),
    ...(sansBold ? [{ name: "Figtree", data: sansBold, weight: 600 as const, style: "normal" as const }] : []),
  ]

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: C.ink,
          backgroundImage: `radial-gradient(circle at 76% 48%, ${C.glow} 0%, ${C.ink} 58%)`,
          color: C.text,
          fontFamily: "Figtree",
        }}
      >
        <svg width={OG_SIZE.width} height={OG_SIZE.height} style={{ position: "absolute", left: 0, top: 0 }}>
          {OG_LINKS.map(([a, b]) => (
            <line
              key={`${a}-${b}`}
              x1={OG_SLOTS[a].x}
              y1={OG_SLOTS[a].y}
              x2={OG_SLOTS[b].x}
              y2={OG_SLOTS[b].y}
              stroke={C.line}
              strokeWidth={2}
            />
          ))}
        </svg>

        {OG_SLOTS.map((slot, i) => {
          const photo = photos[i]
          if (!photo) {
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: slot.x - 6,
                  top: slot.y - 6,
                  width: 12,
                  height: 12,
                  borderRadius: 6,
                  backgroundColor: C.mint,
                }}
              />
            )
          }
          const ring = slot.size + 10
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: slot.x - ring / 2,
                top: slot.y - ring / 2,
                width: ring,
                height: ring,
                borderRadius: ring / 2,
                backgroundColor: C.lilac,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- la tarjeta se dibuja con ImageResponse, no en el navegador */}
              <img
                src={photo}
                alt=""
                width={slot.size}
                height={slot.size}
                style={{ borderRadius: slot.size / 2, border: `3px solid ${C.ink}`, objectFit: "cover" }}
              />
            </div>
          )
        })}

        <div
          style={{
            position: "absolute",
            left: 72,
            top: 64,
            bottom: 64,
            width: 540,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- la tarjeta se dibuja con ImageResponse */}
            {logo ? <img src={logo} alt="" width={60} height={60} /> : null}
            <div style={{ display: "flex", fontSize: 30, fontWeight: 600, color: C.mist }}>{community.name}</div>
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 64,
              fontFamily: "Fraunces",
              fontSize: 70,
              fontWeight: 600,
              lineHeight: 1.06,
              letterSpacing: -1,
            }}
          >
            {HEADLINE}
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 28, fontSize: 28, fontWeight: 500, color: C.mist, lineHeight: 1.35 }}>
            <span>{LEDE}</span>
            {members ? <span>{members}</span> : null}
          </div>
          <div style={{ display: "flex", marginTop: "auto", fontSize: 24, fontWeight: 500, color: C.mint }}>{DOMAIN}</div>
        </div>
      </div>
    ),
    { ...OG_SIZE, ...(fonts.length ? { fonts } : {}) },
  )
}
