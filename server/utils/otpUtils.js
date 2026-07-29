const crypto = require("crypto");
const transporter = require("../config/email");
const { getDB } = require("../config/db");

// Helper to hash OTP values using SHA256
const hashOTP = (otp) => {
  return crypto.createHash("sha256").update(otp).digest("hex");
};

// Generate 6-digit OTP
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// Delete OTP
const deleteOTP = async (email) => {
  try {
    const db = getDB();
    if (!db) return;
    const otpCollection = db.collection("otps");
    await otpCollection.deleteMany({ email });
    console.log(`[OTP-SERVICE] Cleared active OTPs for ${email}`);
  } catch (error) {
    console.error("[OTP-SERVICE] Error deleting OTP:", error);
  }
};

// Store OTP in database with expiration
const storeOTP = async (email, otp, purpose) => {
  try {
    const db = getDB();
    if (!db) {
      throw new Error("Database connection error");
    }

    const otpCollection = db.collection("otps");

    // Remove any previous OTPs for this email to enforce only one active OTP per user
    await otpCollection.deleteMany({ email });

    // Expires in 10 min
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const hashedOtp = hashOTP(otp);

    await otpCollection.insertOne({
      email,
      otp: hashedOtp,
      purpose,
      createdAt: new Date(),
      expiresAt,
    });

    if (process.env.NODE_ENV === "development") {
      console.log(`[DEV-ONLY] OTP stored for ${email}: ${otp} (${purpose})`);
    } else {
      console.log(`[OTP-SERVICE] OTP stored for ${email} (${purpose})`);
    }

    return true;
  } catch (error) {
    console.error("Error storing OTP:", error);
    throw error;
  }
};

// Verify OTP
const verifyOTP = async (email, otp, purpose) => {
  try {
    const db = getDB();
    if (!db) {
      throw new Error("Database connection error");
    }

    const otpCollection = db.collection("otps");

    const hashedOtp = hashOTP(otp);

    const otpRecord = await otpCollection.findOne({
      email,
      otp: hashedOtp,
      purpose,
      expiresAt: {
        $gt: new Date(),
      },
    });

    if (otpRecord) {
      await otpCollection.deleteOne({
        _id: otpRecord._id,
      });

      console.log(`[OTP-SERVICE] OTP verified for ${email}`);
      return true;
    }

    console.log(`[OTP-SERVICE] OTP verification failed for ${email}`);
    return false;
  } catch (error) {
    console.error("OTP verify error:", error);
    throw error;
  }
};

// Send OTP Email
const sendOTPEmail = async (email, otp, purpose) => {
  try {
    console.log(`[OTP-SERVICE] OTP requested for ${email} (${purpose})`);

    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      if (process.env.NODE_ENV === "development") {
        console.log(`[DEV-ONLY] OTP FOR ${email}: ${otp}`);
      } else {
        console.warn(`[OTP-SERVICE] Credentials missing. Cannot deliver OTP email for ${email}.`);
      }
      return true;
    }

    let subject;
    if (purpose === "registration") {
      subject = "Complete Your Registration";
    } else if (purpose === "login") {
      subject = "Login Verification OTP";
    } else {
      subject = "Verification OTP";
    }

    const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${subject}</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f5f0e8; font-family: 'DM Sans', Arial, sans-serif; -webkit-font-smoothing: antialiased;">
      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f5f0e8; padding: 40px 20px;">
        <tr>
          <td align="center">
            <table width="100%" max-width="500" border="0" cellspacing="0" cellpadding="0" style="max-width: 500px; background-color: #fffdf8; border: 1px solid rgba(62, 47, 35, 0.08); border-radius: 12px; box-shadow: 0 4px 20px rgba(42, 33, 24, 0.03); overflow: hidden;">
              <!-- Header -->
              <tr>
                <td style="padding: 30px 40px 20px; text-align: center; border-bottom: 1px solid rgba(62, 47, 35, 0.05); background-color: #f0ebe3;">
                  <h1 style="margin: 0; font-family: Georgia, serif; font-size: 24px; font-weight: bold; color: #2a2118; letter-spacing: -0.01em;">
                    NoteHive
                  </h1>
                  <p style="margin: 4px 0 0; font-size: 11px; text-transform: uppercase; letter-spacing: 0.15em; font-weight: bold; color: #9a7b62;">
                    Intelligent Labs
                  </p>
                </td>
              </tr>
              <!-- Body -->
              <tr>
                <td style="padding: 40px 40px 30px;">
                  <h2 style="margin: 0 0 16px; font-family: Georgia, serif; font-size: 20px; font-weight: bold; color: #2a2118; text-align: center;">
                    ${subject}
                  </h2>
                  <p style="margin: 0 0 24px; font-size: 14px; line-height: 1.6; color: #5c5248; text-align: center;">
                    Please use the following verification code to complete your active session:
                  </p>
                  
                  <!-- OTP Code Display -->
                  <div style="background-color: #f0ebe3; padding: 20px; border-radius: 8px; text-align: center; margin-bottom: 24px; border: 1px solid rgba(62, 47, 35, 0.06);">
                    <div style="font-family: monospace; font-size: 38px; font-weight: bold; color: #7a5c45; letter-spacing: 8px; display: inline-block; padding-left: 8px;">
                      ${otp}
                    </div>
                  </div>

                  <p style="margin: 0 0 24px; font-size: 13px; line-height: 1.5; color: #5c5248; text-align: center; font-weight: 500;">
                    ⏳ This code is temporary and will expire in <span style="color: #a94442; font-weight: bold;">10 minutes</span>.
                  </p>

                  <div style="border-top: 1px solid rgba(62, 47, 35, 0.06); padding-top: 20px;">
                    <p style="margin: 0 0 8px; font-size: 11px; line-height: 1.4; color: #9a7b62; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">
                      🛡️ Security Notice:
                    </p>
                    <p style="margin: 0; font-size: 11px; line-height: 1.5; color: #5c5248; opacity: 0.85;">
                      Never share this code with anyone. NoteHive representatives will never ask for your verification codes. If you did not initiate this request, please ignore this email securely.
                    </p>
                  </div>
                </td>
              </tr>
              <!-- Footer -->
              <tr>
                <td style="padding: 20px 40px 30px; text-align: center; font-size: 10px; color: #5c5248; opacity: 0.6; border-top: 1px solid rgba(62, 47, 35, 0.05); background-color: #f0ebe3;">
                  &copy; 2026 NoteHive. All rights reserved.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
    `;

    const info = await transporter.sendMail({
      from: `"NoteHive" <${process.env.EMAIL_USER}>`,
      to: email,
      subject,
      html,
    });

    if (info && info.accepted && info.accepted.length > 0) {
      console.log(`[OTP-SERVICE] Email sent & Provider accepted for ${email}. MsgID: ${info.messageId}`);
    } else {
      console.warn(`[OTP-SERVICE] Provider rejected or partially failed to deliver to ${email}. Response:`, info);
    }

    return true;
  } catch (error) {
    console.error(`[OTP-SERVICE] Delivery error for ${email} (${purpose}):`, error);
    // Invalidate the generated OTP immediately on email delivery failure
    await deleteOTP(email);
    throw error;
  }
};

module.exports = {
  generateOTP,
  storeOTP,
  verifyOTP,
  sendOTPEmail,
  deleteOTP,
};