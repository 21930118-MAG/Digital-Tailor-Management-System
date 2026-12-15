import StudioImage from "../../components/ui/StudioImage.jsx";
import { useState } from "react";
import { catalogService } from "../../services/catalogService.js";
import {
  PageHeading,
  useData,
  DataState,
  Field,
  ActionForm,
  ConfirmButton,
  Badge,
} from "../../components/ui/Common.jsx";
export default function DesignManagement() {
  const { data, error, reload } = useData(catalogService.manage),
    [editing, setEditing] = useState(null);
  const refresh = () => {
    setEditing(null);
    reload();
  };
  return (
    <>
      <PageHeading
        eyebrow="INSPIRATION, CURATED"
        title="The Design Library"
        description="Build a collection that feels like your studio."
      />
      <DataState data={data} error={error}>
        <div className="two-column">
          <section className="panel">
            <h2>The Collection</h2>
            {(data || []).map((d) => (
              <div className="design-admin-row" key={d.id}>
                <StudioImage src={d.image} alt={d.name} />
                <div>
                  <h3>{d.name}</h3>
                  <p>{d.category}</p>
                  <Badge>
                    {d.archived
                      ? "Archived"
                      : d.published
                        ? "Published"
                        : "Unpublished"}
                  </Badge>
                </div>
                <div className="stack-actions">
                  <button
                    className="button small secondary"
                    onClick={() => setEditing(d)}
                  >
                    Edit Design
                  </button>
                  <ConfirmButton
                    title={
                      d.archived ? "Restore This Design" : "Archive This Design"
                    }
                    message={
                      d.archived
                        ? "Restore the design to the studio library."
                        : "The design will be removed from the public catalog. Historical orders retain their reference."
                    }
                    onConfirm={() =>
                      catalogService.save({ ...d, archived: !d.archived })
                    }
                    onDone={refresh}
                  >
                    {d.archived ? "Restore" : "Archive"}
                  </ConfirmButton>
                </div>
              </div>
            ))}
          </section>
          <section className="panel">
            <h2>{editing ? "Edit Design" : "A New Design"}</h2>
            <ActionForm
              key={editing?.id || "new"}
              label="Save Design"
              onSubmit={(v) =>
                catalogService.save({
                  ...v,
                  id: editing?.id,
                  published: v.published === "on",
                  archived: editing?.archived || false,
                })
              }
              onSuccess={refresh}
            >
              <Field
                label="Design Name"
                name="name"
                defaultValue={editing?.name || ""}
                required
              />
              <Field
                label="Category"
                name="category"
                defaultValue={editing?.category || "Everyday Wear"}
                options={["Everyday Wear", "Suits & Jackets", "Occasionwear"]}
              />
              <Field
                label="Description"
                name="description"
                type="textarea"
                defaultValue={editing?.description || ""}
                required
              />
              <Field
                label="Local Image Path"
                name="image"
                defaultValue={editing?.image || "/images/blazer.jpg"}
                required
              />
              <label className="checkbox">
                <input
                  type="checkbox"
                  name="published"
                  defaultChecked={editing?.published ?? true}
                />
                Publish In The Customer Catalog
              </label>
            </ActionForm>
            {editing && (
              <button className="text-link" onClick={() => setEditing(null)}>
                Cancel Editing
              </button>
            )}
          </section>
        </div>
      </DataState>
    </>
  );
}
