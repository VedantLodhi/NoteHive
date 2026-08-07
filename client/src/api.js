import axios from "axios";
import { getApiOrigin } from "./config/apiBase";

const origin = getApiOrigin();
const API = axios.create({ baseURL: origin ? `${origin}/api` : "/api" });

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Request interceptor to attach access token
API.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("accessToken");
    if (token) {
      config.headers["Authorization"] = `Bearer ${token}`;
    }
    if (process.env.NODE_ENV === "development") {
      console.log(`[API-CLIENT] Sending ${config.method.toUpperCase()} request to ${config.url}`);
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle token refresh on 401
API.interceptors.response.use(
  (response) => {
    if (process.env.NODE_ENV === "development") {
      console.log(`[API-CLIENT] Response received from ${response.config.url}: ${response.status}`);
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // Handle network or timeout errors
    if (!error.response) {
      if (process.env.NODE_ENV === "development") {
        console.error(`[API-CLIENT] Network error or timeout for request: ${originalRequest.url}`);
      }
      return Promise.reject(error);
    }

    if (process.env.NODE_ENV === "development") {
      console.warn(`[API-CLIENT] Request failed: ${originalRequest.url} Status: ${error.response.status}`);
    }

    // Check if it's a 401 Unauthorized and not already retried
    if (error.response.status === 401 && !originalRequest._retry) {
      // If we are currently refreshing the token, add request to queue
      if (isRefreshing) {
        if (process.env.NODE_ENV === "development") {
          console.log(`[API-CLIENT] Queueing request: ${originalRequest.url} while token is renewing`);
        }
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers["Authorization"] = `Bearer ${token}`;
            return API(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = localStorage.getItem("refreshToken");
      if (!refreshToken) {
        isRefreshing = false;
        processQueue(new Error("No refresh token stored"), null);
        window.dispatchEvent(new Event("auth-logout"));
        return Promise.reject(error);
      }

      if (process.env.NODE_ENV === "development") {
        console.log(`[API-CLIENT] Token expired. Initiating silent session renewal...`);
      }

      try {
        const { data } = await axios.post(`${origin ? origin + "/api" : "/api"}/auth/refresh`, {
          refreshToken,
        });

        const { accessToken: newAccessToken, refreshToken: newRefreshToken } = data;
        localStorage.setItem("accessToken", newAccessToken);
        localStorage.setItem("refreshToken", newRefreshToken);

        API.defaults.headers.common["Authorization"] = `Bearer ${newAccessToken}`;
        originalRequest.headers["Authorization"] = `Bearer ${newAccessToken}`;

        if (process.env.NODE_ENV === "development") {
          console.log(`[API-CLIENT] Silent session renewal succeeded. Retrying queued requests.`);
        }

        processQueue(null, newAccessToken);
        isRefreshing = false;

        return API(originalRequest);
      } catch (refreshError) {
        if (process.env.NODE_ENV === "development") {
          console.error(`[API-CLIENT] Silent session renewal failed. Redirecting to login.`, refreshError);
        }
        isRefreshing = false;
        processQueue(refreshError, null);
        
        const status = refreshError.response?.status;
        if (status === 401 || status === 403) {
          localStorage.removeItem("accessToken");
          localStorage.removeItem("refreshToken");
          window.dispatchEvent(new Event("auth-logout"));
        }
        
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default API;
