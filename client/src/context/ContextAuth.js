import React, { createContext, useState, useEffect, useContext } from "react";
import * as authService from "../services/authService";

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore session from localStorage on startup
  useEffect(() => {
    const restoreSession = async () => {
      const storedAccessToken = localStorage.getItem("accessToken");
      const storedRefreshToken = localStorage.getItem("refreshToken");

      if (!storedAccessToken || !storedRefreshToken) {
        setLoading(false);
        return;
      }

      try {
        // Validate access token with backend getMe check
        const userData = await authService.getMe();
        setUser(userData);
        setToken(storedAccessToken);
      } catch (err) {
        console.error("[AUTH-CONTEXT] Failed to restore session on startup:", err);
        const status = err.response?.status;
        if (status === 401 || status === 403) {
          handleCleanLogout();
        } else {
          console.warn(
            "[AUTH] Session restore skipped due to temporary server/network issue."
          );
        }
      } finally {
        setLoading(false);
      }
    };

    restoreSession();

    // Listen for custom token refresh failure logouts
    const handleAuthLogoutEvent = () => {
      console.warn("[AUTH-CONTEXT] Interceptor caught refresh failure. Logging out...");
      handleCleanLogout();
    };

    window.addEventListener("auth-logout", handleAuthLogoutEvent);
    return () => {
      window.removeEventListener("auth-logout", handleAuthLogoutEvent);
    };
  }, []);

  const handleCleanLogout = () => {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("username");
    localStorage.removeItem("email");
    localStorage.removeItem("bio");
    localStorage.removeItem("profilePic");
    localStorage.removeItem("phone");
    localStorage.removeItem("location");
    localStorage.removeItem("role");
    
    setUser(null);
    setToken(null);
  };

  const loginUser = async (email, otp, password) => {
    setLoading(true);
    try {
      const data = await authService.verifyLogin(email, otp, password);
      
      const { accessToken, refreshToken, username, role } = data;
      localStorage.setItem("accessToken", accessToken);
      localStorage.setItem("refreshToken", refreshToken);
      localStorage.setItem("username", username);
      localStorage.setItem("role", role);

      // Fetch full profile info to seed user state
      const profile = await authService.getMe();
      
      // Store user details locally for quick sidebar display fallback
      if (profile.email) localStorage.setItem("email", profile.email);
      if (profile.bio) localStorage.setItem("bio", profile.bio);
      if (profile.profilePic) localStorage.setItem("profilePic", profile.profilePic);
      if (profile.phone) localStorage.setItem("phone", profile.phone);
      if (profile.location) localStorage.setItem("location", profile.location);

      setUser(profile);
      setToken(accessToken);
      return profile;
    } catch (error) {
      console.error("[AUTH-CONTEXT] Login failed:", error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      await authService.logoutUser();
    } catch (e) {
      console.warn("[AUTH-CONTEXT] Server logout request failed:", e.message);
    } finally {
      handleCleanLogout();
    }
  };

  const refreshSession = async () => {
    const refreshToken = localStorage.getItem("refreshToken");
    if (!refreshToken) throw new Error("No refresh token found");

    const data = await authService.refresh(refreshToken);
    localStorage.setItem("accessToken", data.accessToken);
    localStorage.setItem("refreshToken", data.refreshToken);
    setToken(data.accessToken);

    const profile = await authService.getMe();
    setUser(profile);
    return profile;
  };

  const updateUserProfile = async (profileData) => {
    const res = await authService.updateProfile(profileData);
    if (res.user) {
      setUser(res.user);
      if (res.user.bio) localStorage.setItem("bio", res.user.bio);
      if (res.user.profilePic) localStorage.setItem("profilePic", res.user.profilePic);
      if (res.user.phone) localStorage.setItem("phone", res.user.phone);
      if (res.user.location) localStorage.setItem("location", res.user.location);
    }
    return res.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login: loginUser,
        logout,
        refreshSession,
        updateProfile: updateUserProfile,
        isAuthenticated: !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
