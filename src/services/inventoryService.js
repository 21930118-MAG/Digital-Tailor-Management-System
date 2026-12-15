import { apiCall } from "./apiClient.js";
import { mockActions as m } from "./mockActions.js";
export const inventoryService = {
  create: (input) =>
    apiCall("/inventory", "POST", input, () => m.createFabric(input)),
  list: () => apiCall("/inventory", "GET", undefined, m.inventory),
  record: (input) =>
    apiCall("/inventory/movements", "POST", input, () => m.stock(input)),
  settings: (input) =>
    apiCall("/inventory/settings", "POST", input, () =>
      m.fabricSettings(input),
    ),
};
