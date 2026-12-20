import { createContext, useContext, useEffect, useState } from "react";
import { authService } from "../services/authService.js";
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [account, setAccount] = useState(null),
    [ready, setReady] = useState(false);
  useEffect(() => {
    authService
      .session()
      .then(setAccount)
      .catch(() => setAccount(null))
      .finally(() => setReady(true));
  }, []);
  const login = async (input) => {
    const a = await authService.login(input);
    setAccount(a);
    return a;
  };
  const register = async (input) => {
    const a = await authService.register(input);
    setAccount(a);
    return a;
  };
  const logout = async () => {
    await authService.logout();
    setAccount(null);
  };
  const refreshAccount = async () => setAccount(await authService.session());
  const updateProfile = async (input) =>
    setAccount(await authService.profile(input));
  const updatePassword = async (input) =>
    setAccount(await authService.password(input));
  return (
    <AuthContext.Provider
      value={{
        account,
        ready,
        login,
        register,
        logout,
        refreshAccount,
        updateProfile,
        updatePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
export const useAuth = () => useContext(AuthContext);
