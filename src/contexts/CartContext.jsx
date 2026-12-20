import { createContext, useContext, useState } from "react";
import { positive } from "../utils/validators.js";
import { storage } from "../utils/storage.js";
const CartContext = createContext(null);
export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      return JSON.parse(storage.getItem("the-good-fit-cart-v1")) || [];
    } catch {
      return [];
    }
  });
  function save(next) {
    storage.setItem("the-good-fit-cart-v1", JSON.stringify(next));
    setItems(next);
  }
  function add(fabric, quantity) {
    const n = positive(quantity, "Metres");
    const existing = items.find((x) => x.fabricId === fabric.id);
    if (
      Math.round((n + (existing?.quantity || 0)) * 100) / 100 >
      fabric.available
    )
      throw new Error("This quantity exceeds available stock.");
    save(
      existing
        ? items.map((x) =>
            x.fabricId === fabric.id
              ? {
                  ...x,
                  pricePerMetre: fabric.price,
                  quantity: Math.round((x.quantity + n) * 100) / 100,
                }
              : x,
          )
        : [
            ...items,
            {
              fabricId: fabric.id,
              name: fabric.name,
              image: fabric.image,
              pricePerMetre: fabric.price,
              quantity: n,
            },
          ],
    );
  }
  function update(id, quantity) {
    save(
      items.map((x) =>
        x.fabricId === id
          ? { ...x, quantity: positive(quantity, "Metres") }
          : x,
      ),
    );
  }
  return (
    <CartContext.Provider
      value={{
        items,
        add,
        update,
        remove: (id) => save(items.filter((x) => x.fabricId !== id)),
        clear: () => save([]),
      }}
    >
      {children}
    </CartContext.Provider>
  );
}
export const useCart = () => useContext(CartContext);
