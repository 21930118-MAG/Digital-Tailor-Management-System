import { apiCall } from "./apiClient.js";
import { mockActions as m } from "./mockActions.js";
export const authService = {
  session: () => apiCall("/auth/session", "GET", undefined, m.session),
  login: (input) => apiCall("/auth/login", "POST", input, () => m.login(input)),
  register: (input) =>
    apiCall("/auth/register", "POST", input, () => m.register(input)),
  logout: () => apiCall("/auth/logout", "POST", {}, m.logout),
  profile: (input) =>
    apiCall("/auth/profile", "POST", input, () => m.profile(input)),
  password: (input) =>
    apiCall("/auth/password", "POST", input, () => m.password(input)),
  reset: () => apiCall("/demo/reset", "POST", {}, m.reset),
};
