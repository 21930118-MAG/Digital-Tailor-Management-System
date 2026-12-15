import { apiCall } from "./apiClient.js";
import { mockActions as m } from "./mockActions.js";
export const reportService = {
  get: () => apiCall("/reports", "GET", undefined, m.reports),
};
