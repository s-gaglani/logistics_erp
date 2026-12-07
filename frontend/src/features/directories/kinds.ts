import type { IconName } from "../../components/icons";
import { api } from "../../lib/api";

export type DirectoryKind = "customers" | "vehicles" | "drivers";

export type Field = {
	key: string;
	label: string;
	max: number;
	required?: boolean;
	type?: "email" | "tel";
	group: "identity" | "contact";
};

export const directories: Record<
	DirectoryKind,
	{
		title: string;
		singular: string;
		icon: IconName;
		description: string;
		fields: Field[];
	}
> = {
	customers: {
		title: "Customers",
		singular: "customer",
		icon: "briefcase",
		description: "Companies and people you transport goods for.",
		fields: [
			{ key: "code", label: "Customer code", max: 40, required: true, group: "identity" },
			{ key: "name", label: "Customer name", max: 160, required: true, group: "identity" },
			{ key: "contact_name", label: "Contact name", max: 160, group: "contact" },
			{ key: "email", label: "Email", max: 254, type: "email", group: "contact" },
			{ key: "phone", label: "Phone", max: 32, type: "tel", group: "contact" },
		],
	},
	vehicles: {
		title: "Vehicles",
		singular: "vehicle",
		icon: "truck",
		description: "Vehicles identified by registration number.",
		fields: [
			{ key: "code", label: "Registration number", max: 40, required: true, group: "identity" },
			{ key: "name", label: "Vehicle name", max: 160, required: true, group: "identity" },
		],
	},
	drivers: {
		title: "Drivers",
		singular: "driver",
		icon: "steering",
		description: "Drivers identified by a company driver code.",
		fields: [
			{ key: "code", label: "Driver code", max: 40, required: true, group: "identity" },
			{ key: "name", label: "Driver name", max: 160, required: true, group: "identity" },
			{ key: "phone", label: "Phone", max: 32, type: "tel", group: "contact" },
		],
	},
};

type CountPage = { company_id: string; count: number };

/**
 * Number of active records in a directory for the current company. The list
 * endpoint is already company-scoped, so this reuses it rather than adding a
 * second API surface.
 */
export async function fetchActiveCount(
	kind: DirectoryKind,
	companyId: string,
	signal?: AbortSignal,
) {
	const result = await api<CountPage>(`${kind}/?page=1&status=active`, { signal });
	if (result.company_id !== companyId) {
		throw new Error("Your active company changed. Reload before continuing.");
	}
	return result.count;
}
