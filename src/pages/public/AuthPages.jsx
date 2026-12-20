import StudioImage from "../../components/ui/StudioImage.jsx";
import { showDemoAccounts } from "../../services/apiClient.js";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { ActionForm, Field } from "../../components/ui/Common.jsx";
import { Scissors, ArrowUpRight } from "lucide-react";
export default function AuthPage({ register = false }) {
  const auth = useAuth(),
    navigate = useNavigate(),
    location = useLocation();
  const redirect = (a) =>
    navigate(
      location.state?.from || (a.role === "customer" ? "/my-orders" : "/staff"),
    );
  return (
    <div className="auth-layout">
      <div className="auth-story">
        <StudioImage
          src="/images/hero.jpg"
          alt="Tools of the tailoring craft"
        />
        <div>
          <Scissors size={35} />
          <h2>
            A Perfect Fit
            <br />
            Starts Here.
          </h2>
          <p>A personal space for every piece of your story.</p>
        </div>
      </div>
      <div className="auth-form">
        <div className="eyebrow">WELCOME TO THE GOOD FIT</div>
        <h1>
          {register ? "Make Yourself At Home." : "Good To See You Again."}
        </h1>
        <p>
          {register
            ? "Create your customer account to begin."
            : "Sign in to follow your orders or step into the studio."}
        </p>
        <ActionForm
          key={String(register)}
          label={register ? "Create Account" : "Sign In"}
          onSubmit={(values) =>
            register ? auth.register(values) : auth.login(values)
          }
          onSuccess={redirect}
        >
          {register && (
            <>
              <Field
                label="Full Name"
                name="name"
                autoComplete="name"
                required
              />
              <Field label="Phone" name="phone" type="tel" autoComplete="tel" />
            </>
          )}
          <Field
            label="Email Address"
            name="email"
            type="email"
            autoComplete="email"
            required
          />
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            minLength={register ? 8 : undefined}
            required
          />
        </ActionForm>
        <p className="auth-switch">
          {register ? "Already part of the studio?" : "New to The Good Fit?"}{" "}
          <Link to={register ? "/login" : "/register"} state={location.state}>
            {register ? "Sign In" : "Create An Account"}
          </Link>
        </p>
        {!register && showDemoAccounts && (
          <div className="demo-access">
            <div className="eyebrow">EXPLORE THE DEMO</div>
            <p>
              Fictional accounts. Password: <code>Tailor123!</code>
            </p>
            {[
              [
                "customer",
                "Customer",
                "Browse, request, and follow your orders",
              ],
              [
                "helper",
                "Helper Tailor",
                "Intake, measurements, and assigned work",
              ],
              [
                "senior",
                "Senior Tailor / Admin",
                "Approve, manage, and run the studio",
              ],
            ].map(([role, title, text]) => (
              <ActionForm
                className="demo-form"
                key={role}
                label={"Enter As " + title}
                onSubmit={() =>
                  auth.login({
                    email: role + "@thegoodfit.demo",
                    password: "Tailor123!",
                  })
                }
                onSuccess={redirect}
              >
                <div>
                  <strong>{title}</strong>
                  <small>{text}</small>
                </div>
              </ActionForm>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
