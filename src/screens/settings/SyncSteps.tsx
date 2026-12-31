import { Check, ExternalLink } from 'lucide-react'
import type { ReactNode, Ref } from 'react'
import { ButtonLink } from '../../ui/ButtonLink'
import { Card } from '../../ui/Card'

// Both addresses open GitHub's own form with the right choices already filled in.
const NEW_REPOSITORY = 'https://github.com/new?name=dinner-plan-data&visibility=private'
const NEW_KEY =
  'https://github.com/settings/personal-access-tokens/new?name=Dinner+Plan&description=Lets+the+Dinner+Plan+app+save+recipes+and+plans&contents=write&expires_in=366'

const KEY_CHECKS = [
  "Under Repository access choose 'Only select repositories', then pick your new repository.",
  "Check that Contents says 'Read and write'.",
  'Press Generate token and copy it. GitHub shows it only once.',
]

interface StepProps {
  number: number
  title: string
  /** Lets the screen give the step's heading the focus. */
  heading?: Ref<HTMLHeadingElement>
  children: ReactNode
}

/** One numbered step of connecting a device, as a card. */
export function Step({ number, title, heading, children }: StepProps) {
  return (
    <Card className="flex flex-col gap-3">
      <h2
        ref={heading}
        tabIndex={heading === undefined ? undefined : -1}
        className="flex items-center gap-3 self-start rounded-md text-lg font-extrabold"
      >
        <span
          aria-hidden
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-on-primary-soft"
        >
          {number}
        </span>
        {/* Read out in place of the bare number in the circle. */}
        <span className="sr-only">Step {number}: </span>
        {title}
      </h2>
      {children}
    </Card>
  )
}

/** A link to a page on github.com that looks like a button and opens in a new tab. */
function GitHubLink({ to, purpose }: { to: string; purpose: string }) {
  return (
    <ButtonLink
      to={to}
      target="_blank"
      rel="noopener noreferrer"
      variant="secondary"
      icon={ExternalLink}
      aria-label={`Open GitHub ${purpose}, in a new tab`}
      className="self-start"
    >
      Open GitHub
    </ButtonLink>
  )
}

export function RepositoryStep() {
  return (
    <Step number={1} title="Make a private repository">
      <p>
        A repository is a private folder on GitHub. Skip this step if you already made one for your
        other device.
      </p>
      <GitHubLink to={NEW_REPOSITORY} purpose="to make a repository" />
      <p>{"Tick 'Add a README file', then press Create repository."}</p>
    </Step>
  )
}

export function KeyStep({ number, heading }: Pick<StepProps, 'number' | 'heading'>) {
  return (
    <Step number={number} title="Make an access key" heading={heading}>
      <p>
        An access key is a long password that lets this app, and nothing else, use that one
        repository. GitHub calls it a fine-grained personal access token. Make a separate one for
        each device.
      </p>
      <GitHubLink to={NEW_KEY} purpose="to make an access key" />
      {/* The role keeps it a list for VoiceOver, which drops a list without bullets. */}
      <ul role="list" className="flex flex-col gap-2">
        {KEY_CHECKS.map((check) => (
          <li key={check} className="flex gap-2">
            <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
            {check}
          </li>
        ))}
      </ul>
      <p className="text-sm text-ink-muted">
        The key lasts a year. When it runs out, sync pauses and the app asks for a new one. Nothing
        is lost.
      </p>
    </Step>
  )
}
