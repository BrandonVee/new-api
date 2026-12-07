import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Footer } from '@/components/layout/components/footer'
import { PublicLayout } from '@/components/layout/components/public-layout'
import { RichContent } from '@/components/rich-content'
import { useTheme } from '@/context/theme-provider'
import { useStatus } from '@/hooks/use-status'
import { useSystemConfig } from '@/hooks/use-system-config'
import { DEFAULT_SYSTEM_NAME, KAIMING_ENERGY_BRAND_LOGO } from '@/lib/constants'
import { isLikelyHtml } from '@/lib/content-format'
import { useAuthStore } from '@/stores/auth-store'

import { CTA, Hero, HowItWorks } from './components'
import { HomeFAQ } from './components/sections/faq'
import { ModelShowcase } from './components/sections/model-showcase'
import { ServiceOfferings } from './components/sections/service-offerings'
import { WeChatCodes } from './components/sections/wechat'
import { useHomePageContent } from './hooks'

export function Home() {
  const { i18n, t } = useTranslation()
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const { resolvedTheme } = useTheme()
  const isAuthenticated = useAuthStore((state) => !!state.auth.user)
  const { content, isLoaded, isUrl } = useHomePageContent()
  const { status } = useStatus()
  const { systemName } = useSystemConfig()
  const serverAddress = status?.server_address
  const baseUrl =
    typeof serverAddress === 'string' && serverAddress.trim()
      ? serverAddress.trim()
      : window.location.origin

  const syncIframePreferences = useCallback(() => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { themeMode: resolvedTheme },
        '*'
      )
      iframeRef.current?.contentWindow?.postMessage(
        { lang: i18n.language },
        '*'
      )
    } catch {
      // Cross-origin frames may reject access while navigating.
    }
  }, [i18n.language, resolvedTheme])

  useEffect(() => {
    if (isUrl) {
      syncIframePreferences()
    }
  }, [isUrl, syncIframePreferences])

  if (!isLoaded) {
    return (
      <PublicLayout appearance='gateway' showMainContainer={false}>
        <main className='flex min-h-[calc(100svh-75px)] items-center justify-center'>
          <div className='text-muted-foreground'>{t('Loading...')}</div>
        </main>
      </PublicLayout>
    )
  }

  if (content) {
    if (isUrl) {
      return (
        <PublicLayout appearance='gateway' showMainContainer={false}>
          {/*
            allow-top-navigation-by-user-activation: the custom home page URL is
            admin-configured (trusted); this lets its target="_top" nav/menu links
            navigate the top-level window on user click. The default sandbox blocks
            this on desktop, while some mobile browsers allow it via allow-popups,
            causing inconsistent behavior. This token only permits user-activated
            top-level navigation and does NOT grant same-origin access.
          */}
          <iframe
            ref={iframeRef}
            src={content}
            className='block h-[calc(100svh-75px)] w-full border-none'
            title={t('Custom Home Page')}
            sandbox='allow-forms allow-popups allow-popups-to-escape-sandbox allow-scripts allow-top-navigation-by-user-activation'
            onLoad={syncIframePreferences}
          />
        </PublicLayout>
      )
    }

    const contentIsHtml = isLikelyHtml(content)

    if (contentIsHtml) {
      return (
        <PublicLayout appearance='gateway' showMainContainer={false}>
          <RichContent
            mode='html'
            htmlVariant='isolated'
            content={content}
            className='custom-home-content'
          />
        </PublicLayout>
      )
    }

    return (
      <PublicLayout appearance='gateway'>
        <div className='mx-auto max-w-6xl px-4 py-8'>
          <RichContent
            mode='markdown'
            content={content}
            className='custom-home-content'
          />
        </div>
      </PublicLayout>
    )
  }

  const siteName =
    systemName === DEFAULT_SYSTEM_NAME ? t('Kaiming Energy') : systemName
  return (
    <PublicLayout appearance='gateway' showMainContainer={false}>
      <main id='top'>
        <Hero />
        <ModelShowcase />
        <ServiceOfferings />
        <HowItWorks baseUrl={baseUrl} isAuthenticated={isAuthenticated} />
        <HomeFAQ />
        <CTA />
      </main>
      <Footer
        className='gateway-site-footer'
        name={siteName}
        logo={KAIMING_ENERGY_BRAND_LOGO}
        description={t('AI model platform')}
        contactContent={<WeChatCodes />}
        columns={[
          {
            title: t('Products'),
            links: [
              { text: t('Model Square'), href: '#models' },
              { text: t('Membership benefits'), href: '#vip' },
              { text: t('Integration guide'), href: '#guide' },
            ],
          },
          {
            title: t('Help'),
            links: [
              { text: t('Frequently asked questions'), href: '#faq' },
              { text: t('Enterprise inquiries'), href: '#cooperation' },
              { text: t('WeChat'), href: '#wechat' },
            ],
          },
        ]}
      />
    </PublicLayout>
  )
}
