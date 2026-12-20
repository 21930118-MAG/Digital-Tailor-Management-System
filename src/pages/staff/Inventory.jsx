import StudioImage from "../../components/ui/StudioImage.jsx";
import { useParams, Link } from "react-router-dom";
import { inventoryService } from "../../services/inventoryService.js";
import {
  PageHeading,
  useData,
  DataState,
  Stat,
  Badge,
  Field,
  ActionForm,
  Empty,
} from "../../components/ui/Common.jsx";
import { money, date } from "../../utils/formatters.js";
export default function Inventory() {
  const { fabricId } = useParams(),
    { data, error, reload } = useData(inventoryService.list),
    fabric = data?.find((f) => f.id === fabricId);
  return (
    <>
      <PageHeading
        eyebrow="GOOD WORK STARTS WITH GOOD MATERIALS"
        title={fabricId ? fabric?.name || "Fabric Details" : "The Fabric Room"}
        description={
          fabricId
            ? "Every metre has a record. Follow the movements behind your stock."
            : "Physical stock, reservations, and what is ready for the next piece."
        }
      />
      <DataState data={data} error={error}>
        {fabricId ? (
          fabric ? (
            <>
              <div className="stats-grid">
                <Stat
                  label="Physical Stock"
                  value={fabric.physical + " m"}
                  detail="Sum Of Physical Changes"
                />
                <Stat
                  label="Reserved"
                  value={fabric.reserved + " m"}
                  detail="Promised To Confirmed Orders"
                />
                <Stat
                  label="Available"
                  value={fabric.available + " m"}
                  detail="Physical Minus Reserved"
                />
                <Stat
                  label="Price Per Metre"
                  value={money(fabric.price)}
                  detail={fabric.material + " · " + fabric.color}
                />
              </div>
              <div className="two-column">
                <section className="panel">
                  <h2>Stock Movement History</h2>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Movement / Time</th>
                          <th>Physical</th>
                          <th>Reserved</th>
                          <th>Order / Account</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fabric.movements
                          .slice()
                          .reverse()
                          .map((m) => (
                            <tr key={m.id}>
                              <td>
                                {m.reason}
                                <small>
                                  {date(m.time)} ·{" "}
                                  {new Date(m.time).toLocaleTimeString()}
                                </small>
                              </td>
                              <td>
                                {m.physicalChange > 0 ? "+" : ""}
                                {m.physicalChange} m
                              </td>
                              <td>
                                {m.reservationChange > 0 ? "+" : ""}
                                {m.reservationChange} m
                              </td>
                              <td>
                                {m.orderId ? (
                                  <Link to={"/staff/orders/" + m.orderId}>
                                    {m.orderId}
                                  </Link>
                                ) : (
                                  "Stock Adjustment"
                                )}
                                <small>{m.actorId}</small>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </section>
                <div>
                  <section className="panel">
                    <h2>Record Stock Movement</h2>
                    <ActionForm
                      label="Record Movement"
                      onSubmit={(v) =>
                        inventoryService.record({
                          ...v,
                          fabricId,
                          idempotencyKey: crypto.randomUUID(),
                        })
                      }
                      onSuccess={reload}
                    >
                      <Field
                        label="Movement Type"
                        name="kind"
                        options={[
                          "Delivery",
                          "Consumption",
                          "Correction",
                          "Opening Stock",
                        ]}
                      />
                      <Field
                        label="Physical Change (Metres)"
                        name="physicalChange"
                        type="number"
                        step="0.01"
                        required
                      />
                      <Field
                        label="Reason"
                        name="reason"
                        type="textarea"
                        required
                      />
                      <p className="muted">
                        Use positive metres for deliveries and negative metres
                        for consumption. Order-specific cutting is recorded from
                        the order. Existing reservations cannot be
                        overcommitted.
                      </p>
                    </ActionForm>
                  </section>
                  <section className="panel">
                    <h2>Fabric Settings</h2>
                    <ActionForm
                      label="Save Fabric Settings"
                      onSubmit={(v) =>
                        inventoryService.settings({
                          ...v,
                          fabricId,
                          archived: v.visibility === "Archived",
                        })
                      }
                      onSuccess={reload}
                    >
                      <Field
                        label="Catalog Status"
                        name="visibility"
                        options={["Published", "Archived"]}
                        defaultValue={
                          fabric.archived ? "Archived" : "Published"
                        }
                      />
                      <Field
                        label="Fabric Name"
                        name="name"
                        defaultValue={fabric.name}
                        required
                      />
                      <div className="form-grid">
                        <Field
                          label="Material"
                          name="material"
                          defaultValue={fabric.material}
                          required
                        />
                        <Field
                          label="Colour"
                          name="color"
                          defaultValue={fabric.color}
                          required
                        />
                      </div>
                      <Field
                        label="Description"
                        name="description"
                        defaultValue={fabric.description}
                        type="textarea"
                        required
                      />
                      <Field
                        label="Price Per Metre (USD)"
                        name="price"
                        type="number"
                        step="0.01"
                        min="0.01"
                        defaultValue={fabric.price}
                        required
                      />
                      <Field
                        label="Reorder Threshold (Metres)"
                        name="threshold"
                        type="number"
                        step="0.01"
                        min="0.01"
                        defaultValue={fabric.threshold}
                        required
                      />
                      <p className="muted">
                        Existing order lines retain their original price.
                      </p>
                    </ActionForm>
                  </section>
                </div>
              </div>
            </>
          ) : (
            <Empty title="Fabric Not Found" />
          )
        ) : (
          <>
            <section className="panel">
              <div className="panel-heading">
                <h2>Shared Fabric Inventory</h2>
                <span className="muted">Available = Physical − Reserved</span>
              </div>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Fabric</th>
                      <th>Physical</th>
                      <th>Reserved</th>
                      <th>Available</th>
                      <th>Price / m</th>
                      <th>Reorder At</th>
                      <th>Stock Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data || []).map((f) => (
                      <tr key={f.id}>
                        <td>
                          <Link
                            className="inventory-name"
                            to={"/staff/inventory/" + f.id}
                          >
                            <StudioImage
                              src={f.image}
                              alt={f.material + " texture"}
                            />
                            <span>
                              <strong>{f.name}</strong>
                              <small>
                                {f.material} · {f.color}
                              </small>
                            </span>
                          </Link>
                        </td>
                        <td>{f.physical} m</td>
                        <td>{f.reserved} m</td>
                        <td>
                          <strong>{f.available} m</strong>
                        </td>
                        <td>{money(f.price)}</td>
                        <td>{f.threshold} m</td>
                        <td>
                          <Badge>
                            {f.archived
                              ? "Archived"
                              : f.available <= f.threshold
                                ? "Low Stock"
                                : "In Stock"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="panel">
              <h2>Add A Fabric</h2>
              <p className="muted">
                Create a catalog fabric, then open it to record its opening
                stock.
              </p>
              <ActionForm
                label="Create Fabric"
                onSubmit={inventoryService.create}
                onSuccess={reload}
              >
                <div className="form-grid">
                  <Field label="Fabric Name" name="name" required />
                  <Field label="Material" name="material" required />
                  <Field label="Colour" name="color" required />
                  <Field
                    label="Price Per Metre (USD)"
                    name="price"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                  />
                  <Field
                    label="Reorder Threshold (Metres)"
                    name="threshold"
                    type="number"
                    min="0.01"
                    step="0.01"
                    defaultValue="5"
                    required
                  />
                  <Field
                    label="Local Fabric Image Path"
                    name="image"
                    defaultValue="/images/linen.jpg"
                    required
                  />
                </div>
                <Field
                  label="Fabric Description"
                  name="description"
                  type="textarea"
                  required
                />
              </ActionForm>
            </section>
          </>
        )}
      </DataState>
    </>
  );
}
