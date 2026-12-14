export const getUserRole = (user) => {
  const role = user?.roles?.[0]?.role || user?.roles?.[0] || user?.role;

  if (typeof role === "string") {
    return role;
  }

  return role?.name || role?.displayName || null;
};
