import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import "../css/Register.css";
import * as authService from "../services/authService";

const Register = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ username: "", email: "", password: "" });
  const [otp, setOtp] = useState("");
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [step, setStep] = useState(1); // Step 1: Initial form, Step 2: OTP verification
  const [resendCountdown, setResendCountdown] = useState(0);

  useEffect(() => {
    let timer;
    if (resendCountdown > 0) {
      timer = setTimeout(() => setResendCountdown(resendCountdown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [resendCountdown]);

  // Handle input changes and update formData state
  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // Handle OTP input change
  const handleOtpChange = (e) => {
    setOtp(e.target.value);
  };

  // Step 1: Initiate registration and request OTP
  const initiateRegistration = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setMessage("Sending OTP...");

    try {
      const data = await authService.initiateRegistration(formData);
      console.log("Registration Initiation Response:", data);

      setStep(2); // Move to OTP verification step
      setMessage(data.message || "OTP sent successfully.");
      setResendCountdown(30);
    } catch (error) {
      console.error("Registration Initiation Error:", error);
      setMessage(error.response?.data?.message || "Unable to send OTP. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: Verify OTP and complete registration
  const verifyOtp = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setMessage("");

    try {
      const data = await authService.verifyRegistration(formData.email, otp);
      console.log("OTP Verification Response:", data);

      setMessage("Registration successful! Redirecting to login...");

      setTimeout(() => {
        navigate("/login", { state: { email: formData.email } });
      }, 1500);
    } catch (error) {
      console.error("OTP Verification Error:", error);
      setMessage(error.response?.data?.message || "Server error. Please try again later.");
    } finally {
      setIsLoading(false);
    }
  };

  // Request OTP resend
  const resendOtp = async () => {
    if (resendCountdown > 0) return;
    setIsLoading(true);
    setMessage("Sending OTP...");

    try {
      const data = await authService.resendOtp(formData.email, "registration");
      console.log("Resend OTP Response:", data);

      setMessage("OTP resent successfully.");
      setResendCountdown(30);
    } catch (error) {
      console.error("Resend OTP Error:", error);
      setMessage(error.response?.data?.message || "Unable to send OTP. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  // Close the registration form and navigate to home
  const handleClose = () => {
    navigate("/");
  };

  // Go back to step 1
  const handleBack = () => {
    setStep(1);
    setMessage("");
  };

  return (
    <div className="nh-page-auth">
    <div className="register-form-container">
      <button className="close-btn" onClick={handleClose}>X</button>
      <h2>Register</h2>
      
      {step === 1 ? (
        // Step 1: Initial registration form
        <form onSubmit={initiateRegistration} className="register-form">
          <div className="input-group">
            <input
              type="text"
              name="username"
              placeholder="Username"
              value={formData.username}
              onChange={handleChange}
              required
            />
          </div>
          <div className="input-group">
            <input
              type="email"
              name="email"
              placeholder="Email"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </div>
          <div className="input-group">
            <input
              type="password"
              name="password"
              placeholder="Password"
              value={formData.password}
              onChange={handleChange}
              required
            />
          </div>
          <button type="submit" className="submit-btn" disabled={isLoading}>
            {isLoading ? "Sending OTP..." : "Get OTP"}
          </button>
        </form>
      ) : (
        // Step 2: OTP verification form
        <form onSubmit={verifyOtp} className="register-form">
          <p className="otp-info">
            We've sent a verification code to <strong>{formData.email}</strong>
          </p>
          <div className="input-group">
            <input
              type="text"
              name="otp"
              placeholder="Enter OTP"
              value={otp}
              onChange={handleOtpChange}
              required
              maxLength={6}
              className="otp-input"
            />
          </div>
          <button type="submit" className="submit-btn" disabled={isLoading}>
            {isLoading ? "Verifying..." : "Verify & Register"}
          </button>
          <div className="otp-actions">
            <button 
              type="button" 
              className="text-btn" 
              onClick={resendOtp} 
              disabled={isLoading || resendCountdown > 0}
            >
              {resendCountdown > 0 ? `Resend OTP in ${resendCountdown}s` : "Resend OTP"}
            </button>
            <button 
              type="button" 
              className="text-btn" 
              onClick={handleBack}
              disabled={isLoading}
            >
              Change Email
            </button>
          </div>
        </form>
      )}
      
      {message && (
        <p className={message.includes("success") || message.includes("sent") ? "success" : "error"}>
          {message}
        </p>
      )}
      
      {step === 1 && (
        <p>
          Already have an account? <Link to="/login">Login</Link>
        </p>
      )}
    </div>
    </div>
  );
};

export default Register;
