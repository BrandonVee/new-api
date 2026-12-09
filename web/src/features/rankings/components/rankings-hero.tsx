import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

import type { RankingPeriod } from '../types'

const PERIODS: { id: RankingPeriod; labelKey: string }[] = [
  { id: 'today', labelKey: 'Today' },
  { id: 'week', labelKey: 'Week' },
  { id: 'month', labelKey: 'Month' },
  { id: 'year', labelKey: 'Year' },
]

type RankingsHeroProps = {
  period: RankingPeriod
  onPeriodChange: (period: RankingPeriod) => void
  children: ReactNode
}

export function RankingsHero(props: RankingsHeroProps) {
  const { t } = useTranslation()

  return (
    <Tabs
      value={props.period}
      onValueChange={props.onPeriodChange}
      className='gap-5 sm:gap-6'
    >
      <header className='border-border flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-end sm:justify-between sm:gap-6'>
        <h1 className='font-serif text-3xl leading-tight font-semibold tracking-tight sm:text-4xl'>
          {t('Rankings')}
        </h1>
        <TabsList
          aria-label={t('Period')}
          className='border-border grid w-full grid-cols-4 rounded-xl border p-1 group-data-horizontal/tabs:h-auto sm:w-auto'
        >
          {PERIODS.map((period) => (
            <TabsTrigger
              key={period.id}
              value={period.id}
              className='h-auto min-h-11 px-2 text-xs whitespace-normal sm:min-h-9 sm:px-3 sm:text-sm'
            >
              {t(period.labelKey)}
            </TabsTrigger>
          ))}
        </TabsList>
      </header>
      {PERIODS.map((period) => (
        <TabsContent
          key={period.id}
          value={period.id}
          className='space-y-5 sm:space-y-6'
        >
          {props.period === period.id ? props.children : null}
        </TabsContent>
      ))}
    </Tabs>
  )
}
