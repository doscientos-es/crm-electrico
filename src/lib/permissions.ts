import type { AppRole } from "../types/database.types";

export interface CustomerPermissions {
	can_view: boolean;
	can_create: boolean;
	can_edit: boolean;
	module_overrides?: CommercialModuleOverrides;
}

export const commercialModules = [
	{ label: 'Clientes', actions: [['customers.export', 'Exportar listado'], ['customers.print', 'Imprimir resumen']] },
	{ label: 'Contratos', actions: [['contracts.read', 'Consultar contratos'], ['contracts.write', 'Crear y editar contratos'], ['contracts.export', 'Exportar contratos']] },
	{ label: 'Renovaciones', actions: [['renewals.follow_up', 'Gestionar el seguimiento']] },
	{ label: 'Incidencias', actions: [['incidents.read', 'Consultar incidencias'], ['incidents.resolve', 'Gestionar incidencias']] },
	{ label: 'Documentos', actions: [['documents.read', 'Consultar archivos'], ['documents.upload', 'Subir archivos']] },
	{ label: 'Agenda', actions: [['agenda.personal', 'Usar agenda personal'], ['agenda.team', 'Usar agenda compartida']] },
	{ label: 'Anuncios', actions: [['announcements.read', 'Leer anuncios']] },
	{ label: 'Liquidaciones', actions: [['settlements.own', 'Consultar liquidaciones propias']] },
] as const;

export type CommercialModuleAction = typeof commercialModules[number]['actions'][number][0];
export type CommercialModuleOverrides = Partial<Record<CommercialModuleAction, boolean>>;

export function commercialDefault(action: CommercialModuleAction) {
	return action !== 'settlements.own';
}

export function canAccessModule(profile: CustomerAccessProfile | null | undefined, action: CommercialModuleAction): boolean {
	if (!profile || profile.is_active === false) return false;
	if (profile.role !== 'sales') {
		if (action === 'settlements.own') return canViewSettlements(profile.role);
		return !['contracts.write', 'renewals.follow_up', 'incidents.resolve', 'documents.upload'].includes(action)
			|| writeRoles.includes(profile.role);
	}
	const permitted = (key: CommercialModuleAction) => profile.customer_permissions?.module_overrides?.[key] ?? commercialDefault(key);
	if (!permitted(action)) return false;
	if (action.startsWith('agenda.') || action === 'announcements.read') return true;
	if (!canAccessCustomers(profile)) return false;
	if (action.startsWith('customers.')) return true;
	if (action.startsWith('documents.')) return permitted('documents.read');
	if (!permitted('contracts.read')) return false;
	if (action === 'incidents.resolve' && !permitted('incidents.read')) return false;
	if (action === 'incidents.resolve' || action === 'renewals.follow_up') return permitted('contracts.write');
	return true;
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
