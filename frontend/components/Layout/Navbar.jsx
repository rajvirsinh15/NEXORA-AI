"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Home, LogOut } from "lucide-react";

export default function Navbar() {
  const router = useRouter();
  const [user, setUser] = useState(null);

  useEffect(() => {
    try {
      const storedUser = localStorage.getItem("user");

      if (storedUser) {
        setUser(JSON.parse(storedUser));
      }
    } catch (error) {
      console.error("Failed to load user:", error);
      setUser(null);
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("verifyEmail");

    router.replace("/login");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="flex h-[68px] items-center justify-between px-5 sm:px-6 lg:px-8">

        {/* LEFT */}
        <div className="flex min-w-0 items-center gap-3">

          {/* Small Logo */}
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

          {/* Divider */}
          <div className="hidden h-7 w-px bg-slate-200 md:block" />

          {/* Page title */}
          <div className="hidden sm:block">
            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-indigo-500">
              Nexora Workspace
            </p>

            <h1 className="text-[15px] font-semibold text-slate-900">
              Dashboard
            </h1>
          </div>

        </div>

        {/* RIGHT */}
        <div className="flex items-center gap-1.5 sm:gap-2">

          {/* Home */}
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

          {/* Logout */}
          <button
            type="button"
            onClick={handleLogout}
            className="
              flex items-center gap-1.5
              rounded-lg
              px-2.5 py-2
              text-sm font-medium
              text-slate-600
              transition
              hover:bg-red-50
              hover:text-red-600
            "
          >
            <LogOut size={16} strokeWidth={1.8} />
            <span className="hidden sm:inline">Logout</span>
          </button>

          {/* Divider */}
          <div className="mx-1 hidden h-7 w-px bg-slate-200 sm:block" />

          {/* User */}
          <div className="flex items-center gap-2.5 pl-1">

            {/* Avatar */}
            <div className="
              flex h-9 w-9 shrink-0
              items-center justify-center
              rounded-full
              bg-indigo-100
              text-sm font-bold
              text-indigo-700
              ring-1 ring-indigo-200
            ">
              {user?.name
                ? user.name.charAt(0).toUpperCase()
                : "U"}
            </div>

            {/* User Info */}
            <div className="hidden min-w-0 lg:block">

              <p className="max-w-[170px] truncate text-sm font-semibold text-slate-800">
                {user?.name || "User"}
              </p>

              <p className="max-w-[190px] truncate text-[11px] text-slate-400">
                {user?.email || ""}
              </p>

            </div>

          </div>

        </div>

      </div>
    </header>
  );
}