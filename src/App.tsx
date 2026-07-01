import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/useAuthStore';

import { Suspense, lazy } from 'react';

const Auth = lazy(() => import('./pages/Auth'));
const RegisterMember = lazy(() => import('./pages/RegisterMember'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const MemberApproval = lazy(() => import('./pages/admin/MemberApproval'));
const SavingsManagement = lazy(() => import('./pages/admin/SavingsManagement'));
const AccountingReports = lazy(() => import('./pages/admin/AccountingReports'));
const PembagianShu = lazy(() => import('./pages/admin/PembagianShu'));
const PurchaseManagement = lazy(() => import('./pages/admin/PurchaseManagement'));
const MemberPortal = lazy(() => import('./pages/member/MemberPortal'));
const MySavings = lazy(() => import('./pages/member/MySavings'));
const ProductManagement = lazy(() => import('./pages/admin/ProductManagement'));
const StockOpname = lazy(() => import('./pages/admin/StockOpname'));
const InventoryAlerts = lazy(() => import('./pages/admin/InventoryAlerts'));
const Pos = lazy(() => import('./pages/kasir/Pos'));
const ReturPenjualan = lazy(() => import('./pages/kasir/ReturPenjualan'));
const Catalog = lazy(() => import('./pages/ecommerce/Catalog'));
const CartCheckout = lazy(() => import('./pages/ecommerce/CartCheckout'));
const MyOrders = lazy(() => import('./pages/ecommerce/MyOrders'));
const OrderManagement = lazy(() => import('./pages/admin/OrderManagement'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
import AppLayout from './layouts/AppLayout';
import RoleGuard from './components/RoleGuard';

function App() {
  const { session, role, memberId, isLoading, initialize } = useAuthStore();
  const needsOnboarding = session && !memberId && role === 'CALON';

  useEffect(() => {
    initialize();
  }, [initialize]);

  if (isLoading) {
    return (
      <div className="min-h-svh flex items-center justify-center bg-white">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Suspense fallback={
        <div className="min-h-svh flex items-center justify-center bg-white">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
        </div>
      }>
        <Routes>
          <Route 
            path="/login" 
            element={!session ? <Auth /> : <Navigate to="/dashboard" replace />} 
          />
        <Route 
          path="/onboarding" 
          element={needsOnboarding ? <RegisterMember /> : <Navigate to="/dashboard" replace />} 
        />
        
        <Route 
          path="/" 
          element={!session ? <LandingPage /> : <Navigate to="/dashboard" replace />}
        />

        <Route 
          path="/dashboard" 
          element={session ? (needsOnboarding ? <Navigate to="/onboarding" replace /> : <AppLayout />) : <Navigate to="/login" replace />}
        >
          <Route index element={<Dashboard />} />
          
          <Route element={<RoleGuard allowedRoles={['ADMIN']} />}>
            <Route path="admin/members" element={<MemberApproval />} />
            <Route path="admin/savings" element={<SavingsManagement />} />
            <Route path="admin/products" element={<ProductManagement />} />
            <Route path="admin/purchases" element={<PurchaseManagement />} />
            <Route path="admin/stock-opname" element={<StockOpname />} />
            <Route path="admin/inventory-alerts" element={<InventoryAlerts />} />
            <Route path="admin/orders" element={<OrderManagement />} />
            <Route path="admin/accounting" element={<AccountingReports />} />
            <Route path="admin/shu" element={<PembagianShu />} />
          </Route>

          <Route element={<RoleGuard allowedRoles={['KASIR', 'ADMIN']} />}>
            <Route path="kasir/pos" element={<Pos />} />
            <Route path="kasir/retur" element={<ReturPenjualan />} />
          </Route>

          <Route element={<RoleGuard allowedRoles={['MEMBER']} />}>
            <Route path="member/profile" element={<MemberPortal />} />
            <Route path="member/savings" element={<MySavings />} />
          </Route>

          {/* E-Commerce: accessible by all authenticated users */}
          <Route path="ecommerce/catalog" element={<Catalog />} />
          <Route path="ecommerce/checkout" element={<CartCheckout />} />
          <Route path="ecommerce/orders" element={<MyOrders />} />
        </Route>
      </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
