"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";

export default function Register() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);

  // =========================================================
  // REGISTER
  // =========================================================

  const handleRegister = async () => {
    if (!name.trim() || !email.trim() || !password) {
      alert("Name, Email and Password are required.");
      return;
    }

    try {
      setLoading(true);

      const response = await axios.post(
        "http://localhost:5000/api/auth/register",
        {
          name: name.trim(),
          email: email.trim(),
          password,
          company_name: companyName.trim(),
        }
      );

      if (!response.data?.success) {
        alert(
          response.data?.message ||
            "Registration failed."
        );
        return;
      }

      // Save email for OTP verification
      localStorage.setItem(
        "verifyEmail",
        email.trim()
      );

      alert("OTP has been sent to your email!");

      // Clear form
      setName("");
      setCompanyName("");
      setEmail("");
      setPassword("");

      // Go to OTP verification
      router.push("/verify-email");
    } catch (error) {
      console.error(
        "Registration error:",
        error
      );

      let message =
        "Something went wrong!";

      if (axios.isAxiosError(error)) {
        message =
          error.response?.data?.message ||
          error.message ||
          message;
      } else if (error instanceof Error) {
        message = error.message;
      }

      alert(message);
    } finally {
      setLoading(false);
    }
  };

  // =========================================================
  // UI
  // =========================================================

  return (
    <main className="relative min-h-screen overflow-hidden bg-slate-100 text-slate-900">

      {/* =====================================================
          BACKGROUND
          ===================================================== */}

      <div className="pointer-events-none absolute inset-0">

        {/* Professional grid */}
        <div
          className="absolute inset-0 opacity-50"
          style={{
            backgroundImage:
              "linear-gradient(rgba(148,163,184,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.07) 1px, transparent 1px)",
            backgroundSize: "52px 52px",
          }}
        />

        {/* Soft accent */}
        <div className="absolute -left-40 -top-40 h-[480px] w-[480px] rounded-full bg-indigo-200/30 blur-3xl" />

        <div className="absolute -bottom-48 -right-40 h-[520px] w-[520px] rounded-full bg-blue-200/30 blur-3xl" />

      </div>

      {/* =====================================================
          CONTENT
          ===================================================== */}

      <div className="relative z-10 flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">

        <div className="w-full max-w-[1050px]">

          {/* =================================================
              LOGO
              ================================================= */}

          <div className="mb-7 flex justify-center">

            <Link
              href="/"
              aria-label="Nexora AI home"
              className="relative block h-[72px] w-[270px]"
            >
              <Image
                src="/images/logo/logo.png"
                alt="Nexora AI"
                fill
                priority
                sizes="270px"
                className="object-contain"
              />
            </Link>

          </div>

          {/* =================================================
              REGISTER CARD
              ================================================= */}

          <div className="grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_20px_60px_rgba(15,23,42,0.10)] lg:grid-cols-[0.9fr_1.1fr]">

            {/* =================================================
                LEFT INFORMATION
                ================================================= */}

            <div className="hidden bg-slate-50 p-10 lg:flex lg:flex-col lg:justify-between">

              <div>

                <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600 shadow-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
                  Nexora Workspace
                </div>

                <h2 className="max-w-sm text-4xl font-bold leading-tight tracking-[-0.035em] text-slate-950">
                  Start building
                  <span className="block text-indigo-600">
                    smarter decisions.
                  </span>
                </h2>

                <p className="mt-5 max-w-md text-[15px] leading-7 text-slate-600">
                  Create your Nexora account and
                  bring your datasets, analytics and
                  intelligent insights together in one
                  professional workspace.
                </p>

              </div>

              {/* Benefits */}

              <div className="space-y-3">

                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">

                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    ✓
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Simple setup
                    </p>

                    <p className="text-xs text-slate-500">
                      Create your workspace in minutes.
                    </p>
                  </div>

                </div>

                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">

                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    ✦
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Data intelligence
                    </p>

                    <p className="text-xs text-slate-500">
                      Turn your data into useful insights.
                    </p>
                  </div>

                </div>

                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">

                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    ✓
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Email verification
                    </p>

                    <p className="text-xs text-slate-500">
                      Verify your account with OTP.
                    </p>
                  </div>

                </div>

              </div>

            </div>

            {/* =================================================
                RIGHT FORM
                ================================================= */}

            <div className="p-7 sm:p-10 lg:p-12">

              {/* Heading */}

              <div className="mb-8">

                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">
                  Get started
                </p>

                <h1 className="text-3xl font-bold tracking-[-0.03em] text-slate-950">
                  Create your account
                </h1>

                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Set up your Nexora workspace to
                  start analyzing your data.
                </p>

              </div>

              {/* =================================================
                  FORM
                  ================================================= */}

              <form
                autoComplete="off"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleRegister();
                }}
                className="space-y-5"
              >

                {/* Full Name */}

                <div>

                  <label
                    htmlFor="register-name"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Full name
                  </label>

                  <input
                    id="register-name"
                    name="register-name"
                    type="text"
                    autoComplete="off"
                    placeholder="Enter your full name"
                    value={name}
                    onChange={(e) =>
                      setName(e.target.value)
                    }
                    className="
                      h-12
                      w-full
                      rounded-xl
                      border
                      border-slate-200
                      bg-white
                      px-4
                      text-sm
                      text-slate-900
                      outline-none
                      placeholder:text-slate-400
                      transition-all
                      duration-200
                      focus:border-indigo-500
                      focus:ring-4
                      focus:ring-indigo-500/10
                    "
                  />

                </div>

                {/* Company */}

                <div>

                  <label
                    htmlFor="register-company"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Company name
                    <span className="ml-1 font-normal text-slate-400">
                      (Optional)
                    </span>
                  </label>

                  <input
                    id="register-company"
                    name="register-company"
                    type="text"
                    autoComplete="off"
                    placeholder="Enter your company name"
                    value={companyName}
                    onChange={(e) =>
                      setCompanyName(
                        e.target.value
                      )
                    }
                    className="
                      h-12
                      w-full
                      rounded-xl
                      border
                      border-slate-200
                      bg-white
                      px-4
                      text-sm
                      text-slate-900
                      outline-none
                      placeholder:text-slate-400
                      transition-all
                      duration-200
                      focus:border-indigo-500
                      focus:ring-4
                      focus:ring-indigo-500/10
                    "
                  />

                </div>

                {/* Email */}

                <div>

                  <label
                    htmlFor="register-email"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Email address
                  </label>

                  <input
                    id="register-email"
                    name="register-email"
                    type="email"
                    autoComplete="off"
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
                      bg-white
                      px-4
                      text-sm
                      text-slate-900
                      outline-none
                      placeholder:text-slate-400
                      transition-all
                      duration-200
                      focus:border-indigo-500
                      focus:ring-4
                      focus:ring-indigo-500/10
                    "
                  />

                </div>

                {/* Password */}

                <div>

                  <label
                    htmlFor="register-password"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Password
                  </label>

                  <input
                    id="register-password"
                    name="register-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Create a password"
                    value={password}
                    onChange={(e) =>
                      setPassword(
                        e.target.value
                      )
                    }
                    className="
                      h-12
                      w-full
                      rounded-xl
                      border
                      border-slate-200
                      bg-white
                      px-4
                      text-sm
                      text-slate-900
                      outline-none
                      placeholder:text-slate-400
                      transition-all
                      duration-200
                      focus:border-indigo-500
                      focus:ring-4
                      focus:ring-indigo-500/10
                    "
                  />

                  <p className="mt-2 text-xs text-slate-400">
                    Use a strong password to protect
                    your account.
                  </p>

                </div>

                {/* Create Account */}

                <button
                  type="submit"
                  disabled={loading}
                  className="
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
                    duration-200
                    hover:bg-indigo-700
                    hover:shadow-md
                    focus:outline-none
                    focus:ring-4
                    focus:ring-indigo-500/20
                    disabled:cursor-not-allowed
                    disabled:opacity-60
                  "
                >
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                      Sending OTP...
                    </span>
                  ) : (
                    <>
                      Create Account
                      <span className="ml-2">
                        →
                      </span>
                    </>
                  )}
                </button>

              </form>

              {/* =================================================
                  OTP INFORMATION
                  ================================================= */}

              <div className="mt-5 rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3">

                <p className="text-xs leading-5 text-indigo-700">
                  After creating your account, we'll
                  send a verification code to your email.
                </p>

              </div>

              {/* =================================================
                  LOGIN
                  ================================================= */}

              <p className="mt-7 text-center text-sm text-slate-500">

                Already have an account?{" "}

                <Link
                  href="/login"
                  className="font-semibold text-indigo-600 transition-colors hover:text-indigo-700"
                >
                  Sign in
                </Link>

              </p>

            </div>

          </div>

          {/* Footer */}

          <p className="mt-6 text-center text-xs text-slate-400">
            © 2026 NEXORA AI. All rights reserved.
          </p>

        </div>

      </div>
    </main>
  );
}