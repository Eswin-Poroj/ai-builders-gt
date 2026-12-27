import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import {
  NeedsPanel,
  ProjectForm,
  TeamPanel,
  type NeedRow,
  type ProjectInitial,
  type TeamMember,
} from "@/components/projects/project-form"
import { event } from "@/content/event"
import { ENTRY_ERROR, entrarErrorPath } from "@/lib/auth/entry"
import { requireUser } from "@/lib/auth/session"
import { PROJECTS_BUCKET, projectEditPath, projectPath } from "@/lib/projects/constants"
import { STAGES, type ProjectStage } from "@/lib/projects/validate"
import { BUILDER_STATUS, MEMBER_STATUS, NEED_STATUS, PROJECT_STATUS } from "@/lib/status"
import { rejectionNote } from "@/lib/projects/review-note"
import { publicStorageUrl } from "@/lib/supabase/public"
import { isTopic } from "@/lib/topics"
import "@/components/auth/bienvenida.css"

export const metadata: Metadata = {
  title: "Editar proyecto | AI Builders GT",
  robots: { index: false, follow: false },
}

type Params = { slug: string }

type Row = {
  slug: string
  title: string
  one_liner: string
  problem: string
  stage: string
  status: string
  topics: string[] | null
  models: string[] | null
  stack: string[] | null
  repo_url: string | null
  demo_url: string | null
  video_url: string | null
  press_url: string | null
  cover_path: string | null
  project_builders:
    | { status: string; position: number; builders: { handle: string; display_name: string } | null }[]
    | null
  project_needs: { id: string; title: string; detail: string | null; status: string; position: number }[] | null
}

function Unavailable({ slug }: { slug: string }) {
  return (
    <div className="bv bv-center">
      <HomeNav base="/" />
      <main className="bv-main">
        <div className="bv-card bv-card-narrow">
          <h1 className="hm-serif bv-title">No pudimos abrir tu proyecto</h1>
          <p className="bv-lede">Algo falló de nuestro lado. Probá de nuevo en un momento.</p>
          <Link href={projectEditPath(slug)} className="hm-btn hm-btn-mint">
            Reintentar
          </Link>
        </div>
      </main>
      <HomeFooter base="/" />
    </div>
  )
}

/** Qué pasa con el proyecto según su estado (solo lo ve el equipo). */
function StatusNote({ status, slug, note }: { status: string; slug: string; note: string | null }) {
  const contact = event.footer.contactEmail
  switch (status) {
    case PROJECT_STATUS.published:
      return (
        <>
          Está publicado.{" "}
          <Link href={projectPath(slug)} className="bv-link">
            Ver el proyecto
          </Link>
        </>
      )
    case PROJECT_STATUS.rejected:
      return note ? (
        <>
          No lo publicamos porque: <span className="pf-review-note">{note}</span> Corregilo aquí y guardá: lo volvemos a revisar.
          Si tenés dudas, escribinos a {contact}.
        </>
      ) : (
        <>No lo publicamos. Lo ven solo vos y tu equipo. Si tenés dudas, escribinos a {contact}.</>
      )
    case PROJECT_STATUS.hidden:
      return <>Está oculto: no se ve en público. Si querés que vuelva a verse, escribinos a {contact}.</>
    default:
      return <>Está en revisión: lo ven solo vos y tu equipo hasta que lo publiquemos.</>
  }
}

