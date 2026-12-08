import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { MembershipProvider } from './context/MembershipContext'

// Global Styles
import './index.css'
import './styles/storefront.css'

// PWA Install Prompt
import PWAInstallPrompt from './components/PWAInstallPrompt.tsx'
import ProtectedRoute from './components/ProtectedRoute.tsx'

// Pages
import App from './App.tsx' // The homepage/marketing site
import StorefrontPage from './pages/StorefrontPage.tsx'
import QrResolverPage from './pages/QrResolverPage.tsx'
import CampaignDetailPage from './pages/CampaignDetailPage.tsx'
import IndependentCampaignPage from './pages/IndependentCampaignPage.tsx'
import FallbackPage from './pages/FallbackPage.tsx'
import LoginPage from './pages/LoginPage.tsx'
import AdminLoginPage from './pages/AdminLoginPage.tsx'
import McomCallbackPage from './pages/McomCallbackPage.tsx'
import PricingPage from './pages/PricingPage.tsx'
import PrivacyPage from './pages/PrivacyPage.tsx'

// Customer Pages
import CustomerLoginPage from './pages/customer/CustomerLoginPage.tsx'
import CustomerDashboardPage from './pages/customer/CustomerDashboardPage.tsx'
import CustomerDiscoverPage from './pages/customer/CustomerDiscoverPage.tsx'
import CustomerActivityPage from './pages/customer/CustomerActivityPage.tsx'
import CustomerFollowsPage from './pages/customer/CustomerFollowsPage.tsx'
import CustomerNotificationsPage from './pages/customer/CustomerNotificationsPage.tsx'
import CustomerPrivacyPage from './pages/customer/CustomerPrivacyPage.tsx'
import CustomerSettingsPage from './pages/customer/CustomerSettingsPage.tsx'

// Dashboard Pages
import DashboardHome from './pages/dashboard/DashboardHome.tsx'
import CampaignsPage from './pages/dashboard/CampaignsPage.tsx'
import CampaignFormPage from './pages/dashboard/CampaignFormPage.tsx'
import AnalyticsPage from './pages/dashboard/AnalyticsPage.tsx'
import SettingsPage from './pages/dashboard/SettingsPage.tsx'
import BillingPage from './pages/dashboard/BillingPage.tsx'
import BusinessNotificationsPage from './pages/dashboard/BusinessNotificationsPage.tsx'

