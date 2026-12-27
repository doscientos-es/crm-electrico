import type { AppRole } from "../types/database.types";

export interface CustomerPermissions {
	can_view: boolean;
	can_create: boolean;
	can_edit: boolean;
}

export interface CustomerAccessProfile {
	role: AppRole;
	is_active?: boolean;
	customer_permissions?: CustomerPermissions | null;
}

export const defaultCustomerPermissions: CustomerPermissions = {
	can_view: true, can_create: true, can_edit: true,
};

export function canAccessCustomers(
	profile: CustomerAccessProfile | null | undefined,
	action: "read" | "create" | "update" = "read",
) {
	if (!profile || profile.is_active === false) return false;
	if (profile.role !== "sales") {
		return action === "read" || profile.role === "owner" || profile.role === "admin";
	}
	const permissions = profile.customer_permissions ?? defaultCustomerPermissions;
	return permissions.can_view && (action === "read"
		|| (action === "create" ? permissions.can_create : permissions.can_edit));
}

const writeRoles: AppRole[] = ["owner", "admin", "sales"];
const techRoles: AppRole[] = ["owner", "admin", "technician"];

export function canViewAllCustomers(role: AppRole) {
	return role === "owner" || role === "admin";
}

export function canDownloadPdf(role: AppRole) {
	return role === "owner" || role === "admin";
}

export function canViewCompanyCommission(role: AppRole) {
	return role === "owner" || role === "admin";
}

export function canViewSettlements(role: AppRole | null | undefined) {
	return role === "owner" || role === "admin";
}

export function canViewAnnouncements(role: AppRole | null | undefined) {
	return role != null;
}

export function canPublishAnnouncements(role: AppRole | null | undefined) {
	return role === "owner" || role === "admin";
}

export function can(role: AppRole, action: string) {
	if (role === "owner") return true;
	if (action === "settings:write") return role === "admin";
	if (action === "customers:view-all") return canViewAllCustomers(role);
	if (action.startsWith("installation:")) return techRoles.includes(role);
	if (action.endsWith(":read")) return true;
	if (action.endsWith(":write")) return writeRoles.includes(role);
	return role !== "viewer";
}
