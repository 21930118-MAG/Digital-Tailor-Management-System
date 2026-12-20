import { useState, useSyncExternalStore } from "react";
import { storage } from "../../utils/storage.js";
import { isPortableDemo } from "../../utils/demoEnvironment.js";
import { apiConfig, showDemoAccounts } from "../../services/apiClient.js";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Scissors,
  ShoppingBag,
  Menu,
  X,
  ArrowUpRight,
  LayoutDashboard,
  ClipboardList,
  Users,
  UserRound,
  CalendarDays,
  Palette,
  Layers3,
  ChartNoAxesCombined,
  Contact,
  LogOut,
  ChevronRight,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { useCart } from "../../contexts/CartContext.jsx";
import Avatar from "../ui/Avatar.jsx";
function StorageStatus() {
  const temporary = useSyncExternalStore(
    storage.subscribe,
    storage.isMemoryOnly,
  );
  if (!apiConfig.useMock || (!temporary && !isPortableDemo)) return null;
  return (
    <div role="status" className="storage-status">
      {temporary
        ? "Temporary demo. Changes are lost when you close or refresh this tab."
        : "Offline demo · Changes are saved in this browser for this file."}
    </div>
  );
}
export function Brand() {
  return (
    <Link to="/" className="brand">
      <span className="brand-mark">
        <Scissors size={25} strokeWidth={1.5} />
      </span>
      <span>
        The Good Fit<small>TAILORING STUDIO</small>
      </span>
    </Link>
  );
}
export function PublicLayout() {
  const { account, logout } = useAuth(),
    { items } = useCart(),
    [open, setOpen] = useState(false),
    navigate = useNavigate();
  const accountPath =
    account?.role === "customer" ? "/account" : "/staff/account";
  async function signOut() {
    navigate("/", { replace: true });
    await logout();
  }
  return (
    <>
      <div className="announcement">
        THOUGHTFULLY MADE. PERFECTLY YOURS.{" "}
        <span>
          Visit Our Studio In LIU <ArrowUpRight size={12} />
        </span>
      </div>
      <header className="public-header">
        <Brand />
        <button
          className="icon-button mobile-toggle"
          aria-label={open ? "Close Navigation" : "Open Navigation"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav
          className={open ? "public-nav open" : "public-nav"}
          aria-label="Main Navigation"
          onClick={() => setOpen(false)}
        >
          {[
            ["/", "Home"],
            ["/services", "Our Services"],
            ["/designs", "Designs"],
            ["/fabrics", "Fabrics"],
            ["/track", "Track An Order"],
          ].map(([to, label]) => (
            <NavLink key={to} to={to} end>
              {label}
            </NavLink>
          ))}
          <NavLink
            className="mobile-account-link"
            to={
              account
                ? account.role === "customer"
                  ? "/my-orders"
                  : "/staff"
                : "/login"
            }
          >
            {account
              ? account.role === "customer"
                ? "My Orders"
                : "Staff Workspace"
              : "Sign In"}
          </NavLink>
          {account && (
            <>
              <NavLink className="mobile-account-link" to={accountPath}>
                My Account
              </NavLink>
              <button
                type="button"
                className="mobile-signout"
                onClick={signOut}
              >
                Sign Out
              </button>
            </>
          )}
        </nav>
        <div className="header-actions">
          <Link
            to="/cart"
            className="cart-link"
            aria-label={"Fabric Cart, " + items.length + " Items"}
          >
            <ShoppingBag size={20} />
            <span>{items.length}</span>
          </Link>
          {account ? (
            <>
              <Link
                className="button small secondary"
                to={account.role === "customer" ? "/my-orders" : "/staff"}
              >
                {account.role === "customer" ? "My Orders" : "Staff Workspace"}
              </Link>
              <Link
                className="account-link"
                to={accountPath}
                title="My Account"
                aria-label="My Account"
              >
                <Avatar account={account} />
              </Link>
              <button
                className="icon-button"
                aria-label="Sign Out"
                onClick={signOut}
              >
                <LogOut size={18} />
              </button>
            </>
          ) : (
            <Link className="button small" to="/login">
              Sign In <ArrowUpRight size={14} />
            </Link>
          )}
        </div>
      </header>
      <main className="public-main">
        <StorageStatus />
        <Outlet />
      </main>
      <footer>
        <Brand />
        <p>Made with care. Made for you.</p>
        <div>
          <Link to="/services">Our Services</Link>
          <Link to="/track">Track An Order</Link>
          <Link to="/login">
            {showDemoAccounts ? "Demo Access" : "Sign In"}
          </Link>
        </div>
        <small>
          © {new Date().getFullYear()} The Good Fit · Fictional senior project
          demonstration
        </small>
      </footer>
    </>
  );
}
const staffLinks = [
  ["/staff", "Overview", LayoutDashboard],
  ["/staff/orders", "Orders", ClipboardList],
  ["/staff/customers", "Customers", Contact],
  ["/staff/fittings", "Fittings", CalendarDays],
  ["/staff/designs", "Design Library", Palette],
  ["/staff/inventory", "Fabric Inventory", Layers3],
  ["/staff/reports", "Reports", ChartNoAxesCombined],
  ["/staff/users", "Staff Accounts", Users],
];
export function StaffLayout() {
  const { account, logout } = useAuth(),
    [open, setOpen] = useState(false),
    navigate = useNavigate();
  return (
    <div className="staff-shell">
      <aside className={open ? "sidebar open" : "sidebar"}>
        <Brand />
        <div className="sidebar-label">STUDIO WORKSPACE</div>
        <nav aria-label="Staff Navigation">
          {staffLinks
            .filter((_, i) => account.role === "senior" || i < 4)
            .map(([to, label, Icon]) => (
              <NavLink
                to={to}
                key={to}
                end={to === "/staff" || to === "/staff/orders"}
                onClick={() => setOpen(false)}
              >
                <Icon size={19} />
                {label}
                {to === "/staff/orders" && <span className="nav-dot" />}
              </NavLink>
            ))}
          <NavLink to="/staff/account" onClick={() => setOpen(false)}>
            <UserRound size={19} />
            My Account
          </NavLink>
        </nav>
        <div className="sidebar-bottom">
          <div className="studio-note">
            <Scissors size={20} />
            <strong>A Little Care Goes A Long Way.</strong>
            <p>Every stitch is part of someone's story.</p>
          </div>
          <Link to="/">
            View Public Website <ArrowUpRight size={15} />
          </Link>
          <div className="staff-identity">
            <Link
              to="/staff/account"
              aria-label="Account Settings"
              onClick={() => setOpen(false)}
            >
              <Avatar account={account} />
            </Link>
            <div>
              <strong>{account.name}</strong>
              <small>
                {account.role === "senior"
                  ? "Senior Tailor / Admin"
                  : "Helper Tailor"}
              </small>
            </div>
            <button
              className="icon-button"
              aria-label="Sign Out"
              onClick={async () => {
                navigate("/login", { replace: true, state: null });
                await logout();
              }}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      {open && (
        <button
          className="sidebar-scrim"
          aria-label="Close Navigation"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="staff-content">
        <header className="staff-topbar">
          <div>
            <button
              className="icon-button mobile-toggle"
              aria-label="Open Navigation"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              <Menu />
            </button>
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>The Good Fit</strong>
          </div>
          <div>
            <span className="demo-pill">
              {apiConfig.useMock ? "● Live Demo" : "● Studio"}
            </span>
            <span className="topbar-date">
              {new Date().toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
          </div>
        </header>
        <StorageStatus />
        <main className="workspace-main">
          <Outlet />
        </main>
        <div className="workspace-footer">
          THE GOOD FIT <span>Thoughtful work, one stitch at a time.</span>
        </div>
      </div>
    </div>
  );
}
