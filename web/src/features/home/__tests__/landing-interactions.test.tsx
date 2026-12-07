import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from 'i18next'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DirectionProvider } from '@/context/direction-provider'
import { ThemeProvider } from '@/context/theme-provider'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { Home } from '..'
import { HomeFAQ } from '../components/sections/faq'
import { HowItWorks } from '../components/sections/how-it-works'
import { ModelShowcase } from '../components/sections/model-showcase'

async function renderLandingSection(children: ReactNode) {
  const root = createRootRoute({ component: () => children })
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()
  return render(<RouterProvider router={router} />)
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

afterEach(async () => {
  await i18n.changeLanguage('en')
})

describe('home model discovery', () => {
  let client: QueryClient

  beforeEach(() => {
    client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    })
    useAuthStore.setState(useAuthStore.getInitialState(), true)
  })

  afterEach(() => {
    client.clear()
    vi.restoreAllMocks()
    useAuthStore.setState(useAuthStore.getInitialState(), true)
  })

  it('searches the models enabled on this site and restores them when the query is cleared', async () => {
    const user = userEvent.setup()
    client.setQueryData(['status'], {})
    client.setQueryData(['pricing'], {
      success: true,
      data: ['chat-model', 'image-model'].map((name, index) => ({
        id: index + 1,
        model_name: name,
        enable_groups: ['default'],
        quota_type: 0,
        model_ratio: 1,
        completion_ratio: 1,
      })),
      vendors: [],
    })
    vi.spyOn(api, 'get').mockResolvedValue({
      data: { success: true, data: { models: [] } },
    })
    await renderLandingSection(
      <QueryClientProvider client={client}>
        <ModelShowcase />
      </QueryClientProvider>
    )

    expect(screen.getByRole('heading', { name: 'chat-model' })).toBeVisible()
    await user.type(
      screen.getByRole('textbox', { name: 'Search models' }),
      'image'
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'chat-model' })
      ).not.toBeInTheDocument()
    )
    expect(screen.getByRole('heading', { name: 'image-model' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(
      await screen.findByRole('heading', { name: 'chat-model' })
    ).toBeVisible()
  })

  it.each([
    { enabled: false, requireAuth: false, message: 'Unavailable' },
    {
      enabled: true,
      requireAuth: true,
      message: 'Please sign in to view Model Square.',
    },
  ])(
    'shows the catalog access state without requesting models when enabled=$enabled and requireAuth=$requireAuth',
    async (access) => {
      client.setQueryData(['status'], { HeaderNavModules: { pricing: access } })
      const apiGet = vi.spyOn(api, 'get')
      await renderLandingSection(
        <QueryClientProvider client={client}>
          <ModelShowcase />
        </QueryClientProvider>
      )

      expect(
        screen.getByRole('region', { name: 'Find the right AI model' })
      ).toBeVisible()
      await waitFor(() =>
        expect(screen.getByText(access.message)).toBeVisible()
      )
      expect(
        screen.queryByRole('textbox', { name: 'Search models' })
      ).not.toBeInTheDocument()
      expect(apiGet.mock.calls.map(([path]) => path)).not.toContain(
        '/api/pricing'
      )
    }
  )
})

