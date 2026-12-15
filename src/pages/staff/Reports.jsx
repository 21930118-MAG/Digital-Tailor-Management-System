import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { useCart } from "../../contexts/CartContext.jsx";
import { reportService } from "../../services/reportService.js";
import { authService } from "../../services/authService.js";
import {
  PageHeading,
  useData,
  DataState,
  Stat,
  Badge,
  ConfirmButton,
} from "../../components/ui/Common.jsx";
import { balance, money, date, today } from "../../utils/formatters.js";
export default function Reports() {
  const { logout } = useAuth();
  const { clear } = useCart();
  const navigate = useNavigate();
  const { data, error, reload } = useData(reportService.get);
  const active = (data?.orders || []).filter(
      (o) => !["Collected", "Cancelled"].includes(o.status),
    ),
    overdue = active.filter((o) => o.expectedDate && o.expectedDate < today()),
    upcoming = active.flatMap((o) =>
      o.fittings
        .filter((f) => f.outcome === "Scheduled" && f.date >= today())
        .map((f) => ({ ...f, orderId: o.id })),
    ),
    low = data?.fabrics.filter((f) => f.available <= f.threshold) || [],
    receipts = data?.receipts || [],
    outstanding = (data?.orders || []).reduce(
      (s, o) => s + (balance(o) || 0),
      0,
    );
  return (
    <>
      <PageHeading
        eyebrow="A CLEARER PICTURE OF THE STUDIO"
        title="The Studio Report"
        description="Simple summaries from the orders, payments, fittings, and stock you have recorded."
      />
      <DataState data={data} error={error}>
        <div className="stats-grid">
          <Stat
            label="Active Jobs"
            value={active.length}
            detail="All Active Orders"
          />
          <Stat
            label="Overdue Jobs"
            value={overdue.length}
            detail="Before Today's Date"
          />
          <Stat
            label="Outstanding Balances"
            value={money(outstanding)}
            detail="Agreed Totals Less Net Payments"
          />
          <Stat
            label="Net Payment Receipts"
            value={money(receipts.reduce((s, p) => s + p.amount, 0))}
            detail="All Payments Less Refunds"
          />
        </div>
        <div className="report-grid">
          <section className="panel">
            <h2>Work By Stage</h2>
            {Object.entries(
              active.reduce(
                (s, o) => ({ ...s, [o.status]: (s[o.status] || 0) + 1 }),
                {},
              ),
            ).map(([status, count]) => (
              <div className="report-bar" key={status}>
                <span>{status}</span>
                <div>
                  <i
                    style={{
                      width: (count / Math.max(active.length, 1)) * 100 + "%",
                    }}
                  />
                </div>
                <strong>{count}</strong>
              </div>
            ))}
          </section>
          <section className="panel">
            <h2>Overdue Jobs</h2>
            {overdue.map((o) => (
              <Link
                className="report-line"
                to={"/staff/orders/" + o.id}
                key={o.id}
              >
                <strong>{o.id}</strong>
                <span>{date(o.expectedDate)}</span>
                <Badge>Overdue</Badge>
              </Link>
            ))}
            {!overdue.length && <p>No overdue jobs.</p>}
            <h3>Upcoming Fittings</h3>
            {upcoming.map((f) => (
              <Link
                className="report-line"
                to={"/staff/orders/" + f.orderId}
                key={f.id}
              >
                <strong>{f.orderId}</strong>
                <span>
                  {date(f.date)} · {f.time}
                </span>
              </Link>
            ))}
          </section>
          <section className="panel">
            <h2>Outstanding Balances</h2>
            {(data?.orders || [])
              .filter((o) => balance(o) > 0)
              .map((o) => (
                <Link
                  className="report-line"
                  to={"/staff/orders/" + o.id}
                  key={o.id}
                >
                  <strong>{o.id}</strong>
                  <span>{money(balance(o))}</span>
                </Link>
              ))}
          </section>
          <section className="panel">
            <h2>Low-Stock Fabrics</h2>
            {low.map((f) => (
              <Link
                className="report-line"
                to={"/staff/inventory/" + f.id}
                key={f.id}
              >
                <strong>{f.name}</strong>
                <span>{f.available} m available</span>
                <Badge>Low Stock</Badge>
              </Link>
            ))}
          </section>
        </div>
        <section className="panel">
          <h2>Payment Receipts</h2>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>Date / Account</th>
                </tr>
              </thead>
              <tbody>
                {receipts.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link
                        className="table-link"
                        to={"/staff/orders/" + p.orderId}
                      >
                        {p.orderId}
                      </Link>
                    </td>
                    <td>{money(p.amount)}</td>
                    <td>{p.method}</td>
                    <td>{p.reference || "None"}</td>
                    <td>
                      {date(p.time)}
                      <small>{p.actorId}</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="panel reset-panel">
          <div>
            <h3>Reset Demo Data</h3>
            <p>
              Restore the fictional starting records. This replaces all saved
              demo transactions in this browser.
            </p>
          </div>
          <ConfirmButton
            title="Reset The Studio Demo"
            message="All saved demo customers, accounts, orders, and stock changes will be replaced with the initial dataset. This cannot be undone."
            onConfirm={async () => {
              await authService.reset();
              clear();
              navigate("/login", { replace: true });
              await logout();
            }}
          >
            Reset Demo Data
          </ConfirmButton>
        </section>
      </DataState>
    </>
  );
}
