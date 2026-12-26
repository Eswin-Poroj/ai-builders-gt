"use client"

import Link from "next/link"
import { useActionState, useEffect, useId, useRef, useState, useTransition } from "react"
import { addComment, editComment, hideComment, reportComment, type CommentState } from "@/app/actions/interaction"
import { useInteraction } from "@/components/interaction/interaction-context"
import { Avatar } from "@/components/interaction/reaction-bar"
import { interactionCopy as copy } from "@/content/interaction"
import { entrarNextPath } from "@/lib/auth/entry"
import {
  COMMENT_KIND,
  COMMENT_LIMITS,
  threadComments,
  timeAgo,
  type PublicComment,
} from "@/lib/interaction/rules"
import type { Viewer } from "@/lib/interaction/types"
import { builderPath, projectPath } from "@/lib/projects/constants"

export const CONVERSATION_ID = "conversacion"

/** La conversación del proyecto: comentar, responder un nivel, editar lo propio, ocultar y reportar. */
export function Conversation() {
  const { slug, status, data, viewer, retry, loadOlder } = useInteraction()
  const [olderBusy, setOlderBusy] = useState(false)
  const threads = data ? threadComments(data.comments) : []
  const count = data?.comments.length ?? 0

  return (
    <section id={CONVERSATION_ID} className="ix-conv" aria-labelledby="ix-conv-title" aria-busy={status === "loading"}>
      <h2 id="ix-conv-title" className="hm-serif pr-h2">
        {copy.conversation}
        {count > 0 ? <span className="ix-conv-count"> {count}{data?.hasMore ? "+" : ""}</span> : null}
      </h2>

      {status === "error" ? null : <Composer viewer={viewer} slug={slug} />}

      {status === "loading" ? (
        <ul className="ix-list" aria-label={copy.loading}>
          {[0, 1, 2].map((i) => (
            <li key={i} className="ix-skel" />
          ))}
        </ul>
      ) : status === "error" ? (
        <div className="ix-status ix-status-error" role="alert">
          <p>{copy.loadError}</p>
          <button type="button" className="hm-btn hm-btn-ghost" onClick={retry}>
            {copy.retry}
          </button>
        </div>
      ) : threads.length === 0 ? (
        <p className="ix-empty">{copy.empty}</p>
      ) : (
        <ul className="ix-list">
          {threads.map(({ comment, replies }) => (
            <li key={comment.id} className="ix-thread">
              <CommentItem comment={comment} viewer={viewer} canReply />
              {replies.length > 0 ? (
                <ul className="ix-replies">
                  {replies.map((reply) => (
                    <li key={reply.id}>
                      <CommentItem comment={reply} viewer={viewer} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {data?.hasMore ? (
        <button
          type="button"
          className="hm-btn hm-btn-ghost ix-older"
          disabled={olderBusy}
          onClick={() => {
            setOlderBusy(true)
            loadOlder().finally(() => setOlderBusy(false))
          }}
        >
          {copy.older}
        </button>
      ) : null}
    </section>
  )
}

function Composer({ viewer, slug }: { viewer: Viewer | null | undefined; slug: string }) {
  const back = `${projectPath(slug)}#${CONVERSATION_ID}`
  if (viewer === undefined) return null
  if (!viewer) {
    return (
      <p className="ix-gate">
        <Link className="hm-btn hm-btn-mint" href={entrarNextPath(back)}>
          {copy.signIn}
        </Link>
      </p>
    )
  }
  if (!viewer.published) {
    return (
      <p className="ix-gate">
        <Link className="hm-btn hm-btn-mint" href={`/bienvenida?next=${encodeURIComponent(back)}`}>
          {copy.finishProfile}
        </Link>
      </p>
    )
  }
  return (
    <div className="ix-composer">
      <Avatar name={viewer.name} url={viewer.avatarUrl} size={44} />
      <CommentForm label={copy.commentAs(viewer.name.split(/\s+/)[0] ?? viewer.name)} />
    </div>
  )
}

/** Comentario nuevo o respuesta. Una `client_key` por borrador: un doble clic no crea dos. */
function CommentForm({ label, parentId, onDone }: { label: string; parentId?: string; onDone?: () => void }) {
  const { slug, addComment: append } = useInteraction()
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [body, setBody] = useState("")
  const id = useId()
  // Al salir bien: se agrega a la lista, se limpia el borrador y nace otra llave.
  const [state, dispatch, pending] = useActionState<CommentState, FormData>(async (prev, fd) => {
    const result = await addComment(slug, prev, fd)
    if (result.comment) {
      append(result.comment)
      setBody("")
      setKey(crypto.randomUUID())
      onDone?.()
    }
    return result
  }, {})

  const left = COMMENT_LIMITS.body - body.trim().length
  return (
    <form action={dispatch} className="ix-form">
      <label htmlFor={id} className={parentId ? "ix-sr" : "ix-label"}>
        {label}
      </label>
      <textarea
        id={id}
        name="body"
        rows={parentId ? 2 : 3}
        maxLength={COMMENT_LIMITS.body + 50}
        required
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={parentId ? undefined : copy.placeholder}
        className="ix-textarea"
      />
      <input type="hidden" name="client_key" value={key} />
      <input type="hidden" name="kind" value={COMMENT_KIND.comment} />
      {parentId ? <input type="hidden" name="parent_id" value={parentId} /> : null}
      {state.error ? (
        <p className="ix-status ix-status-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <div className="ix-form-actions">
        {left < 100 ? <span className="ix-left">{left}</span> : null}
        {onDone ? (
          <button type="button" className="hm-btn hm-btn-ghost" onClick={onDone}>
            {copy.cancel}
          </button>
        ) : null}
        <button type="submit" className="hm-btn hm-btn-mint" disabled={pending || !body.trim() || left < 0}>
          {pending ? copy.sending : parentId ? copy.reply : copy.send}
        </button>
      </div>
    </form>
  )
}

function CommentItem({ comment, viewer, canReply = false }: { comment: PublicComment; viewer: Viewer | null | undefined; canReply?: boolean }) {
  const { slug, replaceComment, removeComment } = useInteraction()
  const [mode, setMode] = useState<"view" | "edit" | "reply" | "report" | "reported">("view")
  const [draft, setDraft] = useState(comment.body)
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const editRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (mode === "edit") editRef.current?.focus()
  }, [mode])

  const author = comment.author
  const mine = Boolean(viewer && author && viewer.handle === author.handle)
  const active = Boolean(viewer?.published)
  const offer = comment.kind === COMMENT_KIND.offer

  const run = (task: () => Promise<{ ok: boolean; error?: string }>, done: () => void) => {
    setError(null)
    startTransition(async () => {
      const result = await task()
      if (result.ok) done()
      else setError(result.error ?? copy.errors.generic)
    })
  }

  return (
    <article className={mine ? "ix-comment ix-comment-mine" : "ix-comment"}>
      {author ? <Avatar name={author.name} url={author.avatarUrl} size={40} /> : <Avatar name="?" url={null} size={40} />}
      <div className="ix-comment-body">
        <header className="ix-comment-head">
          {author ? (
            <Link href={builderPath(author.handle)} className="ix-author">
              {author.name}
              {mine ? <span className="ix-you"> ({copy.you})</span> : null}
            </Link>
          ) : (
            <span className="ix-author ix-author-gone">{copy.deleted}</span>
          )}
          {offer ? <span className="ix-badge">{copy.offerBadge}</span> : null}
          <time className="ix-when" dateTime={comment.createdAt}>
            {timeAgo(comment.createdAt)}
            {comment.editedAt ? ` · ${copy.edited}` : ""}
          </time>
        </header>

        {mode === "edit" ? (
          <div className="ix-form">
            <textarea
              ref={editRef}
              className="ix-textarea"
              rows={3}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              aria-label={copy.edit}
            />
            <div className="ix-form-actions">
              <button type="button" className="hm-btn hm-btn-ghost" onClick={() => setMode("view")}>
                {copy.cancel}
              </button>
              <button
                type="button"
                className="hm-btn hm-btn-mint"
                disabled={pending || !draft.trim()}
                onClick={() =>
                  run(
                    async () => {
                      const r = await editComment(comment.id, draft)
                      if (r.ok) replaceComment(r.comment)
                      return r
                    },
                    () => setMode("view"),
                  )
                }
              >
                {copy.save}
              </button>
            </div>
          </div>
        ) : (
          <p className="ix-text">{comment.body}</p>
        )}
        {offer && comment.needTitle ? <p className="ix-need">{copy.offerWith(comment.needTitle)}</p> : null}

        {error ? (
          <p className="ix-status ix-status-error" role="alert">
            {error}
          </p>
        ) : null}
        {mode === "reported" ? (
          <p className="ix-status" role="status">
            {copy.reported}
          </p>
        ) : null}

        {active && mode === "view" ? (
          <div className="ix-actions">
            {canReply ? (
              <button type="button" className="ix-link" onClick={() => setMode("reply")}>
                {copy.reply}
              </button>
            ) : null}
            {mine ? (
              <button type="button" className="ix-link" onClick={() => setMode("edit")}>
                {copy.edit}
              </button>
            ) : null}
            {viewer?.member ? (
              <button
                type="button"
                className="ix-link"
                disabled={pending}
                onClick={() => {
                  if (!window.confirm(copy.hideConfirm)) return
                  run(() => hideComment(comment.id), () => removeComment(comment.id))
                }}
              >
                {copy.hide}
              </button>
            ) : null}
            {!mine ? (
              <button type="button" className="ix-link" onClick={() => setMode("report")}>
                {copy.report}
              </button>
            ) : null}
          </div>
        ) : null}

        {mode === "report" ? (
          <div className="ix-form">
            <label className="ix-label" htmlFor={`report-${comment.id}`}>
              {copy.reportReason}
            </label>
            <textarea
              id={`report-${comment.id}`}
              className="ix-textarea"
              rows={2}
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <div className="ix-form-actions">
              <button type="button" className="hm-btn hm-btn-ghost" onClick={() => setMode("view")}>
                {copy.cancel}
              </button>
              <button
                type="button"
                className="hm-btn hm-btn-mint"
                disabled={pending}
                onClick={() => run(() => reportComment(comment.id, reason, slug), () => setMode("reported"))}
              >
                {copy.reportSend}
              </button>
            </div>
          </div>
        ) : null}

        {mode === "reply" && viewer ? (
          <CommentForm label={copy.replyAs(viewer.name)} parentId={comment.id} onDone={() => setMode("view")} />
        ) : null}
      </div>
    </article>
  )
}
