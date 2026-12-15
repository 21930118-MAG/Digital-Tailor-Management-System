import { apiCall } from "./apiClient.js";
import { mockActions as m } from "./mockActions.js";
export const catalogService = {
  get: () => apiCall("/catalog", "GET", undefined, m.catalog),
  manage: () => apiCall("/designs", "GET", undefined, m.manageDesigns),
  save: (input) =>
    apiCall("/designs", "POST", input, () => m.saveDesign(input)),
};
