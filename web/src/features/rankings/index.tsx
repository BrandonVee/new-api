import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout'
import { PageTransition } from '@/components/page-transition'
import { Empty, EmptyDescription, EmptyHeader } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'

import {
  MarketShareSection,
  ModelsSection,
  PulseSection,
  RankingsHero,
} from './components'
import { useRankings } from './hooks/use-rankings'
import type { RankingPeriod } from './types'

export function Rankings() {
  const { t } = useTranslation()
  const search = useSearch({ from: '/rankings/' })
  const navigate = useNavigate()

  const period = search.period ?? 'week'

  const rankingsQuery = useRankings(period)
  const snapshot = rankingsQuery.data?.data

  const handlePeriodChange = (next: RankingPeriod) => {
    navigate({
      to: '/rankings',
      search: (prev) => ({ ...prev, period: next }),
      resetScroll: false,
    })
  }

  let content
  if (rankingsQuery.isLoading) {
    content = <RankingsLoading />
  } else if (!snapshot) {
    content = (
      <RankingsError
        message={
          rankingsQuery.error instanceof Error
            ? rankingsQuery.error.message
            : t('Unable to load rankings data')
        }
      />
    )
  } else {
    content = (
      <>
        <ModelsSection
          history={snapshot.models_history}
          rows={snapshot.models}
          period={period}
        />
        <MarketShareSection
          history={snapshot.vendor_share_history}
          rows={snapshot.vendors}
          period={period}
        />
        <PulseSection
          movers={snapshot.top_movers}
          droppers={snapshot.top_droppers}
        />
      </>
    )
  }

  return (
    <PublicLayout appearance='gateway' showMainContainer={false}>
      <main className='gateway-container pt-7 pb-10 sm:pt-12 sm:pb-16'>
        <PageTransition>
          <RankingsHero period={period} onPeriodChange={handlePeriodChange}>
            {content}
          </RankingsHero>
        </PageTransition>
      </main>
    </PublicLayout>
  )
}

function RankingsLoading() {
  return (
    <div className='space-y-5 sm:space-y-6' aria-busy='true'>
      <Skeleton className='h-56 w-full rounded-2xl' />
      <Skeleton className='h-80 w-full rounded-2xl' />
    </div>
  )
}

function RankingsError(props: { message: string }) {
  const { t } = useTranslation()
  return (
    <Empty className='bg-card border-border rounded-2xl border py-12'>
      <EmptyHeader>
        <h2 className='text-foreground text-base font-semibold'>
          {t('Unable to load rankings')}
        </h2>
        <EmptyDescription>{props.message}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}
