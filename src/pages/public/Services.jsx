import { Link } from "react-router-dom";
import { studioAddress } from "../../utils/studio.js";
import { ArrowUpRight, Scissors, Ruler, Layers3 } from "lucide-react";
import { PageHeading } from "../../components/ui/Common.jsx";
export default function Services() {
  return (
    <div className="page-container">
      <PageHeading
        eyebrow="OUR CRAFT, YOUR STORY"
        title="Our Services"
        description="Thoughtful work for the clothes you love and the pieces you've yet to imagine."
      />
      <div className="service-grid">
        {[
          [
            Scissors,
            "Custom Tailoring",
            "Choose a design or bring your own idea. Share your measurements and fabric preference. Our senior tailor will review your request and personally agree the price and completion date.",
            "/request-order",
            "Request Tailoring",
          ],
          [
            Ruler,
            "Repairs & Alterations",
            "Hems, seams, resizing, and everyday repairs. Drop your garment at the studio or choose optional mail intake. Mailed pieces are inspected after arrival.",
            "/request-order?type=repair",
            "Request A Repair",
          ],
          [
            Layers3,
            "Fabric Purchases",
            "Choose quality fabric by the metre, including fractional quantities. Reserve online and pay at the shop when you collect your fabric.",
            "/fabrics",
            "Browse Fabrics",
          ],
        ].map(([Icon, title, text, to, label]) => (
          <article className="panel service-detail" key={title}>
            <Icon className="purple-icon" size={35} />
            <h2>{title}</h2>
            <p>{text}</p>
            <Link className="button" to={to}>
              {label}
              <ArrowUpRight size={17} />
            </Link>
          </article>
        ))}
      </div>
      <div className="panel visit-panel">
        <h2>Visit The Studio</h2>
        <p>{studioAddress} · Monday to Saturday, 9:00 am to 6:00 pm</p>
        <p className="muted">
          Fictional address and contact details for this project. No delivery or
          online payment is processed.
        </p>
      </div>
    </div>
  );
}
