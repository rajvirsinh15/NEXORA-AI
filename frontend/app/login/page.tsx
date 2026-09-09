"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { signIn } from "next-auth/react";

export default function Login() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    setEmail("");
    setPassword("");
  }, []);

  // =========================================================
  // LOGIN
  // =========================================================

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      alert("Email and Password are required.");
      return;
    }

    try {
      setLoading(true);

      const response = await axios.post(
        "http://localhost:5000/api/auth/login",
        {
          email: email.trim(),
          password,
        }
      );

      if (!response.data?.success) {
        alert(response.data?.message || "Login Failed!");
        return;
      }

      const token = response.data?.token;
      const user = response.data?.user;

      if (!token || !user) {
        alert("Login failed: invalid server response.");
        return;
      }

      // Clear any previous session first
      localStorage.removeItem("token");
      localStorage.removeItem("user");

      // Save NEW logged-in session
      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));

      console.log("Logged in user:", user);
      console.log("User role:", user.role);

      alert("Login Successful!");

      // Role-based redirect
      if (user.role === "admin") {
        router.replace("/admin");
      } else {
        router.replace("/dashboard");
      }
    }  catch (error) {
      console.error("Login error:", error);

      let message = "Login Failed!";

      if (axios.isAxiosError(error)) {
        message =
          error.response?.data?.message ||
          error.message ||
          "Login Failed!";
      } else if (error instanceof Error) {
        message = error.message;
      }

      const lowerMessage = message.toLowerCase();

      if (lowerMessage.includes("user does not exist")) {
        const shouldRegister = window.confirm(
          "User does not exist.\n\nWould you like to register?"
        );

        if (shouldRegister) {
          router.push("/register");
        }
      } else if (
        lowerMessage.includes("password") ||
        lowerMessage.includes("invalid credentials")
      ) {
        alert("Incorrect email or password. Please try again.");
      } else {
        alert(message);
      }
    } finally {
      setLoading(false);
    }
  };

  // =========================================================
  // GOOGLE LOGIN
  // =========================================================

  const handleGoogleLogin = async () => {
    try {
      setGoogleLoading(true);

      await signIn("google", {
        callbackUrl: "/dashboard",
      });
    } catch (error) {
      console.error("Google login error:", error);
      alert("Google login failed.");
      setGoogleLoading(false);
    }
  };

  // =========================================================
  // UI
  // =========================================================

  return (
    <main className="relative min-h-screen overflow-hidden bg-slate-100 text-slate-900">

      {/* =====================================================
          PROFESSIONAL BACKGROUND
          ===================================================== */}

      <div className="pointer-events-none absolute inset-0">

        {/* Soft grid */}
        <div
          className="absolute inset-0 opacity-50"
          style={{
            backgroundImage:
              "linear-gradient(rgba(148,163,184,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.07) 1px, transparent 1px)",
            backgroundSize: "52px 52px",
          }}
        />

        {/* Soft accent areas */}
        <div className="absolute -left-40 -top-40 h-[480px] w-[480px] rounded-full bg-indigo-200/30 blur-3xl" />

        <div className="absolute -bottom-48 -right-40 h-[520px] w-[520px] rounded-full bg-blue-200/30 blur-3xl" />

      </div>

      {/* =====================================================
          CONTENT
          ===================================================== */}

      <div className="relative z-10 flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">

        <div className="w-full max-w-[1050px]">

          {/* =================================================
              BRAND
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
              LOGIN CARD
              ================================================= */}

          <div className="grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_20px_60px_rgba(15,23,42,0.10)] lg:grid-cols-[0.9fr_1.1fr]">

            {/* =================================================
                LEFT INFORMATION PANEL
                ================================================= */}

            <div className="hidden bg-slate-50 p-10 lg:flex lg:flex-col lg:justify-between">

              <div>

                <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600 shadow-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
                  Nexora Workspace
                </div>

                <h2 className="max-w-sm text-4xl font-bold leading-tight tracking-[-0.035em] text-slate-950">
                  Turn your data into
                  <span className="block text-indigo-600">
                    better decisions.
                  </span>
                </h2>

                <p className="mt-5 max-w-md text-[15px] leading-7 text-slate-600">
                  Sign in to access your datasets,
                  analytics, reports and AI-powered
                  insights in one professional workspace.
                </p>

              </div>

              {/* Feature list */}

              <div className="space-y-3">

                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">

                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    ✓
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Secure workspace
                    </p>

                    <p className="text-xs text-slate-500">
                      Your account stays protected.
                    </p>
                  </div>

                </div>

                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">

                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    ↗
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Intelligent analytics
                    </p>

                    <p className="text-xs text-slate-500">
                      Analyze data with Nexora AI.
                    </p>
                  </div>

                </div>

              </div>

            </div>

            {/* =================================================
                RIGHT LOGIN FORM
                ================================================= */}

            <div className="p-7 sm:p-10 lg:p-12">

              {/* Heading */}

              <div className="mb-8">

                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">
                  Welcome back
                </p>

                <h1 className="text-3xl font-bold tracking-[-0.03em] text-slate-950">
                  Sign in to your account
                </h1>

                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Enter your credentials to continue
                  to your Nexora workspace.
                </p>

              </div>

              {/* =================================================
                  LOGIN FORM
                  ================================================= */}

              <form
                autoComplete="off"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleLogin();
                }}
                className="space-y-5"
              >

                {/* Email */}

                <div>

                  <label
                    htmlFor="email"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Email address
                  </label>

                  <input
                    id="email"
                    name="email"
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

                  <div className="mb-2 flex items-center justify-between">

                    <label
                      htmlFor="password"
                      className="text-sm font-semibold text-slate-700"
                    >
                      Password
                    </label>

                    <Link
                      href="/forgot-password"
                      className="text-xs font-semibold text-indigo-600 transition-colors hover:text-indigo-700"
                    >
                      Forgot password?
                    </Link>

                  </div>

                  <input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) =>
                      setPassword(e.target.value)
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

                {/* Login button */}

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
                      Signing in...
                    </span>
                  ) : (
                    <>
                      Sign in
                      <span className="ml-2">
                        →
                      </span>
                    </>
                  )}
                </button>

              </form>

              {/* =================================================
                  DIVIDER
                  ================================================= */}

              <div className="my-7 flex items-center gap-4">

                <div className="h-px flex-1 bg-slate-200" />

                <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Or continue with
                </span>

                <div className="h-px flex-1 bg-slate-200" />

              </div>

              {/* =================================================
                  GOOGLE LOGIN
                  ================================================= */}

              <button
                type="button"
                disabled={googleLoading}
                onClick={handleGoogleLogin}
                className="
                  flex
                  h-12
                  w-full
                  items-center
                  justify-center
                  gap-3
                  rounded-xl
                  border
                  border-slate-200
                  bg-white
                  px-5
                  text-sm
                  font-semibold
                  text-slate-700
                  transition-all
                  duration-200
                  hover:border-slate-300
                  hover:bg-slate-50
                  hover:shadow-sm
                  disabled:cursor-not-allowed
                  disabled:opacity-60
                "
              >

                {/* Google icon */}

                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  className="h-5 w-5"
                >
                  <path
                    fill="#FFC107"
                    d="M43.6 20.5H42V20H24v8h11.3C33.6 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12S17.4 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z"
                  />

                  <path
                    fill="#FF3D00"
                    d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
                  />

                  <path
                    fill="#4CAF50"
                    d="M24 44c5.2 0 10-2 13.6-5.3l-6.3-5.2C29.3 35.1 26.8 36 24 36c-5.2 0-9.6-3.3-11.2-8H6.4C9.8 39.5 16.2 44 24 44z"
                  />

                  <path
                    fill="#1976D2"
                    d="M43.6 20.5H42V20H24v8h11.3c-1.1 3-3.2 5.5-6 7.1l6.3 5.2C39.8 36.6 44 30.9 44 24c0-1.3-.1-2.3-.4-3.5z"
                  />
                </svg>

                {googleLoading
                  ? "Redirecting..."
                  : "Continue with Google"}

              </button>

              <p className="mt-3 text-center text-xs text-slate-400">
                Secure authentication powered by Google
              </p>

              {/* =================================================
                  REGISTER
                  ================================================= */}

              <p className="mt-8 text-center text-sm text-slate-500">

                Don't have an account?{" "}

                <Link
                  href="/register"
                  className="font-semibold text-indigo-600 transition-colors hover:text-indigo-700"
                >
                  Create an account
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