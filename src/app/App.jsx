import { BrowserRouter, HashRouter } from "react-router-dom";
import { isPortableDemo } from "../utils/demoEnvironment.js";
import { AuthProvider } from "../contexts/AuthContext.jsx";
import { CartProvider } from "../contexts/CartContext.jsx";
import AppRoutes from "./router.jsx";
export default function App() {
  const Router = isPortableDemo ? HashRouter : BrowserRouter;
  return (
    <Router>
      <AuthProvider>
        <CartProvider>
          <AppRoutes />
        </CartProvider>
      </AuthProvider>
    </Router>
  );
}
