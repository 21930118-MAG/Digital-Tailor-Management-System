import { apiCall } from "./apiClient.js";
import { mockActions as m } from "./mockActions.js";
export const customerService = {
  search: (q, page) =>
    apiCall(
      "/customers/search?" + new URLSearchParams({ q, page }),
      "GET",
      undefined,
      () => m.findCustomers(q, page),
    ),
  measurements: (id) =>
    apiCall(
      "/customers/" + encodeURIComponent(id) + "/measurements",
      "GET",
      undefined,
      () => m.priorMeasurements(id),
    ),
  list: () => apiCall("/customers", "GET", undefined, m.customers),
  create: (input) =>
    apiCall("/customers", "POST", input, () => m.createCustomer(input)),
};
