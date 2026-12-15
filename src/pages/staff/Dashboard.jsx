import { Link } from "react-router-dom";
import {
  Plus,
  ArrowUpRight,
  ClipboardList,
  CalendarDays,
  Wallet,
  Scissors,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { orderService } from "../../services/orderService.js";
import { reportService } from "../../services/reportService.js";
import {
  PageHeading,
  Stat,
  useData,
  DataState,
  Badge,
} from "../../components/ui/Common.jsx";
import OrderTable from "../../components/orders/OrderTable.jsx";
import { today, balance, money, date } from "../../utils/formatters.js";
export default function Dashboard() {
  const { account } = useAuth(),
    senior = account.role === "senior";
  const { data, error } = useData(
    async () => ({
      orders: await orderService.list(),
      report: senior ? await reportService.get() : null,
    }),
    [senior],
  );
  const active = (data?.orders || []).filter(
      (o) => !["Cancelled", "Collected"].includes(o.status),
    ),
    overdue = active.filter((o) => o.expectedDate && o.expectedDate < today()),
    fittings = active
      .flatMap((o) =>
        o.fittings
          .filter((f) => f.outcome === "Scheduled" && f.date >= today())
          .map((f) => ({ ...f, orderId: o.id, customerName: o.customerName })),
      )
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const outstanding = active.reduce((s, o) => s + (balance(o) || 0), 0);
  const lows =
    data?.report?.fabrics.filter((f) => f.available <= f.threshold) || [];
  return (
    <>
      <PageHeading
        eyebrow="THE STUDIO, AT A GLANCE"
        title={"A Good Day To Create, " + account.name.split(" ")[0] + "."}
        description={
          senior
            ? "Here's what's happening at The Good Fit. A little clarity for a well-run day."
            : "Your assigned pieces and intake records, ready for a little care."
        }
      >
        <Link className="button" to="/staff/orders/new">
          <Plus size={17} /> New Shop Order
        </Link>
      </PageHeading>
      <DataState data={data} error={error}>
        <div className="stats-grid">
          <Stat
            label={senior ? "Active Orders" : "Your Active Jobs"}
            value={active.length}
            detail="Pieces Moving Through The Studio"
            icon={ClipboardList}
          />
          <Stat
            label="Upcoming Fittings"
            value={fittings.length}
            detail="A Little Closer To The Perfect Fit"
            icon={CalendarDays}
          />
          <Stat
            label={senior ? "Outstanding Balance" : "Intake Drafts"}
            value={
              senior
                ? money(outstanding)
                : active.filter((o) => o.status === "Draft").length
            }
            detail={senior ? "Across Active Orders" : "Awaiting Senior Review"}
            icon={Wallet}
          />
          <Stat
            label="Overdue Jobs"
            value={overdue.length}
            detail="Ready For Your Attention"
            icon={Scissors}
          />
        </div>
        <div className="dashboard-grid">
          <section className="panel attention-panel">
            <div className="panel-heading">
              <div>
                <div className="eyebrow">KEEP THINGS MOVING</div>
                <h2>A Little Attention Needed</h2>
              </div>
              <span className="count-pill">
                {overdue.length +
                  (senior
                    ? active.filter((o) =>
                        ["Draft", "Submitted", "Garment Received"].includes(
                          o.status,
                        ),
                      ).length
                    : 0) +
                  lows.length}
              </span>
            </div>
            {overdue.map((o) => (
              <Link
                className="attention-row"
                to={"/staff/orders/" + o.id}
                key={o.id}
              >
                <span className="attention-icon amber-bg">
                  <ClipboardList size={20} />
                </span>
                <div>
                  <strong>
                    {o.id} · {o.customerName}
                  </strong>
                  <small>
                    Expected {date(o.expectedDate)}. Review the next step.
                  </small>
                </div>
                <Badge>Overdue</Badge>
                <ArrowUpRight size={17} />
              </Link>
            ))}
            {senior &&
              active
                .filter((o) =>
                  ["Draft", "Submitted", "Garment Received"].includes(o.status),
                )
                .slice(0, 2)
                .map((o) => (
                  <Link
                    className="attention-row"
                    to={"/staff/orders/" + o.id}
                    key={o.id}
                  >
                    <span className="attention-icon">
                      <Scissors size={20} />
                    </span>
                    <div>
                      <strong>{o.id} · Review Requested</strong>
                      <small>
                        {o.customerName} · {o.type}
                      </small>
                    </div>
                    <ArrowUpRight size={17} />
                  </Link>
                ))}
            {lows.map((f) => (
              <Link
                className="attention-row"
                to={"/staff/inventory/" + f.id}
                key={f.id}
              >
                <span className="attention-icon amber-bg">
                  <Scissors size={20} />
                </span>
                <div>
                  <strong>{f.name} Is Running Low</strong>
                  <small>
                    {f.available} m available · Reorder at {f.threshold} m
                  </small>
                </div>
                <ArrowUpRight size={17} />
              </Link>
            ))}
            {!overdue.length && !senior && (
              <p className="padded muted">
                Your jobs are on track. Open an order to record your next work
                update.
              </p>
            )}
          </section>
          <section className="panel fittings-card">
            <div className="panel-heading">
              <h2>Upcoming Fittings</h2>
              <Link to="/staff/fittings" aria-label="View All Fittings">
                <ArrowUpRight size={19} />
              </Link>
            </div>
            {fittings.slice(0, 3).map((f) => (
              <Link
                className="fitting-preview"
                to={"/staff/orders/" + f.orderId}
                key={f.id}
              >
                <div className="calendar-tile">
                  <small>
                    {new Date(f.date + "T12:00:00").toLocaleDateString("en", {
                      month: "short",
                    })}
                  </small>
                  <strong>{f.date.slice(-2)}</strong>
                </div>
                <div>
                  <strong>{f.customerName}</strong>
                  <small>
                    {f.orderId} · {f.time}
                  </small>
                  <span>Studio Fitting</span>
                </div>
              </Link>
            ))}
            {!fittings.length && (
              <p className="padded muted">No upcoming appointments.</p>
            )}
            <div className="fitting-note">
              The Best Fit Takes A Conversation.
              <small>Leave room for the little refinements.</small>
            </div>
          </section>
        </div>
        <section className="panel orders-panel">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">THE WORK IN MOTION</div>
              <h2>{senior ? "Recent Orders" : "Your Workbench"}</h2>
            </div>
            <Link className="text-link" to="/staff/orders">
              View All Orders <ArrowUpRight size={16} />
            </Link>
          </div>
          <OrderTable staff orders={(data?.orders || []).slice(0, 5)} />
        </section>
      </DataState>
    </>
  );
}
