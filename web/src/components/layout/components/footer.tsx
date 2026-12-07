import { Link } from '@tanstack/react-router'
import { Fragment, type ReactNode, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { useStatus } from '@/hooks/use-status'
import { useSystemConfig } from '@/hooks/use-system-config'
import {
  DEFAULT_LOGO,
  DEFAULT_SYSTEM_NAME,
  resolveDocsLink,
} from '@/lib/constants'
import { cn } from '@/lib/utils'

interface FooterLink {
  text: string
  href: string
}

interface FooterColumnProps {
  title: string
  links: FooterLink[]
}

interface FooterProps {
  logo?: string
  name?: string
  columns?: FooterColumnProps[]
  copyright?: string
  description?: string
  contactContent?: ReactNode
  className?: string
}

function FooterLinkItem(props: { link: FooterLink }) {
  const { t } = useTranslation()
  const isExternal = props.link.href.startsWith('http')
  const label = t(props.link.text)

  if (isExternal || props.link.href.startsWith('#')) {
    return (
      <a
        href={props.link.href}
        target={isExternal ? '_blank' : undefined}
        rel={isExternal ? 'noopener noreferrer' : undefined}
        className='text-muted-foreground hover:text-foreground text-sm transition-colors duration-200'
      >
        {label}
      </a>
    )
  }

  return (
    <Link
      to={props.link.href}
      className='text-muted-foreground hover:text-foreground text-sm transition-colors duration-200'
    >
      {label}
    </Link>
  )
}

// Renders User Agreement / Privacy Policy links inline with the parent's
// copyright row when either is configured in System Settings → Site. Emits
// fragmented siblings so the parent flex container's gap controls spacing.
function LegalLinks(props: { leadingSeparator?: boolean }) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const items: { key: string; label: string; href: string }[] = []
  if (status?.user_agreement_enabled) {
    items.push({
      key: 'user-agreement',
      label: t('User Agreement'),
      href: '/user-agreement',
    })
  }
  if (status?.privacy_policy_enabled) {
    items.push({
      key: 'privacy-policy',
      label: t('Privacy Policy'),
      href: '/privacy-policy',
    })
  }
  if (items.length === 0) {
    return null
  }
  return (
    <>
      {items.map((item, index) => (
        <Fragment key={item.key}>
          {(props.leadingSeparator || index > 0) && (
            <span aria-hidden='true' className='text-muted-foreground/30'>
              ·
            </span>
          )}
          <Link
            to={item.href}
            className='hover:text-foreground transition-colors duration-200'
          >
            {item.label}
          </Link>
        </Fragment>
      ))}
    </>
  )
}

function UsageGuidelinesLink(props: { inline?: boolean }) {
  const { t } = useTranslation()
  return (
    <Link
      to='/usage-guidelines'
      className={cn(
        'text-muted-foreground/70 hover:text-foreground text-xs transition-colors',
        !props.inline && 'text-center sm:text-right'
      )}
    >
      {t('Usage Guidelines')}
    </Link>
  )
}

function ContactEmailLinks() {
  const { t } = useTranslation()
  const contacts = [
    { label: t('Customer service email'), email: 'kf@kaimingenergy.com' },
    { label: t('Complaint email'), email: 'complaint@kaimingenergy.com' },
  ]

  return (
    <div
      data-slot='contact-email-links'
      className='text-muted-foreground flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm sm:justify-start'
    >
      {contacts.map((contact) => (
        <a
          key={contact.email}
          href={`mailto:${contact.email}`}
          className='hover:text-foreground break-all transition-colors'
        >
          <span>{contact.label}:</span> {contact.email}
        </a>
      ))}
    </div>
  )
}

