import type { Role } from "./types";

const order: Record<Role, number> = {
  viewer: 0,
  member: 1,
  admin: 2,
  owner: 3,
};

export const atLeast = (role: Role, min: Role) => order[role] >= order[min];

/** Viewers read; members edit tasks; admins manage people; owners manage everything. */
export const can = {
  editTasks: (role: Role) => atLeast(role, "member"),
  manageMembers: (role: Role) => atLeast(role, "admin"),
  manageProjects: (role: Role) => atLeast(role, "admin"),
  /** Admins can assign anything below their own level; owners can assign owner. */
  assignableRoles: (role: Role): Role[] =>
    role === "owner"
      ? ["owner", "admin", "member", "viewer"]
      : role === "admin"
        ? ["admin", "member", "viewer"]
        : [],
  /** Whether `actor` may change or remove a member currently holding `target`. */
  changeMember: (actor: Role, target: Role) =>
    actor === "owner" || (actor === "admin" && target !== "owner"),
};
