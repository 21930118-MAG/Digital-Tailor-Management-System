import { apiCall } from "./apiClient.js";
import { mockActions as m } from "./mockActions.js";
const action = (name, input) =>
  apiCall(`/orders/${input.orderId}/${name}`, "POST", input, () =>
    m[name](input),
  );
export const orderService = {
  list: () => apiCall("/orders", "GET", undefined, m.orders),
  get: (id) => apiCall("/orders/" + id, "GET", undefined, () => m.order(id)),
  create: (input) =>
    apiCall("/orders", "POST", input, () => m.createOrder(input)),
  track: (token) =>
    apiCall("/tracking/" + encodeURIComponent(token), "GET", undefined, () =>
      m.tracking(token),
    ),
  approve: (input) => action("approve", input),
  transition: (input) => action("transition", input),
  revise: (input) => action("revise", input),
  note: (input) => action("note", input),
  measurements: (input) => action("measurements", input),
  consume: (input) => action("consume", input),
  fitting: (input) => action("fitting", input),
  fittingOutcome: (input) => action("fittingOutcome", input),
  revoke: (input) => action("revoke", input),
};
