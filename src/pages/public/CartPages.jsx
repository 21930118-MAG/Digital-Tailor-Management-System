import StudioImage from "../../components/ui/StudioImage.jsx";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Trash2, ArrowUpRight, ShoppingBag } from "lucide-react";
import { useCart } from "../../contexts/CartContext.jsx";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { orderService } from "../../services/orderService.js";
import { catalogService } from "../../services/catalogService.js";
import { positive } from "../../utils/validators.js";
import { money, lineTotal, fabricTotal } from "../../utils/formatters.js";
import {
  PageHeading,
  Empty,
  Notice,
  useData,
  ActionForm,
} from "../../components/ui/Common.jsx";
export default function CartPage({ checkout = false }) {
  const cart = useCart(),
    { account } = useAuth(),
    [quantities, setQuantities] = useState({}),
    [order, setOrder] = useState(null),
    [checkoutKey] = useState(() => crypto.randomUUID());
  const catalog = useData(catalogService.get);
  const errors = {};
  for (const item of cart.items) {
    const current = catalog.data?.fabrics.find((f) => f.id === item.fabricId);
    try {
      const quantity = positive(
        quantities[item.fabricId] ?? item.quantity,
        "Metres",
      );
      if (catalog.data && !current)
        errors[item.fabricId] =
          "This fabric is no longer available. Remove it from your bag.";
      else if (current && current.price !== item.pricePerMetre)
        errors[item.fabricId] =
          "The price changed. Remove this fabric and add it again from the catalog.";
      else if (current && quantity > current.available)
        errors[item.fabricId] =
          `Only ${current.available} m available. Reduce the quantity or remove this fabric.`;
    } catch (err) {
      errors[item.fabricId] = err.message;
    }
  }
  const blocked = Object.keys(errors).length > 0 || !!catalog.error;
  const total = blocked ? "Review Bag" : money(fabricTotal(cart.items));
  if (order)
    return (
      <div className="page-container narrow">
        <div className="confirmation">
          <span className="confirmation-icon">
            <ShoppingBag size={32} />
          </span>
          <div className="eyebrow">A LOVELY BEGINNING</div>
          <h1>Your Fabric Is Reserved.</h1>
          <p>
            Order <strong>{order.id}</strong> is confirmed. Pay{" "}
            {money(order.price)} at the studio when you collect.
          </p>
          <Link className="button" to={"/my-orders/" + order.id}>
            View Your Order <ArrowUpRight size={17} />
          </Link>
        </div>
      </div>
    );
  return (
    <div className="page-container">
      <PageHeading
        title={checkout ? "A Final Look" : "Your Fabric Bag"}
        description={
          checkout
            ? "Collection at the studio. A little anticipation starts here."
            : "The beginning of something made for you."
        }
      />
      {catalog.error && <Notice error>{catalog.error}</Notice>}
      {!cart.items.length ? (
        <Empty
          title="Your Bag Is Waiting"
          text="Explore our collection and find your perfect fabric."
          to="/fabrics"
          label="Explore Fabrics"
        />
      ) : (
        <div className="checkout-layout">
          <div className="panel">
            {cart.items.map((x) => (
              <div className="cart-row" key={x.fabricId}>
                <StudioImage src={x.image} alt={x.name} />
                <div>
                  <h3>{x.name}</h3>
                  <p>{money(x.pricePerMetre)} Per Metre</p>
                  {checkout ? (
                    <span>{x.quantity} m</span>
                  ) : (
                    <label className="quantity-control">
                      Metres{" "}
                      <input
                        aria-label={x.name + " Metres"}
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={quantities[x.fabricId] ?? x.quantity}
                        aria-invalid={!!errors[x.fabricId]}
                        onChange={(e) => {
                          const value = e.target.value;
                          setQuantities({ ...quantities, [x.fabricId]: value });
                          if (
                            value &&
                            e.target.validity.valid &&
                            Number.isFinite(Number(value))
                          )
                            cart.update(x.fabricId, value);
                        }}
                      />
                    </label>
                  )}
                  {errors[x.fabricId] && (
                    <Notice error>{errors[x.fabricId]}</Notice>
                  )}
                </div>
                <strong>{errors[x.fabricId] ? "" : money(lineTotal(x))}</strong>
                {!checkout && (
                  <button
                    className="icon-button"
                    aria-label={"Remove " + x.name}
                    onClick={() => cart.remove(x.fabricId)}
                  >
                    <Trash2 size={18} />
                  </button>
                )}
              </div>
            ))}
          </div>
          <aside className="panel order-summary">
            <div className="eyebrow">YOUR SELECTION</div>
            <h2>Order Summary</h2>
            <div className="summary-line">
              <span>Fabric Total</span>
              <strong>{total}</strong>
            </div>
            <div className="summary-line">
              <span>Collection</span>
              <span>At The Studio</span>
            </div>
            <div className="summary-line total">
              <span>Total</span>
              <strong>{total}</strong>
            </div>
            <p>
              Payment at the shop by cash, card, or bank transfer. Stock is
              checked again when you confirm.
            </p>
            {blocked ? (
              checkout && (
                <Link className="button" to="/cart">
                  Review Your Bag
                </Link>
              )
            ) : checkout ? (
              account?.role === "customer" ? (
                <ActionForm
                  label="Confirm Fabric Order"
                  onSubmit={async () => {
                    const created = await orderService.create({
                      type: "Fabric Sale",
                      idempotencyKey: checkoutKey,
                      fabricLines: cart.items,
                    });
                    cart.clear();
                    setOrder(created);
                  }}
                >
                  <label className="checkbox">
                    <input type="checkbox" required />I will collect and pay at
                    the studio.
                  </label>
                </ActionForm>
              ) : (
                <Link
                  className="button"
                  to="/login"
                  state={{ from: "/checkout" }}
                >
                  Sign In To Checkout <ArrowUpRight size={17} />
                </Link>
              )
            ) : (
              <Link className="button" to="/checkout">
                Continue To Checkout <ArrowUpRight size={17} />
              </Link>
            )}
            <Link className="text-link" to="/fabrics">
              Keep Exploring
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
