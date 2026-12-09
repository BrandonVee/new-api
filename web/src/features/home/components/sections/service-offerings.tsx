import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ChartNoAxesColumn,
  CreditCard,
  History,
  KeyRound,
  Mail,
  ShieldCheck,
  Ticket,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EXCLUDED_GROUPS } from '@/features/pricing/constants'
import { usePricingData } from '@/features/pricing/hooks/use-pricing-data'
import { getPublicPlans } from '@/features/subscriptions/api'
import { formatDuration } from '@/features/subscriptions/lib/format'
import { useStatus } from '@/hooks/use-status'
import { toIntlLocale } from '@/i18n/languages'
import { formatQuota } from '@/lib/format'
import { getModuleAccessFromStatus } from '@/lib/nav-modules'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

import '@/styles/gateway-offerings.css'

export function ServiceOfferings() {
  const { t, i18n } = useTranslation()
  const userId = useAuthStore((state) => state.auth.user?.id)
  const { status } = useStatus()
  const pricing = getModuleAccessFromStatus(status, 'pricing')
  const canViewPricing =
    !!status && pricing.enabled && (!pricing.requireAuth || !!userId)
  const { usableGroup, groupRatio, membershipEnabled } =
    usePricingData(canViewPricing)
  const groups = canViewPricing
    ? Object.keys(usableGroup).filter(
        (group) => !EXCLUDED_GROUPS.includes(group)
      )
    : []
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const planQuery = useQuery({
    queryKey: ['homepage-subscription-plans', userId],
    queryFn: async () =>
      requireServerSuccess(await getPublicPlans()).data ?? [],
    enabled: !!userId,
    staleTime: 300_000,
  })
  const enterpriseFeatures = [
    {
      title: t('API keys'),
      text: t('Create separate API keys for your applications.'),
      icon: KeyRound,
    },
    {
      title: t('Model Access'),
      text: t('Control which models each key can use.'),
      icon: ShieldCheck,
    },
    {
      title: t('Usage statistics'),
      text: t('Review request volume and usage by application.'),
      icon: ChartNoAxesColumn,
    },
  ]
  return (
    <>
      <section
        id='vip'
        className='gateway-section service-membership'
        aria-labelledby='membership-title'
      >
        <div className='gateway-container'>
          <header className='service-heading'>
            <p>{t('Membership benefits')}</p>
            <h2 id='membership-title'>
              {t('Model pricing and subscriptions')}
            </h2>
            <div>
              {t(
                'Compare model prices in the catalog and view available plans in your wallet.'
              )}
            </div>
          </header>
          {groups.length > 0 && (
            <div className='service-group-grid'>
              {groups.map((group) => {
                const details = usableGroup[group]
                const label =
                  typeof details === 'string' ? details : details?.desc
                const ratio = groupRatio[group]
                return (
                  <Link
                    key={group}
                    to='/pricing'
                    search={membershipEnabled ? {} : { group }}
                    className='service-group'
                  >
                    <span className='service-tag'>
                      {membershipEnabled
                        ? t('Membership level')
                        : t('Pricing groups')}
                    </span>
                    <strong>{label ? t(label) : group}</strong>
                    {Number.isFinite(ratio) && (
                      <span className='service-ratio'>
                        {ratio.toLocaleString(locale, {
                          maximumSignificantDigits: 15,
                        })}
                        ×
                      </span>
                    )}
                    <small>{t('View available models')}</small>
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      </section>
      <section
        id='membership'
        className='gateway-section service-plans'
        aria-labelledby='subscription-title'
      >
        <div className='gateway-container'>
          <header className='service-heading'>
            <p>{t('Membership guide')}</p>
            <h2 id='subscription-title'>{t('Subscription Plans')}</h2>
            <div>{t('Subscribe to a plan for model access')}</div>
          </header>
          {userId && planQuery.isLoading && (
            <LoadingState className='min-h-24' />
          )}
          {userId && planQuery.isError && (
            <ErrorState
              className='min-h-24'
              onRetry={() => {
                void planQuery.refetch()
              }}
            />
          )}
          {userId && planQuery.isSuccess && !planQuery.data?.length && (
            <EmptyState
              className='min-h-24'
              title={t('No subscription plans yet')}
            />
          )}
          {userId && !!planQuery.data?.length && (
            <ul className='service-plan-list'>
              {planQuery.data.map(({ plan }) => (
                <li key={plan.id}>
                  <Card className='service-member-panel'>
                    <h3>{plan.title}</h3>
                    {plan.subtitle && <p>{plan.subtitle}</p>}
                    <dl>
                      <div>
                        <dt>{t('Validity Period')}</dt>
                        <dd>{formatDuration(plan, t)}</dd>
                      </div>
                      <div>
                        <dt>{t('Total Quota')}</dt>
                        <dd>
                          {plan.total_amount > 0
                            ? formatQuota(plan.total_amount)
                            : t('Unlimited')}
                        </dd>
                      </div>
                    </dl>
                  </Card>
                </li>
              ))}
            </ul>
          )}
          <div className='service-plan-action'>
            <Button className='gateway-action' render={<Link to='/wallet' />}>
              {userId ? t('Wallet') : t('Sign in')}
            </Button>
          </div>
        </div>
      </section>
      <section
        id='enterprise'
        className='gateway-section service-enterprise'
        aria-labelledby='enterprise-title'
      >
        <div className='gateway-container'>
          <header className='service-heading'>
            <p>{t('Enterprise access')}</p>
            <h2 id='enterprise-title'>
              {t('Connect your team to model APIs')}
            </h2>
          </header>
          <div className='service-feature-grid'>
            {enterpriseFeatures.map(({ title, text, icon: Icon }) => (
              <Card key={title} className='service-benefit'>
                <Icon aria-hidden='true' className='service-symbol' />
                <h3>{title}</h3>
                <p>{text}</p>
              </Card>
            ))}
          </div>
          <div id='enterpriseJoin' className='service-enterprise-action'>
            <Button
              variant='outline'
              className='gateway-action'
              render={<a href='#cooperation' />}
            >
              {t('Enterprise inquiries')}
            </Button>
          </div>
        </div>
      </section>
      <section
        id='payment'
        className='gateway-section service-payments'
        aria-labelledby='payment-title'
      >
        <div className='gateway-container'>
          <header className='service-heading'>
            <p>{t('Payment methods')}</p>
            <h2 id='payment-title'>{t('Payments and top-ups')}</h2>
            <div>
              {t(
                'Open your wallet to see the payment methods available to your account.'
              )}
            </div>
          </header>
          <div className='service-feature-grid'>
            <Link className='service-wallet-link' to='/wallet'>
              <CreditCard aria-hidden='true' />
              {t('Top-up')}
            </Link>
            <Link className='service-wallet-link' to='/wallet'>
              <Ticket aria-hidden='true' />
              {t('Redemption Code')}
            </Link>
            <Link
              className='service-wallet-link'
              to='/wallet'
              search={{ show_history: true }}
            >
              <History aria-hidden='true' />
              {t('Billing History')}
            </Link>
          </div>
        </div>
      </section>
      <section
        id='cooperation'
        className='gateway-section service-cooperation'
        aria-labelledby='cooperation-title'
      >
        <div className='gateway-container'>
          <header className='service-heading'>
            <h2 id='cooperation-title'>{t('Enterprise inquiries')}</h2>
          </header>
          <Card className='service-contact'>
            <Mail aria-hidden='true' className='service-symbol' />
            <h3>{t('Contact our team')}</h3>
            <p>
              {t(
                'Tell us which models you need and your expected request volume.'
              )}
            </p>
            <Button
              className='gateway-action'
              render={<a href='mailto:kf@kaimingenergy.com' />}
            >
              kf@kaimingenergy.com
            </Button>
          </Card>
        </div>
      </section>
    </>
  )
}
