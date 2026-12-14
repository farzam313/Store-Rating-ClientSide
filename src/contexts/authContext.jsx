import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import { jwtDecode } from "jwt-decode";

const isTokenExpired = (token) => {
  if (!token) return true;

  try {
    const decoded = jwtDecode(token);
    if (!decoded?.exp) return false;
    return Date.now() >= decoded.exp * 1000;
  } catch {
    return true;
  }
};

const AuthContext = createContext();
export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [role, setRole] = useState(() => localStorage.getItem("role"));
  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    const savedToken = localStorage.getItem("token");
    return !isTokenExpired(savedToken);
  });

  const clearAuth = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    setToken(null);
    setRole(null);
    setIsLoggedIn(false);
  }, []);

  const logout = useCallback(() => {
    clearAuth();
  }, [clearAuth]);

  const refreshAccessToken = useCallback(
    async (currentToken) => {
      try {
        const response = await fetch(
          `${import.meta.env.VITE_URL}/auth/refresh-token`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: currentToken }),
          },
        );
        const data = await response.json();

        if (!response.ok || typeof data.token !== "string") {
          throw new Error(
            data.error || data.message || "Failed to refresh session.",
          );
        }

        if (localStorage.getItem("token") !== currentToken) {
          return;
        }

        localStorage.setItem("token", data.token);
        setToken(data.token);
        setIsLoggedIn(true);
      } catch (error) {
        console.error("Error refreshing session token:", error);
        if (localStorage.getItem("token") === currentToken) {
          clearAuth();
        }
      }
    },
    [clearAuth],
  );

  useEffect(() => {
    if (!token) {
      clearAuth();
      return;
    }

    let expiresAt;
    try {
      expiresAt = jwtDecode(token)?.exp * 1000;
    } catch {
      clearAuth();
      return;
    }

    if (!expiresAt) {
      setIsLoggedIn(true);
      return;
    }

    if (isTokenExpired(token)) {
      clearAuth();
      return;
    }

    setIsLoggedIn(true);
    let refreshStarted = false;
    const refreshIfNeeded = () => {
      if (refreshStarted || Date.now() < expiresAt - 60_000) {
        return;
      }

      refreshStarted = true;
      void refreshAccessToken(token);
    };
    const refreshDelay = Math.max(expiresAt - Date.now() - 60_000, 0);
    const refreshTimer = setTimeout(refreshIfNeeded, refreshDelay);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshIfNeeded();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearTimeout(refreshTimer);
      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange,
      );
    };
  }, [token, clearAuth, refreshAccessToken]);

  const login = async (email, password) => {
    try {
      const url = import.meta.env.VITE_URL;

      const response = await fetch(url + "/auth/login", {
        method: "POST",
        headers: { "Content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (response.ok) {
        const userRole = data.user.roles[0].name;

        localStorage.setItem("token", data.token);
        localStorage.setItem("role", userRole);

        setToken(data.token);
        setRole(userRole);
        setIsLoggedIn(true);

        return { success: true, role: userRole, message: "Login successful" };
      }

      return { success: false, message: data.message };
    } catch (error) {
      return { success: false, message: "Network error" };
    }
  };

  return (
    <AuthContext.Provider value={{ token, role, isLoggedIn, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
