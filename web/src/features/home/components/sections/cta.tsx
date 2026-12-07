import { ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

export function CTA() {
  const { t } = useTranslation()

  return (
    <section className='service-cta' aria-labelledby='gateway-cta-title'>
      <div className='gateway-container service-cta-inner'>
        <div>
          <h2
            id='gateway-cta-title'
            className='font-serif text-3xl leading-snug font-bold'
          >
            {t('Start calling models')}
          </h2>
          <p className='text-muted-foreground mt-2 max-w-xl text-sm leading-6'>
            {t(
              'Find the right model for your next idea, from text and code to multimodal experiences.'
            )}
          </p>
        </div>
        <div className='flex flex-wrap gap-3'>
          <Button
            size='lg'
            className='gateway-action'
            render={<a href='#models' />}
          >
            {t('Enter the model catalog')}
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              data-icon='inline-end'
              aria-hidden='true'
            />
          </Button>
          <Button
            size='lg'
            variant='outline'
            className='gateway-action'
            render={<a href='#vip' />}
          >
            {t('View VIP benefits')}
          </Button>
        </div>
      </div>
    </section>
  )
}
