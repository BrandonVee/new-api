import {
  ArrowDownRight,
  ArrowUpRight,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { getLobeIcon } from '@/lib/lobe-icon'
import { cn } from '@/lib/utils'

import type { RankingMover } from '../types'
import { ModelLink, VendorLink } from './entity-links'

type PulseSectionProps = {
  movers: RankingMover[]
  droppers: RankingMover[]
}

/**
 * Rank movement panel: gainers and losers calculated from the previous period.
 */
export function PulseSection(props: PulseSectionProps) {
  const { t } = useTranslation()

  return (
    <div className='grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-2'>
      <PulseCard
        title={t('Trending up')}
        icon={
          <TrendingUp
            className='size-4 text-emerald-600 dark:text-emerald-400'
            aria-hidden='true'
          />
        }
      >
        {props.movers.length === 0 ? (
          <PulseEmpty label={t('No notable climbers right now')} />
        ) : (
          <ul>
            {props.movers.map((row) => (
              <MoverRow key={row.model_name} row={row} intent='up' />
            ))}
          </ul>
        )}
      </PulseCard>

      <PulseCard
        title={t('Trending down')}
        icon={
          <TrendingDown
            className='size-4 text-rose-600 dark:text-rose-400'
            aria-hidden='true'
          />
        }
      >
        {props.droppers.length === 0 ? (
          <PulseEmpty label={t('No notable drops right now')} />
        ) : (
          <ul>
            {props.droppers.map((row) => (
              <MoverRow key={row.model_name} row={row} intent='down' />
            ))}
          </ul>
        )}
      </PulseCard>
    </div>
  )
}

function PulseCard(props: {
  title: string
  icon: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Card className='border-border gap-0 rounded-2xl border py-0 shadow-xs ring-0'>
      <CardHeader className='border-border border-b px-4 py-4 sm:px-6'>
        <h2 className='inline-flex items-center gap-2 text-base font-semibold'>
          {props.icon}
          {props.title}
        </h2>
      </CardHeader>
      <CardContent className='py-1 sm:px-6'>{props.children}</CardContent>
    </Card>
  )
}

function PulseEmpty(props: { label: string }) {
  return (
    <p className='text-muted-foreground py-6 text-center text-sm'>
      {props.label}
    </p>
  )
}

function MoverRow(props: { row: RankingMover; intent: 'up' | 'down' }) {
  return (
    <li className='border-border/70 flex items-center gap-3 border-b py-2.5 last:border-b-0'>
      <span className='shrink-0' aria-hidden='true'>
        {getLobeIcon(props.row.vendor_icon, 20)}
      </span>
      <div className='min-w-0 flex-1'>
        <ModelLink
          modelName={props.row.model_name}
          className='text-foreground block truncate text-sm font-semibold'
        >
          {props.row.model_name}
        </ModelLink>
        <p className='text-muted-foreground truncate text-xs'>
          #{props.row.current_rank} · <VendorLink vendor={props.row.vendor} />
        </p>
      </div>
      <span
        className={cn(
          'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold tabular-nums',
          props.intent === 'up'
            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
            : 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
        )}
      >
        {props.intent === 'up' ? (
          <ArrowUpRight className='size-3' />
        ) : (
          <ArrowDownRight className='size-3' />
        )}
        {Math.abs(props.row.rank_delta)}
      </span>
    </li>
  )
}
