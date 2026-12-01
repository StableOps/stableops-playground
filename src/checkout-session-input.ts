import type {
  AcceptedAssetInput,
  CreateCheckoutSessionInput,
  CreatePaymentLinkInput,
} from '@stableops/api-sdk'

export type BuildCheckoutSessionInputParams = {
  merchantOrderId: string
  amount: string
  amountMode: 'exact' | 'auto'
  acceptedAssets: AcceptedAssetInput[]
  expiresAt: string
  title?: string
  description?: string
  successUrl?: string
  cancelUrl?: string
  walletConnectProjectId?: string
  metadata?: Record<string, unknown>
}

export type BuildPaymentLinkInputParams = CreatePaymentLinkInput & {
  amount: string
  amountType: 'fixed' | 'custom'
}

export function buildPaymentLinkInput({
  amount,
  amountType,
  minAmount: _minAmount,
  suggestedAmounts,
  walletConnectProjectId,
  ...input
}: BuildPaymentLinkInputParams): CreatePaymentLinkInput {
  const trimmedWalletConnectProjectId = walletConnectProjectId?.trim()
  return {
    ...input,
    amountType,
    ...(amountType === 'custom'
      ? {
          minAmount: amount,
          suggestedAmounts: (suggestedAmounts ?? [])
            .map((value) => value.trim())
            .filter(Boolean)
            .slice(0, 3),
        }
      : { amount }),
    ...(trimmedWalletConnectProjectId
      ? { walletConnectProjectId: trimmedWalletConnectProjectId }
      : {}),
  }
}

export function buildCheckoutSessionInput({
  merchantOrderId,
  amount,
  amountMode,
  acceptedAssets,
  expiresAt,
  title,
  description,
  successUrl,
  cancelUrl,
  walletConnectProjectId,
  metadata,
}: BuildCheckoutSessionInputParams): CreateCheckoutSessionInput {
  const trimmedWalletConnectProjectId = walletConnectProjectId?.trim()
  return {
    merchantOrderId,
    amount,
    amountMode,
    acceptedAssets,
    expiresAt,
    title,
    description,
    successUrl,
    cancelUrl,
    ...(trimmedWalletConnectProjectId
      ? { walletConnectProjectId: trimmedWalletConnectProjectId }
      : {}),
    metadata,
  }
}
