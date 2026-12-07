import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { DirectionProvider } from '@/context/direction-provider'
import { ThemeProvider } from '@/context/theme-provider'
import type { SystemStatus } from '@/features/auth/types'
import { api } from '@/lib/api'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { useAuthStore } from '@/stores/auth-store'

import { SignIn } from '..'

let client: QueryClient

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  useAuthStore.getState().auth.reset('idle')
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  client.clear()
})

async function renderSignIn(status: SystemStatus) {
  client.setQueryData(STATUS_QUERY_KEY, status)
  client.setQueryData(['notice'], { success: true, data: '' })
  const root = createRootRoute({ component: Outlet })
  const auth = createRoute({
    getParentRoute: () => root,
    id: '(auth)',
    component: Outlet,
  })
  const signIn = createRoute({
    getParentRoute: () => auth,
    path: '/sign-in',
    component: SignIn,
  })
  const router = createRouter({
    routeTree: root.addChildren([auth.addChildren([signIn])]),
    history: createMemoryHistory({ initialEntries: ['/sign-in'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <DirectionProvider>
          <RouterProvider router={router} />
        </DirectionProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
  return within(screen.getByRole('main', { name: 'Sign in' }))
}

it('switches accounts by keyboard while preserving the shared form and existing login methods', async () => {
  const user = userEvent.setup()
  const post = vi.spyOn(api, 'post')
  const page = await renderSignIn({
    password_login_enabled: true,
    oidc_enabled: true,
    oidc_display_name: 'Example Work',
  })

  const personal = page.getByRole('button', { name: 'Personal sign-in' })
  const enterprise = page.getByRole('button', { name: 'Enterprise sign-in' })
  const username = page.getByLabelText('Username or Email')
  await user.type(username, 'existing-user')
  expect(personal).toHaveAttribute('aria-pressed', 'true')
  expect(enterprise).toHaveAttribute('aria-pressed', 'false')

  await user.click(personal)
  expect(personal).toHaveAttribute('aria-pressed', 'true')
  await user.keyboard('{ArrowRight}[Space]')

  expect(enterprise).toHaveFocus()
  expect(enterprise).toHaveAttribute('aria-pressed', 'true')
  expect(personal).toHaveAttribute('aria-pressed', 'false')
  expect(page.getByLabelText('Username or Email')).toBe(username)
  expect(username).toHaveValue('existing-user')
  expect(
    page.getByRole('button', { name: 'Continue with Example Work' })
  ).toBeVisible()
  expect(post).not.toHaveBeenCalled()
})

it.each(['Personal sign-in', 'Enterprise sign-in'])(
  'uses the original password login request when %s is selected',
  async (selection) => {
    const user = userEvent.setup()
    const post = vi.spyOn(api, 'post').mockResolvedValue({
      data: { success: false, message: 'Login failed' },
    })
    const page = await renderSignIn({ password_login_enabled: true })

    await user.click(page.getByRole('button', { name: selection }))
    await user.type(page.getByLabelText('Username or Email'), 'existing-user')
    await user.type(page.getByLabelText('Password'), 'example-password')
    await user.click(page.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => expect(post).toHaveBeenCalledOnce())
    expect(post).toHaveBeenCalledWith(
      '/api/user/login?turnstile=',
      { username: 'existing-user', password: 'example-password' },
      { skipAuthRefresh: true }
    )
    expect(useAuthStore.getState().auth.user).toBeNull()
  }
)