describe('home integration guide', () => {
  it('copies the normalized site endpoint and a complete SDK example with placeholder credentials', async () => {
    const user = userEvent.setup()
    await renderLandingSection(
      <HowItWorks baseUrl='https://gateway.example.test///' />
    )
    const example = screen.getByLabelText('Python integration example')

    await user.click(screen.getByRole('button', { name: 'Copy base URL' }))

    expect(await navigator.clipboard.readText()).toBe(
      'https://gateway.example.test/v1'
    )
    expect(screen.getByRole('button', { name: 'Copied' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Copy code' }))

    expect(await navigator.clipboard.readText()).toBe(example.textContent)
    expect(example).toHaveTextContent(
      'base_url="https://gateway.example.test/v1"'
    )
    expect(example).toHaveTextContent('api_key="YOUR_API_KEY"')
    expect(example).toHaveTextContent('model="YOUR_MODEL_NAME"')
    expect(example).toHaveTextContent(
      'print(response.choices[0].message.content)'
    )
  })

  it.each([
    { isAuthenticated: false, destination: '/sign-in' },
    { isAuthenticated: true, destination: '/keys' },
  ])(
    'sends the API key action to $destination for the current session state',
    async (fixture) => {
      await renderLandingSection(
        <HowItWorks
          baseUrl='https://gateway.example.test'
          isAuthenticated={fixture.isAuthenticated}
        />
      )
      expect(
        screen.getByRole('button', { name: 'Get your API key' })
      ).toHaveAttribute('href', fixture.destination)
    }
  )
})

describe('home frequently asked questions', () => {
  it('opens a question with the keyboard and exposes the expanded state and answer', async () => {
    const user = userEvent.setup()
    await renderLandingSection(<HomeFAQ />)
    const first = screen.getByRole('button', {
      name: 'Can I keep using the OpenAI SDK?',
    })
    expect(first).toHaveAttribute('aria-expanded', 'true')
    const streaming = screen.getByRole('button', {
      name: 'Are streaming responses supported?',
    })
    expect(streaming).toHaveAttribute('aria-expanded', 'false')
    streaming.focus()

    await user.keyboard('{Enter}')

    expect(streaming).toHaveAttribute('aria-expanded', 'true')
    expect(
      screen.getByText(
        'Streaming is available for supported models and API routes. Enable streaming in your SDK request to receive the response as it is generated.'
      )
    ).toBeVisible()

    await user.keyboard('{Enter}')

    await waitFor(() =>
      expect(streaming).toHaveAttribute('aria-expanded', 'false')
    )
    expect(streaming).toHaveFocus()
  })
})

describe('home mobile navigation', () => {
  it('exposes the shared Model Square page link on desktop and in the opened mobile menu', async () => {
    const user = userEvent.setup()
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    })
    client.setQueryData(['status'], {
      HeaderNavModules: { pricing: { enabled: true, requireAuth: false } },
    })
    client.setQueryData(['notice'], { success: true, data: '' })
    const get = vi.spyOn(api, 'get').mockResolvedValue({
      data: { success: true, data: '' },
    })
    const view = await renderLandingSection(
      <QueryClientProvider client={client}>
        <DirectionProvider>
          <ThemeProvider>
            <Home />
          </ThemeProvider>
        </DirectionProvider>
      </QueryClientProvider>
    )
    await screen.findByRole('heading', { level: 1 })
    const toggle = screen.getByRole('button', {
      name: 'Toggle navigation menu',
    })
    const publicNavigation = toggle.closest('nav')
    if (!publicNavigation) {
      throw new Error('The menu toggle must be in the navigation')
    }
    expect(
      within(publicNavigation).getByRole('link', { name: 'Model Square' })
    ).toHaveAttribute('href', '/pricing')
    const menu = document.querySelector(
      `#${toggle.getAttribute('aria-controls')}`
    )
    if (!(menu instanceof HTMLElement)) {
      throw new Error('The navigation toggle must control its menu')
    }
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(menu).toHaveAttribute('inert')
    expect(
      within(menu).queryByRole('link', { name: 'Model Square' })
    ).not.toBeInTheDocument()

    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(menu).not.toHaveAttribute('inert')
    expect(
      within(menu).getByRole('link', { name: 'Model Square' })
    ).toHaveAttribute('href', '/pricing')

    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(menu).toHaveAttribute('aria-hidden', 'true')
    expect(menu).toHaveAttribute('inert')
    view.unmount()
    client.clear()
    get.mockRestore()
  })
})

describe('home branding', () => {
  beforeEach(() => {
    localStorage.clear()
    useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
    localStorage.clear()
  })

  it.each([
    { configuredLogo: '', expectedLogo: '/kaiming-energy/logo-seal.png' },
    {
      configuredLogo: 'https://cdn.example.com/site-brand.svg',
      expectedLogo: 'https://cdn.example.com/site-brand.svg',
    },
  ])(
    'shows the configured site logo $expectedLogo on the homepage and follows later changes',
    async ({ configuredLogo, expectedLogo }) => {
      const client = new QueryClient({
        defaultOptions: {
          queries: { retry: false, staleTime: Infinity, gcTime: 0 },
        },
      })
      client.setQueryData(['status'], {
        system_name: 'Example Site',
        logo: configuredLogo,
      })
      client.setQueryData(['notice'], { success: true, data: '' })
      useSystemConfigStore
        .getState()
        .setConfig({ systemName: 'Example Site', logo: configuredLogo })
      useSystemConfigStore.getState().setLoading(false)
      useSystemConfigStore
        .getState()
        .setLoadedLogoUrl(configuredLogo || '/kaiming-energy-mark.svg')
      vi.spyOn(api, 'get').mockResolvedValue({
        data: { success: true, data: '' },
      })
      const view = await renderLandingSection(
        <QueryClientProvider client={client}>
          <DirectionProvider>
            <ThemeProvider>
              <Home />
            </ThemeProvider>
          </DirectionProvider>
        </QueryClientProvider>
      )
      await screen.findByRole('heading', { level: 1 })
      const brand = within(screen.getByRole('link', { name: 'Example Site' }))
      expect(brand.getByRole('img', { name: 'logo' })).toHaveAttribute(
        'src',
        expectedLogo
      )
      expect(brand.getByText('Example Site')).toBeVisible()
      act(() =>
        useSystemConfigStore
          .getState()
          .setConfig({ logo: 'https://cdn.example.com/replacement.svg' })
      )
      expect(brand.getByRole('img', { name: 'logo' })).toHaveAttribute(
        'src',
        'https://cdn.example.com/replacement.svg'
      )
      act(() => useSystemConfigStore.getState().setConfig({ logo: '' }))
      expect(brand.getByRole('img', { name: 'logo' })).toHaveAttribute(
        'src',
        '/kaiming-energy/logo-seal.png'
      )
      view.unmount()
      client.clear()
    }
  )
})
