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
import OfferDetailPage from './pages/OfferDetailPage.tsx'
import ClaimPage from './pages/ClaimPage.tsx'
import RedeemPage from './pages/RedeemPage.tsx'
import ConfirmationPage from './pages/ConfirmationPage.tsx'
import FallbackPage from './pages/FallbackPage.tsx'
import LoginPage from './pages/LoginPage.tsx'
import AdminLoginPage from './pages/AdminLoginPage.tsx'
import McomCallbackPage from './pages/McomCallbackPage.tsx'
import PricingPage from './pages/PricingPage.tsx'

// Dashboard Pages
import DashboardHome from './pages/dashboard/DashboardHome.tsx'
import PromotionsPage from './pages/dashboard/PromotionsPage.tsx'
import ProductsServicesPage from './pages/dashboard/ProductsServicesPage.tsx'
import ParticipationPage from './pages/dashboard/ParticipationPage.tsx'
import CampaignsPage from './pages/dashboard/CampaignsPage.tsx'
import AnalyticsPage from './pages/dashboard/AnalyticsPage.tsx'
import QrCodesPage from './pages/dashboard/QrCodesPage.tsx'
import SettingsPage from './pages/dashboard/SettingsPage.tsx'
import BillingPage from './pages/dashboard/BillingPage.tsx'

