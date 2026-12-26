import i18next from 'i18next'
import { useState, useCallback } from 'react'

import {
  isOfficialPayment,
  type OfficialCheckout,
} from '@/features/payments/api'
import { startOfficialCheckout } from '@/features/payments/official-checkout'
import { handleServerError } from '@/lib/handle-server-error'
import {
  closePaymentWindow,
  openPaymentWindow,
  showPaymentPage,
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
import { isStripePayment, isWaffoPayment, isWaffoPancakePayment } from '../lib'
import type {
  AmountRequest,
  AmountResponse,
  PaymentCheckoutType,
} from '../types'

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
    async (
      topupAmount: number,
      paymentType: string,
      checkoutType?: PaymentCheckoutType
    ) => {
      let paymentWindow: Window | null = null
      try {
        setProcessing(true)
        const amount = Math.floor(topupAmount)
        if (isOfficialPayment(paymentType)) {
          const checkout = await startOfficialCheckout(
            { amount, payment_method: paymentType },
            checkoutType
          )
          setOfficialCheckout(checkout)
          return true
        }

        paymentWindow = openPaymentWindow()
        if (isStripePayment(paymentType)) {
          const response = await requestStripePayment({
            amount,
            payment_method: 'stripe',
          })
          if (isApiSuccess(response) && response.data?.pay_link) {
            return showPaymentPage(paymentWindow, response.data.pay_link)
          }
          closePaymentWindow(paymentWindow)
          handleServerError(response, i18next.t('Payment request failed'))
          return false
        }

        const response = await requestPayment({
          amount,
          payment_method: paymentType,
        })
        if (isApiSuccess(response) && response.url && response.data) {
          return showPaymentPage(paymentWindow, response.url, response.data)
        }
        closePaymentWindow(paymentWindow)
        handleServerError(response, i18next.t('Payment request failed'))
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
