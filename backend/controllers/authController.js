const db = require("../config/db");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const generateOTP = require("../utils/generateOTP");
const sendEmail = require("../utils/sendEmail");

// ================= REGISTER =================

exports.register = async (req, res) => {
    try {
        const {
            name,
            email,
            password,
            company_name,
        } = req.body;

        const [users] = await db.query(
            "SELECT * FROM users WHERE email = ?",
            [email]
        );

        if (users.length > 0) {
            return res.status(400).json({
                success: false,
                message: "User already exists.",
            });
        }

        const hashedPassword =
            await bcrypt.hash(password, 10);

        const otp = generateOTP();

        await db.query(
            `
            INSERT INTO otp
            (email, otp, expires_at)
            VALUES (
                ?,
                ?,
                DATE_ADD(NOW(), INTERVAL 5 MINUTE)
            )
            `,
            [email, otp]
        );

        await db.query(
            `
            INSERT INTO users
            (
                name,
                email,
                password,
                company_name
            )
            VALUES (?, ?, ?, ?)
            `,
            [
                name,
                email,
                hashedPassword,
                company_name || null,
            ]
        );

        await sendEmail(email, otp);

        return res.status(201).json({
            success: true,
            message:
                "Registration successful. OTP sent to email.",
        });

    } catch (error) {
        console.error(
            "Registration error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Server Error",
        });
    }
};

// ================= VERIFY EMAIL =================

exports.verifyEmail = async (req, res) => {
    try {
        const { email, otp } = req.body;

        const [result] = await db.query(
            `
            SELECT *
            FROM otp
            WHERE email = ?
            AND otp = ?
            AND expires_at > NOW()
            `,
            [email, otp]
        );

        if (result.length === 0) {
            return res.status(400).json({
                success: false,
                message:
                    "Invalid or expired OTP.",
            });
        }

        await db.query(
            `
            UPDATE users
            SET is_verified = 1
            WHERE email = ?
            `,
            [email]
        );

        await db.query(
            `
            DELETE FROM otp
            WHERE email = ?
            AND otp = ?
            `,
            [email, otp]
        );

        return res.json({
            success: true,
            message:
                "Email verified successfully.",
        });

    } catch (error) {
        console.error(
            "Email verification error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Server Error",
        });
    }
};

// ================= LOGIN =================

exports.login = async (req, res) => {
    try {

        // =================================================
        // TEMPORARY LOGIN DEBUG
        // =================================================

        const { email, password } = req.body;

        console.log("");
        console.log("========================================");
        console.log("🔐 NEXORA AI LOGIN REQUEST");
        console.log("========================================");

        console.log(
            "Email received:",
            JSON.stringify(email)
        );

        console.log(
            "Password received:",
            password ? "YES" : "NO"
        );

        // =================================================
        // FIND USER
        // =================================================

        const [users] = await db.query(
            `
            SELECT *
            FROM users
            WHERE email = ?
            `,
            [email]
        );

        console.log(
            "Users found:",
            users.length
        );

        // =================================================
        // USER NOT FOUND
        // =================================================

        if (users.length === 0) {

            console.log(
                "❌ USER NOT FOUND FOR EMAIL:",
                JSON.stringify(email)
            );

            console.log(
                "========================================"
            );

            return res.status(404).json({
                success: false,
                message: "User not found.",
            });
        }

        const user = users[0];

        console.log(
            "✅ USER FOUND:",
            {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                status: user.status,
                is_verified: user.is_verified,
            }
        );

        // =================================================
        // CHECK EMAIL VERIFICATION
        // =================================================

        if (!user.is_verified) {

            console.log(
                "❌ EMAIL NOT VERIFIED"
            );

            return res.status(400).json({
                success: false,
                message:
                    "Please verify your email first.",
            });
        }

        // =================================================
        // CHECK ACCOUNT STATUS
        // =================================================

        if (user.status !== "active") {

            console.log(
                "❌ ACCOUNT SUSPENDED"
            );

            return res.status(403).json({
                success: false,
                message:
                    "Your account is suspended. Please contact the administrator.",
            });
        }

        // =================================================
        // CHECK PASSWORD
        // =================================================

        const isMatch =
            await bcrypt.compare(
                password,
                user.password
            );

        console.log(
            "Password match:",
            isMatch
        );

        if (!isMatch) {

            console.log(
                "❌ INVALID PASSWORD"
            );

            return res.status(400).json({
                success: false,
                message:
                    "Invalid credentials.",
            });
        }

        // =================================================
        // UPDATE LAST LOGIN
        // =================================================

        await db.query(
            `
            UPDATE users
            SET last_login = CURRENT_TIMESTAMP
            WHERE id = ?
            `,
            [user.id]
        );

        // =================================================
        // CREATE JWT
        // =================================================

        const token = jwt.sign(
            {
                id: user.id,
                email: user.email,
                role: user.role,
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "7d",
            }
        );

        console.log(
            "✅ LOGIN SUCCESS"
        );

        console.log(
            "User:",
            user.name
        );

        console.log(
            "Role:",
            user.role
        );

        console.log(
            "========================================"
        );

        // =================================================
        // RESPONSE
        // =================================================

        return res.json({
            success: true,
            message: "Login successful.",

            token,

            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                company_name:
                    user.company_name,

                role: user.role,
                status: user.status,

                is_verified:
                    user.is_verified,

                created_at:
                    user.created_at,

                last_login:
                    user.last_login,
            },
        });

    } catch (error) {

        console.error(
            "❌ Login error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Server Error",
        });
    }
};

// ================= FORGOT PASSWORD =================

exports.forgotPassword = async (
    req,
    res
) => {
    try {

        const { email } = req.body;

        const [users] = await db.query(
            `
            SELECT *
            FROM users
            WHERE email = ?
            `,
            [email]
        );

        if (users.length === 0) {
            return res.status(404).json({
                success: false,
                message:
                    "User not found.",
            });
        }

        const otp = generateOTP();

        await db.query(
            `
            INSERT INTO password_resets
            (
                email,
                otp,
                expires_at
            )
            VALUES (
                ?,
                ?,
                DATE_ADD(
                    NOW(),
                    INTERVAL 10 MINUTE
                )
            )
            `,
            [email, otp]
        );

        await sendEmail(email, otp);

        return res.json({
            success: true,
            message:
                "Password reset OTP sent successfully.",
        });

    } catch (error) {

        console.error(
            "Forgot password error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Server Error",
        });
    }
};

// ================= RESET PASSWORD =================

exports.resetPassword = async (
    req,
    res
) => {
    try {

        const {
            email,
            otp,
            newPassword,
        } = req.body;

        const [result] = await db.query(
            `
            SELECT *
            FROM password_resets
            WHERE email = ?
            AND otp = ?
            AND expires_at > NOW()
            `,
            [email, otp]
        );

        if (result.length === 0) {
            return res.status(400).json({
                success: false,
                message:
                    "Invalid or expired OTP.",
            });
        }

        const hashedPassword =
            await bcrypt.hash(
                newPassword,
                10
            );

        await db.query(
            `
            UPDATE users
            SET password = ?
            WHERE email = ?
            `,
            [
                hashedPassword,
                email,
            ]
        );

        await db.query(
            `
            DELETE FROM password_resets
            WHERE email = ?
            AND otp = ?
            `,
            [email, otp]
        );

        return res.json({
            success: true,
            message:
                "Password reset successful.",
        });

    } catch (error) {

        console.error(
            "Reset password error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Server Error",
        });
    }
};