import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Link2, Printer, Scissors } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { orderService } from "../../services/orderService.js";
import { paymentService } from "../../services/paymentService.js";
import {
  PageHeading,
  useData,
  DataState,
  Badge,
  ActionForm,
  Field,
  Notice,
  ConfirmButton,
} from "../../components/ui/Common.jsx";
import {
  date,
  money,
  balance,
  today,
  netPaid,
  signedAmount,
} from "../../utils/formatters.js";
import { buildTrackingLink } from "../../utils/trackingLinks.js";
import {
  allowedTransitions,
  nextAction,
  canApprove,
  canSchedule,
  isClosed,
} from "../../utils/orderRules.js";
function MeasurementHistory({ order }) {
  return (
    <>
      <h2>Order Measurements</h2>
      <p className="muted">
        Values in centimetres. Every revision is retained for this order.
      </p>
      {order.measurements.length ? (
        order.measurements
          .slice()
          .reverse()
          .map((m, i) => (
            <div className="measurement-revision" key={m.id}>
              <div className="row-between">
                <strong>
                  {i === 0 ? "Current Revision" : "Earlier Revision"}
                </strong>
                <small>
                  {date(m.time)} ·{" "}
                  {order.staff.find((s) => s.id === m.actorId)?.name ||
                    "Customer"}
                </small>
              </div>
              <div className="measurement-values">
                {Object.entries(m.values).map(([k, v]) => (
                  <div key={k}>
                    <small>{k}</small>
                    <strong>
                      {v} <small>cm</small>
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          ))
      ) : (
        <p>No measurements recorded yet.</p>
      )}
    </>
  );
}
function FittingPanel({ order, staff, reload }) {
  const [outcome, setOutcome] = useState("Adjustments Required");
  const scheduled = order.fittings.filter((f) => f.outcome === "Scheduled");
  return (
    <>
      <h2>Fitting Visits</h2>
      {!order.fittings.length && (
        <p className="muted">No fitting visits have been scheduled.</p>
      )}
      {order.fittings.map((f) => (
        <div className="fitting-record" key={f.id}>
          <div className="row-between">
            <strong>
              {date(f.date)} · {f.time}
            </strong>
            <Badge>{f.outcome}</Badge>
          </div>
          <p>{f.notes}</p>
        </div>
      ))}
      {staff && canSchedule(order) && (
        <>
          {!scheduled.length && (
            <>
              <hr />
              <h3>Schedule A Fitting</h3>
              <ActionForm
                label="Schedule Fitting"
                onSubmit={(v) =>
                  orderService.fitting({ orderId: order.id, ...v })
                }
                onSuccess={reload}
              >
                <div className="form-grid">
                  <Field
                    label="Appointment Date"
                    name="date"
                    type="date"
                    min={today()}
                    required
                  />
                  <Field
                    label="Appointment Time"
                    name="time"
                    type="time"
                    required
                  />
                </div>
                <Field label="Visit Notes" name="notes" type="textarea" />
              </ActionForm>
            </>
          )}
          {scheduled.length > 0 && order.status === "Ready For Fitting" && (
            <>
              <hr />
              <h3>Record Customer Feedback</h3>
              <ActionForm
                label="Save Fitting Outcome"
                onSubmit={(v) =>
                  orderService.fittingOutcome({ orderId: order.id, ...v })
                }
                onSuccess={reload}
              >
                <Field
                  label="Fitting Visit"
                  name="fittingId"
                  options={scheduled.map((f) => ({
                    value: f.id,
                    label: date(f.date) + " · " + f.time,
                  }))}
                />
                <Field
                  label="Customer Decision"
                  name="outcome"
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value)}
                  options={["Adjustments Required", "Approved", "No Show"]}
                />
                <Field
                  label="Customer Feedback"
                  name="notes"
                  type="textarea"
                  required={outcome !== "No Show"}
                />
                <p className="muted">
                  A missed visit leaves the job ready for another fitting. Only
                  the senior can release the completed garment.
                </p>
              </ActionForm>
            </>
          )}
        </>
      )}
    </>
  );
}
function PaymentPanel({ order, senior, reload }) {
  return (
    <>
      <h2>Payment Summary</h2>
      <div className="payment-totals">
        <div>
          <small>Agreed Total</small>
          <strong>
            {order.price == null ? "Pending" : money(order.price)}
          </strong>
        </div>
        <div>
          <small>Net Received</small>
          <strong>{money(netPaid(order.payments))}</strong>
        </div>
        <div>
          <small>Outstanding</small>
          <strong>
            {balance(order) == null ? "Pending" : money(balance(order))}
          </strong>
        </div>
      </div>
      <p className="muted">
        Payment progress is independent of production progress.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Transaction</th>
              <th>Amount</th>
              <th>Method</th>
              <th>Receipt / Date</th>
            </tr>
          </thead>
          <tbody>
            {order.payments.map((p) => (
              <tr key={p.id}>
                <td>
                  {p.kind}
                  <small>
                    {order.staff.find((s) => s.id === p.actorId)?.name ||
                      p.actorId}
                  </small>
                </td>
                <td>{money(signedAmount(p))}</td>
                <td>{p.method}</td>
                <td>
                  {p.reference || "No Reference"}
                  <small>{date(p.time)}</small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!order.payments.length && <p>No payments recorded.</p>}
      {senior &&
        order.price != null &&
        (!isClosed(order) || netPaid(order.payments) > 0) && (
          <>
            <hr />
            <h3>Record A Transaction</h3>
            <ActionForm
              label="Record Transaction"
              onSubmit={(v) =>
                paymentService.record({
                  orderId: order.id,
                  ...v,
                  idempotencyKey: crypto.randomUUID(),
                })
              }
              onSuccess={reload}
            >
              <div className="form-grid">
                <Field
                  label="Transaction Type"
                  name="kind"
                  options={isClosed(order) ? ["Refund"] : ["Payment", "Refund"]}
                />
                <Field
                  label="Amount (USD)"
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                />
                <Field
                  label="Payment Method"
                  name="method"
                  options={["Cash", "Card", "Bank Transfer"]}
                />
                <Field label="Receipt Reference" name="reference" />
              </div>
            </ActionForm>
          </>
        )}
    </>
  );
}
export default function OrderDetails({ staff = false }) {
  const { orderId } = useParams(),
    { account } = useAuth(),
    {
      data: order,
      error,
      reload,
    } = useData(() => orderService.get(orderId), [orderId]),
    [tab, setTab] = useState("Overview"),
    [notice, setNotice] = useState(""),
    [receipt, setReceipt] = useState(false);
  const senior = staff && account.role === "senior";
  const targets = order ? allowedTransitions(order, account.role) : [];
  const active = order && !isClosed(order);
  const stages = targets.filter((x) => !["On Hold", "Cancelled"].includes(x));
  const trackable =
    order && !order.trackingRevoked && order.trackingExpires >= today();
  const options =
    order?.staff
      .filter((s) => s.active)
      .map((s) => ({ value: s.id, label: s.name })) || [];
  const tabs = [
    "Overview",
    ...(order?.type === "Fabric Sale" ? [] : ["Measurements", "Fittings"]),
    "Payments",
    "History",
  ];
  return (
    <div className={staff ? "" : "page-container"}>
      <Link className="back-link" to={staff ? "/staff/orders" : "/my-orders"}>
        <ArrowLeft size={15} /> Back To Orders
      </Link>
      <DataState data={order} error={error}>
        {order && (
          <>
            <PageHeading
              eyebrow={
                (staff ? "STUDIO ORDER" : "YOUR ORDER") +
                " / " +
                order.source.toUpperCase()
              }
              title={order.id}
              description={
                order.type + " · " + (order.garment || "Fabric Collection")
              }
            >
              <div className="actions">
                {staff && trackable && (
                  <button
                    className="button secondary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          buildTrackingLink(order.trackingToken),
                        );
                        setNotice("Private tracking link copied.");
                      } catch {
                        setNotice(
                          "Private tracking link: " +
                            buildTrackingLink(order.trackingToken),
                        );
                      }
                    }}
                  >
                    <Link2 size={16} />
                    Copy Tracking Link
                  </button>
                )}
                <button
                  className="button secondary"
                  onClick={() => setReceipt(!receipt)}
                >
                  <Printer size={16} />
                  {receipt ? "Close Receipt" : "View Confirmation"}
                </button>
              </div>
            </PageHeading>
            {notice && trackable && (
              <Notice>
                {notice}{" "}
                <a href={buildTrackingLink(order.trackingToken)}>
                  Open Private Tracking
                </a>
              </Notice>
            )}
            {receipt && (
              <section className="panel receipt">
                <div className="eyebrow">THE GOOD FIT / ORDER CONFIRMATION</div>
                <h2>{order.id}</h2>
                <p>
                  {order.type} · {order.status}
                </p>
                <p>Customer: {order.customer?.name}</p>
                {order.type !== "Fabric Sale" && (
                  <p>Expected completion: {date(order.expectedDate)}</p>
                )}
                <p>
                  Agreed total:{" "}
                  {order.price == null ? "Pending Review" : money(order.price)}{" "}
                  · Outstanding:{" "}
                  {balance(order) == null ? "Pending" : money(balance(order))}
                </p>
                <p>
                  Payment transactions: {order.payments.length} · Net received:{" "}
                  {money(netPaid(order.payments))}
                </p>
                {order.collectedAt && (
                  <p>
                    Collected on{" "}
                    {new Date(order.collectedAt).toLocaleString("en-GB")}
                  </p>
                )}
                <button
                  className="button secondary"
                  onClick={() => window.print()}
                >
                  Print Confirmation
                </button>
              </section>
            )}
            <div className="order-detail-layout">
              <div>
                <div
                  className="detail-tabs"
                  role="tablist"
                  aria-label="Order Sections"
                >
                  {tabs.map((t) => (
                    <button
                      role="tab"
                      aria-selected={tab === t}
                      id={"tab-" + t}
                      aria-controls={"panel-" + t}
                      key={t}
                      className={tab === t ? "selected" : ""}
                      onClick={() => setTab(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <section
                  className="panel detail-panel"
                  role="tabpanel"
                  id={"panel-" + tab}
                  aria-labelledby={"tab-" + tab}
                >
                  {tab === "Overview" && (
                    <>
                      <div className="row-between">
                        <h2>A Piece Of The Story</h2>
                        <Badge>{order.status}</Badge>
                      </div>
                      <p>{order.instructions}</p>
                      <dl className="detail-grid">
                        <div>
                          <dt>Customer</dt>
                          <dd>
                            {staff ? (
                              <Link to={"/staff/customers/" + order.customerId}>
                                {order.customer?.name}
                              </Link>
                            ) : (
                              order.customer?.name
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt>Contact</dt>
                          <dd>
                            {order.customer?.phone}
                            <small>{order.customer?.email}</small>
                          </dd>
                        </div>
                        {order.type !== "Fabric Sale" && (
                          <>
                            <div>
                              <dt>Assigned Tailor</dt>
                              <dd>
                                {order.staff.find(
                                  (s) => s.id === order.assignedTo,
                                )?.name || "Awaiting Assignment"}
                              </dd>
                            </div>
                            <div>
                              <dt>Garment Intake</dt>
                              <dd>{order.intakeMethod}</dd>
                            </div>
                            <div>
                              <dt>Design</dt>
                              <dd>
                                {order.design?.name || "Personal Request"}
                              </dd>
                            </div>
                          </>
                        )}
                        <div>
                          <dt>Request Date</dt>
                          <dd>{date(order.createdAt)}</dd>
                        </div>
                      </dl>
                      <hr />
                      <h3>Fabric Requirements</h3>
                      {order.fabricLines.length ? (
                        order.fabricLines.map((line) => (
                          <div className="fabric-line" key={line.id}>
                            <Scissors size={19} />
                            <div>
                              <strong>
                                {
                                  order.fabrics.find(
                                    (f) => f.id === line.fabricId,
                                  )?.name
                                }
                              </strong>
                              <small>
                                {line.quantity} m · {money(line.pricePerMetre)}{" "}
                                / m at order time
                              </small>
                              {staff &&
                                active &&
                                !line.reserved &&
                                !line.consumed &&
                                order.fabrics.find(
                                  (f) => f.id === line.fabricId,
                                )?.available < line.quantity && (
                                  <small role="alert">
                                    Insufficient stock. Restock before approval
                                    or place this request on hold.
                                  </small>
                                )}
                            </div>
                            <Badge>
                              {line.consumed
                                ? "Consumed"
                                : line.reserved
                                  ? "Reserved"
                                  : "Not Reserved"}
                            </Badge>
                          </div>
                        ))
                      ) : (
                        <p className="muted">
                          Customer-supplied fabric or no fabric required.
                        </p>
                      )}
                      {staff && active && (
                        <>
                          <hr />
                          <h3>Add A Work Note</h3>
                          <ActionForm
                            label="Save Work Note"
                            onSubmit={(v) =>
                              orderService.note({ orderId, ...v })
                            }
                            onSuccess={reload}
                          >
                            <Field
                              label="Work Note"
                              name="note"
                              type="textarea"
                              required
                            />
                          </ActionForm>
                        </>
                      )}
                    </>
                  )}
                  {tab === "Measurements" && (
                    <>
                      <MeasurementHistory order={order} />
                      {staff && active && (
                        <>
                          <hr />
                          <h3>Record A New Revision</h3>
                          <ActionForm
                            label="Save Measurements"
                            onSubmit={(v) =>
                              orderService.measurements({ orderId, values: v })
                            }
                            onSuccess={reload}
                          >
                            <div className="measurement-grid">
                              {[
                                "Chest",
                                "Waist",
                                "Shoulder",
                                "Sleeve",
                                "Length",
                              ].map((k) => (
                                <Field
                                  key={k}
                                  label={k + " (cm)"}
                                  name={k}
                                  type="number"
                                  min="0.01"
                                  step="0.01"
                                  defaultValue={
                                    order.measurements.at(-1)?.values[k] || ""
                                  }
                                />
                              ))}
                            </div>
                          </ActionForm>
                        </>
                      )}
                    </>
                  )}
                  {tab === "Fittings" && (
                    <FittingPanel
                      order={order}
                      staff={staff && active}
                      reload={reload}
                    />
                  )}
                  {tab === "Payments" && (
                    <PaymentPanel
                      order={order}
                      senior={senior}
                      reload={reload}
                    />
                  )}
                  {tab === "History" && (
                    <>
                      <h2>Work & Decision History</h2>
                      <ol className="timeline">
                        {order.history
                          .slice()
                          .reverse()
                          .map((h) => (
                            <li key={h.id}>
                              <strong>{h.action}</strong>
                              {h.fromStatus && (
                                <p>
                                  {h.fromStatus} → {h.toStatus}
                                </p>
                              )}
                              {h.note !== h.toStatus && <p>{h.note}</p>}
                              <small>
                                {date(h.time)} ·{" "}
                                {new Date(h.time).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}{" "}
                                {staff &&
                                  " · " +
                                    (order.staff.find((s) => s.id === h.actorId)
                                      ?.name || "Customer")}
                              </small>
                            </li>
                          ))}
                      </ol>
                    </>
                  )}
                </section>
              </div>
              <aside className="detail-aside">
                <div className="panel">
                  <div className="eyebrow">THE NEXT CHAPTER</div>
                  <h3>{order.status}</h3>
                  <p>{nextAction(order)}</p>
                  {order.type !== "Fabric Sale" && (
                    <>
                      <div className="date-card">
                        <small>Expected Completion</small>
                        <strong>{date(order.expectedDate)}</strong>
                      </div>
                      <small className="muted">
                        Dates are manually agreed by the senior tailor.
                      </small>
                    </>
                  )}
                  {!staff && trackable && (
                    <Link
                      className="text-link"
                      to={"/track/" + order.trackingToken}
                    >
                      Open Private Tracking <Link2 size={15} />
                    </Link>
                  )}
                </div>
                {staff && targets.length > 0 && (
                  <div className="panel">
                    <h3>Update Progress</h3>
                    {stages.length > 0 && (
                      <ActionForm
                        label="Save Progress"
                        onSubmit={(v) =>
                          orderService.transition({ orderId, ...v })
                        }
                        onSuccess={reload}
                      >
                        <Field
                          label="Next Stage"
                          name="status"
                          options={stages}
                        />
                      </ActionForm>
                    )}
                    {targets.includes("On Hold") && (
                      <ConfirmButton
                        title="Place This Order On Hold"
                        message="The order will keep its current reservations. Resume it at this stage when the issue is resolved."
                        reasonLabel="Hold Reason"
                        onConfirm={(reason) =>
                          orderService.transition({
                            orderId,
                            status: "On Hold",
                            reason,
                          })
                        }
                        onDone={reload}
                      >
                        Place On Hold
                      </ConfirmButton>
                    )}
                    {targets.includes("Cancelled") && (
                      <ConfirmButton
                        title="Cancel This Order"
                        message="Unused fabric reservations will be released. Consumed fabric and payment records will be retained."
                        reasonLabel="Cancellation Reason"
                        onConfirm={(reason) =>
                          orderService.transition({
                            orderId,
                            status: "Cancelled",
                            reason,
                          })
                        }
                        onDone={reload}
                      >
                        Cancel Order
                      </ConfirmButton>
                    )}
                    {order.fabricLines.some((l) => l.reserved) &&
                      ["In Progress", "Adjustments Required"].includes(
                        order.status,
                      ) && (
                        <ConfirmButton
                          title="Record Fabric Cutting"
                          message="This reduces physical stock and releases this order's reservation. It cannot be deducted again at collection."
                          onConfirm={() => orderService.consume({ orderId })}
                          onDone={reload}
                        >
                          Record Fabric Cut
                        </ConfirmButton>
                      )}
                  </div>
                )}
                {senior && canApprove(order) && (
                  <div className="panel">
                    <h3>Approve This Request</h3>
                    <ActionForm
                      label="Approve & Queue"
                      onSubmit={(v) => orderService.approve({ orderId, ...v })}
                      onSuccess={reload}
                    >
                      <Field
                        label="Agreed Price (USD)"
                        name="price"
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                      />
                      <Field
                        label="Expected Completion Date"
                        name="expectedDate"
                        type="date"
                        min={today()}
                        required
                      />
                      <Field
                        label="Assign Tailor"
                        name="assignedTo"
                        options={options}
                        defaultValue={order.assignedTo || "a2"}
                      />
                    </ActionForm>
                  </div>
                )}
                {senior &&
                  active &&
                  order.expectedDate &&
                  order.type !== "Fabric Sale" && (
                    <div className="panel">
                      <h3>Revise The Agreement</h3>
                      <ActionForm
                        label="Save Agreement Revision"
                        onSubmit={(v) => orderService.revise({ orderId, ...v })}
                        onSuccess={reload}
                      >
                        <Field
                          label="Expected Completion Date"
                          name="expectedDate"
                          type="date"
                          defaultValue={order.expectedDate}
                          required
                        />
                        <Field
                          label="Agreed Price (USD)"
                          name="price"
                          type="number"
                          min="0.01"
                          step="0.01"
                          defaultValue={order.price}
                          required
                        />
                        <Field
                          label="Assigned Tailor"
                          name="assignedTo"
                          options={options}
                          defaultValue={order.assignedTo}
                        />
                        <Field
                          label="Revision Reason"
                          name="reason"
                          type="textarea"
                          required
                        />
                      </ActionForm>
                    </div>
                  )}
                {senior && !order.trackingRevoked && (
                  <div className="panel">
                    <h3>Private Tracking</h3>
                    <p className="muted">
                      Revoke a link when it should no longer provide access.
                    </p>
                    <ConfirmButton
                      title="Revoke Private Tracking"
                      message="Anyone using this link will see a revoked-link notice. Signed-in access is preserved."
                      onConfirm={() => orderService.revoke({ orderId })}
                      onDone={reload}
                    >
                      Revoke Tracking Link
                    </ConfirmButton>
                  </div>
                )}
              </aside>
            </div>
          </>
        )}
      </DataState>
    </div>
  );
}
