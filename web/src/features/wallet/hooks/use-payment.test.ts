import { act, renderHook } from '@testing-library/react'
import { toast } from 'sonner'
import { beforeEach, describe, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'

import { PAYMENT_TYPES } from '../constants'
import { requestPaymentAmount, usePayment } from './use-payment'

beforeEach(() => {
  vi.spyOn(window, 'open').mockReturnValue(null)
})

test.each(['wechat_official', 'alipay_official'])(
  'official %s confirmation uses the same cents quote as checkout',
  async (method) => {
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue({ data: { success: true, data: '2.68' } })
    expect(await requestPaymentAmount(1, method)).toBe(2.68)
    expect(post).toHaveBeenCalledWith('/api/user/official/amount', {
      amount: 1,
    })
  }
)

test('wallet Alipay redirect navigates the tab opened by the confirmation click', async () => {
  const replace = vi.fn()
  const paymentWindow = {
    closed: false,
    location: { replace },
    opener: window,
    document: document.implementation.createHTMLDocument(),
  } as unknown as Window
  const open = vi.mocked(window.open).mockReturnValue(paymentWindow)
  const checkoutUrl =
    'https://openapi.alipay.com/gateway.do?method=alipay.trade.page.pay&sign=test'
  const post = vi.spyOn(api, 'post').mockResolvedValue({
    data: {
      success: true,
      data: {
        trade_no: 'GWtestredirect',
        method: 'alipay_official',
        qr_code: '',
        checkout_type: 'redirect',
        pay_url: checkoutUrl,
        amount: '70.00',
        currency: 'CNY',
        expires_at: 9999999999,
      },
    },
  })
  const { result } = renderHook(usePayment)

  let success = false
  await act(async () => {
    success = await result.current.processPayment(10, 'alipay_official')
  })

  expect(success).toBe(true)
  expect(open).toHaveBeenCalledTimes(1)
  expect(open.mock.invocationCallOrder[0]).toBeLessThan(
    post.mock.invocationCallOrder[0]
  )
  expect(paymentWindow.opener).toBeNull()
  expect(replace).toHaveBeenCalledWith(checkoutUrl)
  expect(post).toHaveBeenCalledWith('/api/user/official/pay', {
    amount: 10,
    payment_method: 'alipay_official',
  })
})

test('a blocked payment tab offers the same Stripe order without a success notification', async () => {
  const url = 'https://checkout.stripe.com/pay/session'
  const post = vi.spyOn(api, 'post').mockResolvedValue({
    data: { message: 'success', data: { pay_link: url } },
  })
  const success = vi.spyOn(toast, 'success')
  const error = vi.spyOn(toast, 'error')
  const { result } = renderHook(usePayment)
  await act(async () => {
    await result.current.processPayment(10, 'stripe')
  })
  expect(success).not.toHaveBeenCalled()
  expect(error).toHaveBeenCalledWith(
    'Unable to open payment page',
    expect.objectContaining({
      action: expect.objectContaining({ label: 'Open in new tab' }),
    })
  )
  const replace = vi.fn()
  vi.mocked(window.open).mockReturnValue({
    document: document.implementation.createHTMLDocument(),
    location: { replace },
  } as unknown as Window)
  const action = error.mock.calls[0][1]?.action
  if (!action || typeof action !== 'object' || !('onClick' in action)) {
    throw new Error('Missing checkout action')
  }
  action.onClick({
    preventDefault: vi.fn(),
  } as unknown as React.MouseEvent<HTMLButtonElement>)
  expect(replace).toHaveBeenCalledWith(url)
  expect(post).toHaveBeenCalledTimes(1)
})

test('Epay submits the signed fields by POST in the reserved tab', async () => {
  const doc = document.implementation.createHTMLDocument()
  vi.mocked(window.open).mockReturnValue({ document: doc } as Window)
  const submit = vi
    .spyOn(HTMLFormElement.prototype, 'submit')
    .mockImplementation(() => {})
  vi.spyOn(api, 'post').mockResolvedValue({
    data: {
      message: 'success',
      url: 'https://pay.example/submit',
      data: { sign: 'a+b', out_trade_no: 'GW123' },
    },
  })
  const { result } = renderHook(usePayment)
  await act(async () => {
    expect(await result.current.processPayment(10, 'alipay')).toBe(true)
  })
  expect(window.open).toHaveBeenCalledTimes(1)
  expect(submit).toHaveBeenCalledOnce()
  const form = doc.forms[0]
  expect(form.action).toBe('https://pay.example/submit')
  expect(form.method).toBe('post')
  expect(new FormData(form).get('sign')).toBe('a+b')
  expect(new FormData(form).get('out_trade_no')).toBe('GW123')
})

test('an invalid redirect closes the reserved tab without navigating it', async () => {
  const tab = {
    document: document.implementation.createHTMLDocument(),
    location: { replace: vi.fn() },
    close: vi.fn(),
  }
  vi.mocked(window.open).mockReturnValue(tab as unknown as Window)
  vi.spyOn(api, 'post').mockResolvedValue({
    data: { message: 'success', data: { pay_link: 'javascript:void(0)' } },
  })
  const { result } = renderHook(usePayment)
  await act(async () => {
    expect(await result.current.processPayment(10, 'stripe')).toBe(false)
  })
  expect(tab.close).toHaveBeenCalledOnce()
  expect(tab.location.replace).not.toHaveBeenCalled()
})

test.each(['wechat_official', 'alipay_official'])(
  'wallet %s payment opens the shared official QR checkout',
  async (method) => {
    const checkout = {
      trade_no: 'GWtestorder',
      method,
      qr_code:
        method === 'wechat_official'
          ? 'weixin://wxpay/bizpayurl?pr=test'
          : 'https://qr.alipay.com/test',
      amount: '70.00',
      currency: 'CNY',
      expires_at: 9999999999,
    }
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue({ data: { success: true, data: checkout } })
    const { result } = renderHook(usePayment)
    let success = false
    await act(async () => {
      success = await result.current.processPayment(10, method, 'qr')
    })
    expect(success).toBe(true)
    expect(window.open).not.toHaveBeenCalled()
    expect(post).toHaveBeenCalledWith('/api/user/official/pay', {
      amount: 10,
      payment_method: method,
    })
    expect(result.current.officialCheckout).toEqual({
      ...checkout,
      checkout_type: 'qr',
    })
  }
)

describe('payment amount routing', () => {
  test('uses the dedicated Waffo amount calculator', async () => {
    const calls: string[] = []
    const amount = await requestPaymentAmount(120, PAYMENT_TYPES.WAFFO, {
      regular: async () => {
        calls.push('regular')
        return { success: true, data: '1' }
      },
      stripe: async () => {
        calls.push('stripe')
        return { success: true, data: '2' }
      },
      waffo: async (request) => {
        calls.push(`waffo:${request.amount}`)
        return { success: true, data: '18.75' }
      },
      waffoPancake: async () => {
        calls.push('pancake')
        return { success: true, data: '4' }
      },
    })

    expect(amount).toBe(18.75)
    expect(calls).toEqual(['waffo:120'])
  })
})
