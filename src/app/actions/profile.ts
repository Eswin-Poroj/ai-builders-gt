"use server"

import { revalidatePath, revalidateTag } from "next/cache"
import { redirect } from "next/navigation"
import { safeNextPath } from "@/lib/auth/next-path"
import { PROJECTS_TAG } from "@/lib/projects/constants"
import { AVATAR_BUCKET } from "@/lib/builders/avatar"
import { parseBooks, validateBooks, withCovers, type BookInput } from "@/lib/builders/books"
import { openLibraryCover } from "@/lib/builders/cover-search"
import { parseLinks, validateLinks, type LinksInput } from "@/lib/builders/links"
import {
  BIO_ERROR,
  PROFILE_LIMITS,
  cleanBio,
  validateContacts,
  validateIdentity,
  validateProfile,
  type ProfileInput,
} from "@/lib/builders/validate"
import { whatsappLengthError } from "@/lib/builders/whatsapp"
import { PERFIL_PATH, PERFIL_SECTION, perfilSavedPath, type PerfilSection } from "@/lib/perfil/sections"
import { PROJECTS_BUCKET } from "@/lib/projects/constants"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  RATE_LIMIT_ERROR,
  SESSION_ERROR,
  VALIDATION_ERROR,
  getSession as getBaseSession,
  isRedirect,
  rpcErrorKind,
  type SupabaseServer,
} from "@/lib/actions/rpc"
import { parseTopics } from "@/lib/topics"
import { ENTRAR_DELETED_PATH, ENTRY_ERROR, entrarErrorPath } from "@/lib/auth/entry"
import { BUILDER_STATUS, PROJECT_STATUS } from "@/lib/status"

export type OnboardingState = {
  error?: string
  fieldErrors?: Partial<Record<keyof ProfileInput, string>>
  /** Usuario libre que proponemos cuando el elegido ya está tomado. */
  suggestedHandle?: string
}

const SAVE_ERROR = "No pudimos guardar tu perfil. Probá de nuevo en un momento."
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

  const session = await getSession()
  if ("error" in session) return { error: session.error }
  const { supabase, userId } = session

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
  const phoneError = whatsappLengthError(profile.contacts.whatsapp)
  if (phoneError) return { fieldErrors: { contacts: phoneError } }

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
      const kind = rpcErrorKind(error)
      if (kind === "conflict") {
        const suggestedHandle = suggestHandle(profile.handle)
        return {
          fieldErrors: { handle: `Ese usuario ya está tomado. Probá con ${suggestedHandle}.` },
          suggestedHandle,
        }
      }
      if (kind === "rate") return { error: RATE_LIMIT_ERROR }
      if (kind === "forbidden") {
        // Ya no está pendiente (o perdió la sesión): /bienvenida decide a dónde va.
        redirectToBienvenida(next)
      }
      if (kind === "validation") return { error: VALIDATION_ERROR }
      console.error("[perfil] complete_onboarding falló", error.code, error.message)
      return { error: SAVE_ERROR }
    }
  } catch (error) {
    if (isRedirect(error)) throw error
    console.error("[perfil] complete_onboarding falló", error)
    return { error: SAVE_ERROR }
  }

  // Un solo LinkedIn: el que se comparte también sale en el perfil. El perfil ya
  // quedó publicado; si esto falla, la persona lo agrega después en /perfil.
  // Se suma a los links que ya tenía (un perfil precargado puede traer otros).
  if (profile.contacts.linkedin_url) {
    try {
      const own = await loadOwnBuilder(supabase)
      const { error } = await supabase.rpc("update_my_profile", {
        p: { links: { ...parseLinks(own?.links), linkedin: profile.contacts.linkedin_url } },
      })
      if (error) console.error("[perfil] LinkedIn del perfil falló", error.code, error.message)
    } catch (error) {
      console.error("[perfil] LinkedIn del perfil falló", error)
    }
  }

  try {
    revalidateTag(PROJECTS_TAG, { expire: 0 })
  } catch (error) {
    console.error("[perfil] revalidateTag falló", error)
  }
  redirect(next)
}

const getSession = () => getBaseSession(SAVE_ERROR)

type OwnBuilder = { handle: string; status: string; avatar_path: string | null; links: unknown; books: unknown }

/** La fila de la cuenta, leída con su sesión (política de lectura propia). */
async function loadOwnBuilder(supabase: SupabaseServer): Promise<OwnBuilder | null> {
  try {
    const { data: link } = await supabase.rpc("link_or_create_profile")
    const handle = (link as { handle?: string } | null)?.handle
    if (!handle) return null
    const { data } = await supabase
      .from("builders")
      .select("handle, status, avatar_path, links, books")
      .eq("handle", handle)
      .maybeSingle()
    return (data as OwnBuilder | null) ?? null
  } catch {
    return null
  }
}

