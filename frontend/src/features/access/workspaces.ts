import type { IconName } from "../../components/icons";
import type { DirectoryKind } from "../directories/kinds";

export type CountKey = DirectoryKind | "users";

export type WorkspaceMeta = {
	icon: IconName;
	tone: "neutral" | "primary" | "accent";
	description: string;
	/** Shown under the title on the workspace page. */
	summary: string;
	/** Real record counts surfaced on the launcher card, each gated by a permission. */
	shortcuts: { key: CountKey; label: string; permission: string }[];
};

/**
 * Presentation for the workspaces the backend currently offers. Which
 * workspaces a user sees is decided by Django; this only supplies icons and copy.
 */
export const workspaceMeta: Record<string, WorkspaceMeta> = {
	company: {
		icon: "building",
		tone: "neutral",
		description: "Manage company details, users, roles and access.",
		summary: "Update company details and control who can access this company.",
		shortcuts: [{ key: "users", label: "Users", permission: "members.manage" }],
	},
	operations: {
		icon: "route",
		tone: "primary",
		description: "Manage customer bookings and prepare shipments for dispatch.",
		summary: "Manage bookings and the customer, vehicle and driver records your team works from.",
		shortcuts: [
			{ key: "customers", label: "Customers", permission: "customers.read" },
			{ key: "vehicles", label: "Vehicles", permission: "vehicles.read" },
			{ key: "drivers", label: "Drivers", permission: "drivers.read" },
		],
	},
	fleet: {
		icon: "truck",
		tone: "accent",
		description: "Maintain vehicle and driver records for your fleet.",
		summary: "Maintain vehicle and driver records for your fleet.",
		shortcuts: [
			{ key: "vehicles", label: "Vehicles", permission: "vehicles.read" },
			{ key: "drivers", label: "Drivers", permission: "drivers.read" },
		],
	},
};

export const fallbackMeta: WorkspaceMeta = {
	icon: "grid",
	tone: "neutral",
	description: "Open this workspace.",
	summary: "",
	shortcuts: [],
};

export function metaFor(id: string) {
	return workspaceMeta[id] ?? fallbackMeta;
}
