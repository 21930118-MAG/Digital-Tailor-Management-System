import { Link } from "react-router-dom";
import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { orderService } from "../../services/orderService.js";
import {
  PageHeading,
  useData,
  DataState,
  Field,
} from "../../components/ui/Common.jsx";
import OrderTable from "../../components/orders/OrderTable.jsx";
import { STATUSES, TYPES } from "../../utils/orderRules.js";
export default function MyOrders({ staff = false }) {
  const { data, error } = useData(orderService.list),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState("All"),
    [type, setType] = useState("All"),
    [source, setSource] = useState("All"),
    [assigned, setAssigned] = useState("All"),
    [due, setDue] = useState("");
  const rows = (data || []).filter(
    (o) =>
      (status === "All" || o.status === status) &&
      (type === "All" || o.type === type) &&
      (source === "All" || o.source === source) &&
      (assigned === "All" || o.assignedTo === assigned) &&
      (!due || (o.expectedDate && o.expectedDate <= due)) &&
      `${o.id} ${o.customerName} ${o.garment}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <div className={staff ? "" : "page-container"}>
      <PageHeading
        eyebrow={staff ? "THE STUDIO / ORDERS" : "YOUR GOOD FIT"}
        title={
          staff ? "Every Piece, In One Place." : "Your Pieces, In Progress."
        }
        description={
          staff
            ? "From first ideas to final fittings. Keep every order moving with care."
            : "Follow the little details that bring your order to life."
        }
      >
        <Link
          className="button"
          to={staff ? "/staff/orders/new" : "/request-order"}
        >
          <Plus size={17} />
          {staff ? "New Shop Order" : "New Request"}
        </Link>
      </PageHeading>
      <div className="panel orders-panel">
        <div className="panel-heading">
          <h2>
            {staff ? "All Permitted Orders" : "My Orders"}{" "}
            <span className="count-pill">{rows.length}</span>
          </h2>
          <span className="muted">Updated From Saved Records</span>
        </div>
        <div className="order-filters">
          <label className="search-field">
            <Search size={17} />
            <input
              aria-label="Search Orders"
              placeholder="Search orders or customers..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <Field
            label="Status"
            name="status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={["All", ...STATUSES]}
          />
          <Field
            label="Service"
            name="type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            options={["All", ...TYPES]}
          />
          {staff && (
            <>
              <Field
                label="Source"
                name="source"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                options={["All", "Web", "In Store"]}
              />
              <Field
                label="Assigned Tailor"
                name="assigned"
                value={assigned}
                onChange={(e) => setAssigned(e.target.value)}
                options={[
                  "All",
                  ...Array.from(
                    new Set(
                      (data || []).map((o) => o.assignedTo).filter(Boolean),
                    ),
                  ).map((id) => ({
                    value: id,
                    label:
                      data.find((o) => o.assignedTo === id)?.assignedName || id,
                  })),
                ]}
              />
              <Field
                label="Expected By"
                name="due"
                type="date"
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </>
          )}
        </div>
        <DataState data={data} error={error}>
          <OrderTable orders={rows} staff={staff} />
        </DataState>
      </div>
    </div>
  );
}
