import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'

import { marketplaceSourceKind } from '../lib/marketplace'

export function MarketplaceSourceBadge(props: { indexUrl: string }) {
  const { t } = useTranslation()
  const kind = marketplaceSourceKind(props.indexUrl)
  let label = t('Third-party')
  if (kind === 'official') label = t('Official')
  if (kind === 'community') label = t('Community')
  return <Badge variant='outline'>{label}</Badge>
}
