import Image from "next/image"

/** La cara del speaker, o su inicial si no hay foto. Decorativa: el nombre va al lado. */
export function SpeakerFace({ name, photo, size = 64 }: { name: string; photo: string | null; size?: number }) {
  if (photo) {
    return (
      <Image
        src={photo}
        alt=""
        width={size * 2}
        height={size * 2}
        sizes={`${size}px`}
        className="ch-face"
        style={{ width: size, height: size }}
        unoptimized={photo.startsWith("http")}
      />
    )
  }
  return (
    <span className="hm-serif ch-face ch-face-initial" style={{ width: size, height: size, fontSize: size * 0.44 }} aria-hidden="true">
      {name[0]}
    </span>
  )
}
