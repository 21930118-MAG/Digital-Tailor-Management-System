import { apiCall } from "./apiClient.js";
import { mockActions as m } from "./mockActions.js";
export const customerService = {
  list: () => apiCall("/customers", "GET", undefined, m.customers),
  create: (input) =>
    apiCall("/customers", "POST", input, () => m.createCustomer(input)),
};
