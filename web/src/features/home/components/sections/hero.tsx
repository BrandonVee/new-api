import { ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import '@/styles/kaiming-hero.css'

import { GatewayVisual } from '../gateway-visual'
import { WeChatSection } from './wechat'

export function Hero() {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const facts = [
    { value: `${formatNumber(40, locale)}+`, label: t('Supported providers') },
    { value: `${formatNumber(3, locale)}+`, label: t('Compatible protocols') },
    { value: formatNumber(1, locale), label: t('API Key') },
    { value: 'SSE', label: t('Streaming responses') },
  ]

  return (
    <>
      <section className='km-hero' aria-labelledby='gateway-title'>
        <div className='gateway-container km-hero-inner'>
          <div className='min-w-0'>
            <span className='km-hero-eyebrow'>
              {t('One key · Unified API · Pay as you go')}
            </span>
            <h1 id='gateway-title' className='km-hero-title'>
              {t('One key,')} <em>{t('Access leading AI models')}</em>
            </h1>
            <p className='km-hero-description'>
              {t(
                'Explore models from leading providers, compare capabilities and pricing, and connect through one API.'
              )}
            </p>
            <div className='km-hero-actions'>
              <Button size='lg' render={<a href='#models' />}>
                {t('Enter the model catalog')}
                <HugeiconsIcon icon={ArrowRight01Icon} aria-hidden='true' />
              </Button>
              <Button size='lg' variant='outline' render={<a href='#vip' />}>
                {t('View VIP benefits')}
              </Button>
            </div>
            <dl className='km-hero-facts'>
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <GatewayVisual />
        </div>
      </section>
      <WeChatSection />
    </>
  )
}
