import type { SyncSettings } from '../../sync/ports'

/** A repository on GitHub: who owns it and what it is called. */
export type Repository = Pick<SyncSettings, 'owner' | 'repo'>

// "owner/name" on its own or as a github.com address, with or without ".git" or a slash at the
// end. Names are letters, numbers, "-" and "_"; a repository's name may also hold a ".".
const REPOSITORY =
  /^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([\w-]+)\/([\w.-]+?)(?:\.git)?\/?$/i

/** Reads what was typed as a repository. Returns null when it does not name one. */
export function parseRepository(text: string): Repository | null {
  const [, owner, repo] = REPOSITORY.exec(text.trim()) ?? []
  return owner === undefined || repo === undefined ? null : { owner, repo }
}
