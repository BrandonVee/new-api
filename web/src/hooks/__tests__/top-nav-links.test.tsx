import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'

import { useAuthStore } from '@/stores/auth-store'

import { useTopNavLinks } from '../use-top-nav-links'

let client: QueryClient

afterEach(() => {
  cleanup()
  client?.clear()
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  localStorage.clear()
})

test.each([
  { configured: undefined, href: undefined },
  { configured: '', href: undefined },
  { configured: '/', href: undefined },
  { configured: 'https://docs.newapi.pro', href: undefined },
  { configured: 'https://docs.newapi.pro/getting-started/', href: undefined },
  { configured: 'https://docs.newapi.ai/', href: undefined },
  { configured: '/help', href: '/help', external: false },
  {
    configured: 'https://help.gateway.example',
    href: 'https://help.gateway.example',
    external: true,
  },
])(
  'exposes a documentation destination only when $configured resolves to a URL',
  (fixture) => {
    localStorage.clear()
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(['status'], { docs_link: fixture.configured })

    const result = renderHook(useTopNavLinks, {
      wrapper: (props: { children: ReactNode }) => (
        <QueryClientProvider client={client}>
          {props.children}
        </QueryClientProvider>
      ),
    })

    const docs = result.result.current.find((link) => link.title === 'Docs')
    if (!fixture.href) {
      expect(docs).toBeUndefined()
      return
    }

    expect(docs).toMatchObject({
      href: fixture.href,
      external: 'external' in fixture && fixture.external,
      reloadDocument: true,
    })
  }
)