/** avatar_path actual de la cuenta. */
async function currentAvatarPath(supabase: SupabaseServer): Promise<string | null> {
  return (await loadOwnBuilder(supabase))?.avatar_path ?? null
}

function revalidateProfile(handle?: string) {
  try {
    revalidateTag(PROJECTS_TAG, { expire: 0 })
    revalidatePath(PERFIL_PATH, "layout")
    if (handle) revalidatePath(`/builders/${handle}`)
  } catch (error) {
    console.error("[perfil] revalidar falló", error)
  }
}

function redirectToBienvenida(next: string): never {
  redirect(`/bienvenida?next=${encodeURIComponent(next)}`)
}

// ---------------------------------------------------------------------------
// /perfil
// ---------------------------------------------------------------------------

export type SectionState = { error?: string; fieldErrors?: Record<string, string> }

const LINKEDIN_ONLY_CONTACT =
  "Tu LinkedIn es lo único que compartís en Contacto y avisos. Elegí otro contacto ahí antes de quitarlo."

/** La fila publicada de la sesión; manda a /bienvenida o a /entrar si no lo está. */
async function requirePublished(supabase: SupabaseServer): Promise<OwnBuilder | null> {
  const own = await loadOwnBuilder(supabase)
  if (!own) return null
  if (own.status === BUILDER_STATUS.pending) redirect("/bienvenida")
  if (own.status === BUILDER_STATUS.hidden) redirect(entrarErrorPath(ENTRY_ERROR.hidden))
  return own
}

/**
 * Guarda las llaves de `p` con update_my_profile y vuelve al índice con el aviso
 * de esa sección. `onValidation` da un mensaje propio cuando la base rechaza.
 */
async function saveSection(
  section: PerfilSection,
  supabase: SupabaseServer,
  own: OwnBuilder,
  p: Record<string, unknown>,
  onValidation?: () => SectionState | null,
): Promise<SectionState> {
  try {
    const { error } = await supabase.rpc("update_my_profile", { p })
    if (error) {
      if (rpcErrorKind(error) === "validation") {
        const custom = onValidation?.()
        if (custom) return custom
      }
      return rpcFailure("update_my_profile", error)
    }
  } catch (error) {
    if (isRedirect(error)) throw error
    console.error(`[perfil] guardar ${section} falló`, error)
    return { error: SAVE_ERROR }
  }
  revalidateProfile(own.handle)
  redirect(perfilSavedPath(section))
}

/** JSON de un campo del formulario, o null si no se puede leer. */
function jsonField<T>(fd: FormData, key: string): T | null {
  try {
    return JSON.parse(text(fd, key)) as T
  } catch {
    return null
  }
}

export async function saveIdentity(_prev: SectionState, formData: FormData): Promise<SectionState> {
  const session = await getSession()
  if ("error" in session) return { error: session.error }
  const { supabase, userId } = session

  const parsed = validateIdentity({
    display_name: text(formData, "display_name"),
    headline: text(formData, "headline"),
    location: text(formData, "location"),
  })
  if (!parsed.ok) return { fieldErrors: parsed.errors }

  const own = await requirePublished(supabase)
  if (!own) return { error: SAVE_ERROR }
  const avatarPath = text(formData, "avatar_path").trim()
  if (avatarPath && avatarPath !== own.avatar_path && !avatarPath.startsWith(`${userId}/`)) {
    return { fieldErrors: { avatar_path: PHOTO_ERROR } }
  }
  return saveSection(PERFIL_SECTION.datos, supabase, own, {
    ...parsed.value,
    ...(avatarPath ? { avatar_path: avatarPath } : {}),
  })
}

export async function saveBio(_prev: SectionState, formData: FormData): Promise<SectionState> {
  const session = await getSession()
  if ("error" in session) return { error: session.error }
  const bio = cleanBio(text(formData, "bio"))
  if (bio === null) return { fieldErrors: { bio: BIO_ERROR } }
  const own = await requirePublished(session.supabase)
  if (!own) return { error: SAVE_ERROR }
  return saveSection(PERFIL_SECTION.presentacion, session.supabase, own, { bio })
}

