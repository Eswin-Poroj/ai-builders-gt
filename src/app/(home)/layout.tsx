import { Figtree, Fraunces } from "next/font/google"
import type { ReactNode } from "react"
import "@/components/home/home.css"

const serif = Fraunces({
  subsets: ["latin"],
  axes: ["SOFT", "opsz"],
  variable: "--hm-font-serif",
  display: "swap",
})

const body = Figtree({
  subsets: ["latin"],
  variable: "--hm-font-body",
  display: "swap",
})

/** La home usa su propio sistema (versión orgánica). El resto del sitio sigue con el suyo. */
export default function HomeLayout({ children }: { children: ReactNode }) {
  return <div className={`hm ${serif.variable} ${body.variable}`}>{children}</div>
}
