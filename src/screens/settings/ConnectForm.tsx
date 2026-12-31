import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { RemoteError, type SyncSettings } from '../../sync/ports'
import { Banner } from '../../ui/Banner'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/TextField'
import { KeyField } from './KeyField'
import { parseRepository, type Repository } from './repository'

// Older keys start with "ghp_" and can reach every repository of the account. Only the newer
// kind, which can be limited to one repository, is taken.
const KEY_START = 'github_pat_'

/** What stands in the way of connecting: said under the field it is about, or above the button. */
interface Problems {
  repository?: string
  key?: string
  other?: string
}

/** Where the reason for a failed connection belongs. */
function problemsOf(error: unknown, asksRepository: boolean): Problems {
  if (!(error instanceof RemoteError)) return { other: "Couldn't connect. Try again." }
  const { failure, message } = error
  if (failure === 'auth') return { key: message }
  const aboutRepository = failure === 'not-found' || failure === 'not-private'
  return aboutRepository && asksRepository ? { repository: message } : { other: message }
}

interface ConnectFormProps {
  /** The repository to connect to again when only a new key is needed. Left out, the form asks for one. */
  repository?: Repository
  /** Connects this device. Rejects with a RemoteError when GitHub turns the repository or the key down. */
  connect: (settings: SyncSettings) => Promise<void>
  /** Given when the form can be put away without connecting. */
  onCancel?: () => void
}

/** Asks for the repository and the access key, checks them, and connects this device. */
export function ConnectForm({ repository, connect, onCancel }: ConnectFormProps) {
  const [typedRepository, setTypedRepository] = useState('')
  const [key, setKey] = useState('')
  const [problems, setProblems] = useState<Problems>({})
  const [connecting, setConnecting] = useState(false)
  const repositoryBox = useRef<HTMLInputElement>(null)
  const keyBox = useRef<HTMLInputElement>(null)

  /** Says what to fix and puts the cursor in the first field it is about. */
  function show(found: Problems) {
    // Drawn at once, so a field is read out together with its message when it takes the focus.
    flushSync(() => setProblems(found))
    if (found.repository !== undefined) repositoryBox.current?.focus()
    else if (found.key !== undefined) keyBox.current?.focus()
  }

  async function submit() {
    const target = repository ?? parseRepository(typedRepository)
    const token = key.trim()
    const keyFits = token.startsWith(KEY_START)
    if (target === null || !keyFits) {
      show({
        repository: target === null ? 'Type it as your-name/repository-name.' : undefined,
        key: keyFits ? undefined : 'Use a fine-grained access key. It starts with github_pat_.',
      })
      return
    }

    setProblems({})
    setConnecting(true)
    try {
      await connect({ ...target, token })
    } catch (error) {
      show(problemsOf(error, repository === undefined))
    } finally {
      setConnecting(false)
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
      className="flex flex-col gap-4"
    >
      {repository === undefined && (
        <TextField
          ref={repositoryBox}
          label="Repository"
          hint="your-name/repository-name, or paste its web address"
          error={problems.repository}
          value={typedRepository}
          onChange={(event) => {
            setTypedRepository(event.target.value)
            setProblems({ ...problems, repository: undefined })
          }}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
      )}
      <KeyField
        box={keyBox}
        value={key}
        error={problems.key}
        onChange={(value) => {
          setKey(value)
          setProblems({ ...problems, key: undefined })
        }}
      />

      {problems.other !== undefined && (
        <div role="alert">
          <Banner tone="warning">{problems.other}</Banner>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={connecting}>
          Connect
        </Button>
        {onCancel !== undefined && (
          <Button variant="ghost" disabled={connecting} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
