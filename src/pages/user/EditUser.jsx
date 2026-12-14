import { useState } from "react";
import toast from "react-hot-toast";
import {
  LuArrowLeft,
  LuPencil,
  LuTrash2,
  LuLock,
  LuLockOpen,
  LuRotateCcw,
  LuStar,
} from "react-icons/lu";
import { useAuth } from "../../contexts/authContext";
import { getUserRole } from "./userUtils";

const getErrorMessage = async (response, fallback) => {
  const responseText = await response.text();
  let responseData;

  try {
    responseData = responseText ? JSON.parse(responseText) : null;
  } catch {
    responseData = null;
  }

  const isHtmlResponse = /^\s*<!doctype html|^\s*<html/i.test(responseText);
  return (
    responseData?.message ||
    responseData?.error ||
    (isHtmlResponse
      ? `${fallback} (HTTP ${response.status})`
      : responseText || fallback)
  );
};

const EditUser = ({
  user,
  onBack,
  onUserUpdated,
  onUserDeleted,
  onUserRestored,
}) => {
  const { token } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({
    name: user.name || "",
    email: user.email || "",
  });
  const [selectedRole, setSelectedRole] = useState(
    getUserRole(user) || "user",
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isPermanentlyDeleting, setIsPermanentlyDeleting] = useState(false);
  const [error, setError] = useState("");
  const [showReviews, setShowReviews] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsError, setReviewsError] = useState("");

  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const userUrl = `${import.meta.env.VITE_URL}/users/${encodeURIComponent(user.id)}`;
  const isDeleted = Boolean(user.deletedAt || user.isDeleted);
  const isActive = user.active ?? user.isActive ?? user.status !== "suspended";
  const role = getUserRole(user) || "Role unavailable";
  const isBusy =
    isSaving ||
    isDeleting ||
    isUpdatingStatus ||
    isRestoring ||
    isPermanentlyDeleting;

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({ ...current, [name]: value }));
  };

  const handleCancelEditing = () => {
    setError("");
    setFormData({ name: user.name || "", email: user.email || "" });
    setSelectedRole(getUserRole(user) || "user");
    setIsEditing(false);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    const name = formData.name.trim();
    const email = formData.email.trim();
    if (!name || !email) {
      setError("Name and email are required.");
      return;
    }

    if (!user.id) {
      setError("This user cannot be updated because their ID is missing.");
      return;
    }

    const profileChanged =
      name !== (user.name || "") || email !== (user.email || "");
    const roleChanged = selectedRole !== (getUserRole(user) || "user");
    if (!profileChanged && !roleChanged) {
      setIsEditing(false);
      return;
    }

    setIsSaving(true);
    try {
      if (profileChanged) {
        const response = await fetch(userUrl, {
          method: "PUT",
          headers,
          body: JSON.stringify({ name, email }),
        });

        if (!response.ok) {
          throw new Error(
            await getErrorMessage(response, "Failed to update user."),
          );
        }
      }

      if (roleChanged) {
        const response = await fetch(`${userUrl}/role`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({ role: selectedRole }),
        });

        if (!response.ok) {
          const roleError = await getErrorMessage(
            response,
            "Failed to update role.",
          );
          throw new Error(
            profileChanged
              ? `Profile saved, but role update failed: ${roleError}`
              : roleError,
          );
        }
      }

      toast.success("User updated successfully.");
      onUserUpdated?.();
    } catch (requestError) {
      console.error("Error updating user:", requestError);
      setError(requestError.message || "Failed to update user.");
      toast.error(requestError.message || "Failed to update user.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleStatusChange = async () => {
    setIsUpdatingStatus(true);
    try {
      const action = isActive ? "suspend" : "activate";
      const response = await fetch(`${userUrl}/${action}`, {
        method: "PATCH",
        headers,
      });

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(
            response,
            isActive ? "Failed to suspend user." : "Failed to reactivate user.",
          ),
        );
      }

      toast.success(isActive ? "User suspended." : "User activated.");
      onUserUpdated?.();
    } catch (requestError) {
      console.error("Error updating user status:", requestError);
      toast.error(requestError.message || "Failed to update account status.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleDelete = async () => {
    if (!user.id) {
      toast.error("This user cannot be deleted because their ID is missing.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete ${user.name || user.email || "this user"}?`,
    );
    if (!confirmed) {
      return;
    }

    setIsDeleting(true);
    try {
      const response = await fetch(userUrl, {
        method: "DELETE",
        headers,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response, "Failed to delete user."));
      }

      toast.success("User deleted successfully.");
      onUserDeleted?.();
    } catch (requestError) {
      console.error("Error deleting user:", requestError);
      toast.error(requestError.message || "Failed to delete user.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRestore = async () => {
    setIsRestoring(true);
    try {
      const response = await fetch(`${userUrl}/restore`, {
        method: "PATCH",
        headers,
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response, "Failed to restore user."));
      }

      toast.success("User restored successfully.");
      onUserRestored?.();
    } catch (requestError) {
      console.error("Error restoring user:", requestError);
      toast.error(requestError.message || "Failed to restore user.");
    } finally {
      setIsRestoring(false);
    }
  };

  const handlePermanentDelete = async () => {
    if (!user.id) {
      toast.error(
        "This user cannot be permanently deleted because their ID is missing.",
      );
      return;
    }

    const confirmed = window.confirm(
      `Permanently delete ${user.name || user.email || "this user"}? This cannot be undone and will also delete their stores and related reviews and account data.`,
    );
    if (!confirmed) {
      return;
    }

    setIsPermanentlyDeleting(true);
    try {
      const response = await fetch(`${userUrl}/permanent`, {
        method: "DELETE",
        headers,
      });

      if (!response.ok) {
        throw new Error(
          await getErrorMessage(response, "Failed to permanently delete user."),
        );
      }

      toast.success("User permanently deleted.");
      onUserDeleted?.();
    } catch (requestError) {
      console.error("Error permanently deleting user:", requestError);
      toast.error(
        requestError.message || "Failed to permanently delete user.",
      );
    } finally {
      setIsPermanentlyDeleting(false);
    }
  };

  const handleToggleReviews = async () => {
    if (showReviews) {
      setShowReviews(false);
      return;
    }

    setShowReviews(true);
    if (reviews.length > 0) {
      return;
    }

    setReviewsLoading(true);
    setReviewsError("");
    try {
      const response = await fetch(
        `${import.meta.env.VITE_URL}/reviews/user/${encodeURIComponent(user.id)}`,
        { headers },
      );

      if (!response.ok) {
        throw new Error(await getErrorMessage(response, "Failed to load reviews."));
      }

      const data = await response.json();
      const fetchedReviews = Array.isArray(data) ? data : data.reviews;
      if (!Array.isArray(fetchedReviews)) {
        throw new Error("The reviews response did not contain a review list.");
      }
      setReviews(fetchedReviews);
    } catch (requestError) {
      console.error("Error fetching user reviews:", requestError);
      setReviewsError(requestError.message || "Failed to load reviews.");
    } finally {
      setReviewsLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-8 pt-28 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <button
          type="button"
          onClick={onBack}
          disabled={isBusy}
          className="mb-5 inline-flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-slate-600 transition hover:bg-white hover:text-blue-700 disabled:opacity-50"
        >
          <LuArrowLeft aria-hidden="true" />
          Back to users
        </button>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-6 sm:px-8">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-blue-700">
                  User management
                </p>
                <h1 className="break-words text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  {user.name || "User details"}
                </h1>
                <p className="mt-1 break-all text-sm text-slate-500">
                  {user.email || "No email address"}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {!isDeleted && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        isEditing ? handleCancelEditing() : setIsEditing(true)
                      }
                      disabled={isBusy}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <LuPencil aria-hidden="true" />
                      {isEditing ? "Cancel edit" : "Edit user"}
                    </button>
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={isBusy}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-sm font-semibold text-rose-700 shadow-sm transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <LuTrash2 aria-hidden="true" />
                      Delete
                    </button>
                  </>
                )}
                {isDeleted ? (
                  <>
                    <button
                      type="button"
                      onClick={handleRestore}
                      disabled={isBusy}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <LuRotateCcw aria-hidden="true" />
                      {isRestoring ? "Restoring..." : "Restore user"}
                    </button>
                    <button
                      type="button"
                      onClick={handlePermanentDelete}
                      disabled={isBusy}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-sm font-semibold text-rose-700 shadow-sm transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <LuTrash2 aria-hidden="true" />
                      {isPermanentlyDeleting
                        ? "Deleting permanently..."
                        : "Delete permanently"}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleStatusChange}
                      disabled={isBusy}
                      className={`inline-flex items-center justify-center gap-2 rounded-lg border bg-white px-3.5 py-2 text-sm font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${
                        isActive
                          ? "border-amber-200 text-amber-800 hover:bg-amber-50"
                          : "border-emerald-200 text-emerald-800 hover:bg-emerald-50"
                      }`}
                    >
                      {isActive ? (
                        <LuLock aria-hidden="true" />
                      ) : (
                        <LuLockOpen aria-hidden="true" />
                      )}
                      {isUpdatingStatus
                        ? isActive
                          ? "Suspending..."
                          : "Activating..."
                        : isActive
                          ? "Suspend"
                          : "Reactivate"}
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleReviews}
                      aria-expanded={showReviews}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100"
                    >
                      <LuStar aria-hidden="true" />
                      {showReviews ? "Hide reviews" : "View reviews"}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-8">
            {isDeleted && (
              <p className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                This account is soft-deleted. Restore it to make it active
                again.
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            {isEditing ? (
              <form onSubmit={handleSubmit}>
                <div className="mb-5">
                  <h2 className="text-lg font-semibold text-slate-900">
                    Edit account details
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Update the user&apos;s profile information and role.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <label className="block text-sm font-medium text-slate-700">
                    Name
                    <input
                      id="user-name"
                      name="name"
                      type="text"
                      value={formData.name}
                      onChange={handleInputChange}
                      required
                      autoComplete="name"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 shadow-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    Email
                    <input
                      id="user-email"
                      name="email"
                      type="email"
                      value={formData.email}
                      onChange={handleInputChange}
                      required
                      autoComplete="email"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 shadow-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </label>
                  <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
                    <span className="mb-1.5 block">Role</span>
                    <select
                      id="user-role"
                      value={selectedRole}
                      onChange={(event) => setSelectedRole(event.target.value)}
                      disabled={isBusy}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 shadow-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:max-w-sm"
                    >
                      <option value="user">User</option>
                      <option value="admin">Admin</option>
                    </select>
                  </label>
                </div>
                <div className="mt-7 flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={handleCancelEditing}
                    disabled={isBusy}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSaving ? "Saving changes..." : "Save changes"}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="mb-6 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      Account overview
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Profile details and current account status.
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                      isDeleted
                        ? "bg-rose-50 text-rose-700"
                        : isActive
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {isDeleted ? "Deleted" : isActive ? "Active" : "Suspended"}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Name
                    </p>
                    <p className="mt-2 break-words font-medium text-slate-900">
                      {user.name || "N/A"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Email
                    </p>
                    <p className="mt-2 break-all font-medium text-slate-900">
                      {user.email || "N/A"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:col-span-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Role
                    </p>
                    <p className="mt-2 font-medium capitalize text-slate-900">
                      {role}
                    </p>
                  </div>
                </div>
              </>
            )}

            {showReviews && !isDeleted && (
              <section className="mt-8 border-t border-slate-200 pt-6">
                <div className="mb-4">
                  <h2 className="text-lg font-semibold text-slate-900">
                    Reviews and ratings
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Stores reviewed by this user.
                  </p>
                </div>
                {reviewsLoading ? (
                  <p role="status" className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                    Loading reviews...
                  </p>
                ) : reviewsError ? (
                  <p
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                  >
                    {reviewsError}
                  </p>
                ) : reviews.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                    This user has no reviews.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {reviews.map((review, index) => (
                      <li
                        key={review.id || index}
                        className="rounded-xl border border-slate-200 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-semibold text-slate-900">
                            {review.store?.name || "Store"}
                          </h3>
                          {review.rating != null && (
                            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-sm font-semibold text-amber-800">
                              {review.rating} / 5
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-sm leading-6 text-slate-700">
                          {review.comment || "No written review."}
                        </p>
                        {review.createdAt && (
                          <p className="mt-3 text-xs text-slate-500">
                            {new Date(review.createdAt).toLocaleDateString()}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        </section>
      </div>
    </main>
  );
};

export default EditUser;
