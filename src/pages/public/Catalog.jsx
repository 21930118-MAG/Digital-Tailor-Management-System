import StudioImage from "../../components/ui/StudioImage.jsx";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Search, ArrowUpRight, ShoppingBag } from "lucide-react";
import { catalogService } from "../../services/catalogService.js";
import { useCart } from "../../contexts/CartContext.jsx";
import {
  PageHeading,
  useData,
  DataState,
  Field,
  Notice,
  Empty,
} from "../../components/ui/Common.jsx";
import { money } from "../../utils/formatters.js";
function FabricCard({ fabric }) {
  const { add } = useCart(),
    [quantity, setQuantity] = useState("2.5"),
    [message, setMessage] = useState(""),
    [error, setError] = useState(false);
  return (
    <article className="catalog-card">
      <div className="catalog-image">
        <StudioImage
          src={fabric.image}
          alt={`${fabric.color} ${fabric.material.toLowerCase()} fabric texture`}
        />
        <span className="image-label">{fabric.material}</span>
      </div>
      <div className="catalog-copy">
        <div className="row-between">
          <h2>{fabric.name}</h2>
          <strong>
            {money(fabric.price)}
            <small> / m</small>
          </strong>
        </div>
        <p>{fabric.description}</p>
        <div className="stock-label">
          <span
            className={
              fabric.available <= fabric.threshold ? "gold-dot" : "green-dot"
            }
          />
          {fabric.available} m Available <span>· {fabric.color}</span>
        </div>
        <form
          className="fabric-add"
          onSubmit={(e) => {
            e.preventDefault();
            try {
              add(fabric, quantity);
              setMessage(`${quantity} m added to your cart.`);
              setError(false);
            } catch (err) {
              setMessage(err.message);
              setError(true);
            }
          }}
        >
          <Field
            label="Metres"
            name={"quantity-" + fabric.id}
            type="number"
            min="0.01"
            step="0.01"
            max={fabric.available}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
          <button className="button" disabled={fabric.available <= 0}>
            <ShoppingBag size={16} /> Add To Cart
          </button>
        </form>
        {message && (
          <Notice error={error}>
            {message} {!error && <Link to="/cart">View Cart</Link>}
          </Notice>
        )}
      </div>
    </article>
  );
}
export default function Catalog({ kind }) {
  const { data, error } = useData(catalogService.get),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("All");
  const fabric = kind === "fabrics";
  const records = data?.[kind] || [];
  const filters = [
    "All",
    ...new Set(records.map((x) => (fabric ? x.material : x.category))),
  ];
  const shown = records.filter(
    (x) =>
      (filter === "All" || (fabric ? x.material : x.category) === filter) &&
      `${x.name} ${x.description} ${x.color || ""}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <div className="page-container">
      <PageHeading
        eyebrow={
          fabric
            ? "THE FOUNDATION OF SOMETHING BEAUTIFUL"
            : "CONSIDERED DESIGNS, PERSONAL DETAILS"
        }
        title={fabric ? "The Fabric Collection" : "Find Your Next Favourite"}
        description={
          fabric
            ? "Feel the possibilities. Quality fabrics, available by the metre."
            : "A little inspiration for a piece that is entirely yours."
        }
      />
      <div className="catalog-toolbar">
        <div className="filter-tabs" aria-label="Catalog Filters">
          {filters.map((f) => (
            <button
              className={filter === f ? "selected" : ""}
              onClick={() => setFilter(f)}
              key={f}
            >
              {f === "All" ? "All " + (fabric ? "Fabrics" : "Designs") : f}
            </button>
          ))}
        </div>
        <label className="search-field">
          <Search size={18} />
          <input
            aria-label="Search Catalog"
            placeholder={fabric ? "Search fabrics..." : "Find a design..."}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <DataState data={data} error={error}>
        {shown.length ? (
          <div className="catalog-grid">
            {shown.map((x) =>
              fabric ? (
                <FabricCard fabric={x} key={x.id} />
              ) : (
                <article className="catalog-card" key={x.id}>
                  <Link
                    to={"/request-order?design=" + x.id}
                    className="catalog-image"
                  >
                    <StudioImage src={x.image} alt={x.name} />
                    <span className="image-label">{x.category}</span>
                  </Link>
                  <div className="catalog-copy">
                    <h2>{x.name}</h2>
                    <p>{x.description}</p>
                    <Link
                      className="text-link"
                      to={"/request-order?design=" + x.id}
                    >
                      Make It Yours <ArrowUpRight size={17} />
                    </Link>
                  </div>
                </article>
              ),
            )}
          </div>
        ) : (
          <Empty title="No Pieces Found" />
        )}
      </DataState>
    </div>
  );
}
