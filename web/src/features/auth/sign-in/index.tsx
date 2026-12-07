import { Building03Icon, User02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Link, useSearch } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout/components/public-layout'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useStatus } from '@/hooks/use-status'
import { useSystemConfig } from '@/hooks/use-system-config'
import { DEFAULT_SYSTEM_NAME, KAIMING_ENERGY_BRAND_LOGO } from '@/lib/constants'

import '@/styles/gateway-home.css'
import '@/styles/kaiming-hero.css'

import { TermsFooter } from '../components/terms-footer'
import { UserAuthForm } from './components/user-auth-form'

const accountOptionClassName =
  'h-auto min-h-11 min-w-0 px-2 whitespace-normal aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm'

export function SignIn() {
  const { t } = useTranslation()
  const { redirect } = useSearch({ from: '/(auth)/sign-in' })
  const { status } = useStatus()
  const { systemName } = useSystemConfig()
  const [accountType, setAccountType] = useState(['personal'])
  const siteName =
    systemName === DEFAULT_SYSTEM_NAME ? t('Kaiming Energy') : systemName

  return (
    <div className='gateway-home'>
      <PublicLayout
        showMainContainer={false}
        showAuthButtons={false}
        showNotifications={false}
        siteName={siteName}
        headerProps={{
          className: 'gateway-home-header',
          fallbackLogo: KAIMING_ENERGY_BRAND_LOGO,
          siteSubtitle: t('AI model platform'),
          sectionLinks: [{ title: 'Home', href: '/' }],
        }}
      >
        <main
          aria-labelledby='sign-in-title'
          className='km-hero flex min-h-[calc(100svh-75px)] items-start justify-center px-4 py-10! sm:px-6 sm:py-16!'
        >
          <Card className='border-border relative w-full max-w-md gap-6 rounded-2xl border py-6 shadow-lg ring-0 sm:py-8'>
            <CardHeader className='px-5 sm:px-8'>
              <h1
                id='sign-in-title'
                className='text-foreground text-3xl leading-tight font-bold'
              >
                {t('Sign in')}
              </h1>
            </CardHeader>
            <CardContent className='space-y-6 px-5 sm:px-8'>
              <ToggleGroup
                aria-label={t('Account type')}
                value={accountType}
                onValueChange={(value) => {
                  if (value.length > 0) setAccountType(value)
                }}
                spacing={1}
                className='bg-muted grid w-full grid-cols-2 gap-1 p-1'
              >
                <ToggleGroupItem
                  value='personal'
                  className={accountOptionClassName}
                >
                  <HugeiconsIcon icon={User02Icon} aria-hidden='true' />
                  {t('Personal sign-in')}
                </ToggleGroupItem>
                <ToggleGroupItem
                  value='enterprise'
                  className={accountOptionClassName}
                >
                  <HugeiconsIcon icon={Building03Icon} aria-hidden='true' />
                  {t('Enterprise sign-in')}
                </ToggleGroupItem>
              </ToggleGroup>

              <UserAuthForm
                redirectTo={redirect}
                className='[&_[data-slot=input]]:min-h-11 [&_button[type=submit]]:min-h-11'
              />

              {!status?.self_use_mode_enabled &&
                status?.register_enabled !== false && (
                  <p className='text-muted-foreground text-center text-sm'>
                    {t("Don't have an account?")}{' '}
                    <Link
                      to='/sign-up'
                      className='text-primary font-semibold underline-offset-4 hover:underline'
                    >
                      {t('Sign up')}
                    </Link>
                  </p>
                )}

              <TermsFooter variant='sign-in' status={status} />
            </CardContent>
          </Card>
        </main>
      </PublicLayout>
    </div>
  )
}
