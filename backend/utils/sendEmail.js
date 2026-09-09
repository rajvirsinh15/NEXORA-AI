const nodemailer = require("nodemailer");
require("dotenv").config();

// =====================================================
// GMAIL TRANSPORTER
// =====================================================

const transporter = nodemailer.createTransport({
    service: "gmail",

    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    },
});

// =====================================================
// VERIFY EMAIL CONFIGURATION
// =====================================================

transporter.verify((error, success) => {
    if (error) {
        console.error(
            "❌ Email transporter error:"
        );

        console.error(error.message);
    } else {
        console.log(
            "✅ Email transporter is ready."
        );
    }
});

// =====================================================
// SEND OTP EMAIL
// =====================================================

const sendEmail = async (email, otp) => {
    try {
        console.log(
            `📧 Sending OTP to: ${email}`
        );

        console.log(
            `🔐 OTP generated: ${otp}`
        );

        const info = await transporter.sendMail({
            from: `"NEXORA AI" <${process.env.EMAIL_USER}>`,

            to: email,

            subject: "NEXORA AI - Verify Your Email",

            html: `
                <div style="
                    max-width:600px;
                    margin:auto;
                    padding:40px;
                    background:#0F172A;
                    border-radius:20px;
                    font-family:Arial,sans-serif;
                    color:white;
                ">

                    <h1 style="
                        color:#8B5CF6;
                        text-align:center;
                    ">
                        NEXORA AI
                    </h1>

                    <h2 style="
                        text-align:center;
                        color:#CBD5E1;
                    ">
                        Email Verification
                    </h2>

                    <p style="
                        color:#CBD5E1;
                        font-size:16px;
                    ">
                        Welcome to NEXORA AI.
                    </p>

                    <p style="
                        color:#CBD5E1;
                    ">
                        Use the following OTP to
                        verify your email address:
                    </p>

                    <div style="
                        background:#1E293B;
                        padding:25px;
                        border-radius:15px;
                        text-align:center;
                        margin:30px 0;
                    ">

                        <div style="
                            font-size:40px;
                            font-weight:bold;
                            letter-spacing:10px;
                            color:#A855F7;
                        ">
                            ${otp}
                        </div>

                    </div>

                    <p style="
                        color:#FBBF24;
                        font-weight:bold;
                        text-align:center;
                    ">
                        This OTP expires in 5 minutes.
                    </p>

                    <hr style="
                        border:1px solid #334155;
                        margin:30px 0;
                    ">

                    <p style="
                        color:#64748B;
                        text-align:center;
                        font-size:13px;
                    ">
                        If you did not create this
                        account, please ignore this email.
                    </p>

                </div>
            `,
        });

        console.log(
            "✅ Email sent successfully."
        );

        console.log(
            "📨 Message ID:",
            info.messageId
        );

        return true;

    } catch (error) {
        console.error(
            "❌ Error sending email:"
        );

        console.error(
            error.message
        );

        throw error;
    }
};

module.exports = sendEmail;