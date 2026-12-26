import i18next from 'i18next'
import { useState, useCallback } from 'react'
import { toast } from 'sonner'

import {
  createOfficialCheckout,
  isOfficialPayment,
  type OfficialCheckout,
} from '@/features/payments/api'
import { handleServerError } from '@/lib/handle-server-error'
import {
  closePaymentWindow,
  navigatePaymentWindow,
  openPaymentWindow,
} from '@/lib/payment-window'

import {
  calculateAmount,
  calculateOfficialAmount,
  calculateStripeAmount,
  calculateWaffoAmount,
  calculateWaffoPancakeAmount,
  requestPayment,
  requestStripePayment,
  isApiSuccess,
} from '../api'
import {
  isStripePayment,
  isWaffoPayment,
  isWaffoPancakePayment,
  submitPaymentForm,
} from '../lib'
import type { AmountRequest, AmountResponse } from '../types'

// ============================================================================
// Payment Hook
// ============================================================================

type AmountCalculator = (request: AmountRequest) => Promise<AmountResponse>

export interface PaymentAmountCalculators {
  regular: AmountCalculator
  official?: AmountCalculator
  stripe: AmountCalculator
  waffo: AmountCalculator
  waffoPancake: AmountCalculator
}

const defaultPaymentAmountCalculators: PaymentAmountCalculators = {
  regular: calculateAmount,
  official: calculateOfficialAmount,
  stripe: calculateStripeAmount,
  waffo: calculateWaffoAmount,
  waffoPancake: calculateWaffoPancakeAmount,
}

export async function requestPaymentAmount(
  topupAmount: number,
  paymentType: string,
  calculators: PaymentAmountCalculators = defaultPaymentAmountCalculators
): Promise<number> {
  let calculator = calculators.regular
  if (isOfficialPayment(paymentType)) {
    calculator = calculators.official ?? calculators.regular
  } else if (isStripePayment(paymentType)) {
    calculator = calculators.stripe
  } else if (isWaffoPayment(paymentType)) {
    calculator = calculators.waffo
  } else if (isWaffoPancakePayment(paymentType)) {
    calculator = calculators.waffoPancake
  }

  const response = await calculator({ amount: topupAmount })
  if (!isApiSuccess(response) || !response.data) {
    return 0
  }

  return Number.parseFloat(response.data)
}

export function usePayment() {
  const [amount, setAmount] = useState<number>(0)
  const [calculating, setCalculating] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [officialCheckout, setOfficialCheckout] =
    useState<OfficialCheckout | null>(null)

  // Calculate payment amount
  const calculatePaymentAmount = useCallback(
    async (topupAmount: number, paymentType: string) => {
      try {
        setCalculating(true)
        const calculatedAmount = await requestPaymentAmount(
          topupAmount,
          paymentType
        )
        setAmount(calculatedAmount)
        return calculatedAmount
      } catch {
        setAmount(0)
        return 0
      } finally {
        setCalculating(false)
      }
    },
    []
  )

  // Process payment
  const processPayment = useCallback(
    async (topupAmount: number, paymentType: string) => {
      const paymentWindow =
        isOfficialPayment(paymentType) && paymentType !== 'alipay_official'
          ? null
          : openPaymentWindow()

      try {
        setProcessing(true)

        if (isOfficialPayment(paymentType)) {
          const checkout = await createOfficialCheckout({
            amount: Math.floor(topupAmount),
            payment_method: paymentType,
          })
          if (
            checkout.checkout_type === 'redirect' &&
            checkout.pay_url &&
            !navigatePaymentWindow(paymentWindow, checkout.pay_url)
          ) {
            toast.error(i18next.t('Unable to open payment page'))
          }
          if (checkout.checkout_type !== 'redirect') {
            closePaymentWindow(paymentWindow)
          }
          setOfficialCheckout(checkout)
          return true
        }

        const isStripe = isStripePayment(paymentType)
        const amount = Math.floor(topupAmount)

        const response = isStripe
          ? await requestStripePayment({
              amount,
              payment_method: 'stripe',
            })
          : await requestPayment({
              amount,
              payment_method: paymentType,
            })

        if (!isApiSuccess(response)) {
          closePaymentWindow(paymentWindow)
          handleServerError(response, i18next.t('Payment request failed'))
          return false
        }

        // Handle Stripe payment
        const payLink = response.data?.pay_link
        if (isStripe && typeof payLink === 'string' && payLink) {
          if (!navigatePaymentWindow(paymentWindow, payLink)) {
            toast.error(i18next.t('Unable to open payment page'))
          }
          toast.success(i18next.t('Redirecting to payment page...'))
          return true
        }

        // Handle non-Stripe payment
        if (!isStripe && response.data) {
          const url = (response as unknown as { url?: string }).url
          if (url) {
            submitPaymentForm(url, response.data, paymentWindow)
            toast.success(i18next.t('Redirecting to payment page...'))
            return true
          }
        }

        closePaymentWindow(paymentWindow)
        return false
      } catch (error) {
        closePaymentWindow(paymentWindow)
        handleServerError(error, i18next.t('Payment request failed'))
        return false
      } finally {
        setProcessing(false)
      }
    },
    []
  )

  return {
    amount,
    calculating,
    processing,
    calculatePaymentAmount,
    processPayment,
    setAmount,
    officialCheckout,
    setOfficialCheckout,
  }
}
