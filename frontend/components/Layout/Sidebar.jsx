"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";

import {
  LayoutDashboard,
  BarChart3,
  Database,
  FileText,
  Bot,
  User,
  Settings,
  LogOut,
  ChevronRight,
} from "lucide-react";

const menuItems = [
  {
    title: "Dashboard",
    icon: LayoutDashboard,
    href: "/dashboard",
  },
  {
    title: "Analytics",
    icon: BarChart3,
    href: "/analytics",
  },
  {
    title: "Datasets",
    icon: Database,
    href: "/datasets",
  },
  {
    title: "Reports",
    icon: FileText,
    href: "/reports",
  },
  {
    title: "AI Models",
    icon: Bot,
    href: "/ai-models",
  },
  {
    title: "Profile",
    icon: User,
    href: "/profile",
  },
  {
    title: "Settings",
    icon: Settings,
    href: "/settings",
  },
];

export default function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("verifyEmail");

    router.replace("/login");
  };

  return (
    <aside className="
      flex min-h-screen w-[235px] shrink-0 flex-col
      border-r border-slate-200
      bg-[#f8fafc]
    ">

      {/* LOGO */}
      <div className="
        flex h-[86px]
        items-center
        border-b border-slate-200
        px-4
      ">
        <Link
          href="/"
          aria-label="Nexora AI home"
          className="block"
        >
          <div className="relative h-[58px] w-[190px]">
            <Image
              src="/images/logo/logo.png"
              alt="Nexora AI"
              fill
              priority
              sizes="190px"
              className="object-contain object-left"
            />
          </div>
        </Link>
      </div>

      {/* NAVIGATION */}
      <nav className="flex-1 px-3 py-5">

        <p className="
          mb-3 px-3
          text-[10px]
          font-bold
          uppercase
          tracking-[0.16em]
          text-slate-400
        ">
          Workspace
        </p>

        <div className="space-y-1">

          {menuItems.map((item) => {
            const Icon = item.icon;

            const isActive =
              pathname === item.href ||
              (item.href !== "/dashboard" &&
                pathname.startsWith(`${item.href}/`));

            return (
              <Link
                key={item.title}
                href={item.href}
                className={`
                  group
                  flex items-center gap-3
                  rounded-lg
                  px-3 py-2.5
                  text-sm font-medium
                  transition-all duration-200

                  ${
                    isActive
                      ? "bg-indigo-100 text-indigo-700 shadow-sm"
                      : "text-slate-600 hover:bg-white hover:text-slate-900 hover:shadow-sm"
                  }
                `}
              >

                {/* Icon */}
                <span
                  className={`
                    flex h-8 w-8
                    items-center justify-center
                    rounded-lg
                    transition-colors

                    ${
                      isActive
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-500 group-hover:bg-slate-200"
                    }
                  `}
                >
                  <Icon
                    size={17}
                    strokeWidth={1.9}
                  />
                </span>

                <span className="flex-1">
                  {item.title}
                </span>

                {isActive && (
                  <ChevronRight
                    size={15}
                    strokeWidth={2}
                    className="text-indigo-500"
                  />
                )}

              </Link>
            );
          })}

        </div>
      </nav>

      {/* LOGOUT */}
      <div className="border-t border-slate-200 p-3">

        <button
          type="button"
          onClick={handleLogout}
          className="
            group
            flex w-full
            items-center gap-3
            rounded-lg
            px-3 py-2.5
            text-sm font-medium
            text-slate-600
            transition-all
            hover:bg-red-50
            hover:text-red-600
          "
        >

          <span className="
            flex h-8 w-8
            items-center justify-center
            rounded-lg
            bg-slate-100
            text-slate-500
            transition
            group-hover:bg-red-100
            group-hover:text-red-600
          ">
            <LogOut
              size={17}
              strokeWidth={1.9}
            />
          </span>

          <span>
            Logout
          </span>

        </button>

      </div>

    </aside>
  );
}