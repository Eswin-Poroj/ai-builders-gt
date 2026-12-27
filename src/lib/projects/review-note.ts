// El motivo con que el panel rechazó un proyecto, desde my_rejection_notes()
// ({ slug: motivo }). Sin imports: lo corre `npm test`.

/** El motivo de `slug`, o null si no hay (o si la respuesta no tiene la forma esperada). */
export function rejectionNote(notes: unknown, slug: string): string | null {
  if (typeof notes !== "object" || notes === null || Array.isArray(notes)) return null
  const note = (notes as Record<string, unknown>)[slug]
  return typeof note === "string" && note.trim() ? note : null
}
