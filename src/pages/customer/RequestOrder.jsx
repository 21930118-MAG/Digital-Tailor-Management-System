import StudioImage from "../../components/ui/StudioImage.jsx";
import { studioAddress } from "../../utils/studio.js";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useState } from "react";
import { catalogService } from "../../services/catalogService.js";
import { customerService } from "../../services/customerService.js";
import { orderService } from "../../services/orderService.js";
import { useAuth } from "../../contexts/AuthContext.jsx";
import {
  PageHeading,
  ActionForm,
  Field,
  useData,
  DataState,
  Notice,
} from "../../components/ui/Common.jsx";
import { money, lineTotal } from "../../utils/formatters.js";
const measures = ["Chest", "Waist", "Shoulder", "Sleeve", "Length"];
export default function RequestOrder({ staff = false }) {
  const { account } = useAuth(),
    [params] = useSearchParams(),
    navigate = useNavigate();
  const [type, setType] = useState(
      params.get("type") === "repair"
        ? "Repair Or Alteration"
        : "Custom Tailoring",
    ),
    [newContact, setNewContact] = useState(false),
    [customerId, setCustomerId] = useState(""),
    [fabricId, setFabricId] = useState(""),
    [quantity, setQuantity] = useState("2.5"),
    [handover, setHandover] = useState(false),
    [copied, setCopied] = useState(null),
    [requestKey] = useState(() => crypto.randomUUID()),
    [created, setCreated] = useState(null);
  const { data, error } = useData(
    async () => ({
      catalog: await catalogService.get(),
      customers: staff ? await customerService.list() : [],
    }),
    [staff],
  );
  const fabric = data?.catalog.fabrics.find((f) => f.id === fabricId);
  const priorOrders =
    data?.customers
      .find((c) => c.id === customerId)
      ?.orders.filter((o) => o.measurements.length) || [];
  return (
    <div className={staff ? "" : "page-container"}>
      <PageHeading
        eyebrow={
          staff ? "ORDERS / A PERSONAL WELCOME" : "LET’S MAKE SOMETHING YOURS"
        }
        title={staff ? "New Shop Order" : "Start Your Story"}
        description={
          staff
            ? "Capture a shop visit, even when the customer has no online account."
            : "Tell us what you have in mind. We will take it from here."
        }
      />
      {!staff && !account ? (
        <div className="panel">
          <h2>A Personal Space For Your Request</h2>
          <p>
            Please sign in or create a customer account before submitting your
            request.
          </p>
          <Link
            className="button"
            to="/login"
            state={{
              from:
                "/request-order" +
                (params.toString() ? "?" + params.toString() : ""),
            }}
          >
            Sign In To Continue
          </Link>
        </div>
      ) : !staff && account.role !== "customer" ? (
        <Notice error>
          Use New Shop Order in your staff workspace to record an intake.
        </Notice>
      ) : created ? (
        <div className="panel confirmation">
          <div className="eyebrow">A NEW CHAPTER</div>
          <h2>
            {created.status === "Collected"
              ? "Counter Sale Complete."
              : created.status === "Awaiting Garment"
                ? "Awaiting Garment"
                : created.status === "Draft"
                  ? "Your Intake Draft Is Saved."
                  : "Your Request Is With The Studio."}
          </h2>
          <p>
            Reference <strong>{created.id}</strong>.{" "}
            {created.status === "Collected"
              ? `${money(created.price)} paid. Fabric handed over.`
              : created.type === "Fabric Sale"
                ? "Fabric is reserved for collection."
                : "The agreed price and expected completion date will be set by the senior tailor after review."}
          </p>
          <Link
            className="button"
            to={(staff ? "/staff/orders/" : "/my-orders/") + created.id}
          >
            View Order Details
          </Link>
          <div>
            <Link className="text-link" to={"/track/" + created.trackingToken}>
              Open Private Tracking
            </Link>
          </div>
        </div>
      ) : (
        <DataState data={data} error={error}>
          {data && (
            <div className="request-layout">
              <div className="panel">
                <ActionForm
                  label={
                    staff && account.role === "helper"
                      ? "Save Intake Draft"
                      : type === "Fabric Sale"
                        ? "Confirm Counter Sale"
                        : "Submit Request"
                  }
                  onSubmit={async (values) => {
                    const measurements = Object.fromEntries(
                      measures
                        .map((k) => [k, values["measurement" + k]])
                        .filter(([, v]) => v !== undefined),
                    );
                    const input = {
                      type,
                      idempotencyKey: requestKey,
                      handover:
                        type === "Fabric Sale" && handover
                          ? {
                              method: values.method,
                              reference: values.reference,
                            }
                          : undefined,
                      customerId: values.customerId,
                      designId: values.designId,
                      garment: values.garment,
                      intakeMethod: values.intakeMethod,
                      instructions: values.instructions,
                      measurements,
                      fabricLines: values.fabricId
                        ? [
                            {
                              fabricId: values.fabricId,
                              quantity: values.quantity,
                            },
                          ]
                        : [],
                    };
                    if (staff && newContact)
                      input.newCustomer = {
                        name: values.name,
                        email: values.email,
                        phone: values.phone,
                        notes: values.contactNotes,
                      };
                    const o = await orderService.create(input);
                    setCreated(o);
                    window.scrollTo(0, 0);
                  }}
                >
                  {staff && (
                    <>
                      <h2>Customer Details</h2>
                      <div className="filter-tabs">
                        <button
                          type="button"
                          className={!newContact ? "selected" : ""}
                          onClick={() => setNewContact(false)}
                        >
                          Existing Customer
                        </button>
                        <button
                          type="button"
                          className={newContact ? "selected" : ""}
                          onClick={() => {
                            setNewContact(true);
                            setCustomerId("");
                            setCopied(null);
                          }}
                        >
                          New Contact
                        </button>
                      </div>
                      {newContact ? (
                        <div className="form-grid">
                          <Field label="Customer Name" name="name" required />
                          <Field
                            label="Email Address"
                            name="email"
                            type="email"
                          />
                          <Field label="Phone" name="phone" type="tel" />
                          <Field label="Contact Notes" name="contactNotes" />
                        </div>
                      ) : (
                        <Field
                          label="Choose Customer"
                          name="customerId"
                          value={customerId}
                          onChange={(e) => {
                            setCustomerId(e.target.value);
                            setCopied(null);
                          }}
                          options={[
                            { value: "", label: "Select A Customer" },
                            ...data.customers.map((c) => ({
                              value: c.id,
                              label: c.name + " · " + (c.phone || c.email),
                            })),
                          ]}
                          required
                        />
                      )}
                      <p className="muted">
                        {newContact &&
                          "Enter a phone number or email address. "}
                        Saving a contact does not create a login.
                      </p>
                      <hr />
                    </>
                  )}
                  <h2>{staff ? "Intake Details" : "Your Request"}</h2>
                  <Field
                    label="Service Type"
                    name="type"
                    value={type}
                    onChange={(e) => {
                      setType(e.target.value);
                      setHandover(false);
                      setFabricId("");
                    }}
                    options={[
                      "Custom Tailoring",
                      "Repair Or Alteration",
                      ...(staff && account.role === "senior"
                        ? ["Fabric Sale"]
                        : []),
                    ]}
                  />
                  {type === "Custom Tailoring" && (
                    <>
                      <Field
                        label="Design Inspiration"
                        name="designId"
                        defaultValue={params.get("design") || ""}
                        options={[
                          { value: "", label: "My Own Idea" },
                          ...data.catalog.designs.map((d) => ({
                            value: d.id,
                            label: d.name,
                          })),
                        ]}
                      />
                      <Field
                        label="Garment"
                        name="garment"
                        placeholder="e.g. A relaxed single-breasted blazer"
                        required
                      />
                      <h3>Measurements In Centimetres</h3>
                      <p className="muted">
                        Optional starting measurements. We can confirm them at
                        the studio.
                      </p>
                      {!!priorOrders.length && (
                        <Field
                          label="Copy Measurements From"
                          name="copyFrom"
                          value={copied?.id || ""}
                          options={[
                            {
                              value: "",
                              label: "Start With Blank Measurements",
                            },
                            ...priorOrders.map((o) => ({
                              value: o.id,
                              label: o.id + " · " + o.garment,
                            })),
                          ]}
                          onChange={(e) =>
                            setCopied(
                              priorOrders.find((o) => o.id === e.target.value),
                            )
                          }
                        />
                      )}
                      <div
                        className="measurement-grid"
                        key={customerId + "-" + (copied?.id || "new")}
                      >
                        {measures.map((k) => (
                          <Field
                            key={k}
                            label={k + " (cm)"}
                            name={"measurement" + k}
                            defaultValue={
                              copied?.measurements.at(-1)?.values[k] || ""
                            }
                            type="number"
                            step="0.01"
                            min="0.01"
                          />
                        ))}
                      </div>
                    </>
                  )}
                  {type === "Repair Or Alteration" && (
                    <>
                      <Field
                        label="Garment To Repair"
                        name="garment"
                        placeholder="e.g. Wool coat"
                        required
                      />
                      <Field
                        label="Garment Intake"
                        name="intakeMethod"
                        options={["Shop Drop-Off", "Mail"]}
                      />
                      <div className="subtle-box">
                        For mailed repairs, send your garment to {studioAddress}{" "}
                        and include your order reference. Staff will record its
                        arrival before inspection and approval. Mailing is
                        optional and arranged by you.
                      </div>
                    </>
                  )}
                  {type !== "Repair Or Alteration" && (
                    <>
                      <h3>
                        {type === "Fabric Sale"
                          ? "Fabric Selection"
                          : "Fabric Preference"}
                      </h3>
                      <div className="form-grid">
                        <Field
                          label="Fabric"
                          name="fabricId"
                          value={fabricId}
                          onChange={(e) => setFabricId(e.target.value)}
                          required={type === "Fabric Sale"}
                          options={[
                            {
                              value: "",
                              label:
                                type === "Fabric Sale"
                                  ? "Choose Fabric"
                                  : "Customer-Supplied / Discuss At Studio",
                            },
                            ...data.catalog.fabrics.map((f) => ({
                              value: f.id,
                              label: `${f.name} · ${money(f.price)}/m · ${f.available} m available`,
                            })),
                          ]}
                        />
                        <Field
                          label="Required Metres"
                          name="quantity"
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={quantity}
                          onChange={(e) => setQuantity(e.target.value)}
                          disabled={!fabric}
                          required
                        />
                      </div>
                      {fabric && Number(quantity) > fabric.available && (
                        <Notice error>
                          {type === "Fabric Sale"
                            ? "Reduce the quantity to the available stock."
                            : "The senior must review this shortage before approving the order."}
                        </Notice>
                      )}
                      {type === "Fabric Sale" && (
                        <>
                          {fabric && Number(quantity) > 0 && (
                            <h3>
                              Sale Total ·{" "}
                              {money(
                                lineTotal({
                                  quantity,
                                  pricePerMetre: fabric.price,
                                }),
                              )}
                            </h3>
                          )}
                          <label className="checkbox">
                            <input
                              type="checkbox"
                              checked={handover}
                              onChange={(e) => setHandover(e.target.checked)}
                            />
                            Record Full Payment And Hand Over Now
                          </label>
                          {handover && (
                            <div className="form-grid">
                              <Field
                                label="Payment Method"
                                name="method"
                                options={["Cash", "Card", "Bank Transfer"]}
                              />
                              <Field
                                label="Receipt Reference"
                                name="reference"
                              />
                            </div>
                          )}
                        </>
                      )}
                    </>
                  )}
                  {type !== "Fabric Sale" && (
                    <Field
                      label={
                        type === "Custom Tailoring"
                          ? "Your Instructions"
                          : "Requested Repair Work"
                      }
                      name="instructions"
                      type="textarea"
                      placeholder="Share the details that matter to you..."
                      required
                    />
                  )}
                  <div className="subtle-box">
                    {type === "Fabric Sale"
                      ? handover
                        ? "Confirm only after receiving full payment. The sale will deduct stock and close the order."
                        : "Reserve this fabric for collection and payment at the shop."
                      : "Price and completion date stay pending until the senior tailor manually approves this request."}
                  </div>
                </ActionForm>
              </div>
              <aside className="request-aside">
                <StudioImage
                  src={
                    type === "Fabric Sale"
                      ? fabric?.image || "/images/linen.jpg"
                      : "/images/blazer.jpg"
                  }
                  alt={
                    type === "Fabric Sale"
                      ? fabric?.name || "Studio fabric"
                      : "A thoughtfully tailored jacket"
                  }
                />
                <div className="panel">
                  <div className="eyebrow">THE GOOD FIT WAY</div>
                  {type === "Fabric Sale" ? (
                    <>
                      <h3>Counter Sale</h3>
                      <p>
                        {fabric
                          ? `${fabric.name} · ${money(fabric.price)} per metre. ${fabric.available} m available.`
                          : "Select a fabric to see its price and available metres."}
                      </p>
                      <p>
                        {handover
                          ? "Full payment and collection will be recorded together."
                          : "Fabric will be reserved until the customer pays and collects it."}
                      </p>
                    </>
                  ) : (
                    <>
                      <h3>Personal, At Every Step.</h3>
                      <ol className="step-list">
                        <li>Share Your Idea</li>
                        <li>Review With Your Tailor</li>
                        <li>Fit, Refine & Collect</li>
                      </ol>
                      <p>
                        Your measurements belong to this order. Future changes
                        will preserve earlier records.
                      </p>
                    </>
                  )}
                </div>
              </aside>
            </div>
          )}
        </DataState>
      )}
    </div>
  );
}
