import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  LuArrowRight,
  LuChevronLeft,
  LuChevronRight,
  LuSearch,
  LuUserPlus,
} from "react-icons/lu";
import Card from "../../components/common/Card";
import EditUser from "./EditUser";
import { getUserRole } from "./userUtils";

const getPageSize = () => {
  if (window.innerWidth >= 1024) {
    return 9;
  }
  if (window.innerWidth >= 768) {
    return 6;
  }
  return 2;
};

const userStatusFilters = [
  { value: "all", label: "All users" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "deleted", label: "Deleted" },
];

const ManageUser = () => {
  const [users, setUsers] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const showDeletedUsers = statusFilter === "deleted";
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newUser, setNewUser] = useState({
    name: "",
    email: "",
    password: "",
    role: "user",
  });
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [createError, setCreateError] = useState("");
  const [pagination, setPagination] = useState(() => ({
    page: 1,
    size: getPageSize(),
  }));
  const { page, size } = pagination;
  const [totalPages, setTotalPages] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    const handleResize = () => {
      const nextSize = getPageSize();
      setPagination((current) =>
        current.size === nextSize ? current : { page: 1, size: nextSize },
      );
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    const fetchUsers = async () => {
      try {
        setIsLoading(true);
        const token = localStorage.getItem("token");
        const response = await fetch(
          `${import.meta.env.VITE_URL}/users/paginated?page=${page}&size=${size}&includeDeleted=${showDeletedUsers}`,
          {
            method: "GET",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            signal: controller.signal,
          },
        );

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || "Failed to fetch users");
        }

        const data = await response.json();
        setUsers(data.users || []);
        setTotalPages(data.totalPages || 1);
        setTotalUsers(data.totalUsers || 0);
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        console.error("Error fetching users:", error);
        toast.error(error.message || "Failed to fetch users");
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    fetchUsers();
    return () => controller.abort();
  }, [page, size, refreshVersion, showDeletedUsers]);

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setPagination((current) => ({ ...current, page: newPage }));
    }
  };

  const handleStatusFilterChange = (nextFilter) => {
    setStatusFilter(nextFilter);
    setPagination((current) => ({ ...current, page: 1 }));
  };

  const handleUserChanged = () => {
    setSelectedUser(null);
    setRefreshVersion((current) => current + 1);
  };

  const handleCreateInputChange = (event) => {
    const { name, value } = event.target;
    setNewUser((current) => ({ ...current, [name]: value }));
  };

  const handleCreateUser = async (event) => {
    event.preventDefault();
    setCreateError("");

    const name = newUser.name.trim();
    const email = newUser.email.trim();
    if (!name || !email || !newUser.password) {
      setCreateError("Name, email, and password are required.");
      return;
    }

    setIsCreatingUser(true);
    try {
      const token = localStorage.getItem("token");
      const response = await fetch(`${import.meta.env.VITE_URL}/users`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name,
          email,
          password: newUser.password,
          role: newUser.role,
        }),
      });

      if (!response.ok) {
        const responseText = await response.text();
        let responseData;
        try {
          responseData = responseText ? JSON.parse(responseText) : null;
        } catch {
          responseData = null;
        }
        throw new Error(
          responseData?.message ||
            responseData?.error ||
            responseText ||
            "Failed to create user.",
        );
      }

      toast.success("User created successfully.");
      setNewUser({ name: "", email: "", password: "", role: "user" });
      setShowCreateForm(false);
      setPagination((current) => ({ ...current, page: 1 }));
      setRefreshVersion((current) => current + 1);
    } catch (error) {
      console.error("Error creating user:", error);
      setCreateError(error.message || "Failed to create user.");
      toast.error(error.message || "Failed to create user.");
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handleUserDeleted = () => {
    setSelectedUser(null);
    setPagination((current) => ({
      ...current,
      page: users.length === 1 && current.page > 1 ? current.page - 1 : current.page,
    }));
    setRefreshVersion((current) => current + 1);
  };

  const filteredUsers = users.filter((user) => {
    const search = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !search ||
      user.name?.toLowerCase().includes(search) ||
      user.email?.toLowerCase().includes(search);
    const userRole = getUserRole(user)?.toLowerCase() || "";
    const isDeleted = Boolean(user.deletedAt || user.isDeleted);
    const isActive = user.active ?? user.isActive ?? user.status !== "suspended";
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && !isDeleted && isActive) ||
      (statusFilter === "suspended" && !isDeleted && !isActive) ||
      (statusFilter === "deleted" && isDeleted);

    return (
      matchesSearch &&
      matchesStatus &&
      (roleFilter === "all" || userRole === roleFilter)
    );
  });

  if (selectedUser) {
    return (
      <EditUser
        user={selectedUser}
        onBack={() => setSelectedUser(null)}
        onUserUpdated={handleUserChanged}
        onUserDeleted={handleUserDeleted}
        onUserRestored={handleUserChanged}
      />
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-8 pt-28 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-blue-700">
              Administration
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              Manage users
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {showDeletedUsers
                ? "Review and restore deleted accounts."
                : "Search, review, and manage user accounts."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {!showDeletedUsers && (
              <button
                type="button"
                onClick={() => {
                  setCreateError("");
                  setShowCreateForm((current) => !current);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
              >
                <LuUserPlus aria-hidden="true" />
                {showCreateForm ? "Close form" : "Create user"}
              </button>
            )}
          </div>
        </header>

        {showCreateForm && !showDeletedUsers && (
          <form
            onSubmit={handleCreateUser}
            className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-slate-900">
                Create a user
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Add account details and choose an initial role.
              </p>
            </div>
            {createError && (
              <p
                role="alert"
                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {createError}
              </p>
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">
                Name
                <input
                  name="name"
                  value={newUser.name}
                  onChange={handleCreateInputChange}
                  required
                  autoComplete="name"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Email
                <input
                  type="email"
                  name="email"
                  value={newUser.email}
                  onChange={handleCreateInputChange}
                  required
                  autoComplete="email"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Temporary password
                <input
                  type="password"
                  name="password"
                  value={newUser.password}
                  onChange={handleCreateInputChange}
                  required
                  autoComplete="new-password"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Role
                <select
                  name="role"
                  value={newUser.role}
                  onChange={handleCreateInputChange}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 shadow-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                >
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="submit"
                disabled={isCreatingUser}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <LuUserPlus aria-hidden="true" />
                {isCreatingUser ? "Creating user..." : "Create user"}
              </button>
            </div>
          </form>
        )}

        <nav
          aria-label="Filter users by account status"
          className="mb-4 flex flex-wrap gap-2"
        >
          {userStatusFilters.map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => handleStatusFilterChange(filter.value)}
              aria-pressed={statusFilter === filter.value}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
                statusFilter === filter.value
                  ? "bg-blue-700 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </nav>

        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-end">
            <label className="block flex-1 text-sm font-medium text-slate-700">
              Search this page
              <span className="relative mt-1.5 block">
                <LuSearch
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Search by name or email"
                  aria-label="Search users on this page"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </span>
            </label>
            <label className="block text-sm font-medium text-slate-700 md:w-52">
              Filter by role
              <select
                value={roleFilter}
                onChange={(event) => setRoleFilter(event.target.value)}
                aria-label="Filter users by role"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 shadow-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                <option value="all">All roles</option>
                <option value="user">Users</option>
                <option value="admin">Admins</option>
              </select>
            </label>
            <p className="pb-2 text-sm text-slate-500 md:whitespace-nowrap">
              {filteredUsers.length} shown on this page · {totalUsers} total
            </p>
          </div>
        </section>

        {isLoading ? (
          <div
            role="status"
            className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center text-sm text-slate-500 shadow-sm"
          >
            Loading users...
          </div>
        ) : filteredUsers.length > 0 ? (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredUsers.map((user, index) => {
                const isUserDeleted = Boolean(user.deletedAt || user.isDeleted);
                const isUserActive =
                  user.active ?? user.isActive ?? user.status !== "suspended";
                const userRole = getUserRole(user) || "Role unavailable";

                return (
                  <Card
                    key={user.id || index}
                    role="button"
                    tabIndex={0}
                    aria-label={`View ${user.name || "user"} details`}
                    onClick={() => setSelectedUser(user)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedUser(user);
                      }
                    }}
                    className="group cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm outline-none transition duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                  >
                    <div className="flex items-start gap-4">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-50 text-lg font-bold text-blue-700 ring-1 ring-blue-100">
                        {user.name?.trim()?.charAt(0)?.toUpperCase() || "U"}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h2 className="truncate font-semibold text-slate-900">
                              {user.name || "Unnamed user"}
                            </h2>
                            <p className="mt-1 truncate text-sm text-slate-500">
                              {user.email || "No email"}
                            </p>
                          </div>
                          <LuArrowRight
                            aria-hidden="true"
                            className="mt-1 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-blue-600"
                          />
                        </div>
                      </div>
                    </div>
                    <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium capitalize text-slate-700">
                        {userRole}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          isUserDeleted
                            ? "bg-rose-50 text-rose-700"
                            : isUserActive
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {isUserDeleted
                          ? "Deleted"
                          : isUserActive
                            ? "Active"
                            : "Suspended"}
                      </span>
                    </div>
                  </Card>
                );
              })}
            </div>

            <div className="mt-6 flex flex-col items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:flex-row">
              <p className="text-sm text-slate-500">
                Page <span className="font-semibold text-slate-800">{page}</span>{" "}
                of <span className="font-semibold text-slate-800">{totalPages}</span>
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePageChange(page - 1)}
                  disabled={page === 1}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <LuChevronLeft aria-hidden="true" />
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => handlePageChange(page + 1)}
                  disabled={page === totalPages}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                  <LuChevronRight aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <LuSearch aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-semibold text-slate-900">
              {users.length > 0
                ? "No matching users"
                : statusFilter === "deleted"
                  ? "No deleted users"
                  : statusFilter === "suspended"
                    ? "No suspended users on this page"
                    : statusFilter === "active"
                      ? "No active users on this page"
                      : "No users yet"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {users.length > 0
                ? "Try a different search term or role filter."
                : statusFilter === "suspended" || statusFilter === "active"
                  ? "Try another page or choose a different status filter."
                  : "Users will appear here once they have been added."}
            </p>
          </div>
        )}
      </div>
    </main>
  );
};

export default ManageUser;