export default async function EditarProyectoPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params
  const { supabase, user } = await requireUser(projectEditPath(slug))

  let link: { handle?: string; status?: string } | null
  let mine: { display_name?: string } | null
  let row: Row | null
  let reviewNote: string | null = null
  try {
    const rpc = await supabase.rpc("link_or_create_profile")
    if (rpc.error) return <Unavailable slug={slug} />
    link = rpc.data as { handle?: string; status?: string } | null
    if (!link?.handle || !link.status) return <Unavailable slug={slug} />
    if (link.status === BUILDER_STATUS.published) {
      // Los miembros leen su proyecto (aunque esté en revisión), su equipo y sus búsquedas por RLS.
      const [own, project, notes] = await Promise.all([
        supabase.from("builders").select("display_name").eq("handle", link.handle).maybeSingle(),
        supabase
          .from("projects")
          .select(
            `slug, title, one_liner, problem, stage, status, topics, models, stack, repo_url, demo_url, video_url, press_url, cover_path,
             project_builders ( status, position, builders ( handle, display_name ) ),
             project_needs ( id, title, detail, status, position )`,
          )
          .eq("slug", slug)
          .maybeSingle(),
        // El motivo, si el panel lo rechazó. Si falla, la página sale sin él.
        supabase.rpc("my_rejection_notes"),
      ])
      if (own.error || project.error) return <Unavailable slug={slug} />
      reviewNote = notes.error ? null : rejectionNote(notes.data, slug)
      mine = own.data as { display_name?: string } | null
      row = (project.data as unknown as Row | null) ?? null
    } else {
      mine = null
      row = null
    }
  } catch {
    return <Unavailable slug={slug} />
  }
  if (link?.status === BUILDER_STATUS.pending) redirect(`/bienvenida?next=${encodeURIComponent(projectEditPath(slug))}`)
  if (link?.status === BUILDER_STATUS.hidden) redirect(entrarErrorPath(ENTRY_ERROR.hidden))
  const myHandle = link?.handle ?? ""
  const myName = mine?.display_name ?? ""

  // Solo quienes ya aceptaron (el invitado todavía no edita). Si no, 404: no se dice que existe.
  const team = (row?.project_builders ?? [])
    .filter((m) => m.builders)
    .sort((a, b) => a.position - b.position)
    .map<TeamMember>((m) => ({
      handle: m.builders!.handle,
      name: m.builders!.display_name,
      status: m.status === MEMBER_STATUS.accepted ? MEMBER_STATUS.accepted : MEMBER_STATUS.invited,
      isMe: m.builders!.handle === myHandle,
    }))
  if (!row || !team.some((m) => m.isMe && m.status === MEMBER_STATUS.accepted)) notFound()

  const needs: NeedRow[] = [...(row.project_needs ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((n) => ({
      id: n.id,
      title: n.title,
      detail: n.detail ?? "",
      status: n.status === NEED_STATUS.resolved ? NEED_STATUS.resolved : NEED_STATUS.open,
    }))
  const stage: ProjectStage = (STAGES as readonly string[]).includes(row.stage) ? (row.stage as ProjectStage) : "prototipo"
  const initial: ProjectInitial = {
    title: row.title,
    oneLiner: row.one_liner,
    problem: row.problem,
    stage,
    topics: (row.topics ?? []).filter(isTopic),
    models: (row.models ?? []).join(", "),
    stack: (row.stack ?? []).join(", "),
    repoUrl: row.repo_url ?? "",
    demoUrl: row.demo_url ?? "",
    videoUrl: row.video_url ?? "",
    pressUrl: row.press_url ?? "",
    coverUrl: publicStorageUrl(PROJECTS_BUCKET, row.cover_path),
  }

  return (
    <div className="bv">
      <HomeNav base="/" />
      <main className="bv-main">
        <header className="bv-head">
          <h1 className="hm-serif bv-title">Editar {row.title}</h1>
          <p className="bv-lede">
            <StatusNote status={row.status} slug={row.slug} note={reviewNote} />
          </p>
        </header>
        <ProjectForm mode="edit" userId={user.id} authorName={myName} slug={row.slug} initial={initial} />
        <div className="pf-main pn-extra">
          <NeedsPanel slug={row.slug} initial={needs} />
          <TeamPanel slug={row.slug} team={team} />
        </div>
      </main>
      <HomeFooter base="/" />
    </div>
  )
}
