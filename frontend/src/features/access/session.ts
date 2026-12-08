export type Membership = {
	id: string;
	company: { id: string; name: string };
	roles: string[];
	permissions: string[];
	workspaces: { id: string; name: string }[];
};

export type Session = {
	user: { username: string };
	memberships: Membership[];
	active_membership_id: string | null;
};

export const roleLabels: Record<string, string> = {
	company_admin: "Company administrator",
	dispatcher: "Dispatcher",
	fleet_manager: "Fleet manager",
};

export function describeRoles(roles: string[]) {
	return roles.map((role) => roleLabels[role] ?? role).join(", ");
}

/** Extracts the workspace id from /workspaces/<id>/ paths; null elsewhere. */
export function workspaceIdFromPath(pathname: string | null) {
	const match = pathname?.match(/^\/workspaces\/([^/]+)(?:\/|$)/);
	return match ? decodeURIComponent(match[1]) : null;
}
