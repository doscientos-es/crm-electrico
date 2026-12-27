import {
	AlertTriangle,
	Building2,
	CalendarDays,
	FileArchive,
	FileText,
	Home,
	type LucideIcon,
	Megaphone,
	Settings,
	ShieldCheck,
	Wallet,
	Zap,
} from "lucide-react";
import { canAccessCustomers, canAccessModule, canViewAnnouncements, canViewSettlements, type CustomerAccessProfile } from "../lib/permissions";
import type { AppRole } from "../types/database.types";

interface NavItem {
	href: string;
	label: string;
	icon: LucideIcon;
	description: string;
	section?: "daily" | "settings";
	enabled?: boolean;
	canAccess?: (role: AppRole | null | undefined) => boolean;
}

export const navItems: NavItem[] = [
	{
		href: "/agenda",
		label: "Agenda",
		icon: CalendarDays,
		section: "daily",
		description: "Calendario de reuniones, renovaciones y contactos programados.",
	},
	{
		href: "/announcements",
		label: "Anuncios",
		icon: Megaphone,
		section: "daily",
		description: "Noticias y comunicados de la empresa.",
		canAccess: canViewAnnouncements,
	},
	{
		href: "/dashboard",
		label: "Dashboard",
		icon: Home,
		description:
			"Resumen ejecutivo: KPIs, actividad reciente y estado general de la cartera.",
	},
	{
		href: "/customers",
		label: "Clientes",
		icon: Building2,
		description:
			"Gestión completa de clientes: contratos, documentos y seguimiento comercial.",
	},
	{
		href: "/contracts",
		label: "Contratos",
		icon: FileText,
		description:
			"Listado global de todos los contratos. Busca por número, CUPS, comercializadora o producto.",
	},
	{
		href: "/renewals",
		label: "Renovaciones",
		icon: ShieldCheck,
		description:
			"Cola automática de clientes con contrato próximo a vencer (10–12 meses). Gestiona avisos y marca renovaciones.",
	},
	{
		href: "/documents",
		label: "Documentos",
		icon: FileArchive,
		description:
			"Repositorio centralizado de archivos: contratos, DNIs, propuestas y facturas de todos los clientes.",
	},
	{
		href: "/incidents",
		label: "Incidencias",
		icon: AlertTriangle,
		description: "Contratos con incidencias y su motivo.",
	},
	{
		href: "/settlements",
		label: "Mis liquidaciones",
		icon: Wallet,
		description: "Contratos pendientes de liquidar y liquidados.",
		canAccess: canViewSettlements,
	},
	{
		href: "/settings",
		label: "Ajustes",
		icon: Settings,
		section: "settings",
		description:
			"Configuración de la organización, usuarios, roles y preferencias de la aplicación.",
	},
];

const customerPages = new Set(['/dashboard', '/customers', '/contracts', '/renewals', '/documents', '/incidents']);

export function canOpenModule(path: string, profile: CustomerAccessProfile) {
	switch (path) {
		case '/customers/print': return canAccessModule(profile, 'customers.print');
		case '/contracts':
		case '/renewals': return canAccessModule(profile, 'contracts.read');
		case '/incidents': return canAccessModule(profile, 'incidents.read');
		case '/documents': return canAccessModule(profile, 'documents.read');
		case '/agenda': return canAccessModule(profile, 'agenda.personal') || canAccessModule(profile, 'agenda.team');
		case '/announcements': return canAccessModule(profile, 'announcements.read');
		case '/settlements': return canAccessModule(profile, 'settlements.own');
		default: return !customerPages.has(path) || canAccessCustomers(profile);
	}
}

export function visibleNavItems(role: AppRole | null | undefined, profile?: CustomerAccessProfile | null) {
	return navItems.filter((item) => item.enabled !== false
		&& (profile ? canOpenModule(item.href, profile) : !item.canAccess || item.canAccess(role)));
}

export const appBrand = {
	name: "Ahorrafácilluz CRM",
	description: "Asesoría energética",
	icon: Zap,
};
