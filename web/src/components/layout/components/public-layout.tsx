import { cn } from '@/lib/utils'

import '@/styles/gateway-home.css'

import type { TopNavLink } from '../types'
import { PublicHeader, type PublicHeaderProps } from './public-header'

type PublicLayoutProps = {
  children: React.ReactNode
  appearance?: PublicHeaderProps['appearance']
  showMainContainer?: boolean
  navContent?: React.ReactNode
  headerProps?: Omit<PublicHeaderProps, 'appearance' | 'navContent'>
  navLinks?: TopNavLink[]
  showThemeSwitch?: boolean
  showAuthButtons?: boolean
  showNotifications?: boolean
  logo?: React.ReactNode
  siteName?: string
}

export function PublicLayout(props: PublicLayoutProps) {
  const branded = props.appearance === 'gateway'

  return (
    <div
      className={cn(
        'bg-background text-foreground relative min-h-svh overflow-x-clip',
        branded && 'gateway-home'
      )}
    >
      <PublicHeader
        appearance={props.appearance}
        navContent={props.navContent}
        navLinks={props.navLinks}
        showThemeSwitch={props.showThemeSwitch}
        showAuthButtons={props.showAuthButtons}
        showNotifications={props.showNotifications}
        logo={props.logo}
        siteName={props.siteName}
        {...props.headerProps}
      />

      {props.showMainContainer !== false ? (
        <main className={cn('container px-4 py-6', !branded && 'pt-20')}>
          {props.children}
        </main>
      ) : (
        props.children
      )}
    </div>
  )
}
