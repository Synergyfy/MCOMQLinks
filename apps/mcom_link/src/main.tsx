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
import SupportPage from './pages/dashboard/SupportPage.tsx'
import SettingsPage from './pages/dashboard/SettingsPage.tsx'
import BillingPage from './pages/dashboard/BillingPage.tsx'

// Agent Pages
import WorkspaceHome from './pages/agent/WorkspaceHome.tsx'
import WorkspaceBusinessesPage from './pages/agent/WorkspaceBusinessesPage.tsx'
import WorkspaceBusinessDetailPage from './pages/agent/WorkspaceBusinessDetailPage.tsx'
import WorkspaceTasksPage from './pages/agent/WorkspaceTasksPage.tsx'
import OnboardingPage from './pages/agent/OnboardingPage.tsx'
import AgentPerformancePage from './pages/agent/AgentPerformancePage.tsx'

// Admin Pages
import AdminDashboard from './pages/admin/AdminDashboard.tsx'
import BusinessesPage from './pages/admin/BusinessesPage.tsx'
import ApprovalsPage from './pages/admin/ApprovalsPage.tsx'
import CampaignRequestsPage from './pages/admin/CampaignRequestsPage.tsx'
import AssignmentsPage from './pages/admin/AssignmentsPage.tsx'
import TasksPage from './pages/admin/TasksPage.tsx'
import LocationManager from './pages/admin/LocationManager.tsx'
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
          <Route path="/r/:locationId" element={<StorefrontPage />} />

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
          <Route path="/dashboard/analytics" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><AnalyticsPage /></ProtectedRoute>} />
          <Route path="/dashboard/support" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><SupportPage /></ProtectedRoute>} />
          <Route path="/dashboard/settings" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><SettingsPage /></ProtectedRoute>} />
          <Route path="/dashboard/billing" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><BillingPage /></ProtectedRoute>} />
          <Route path="/dashboard/membership" element={<ProtectedRoute roles={['BUSINESS']} requireLinksAccess><BillingPage /></ProtectedRoute>} />

          {/* Agent / Account Manager Workspace Routes */}
          <Route path="/agent" element={<ProtectedRoute roles={['AGENT', 'ACCOUNT_MANAGER']}><WorkspaceHome /></ProtectedRoute>} />
          <Route path="/agent/businesses" element={<ProtectedRoute roles={['AGENT', 'ACCOUNT_MANAGER']}><WorkspaceBusinessesPage /></ProtectedRoute>} />
          <Route path="/agent/businesses/:id" element={<ProtectedRoute roles={['AGENT', 'ACCOUNT_MANAGER']}><WorkspaceBusinessDetailPage /></ProtectedRoute>} />
          <Route path="/agent/tasks" element={<ProtectedRoute roles={['AGENT', 'ACCOUNT_MANAGER']}><WorkspaceTasksPage /></ProtectedRoute>} />
          <Route path="/agent/onboard" element={<ProtectedRoute roles={['AGENT', 'ACCOUNT_MANAGER']}><OnboardingPage /></ProtectedRoute>} />
          <Route path="/agent/performance" element={<ProtectedRoute roles={['AGENT', 'ACCOUNT_MANAGER']}><AgentPerformancePage /></ProtectedRoute>} />

          {/* Admin Platform Routes */}
          <Route path="/admin" element={<ProtectedRoute roles={['ADMIN']}><AdminDashboard /></ProtectedRoute>} />
          <Route path="/admin/businesses" element={<ProtectedRoute roles={['ADMIN']}><BusinessesPage /></ProtectedRoute>} />
          <Route path="/admin/approvals" element={<ProtectedRoute roles={['ADMIN']}><ApprovalsPage /></ProtectedRoute>} />
          <Route path="/admin/campaign-requests" element={<ProtectedRoute roles={['ADMIN']}><CampaignRequestsPage /></ProtectedRoute>} />
          <Route path="/admin/assignments" element={<ProtectedRoute roles={['ADMIN']}><AssignmentsPage /></ProtectedRoute>} />
          <Route path="/admin/tasks" element={<ProtectedRoute roles={['ADMIN']}><TasksPage /></ProtectedRoute>} />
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
