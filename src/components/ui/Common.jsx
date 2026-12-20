import { useEffect, useRef, useState, useId } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
  X,
} from "lucide-react";
export function PageHeading({ eyebrow, title, description, children }) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow || "THE GOOD FIT / THE STUDIO"}</div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children}
    </div>
  );
}
export function Badge({ children }) {
  return (
    <span
      className={
        "badge " +
        (/Collected|Approved|Ready For Collection/.test(children)
          ? "green"
          : /Cancelled|Overdue|Adjustments/.test(children)
            ? "red"
            : /Pending|Submitted|Awaiting|Draft|Hold/.test(children)
              ? "amber"
              : "purple")
      }
    >
      {children}
    </span>
  );
}
export function Notice({ error, children }) {
  return (
    <div
      role={error ? "alert" : "status"}
      className={"notice " + (error ? "error" : "success")}
    >
      {error ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
      <span>{children}</span>
    </div>
  );
}
export function Empty({
  title = "Nothing Here Yet",
  text = "Try changing your filters or create your first record.",
  to,
  label,
}) {
  return (
    <div className="empty">
      <span className="empty-icon">✂</span>
      <h3>{title}</h3>
      <p>{text}</p>
      {to && (
        <Link className="button" to={to}>
          {label || "Get Started"} <ArrowUpRight size={16} />
        </Link>
      )}
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" /> Loading the studio...
    </div>
  );
}
export function useData(loader, deps = []) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setError("");
    setData(null);
    loader()
      .then((x) => {
        if (live) setData(x);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [...deps, tick]);
  return { data, error, reload: () => setTick((x) => x + 1) };
}
export function DataState({ data, error, children }) {
  if (error) return <Notice error>{error}</Notice>;
  if (data === null) return <Loading />;
  return children;
}
export function Field({
  label,
  name,
  type = "text",
  options,
  children,
  ...props
}) {
  // Several order tabs contain fields named notes or date. Each label needs its own target.
  const uid = "field-" + useId();
  return (
    <label className="field" htmlFor={uid}>
      <span>{label}</span>
      {options ? (
        <select id={uid} name={name} {...props}>
          {options.map((o) =>
            typeof o === "string" ? (
              <option key={o} value={o}>
                {o}
              </option>
            ) : (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ),
          )}
        </select>
      ) : type === "textarea" ? (
        <textarea id={uid} name={name} rows={3} {...props} />
      ) : (
        <input id={uid} name={name} type={type} {...props} />
      )}
      {children}
    </label>
  );
}
export const formValues = (form) => Object.fromEntries(new FormData(form));
export function ActionForm({
  onSubmit,
  children,
  label = "Save Changes",
  className = "",
  onSuccess,
}) {
  const [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  return (
    <form
      className={"action-form " + className}
      onSubmit={async (e) => {
        e.preventDefault();
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        setError("");
        setSuccess("");
        const form = e.currentTarget;
        try {
          const result = await onSubmit(formValues(form), form);
          setSuccess("Changes saved successfully.");
          onSuccess?.(result);
        } catch (err) {
          setError(err.message);
        } finally {
          setBusy(false);
          lock.current = false;
        }
      }}
    >
      {children}
      {error && <Notice error>{error}</Notice>}
      {success && <Notice>{success}</Notice>}
      <button className="button" disabled={busy} type="submit">
        {busy ? "Saving..." : label} <ArrowUpRight size={16} />
      </button>
    </form>
  );
}
export function ConfirmButton({
  children,
  title = "Confirm This Action",
  message,
  onConfirm,
  className = "button secondary",
  onDone,
  reasonLabel,
}) {
  const dialog = useRef(),
    reason = useRef(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <>
      <button
        className={className}
        onClick={() => {
          setError("");
          if (reason.current) reason.current.value = "";
          dialog.current.showModal();
        }}
      >
        {children}
      </button>
      <dialog
        ref={dialog}
        onClick={(e) => {
          if (e.target === dialog.current && !busy) dialog.current.close();
        }}
      >
        <div className="dialog-heading">
          <h2>{title}</h2>
          <button
            aria-label="Close Dialog"
            className="icon-button"
            onClick={() => dialog.current.close()}
          >
            <X size={20} />
          </button>
        </div>
        <p>{message}</p>
        {reasonLabel && (
          <label className="field">
            <span>{reasonLabel}</span>
            <textarea ref={reason} rows={3} required />
          </label>
        )}
        {error && <Notice error>{error}</Notice>}
        <div className="actions">
          <button
            autoFocus
            className="button secondary"
            disabled={busy}
            onClick={() => dialog.current.close()}
          >
            Go Back
          </button>
          <button
            className="button danger"
            disabled={busy}
            onClick={async () => {
              if (busy) return;
              setBusy(true);
              try {
                await onConfirm(reason.current?.value);
                dialog.current?.close();
                onDone?.();
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Saving..." : "Confirm"}
          </button>
        </div>
      </dialog>
    </>
  );
}
export function Stat({ label, value, detail, icon: Icon }) {
  return (
    <div className="stat">
      <div className="stat-top">
        <span>{label}</span>
        {Icon && <Icon size={19} />}
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}
