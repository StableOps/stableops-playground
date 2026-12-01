import { StableOps, type CreatePaymentLinkInput } from '@stableops/api-sdk'
import { describe, expect, it, vi } from 'vitest'

import { buildCheckoutSessionInput, buildPaymentLinkInput } from './checkout-session-input'

describe('buildPaymentLinkInput', () => {
  const base: CreatePaymentLinkInput & { amount: string; amountType: 'fixed' | 'custom' } = {
    title: 'Support StableOps',
    description: 'Sandbox payment link',
    amount: '1.00',
    amountType: 'fixed',
    amountMode: 'auto',
    acceptedAssets: [{ chain: 'base-sepolia', asset: 'USDC' }],
    successUrl: 'https://merchant.test/success',
    cancelUrl: 'https://merchant.test/cancel',
    walletConnectProjectId: ' wc_project_123 ',
    expiresInMinutes: 30,
    payerFields: ['name', 'email'],
  }

  it('builds a fixed amount link without custom amount fields', () => {
    expect(
      buildPaymentLinkInput({
        ...base,
        minAmount: '0.50',
        suggestedAmounts: ['2.00'],
      }),
    ).toStrictEqual({
      title: 'Support StableOps',
      description: 'Sandbox payment link',
      amount: '1.00',
      amountType: 'fixed',
      amountMode: 'auto',
      acceptedAssets: [{ chain: 'base-sepolia', asset: 'USDC' }],
      successUrl: 'https://merchant.test/success',
      cancelUrl: 'https://merchant.test/cancel',
      walletConnectProjectId: 'wc_project_123',
      expiresInMinutes: 30,
      payerFields: ['name', 'email'],
    })
  })

  it('builds a custom amount link with a minimum and three cleaned suggestions', () => {
    expect(
      buildPaymentLinkInput({
        ...base,
        amountType: 'custom',
        suggestedAmounts: [' 2.00 ', '', '3.00', '4.00'],
        walletConnectProjectId: '   ',
      }),
    ).toStrictEqual({
      title: 'Support StableOps',
      description: 'Sandbox payment link',
      minAmount: '1.00',
      amountType: 'custom',
      suggestedAmounts: ['2.00', '3.00', '4.00'],
      amountMode: 'auto',
      acceptedAssets: [{ chain: 'base-sepolia', asset: 'USDC' }],
      successUrl: 'https://merchant.test/success',
      cancelUrl: 'https://merchant.test/cancel',
      expiresInMinutes: 30,
      payerFields: ['name', 'email'],
    })
  })

  it('sends custom amount configuration in the payment link create request', async () => {
    let requestBody: Record<string, unknown> | undefined
    const fetchStub = vi.fn<typeof fetch>(async (_input, init) => {
      requestBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
      return new Response(
        JSON.stringify({
          id: 'pl_1',
          slug: 'slug_1',
          title: 'Support StableOps',
          description: 'Sandbox payment link',
          amount: null,
          amount_type: 'custom',
          min_amount: '1',
          suggested_amounts: ['1', '2', '3'],
          amount_mode: 'auto',
          settlement_asset: null,
          accepted_assets: [{ chain: 'base-sepolia', asset: 'USDC' }],
          success_url: null,
          cancel_url: null,
          walletconnect_project_id: null,
          expires_in_minutes: 30,
          payer_fields: [],
          status: 'active',
          checkout_count: 0,
          created_at: '2026-12-01T00:00:00.000Z',
          updated_at: '2026-12-01T00:00:00.000Z',
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      )
    })
    const stableops = new StableOps({
      apiKey: 'sk_sandbox_test',
      baseUrl: 'https://api.example.test',
      fetch: fetchStub,
    })

    await stableops.paymentLinks.create(
      buildPaymentLinkInput({
        ...base,
        amount: '1',
        amountType: 'custom',
        suggestedAmounts: ['1', '2', '3'],
        walletConnectProjectId: undefined,
        payerFields: [],
      }),
    )

    expect(requestBody).toMatchObject({
      amount_type: 'custom',
      min_amount: '1',
      suggested_amounts: ['1', '2', '3'],
      payer_fields: [],
    })
    expect(requestBody).not.toHaveProperty('amount')
  })
})

describe('buildCheckoutSessionInput', () => {
  const base = {
    merchantOrderId: 'checkout_demo_1',
    amount: '0.01',
    amountMode: 'auto' as const,
    acceptedAssets: [{ chain: 'base-sepolia' as const, asset: 'USDC' as const }],
    expiresAt: '2026-12-31T00:00:00.000Z',
    title: 'Starter',
    description: 'Sandbox checkout',
    successUrl: 'https://merchant.test/success',
    cancelUrl: 'https://merchant.test/cancel',
    metadata: { source: 'docs_checkout' },
  }

  it('includes walletConnectProjectId when provided', () => {
    expect(
      buildCheckoutSessionInput({
        ...base,
        walletConnectProjectId: 'wc_project_123',
      }),
    ).toMatchObject({
      walletConnectProjectId: 'wc_project_123',
    })
  })

  it('omits walletConnectProjectId when blank', () => {
    expect(
      buildCheckoutSessionInput({
        ...base,
        walletConnectProjectId: '   ',
      }),
    ).not.toHaveProperty('walletConnectProjectId')
  })
})
