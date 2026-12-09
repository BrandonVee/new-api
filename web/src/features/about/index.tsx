import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout'
import { RichContent } from '@/components/rich-content'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useSystemConfig } from '@/hooks/use-system-config'
import {
  DEFAULT_LOGO,
  DEFAULT_SYSTEM_NAME,
  KAIMING_ENERGY_BRAND_LOGO,
} from '@/lib/constants'
import { isHttpUrl, isLikelyHtml } from '@/lib/content-format'
import { requireServerSuccess } from '@/lib/server-error-message'

import { getAboutContent } from './api'

function DefaultAboutContent() {
  const { t } = useTranslation()
  const { systemName, logo } = useSystemConfig()
  const siteName =
    systemName === DEFAULT_SYSTEM_NAME ? t('Kaiming Energy') : systemName

  return (
    <Card className='border-border grid items-center gap-6 rounded-2xl border p-6 shadow-xs ring-0 sm:p-10 md:grid-cols-[minmax(0,1fr)_clamp(10rem,24vw,20rem)] md:gap-10 lg:p-14'>
      <div className='min-w-0'>
        <h1 className='font-serif text-3xl leading-tight font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-4xl lg:text-5xl'>
          {siteName}
        </h1>
        <p className='text-primary mt-3 text-lg font-semibold'>
          {t('One platform for AI models')}
        </p>
        <p className='text-muted-foreground mt-3 max-w-xl text-base leading-7'>
          {t(
            'Connect leading models through one API. Manage access, route requests, and bring your next AI application to life.'
          )}
        </p>
        <div className='mt-6 flex flex-wrap gap-3'>
          <Button className='gateway-action' render={<Link to='/' />}>
            {t('Back to Home')}
          </Button>
          <Button
            className='gateway-action'
            variant='outline'
            render={<Link to='/usage-guidelines' />}
          >
            {t('Usage Guidelines')}
          </Button>
        </div>
      </div>
      <div className='border-border bg-secondary order-first flex size-16 items-center justify-center rounded-2xl border p-2 md:order-none md:aspect-square md:size-auto md:p-10'>
        <img
          src={logo === DEFAULT_LOGO ? KAIMING_ENERGY_BRAND_LOGO : logo}
          alt=''
          className='size-full max-h-40 max-w-40 rounded-xl object-contain'
        />
      </div>
    </Card>
  )
}

export function About() {
  const { t } = useTranslation()
  const { data, isLoading } = useQuery({
    queryKey: ['about-content'],
    queryFn: async () => requireServerSuccess(await getAboutContent()),
  })

  const rawContent = data?.data?.trim() ?? ''
  if (isHttpUrl(rawContent)) {
    return (
      <PublicLayout appearance='gateway' showMainContainer={false}>
        <main>
          <iframe
            src={rawContent}
            className='block h-[calc(100svh-75px)] w-full border-0'
            title={t('About')}
            sandbox='allow-forms allow-popups allow-popups-to-escape-sandbox allow-scripts'
          />
        </main>
      </PublicLayout>
    )
  }

  if (isLikelyHtml(rawContent)) {
    return (
      <PublicLayout appearance='gateway' showMainContainer={false}>
        <main>
          <RichContent
            mode='html'
            htmlVariant='isolated'
            content={rawContent}
          />
        </main>
      </PublicLayout>
    )
  }

  let content
  if (isLoading) {
    content = <Skeleton className='h-72 w-full rounded-2xl' />
  } else if (rawContent) {
    content = (
      <Card className='border-border mx-auto max-w-4xl rounded-2xl border py-6 shadow-xs ring-0 sm:py-10'>
        <CardContent className='px-5 sm:px-10'>
          <RichContent
            mode='markdown'
            content={rawContent}
            className='text-foreground [&_h1]:font-serif [&_h1]:text-3xl [&_p]:text-base'
          />
        </CardContent>
      </Card>
    )
  } else {
    content = <DefaultAboutContent />
  }

  return (
    <PublicLayout appearance='gateway' showMainContainer={false}>
      <main className='gateway-container py-7 sm:py-12'>{content}</main>
    </PublicLayout>
  )
}
