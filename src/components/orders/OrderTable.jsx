import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Badge, Empty } from "../ui/Common.jsx";
import { date, money, today } from "../../utils/formatters.js";
export default function OrderTable({ orders, staff = false }) {
  if (!orders.length) return <Empty title="No Matching Orders" />;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Order / Customer</th>
            <th>Service</th>
            <th>Status</th>
            <th>Expected Date</th>
            <th>Agreed Total</th>
            <th>
              <span className="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id}>
              <td>
                <Link
                  className="table-link"
                  to={(staff ? "/staff/orders/" : "/my-orders/") + o.id}
                >
                  {o.id}
                </Link>
                <small>{o.customerName || o.source}</small>
              </td>
              <td>
                {o.type}
                <small>{o.garment || "Studio Collection"}</small>
              </td>
              <td>
                <Badge>{o.status}</Badge>
              </td>
              <td>
                {o.type === "Fabric Sale"
                  ? "Shop Collection"
                  : date(o.expectedDate)}
                {o.expectedDate &&
                  o.expectedDate < today() &&
                  !["Cancelled", "Collected"].includes(o.status) && (
                    <small className="text-red">Overdue</small>
                  )}
              </td>
              <td>{o.price == null ? "Pending Review" : money(o.price)}</td>
              <td>
                <Link
                  className="icon-button"
                  aria-label={"Open " + o.id}
                  to={(staff ? "/staff/orders/" : "/my-orders/") + o.id}
                >
                  <ArrowUpRight size={18} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
