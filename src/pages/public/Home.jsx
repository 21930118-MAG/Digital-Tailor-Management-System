import StudioImage from "../../components/ui/StudioImage.jsx";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Scissors,
  Ruler,
  Layers3,
  Check,
  MoveRight,
} from "lucide-react";
export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="gold-line" /> THE ART OF A PERFECT FIT
          </div>
          <h1>
            Made For You.
            <br />
            <em>Down To The</em>
            <br />
            Last Stitch.
          </h1>
          <p>
            From a piece you've imagined to one you already love. Thoughtful
            tailoring, beautiful fabrics, and a fit that feels like you.
          </p>
          <div className="actions">
            <Link className="button" to="/request-order">
              Start Your Story <ArrowUpRight size={17} />
            </Link>
            <Link className="text-link" to="/designs">
              Explore Our Designs <MoveRight size={18} />
            </Link>
          </div>
          <div className="hero-trust">
            <span className="mini-scissors">
              <Scissors size={25} />
            </span>
            <div>
              <strong>A Personal Touch. A Perfect Fit.</strong>
              <small>Crafted with care at our Beirut studio.</small>
            </div>
          </div>
        </div>
        <div className="hero-visual">
          <StudioImage
            src="/images/hero.jpg"
            alt="Tailoring tools and carefully chosen fabric on a studio worktable"
          />
          <div className="hero-tag">
            <span className="gold-dot" /> CRAFTED WITH INTENTION
          </div>
          <div className="floating-note">
            <Ruler size={27} />
            <div>
              <strong>Your Fit, Reimagined.</strong>
              <small>Precision in every measurement.</small>
            </div>
            <span>✦</span>
          </div>
          <span className="hero-vertical">THE GOOD FIT WAY / EST. 2018</span>
        </div>
      </section>
      <section className="promise-strip">
        <span>
          <Check size={17} /> Made-To-Measure Craftsmanship
        </span>
        <span>
          <Check size={17} /> Carefully Selected Fabrics
        </span>
        <span>
          <Check size={17} /> Personal, From Start To Finish
        </span>
      </section>
      <section className="section services-preview">
        <div className="section-heading">
          <div>
            <div className="eyebrow">A LITTLE CRAFT. A LOT OF CARE.</div>
            <h2>
              Good Clothes Deserve
              <br />A Great Fit.
            </h2>
          </div>
          <p>
            Something new, something renewed, or the perfect fabric to begin.
            Let's make it yours.
          </p>
        </div>
        <div className="service-grid">
          {[
            [
              Scissors,
              "01",
              "Custom Tailoring",
              "Your vision, brought to life. Pieces made around your measurements and your style.",
              "/request-order",
            ],
            [
              Ruler,
              "02",
              "Repairs & Alterations",
              "A second chapter for your favourites. Thoughtful adjustments that make all the difference.",
              "/request-order?type=repair",
            ],
            [
              Layers3,
              "03",
              "Fabrics By The Metre",
              "Find your starting point in our carefully selected collection of quality fabrics.",
              "/fabrics",
            ],
          ].map(([Icon, n, title, text, to]) => (
            <Link className="service-card" to={to} key={n}>
              <div>
                <span className="service-icon">
                  <Icon size={26} strokeWidth={1.5} />
                </span>
                <small>{n}</small>
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
              <span className="text-link">
                Explore Service <ArrowUpRight size={17} />
              </span>
            </Link>
          ))}
        </div>
      </section>
      <section className="studio-banner">
        <div>
          <div className="eyebrow">YOUR PIECE, EVERY STEP OF THE WAY</div>
          <h2>
            A Little Less Wondering.
            <br />A Lot More Looking Forward.
          </h2>
          <p>
            Follow your order's journey from the first stitch to the final
            fitting.
          </p>
        </div>
        <Link className="button light" to="/track">
          Track Your Order <ArrowUpRight size={18} />
        </Link>
      </section>
    </>
  );
}
