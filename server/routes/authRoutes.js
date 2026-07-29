const express = require("express")
const router = express.Router()
const {
  register,
  login,
  logout,
  initiateRegistration,
  verifyRegistrationOTP,
  initiateLogin,
  verifyLoginOTP,
  resendOTP,
  getMe,
  refreshSession,
  updateProfile,
} = require("../controllers/authController")
const { authenticate } = require("../middlewares/authMiddleware")
const { otpRateLimiter } = require("../middlewares/otpRateLimiter")

// OTP-based authentication routes
router.post("/initiate-registration", otpRateLimiter, initiateRegistration)
router.post("/verify-registration", verifyRegistrationOTP)
router.post("/initiate-login", otpRateLimiter, initiateLogin)
router.post("/verify-login", verifyLoginOTP)
router.post("/resend-otp", otpRateLimiter, resendOTP)

// Session & Profile routes
router.get("/me", authenticate, getMe)
router.post("/refresh", refreshSession)
router.put("/profile", authenticate, updateProfile)

// Original authentication routes (kept for backward compatibility)
router.post("/register", register)
router.post("/login", login)
router.post("/logout", authenticate, logout)

module.exports = router
