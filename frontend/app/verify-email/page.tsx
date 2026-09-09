"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import {
  ShieldCheck,
  Mail,
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
} from "lucide-react";

export default function VerifyEmail() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [countdown, setCountdown] = useState(0);

  const otpInputRef = useRef<HTMLInputElement>(null);

  // =========================================================
  // LOAD EMAIL
  // =========================================================

  useEffect(() => {
    const storedEmail = localStorage.getItem("verifyEmail");

    if (!storedEmail) {
      router.replace("/register");
      return;
    }

    setEmail(storedEmail);

    setTimeout(() => {
      otpInputRef.current?.focus();
    }, 300);
  }, [router]);

  // =========================================================
  // COUNTDOWN
  // =========================================================

  useEffect(() => {
    if (countdown <= 0) return;

    const timer = setInterval(() => {
      setCountdown((current) => current - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [countdown]);

  // =========================================================
  // VERIFY OTP
  // =========================================================

  const handleVerify = async () => {
    setError("");
    setMessage("");

    if (!email) {
      setError("Email address is missing. Please register again.");
      return;
    }

    if (!otp) {
      setError("Please enter the OTP.");
      return;
    }

    if (otp.length !== 6) {
      setError("Please enter the complete 6-digit OTP.");
      return;
    }

    try {
      setLoading(true);

      const response = await axios.post(
        "http://localhost:5000/api/auth/verify-email",
        {
          email,
          otp,
        }
      );

      if (response.data.success) {
        setMessage(
          response.data.message ||
            "Email verified successfully!"
        );

        localStorage.removeItem("verifyEmail");

        setTimeout(() => {
          router.replace("/login");
        }, 1200);
      }
    } catch (error: any) {
      console.error("OTP verification error:", error);

      const serverMessage =
        error?.response?.data?.message ||
        "Invalid or expired OTP.";

      setError(serverMessage);
    } finally {
      setLoading(false);
    }
  };

  // =========================================================
  // RESEND OTP
  // =========================================================

  const handleResend = async () => {
    if (!email) {
      setError("Email address is missing. Please register again.");
      return;
    }

    if (countdown > 0) {
      return;
    }

    try {
      setError("");
      setMessage("");
      setResending(true);

      /*
        IMPORTANT:
        This endpoint must exist in your backend.

        If your backend currently does not have a resend OTP
        endpoint, we will add it next.
      */

      const response = await axios.post(
        "http://localhost:5000/api/auth/resend-otp",
        {
          email,
        }
      );

      if (response.data.success) {
        setMessage(
          response.data.message ||
            "A new OTP has been sent to your email."
        );

        setOtp("");
        setCountdown(60);

        setTimeout(() => {
          otpInputRef.current?.focus();
        }, 200);
      }
    } catch (error: any) {
      console.error("Resend OTP error:", error);

      setError(
        error?.response?.data?.message ||
          "Unable to resend OTP. Please try again."
      );
    } finally {
      setResending(false);
    }
  };

  // =========================================================
  // OTP INPUT
  // =========================================================

  const handleOtpChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const value = event.target.value
      .replace(/\D/g, "")
      .slice(0, 6);

    setOtp(value);
    setError("");
  };

  // =========================================================
  // ENTER KEY
  // =========================================================

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleVerify();
    }
  };

  // =========================================================
  // UI
  // =========================================================

  return (
    <main className="
      relative
      min-h-screen
      overflow-hidden
      bg-[#eef1f5]
      text-slate-900
    ">

      {/* =====================================================
          BACKGROUND
          ===================================================== */}

      <div className="pointer-events-none absolute inset-0">

        {/* Subtle grid */}

        <div
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              "linear-gradient(rgba(100,116,139,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(100,116,139,0.045) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />

        {/* Soft blue glow */}

        <div className="
          absolute
          -left-40
          -top-40
          h-[500px]
          w-[500px]
          rounded-full
          bg-indigo-100/50
          blur-3xl
        " />

        {/* Soft cyan glow */}

        <div className="
          absolute
          -bottom-48
          -right-40
          h-[520px]
          w-[520px]
          rounded-full
          bg-blue-100/40
          blur-3xl
        " />

      </div>

      {/* =====================================================
          CONTENT
          ===================================================== */}

      <div className="
        relative
        z-10
        flex
        min-h-screen
        items-center
        justify-center
        px-5
        py-10
      ">

        <div className="w-full max-w-[500px]">

          {/* =================================================
              LOGO
              ================================================= */}

          <div className="mb-6 flex justify-center">

            <Link
              href="/"
              aria-label="Nexora AI home"
              className="relative block h-[62px] w-[230px]"
            >

              <Image
                src="/images/logo/logo.png"
                alt="Nexora AI"
                fill
                priority
                sizes="230px"
                className="object-contain"
              />

            </Link>

          </div>

          {/* =================================================
              CARD
              ================================================= */}

          <div className="
            rounded-3xl
            border
            border-slate-200
            bg-white
            p-7
            shadow-[0_20px_60px_rgba(15,23,42,0.08)]
            sm:p-9
          ">

            {/* Security icon */}

            <div className="flex justify-center">

              <div className="
                flex
                h-14
                w-14
                items-center
                justify-center
                rounded-2xl
                bg-indigo-50
                text-indigo-600
                ring-1
                ring-indigo-100
              ">
                <ShieldCheck
                  size={28}
                  strokeWidth={1.8}
                />
              </div>

            </div>

            {/* Heading */}

            <div className="mt-5 text-center">

              <p className="
                text-[11px]
                font-bold
                uppercase
                tracking-[0.16em]
                text-indigo-600
              ">
                Email Verification
              </p>

              <h1 className="
                mt-2
                text-3xl
                font-bold
                tracking-tight
                text-slate-950
              ">
                Verify your email
              </h1>

              <p className="
                mx-auto
                mt-2
                max-w-sm
                text-sm
                leading-6
                text-slate-500
              ">
                We sent a 6-digit verification code
                to your email address.
              </p>

            </div>

            {/* =================================================
                EMAIL
                ================================================= */}

            <div className="
              mt-6
              flex
              items-center
              gap-3
              rounded-xl
              border
              border-slate-200
              bg-slate-50
              px-4
              py-3
            ">

              <div className="
                flex
                h-9
                w-9
                shrink-0
                items-center
                justify-center
                rounded-lg
                bg-white
                text-indigo-600
                shadow-sm
              ">
                <Mail
                  size={17}
                  strokeWidth={1.8}
                />
              </div>

              <div className="min-w-0">

                <p className="
                  text-[10px]
                  font-semibold
                  uppercase
                  tracking-[0.12em]
                  text-slate-400
                ">
                  Code sent to
                </p>

                <p className="
                  truncate
                  text-sm
                  font-semibold
                  text-slate-700
                ">
                  {email}
                </p>

              </div>

            </div>

            {/* =================================================
                OTP
                ================================================= */}

            <div className="mt-6">

              <label
                htmlFor="otp"
                className="
                  mb-2
                  block
                  text-sm
                  font-semibold
                  text-slate-700
                "
              >
                Verification code
              </label>

              <input
                ref={otpInputRef}
                id="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={handleOtpChange}
                onKeyDown={handleKeyDown}
                placeholder="000000"
                className="
                  h-14
                  w-full
                  rounded-xl
                  border
                  border-slate-200
                  bg-white
                  px-4
                  text-center
                  text-2xl
                  font-bold
                  tracking-[0.5em]
                  text-slate-900
                  outline-none
                  placeholder:text-slate-300
                  placeholder:tracking-[0.5em]
                  transition
                  focus:border-indigo-500
                  focus:ring-4
                  focus:ring-indigo-500/10
                "
              />

              <p className="
                mt-2
                text-center
                text-xs
                text-slate-400
              ">
                Enter the 6-digit code from your email.
              </p>

            </div>

            {/* =================================================
                SUCCESS
                ================================================= */}

            {message && (
              <div className="
                mt-5
                flex
                items-start
                gap-3
                rounded-xl
                border
                border-emerald-200
                bg-emerald-50
                p-3.5
                text-sm
                text-emerald-700
              ">

                <CheckCircle2
                  size={18}
                  className="mt-0.5 shrink-0"
                />

                <span>
                  {message}
                </span>

              </div>
            )}

            {/* =================================================
                ERROR
                ================================================= */}

            {error && (
              <div className="
                mt-5
                rounded-xl
                border
                border-red-200
                bg-red-50
                p-3.5
                text-center
                text-sm
                font-medium
                text-red-600
              ">
                {error}
              </div>
            )}

            {/* =================================================
                VERIFY BUTTON
                ================================================= */}

            <button
              type="button"
              onClick={handleVerify}
              disabled={loading || otp.length !== 6}
              className="
                mt-6
                flex
                h-12
                w-full
                items-center
                justify-center
                rounded-xl
                bg-indigo-600
                px-5
                text-sm
                font-semibold
                text-white
                shadow-sm
                transition-all
                hover:bg-indigo-700
                hover:shadow-md
                focus:outline-none
                focus:ring-4
                focus:ring-indigo-500/20
                disabled:cursor-not-allowed
                disabled:opacity-50
              "
            >
              {loading
                ? "Verifying..."
                : "Verify Email"}
            </button>

            {/* =================================================
                RESEND
                ================================================= */}

            <div className="
              mt-5
              flex
              flex-col
              items-center
              gap-2
            ">

              <p className="text-sm text-slate-500">
                Didn't receive the code?
              </p>

              <button
                type="button"
                onClick={handleResend}
                disabled={
                  resending ||
                  countdown > 0
                }
                className="
                  inline-flex
                  items-center
                  gap-2
                  rounded-lg
                  px-3
                  py-2
                  text-sm
                  font-semibold
                  text-indigo-600
                  transition
                  hover:bg-indigo-50
                  disabled:cursor-not-allowed
                  disabled:text-slate-400
                "
              >

                <RefreshCw
                  size={15}
                  className={
                    resending
                      ? "animate-spin"
                      : ""
                  }
                />

                {resending
                  ? "Sending..."
                  : countdown > 0
                  ? `Resend in ${countdown}s`
                  : "Resend OTP"}

              </button>

            </div>

            {/* =================================================
                BACK TO REGISTER
                ================================================= */}

            <div className="
              mt-5
              border-t
              border-slate-100
              pt-5
              text-center
            ">

              <Link
                href="/register"
                className="
                  inline-flex
                  items-center
                  gap-2
                  text-sm
                  font-medium
                  text-slate-500
                  transition
                  hover:text-indigo-600
                "
              >

                <ArrowLeft size={15} />

                Back to registration

              </Link>

            </div>

          </div>

          {/* FOOTER */}

          <p className="
            mt-5
            text-center
            text-xs
            text-slate-400
          ">
            © 2026 NEXORA AI. All rights reserved.
          </p>

        </div>

      </div>

    </main>
  );
}