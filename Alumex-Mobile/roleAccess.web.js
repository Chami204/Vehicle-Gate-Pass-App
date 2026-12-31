import { supabase } from "./supabase.web";

// ============================================
// GET AUTHENTICATED USER ROLE
// ============================================

export async function getUserRole() {

  const { data, error } =
    await supabase.rpc(
      "get_my_gatepass_role"
    );

  if (error) {
    throw new Error(
      "Unable to identify your assigned role."
    );
  }

  if (!data || data === "Access Denied") {

    throw new Error(
      "Your account is disabled or unauthorized."
    );

  }

  return data;
}

// ============================================
// DASHBOARD PERMISSIONS
// ============================================

export function getPermissions(role) {

  const permissions = {

    Requisitioner: [
      "request",
      "status",
    ],

    "Department Manager": [
      "request",
      "status",
      "manager",
    ],

    "Vehicle Allocator": [
      "request",
      "status",
      "allocator",
    ],

    "HR Manager": [
      "request",
      "status",
      "hr",
    ],

    Security: [
      "security",
    ],

    Driver: [
      "driver",
    ],

    Administrator: [
      "request",
      "status",
      "manager",
      "allocator",
      "hr",
      "security",
      "driver",
      "admin",
    ],

  };

  return Object.hasOwn(permissions, role)
    ? permissions[role]
    : [];
}

// ============================================
// CHECK SECTION ACCESS
// ============================================

export function canAccess(role, section) {

  return getPermissions(role).includes(
    section
  );

}