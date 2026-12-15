import { Link } from "react-router-dom";
import { ShieldX, Compass } from "lucide-react";
export function AccessDenied() {
  return (
    <div className="utility-page">
      <ShieldX size={50} />
      <div className="eyebrow">A DIFFERENT PART OF THE STUDIO</div>
      <h1>Access Denied</h1>
      <p>Your account does not have permission to open this page.</p>
      <Link className="button" to="/">
        Back To Home
      </Link>
    </div>
  );
}
export function NotFound() {
  return (
    <div className="utility-page">
      <Compass size={50} />
      <div className="eyebrow">A LOOSE THREAD</div>
      <h1>Page Not Found</h1>
      <p>We couldn't find this page. Let's bring you back to the studio.</p>
      <Link className="button" to="/">
        Back To Home
      </Link>
    </div>
  );
}
