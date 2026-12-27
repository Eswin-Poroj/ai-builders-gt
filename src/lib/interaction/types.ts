import type { PublicComment, ReactionKind } from "@/lib/interaction/rules"

export type Person = { handle: string; name: string; avatarUrl: string | null }

/** Lo público de un proyecto: cualquiera lo lee por RLS. */
export type ProjectConversation = {
  counts: Record<ReactionKind, number>
  /** Personas distintas que ofrecieron su mano (de la vista project_stats). */
  offerPeople: number
  reactors: Record<ReactionKind, Person[]>
  comments: PublicComment[]
  hasMore: boolean
  needs: { id: string; title: string; detail: string | null }[]
}

/** Quién mira, si tiene sesión (sale de /api/proyectos/[slug]/interaccion). */
export type Viewer = {
  handle: string
  name: string
  avatarUrl: string | null
  /** false = cuenta sin terminar la bienvenida, o perfil oculto. */
  published: boolean
  /** Miembro aceptado del proyecto: no reacciona ni ofrece mano, sí oculta comentarios. */
  member: boolean
  mine: ReactionKind[]
  /** Lo que la persona comparte al ofrecer su mano (ver /perfil/contacto). */
  shares: { email: string | null; whatsapp: string | null; linkedin: string | null }
}

export type ViewerResponse = { viewer: Viewer | null }