// Admin Pages
import AdminDashboard from './pages/admin/AdminDashboard.tsx'
import AdminCampaignsPage from './pages/admin/AdminCampaignsPage.tsx'
import AdminCampaignFormPage from './pages/admin/AdminCampaignFormPage.tsx'
import AdminAnalyticsPage from './pages/admin/AdminAnalyticsPage.tsx'
import BusinessesPage from './pages/admin/BusinessesPage.tsx'
import AdminBusinessDetailPage from './pages/admin/AdminBusinessDetailPage.tsx'
import ApprovalsPage from './pages/admin/ApprovalsPage.tsx'
import RotatorManager from './pages/admin/RotatorManager.tsx'
import PlanConfig from './pages/admin/PlanConfig.tsx'
import AdminCustomersPage from './pages/admin/AdminCustomersPage.tsx'
import PromoPricingPage from './pages/PromoPricingPage.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <MembershipProvider>
        <Routes>
          {/* Marketing Homepage */}
          <Route path="/" element={<App />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/pricing/promo" element={<PromoPricingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/customer/login" element={<CustomerLoginPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/auth/mcom/callback" element={<McomCallbackPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />

          {/* Public storefront routes */}
          <Route path="/h/:slug" element={<StorefrontPage />} />
          <Route path="/i/:slug" element={<IndependentCampaignPage />} />
          <Route path="/campaign/:slug" element={<CampaignDetailPage />} />
          <Route path="/q/:publicCode" element={<QrResolverPage />} />

          {/* Customer Account Routes (optional; public browsing never requires auth) */}
          <Route path="/account" element={<ProtectedRoute roles={['CUSTOMER']} loginPath="/customer/login"><CustomerDashboardPage /></ProtectedRoute>} />
          <Route path="/account/discover" element={<ProtectedRoute roles={['CUSTOMER']} loginPath="/customer/login"><CustomerDiscoverPage /></ProtectedRoute>} />
          <Route path="/account/activity" element={<ProtectedRoute roles={['CUSTOMER']} loginPath="/customer/login"><CustomerActivityPage /></ProtectedRoute>} />
          <Route path="/account/businesses" element={<ProtectedRoute roles={['CUSTOMER']} loginPath="/customer/login"><CustomerFollowsPage kind="businesses" /></ProtectedRoute>} />
          <Route path="/account/groups" element={<ProtectedRoute roles={['CUSTOMER']} loginPath="/customer/login"><CustomerFollowsPage kind="groups" /></ProtectedRoute>} />
          <Route path="/account/notifications" element={<ProtectedRoute roles={['CUSTOMER']} loginPath="/customer/login"><CustomerNotificationsPage /></ProtectedRoute>} />
          <Route path="/account/privacy" element={<ProtectedRoute roles={['CUSTOMER']} loginPath="/customer/login"><CustomerPrivacyPage /></ProtectedRoute>} />
          <Route path="/account/settings" element={<ProtectedRoute roles={['CUSTOMER']} loginPath="/customer/login"><CustomerSettingsPage /></ProtectedRoute>} />

          {/* Business Owner Dashboard Routes */}
          <Route path="/dashboard" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><DashboardHome /></ProtectedRoute>} />
          <Route path="/dashboard/campaigns" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><CampaignsPage /></ProtectedRoute>} />
          <Route path="/dashboard/campaigns/new" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><CampaignFormPage /></ProtectedRoute>} />
          <Route path="/dashboard/campaigns/:id/edit" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><CampaignFormPage /></ProtectedRoute>} />
          <Route path="/dashboard/analytics" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><AnalyticsPage /></ProtectedRoute>} />
          <Route path="/dashboard/settings" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><SettingsPage /></ProtectedRoute>} />
          <Route path="/dashboard/billing" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><BillingPage /></ProtectedRoute>} />
          <Route path="/dashboard/notifications" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><BusinessNotificationsPage /></ProtectedRoute>} />
          <Route path="/dashboard/membership" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><BillingPage /></ProtectedRoute>} />

          {/* Admin Platform Routes */}
          <Route path="/admin" element={<ProtectedRoute roles={['ADMIN']}><AdminDashboard /></ProtectedRoute>} />
          <Route path="/admin/businesses" element={<ProtectedRoute roles={['ADMIN']}><BusinessesPage /></ProtectedRoute>} />
          <Route path="/admin/businesses/:id" element={<ProtectedRoute roles={['ADMIN']}><AdminBusinessDetailPage /></ProtectedRoute>} />
          <Route path="/admin/approvals" element={<ProtectedRoute roles={['ADMIN']}><ApprovalsPage /></ProtectedRoute>} />
          <Route path="/admin/campaigns" element={<ProtectedRoute roles={['ADMIN']}><AdminCampaignsPage /></ProtectedRoute>} />
          <Route path="/admin/campaigns/new" element={<ProtectedRoute roles={['ADMIN']}><AdminCampaignFormPage /></ProtectedRoute>} />
          <Route path="/admin/analytics" element={<ProtectedRoute roles={['ADMIN']}><AdminAnalyticsPage /></ProtectedRoute>} />
          <Route path="/admin/rotators" element={<ProtectedRoute roles={['ADMIN']}><RotatorManager /></ProtectedRoute>} />
          <Route path="/admin/plans" element={<ProtectedRoute roles={['ADMIN']}><PlanConfig /></ProtectedRoute>} />
          <Route path="/admin/customers" element={<ProtectedRoute roles={['ADMIN']}><AdminCustomersPage /></ProtectedRoute>} />

          {/* Global Fallback Route */}
          <Route path="*" element={<FallbackPage />} />
        </Routes>

        {/* PWA Install Prompt — appears globally on all pages */}
        <PWAInstallPrompt />
      </MembershipProvider>
    </BrowserRouter>
  </StrictMode>,
)
