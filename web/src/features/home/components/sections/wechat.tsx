import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'

export function WeChatCodes() {
  const { t } = useTranslation()
  const accounts = [
    {
      label: t('Official WeChat account'),
      image: '/kaiming-energy/qr-wecom-service.jpg',
    },
    {
      label: t('WeChat customer service'),
      image: '/kaiming-energy/qr-customer-service.jpg',
    },
  ]

  return (
    <div className='km-wechat-codes'>
      {accounts.map((account) => (
        <Dialog
          key={account.image}
          title={account.label}
          contentClassName='sm:max-w-sm'
          trigger={
            <Button variant='outline' className='km-wechat-card'>
              <img
                src={account.image}
                alt=''
                width={104}
                height={104}
                loading='lazy'
              />
              <b>{account.label}</b>
              <span>{t('Enlarge QR code')}</span>
            </Button>
          }
        >
          <img
            src={account.image}
            alt={account.label}
            className='mx-auto max-h-[65dvh] max-w-full object-contain'
          />
        </Dialog>
      ))}
    </div>
  )
}

export function WeChatSection() {
  const { t } = useTranslation()
  return (
    <section id='wechat' className='km-wechat' aria-labelledby='wechat-title'>
      <div className='gateway-container km-wechat-inner'>
        <div className='km-wechat-copy'>
          <span className='km-wechat-tag'>{t('Follow us')}</span>
          <h2 id='wechat-title'>{t('Scan to follow us on WeChat')}</h2>
          <p>
            {t(
              'Follow our official account or contact our team on WeChat about model access and membership benefits.'
            )}
          </p>
        </div>
        <WeChatCodes />
      </div>
    </section>
  )
}
