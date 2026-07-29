import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import "../css/Login.css";
import { useAuth } from "../context/ContextAuth";
import * as authService from "../services/authService";

const Login = ({ setUsername, setAdminUsername, role = "user" }) => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const [otp, setOtp] = useState("");
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showForm, setShowForm] = useState(true);
  const [step, setStep] = useState(1);
  const [resendCountdown, setResendCountdown] = useState(0);

  useEffect(() => {
    let timer;
    if (resendCountdown > 0) {
      timer = setTimeout(() => setResendCountdown(resendCountdown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [resendCountdown]);

  const redirectPath =
    role === "admin" ? "/admin" : "/dashboard";

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleOtpChange = (e) => {
    setOtp(e.target.value);
  };

  // STEP 1 -> SEND OTP
  const initiateLogin = async (e) => {
    e.preventDefault();

    setIsLoading(true);
    setMessage("Sending OTP...");

    try {
      let data;
      if (role === "admin") {
        data = await authService.initiateAdminLogin(formData.email);
      } else {
        data = await authService.initiateLogin(formData.email);
      }

      console.log(
        "Login Initiation Response:",
        data
      );

      setStep(2);
      setMessage(data.message || "OTP sent successfully.");
      setResendCountdown(30);
    } catch (error) {
      console.log(
        "Login Initiation Error:",
        error
      );

      setMessage(
        error.response?.data?.message || "Unable to send OTP. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  };

  // STEP 2 -> VERIFY OTP

  const verifyOtp = async (e) => {
    e.preventDefault();

    setIsLoading(true);
    setMessage("");

    try {
      if (role === "admin") {
        const data = await authService.verifyAdminLogin(formData.email, otp, formData.password);
        localStorage.setItem("adminToken", data.token);
        localStorage.setItem("adminUsername", data.username);
        localStorage.setItem("role", data.role);
        if (setAdminUsername) setAdminUsername(data.username);
      } else {
        await login(formData.email, otp, formData.password);
      }

      setMessage("Login successful!");
      navigate(redirectPath);
    } catch (error) {
      console.log("OTP Verify Error:", error);
      setMessage(error.response?.data?.message || "OTP verification failed");
    } finally {
      setIsLoading(false);
    }
  };

  // RESEND OTP

  const resendOtp = async () => {
    if (resendCountdown > 0) return;
    setIsLoading(true);
    setMessage("Sending OTP...");

    try {
      if (role === "admin") {
        await authService.resendAdminOtp(formData.email, "login");
      } else {
        await authService.resendOtp(formData.email, "login");
      }

      setMessage("OTP resent successfully.");
      setResendCountdown(30);
    } catch (err) {
      console.log("OTP Resend Error:", err);
      setMessage(err.response?.data?.message || "Unable to send OTP. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      {showForm && (
        <div className="nh-page-auth">
          <div className="login-form-container">

            <button
              className="close-btn"
              onClick={() =>
                setShowForm(false)
              }
            >
              ×
            </button>

            <h2>
              {role === "admin"
                ? "Admin Login"
                : "User Login"}
            </h2>

            {step === 1 ? (
              <form
                onSubmit={initiateLogin}
                className="login-form"
              >
                <div className="input-group">
                  <input
                    type="email"
                    name="email"
                    placeholder="Email"
                    value={
                      formData.email
                    }
                    onChange={
                      handleChange
                    }
                    required
                  />
                </div>

                <div className="input-group">
                  <input
                    type="password"
                    name="password"
                    placeholder="Password"
                    value={
                      formData.password
                    }
                    onChange={
                      handleChange
                    }
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="submit-btn"
                  disabled={
                    isLoading
                  }
                >
                  {isLoading
                    ? "Sending OTP..."
                    : "Get OTP"}
                </button>
              </form>
            ) : (
              <form
                onSubmit={
                  verifyOtp
                }
                className="login-form"
              >
                <p className="otp-info">
                  We've sent OTP to
                  <strong>
                    {" "}
                    {
                      formData.email
                    }
                  </strong>
                </p>

                <div className="input-group">
                  <input
                    type="text"
                    placeholder="Enter OTP"
                    value={otp}
                    onChange={
                      handleOtpChange
                    }
                    required
                    maxLength={6}
                  />
                </div>

                <button
                  type="submit"
                  className="submit-btn"
                  disabled={
                    isLoading
                  }
                >
                  {isLoading
                    ? "Verifying..."
                    : "Verify & Login"}
                </button>

                 <div className="otp-actions">
                   <button
                     type="button"
                     onClick={
                       resendOtp
                     }
                     disabled={isLoading || resendCountdown > 0}
                     className={resendCountdown > 0 ? "disabled-btn" : ""}
                   >
                     {resendCountdown > 0 ? `Resend OTP in ${resendCountdown}s` : "Resend OTP"}
                   </button>

                   <button
                     type="button"
                     onClick={() =>
                       setStep(1)
                     }
                   >
                     Change Email
                   </button>
                 </div>
              </form>
            )}

            {message && (
              <p>{message}</p>
            )}

            {step === 1 && (
              <p>
                Don't have an
                account?{" "}
                <Link to="/register">
                  Sign Up
                </Link>
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default Login;