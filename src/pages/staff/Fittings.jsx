import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarDays } from "lucide-react";
import { orderService } from "../../services/orderService.js";
import {
  PageHeading,
  Field,
  Badge,
  useData,
  DataState,
  Empty,
} from "../../components/ui/Common.jsx";
import { date, today } from "../../utils/formatters.js";
export default function Fittings() {
  const { data, error } = useData(orderService.list),
    [filter, setFilter] = useState("All"),
    [day, setDay] = useState("");
  const rows = (data || [])
    .flatMap((o) =>
      o.fittings.map((f) => ({
        ...f,
        orderId: o.id,
        customerName: o.customerName,
      })),
    )
    .filter(
      (f) =>
        (filter === "All" || f.outcome === filter) && (!day || f.date === day),
    )
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return (
    <>
      <PageHeading
        eyebrow="A CONVERSATION IN EVERY FIT"
        title="The Fitting Diary"
        description="Time to try, refine, and get every detail just right."
      />
      <section className="panel">
        <div className="order-filters">
          <Field
            label="Outcome"
            name="outcome"
            options={[
              "All",
              "Scheduled",
              "Adjustments Required",
              "Approved",
              "No Show",
              "Cancelled",
            ]}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <Field
            label="Appointment Date"
            name="day"
            type="date"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
          <p className="muted">
            Open the order's Fittings tab to schedule a visit or record
            feedback.
          </p>
        </div>
        <DataState data={data} error={error}>
          {rows.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Appointment</th>
                    <th>Customer / Order</th>
                    <th>Outcome</th>
                    <th>Feedback</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((f) => (
                    <tr key={f.id}>
                      <td>
                        <strong>{date(f.date)}</strong>
                        <small>{f.time}</small>
                      </td>
                      <td>
                        {f.customerName}
                        <small>{f.orderId}</small>
                      </td>
                      <td>
                        <Badge>{f.outcome}</Badge>
                      </td>
                      <td>{f.notes}</td>
                      <td>
                        <Link
                          aria-label={"Open Fitting " + f.orderId}
                          to={"/staff/orders/" + f.orderId}
                        >
                          <ArrowUpRight size={18} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No Fittings In This View" />
          )}
        </DataState>
      </section>
    </>
  );
}
