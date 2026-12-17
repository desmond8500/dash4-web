import { loadDocs } from '@/utils/docs'

/**
 * Guide utilisateur du front web : un fichier Markdown par page (voir `src/utils/docs.ts`).
 * À mettre à jour à chaque fonction ajoutée ou modifiée.
 */
const files = import.meta.glob('./*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

export const DOCS = loadDocs(files)
