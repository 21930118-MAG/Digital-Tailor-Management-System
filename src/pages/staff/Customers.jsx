import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Search, ArrowUpRight, Mail, Phone } from "lucide-react";
import { customerService } from "../../services/customerService.js";
import {
  PageHeading,
  useData,
  DataState,
  Field,
  ActionForm,
  Empty,
} from "../../components/ui/Common.jsx";
import OrderTable from "../../components/orders/OrderTable.jsx";
import { date } from "../../utils/formatters.js";
export default function Customers() {
  const { customerId } = useParams(),
    { data, error, reload } = useData(customerService.list),
    [search, setSearch] = useState("");
  const customer = data?.find((c) => c.id === customerId);
  return (
    <>
      <PageHeading
        eyebrow="THE PEOPLE BEHIND THE PIECES"
        title={
          customerId ? customer?.name || "Customer Details" : "Our Customers"
        }
        description={
          customerId
            ? "A personal record of visits, measurements, and pieces."
            : "A familiar name, a thoughtful detail. Keep every relationship close."
        }
      />
      <DataState data={data} error={error}>
        {customerId ? (
          customer ? (
            <>
              <div className="panel customer-contact">
                <h2>Contact Details</h2>
                <p>
                  <Mail size={17} /> {customer.email}
                </p>
                <p>
                  <Phone size={17} /> {customer.phone}
                </p>
                <p>{customer.notes}</p>
                <span className="muted">
                  Customer contact records are independent of login accounts.
                </span>
              </div>
              <section className="panel">
                <h2>Permitted Related Orders</h2>
                <OrderTable staff orders={customer.orders} />
              </section>
              <section className="panel">
                <h2>Measurements By Order</h2>
                {customer.orders
                  .filter((o) => o.measurements.length)
                  .map((o) => (
                    <div className="measurement-revision" key={o.id}>
                      <Link className="table-link" to={"/staff/orders/" + o.id}>
                        {o.id} <ArrowUpRight size={15} />
                      </Link>
                      <p>
                        {date(o.measurements.at(-1).time)} ·{" "}
                        {Object.entries(o.measurements.at(-1).values)
                          .map(([k, v]) => `${k}: ${v} cm`)
                          .join(" · ")}
                      </p>
                      <small>
                        Open the order to view all measurement revisions.
                      </small>
                    </div>
                  ))}
              </section>
            </>
          ) : (
            <Empty title="Customer Not Found" />
          )
        ) : (
          <div className="two-column">
            <section className="panel">
              <div className="panel-heading">
                <h2>Customer Directory</h2>
                <label className="search-field">
                  <Search size={17} />
                  <input
                    aria-label="Search Customers"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name, phone, or email..."
                  />
                </label>
              </div>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Contact</th>
                      <th>Permitted Orders</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {(data || [])
                      .filter((c) =>
                        (c.name + c.email + c.phone)
                          .toLowerCase()
                          .includes(search.toLowerCase()),
                      )
                      .map((c) => (
                        <tr key={c.id}>
                          <td>
                            <Link
                              className="table-link"
                              to={"/staff/customers/" + c.id}
                            >
                              {c.name}
                            </Link>
                            <small>{c.notes}</small>
                          </td>
                          <td>
                            {c.phone}
                            <small>{c.email}</small>
                          </td>
                          <td>{c.orders.length}</td>
                          <td>
                            <Link
                              aria-label={"Open " + c.name}
                              to={"/staff/customers/" + c.id}
                            >
                              <ArrowUpRight size={17} />
                            </Link>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="panel">
              <h2>A New Face At The Studio</h2>
              <p className="muted">
                Create a contact without requiring an online account.
              </p>
              <ActionForm
                label="Create Customer Contact"
                onSubmit={customerService.create}
                onSuccess={reload}
              >
                <Field label="Full Name" name="name" required />
                <Field
                  label="Email Address"
                  name="email"
                  type="email"
                  required
                />
                <Field label="Phone" name="phone" type="tel" required />
                <Field label="Notes" name="notes" type="textarea" />
              </ActionForm>
            </section>
          </div>
        )}
      </DataState>
    </>
  );
}
