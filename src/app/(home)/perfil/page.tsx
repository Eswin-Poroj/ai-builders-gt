import { InvitesList } from "@/components/auth/invites-list"
import { MyProjectsList } from "@/components/auth/my-projects-list"
import { AvatarChanged } from "@/components/perfil/avatar-changed"
import { ProfilePreview } from "@/components/perfil/profile-preview"
import { loadPerfil } from "@/lib/perfil/load"
import { PERFIL_SECTION, PERFIL_SECTION_COPY, SAVED_PARAM, isPerfilSection } from "@/lib/perfil/sections"

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** El índice: en celular, la lista de secciones (en el layout) más esto; en escritorio, esto a la derecha. */
export default async function PerfilPage({ searchParams }: PageProps) {
  const data = await loadPerfil()
  if (!data) return null
  const saved = (await searchParams)[SAVED_PARAM]
  const savedSection = typeof saved === "string" && isPerfilSection(saved) ? saved : null

  return (
    <>
      {savedSection && PERFIL_SECTION_COPY[savedSection].saved ? (
        <p className="pf-ok pc-saved" role="status">
          {PERFIL_SECTION_COPY[savedSection].saved}
        </p>
      ) : null}
      {savedSection === PERFIL_SECTION.datos ? <AvatarChanged /> : null}
      {data.invites.length > 0 ? (
        <div className="pc-invites">
          <InvitesList invites={data.invites} />
        </div>
      ) : null}
      {data.projects ? (
        <div className="pc-projects">
          <MyProjectsList projects={data.projects} />
        </div>
      ) : null}
      <ProfilePreview profile={data.profile} />
    </>
  )
}
