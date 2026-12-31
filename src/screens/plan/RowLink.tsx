import { ChevronRight, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { Card } from '../../ui/Card'

interface RowLinkProps {
  to: string
  icon: LucideIcon
  label: string
  /** A short fact shown on the right, such as "12 to buy". */
  detail?: string
}

/** A full-width row that leads to another screen. */
export function RowLink({ to, icon: Icon, label, detail }: RowLinkProps) {
  return (
    <Link to={to} className="pressable block rounded-card">
      <Card className="flex items-center gap-3">
        <Icon aria-hidden className="size-6 shrink-0 text-primary" />
        <span className="min-w-0 flex-1 font-bold">{label}</span>
        {detail !== undefined && <span className="text-ink-muted">{detail}</span>}
        <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-muted" />
      </Card>
    </Link>
  )
}
