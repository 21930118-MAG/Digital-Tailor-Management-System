import StudioImage from "../../components/ui/StudioImage.jsx";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Trash2, ArrowUpRight, ShoppingBag } from "lucide-react";
import { useCart } from "../../contexts/CartContext.jsx";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { orderService } from "../../services/orderService.js";
import { money } from "../../utils/formatters.js";
import {
  PageHeading,
  Empty,
  Notice,
  ActionForm,
} from "../../components/ui/Common.jsx";
export default function CartPage({ checkout = false }) {
  const cart = useCart(),
    { account } = useAuth(),
    [error, setError] = useState(""),
    [order, setOrder] = useState(null);
  const total = cart.items.reduce(
    (s, x) => s + x.quantity * x.pricePerMetre,
    0,
  );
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
      {error && <Notice error>{error}</Notice>}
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
                        defaultValue={x.quantity}
                        key={x.fabricId + x.quantity}
                        onBlur={(e) => {
                          try {
                            cart.update(x.fabricId, e.target.value);
                            setError("");
                          } catch (err) {
                            setError(err.message);
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
                <strong>{money(x.quantity * x.pricePerMetre)}</strong>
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
              <strong>{money(total)}</strong>
            </div>
            <div className="summary-line">
              <span>Collection</span>
              <span>At The Studio</span>
            </div>
            <div className="summary-line total">
              <span>Total</span>
              <strong>{money(total)}</strong>
            </div>
            <p>
              Payment at the shop by cash, card, or bank transfer. Stock is
              checked again when you confirm.
            </p>
            {checkout ? (
              account?.role === "customer" ? (
                <ActionForm
                  label="Confirm Fabric Order"
                  onSubmit={async () => {
                    const created = await orderService.create({
                      type: "Fabric Sale",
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