export async function saveTopics(_prev: SectionState, formData: FormData): Promise<SectionState> {
  const session = await getSession()
  if ("error" in session) return { error: session.error }
  const topics = parseTopics(formData.getAll("topic"), 0, PROFILE_LIMITS.topicsMax)
  if (!topics) return { fieldErrors: { topics: "Elegí hasta 3 temas de la lista." } }
  const own = await requirePublished(session.supabase)
  if (!own) return { error: SAVE_ERROR }
  return saveSection(PERFIL_SECTION.temas, session.supabase, own, { topics })
}

export async function saveBooks(_prev: SectionState, formData: FormData): Promise<SectionState> {
  const session = await getSession()
  if ("error" in session) return { error: session.error }
  const input = jsonField<BookInput[]>(formData, "books")
  if (!Array.isArray(input)) return { error: VALIDATION_ERROR }
  const books = validateBooks(input)
  if (!books.ok) return { fieldErrors: { books: books.error } }
  const own = await requirePublished(session.supabase)
  if (!own) return { error: SAVE_ERROR }
  // Sin ISBN, la portada se busca por título y autor (solo los libros nuevos o cambiados).
  const withCover = await withCovers(books.value, parseBooks(own.books), openLibraryCover)
  return saveSection(PERFIL_SECTION.libros, session.supabase, own, { books: withCover })
}

export async function saveLinks(_prev: SectionState, formData: FormData): Promise<SectionState> {
  const session = await getSession()
  if ("error" in session) return { error: session.error }
  const input = jsonField<LinksInput>(formData, "links")
  if (!input || typeof input !== "object") return { error: VALIDATION_ERROR }
  const links = validateLinks({ networks: input.networks ?? {}, others: Array.isArray(input.others) ? input.others : [] })
  if (!links.ok) return { fieldErrors: { [links.field ?? "links"]: links.error } }
  const own = await requirePublished(session.supabase)
  if (!own) return { error: SAVE_ERROR }
  // La base no deja quitar el LinkedIn si era el único contacto compartido.
  const removedLinkedin = Boolean(parseLinks(own.links).linkedin) && !links.value.linkedin
  return saveSection(PERFIL_SECTION.links, session.supabase, own, { links: links.value }, () =>
    removedLinkedin ? { fieldErrors: { linkedin: LINKEDIN_ONLY_CONTACT } } : null,
  )
}

export async function updateSettings(_prev: SectionState, formData: FormData): Promise<SectionState> {
  const session = await getSession()
  if ("error" in session) return { error: session.error }
  const { supabase } = session

  // El LinkedIn no se edita acá: es el del perfil (la base lo copia al contacto).
  let linkedinUrl = ""
  try {
    const { data, error } = await supabase.rpc("get_my_settings")
    if (error) return rpcFailure("get_my_settings", error)
    linkedinUrl = (data as { linkedin_url?: string | null } | null)?.linkedin_url ?? ""
  } catch (error) {
    console.error("[perfil] get_my_settings falló", error)
    return { error: SAVE_ERROR }
  }

  const contacts = validateContacts({
    whatsapp: text(formData, "whatsapp"),
    linkedin_url: linkedinUrl,
    share_email: text(formData, "share_email") === "on",
    share_whatsapp: text(formData, "share_whatsapp") === "on",
    share_linkedin: text(formData, "share_linkedin") === "on",
  })
  if (!contacts.ok) return { fieldErrors: { contacts: contacts.error } }
  const phoneError = whatsappLengthError(contacts.value.whatsapp)
  if (phoneError) return { fieldErrors: { contacts: phoneError } }
  const { whatsapp, share_email, share_whatsapp, share_linkedin } = contacts.value

  try {
    const { error } = await supabase.rpc("update_my_settings", {
      p: {
        whatsapp,
        share_email,
        share_whatsapp,
        share_linkedin,
        // Solo el aviso de invitaciones: ofrecer una mano y comentar llegan en la
        // entrega 2 (las columnas notify_offers / notify_comments quedan como están).
        notify_invites: text(formData, "notify_invites") === "on",
      },
    })
    if (error) return rpcFailure("update_my_settings", error)
  } catch (error) {
    console.error("[perfil] update_my_settings falló", error)
    return { error: SAVE_ERROR }
  }
  revalidatePath(PERFIL_PATH, "layout")
  redirect(perfilSavedPath(PERFIL_SECTION.contacto))
}

export type InviteState = { error?: string }

export async function respondInvite(slug: string, accept: boolean): Promise<InviteState> {
  const session = await getSession()
  if ("error" in session) return { error: session.error }
  try {
    const { error } = await session.supabase.rpc("respond_to_invite", { p_slug: String(slug), p_accept: accept === true })
    if (error) {
      if (rpcErrorKind(error) === "forbidden") {
        revalidateProfile()
        return { error: "Esa invitación ya no está disponible." }
      }
      return rpcFailure("respond_to_invite", error)
    }
  } catch (error) {
    console.error("[perfil] respond_to_invite falló", error)
    return { error: SAVE_ERROR }
  }
  revalidateProfile()
  revalidatePath("/proyectos")
  return {}
}

