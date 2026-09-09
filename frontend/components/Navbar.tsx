"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  LogOut,
  User,
  Settings,
  ChevronDown,
} from "lucide-react";

interface UserData {
  name?: string;
  email?: string;
}

export default function Navbar() {
  const router = useRouter();
  const pathname = usePathname();

  const [user, setUser] = useState<UserData | null>(null);
  const [showMenu, setShowMenu] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);

  // ============================================================
  // PUBLIC PAGES
  // ============================================================

  const isHomePage = pathname === "/";

  const isPublicPage =
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/verify-email";

  // ============================================================
  // LOAD LOGGED-IN USER
  // ============================================================

  useEffect(() => {
    try {
      const storedUser = localStorage.getItem("user");

      if (storedUser) {
        const parsedUser: UserData = JSON.parse(storedUser);
        setUser(parsedUser);
      } else {
        setUser(null);
      }
    } catch (error) {
      console.error("Failed to load user:", error);
      setUser(null);
    }
  }, [pathname]);

  // ============================================================
  // CLOSE MENU WHEN CLICKING OUTSIDE
  // ============================================================

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target;

      if (
        menuRef.current &&
        target instanceof Node &&
        !menuRef.current.contains(target)
      ) {
        setShowMenu(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // ============================================================
  // CLOSE MENU WHEN ROUTE CHANGES
  // ============================================================

  useEffect(() => {
    setShowMenu(false);
  }, [pathname]);

  // ============================================================
  // LOGOUT
  // ============================================================

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("verifyEmail");

    setShowMenu(false);
    setUser(null);

    router.replace("/login");
  };

  // ============================================================
  // USER DATA
  // ============================================================

  const userName = user?.name || "User";
  const userEmail = user?.email || "";

  const avatarLetter = userName.charAt(0).toUpperCase();

  // ============================================================
  // UI
  // ============================================================

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="flex h-[68px] items-center justify-between px-5 sm:px-6 lg:px-8">

        {/* =====================================================
            LEFT SIDE
        ====================================================== */}

        <div className="flex min-w-0 items-center gap-3">

          {/* LOGO */}
          <Link
            href="/"
            aria-label="Nexora AI"
            className="hidden items-center md:flex"
          >
            <div className="relative h-[42px] w-[145px]">
              <Image
                src="/images/logo/logo.png"
                alt="Nexora AI"
                fill
                priority
                sizes="145px"
                className="object-contain object-left"
              />
            </div>
          </Link>

          {/* DIVIDER */}
          <div className="hidden h-7 w-px bg-slate-200 md:block" />

          {/* PAGE TITLE */}
          <div className="hidden sm:block">
            {isHomePage ? (
              <>
                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-indigo-500">
                  Intelligent Data Analytics
                </p>

                <h1 className="text-[15px] font-semibold text-slate-900">
                  Nexora AI
                </h1>
              </>
            ) : (
              <>
                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-indigo-500">
                  Nexora Workspace
                </p>

                <h1 className="text-[15px] font-semibold text-slate-900">
                  Dashboard
                </h1>
              </>
            )}
          </div>
        </div>

        {/* =====================================================
            RIGHT SIDE
        ====================================================== */}

        <div className="flex items-center gap-1.5 sm:gap-2">

          {/* =================================================
              PUBLIC HOME NAVIGATION
          ================================================== */}

          {isPublicPage ? (
            <>
              {/* HOME */}
              <Link
                href="/"
                className="
                  flex items-center gap-1.5
                  rounded-lg
                  px-2.5 py-2
                  text-sm font-medium
                  text-slate-600
                  transition
                  hover:bg-slate-100
                  hover:text-indigo-600
                "
              >
                <Home size={16} strokeWidth={1.8} />
                <span className="hidden sm:inline">Home</span>
              </Link>

              {/* DIVIDER */}
              <div className="mx-1 hidden h-7 w-px bg-slate-200 sm:block" />

              {/* LOGIN */}
              <Link
                href="/login"
                className="
                  rounded-lg
                  px-3 py-2
                  text-sm font-medium
                  text-slate-600
                  transition
                  hover:bg-slate-100
                  hover:text-indigo-600
                "
              >
                Login
              </Link>

              {/* GET STARTED */}
              <Link
                href="/register"
                className="
                  rounded-lg
                  bg-indigo-600
                  px-3.5 py-2
                  text-sm font-semibold
                  text-white
                  shadow-sm
                  transition
                  hover:bg-indigo-700
                "
              >
                Get Started
              </Link>
            </>
          ) : (
            <>
              {/* =================================================
                  WORKSPACE HOME
              ================================================== */}

              <Link
                href="/"
                className="
                  flex items-center gap-1.5
                  rounded-lg
                  px-2.5 py-2
                  text-sm font-medium
                  text-slate-600
                  transition
                  hover:bg-slate-100
                  hover:text-indigo-600
                "
              >
                <Home size={16} strokeWidth={1.8} />
                <span className="hidden sm:inline">Home</span>
              </Link>

              {/* DIVIDER */}
              <div className="mx-1 hidden h-7 w-px bg-slate-200 sm:block" />

              {/* =================================================
                  USER PROFILE MENU
              ================================================== */}

              {user && (
                <div ref={menuRef} className="relative">

                  {/* USER BUTTON */}
                  <button
                    type="button"
                    onClick={() => setShowMenu((previous) => !previous)}
                    className="
                      flex items-center gap-2
                      rounded-xl
                      px-2 py-1.5
                      transition
                      hover:bg-slate-50
                      focus:outline-none
                      focus:ring-2
                      focus:ring-indigo-500/20
                    "
                    aria-label="Open user menu"
                    aria-expanded={showMenu}
                  >
                    {/* AVATAR */}
                    <div
                      className="
                        flex h-9 w-9 shrink-0
                        items-center justify-center
                        rounded-full
                        bg-indigo-100
                        text-sm font-bold
                        text-indigo-700
                        ring-1 ring-indigo-200
                      "
                    >
                      {avatarLetter}
                    </div>

                    {/* USER NAME + EMAIL */}
                    <div className="hidden min-w-0 text-left lg:block">
                      <p className="max-w-[150px] truncate text-sm font-semibold text-slate-800">
                        {userName}
                      </p>

                      <p className="max-w-[170px] truncate text-[11px] text-slate-400">
                        {userEmail}
                      </p>
                    </div>

                    {/* ARROW */}
                    <ChevronDown
                      size={15}
                      strokeWidth={2}
                      className={`hidden text-slate-400 transition-transform lg:block ${
                        showMenu ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {/* DROPDOWN MENU */}
                  {showMenu && (
                    <div
                      className="
                        absolute right-0 top-[52px]
                        z-50
                        w-[270px]
                        overflow-hidden
                        rounded-2xl
                        border border-slate-200
                        bg-white
                        shadow-xl
                        shadow-slate-900/10
                      "
                    >
                      {/* USER INFORMATION */}
                      <div className="border-b border-slate-100 px-4 py-4">
                        <div className="flex items-center gap-3">

                          {/* LARGE AVATAR */}
                          <div
                            className="
                              flex h-11 w-11 shrink-0
                              items-center justify-center
                              rounded-full
                              bg-indigo-100
                              text-base font-bold
                              text-indigo-700
                              ring-1 ring-indigo-200
                            "
                          >
                            {avatarLetter}
                          </div>

                          {/* NAME + EMAIL */}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {userName}
                            </p>

                            <p className="truncate text-xs text-slate-400">
                              {userEmail}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* PROFILE + SETTINGS */}
                      <div className="p-2">

                        {/* PROFILE */}
                        <Link
                          href="/profile"
                          onClick={() => setShowMenu(false)}
                          className="
                            flex items-center gap-3
                            rounded-xl
                            px-3 py-2.5
                            text-sm font-medium
                            text-slate-600
                            transition
                            hover:bg-slate-50
                            hover:text-slate-900
                          "
                        >
                          <span
                            className="
                              flex h-9 w-9
                              items-center justify-center
                              rounded-lg
                              bg-slate-50
                              text-slate-500
                            "
                          >
                            <User size={17} strokeWidth={1.8} />
                          </span>

                          <span>Profile</span>
                        </Link>

                        {/* SETTINGS */}
                        <Link
                          href="/settings"
                          onClick={() => setShowMenu(false)}
                          className="
                            flex items-center gap-3
                            rounded-xl
                            px-3 py-2.5
                            text-sm font-medium
                            text-slate-600
                            transition
                            hover:bg-slate-50
                            hover:text-slate-900
                          "
                        >
                          <span
                            className="
                              flex h-9 w-9
                              items-center justify-center
                              rounded-lg
                              bg-slate-50
                              text-slate-500
                            "
                          >
                            <Settings size={17} strokeWidth={1.8} />
                          </span>

                          <span>Settings</span>
                        </Link>
                      </div>

                      {/* LOGOUT */}
                      <div className="border-t border-slate-100 p-2">
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="
                            group
                            flex w-full items-center gap-3
                            rounded-xl
                            px-3 py-2.5
                            text-sm font-medium
                            text-slate-600
                            transition
                            hover:bg-red-50
                            hover:text-red-600
                          "
                        >
                          <span
                            className="
                              flex h-9 w-9
                              items-center justify-center
                              rounded-lg
                              bg-slate-50
                              text-slate-500
                              transition
                              group-hover:bg-red-100
                              group-hover:text-red-600
                            "
                          >
                            <LogOut size={17} strokeWidth={1.8} />
                          </span>

                          <span>Logout</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
}