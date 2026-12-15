import { apiCall } from "./apiClient.js";
import { mockActions as m } from "./mockActions.js";
export const paymentService = {
  record: (input) =>
    apiCall("/payments", "POST", input, () => m.payment(input)),
};
