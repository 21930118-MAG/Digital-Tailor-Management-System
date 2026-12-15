import { apiCall } from "./apiClient.js";
import { mockActions as m } from "./mockActions.js";
export const authService = {
  session: () => apiCall("/auth/session", "GET", undefined, m.session),
  login: (input) => apiCall("/auth/login", "POST", input, () => m.login(input)),
  register: (input) =>
    apiCall("/auth/register", "POST", input, () => m.register(input)),
  logout: () => apiCall("/auth/logout", "POST", {}, m.logout),
  reset: () => apiCall("/demo/reset", "POST", {}, m.reset),
};
