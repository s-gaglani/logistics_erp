"use client";

import { usePathname } from "next/navigation";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { ApiError, api, mutate } from "../../lib/api";
import { Button, Notice } from "../../components/ui";
import { AppChrome } from "./app-chrome";
import { type ShellContextValue, ShellContext } from "./shell-context";
import type { Session } from "./session";
import { ShellSkeleton } from "./skeletons";
import { SignIn } from "./sign-in";
import styles from "./shell.module.css";

type State =
	| { status: "loading" }
	| { status: "error"; message: string }
	| { status: "signedOut" }
	| { status: "ready"; session: Session };

const discardMessage = "Discard unsaved changes?";

function sameAccess(a: Session, b: Session) {
	return (
		a.active_membership_id === b.active_membership_id &&
		JSON.stringify(a.memberships) === JSON.stringify(b.memberships)
	);
}

/**
 * Owns the Django session and the persistent application chrome. Pages render
 * as children, so the header and sidebar stay mounted while routes change.
 */
export function PortalShell({ children }: { children: ReactNode }) {
	const [state, setState] = useState<State>({ status: "loading" });
	const [attempt, setAttempt] = useState(0);
	const [revision, setRevision] = useState(0);
	const [pending, setPending] = useState(false);
	const [accessError, setAccessError] = useState("");
	const dirtyRef = useRef(false);
	const pendingRef = useRef(false);
	const pathname = usePathname();

	// biome-ignore lint/correctness/useExhaustiveDependencies: attempt is the retry trigger.
	useEffect(() => {
		const controller = new AbortController();
		setState({ status: "loading" });
		api<Session>("auth/session/", { signal: controller.signal })
			.then((session) => setState({ status: "ready", session }))
			.catch((failure: unknown) => {
				if (controller.signal.aborted) return;
				if (failure instanceof ApiError && failure.status === 401) {
					setState({ status: "signedOut" });
				} else {
					setState({
						status: "error",
						message:
							failure instanceof Error
								? failure.message
								: "Unable to load your workspace.",
					});
				}
			});
		return () => controller.abort();
	}, [attempt]);

	// Another tab may have switched company or signed out. Re-check quietly on
	// focus, but never while edits are unsaved. A changed company remounts the
	// page content so no data from the previous company stays on screen.
	useEffect(() => {
		if (state.status !== "ready") return;
		const current = state.session;
		let stopped = false;
		async function refresh() {
			if (dirtyRef.current || pendingRef.current) return;
			try {
				const next = await api<Session>("auth/session/");
				if (stopped || sameAccess(current, next)) return;
				setState({ status: "ready", session: next });
				setRevision((value) => value + 1);
			} catch (failure) {
				if (!stopped && failure instanceof ApiError && failure.status === 401) {
					setState({ status: "signedOut" });
				}
			}
		}
		window.addEventListener("focus", refresh);
		return () => {
			stopped = true;
			window.removeEventListener("focus", refresh);
		};
	}, [state]);

	useEffect(() => {
		const warn = (event: BeforeUnloadEvent) => {
			if (dirtyRef.current) event.preventDefault();
		};
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, []);

	// Client-side navigation ends whatever the previous screen was editing.
	// biome-ignore lint/correctness/useExhaustiveDependencies: pathname is the trigger, not a value read here.
	useEffect(() => {
		dirtyRef.current = false;
	}, [pathname]);

	const setDirty = useCallback((value: boolean) => {
		dirtyRef.current = value;
	}, []);

	const confirmDiscard = useCallback(() => {
		if (dirtyRef.current && !window.confirm(discardMessage)) return false;
		dirtyRef.current = false;
		return true;
	}, []);

	const expireSession = useCallback(() => {
		dirtyRef.current = false;
		setState({ status: "signedOut" });
	}, []);

	const refreshSession = useCallback(async () => {
		try {
			const next = await api<Session>("auth/session/");
			setState((prev) => (prev.status === "ready" ? { status: "ready", session: next } : prev));
		} catch (failure) {
			if (failure instanceof ApiError && failure.status === 401) {
				dirtyRef.current = false;
				setState({ status: "signedOut" });
			}
		}
	}, []);

	const changeAccess = useCallback(
		async (path: string, data: unknown = {}) => {
			if (pendingRef.current) return;
			if (!confirmDiscard()) return;
			pendingRef.current = true;
			setPending(true);
			setAccessError("");
			try {
				await mutate(path, data);
				window.location.replace("/");
			} catch (failure) {
				setAccessError(
					failure instanceof Error
						? failure.message
						: "The request could not be completed.",
				);
				pendingRef.current = false;
				setPending(false);
			}
		},
		[confirmDiscard],
	);

	const value = useMemo<ShellContextValue | null>(() => {
		if (state.status !== "ready") return null;
		const active =
			state.session.memberships.find(
				(item) => item.id === state.session.active_membership_id,
			) ?? null;
		return {
			session: state.session,
			active,
			dirtyRef,
			setDirty,
			confirmDiscard,
			changeAccess,
			pending,
			expireSession,
			refreshSession,
		};
	}, [state, setDirty, confirmDiscard, changeAccess, pending, expireSession, refreshSession]);

	if (state.status === "loading") {
		return <ShellSkeleton label="Loading your account…" />;
	}

	if (state.status === "error") {
		return (
			<main className={styles.fullPage}>
				<div className={styles.errorCard}>
					<h1 className={styles.errorTitle}>Workspace unavailable</h1>
					<Notice tone="danger" role="alert">
						{state.message}
					</Notice>
					<div>
						<Button variant="primary" onClick={() => setAttempt((n) => n + 1)}>
							Try again
						</Button>
					</div>
				</div>
			</main>
		);
	}

	if (state.status === "signedOut") {
		return (
			<SignIn
				pending={pending}
				error={accessError}
				onSubmit={(credentials) => {
					void changeAccess("auth/login/", credentials);
				}}
			/>
		);
	}

	if (pending || !value) {
		return <ShellSkeleton label="Updating your session…" />;
	}

	return (
		<ShellContext.Provider value={value}>
			<AppChrome accessError={accessError} revision={revision}>
				{children}
			</AppChrome>
		</ShellContext.Provider>
	);
}
