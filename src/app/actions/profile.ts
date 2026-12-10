"use server"

import { revalidateTag } from "next/cache"
import { redirect } from "next/navigation"
import { safeNextPath } from "@/lib/auth/next-path"
import { PROJECTS_TAG } from "@/lib/projects/constants"
import { PROFILE_LIMITS, validateProfile, type ProfileInput } from "@/lib/builders/validate"
import { createClient } from "@/lib/supabase/server"
import { parseTopics } from "@/lib/topics"

export type OnboardingState = {
  error?: string
  fieldErrors?: Partial<Record<keyof ProfileInput, string>>
  /** Usuario libre que proponemos cuando el elegido ya está tomado. */
  suggestedHandle?: string
}

const SAVE_ERROR = "No pudimos guardar tu perfil. Probá de nuevo en un momento."
const SESSION_ERROR = "Tu sesión venció. Volvé a entrar y seguimos donde quedaste."
const RATE_LIMIT_ERROR = "Hiciste muchos intentos seguidos. Esperá un rato y probá de nuevo."
const PHOTO_ERROR = "No pudimos usar esa foto. Probá con otra JPG o PNG."

const text = (fd: FormData, key: string) => {
  const v = fd.get(key)
  return typeof v === "string" ? v : ""
}

/** `<handle>-2`, sin pasarse de 40 caracteres. */
function suggestHandle(handle: string) {
  const room = PROFILE_LIMITS.handleMax - 2
  return `${handle.slice(0, room).replace(/-+$/, "")}-2`
}

export async function completeOnboarding(_prev: OnboardingState, formData: FormData): Promise<OnboardingState> {
  const next = safeNextPath(text(formData, "next") || null)

  let supabase: Awaited<ReturnType<typeof createClient>>
  let userId: string
  try {
    supabase = await createClient()
    const { data, error } = await supabase.auth.getUser()
    if (error || !data.user) return { error: SESSION_ERROR }
    userId = data.user.id
  } catch (error) {
    console.error("[perfil] sesión no disponible", error)
    return { error: SAVE_ERROR }
  }

  const topics = parseTopics(formData.getAll("topic"), 0, PROFILE_LIMITS.topicsMax)
  if (!topics) return { fieldErrors: { topics: "Elegí hasta 3 temas de la lista." } }

  const avatarPath = text(formData, "avatar_path").trim()
  if (avatarPath && !avatarPath.startsWith(`${userId}/`)) {
    // Solo se admite otra ruta si es la que la fila ya tiene (p. ej. foto cargada por un organizador).
    const current = await currentAvatarPath(supabase)
    if (current !== avatarPath) return { fieldErrors: { avatar_path: PHOTO_ERROR } }
  }

  const parsed = validateProfile(
    {
      display_name: text(formData, "display_name"),
      handle: text(formData, "handle"),
      headline: text(formData, "headline"),
      location: text(formData, "location"),
      topics,
      avatar_path: avatarPath,
      contacts: {
        whatsapp: text(formData, "whatsapp"),
        linkedin_url: text(formData, "linkedin_url"),
        share_email: text(formData, "share_email") === "on",
        share_whatsapp: text(formData, "share_whatsapp") === "on",
        share_linkedin: text(formData, "share_linkedin") === "on",
      },
    },
    { requireHandle: true, requirePhoto: true },
  )
  if (!parsed.ok) return { fieldErrors: parsed.errors }
  const profile = parsed.value

  try {
    const { error } = await supabase.rpc("complete_onboarding", {
      p: {
        display_name: profile.display_name,
        handle: profile.handle,
        headline: profile.headline,
        location: profile.location,
        topics: profile.topics,
        avatar_path: profile.avatar_path,
        contacts: profile.contacts,
      },
    })
    if (error) {
      if (error.code === "23505" || error.message?.includes("CONFLICT")) {
        const suggestedHandle = suggestHandle(profile.handle)
        return {
          fieldErrors: { handle: `Ese usuario ya está tomado. Probá con ${suggestedHandle}.` },
          suggestedHandle,
        }
      }
      if (error.code === "P0001" || error.message?.includes("RATE_LIMIT")) return { error: RATE_LIMIT_ERROR }
      if (error.code === "42501" || error.message?.includes("FORBIDDEN")) {
        // Ya no está pendiente (o perdió la sesión): /bienvenida decide a dónde va.
        redirectToBienvenida(next)
      }
      if (error.code === "22023" || error.message?.includes("VALIDATION")) {
        return { error: "Revisá los datos del formulario: algo no cumple las reglas del perfil." }
      }
      console.error("[perfil] complete_onboarding falló", error.code, error.message)
      return { error: SAVE_ERROR }
    }
  } catch (error) {
    if (isRedirect(error)) throw error
    console.error("[perfil] complete_onboarding falló", error)
    return { error: SAVE_ERROR }
  }

  try {
    revalidateTag(PROJECTS_TAG, { expire: 0 })
  } catch (error) {
    console.error("[perfil] revalidateTag falló", error)
  }
  redirect(next)
}

/** avatar_path actual de la cuenta, leído con su sesión (política de lectura propia). */
async function currentAvatarPath(supabase: Awaited<ReturnType<typeof createClient>>): Promise<string | null> {
  try {
    const { data: link } = await supabase.rpc("link_or_create_profile")
    const handle = (link as { handle?: string } | null)?.handle
    if (!handle) return null
    const { data } = await supabase.from("builders").select("avatar_path").eq("handle", handle).maybeSingle()
    return (data as { avatar_path: string | null } | null)?.avatar_path ?? null
  } catch {
    return null
  }
}

function redirectToBienvenida(next: string): never {
  redirect(`/bienvenida?next=${encodeURIComponent(next)}`)
}

/** `redirect()` lanza un error especial que no hay que tragarse. */
function isRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error && String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
}
