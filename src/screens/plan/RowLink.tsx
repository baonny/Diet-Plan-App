import { ChevronRight, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { Card } from '../../ui/Card'

interface RowProps {
  icon: LucideIcon
  label: string
  /** A quieter line under the label that says what the row leads to. */
  note?: string
  /** A short fact shown on the right, such as "12 to buy". */
  detail?: string
}

function Row({ icon: Icon, label, note, detail }: RowProps) {
  return (
    <Card className="flex items-center gap-3">
      <Icon aria-hidden className="size-6 shrink-0 text-primary" />
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{label}</span>
        {note !== undefined && (
          <span className="block text-sm text-pretty text-ink-muted">{note}</span>
        )}
      </span>
      {detail !== undefined && <span className="text-ink-muted">{detail}</span>}
      <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-muted" />
    </Card>
  )
}

/** A full-width row that leads to another screen. */
export function RowLink({ to, ...row }: RowProps & { to: string }) {
  return (
    <Link to={to} className="pressable block rounded-card">
      <Row {...row} />
    </Link>
  )
}

/** The same row for something that opens over the screen it is on. */
export function RowButton({ onClick, ...row }: RowProps & { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="pressable block w-full rounded-card text-left"
    >
      <Row {...row} />
    </button>
  )
}
