import { staffService } from "../../services/staffService.js";
import { Link } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext.jsx";
import {
  PageHeading,
  useData,
  DataState,
  Field,
  ActionForm,
  Badge,
  ConfirmButton,
} from "../../components/ui/Common.jsx";
export default function StaffManagement() {
  const { data, error, reload } = useData(staffService.list);
  const { account, refreshAccount } = useAuth();
  async function saveAccess(person, changes) {
    await staffService.save({
      id: person.id,
      role: person.role,
      active: person.active,
      ...changes,
    });
    if (account.id === person.id) await refreshAccount();
  }
  return (
    <>
      <PageHeading
        eyebrow="THE PEOPLE WHO MAKE IT POSSIBLE"
        title="Our Studio Team"
        description="Give each tailor the right access, while keeping every piece of history."
      />
      <DataState data={data} error={error}>
        <div className="two-column">
          <section className="panel">
            <h2>Staff Accounts</h2>
            {(data || []).map((a) => (
              <div className="staff-account" key={a.id}>
                <div className="row-between">
                  <div>
                    <h3>{a.name}</h3>
                    <p>{a.email}</p>
                  </div>
                  <Badge>{a.active ? "Active" : "Inactive"}</Badge>
                </div>
                {!a.active && a.openOrders?.length > 0 && (
                  <div className="subtle-box">
                    Review open assignments
                    {a.openOrders.map((id) => (
                      <Link
                        key={id}
                        className="table-link"
                        to={"/staff/orders/" + id}
                      >
                        {" "}
                        {id}{" "}
                      </Link>
                    ))}
                  </div>
                )}
                <ActionForm
                  label="Update Role"
                  onSubmit={(v) => saveAccess(a, { role: v.role })}
                  onSuccess={reload}
                >
                  <Field
                    label={"Role For " + a.name}
                    name="role"
                    options={[
                      { value: "helper", label: "Helper Tailor" },
                      { value: "senior", label: "Senior Tailor / Admin" },
                    ]}
                    defaultValue={a.role}
                  />
                </ActionForm>
                <ConfirmButton
                  title={
                    a.active
                      ? "Deactivate Staff Account"
                      : "Activate Staff Account"
                  }
                  message="Historical orders and account references are retained. The final active senior cannot be deactivated or demoted."
                  onConfirm={() => saveAccess(a, { active: !a.active })}
                  onDone={reload}
                >
                  {a.active ? "Deactivate Account" : "Activate Account"}
                </ConfirmButton>
              </div>
            ))}
          </section>
          <section className="panel">
            <h2>Welcome A New Tailor</h2>
            <ActionForm
              label="Create Staff Account"
              onSubmit={(v) =>
                staffService.save({ ...v, active: v.status === "Active" })
              }
              onSuccess={reload}
            >
              <Field label="Full Name" name="name" required />
              <Field label="Email Address" name="email" type="email" required />
              <Field
                label="Temporary Password"
                name="password"
                type="password"
                minLength={8}
                required
              />
              <Field
                label="Staff Role"
                name="role"
                options={[
                  { value: "helper", label: "Helper Tailor" },
                  { value: "senior", label: "Senior Tailor / Admin" },
                ]}
              />
              <Field
                label="Account Status"
                name="status"
                options={["Active", "Inactive"]}
              />
            </ActionForm>
            <div className="subtle-box">
              The final active senior account is protected. Deactivated accounts
              remain linked to their historical work.
            </div>
          </section>
        </div>
      </DataState>
    </>
  );
}
