import { apiCall } from "./apiClient.js";
import { mockActions as m } from "./mockActions.js";
export const staffService = {
  list: () => apiCall("/staff", "GET", undefined, m.staff),
  save: (input) => apiCall("/staff", "POST", input, () => m.saveStaff(input)),
};
