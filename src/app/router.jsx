import { useEffect } from "react";
import { Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext.jsx";
import { PublicLayout, StaffLayout } from "../components/layout/Layout.jsx";
import { Loading } from "../components/ui/Common.jsx";
import Home from "../pages/public/Home.jsx";
import Services from "../pages/public/Services.jsx";
import Catalog from "../pages/public/Catalog.jsx";
import AuthPage from "../pages/public/AuthPages.jsx";
import CartPage from "../pages/public/CartPages.jsx";
import Tracking from "../pages/public/Tracking.jsx";
import { AccessDenied, NotFound } from "../pages/public/UtilityPages.jsx";
import RequestOrder from "../pages/customer/RequestOrder.jsx";
import MyOrders from "../pages/customer/MyOrders.jsx";
import OrderDetails from "../pages/customer/OrderDetails.jsx";
import Dashboard from "../pages/staff/Dashboard.jsx";
import Customers from "../pages/staff/Customers.jsx";
import Fittings from "../pages/staff/Fittings.jsx";
import DesignManagement from "../pages/staff/DesignManagement.jsx";
import Inventory from "../pages/staff/Inventory.jsx";
import Reports from "../pages/staff/Reports.jsx";
import StaffManagement from "../pages/staff/StaffManagement.jsx";
import MyAccount from "../pages/MyAccount.jsx";
function Guard({ roles }) {
  const { account, ready } = useAuth(),
    location = useLocation();
  if (!ready) return <Loading />;
  if (!account)
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (!roles.includes(account.role))
    return <Navigate to="/access-denied" replace />;
  return <Outlet />;
}
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}
export default function AppRoutes() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="services" element={<Services />} />
          <Route path="designs" element={<Catalog kind="designs" />} />
          <Route path="fabrics" element={<Catalog kind="fabrics" />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="checkout" element={<CartPage checkout />} />
          <Route path="request-order" element={<RequestOrder />} />
          <Route path="track" element={<Tracking />} />
          <Route path="track/:token" element={<Tracking />} />
          <Route path="login" element={<AuthPage />} />
          <Route path="register" element={<AuthPage register />} />
          <Route path="access-denied" element={<AccessDenied />} />
          <Route element={<Guard roles={["customer"]} />}>
            <Route path="account" element={<MyAccount />} />
            <Route path="my-orders" element={<MyOrders />} />
            <Route path="my-orders/:orderId" element={<OrderDetails />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route element={<Guard roles={["helper", "senior"]} />}>
          <Route path="staff" element={<StaffLayout />}>
            <Route path="account" element={<MyAccount />} />
            <Route index element={<Dashboard />} />
            <Route path="orders" element={<MyOrders staff />} />
            <Route path="orders/new" element={<RequestOrder staff />} />
            <Route path="orders/:orderId" element={<OrderDetails staff />} />
            <Route path="customers" element={<Customers />} />
            <Route path="customers/:customerId" element={<Customers />} />
            <Route path="fittings" element={<Fittings />} />
            <Route element={<Guard roles={["senior"]} />}>
              <Route path="designs" element={<DesignManagement />} />
              <Route path="inventory" element={<Inventory />} />
              <Route path="inventory/:fabricId" element={<Inventory />} />
              <Route path="reports" element={<Reports />} />
              <Route path="users" element={<StaffManagement />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </>
  );
}
