"use client";

import { createContext, type RefObject, useContext } from "react";
import type { Membership, Session } from "./session";

export type ShellContextValue = {
	session: Session;
	/** The membership selected for this browser session; null until a company is chosen. */
	active: Membership | null;
	/** True while the current screen holds unsaved edits. */
	dirtyRef: RefObject<boolean>;
	setDirty: (value: boolean) => void;
	/** Asks before discarding unsaved edits. Returns false if the user keeps editing. */
	confirmDiscard: () => boolean;
	/** Posts a session change (company switch, sign-out) and reloads on success. */
	changeAccess: (path: string, data?: unknown) => Promise<void>;
	pending: boolean;
	/** Call when any request reports 401: shows the sign-in screen without a reload. */
	expireSession: () => void;
	/** Re-reads the session in place, for example after a company is renamed. */
	refreshSession: () => Promise<void>;
};

export const ShellContext = createContext<ShellContextValue | null>(null);

export function useShell() {
	const value = useContext(ShellContext);
	if (!value) throw new Error("useShell must be used inside PortalShell.");
	return value;
}
