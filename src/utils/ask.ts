import { ref } from 'vue'

/**
 * Questions posées à l'utilisateur dans une fenêtre Dash4 (à la place de `window.confirm` et `window.prompt`) :
 * `await askConfirm(…)`, `await askText(…)`. La fenêtre est affichée par `AskDialog`, une seule fois dans l'application.
 */
export interface Question {
  title: string
  message?: string
  /** Présent : on demande un texte. */
  input?: { label: string; value: string }
  acceptLabel: string
  rejectLabel: string
  danger?: boolean
}

export const question = ref<Question | null>(null)
let answer: ((value: string | boolean | null) => void) | null = null

function ask(next: Question): Promise<string | boolean | null> {
  // Une question à la fois : la précédente est considérée comme refusée
  answer?.(null)
  question.value = next
  return new Promise((resolve) => (answer = resolve))
}

export function reply(value: string | boolean | null): void {
  const resolve = answer
  answer = null
  question.value = null
  resolve?.(value)
}

export async function askConfirm(options: { title: string; message: string; acceptLabel: string; rejectLabel?: string; danger?: boolean }): Promise<boolean> {
  return (await ask({ rejectLabel: 'Annuler', ...options })) === true
}

/** Texte saisi (sans espaces autour), ou null si l'utilisateur annule ou ne saisit rien. */
export async function askText(options: { title: string; label: string; value?: string; acceptLabel?: string }): Promise<string | null> {
  const value = await ask({ title: options.title, input: { label: options.label, value: options.value ?? '' }, acceptLabel: options.acceptLabel ?? 'Enregistrer', rejectLabel: 'Annuler' })
  return typeof value === 'string' && value.trim() ? value.trim() : null
}
