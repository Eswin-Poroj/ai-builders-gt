"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { reactToProject } from "@/app/actions/interaction"
import { interactionCopy } from "@/content/interaction"
import "./interaction.css"
import { loadComments, loadConversation } from "@/lib/interaction/read"
import type { PublicComment, ReactionKind } from "@/lib/interaction/rules"
import type { ProjectConversation, Viewer, ViewerResponse } from "@/lib/interaction/types"

type Status = "loading" | "ready" | "error"

type InteractionValue = {
  slug: string
  status: Status
  data: ProjectConversation | null
  /** undefined = todavía no se sabe; null = sin sesión. */
  viewer: Viewer | null | undefined
  reactionError: string | null
  retry: () => void
  toggleReaction: (kind: ReactionKind) => void
  addComment: (comment: PublicComment) => void
  replaceComment: (comment: PublicComment) => void
  removeComment: (id: string) => void
  loadOlder: () => Promise<void>
}

const InteractionContext = createContext<InteractionValue | null>(null)

export function useInteraction(): InteractionValue {
  const value = useContext(InteractionContext)
  if (!value) throw new Error("useInteraction va dentro de <InteractionProvider>")
  return value
}

/**
 * Lee una sola vez lo público (reacciones, conversación, búsquedas) y quién
 * mira, y lo comparte con la barra de reacciones y la conversación. La página
 * del proyecto es estática: todo esto pasa ya montado el cliente.
 */
export function InteractionProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading")
  const [data, setData] = useState<ProjectConversation | null>(null)
  const [viewer, setViewer] = useState<Viewer | null | undefined>(undefined)
  const [reactionError, setReactionError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    loadConversation(slug)
      .then((loaded) => {
        if (!alive) return
        setData(loaded)
        setStatus("ready")
      })
      .catch(() => {
        if (alive) setStatus("error")
      })
    return () => {
      alive = false
    }
  }, [slug, attempt])

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/proyectos/${encodeURIComponent(slug)}/interaccion`, { signal: controller.signal, cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<ViewerResponse>) : { viewer: null }))
      .then((body) => setViewer(body.viewer ?? null))
      .catch(() => {
        if (!controller.signal.aborted) setViewer(null)
      })
    return () => controller.abort()
  }, [slug])

  const retry = useCallback(() => {
    setStatus("loading")
    setAttempt((n) => n + 1)
  }, [])

  const toggleReaction = useCallback(
    (kind: ReactionKind) => {
      if (!viewer || !data) return
      const on = !viewer.mine.includes(kind)
      const before = { viewer, data }
      // Optimista: cambia al momento y se revierte si la base dice que no.
      setReactionError(null)
      setViewer({ ...viewer, mine: on ? [...viewer.mine, kind] : viewer.mine.filter((k) => k !== kind) })
      setData({ ...data, counts: { ...data.counts, [kind]: Math.max(0, data.counts[kind] + (on ? 1 : -1)) } })
      reactToProject(slug, kind, on)
        .then((result) => {
          if (!result.ok) {
            setViewer(before.viewer)
            setData(before.data)
            setReactionError(result.error)
            return
          }
          setViewer((v) => (v ? { ...v, mine: result.mine } : v))
          setData((d) => {
            if (!d) return d
            const reactors = { ...d.reactors }
            const me = { handle: before.viewer.handle, name: before.viewer.name, avatarUrl: before.viewer.avatarUrl }
            reactors[kind] = on
              ? [me, ...reactors[kind].filter((p) => p.handle !== me.handle)]
              : reactors[kind].filter((p) => p.handle !== me.handle)
            return { ...d, counts: result.counts, reactors }
          })
        })
        .catch(() => {
          setViewer(before.viewer)
          setData(before.data)
          setReactionError(interactionCopy.reactionError)
        })
    },
    [slug, viewer, data],
  )

  const addComment = useCallback((comment: PublicComment) => {
    setData((d) => (d && !d.comments.some((c) => c.id === comment.id) ? { ...d, comments: [comment, ...d.comments] } : d))
  }, [])

  const replaceComment = useCallback((comment: PublicComment) => {
    setData((d) => (d ? { ...d, comments: d.comments.map((c) => (c.id === comment.id ? comment : c)) } : d))
  }, [])

  const removeComment = useCallback((id: string) => {
    setData((d) => (d ? { ...d, comments: d.comments.filter((c) => c.id !== id && c.parentId !== id) } : d))
  }, [])

  const loadOlder = useCallback(async () => {
    if (!data || !data.hasMore) return
    const oldest = data.comments.reduce((min, c) => (c.createdAt < min ? c.createdAt : min), data.comments[0]?.createdAt)
    const page = await loadComments(slug, oldest)
    setData((d) =>
      d
        ? {
            ...d,
            comments: [...d.comments, ...page.comments.filter((c) => !d.comments.some((x) => x.id === c.id))],
            hasMore: page.hasMore,
          }
        : d,
    )
  }, [slug, data])

  const value = useMemo<InteractionValue>(
    () => ({
      slug,
      status,
      data,
      viewer,
      reactionError,
      retry,
      toggleReaction,
      addComment,
      replaceComment,
      removeComment,
      loadOlder,
    }),
    [slug, status, data, viewer, reactionError, retry, toggleReaction, addComment, replaceComment, removeComment, loadOlder],
  )

  return <InteractionContext.Provider value={value}>{children}</InteractionContext.Provider>
}
