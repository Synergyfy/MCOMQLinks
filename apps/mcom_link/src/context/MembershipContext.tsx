import React, { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { api } from '../api/apiClient';
import { getActiveMembership, recoverPendingPurchase } from '../api/plans';
import type { Membership, PlanTierLevelName, PlanVariantConfiguration } from '../types';

export interface BusinessProfileState {
  name?: string;
  logoUrl?: string;
  ownerName?: string;
  plan?: string;
  subscriptionStatus?: string;
}

export interface MembershipContextType {
  membership: Membership | null;
  profile: BusinessProfileState;
  loading: boolean;
  /** True once the initial session's membership/profile lookup has settled. */
  ready: boolean;
  isActive: boolean;
  isExpired: boolean;
  daysRemaining: number;
  quotas: Record<string, number | undefined>;
  flags: Record<string, boolean | undefined>;
  tier: PlanTierLevelName | null;
  planName: string;
  effectivePlanName: string | null;
  effectiveStatus: string;
  isPlanless: boolean;
  refresh: () => Promise<void>;
}

const MembershipContext = createContext<MembershipContextType | null>(null);

export const MembershipProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [membership, setMembership] = useState<Membership | null>(null);
  const [profile, setProfile] = useState<BusinessProfileState>(() => ({
    plan: 'None',
    subscriptionStatus: 'pending',
  }));
  const [loading, setLoading] = useState<boolean>(() =>
    typeof localStorage !== 'undefined' && Boolean(localStorage.getItem('access_token')),
  );
  const [ready, setReady] = useState(false);

  const fetchAll = useCallback(async () => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      setMembership(null);
      setProfile({ plan: 'None', subscriptionStatus: 'pending' });
      setLoading(false);
      setReady(true);
      return;
    }

    // Show the loading state while the session is being (re)loaded so route
    // guards never mistake the initial "no plan" default for a planless user.
    setLoading(true);

    // Membership and business profile only apply to BUSINESS accounts. Admin
    // and admin roles must not call business-scoped endpoints.
    try {
      const stored = localStorage.getItem('user');
      const role = stored ? JSON.parse(stored).role : '';
      if (role && role !== 'BUSINESS') {
        setLoading(false);
        setReady(true);
        return;
      }
    } catch {
      // Fall through to the normal fetch when the session cannot be parsed.
    }

    try {
      // A redirect-based checkout may have completed while this tab was away.
      // Confirm it before reading the membership so the dashboard unlocks
      // immediately on return.
      await recoverPendingPurchase().catch(() => false);

      const [membershipData, profileData] = await Promise.all([
        getActiveMembership().catch(() => null),
        api.get<any>('/dashboard/settings').catch(() => null),
      ]);

      if (membershipData) {
        setMembership(membershipData);
      }

      if (profileData) {
        setProfile({
          name: profileData.name,
          logoUrl: profileData.logoUrl,
          ownerName: profileData.ownerName,
          plan: profileData.plan || (membershipData?.displayName ? membershipData.displayName : 'None'),
          subscriptionStatus: profileData.subscriptionStatus || (membershipData?.isActive ? 'active' : 'pending'),
        });

        if (profileData.subscriptionStatus === 'active' && profileData.plan && profileData.plan !== 'None') {
          try {
            const stored = localStorage.getItem('user');
            if (stored) {
              const parsed = JSON.parse(stored);
              if (!parsed.permissions?.canAccess_links) {
                parsed.permissions = { ...(parsed.permissions || {}), canAccess_links: true };
                localStorage.setItem('user', JSON.stringify(parsed));
              }
            }
          } catch {}
        }
      }
    } catch (err) {
      console.error('Failed to load membership/profile context:', err);
    } finally {
      setLoading(false);
      setReady(true);
    }
  }, []);

  useEffect(() => {
    fetchAll();

    const handleUpdate = () => {
      fetchAll();
    };

    window.addEventListener('profile-updated', handleUpdate);
    window.addEventListener('membership-updated', handleUpdate);

    return () => {
      window.removeEventListener('profile-updated', handleUpdate);
      window.removeEventListener('membership-updated', handleUpdate);
    };
  }, [fetchAll]);

  const now = new Date();
  const expiresAt = membership?.expiresAt ? new Date(membership.expiresAt) : null;
  
  const isExpired = Boolean(
    expiresAt && expiresAt.getTime() <= now.getTime()
  );

  const isActive = Boolean(
    membership &&
    membership.isActive &&
    !isExpired
  );

  const daysRemaining = expiresAt
    ? Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)))
    : 0;

  const configuration: PlanVariantConfiguration = membership?.configuration || {
    quotas: {},
    featureFlags: {},
  };

  const quotas = configuration.quotas || {};
  const flags = configuration.featureFlags || {};
  const tier = membership?.tier || null;
  const planName = membership?.planName || membership?.displayName || 'No Active Plan';

  const effectivePlanName = membership?.displayName || (profile.plan && profile.plan !== 'None' ? profile.plan : null);
  const effectiveStatus = isExpired ? 'expired' : isActive ? 'active' : profile.subscriptionStatus || 'pending';
  const isPlanless = (!isActive || isExpired) && (!profile.plan || profile.plan === 'None');

  return (
    <MembershipContext.Provider
      value={{
        membership,
        profile,
        loading,
        ready,
        isActive,
        isExpired,
        daysRemaining,
        quotas,
        flags,
        tier,
        planName,
        effectivePlanName,
        effectiveStatus,
        isPlanless,
        refresh: fetchAll,
      }}
    >
      {children}
    </MembershipContext.Provider>
  );
};

export function useMembership(): MembershipContextType {
  const ctx = useContext(MembershipContext);
  if (!ctx) {
    // Fallback if rendered outside provider
    return {
      membership: null,
      profile: {},
      loading: false,
      ready: true,
      isActive: true,
      isExpired: false,
      daysRemaining: 0,
      quotas: {},
      flags: {},
      tier: null,
      planName: 'Standard Plan',
      effectivePlanName: 'Standard Plan',
      effectiveStatus: 'active',
      isPlanless: false,
      refresh: async () => {},
    };
  }
  return ctx;
}
