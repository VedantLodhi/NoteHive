import API from "../api";

export const initiateRegistration = async (formData) => {
  const { data } = await API.post("/auth/initiate-registration", formData);
  return data;
};

export const verifyRegistration = async (email, otp) => {
  const { data } = await API.post("/auth/verify-registration", { email, otp });
  return data;
};

export const initiateLogin = async (email) => {
  const { data } = await API.post("/auth/initiate-login", { email, password: "login" });
  return data;
};

export const verifyLogin = async (email, otp, password) => {
  const { data } = await API.post("/auth/verify-login", { email, otp, password });
  return data;
};

export const resendOtp = async (email, purpose) => {
  const { data } = await API.post("/auth/resend-otp", { email, purpose });
  return data;
};

export const refresh = async (refreshToken) => {
  const { data } = await API.post("/auth/refresh", { refreshToken });
  return data;
};

export const getMe = async () => {
  const { data } = await API.get("/auth/me");
  return data;
};

export const updateProfile = async (profileData) => {
  const { data } = await API.put("/auth/profile", profileData);
  return data;
};

export const logoutUser = async () => {
  const { data } = await API.post("/auth/logout");
  return data;
};

export const initiateAdminLogin = async (email) => {
  const { data } = await API.post("/admin/initiate-login", { email, password: "login" });
  return data;
};

export const verifyAdminLogin = async (email, otp, password) => {
  const { data } = await API.post("/admin/verify-login", { email, otp, password });
  return data;
};

export const resendAdminOtp = async (email, purpose) => {
  const { data } = await API.post("/admin/resend-otp", { email, purpose });
  return data;
};
