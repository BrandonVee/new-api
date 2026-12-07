import { Tick02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useTranslation } from 'react-i18next'

import { Card } from '@/components/ui/card'

export function GatewayVisual() {
  const { t } = useTranslation()

  return (
    <div className='km-hero-art' aria-hidden='true'>
      <Card className='km-art-card'>
        <div className='km-art-dots'>
          <i />
          <i />
          <i />
        </div>
        <div className='km-art-line' />
        <div className='km-art-line km-art-line-short' />
        <code>
          <b>model</b>: <span>"deepseek-v4-flash"</span>,
        </code>
        <code>
          <b>endpoint</b>: <span>"/v1/chat/completions"</span>
        </code>
        <code>
          <b>stream</b>: <strong>true</strong>
        </code>
        <span className='km-art-badge'>
          <HugeiconsIcon icon={Tick02Icon} size={14} />
          {t('OpenAI SDK compatible')}
        </span>
      </Card>
      <div className='km-art-seal' lang='zh-CN'>
        开明
        <br />
        能源
      </div>
    </div>
  )
}
