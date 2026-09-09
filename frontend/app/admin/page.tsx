"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type User = {
  id: number;
  name: string;
  email: string;
  company_name?: string | null;
  role: "user" | "admin";
  status: "active" | "suspended";
  is_verified: number;
  created_at: string;
  updated_at?: string;
  last_login?: string | null;
};

type Stats = {
  total_users: number;
  active_users: number;
  suspended_users: number;
  verified_users: number;
  admin_users: number;
  normal_users: number;
};

export default function AdminPage() {
  const router = useRouter();

  const [users, setUsers] = useState<User[]>([]);
  const [stats, setStats] = useState<Stats>({
    total_users: 0,
    active_users: 0,
    suspended_users: 0,
    verified_users: 0,
    admin_users: 0,
    normal_users: 0,
  });

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const API = "http://localhost:5000";

  // =====================================================
  // LOAD ADMIN DATA
  // =====================================================

  const loadAdminData = async () => {
    try {
      const token = localStorage.getItem("token");
      const storedUser = localStorage.getItem("user");

      if (!token || !storedUser) {
        router.push("/login");
        return;
      }

      const currentUser = JSON.parse(storedUser);

      if (currentUser.role !== "admin") {
        alert("Admin access required.");
        router.push("/dashboard");
        return;
      }

      const headers = {
        Authorization: `Bearer ${token}`,
      };

      const [usersResponse, statsResponse] =
        await Promise.all([
          fetch(`${API}/api/admin/users`, {
            headers,
          }),

          fetch(`${API}/api/admin/users/stats`, {
            headers,
          }),
        ]);

      const usersData = await usersResponse.json();
      const statsData = await statsResponse.json();

      if (!usersResponse.ok) {
        throw new Error(
          usersData.message || "Failed to load users."
        );
      }

      if (!statsResponse.ok) {
        throw new Error(
          statsData.message || "Failed to load statistics."
        );
      }

      setUsers(usersData.users || []);
      setStats(statsData.stats || {});
    } catch (error: any) {
      console.error(error);

      alert(
        error.message ||
          "Unable to load Admin Dashboard."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  // =====================================================
  // SUSPEND USER
  // =====================================================

  const suspendUser = async (id: number) => {
    if (!confirm("Are you sure you want to suspend this user?")) {
      return;
    }

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(
        `${API}/api/admin/users/${id}/suspend`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to suspend user."
        );
      }

      alert("User suspended successfully.");

      loadAdminData();
    } catch (error: any) {
      alert(error.message);
    }
  };

  // =====================================================
  // ACTIVATE USER
  // =====================================================

  const activateUser = async (id: number) => {
    try {
      const token = localStorage.getItem("token");

      const response = await fetch(
        `${API}/api/admin/users/${id}/activate`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to activate user."
        );
      }

      alert("User activated successfully.");

      loadAdminData();
    } catch (error: any) {
      alert(error.message);
    }
  };

  // =====================================================
  // DELETE USER
  // =====================================================

  const deleteUser = async (id: number) => {
    if (
      !confirm(
        "Are you sure you want to permanently delete this user?"
      )
    ) {
      return;
    }

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(
        `${API}/api/admin/users/${id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to delete user."
        );
      }

      alert("User deleted successfully.");

      loadAdminData();
    } catch (error: any) {
      alert(error.message);
    }
  };

  // =====================================================
  // SEARCH
  // =====================================================

  const filteredUsers = users.filter((user) => {
    const value = search.toLowerCase();

    return (
      user.name?.toLowerCase().includes(value) ||
      user.email?.toLowerCase().includes(value) ||
      user.role?.toLowerCase().includes(value) ||
      user.status?.toLowerCase().includes(value)
    );
  });

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <main className="min-h-screen bg-[#080b1c] text-white flex items-center justify-center">
        <div className="text-center">
          <div className="text-3xl font-bold text-violet-400">
            NEXORA AI
          </div>

          <p className="mt-3 text-slate-400">
            Loading Admin Control Center...
          </p>
        </div>
      </main>
    );
  }

  // =====================================================
  // ADMIN UI
  // =====================================================

  return (
    <main className="min-h-screen bg-[#080b1c] text-white">

      {/* TOP BAR */}

      <header className="h-20 border-b border-white/10 bg-[#090d20] flex items-center justify-between px-8">

        <div>
          <h1 className="text-2xl font-bold">
            NEXORA AI
          </h1>

          <p className="text-xs text-slate-500">
            Admin Control Center
          </p>
        </div>

        <div className="flex items-center gap-4">

          <div className="text-right">
            <p className="font-semibold">
              Admin
            </p>

            <p className="text-xs text-slate-400">
              System Administrator
            </p>
          </div>

          <div className="w-11 h-11 rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center font-bold">
            A
          </div>

          <button
            onClick={() => {
              localStorage.removeItem("token");
              localStorage.removeItem("user");
              router.push("/login");
            }}
            className="px-4 py-2 rounded-lg border border-white/10 hover:bg-white/5 transition"
          >
            Logout
          </button>

        </div>

      </header>

      <div className="flex">

        {/* SIDEBAR */}

        <aside className="w-64 min-h-[calc(100vh-80px)] border-r border-white/10 bg-[#0c1125] p-5">

          <p className="text-xs uppercase tracking-widest text-slate-500 mb-4">
            Administration
          </p>

          <nav className="space-y-2">

            <button
              className="w-full text-left px-4 py-3 rounded-xl bg-violet-600 font-medium"
            >
              Dashboard
            </button>

            <button className="w-full text-left px-4 py-3 rounded-xl hover:bg-white/5 transition">
              👥 Users
            </button>

            <button className="w-full text-left px-4 py-3 rounded-xl hover:bg-white/5 transition">
              📁 Uploaded Files
            </button>

            <button className="w-full text-left px-4 py-3 rounded-xl hover:bg-white/5 transition">
              📊 Analytics
            </button>

            <button className="w-full text-left px-4 py-3 rounded-xl hover:bg-white/5 transition">
              📝 Activity Logs
            </button>

            <button className="w-full text-left px-4 py-3 rounded-xl hover:bg-white/5 transition">
              ⚙️ System Health
            </button>

          </nav>

        </aside>

        {/* MAIN CONTENT */}

        <section className="flex-1 p-8">

          {/* TITLE */}

          <div className="mb-8">

            <p className="text-violet-400 text-sm font-medium">
              ADMINISTRATION
            </p>

            <h2 className="text-4xl font-bold mt-2">
              Admin Control Center
            </h2>

            <p className="text-slate-400 mt-2">
              Manage NEXORA AI users, accounts and system activity.
            </p>

          </div>

          {/* STAT CARDS */}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 mb-8">

            <StatCard
              title="Total Users"
              value={stats.total_users}
              icon="👥"
            />

            <StatCard
              title="Active Users"
              value={stats.active_users}
              icon="🟢"
            />

            <StatCard
              title="Suspended"
              value={stats.suspended_users}
              icon="🔴"
            />

            <StatCard
              title="Verified"
              value={stats.verified_users}
              icon="✓"
            />

          </div>

          {/* SECONDARY STATS */}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">

            <div className="bg-[#10162c] border border-white/10 rounded-2xl p-6">

              <p className="text-slate-400">
                Administrators
              </p>

              <p className="text-3xl font-bold mt-2 text-violet-400">
                {stats.admin_users}
              </p>

            </div>

            <div className="bg-[#10162c] border border-white/10 rounded-2xl p-6">

              <p className="text-slate-400">
                Normal Users
              </p>

              <p className="text-3xl font-bold mt-2 text-cyan-400">
                {stats.normal_users}
              </p>

            </div>

          </div>

          {/* USERS TABLE */}

          <div className="bg-[#10162c] border border-white/10 rounded-2xl overflow-hidden">

            <div className="p-6 border-b border-white/10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">

              <div>
                <h3 className="text-xl font-semibold">
                  User Management
                </h3>

                <p className="text-sm text-slate-500 mt-1">
                  All registered NEXORA AI users
                </p>
              </div>

              <input
                type="text"
                placeholder="Search users..."
                value={search}
                onChange={(e) =>
                  setSearch(e.target.value)
                }
                className="w-full md:w-80 px-4 py-3 rounded-xl bg-[#080b1c] border border-white/10 outline-none focus:border-violet-500 text-white"
              />

            </div>

            <div className="overflow-x-auto">

              <table className="w-full">

                <thead className="bg-white/[0.03]">

                  <tr className="text-left text-xs uppercase tracking-wider text-slate-500">

                    <th className="px-6 py-4">
                      User
                    </th>

                    <th className="px-6 py-4">
                      Company
                    </th>

                    <th className="px-6 py-4">
                      Role
                    </th>

                    <th className="px-6 py-4">
                      Status
                    </th>

                    <th className="px-6 py-4">
                      Verification
                    </th>

                    <th className="px-6 py-4">
                      Last Login
                    </th>

                    <th className="px-6 py-4">
                      Actions
                    </th>

                  </tr>

                </thead>

                <tbody>

                  {filteredUsers.length === 0 ? (

                    <tr>

                      <td
                        colSpan={7}
                        className="text-center py-12 text-slate-500"
                      >
                        No users found.
                      </td>

                    </tr>

                  ) : (

                    filteredUsers.map((user) => (

                      <tr
                        key={user.id}
                        className="border-t border-white/5 hover:bg-white/[0.02]"
                      >

                        {/* USER */}

                        <td className="px-6 py-5">

                          <div className="flex items-center gap-3">

                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center font-semibold">
                              {user.name?.charAt(0)?.toUpperCase()}
                            </div>

                            <div>

                              <p className="font-medium">
                                {user.name}
                              </p>

                              <p className="text-xs text-slate-500">
                                ID #{user.id}
                              </p>

                              <p className="text-xs text-slate-400">
                                {user.email}
                              </p>

                            </div>

                          </div>

                        </td>

                        {/* COMPANY */}

                        <td className="px-6 py-5 text-slate-400">
                          {user.company_name || "—"}
                        </td>

                        {/* ROLE */}

                        <td className="px-6 py-5">

                          <span
                            className={`px-3 py-1 rounded-full text-xs font-semibold ${
                              user.role === "admin"
                                ? "bg-violet-500/20 text-violet-300"
                                : "bg-cyan-500/20 text-cyan-300"
                            }`}
                          >
                            {user.role.toUpperCase()}
                          </span>

                        </td>

                        {/* STATUS */}

                        <td className="px-6 py-5">

                          <span
                            className={`px-3 py-1 rounded-full text-xs font-semibold ${
                              user.status === "active"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-red-500/20 text-red-300"
                            }`}
                          >
                            {user.status.toUpperCase()}
                          </span>

                        </td>

                        {/* VERIFIED */}

                        <td className="px-6 py-5">

                          {user.is_verified ? (

                            <span className="text-emerald-400">
                              ✓ Verified
                            </span>

                          ) : (

                            <span className="text-yellow-400">
                              ⚠ Pending
                            </span>

                          )}

                        </td>

                        {/* LAST LOGIN */}

                        <td className="px-6 py-5 text-sm text-slate-400">

                          {user.last_login
                            ? new Date(
                                user.last_login
                              ).toLocaleString()
                            : "Never"}

                        </td>

                        {/* ACTIONS */}

                        <td className="px-6 py-5">

                          <div className="flex gap-2">

                            {user.status === "active" ? (

                              <button
                                onClick={() =>
                                  suspendUser(user.id)
                                }
                                disabled={user.role === "admin"}
                                className="px-3 py-2 rounded-lg bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20 disabled:opacity-30 disabled:cursor-not-allowed"
                              >
                                Suspend
                              </button>

                            ) : (

                              <button
                                onClick={() =>
                                  activateUser(user.id)
                                }
                                className="px-3 py-2 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20"
                              >
                                Activate
                              </button>

                            )}

                            <button
                              onClick={() =>
                                deleteUser(user.id)
                              }
                              disabled={user.role === "admin"}
                              className="px-3 py-2 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                              Delete
                            </button>

                          </div>

                        </td>

                      </tr>

                    ))

                  )}

                </tbody>

              </table>

            </div>

          </div>

        </section>

      </div>

    </main>
  );
}

// =====================================================
// STAT CARD
// =====================================================

function StatCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: string;
}) {
  return (
    <div className="bg-[#10162c] border border-white/10 rounded-2xl p-6 hover:border-violet-500/30 transition">

      <div className="flex items-center justify-between">

        <div>

          <p className="text-sm text-slate-400">
            {title}
          </p>

          <p className="text-4xl font-bold mt-2">
            {value}
          </p>

        </div>

        <div className="w-12 h-12 rounded-xl bg-violet-500/10 flex items-center justify-center text-xl">
          {icon}
        </div>

      </div>

    </div>
  );
}