export type DeleteState = { error?: string }

export async function deleteAccount(_prev: DeleteState, formData: FormData): Promise<DeleteState> {
  if (text(formData, "confirm").trim().toUpperCase() !== "BORRAR") {
    return { error: "Escribí BORRAR para confirmar." }
  }
  const session = await getSession()
  if ("error" in session) return { error: session.error }
  const { supabase, userId } = session

  // Antes de borrar nada, que la llave de servicio exista: así no queda a medias.
  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch (error) {
    console.error("[perfil] cliente admin no disponible", error)
    return { error: "No pudimos borrar tu cuenta ahora. Escribinos y la borramos nosotros." }
  }

  const RETRY_ERROR = "Borramos tu perfil pero no terminamos de cerrar tu cuenta. Probá de nuevo."
  try {
    const { error } = await supabase.rpc("delete_my_profile")
    // FORBIDDEN: el perfil ya no existe (un intento anterior lo borró); seguimos con la limpieza.
    if (error && rpcErrorKind(error) !== "forbidden") {
      console.error("[perfil] delete_my_profile falló", error.code, error.message)
      return { error: "No pudimos borrar tu cuenta. Probá de nuevo en un momento." }
    }
  } catch (error) {
    console.error("[perfil] delete_my_profile falló", error)
    return { error: "No pudimos borrar tu cuenta. Probá de nuevo en un momento." }
  }

  // Si algo de lo que sigue falla, no se cierra la sesión: el mismo formulario reintenta
  // (delete_my_profile devuelve FORBIDDEN y se retoma desde acá).
  try {
    // Fotos de perfil: todo. Portadas: solo las que ningún proyecto visible usa.
    await removeFolder(admin, AVATAR_BUCKET, userId)
    const { data: used, error: usedError } = await admin
      .from("projects")
      .select("cover_path")
      .neq("status", PROJECT_STATUS.hidden)
      .like("cover_path", `${userId}/%`)
    if (usedError) throw usedError
    const keep = new Set((used ?? []).map((r: { cover_path: string | null }) => r.cover_path))
    await removeFolder(admin, PROJECTS_BUCKET, userId, 0, keep)
    const { error } = await admin.auth.admin.deleteUser(userId)
    if (error) throw error
  } catch (error) {
    console.error("[perfil] limpieza de la cuenta falló", error)
    return { error: RETRY_ERROR }
  }
  try {
    await supabase.auth.signOut()
  } catch {
    // La sesión ya no sirve de todos modos.
  }
  revalidateProfile()
  revalidatePath("/proyectos")
  redirect(ENTRAR_DELETED_PATH)
}

/** Borra los objetos bajo `<prefix>/` salvo los de `keep` (lista y quita; baja a subcarpetas). */
async function removeFolder(
  admin: ReturnType<typeof createAdminClient>,
  bucket: string,
  prefix: string,
  depth = 0,
  keep: Set<string | null> = new Set(),
) {
  const storage = admin.storage.from(bucket)
  let offset = 0
  for (let page = 0; page < 50; page++) {
    const { data, error } = await storage.list(prefix, { limit: 100, offset })
    if (error) throw error
    if (!data || data.length === 0) return
    const files: string[] = []
    let kept = 0
    for (const entry of data) {
      const path = `${prefix}/${entry.name}`
      // Una carpeta no trae `id`.
      if (entry.id === null) {
        if (depth < 3) await removeFolder(admin, bucket, path, depth + 1, keep)
      } else if (keep.has(path)) {
        kept++
      } else {
        files.push(path)
      }
    }
    // Lo que se conserva sigue en la lista: se salta con el offset.
    offset += kept
    if (files.length > 0) {
      const { error: removeError } = await storage.remove(files)
      if (removeError) throw removeError
    }
    if (data.length < 100) return
  }
}

function rpcFailure(fn: string, error: { code?: string; message?: string }): { error: string } {
  const kind = rpcErrorKind(error)
  if (kind === "rate") return { error: RATE_LIMIT_ERROR }
  if (kind === "forbidden") return { error: SESSION_ERROR }
  if (kind === "validation") return { error: VALIDATION_ERROR }
  console.error(`[perfil] ${fn} falló`, error.code, error.message)
  return { error: SAVE_ERROR }
}
