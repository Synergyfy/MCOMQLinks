import { api } from './apiClient'
import type { Plan, PlanTierLevelName, PlanVariantConfiguration, Membership } from '../types'

export interface SchemaDescriptor {
    key: string
    label: string
    type: 'number' | 'boolean'
    unlimited?: boolean
    min?: number
    max?: number
    default?: number
    description?: string
}

export interface PlanSchema {
    quotas: SchemaDescriptor[]
    featureFlags: SchemaDescriptor[]
}

export interface VariantInput {
    tier: PlanTierLevelName
    price: number
    features?: string[]
    limitations?: string[]
    configuration?: PlanVariantConfiguration
    stripePriceId?: string
    paypalPlanId?: string
}

export interface PlanInput {
    name: string
    slug?: string
    description?: string
    tagline?: string
    bestFor?: string
    isFree?: boolean
    isActive?: boolean
    isDefault?: boolean
    type?: 'STANDARD' | 'TRIAL' | 'SEASONAL'
    trialDuration?: number
    seasonId?: string
    variants: VariantInput[]
    // Backward compatibility fields
    monthlyPrice?: number
    quarterlyPrice?: number
    annualPrice?: number
    features?: string[]
    limitations?: string[]
    configuration?: PlanVariantConfiguration
    stripeMonthlyPriceId?: string
    stripeQuarterlyPriceId?: string
    stripeAnnualPriceId?: string
    paypalMonthlyPlanId?: string
    paypalQuarterlyPlanId?: string
    paypalAnnualPlanId?: string
}

export async function getPlans(): Promise<Plan[]> {
    return api.get<Plan[]>('/admin/plans')
}

export async function getPublicPlans(): Promise<Plan[]> {
    return api.get<Plan[]>('/api/v1/plans')
}

export async function getPublicPlanSchema(): Promise<PlanSchema> {
    return api.get<PlanSchema>('/api/v1/plans/schema')
}

export async function getPlanSchema(): Promise<PlanSchema> {
    return api.get<PlanSchema>('/admin/plans/schema')
}

export async function getPlan(id: string): Promise<Plan> {
    return api.get<Plan>(`/admin/plans/${id}`)
}

export async function createPlan(input: PlanInput): Promise<Plan> {
    return api.post<Plan>('/admin/plans', input)
}

export async function updatePlan(id: string, input: Partial<PlanInput>): Promise<Plan> {
    return api.patch<Plan>(`/admin/plans/${id}`, input)
}

export async function repriceVariant(
    variantId: string,
    data: { amount: number; currency?: string; stripePriceId?: string; paypalPlanId?: string },
): Promise<any> {
    return api.post(`/admin/plans/variants/${variantId}/prices`, data)
}

export async function deletePlan(id: string): Promise<{ success: boolean }> {
    return api.delete<{ success: boolean }>(`/admin/plans/${id}`)
}

export async function getActiveMembership(): Promise<Membership | null> {
    try {
        return await api.get<Membership>('/api/v1/mcom/packages/purchase/membership')
    } catch {
        return null
    }
}

// ---------------------------------------------------------------------------
// Redirect-based checkout recovery
// ---------------------------------------------------------------------------
// Stripe 3-D Secure and PayPal leave the page. We remember which plan was being
// bought so the return trip can record the payment immediately, instead of
// showing a planless dashboard and asking the business to pay twice.

export const PENDING_PURCHASE_KEY = 'mcom_pending_purchase'

export interface PendingPurchase {
    planVariantId: string
    planId?: string
    provider: 'stripe' | 'paypal' | 'wallet' | 'mcom_wallet'
    billingCycle?: string
    createdAt: number
}

export function rememberPendingPurchase(
    purchase: Omit<PendingPurchase, 'createdAt'>,
): void {
    try {
        localStorage.setItem(
            PENDING_PURCHASE_KEY,
            JSON.stringify({ ...purchase, createdAt: Date.now() }),
        )
    } catch {
        // Storage can be unavailable in private mode; checkout still works.
    }
}

export function clearPendingPurchase(): void {
    try {
        localStorage.removeItem(PENDING_PURCHASE_KEY)
    } catch {}
}

/**
 * Checks the browser's return URL against a remembered checkout and confirms
 * the purchase with the backend. Safe to call on every app load: it does nothing
 * unless both a pending purchase and a successful-provider return are present.
 */
export async function recoverPendingPurchase(): Promise<boolean> {
    if (typeof window === 'undefined') return false

    let pending: PendingPurchase | null = null
    try {
        const raw = localStorage.getItem(PENDING_PURCHASE_KEY)
        pending = raw ? (JSON.parse(raw) as PendingPurchase) : null
    } catch {
        pending = null
    }
    if (!pending?.planVariantId) return false

    const params = new URLSearchParams(window.location.search)
    const provider = pending.provider
    let transactionId: string | undefined
    let paymentIntentId: string | undefined

    if (provider === 'paypal') {
        const returned =
            params.get('paypal') === 'success' ||
            Boolean(params.get('token')) ||
            Boolean(params.get('PayerID')) ||
            Boolean(params.get('payment_intent'))
        if (!returned) return false
        transactionId =
            params.get('token') ||
            params.get('payment_intent') ||
            `paypal_${Date.now()}`
    } else if (provider === 'stripe') {
        const status = params.get('redirect_status')
        const intent = params.get('payment_intent')
        if (!intent || (status && status !== 'succeeded')) return false
        paymentIntentId = intent
    } else {
        return false
    }

    try {
        await api.post('/api/v1/mcom/packages/purchase/confirm', {
            planVariantId: pending.planVariantId,
            externalPlanId: pending.planId,
            billingCycle: pending.billingCycle,
            provider,
            ...(transactionId ? { transactionId } : {}),
            ...(paymentIntentId ? { paymentIntentId } : {}),
        })
        try {
            const stored = localStorage.getItem('user')
            if (stored) {
                const user = JSON.parse(stored)
                user.permissions = {
                    ...(user.permissions || {}),
                    canAccess_links: true,
                }
                localStorage.setItem('user', JSON.stringify(user))
            }
        } catch {}
        clearPendingPurchase()

        // Remove provider noise from the URL so a refresh does not reconfirm.
        const url = new URL(window.location.href)
        for (const key of [
            'payment_intent',
            'payment_intent_client_secret',
            'redirect_status',
            'paypal',
            'token',
            'PayerID',
        ]) {
            url.searchParams.delete(key)
        }
        window.history.replaceState(
            {},
            '',
            `${url.pathname}${url.search}${url.hash}`,
        )
        return true
    } catch (error) {
        console.error('Failed to recover a pending plan purchase:', error)
        return false
    }
}