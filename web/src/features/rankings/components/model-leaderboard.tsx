import { useTranslation } from 'react-i18next'

import { getLobeIcon } from '@/lib/lobe-icon'
import { cn } from '@/lib/utils'

import { formatTokens } from '../lib/format'
import type { ModelRanking } from '../types'
import { ModelLink, VendorLink } from './entity-links'
import { GrowthText } from './growth-text'

type ModelLeaderboardProps = {
  rows: ModelRanking[]
}

export function ModelLeaderboard(props: ModelLeaderboardProps) {
  const { t } = useTranslation()

  return (
    <ol
      role='list'
      className={cn('gap-x-8', props.rows.length > 1 && 'md:columns-2')}
    >
      {props.rows.map((row) => (
        <li
          key={row.model_name}
          className='border-border/70 flex break-inside-avoid items-center gap-2.5 border-b py-3 last:border-b-0 sm:gap-3'
        >
          <span
            className={cn(
              'grid size-7 shrink-0 place-items-center rounded-md text-xs font-semibold tabular-nums',
              row.rank <= 3
                ? 'bg-secondary text-secondary-foreground'
                : 'text-muted-foreground'
            )}
          >
            {row.rank}
          </span>
          <span
            aria-hidden='true'
            className='hidden shrink-0 min-[360px]:inline-flex'
          >
            {getLobeIcon(row.vendor_icon, 20)}
          </span>
          <div className='min-w-0 flex-1'>
            <ModelLink
              modelName={row.model_name}
              className='text-foreground block truncate text-sm font-semibold'
            />
            <p className='text-muted-foreground truncate text-xs'>
              <VendorLink vendor={row.vendor} />
            </p>
          </div>
          <div className='shrink-0 text-right'>
            <div className='text-foreground text-sm font-semibold tabular-nums'>
              {formatTokens(row.total_tokens)}{' '}
              <span className='text-muted-foreground text-xs font-normal'>
                {t('tokens')}
              </span>
            </div>
            <GrowthText value={row.growth_pct} className='text-xs' />
          </div>
        </li>
      ))}
    </ol>
  )
}
