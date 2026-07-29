const { getDB } = require("../config/db");

const otpRateLimiter = async (req, res, next) => {
  const { email } = req.body;
  const ip = req.ip || req.headers["x-forwarded-for"] || req.socket.remoteAddress;

  if (!email) {
    return res.status(400).json({ message: "Email is required." });
  }

  try {
    const db = getDB();
    if (!db) {
      return res.status(500).json({ message: "Database connection error." });
    }

    const rateLimitCollection = db.collection("otpRateLimits");

    // Clean up expired rate limits (older than 10 minutes)
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);

    // Count OTP requests within last 10 minutes for this email OR IP
    const requestCount = await rateLimitCollection.countDocuments({
      $or: [
        { email, createdAt: { $gte: tenMinutesAgo } },
        { ip, createdAt: { $gte: tenMinutesAgo } }
      ]
    });

    if (requestCount >= 5) {
      return res.status(429).json({
        message: "Too many OTP requests. Please try again after 10 minutes."
      });
    }

    // Record request
    await rateLimitCollection.insertOne({
      email,
      ip,
      createdAt: new Date()
    });

    next();
  } catch (error) {
    console.error("[RATE-LIMITER] Error in rate limiter middleware:", error);
    next();
  }
};

module.exports = { otpRateLimiter };
