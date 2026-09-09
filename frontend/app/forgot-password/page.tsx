"use client";

import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import Link from "next/link";
import {
  ArrowLeft,
  KeyRound,
  Mail,
  ShieldCheck,
  LockKeyhole,
} from "lucide-react";

export default function ForgotPassword() {
  const router = useRouter();

  const [step, setStep] = useState(1);

  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(false);

  // ================= SEND OTP =================

  const handleSendOTP = async () => {
    if (!email.trim()) {
      alert("Please enter your email.");
      return;
    }

    try {
      setLoading(true);

      const response = await axios.post(
        "http://localhost:5000/api/auth/forgot-password",
        {
          email,
        }
      );

      if (response.data.success) {
        alert("Password reset OTP sent to your email.");

        setStep(2);
      }
    } catch (error: any) {
      alert(
        error?.response?.data?.message ||
          "Failed to send OTP."
      );
    } finally {
      setLoading(false);
    }
  };

  // ================= RESET PASSWORD =================

  const handleResetPassword = async () => {
    if (!otp || otp.length !== 6) {
      alert("Please enter the 6-digit OTP.");
      return;
    }

    if (!newPassword) {
      alert("Please enter a new password.");
      return;
    }

    if (newPassword.length < 8) {
      alert("Password must be at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      alert("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);

      const response = await axios.post(
        "http://localhost:5000/api/auth/reset-password",
        {
          email,
          otp,
          newPassword,
        }
      );

      if (response.data.success) {
        alert("Password reset successful! Please login.");

        router.push("/login");
      }
    } catch (error: any) {
      alert(
        error?.response?.data?.message ||
          "Password reset failed."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#eef1f5] text-slate-900">

      {/* =====================================================
          PROFESSIONAL BACKGROUND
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

        {/* Top glow */}

        <div className="
          absolute
          -left-40
          -top-40
          h-[500px]
          w-[500px]
          rounded-full
          bg-indigo-100/60
          blur-3xl
        " />

        {/* Bottom glow */}

        <div className="
          absolute
          -bottom-48
          -right-40
          h-[520px]
          w-[520px]
          rounded-full
          bg-blue-100/50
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

        <div className="w-full max-w-[470px]">

          {/* =================================================
              LOGO
              ================================================= */}

          <div className="mb-5 flex justify-center">

            <Link
              href="/"
              aria-label="Nexora AI home"
              className="relative block h-[60px] w-[220px]"
            >
              <Image
                src="/images/logo/logo.png"
                alt="Nexora AI"
                fill
                priority
                sizes="220px"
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
            sm:p-8
          ">

            {/* =================================================
                STEP INDICATOR
                ================================================= */}

            <div className="mb-6 flex items-center justify-center gap-2">

              <div
                className={`
                  flex h-8 w-8
                  items-center justify-center
                  rounded-full
                  text-xs font-bold
                  ${
                    step === 1
                      ? "bg-indigo-600 text-white"
                      : "bg-indigo-100 text-indigo-600"
                  }
                `}
              >
                1
              </div>

              <div className="
                h-px
                w-12
                bg-slate-200
              " />

              <div
                className={`
                  flex h-8 w-8
                  items-center justify-center
                  rounded-full
                  text-xs font-bold
                  ${
                    step === 2
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-400"
                  }
                `}
              >
                2
              </div>

            </div>

            {/* =================================================
                STEP 1
                ================================================= */}

            {step === 1 && (
              <>

                {/* Icon */}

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
                    <KeyRound
                      size={27}
                      strokeWidth={1.8}
                    />
                  </div>

                </div>

                {/* Heading */}

                <div className="mt-5 text-center">

                  <p className="
                    text-[10px]
                    font-bold
                    uppercase
                    tracking-[0.16em]
                    text-indigo-600
                  ">
                    Account Recovery
                  </p>

                  <h1 className="
                    mt-2
                    text-3xl
                    font-bold
                    tracking-tight
                    text-slate-950
                  ">
                    Forgot Password?
                  </h1>

                  <p className="
                    mx-auto
                    mt-2
                    max-w-sm
                    text-sm
                    leading-6
                    text-slate-500
                  ">
                    Enter your registered email and
                    we'll send you a secure verification
                    code.
                  </p>

                </div>

                {/* Email */}

                <div className="mt-7">

                  <label
                    htmlFor="email"
                    className="
                      mb-2
                      block
                      text-sm
                      font-semibold
                      text-slate-700
                    "
                  >
                    Email address
                  </label>

                  <div className="relative">

                    <Mail
                      size={18}
                      className="
                        absolute
                        left-4
                        top-1/2
                        -translate-y-1/2
                        text-slate-400
                      "
                    />

                    <input
                      id="email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) =>
                        setEmail(e.target.value)
                      }
                      className="
                        h-12
                        w-full
                        rounded-xl
                        border
                        border-slate-200
                        bg-slate-50
                        pl-11
                        pr-4
                        text-sm
                        text-slate-900
                        outline-none
                        transition
                        placeholder:text-slate-400
                        focus:border-indigo-500
                        focus:bg-white
                        focus:ring-4
                        focus:ring-indigo-500/10
                      "
                    />

                  </div>

                </div>

                {/* Button */}

                <button
                  type="button"
                  onClick={handleSendOTP}
                  disabled={loading}
                  className="
                    mt-6
                    flex
                    h-12
                    w-full
                    items-center
                    justify-center
                    gap-2
                    rounded-xl
                    bg-indigo-600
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
                  <ShieldCheck size={17} />

                  {loading
                    ? "Sending OTP..."
                    : "Send Verification Code"}
                </button>

                {/* Login */}

                <div className="
                  mt-6
                  border-t
                  border-slate-100
                  pt-5
                  text-center
                ">

                  <p className="text-sm text-slate-500">

                    Remember your password?{" "}

                    <Link
                      href="/login"
                      className="
                        font-semibold
                        text-indigo-600
                        hover:text-indigo-700
                      "
                    >
                      Login
                    </Link>

                  </p>

                </div>

              </>
            )}

            {/* =================================================
                STEP 2
                ================================================= */}

            {step === 2 && (
              <>

                {/* Icon */}

                <div className="flex justify-center">

                  <div className="
                    flex
                    h-14
                    w-14
                    items-center
                    justify-center
                    rounded-2xl
                    bg-emerald-50
                    text-emerald-600
                    ring-1
                    ring-emerald-100
                  ">
                    <LockKeyhole
                      size={27}
                      strokeWidth={1.8}
                    />
                  </div>

                </div>

                {/* Heading */}

                <div className="mt-5 text-center">

                  <p className="
                    text-[10px]
                    font-bold
                    uppercase
                    tracking-[0.16em]
                    text-indigo-600
                  ">
                    Secure Password Reset
                  </p>

                  <h1 className="
                    mt-2
                    text-3xl
                    font-bold
                    tracking-tight
                    text-slate-950
                  ">
                    Reset Password
                  </h1>

                  <p className="
                    mt-2
                    text-sm
                    leading-6
                    text-slate-500
                  ">
                    Enter the verification code sent to
                  </p>

                  <p className="
                    mt-1
                    break-all
                    text-sm
                    font-semibold
                    text-indigo-600
                  ">
                    {email}
                  </p>

                </div>

                {/* OTP */}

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
                    id="otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="000000"
                    value={otp}
                    maxLength={6}
                    onChange={(e) =>
                      setOtp(
                        e.target.value.replace(
                          /\D/g,
                          ""
                        )
                      )
                    }
                    className="
                      h-14
                      w-full
                      rounded-xl
                      border
                      border-slate-200
                      bg-slate-50
                      px-4
                      text-center
                      text-2xl
                      font-bold
                      tracking-[0.45em]
                      text-slate-900
                      outline-none
                      transition
                      placeholder:text-slate-300
                      placeholder:tracking-[0.45em]
                      focus:border-indigo-500
                      focus:bg-white
                      focus:ring-4
                      focus:ring-indigo-500/10
                    "
                  />

                </div>

                {/* New Password */}

                <div className="mt-4">

                  <label
                    htmlFor="new-password"
                    className="
                      mb-2
                      block
                      text-sm
                      font-semibold
                      text-slate-700
                    "
                  >
                    New password
                  </label>

                  <input
                    id="new-password"
                    type="password"
                    placeholder="Enter new password"
                    value={newPassword}
                    onChange={(e) =>
                      setNewPassword(e.target.value)
                    }
                    className="
                      h-12
                      w-full
                      rounded-xl
                      border
                      border-slate-200
                      bg-slate-50
                      px-4
                      text-sm
                      text-slate-900
                      outline-none
                      transition
                      placeholder:text-slate-400
                      focus:border-indigo-500
                      focus:bg-white
                      focus:ring-4
                      focus:ring-indigo-500/10
                    "
                  />

                </div>

                {/* Confirm Password */}

                <div className="mt-4">

                  <label
                    htmlFor="confirm-password"
                    className="
                      mb-2
                      block
                      text-sm
                      font-semibold
                      text-slate-700
                    "
                  >
                    Confirm new password
                  </label>

                  <input
                    id="confirm-password"
                    type="password"
                    placeholder="Confirm new password"
                    value={confirmPassword}
                    onChange={(e) =>
                      setConfirmPassword(
                        e.target.value
                      )
                    }
                    className="
                      h-12
                      w-full
                      rounded-xl
                      border
                      border-slate-200
                      bg-slate-50
                      px-4
                      text-sm
                      text-slate-900
                      outline-none
                      transition
                      placeholder:text-slate-400
                      focus:border-indigo-500
                      focus:bg-white
                      focus:ring-4
                      focus:ring-indigo-500/10
                    "
                  />

                </div>

                {/* Reset Button */}

                <button
                  type="button"
                  onClick={handleResetPassword}
                  disabled={loading}
                  className="
                    mt-6
                    flex
                    h-12
                    w-full
                    items-center
                    justify-center
                    gap-2
                    rounded-xl
                    bg-indigo-600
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

                  <LockKeyhole size={17} />

                  {loading
                    ? "Resetting Password..."
                    : "Reset Password"}

                </button>

                {/* Expiry */}

                <div className="
                  mt-4
                  rounded-lg
                  bg-slate-50
                  px-3
                  py-2.5
                  text-center
                ">

                  <p className="text-xs text-slate-500">
                    Your OTP is valid for{" "}
                    <span className="font-semibold text-slate-700">
                      10 minutes
                    </span>
                    .
                  </p>

                </div>

                {/* Different email */}

                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setOtp("");
                    setNewPassword("");
                    setConfirmPassword("");
                  }}
                  className="
                    mt-4
                    flex
                    w-full
                    items-center
                    justify-center
                    gap-2
                    text-sm
                    font-medium
                    text-slate-500
                    transition
                    hover:text-indigo-600
                  "
                >

                  <ArrowLeft size={15} />

                  Use a different email

                </button>

              </>
            )}

          </div>

          {/* Footer */}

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