// Admin Pages
import AdminDashboard from './pages/admin/AdminDashboard.tsx'
import AdminGroupsPage from './pages/admin/AdminGroupsPage.tsx'
import AdminCampaignsPage from './pages/admin/AdminCampaignsPage.tsx'
import AdminBrandsPage from './pages/admin/AdminBrandsPage.tsx'
import AdminQrCodesPage from './pages/admin/AdminQrCodesPage.tsx'
import AdminAnalyticsPage from './pages/admin/AdminAnalyticsPage.tsx'
import BusinessesPage from './pages/admin/BusinessesPage.tsx'
import AdminBusinessDetailPage from './pages/admin/AdminBusinessDetailPage.tsx'
import ApprovalsPage from './pages/admin/ApprovalsPage.tsx'
import CampaignRequestsPage from './pages/admin/CampaignRequestsPage.tsx'
import AuditLogPage from './pages/admin/AuditLogPage.tsx'
import LocationManager from './pages/admin/LocationManager.tsx'
import RotatorManager from './pages/admin/RotatorManager.tsx'
import AdminOfferManager from './pages/admin/AdminOfferManager.tsx'
import MerchantControl from './pages/admin/MerchantControl.tsx'
import SeasonalCampaigns from './pages/admin/SeasonalCampaigns.tsx'
import IdentityControl from './pages/admin/IdentityControl.tsx'
import SystemHealth from './pages/admin/SystemHealth.tsx'
import AdApprovalPage from './pages/admin/AdApproval.tsx'
import PlanConfig from './pages/admin/PlanConfig.tsx'
import AdminPromoControl from './pages/admin/AdminPromoControl.tsx'
import AdminHomePageCMS from './pages/admin/AdminHomePageCMS.tsx'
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
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/auth/mcom/callback" element={<McomCallbackPage />} />

          {/* Rotator Storefront Routes (Dynamic) */}
          <Route path="/h/:slug" element={<StorefrontPage />} />
          <Route path="/g/:slug" element={<StorefrontPage />} />
          <Route path="/c/:slug" element={<StorefrontPage />} />
          <Route path="/b/:slug" element={<StorefrontPage />} />
          <Route path="/r/:locationId" element={<StorefrontPage />} />
          <Route path="/q/:publicCode" element={<QrResolverPage />} />
          <Route path="/offer/:promotionalItemId" element={<OfferDetailPage />} />

          {/* Engagement Routes */}
          <Route path="/claim/:offerId" element={<ClaimPage />} />
          <Route path="/redeem/:offerId" element={<RedeemPage />} />
          <Route path="/confirmed/:offerId" element={<ConfirmationPage />} />

          {/* Business Owner Dashboard Routes */}
          <Route path="/dashboard" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><DashboardHome /></ProtectedRoute>} />
          <Route path="/dashboard/products" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><ProductsServicesPage /></ProtectedRoute>} />
          <Route path="/dashboard/offers" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><PromotionsPage /></ProtectedRoute>} />
          <Route path="/dashboard/participation" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><ParticipationPage /></ProtectedRoute>} />
          <Route path="/dashboard/campaigns" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><CampaignsPage /></ProtectedRoute>} />
          <Route path="/dashboard/qr-codes" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><QrCodesPage /></ProtectedRoute>} />
          <Route path="/dashboard/analytics" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><AnalyticsPage /></ProtectedRoute>} />
          <Route path="/dashboard/settings" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><SettingsPage /></ProtectedRoute>} />
          <Route path="/dashboard/billing" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><BillingPage /></ProtectedRoute>} />
          <Route path="/dashboard/membership" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><BillingPage /></ProtectedRoute>} />

          {/* Admin Platform Routes */}
          <Route path="/admin" element={<ProtectedRoute roles={['ADMIN']}><AdminDashboard /></ProtectedRoute>} />
          <Route path="/admin/businesses" element={<ProtectedRoute roles={['ADMIN']}><BusinessesPage /></ProtectedRoute>} />
          <Route path="/admin/businesses/:id" element={<ProtectedRoute roles={['ADMIN']}><AdminBusinessDetailPage /></ProtectedRoute>} />
          <Route path="/admin/audit" element={<ProtectedRoute roles={['ADMIN']}><AuditLogPage /></ProtectedRoute>} />
          <Route path="/admin/approvals" element={<ProtectedRoute roles={['ADMIN']}><ApprovalsPage /></ProtectedRoute>} />
          <Route path="/admin/campaign-requests" element={<ProtectedRoute roles={['ADMIN']}><CampaignRequestsPage /></ProtectedRoute>} />
          <Route path="/admin/groups" element={<ProtectedRoute roles={['ADMIN']}><AdminGroupsPage /></ProtectedRoute>} />
          <Route path="/admin/campaigns" element={<ProtectedRoute roles={['ADMIN']}><AdminCampaignsPage /></ProtectedRoute>} />
          <Route path="/admin/brands" element={<ProtectedRoute roles={['ADMIN']}><AdminBrandsPage /></ProtectedRoute>} />
          <Route path="/admin/qr-codes" element={<ProtectedRoute roles={['ADMIN']}><AdminQrCodesPage /></ProtectedRoute>} />
          <Route path="/admin/analytics" element={<ProtectedRoute roles={['ADMIN']}><AdminAnalyticsPage /></ProtectedRoute>} />
          <Route path="/admin/rotators" element={<ProtectedRoute roles={['ADMIN']}><RotatorManager /></ProtectedRoute>} />
          <Route path="/admin/locations" element={<ProtectedRoute roles={['ADMIN']}><LocationManager /></ProtectedRoute>} />
          <Route path="/admin/offers" element={<ProtectedRoute roles={['ADMIN']}><AdminOfferManager /></ProtectedRoute>} />
          <Route path="/admin/merchants" element={<ProtectedRoute roles={['ADMIN']}><MerchantControl /></ProtectedRoute>} />
          <Route path="/admin/seasons" element={<ProtectedRoute roles={['ADMIN']}><SeasonalCampaigns /></ProtectedRoute>} />
          <Route path="/admin/identity" element={<ProtectedRoute roles={['ADMIN']}><IdentityControl /></ProtectedRoute>} />
          <Route path="/admin/health" element={<ProtectedRoute roles={['ADMIN']}><SystemHealth /></ProtectedRoute>} />
          <Route path="/admin/ad-approval" element={<ProtectedRoute roles={['ADMIN']}><AdApprovalPage /></ProtectedRoute>} />
          <Route path="/admin/plans" element={<ProtectedRoute roles={['ADMIN']}><PlanConfig /></ProtectedRoute>} />
          <Route path="/admin/promo" element={<ProtectedRoute roles={['ADMIN']}><AdminPromoControl /></ProtectedRoute>} />
          <Route path="/admin/home-cms" element={<ProtectedRoute roles={['ADMIN']}><AdminHomePageCMS /></ProtectedRoute>} />

          {/* Global Fallback Route */}
          <Route path="*" element={<FallbackPage />} />
        </Routes>

        {/* PWA Install Prompt — appears globally on all pages */}
        <PWAInstallPrompt />
      </MembershipProvider>
    </BrowserRouter>
  </StrictMode>,
)
