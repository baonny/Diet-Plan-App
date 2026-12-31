import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card } from '../../ui/Card'

interface SettingsRowProps {
  /** An icon of size-5. */
  icon: ReactNode
  title: string
  /** The quieter second line: what the row holds right now. */
  text: string
}

/** One row of the Settings list, as a card. The screen wraps it in the link or button it is. */
export function SettingsRow({ icon, title, text }: SettingsRowProps) {
  return (
    <Card className="flex items-center gap-3">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-on-primary-soft">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{title}</span>
        <span className="block text-sm text-pretty text-ink-muted">{text}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-muted" />
    </Card>
  )
}
