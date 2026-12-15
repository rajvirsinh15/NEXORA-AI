const router = require("express").Router();

const {
    register,
    verifyEmail,
    login,
    forgotPassword,
    resetPassword,
} = require("../controllers/authController");

// ================= TEST ROUTE =================

router.get("/test", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Auth Routes Working!",
    });
});

// ================= AUTH ROUTES =================

// Register User
router.post("/register", register);

// Verify Email OTP
router.post("/verify-email", verifyEmail);
router.post("/resend-code", require("../controllers/authController").resend);

// Login User
router.post("/login", login);

// Forgot Password
router.post("/forgot-password", forgotPassword);

// Reset Password
router.post("/reset-password", resetPassword);

// ================= FUTURE ROUTES =================

// Get Logged In User Profile
router.get("/profile", (req, res) => {
    res.json({
        success: true,
        message:
            "Profile Route (JWT Middleware Coming Soon)",
    });
});

// Logout User
router.post("/logout", (req, res) => {
    res.json({
        success: true,
        message: "Logout Successful",
    });
});

module.exports = router;