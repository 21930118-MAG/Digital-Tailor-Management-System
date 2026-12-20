import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import { STATUSES, TYPES } from "../../utils/orderRules.js";
import { reportSummary } from "../../utils/reportSummary.js";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { useCart } from "../../contexts/CartContext.jsx";
import { reportService } from "../../services/reportService.js";
import { authService } from "../../services/authService.js";
import { apiConfig } from "../../services/apiClient.js";
import {
  PageHeading,
  useData,
  DataState,
  Stat,
  Badge,
  ConfirmButton,
  Field,
  Notice,
} from "../../components/ui/Common.jsx";
import { balance, money, date, signedAmount } from "../../utils/formatters.js";
const defaults = { from: "", to: "", type: "", source: "", status: "" };
export default function Reports() {
  const { logout } = useAuth();
  const { clear } = useCart();
  const navigate = useNavigate();
  const { data, error } = useData(reportService.get);
  const [filters, setFilters] = useState(defaults);
  const invalid = filters.from && filters.to && filters.from > filters.to;
  const {
    orders,
    active,
    overdue,
    upcoming,
    pickups,
    low,
    receipts,
    received,
    outstanding,
  } = reportSummary(data, filters);
  const filter = (name, options) => ({
    name,
    value: filters[name],
    onChange: (e) => setFilters({ ...filters, [name]: e.target.value }),
    options: options && [{ value: "", label: "All" }, ...options],
  });
  return (
    <>
      <PageHeading
        eyebrow="A CLEARER PICTURE OF THE STUDIO"
        title="The Studio Report"
        description="Simple summaries from the orders, payments, fittings, and stock you have recorded."
      />
      <DataState data={data} error={error}>
        <section className="panel report-controls">
          <div className="order-filters">
            <Field label="From" type="date" {...filter("from")} />
            <Field label="Through" type="date" {...filter("to")} />
            <Field label="Service" {...filter("type", TYPES)} />
            <Field label="Source" {...filter("source", ["Web", "In Store"])} />
            <Field label="Order Status" {...filter("status", STATUSES)} />
            <button
              className="button secondary"
              onClick={() => setFilters(defaults)}
            >
              Clear Filters
            </button>
          </div>
          <small>
            Dates apply to order intake and payment dates separately. Stock
            alerts always show current availability.
          </small>
        </section>
        {invalid ? (
          <Notice error>Choose an end date on or after the start date.</Notice>
        ) : (
          <>
            {!orders.length && (
              <Notice>No orders match the selected filters.</Notice>
            )}
            <div className="stats-grid">
              <Stat
                label="Active Jobs"
                value={active.length}
                detail="Open Orders In This View"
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
                value={money(received)}
                detail="Payments Less Refunds"
              />
            </div>
            <div className="report-grid">
              <section className="panel">
                <h2>Work By Stage</h2>
                {Object.entries(
                  orders.reduce(
                    (s, o) => ({ ...s, [o.status]: (s[o.status] || 0) + 1 }),
                    {},
                  ),
                ).map(([status, count]) => (
                  <div className="report-bar" key={status}>
                    <span>{status}</span>
                    <div>
                      <i
                        style={{
                          width:
                            (count / Math.max(orders.length, 1)) * 100 + "%",
                        }}
                      />
                    </div>
                    <strong>{count}</strong>
                  </div>
                ))}
                <h3>Ready For Pickup</h3>
                {pickups.length ? (
                  pickups.map((o) => (
                    <Link
                      className="report-line"
                      key={o.id}
                      to={"/staff/orders/" + o.id}
                    >
                      {o.id} · {o.type}
                    </Link>
                  ))
                ) : (
                  <p>No orders awaiting pickup.</p>
                )}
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
                {!upcoming.length && <p>No upcoming fittings.</p>}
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
                {!outstanding && <p>No outstanding balances.</p>}
                {active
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
                {!low.length && <p>No low-stock fabrics.</p>}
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
              {!receipts.length && <p>No payments in this view.</p>}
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
                        <td>{money(signedAmount(p))}</td>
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
          </>
        )}
        {apiConfig.useMock && (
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
        )}
      </DataState>
    </>
  );
}
