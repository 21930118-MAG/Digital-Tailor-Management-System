import { useState } from "react";
import { apiConfig } from "../../services/apiClient.js";
import { useParams, useNavigate } from "react-router-dom";
import { PackageCheck } from "lucide-react";
import { orderService } from "../../services/orderService.js";
import {
  PageHeading,
  ActionForm,
  Field,
  useData,
  DataState,
  Badge,
} from "../../components/ui/Common.jsx";
import { nextAction } from "../../utils/orderRules.js";
import { date } from "../../utils/formatters.js";
import { trackingCodeFromInput } from "../../utils/trackingLinks.js";
export default function Tracking() {
  const { token } = useParams(),
    navigate = useNavigate();
  const { data, error } = useData(
    () => (token ? orderService.track(token) : Promise.resolve(false)),
    [token],
  );
  return (
    <div className="page-container narrow">
      <PageHeading
        eyebrow="EVERY STITCH HAS A STORY"
        title="Follow Your Piece"
        description="A little glimpse of where your order is and what comes next."
      />
      <div className="panel">
        <PackageCheck size={32} className="purple-icon" />
        <h2>Your Private Order Link</h2>
        <ActionForm
          key={token || "entry"}
          label="Track My Order"
          onSubmit={(v) => {
            const value = trackingCodeFromInput(v.token);
            navigate("/track/" + encodeURIComponent(value));
          }}
        >
          <Field
            label="Tracking Code Or Private Link"
            name="token"
            defaultValue={token || ""}
            placeholder="Enter your private tracking code"
            required
          />
        </ActionForm>
        {!token && apiConfig.useMock && (
          <p className="muted">
            Try demo code <code>private-at-1001-7f9c</code>. Only a limited
            order summary is shown here.
          </p>
        )}
      </div>
      {token && (
        <DataState data={data} error={error}>
          {data && (
            <div className="panel tracking-result">
              <div className="row-between">
                <h2>{data.id}</h2>
                <Badge>{data.status}</Badge>
              </div>
              <p>{data.type}</p>
              {data.type !== "Fabric Sale" && (
                <div className="date-card">
                  <small>Expected Completion</small>
                  <strong>{date(data.expectedDate)}</strong>
                </div>
              )}
              <h3>Your Next Step</h3>
              <p>{nextAction(data)}</p>
              <h3>Order Progress</h3>
              <ol className="timeline">
                {data.history.map((h, i) => (
                  <li key={i}>
                    <strong>{h.action}</strong>
                    <small>{date(h.time)}</small>
                  </li>
                ))}
              </ol>
              {data.fittings.length > 0 && (
                <>
                  <h3>Fitting Visits</h3>
                  {data.fittings.map((f, i) => (
                    <p key={i}>
                      {date(f.date)} · {f.time} · {f.outcome}
                    </p>
                  ))}
                </>
              )}
            </div>
          )}
        </DataState>
      )}
    </div>
  );
}