export function Footer(props: FooterProps) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const {
    systemName,
    logo: systemLogo,
    footerHtml,
    demoSiteEnabled,
  } = useSystemConfig()

  const displayLogo =
    systemLogo && systemLogo !== DEFAULT_LOGO
      ? systemLogo
      : (props.logo ?? DEFAULT_LOGO)
  const displayName = props.name || systemName || DEFAULT_SYSTEM_NAME
  const isDemoSiteMode = Boolean(demoSiteEnabled)
  const currentYear = new Date().getFullYear()
  const docsLink = resolveDocsLink(status?.docs_link)

  const linkedFooterHtml = useMemo(() => {
    if (!footerHtml) return ''

    // 保留后台页脚内容，为纯文本备案号补充链接，并统一已有备案链接。
    const document = new DOMParser().parseFromString(footerHtml, 'text/html')
    const registrationUrl = 'https://beian.miit.gov.cn/#/Integrated/index'
    const registrationPattern = /([\u4e00-\u9fff]ICP备\d+号(?:-\d+)?)/g
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT
    )
    const nodes: Text[] = []
    while (walker.nextNode()) nodes.push(walker.currentNode as Text)

    for (const node of nodes) {
      if (node.parentElement?.closest('script, style')) continue
      const parts = node.data.split(registrationPattern)
      if (parts.length === 1) continue

      const existingLink = node.parentElement?.closest('a')
      if (existingLink) {
        existingLink.href = registrationUrl
        existingLink.target = '_blank'
        existingLink.rel = 'noopener noreferrer'
        continue
      }

      const fragment = document.createDocumentFragment()
      parts.forEach((part, index) => {
        if (index % 2 === 0) {
          fragment.append(part)
          return
        }
        const link = document.createElement('a')
        link.href = registrationUrl
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        link.textContent = part
        fragment.append(link)
      })
      node.replaceWith(fragment)
    }
    return document.body.innerHTML
  }, [footerHtml])

  const fallbackColumns = useMemo<FooterColumnProps[]>(
    () => [
      {
        title: t('footer.columns.about.title'),
        links: [
          {
            text: t('Home'),
            href: '/',
          },
          {
            text: t('About'),
            href: '/about',
          },
          {
            text: t('Model Square'),
            href: '/pricing',
          },
        ],
      },
      {
        title: t('footer.columns.docs.title'),
        links: [
          {
            text: t('Docs'),
            href: docsLink,
          },
          {
            text: t('Console'),
            href: '/dashboard',
          },
          {
            text: t('Usage Guidelines'),
            href: '/usage-guidelines',
          },
        ],
      },
    ],
    [docsLink, t]
  )

  const displayColumns = props.columns ?? fallbackColumns

  if (footerHtml) {
    return (
      <footer
        className={cn(
          'border-border/40 relative z-10 border-t',
          props.className
        )}
      >
        <div className='mx-auto w-full max-w-6xl px-6 py-5'>
          <div className='bg-muted/20 border-border/50 flex flex-col items-center justify-between gap-4 rounded-2xl border px-4 py-4 backdrop-blur-sm sm:flex-row sm:px-5'>
            <div className='min-w-0 space-y-3'>
              <div
                className='custom-footer text-muted-foreground text-center text-sm sm:text-left'
                dangerouslySetInnerHTML={{ __html: linkedFooterHtml }}
              />
              <ContactEmailLinks />
            </div>
            <div className='border-border/60 text-muted-foreground/45 flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t pt-4 text-xs sm:w-auto sm:justify-end sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5'>
              <LegalLinks />
              <UsageGuidelinesLink inline />
            </div>
          </div>
        </div>
      </footer>
    )
  }

  return (
    <footer
      className={cn('border-border/40 relative z-10 border-t', props.className)}
    >
      <div className='mx-auto max-w-6xl px-6 py-12 md:py-16'>
        <div className='flex flex-col justify-between gap-10 md:flex-row md:gap-16'>
          {/* Brand column */}
          <div className='shrink-0'>
            <Link to='/' className='group flex items-center gap-2.5'>
              <img
                src={displayLogo}
                alt={displayName}
                className={cn(
                  'size-7 rounded-lg object-contain',
                  displayLogo === DEFAULT_LOGO && 'rounded-none'
                )}
              />
              <span className='text-sm font-semibold tracking-tight'>
                {displayName}
              </span>
            </Link>
            <p className='text-muted-foreground/60 mt-3 max-w-[200px] text-xs leading-relaxed'>
              {props.description ?? t('Powerful API Management Platform')}
            </p>
          </div>

          {/* Links columns */}
          {(props.columns || isDemoSiteMode) && (
            <div className='grid grid-cols-2 gap-8 md:gap-16'>
              {displayColumns.map((column) => (
                <div key={column.title}>
                  <p className='text-muted-foreground/50 mb-3 text-xs font-medium tracking-wider uppercase'>
                    {t(column.title)}
                  </p>
                  <ul className='space-y-2.5'>
                    {column.links.map((link) => (
                      <li key={`${link.text}:${link.href}`}>
                        <FooterLinkItem link={link} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          data-slot={props.contactContent ? 'footer-contact' : undefined}
          className={cn(
            'mt-8',
            props.contactContent &&
              'bg-muted/40 grid gap-6 rounded-2xl border p-6 md:grid-cols-2'
          )}
        >
          {props.contactContent && (
            <h2 className='text-lg font-semibold md:col-span-2'>
              {t('footer.columns.about.links.contact')}
            </h2>
          )}
          <ContactEmailLinks />
          {props.contactContent}
        </div>

        {/* Copyright + optional legal links inline on the left, usage guidelines
            link on the right; wraps on narrow screens. */}
        <div className='border-border/30 mt-12 flex flex-col items-center justify-between gap-x-3 gap-y-2 border-t pt-6 sm:flex-row'>
          <div className='text-muted-foreground/40 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs sm:justify-start'>
            <span>
              &copy; {currentYear} {displayName}.{' '}
              {props.copyright ?? t('footer.defaultCopyright')}
            </span>
            <LegalLinks leadingSeparator />
          </div>
          <UsageGuidelinesLink />
        </div>
      </div>
    </footer>
  )
}
