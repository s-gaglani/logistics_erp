"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError, api, mutate } from "../../lib/api";
import styles from "./access.module.css";
import { CompanyAdmin } from "../company/company-admin";
import { DirectoryWorkspace } from "../directories/directory-workspace";

type Membership = {
	id: string;
	company: { id: string; name: string };
	roles: string[];
	permissions: string[];
	workspaces: { id: string; name: string }[];
};
type Session = {
	user: { username: string };
	memberships: Membership[];
	active_membership_id: string | null;
};
type Workspace = {
	id: string;
	name: string;
	company: { id: string; name: string };
};

export function AccessPortal({ workspaceId }: { workspaceId?: string }) {
	const [revision, setRevision] = useState(0);
	const [dirty, setDirty] = useState(false);
	useEffect(() => {
		const refresh = () => {
			if (!dirty) setRevision((value) => value + 1);
		};
		window.addEventListener("focus", refresh);
		return () => window.removeEventListener("focus", refresh);
	}, [dirty]);
	return (
		<AccessSession
			dirty={dirty}
			onDirtyChange={setDirty}
			key={revision}
			workspaceId={workspaceId}
			onRetry={() => setRevision((value) => value + 1)}
		/>
	);
}

function AccessSession({
	workspaceId,
	onRetry,
	dirty,
	onDirtyChange,
}: {
	workspaceId?: string;
	onRetry: () => void;
	dirty: boolean;
	onDirtyChange: (value: boolean) => void;
}) {
	const [session, setSession] = useState<Session | null>(null);
	const [workspace, setWorkspace] = useState<Workspace | null>(null);
	const [loading, setLoading] = useState(true);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState("");
	const [loadFailed, setLoadFailed] = useState(false);

	useEffect(() => {
		const controller = new AbortController();
		async function load() {
			setLoading(true);
			setSession(null);
			setWorkspace(null);
			setError("");
			setLoadFailed(false);
			try {
				const current = await api<Session>("auth/session/", {
					signal: controller.signal,
				});
				if (workspaceId) {
					const detail = await api<Workspace>(
						`workspaces/${encodeURIComponent(workspaceId)}/`,
						{
							signal: controller.signal,
						},
					);
					if (!controller.signal.aborted) setWorkspace(detail);
				}
				if (!controller.signal.aborted) setSession(current);
			} catch (failure) {
				if (controller.signal.aborted) return;
				if (!(failure instanceof ApiError && failure.status === 401)) {
					setLoadFailed(true);
					setError(
						failure instanceof Error
							? failure.message
							: "Unable to load your workspace.",
					);
				}
			} finally {
				if (!controller.signal.aborted) setLoading(false);
			}
		}
		void load();
		return () => {
			controller.abort();
		};
	}, [workspaceId]);

	async function login(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (pending) return;
		const data = new FormData(event.currentTarget);
		await changeAccess("auth/login/", {
			username: data.get("username"),
			password: data.get("password"),
		});
	}

	async function changeAccess(path: string, data: unknown = {}) {
		if (pending) return;
		if (dirty && !window.confirm("Discard unsaved changes?")) return;
		onDirtyChange(false);
		setPending(true);
		setError("");
		try {
			await mutate(path, data);
			window.location.replace("/");
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "The request could not be completed.",
			);
			setPending(false);
		}
	}

	if (loading) {
		return (
			<main className="page" aria-busy="true">
				<p role="status">Loading your accountÃ¢â‚¬Â¦</p>
			</main>
		);
	}

	if (loadFailed) {
		return (
			<main className="page">
				<h1>Workspace unavailable</h1>
				<p role="alert">{error}</p>
				<div className={styles.actions}>
					<button type="button" onClick={onRetry}>
						Try again
					</button>
					<Link href="/">Return to your account</Link>
				</div>
			</main>
		);
	}

	if (!session) {
		return (
			<main className={styles.signIn}>
				<h1>Sign in</h1>
				<p>Access your company workspace.</p>
				<form onSubmit={login} className={styles.form}>
					<label htmlFor="username">Username</label>
					<input
						id="username"
						name="username"
						autoComplete="username"
						maxLength={150}
						required
						disabled={pending}
					/>
					<label htmlFor="password">Password</label>
					<input
						id="password"
						name="password"
						type="password"
						autoComplete="current-password"
						maxLength={1024}
						required
						disabled={pending}
					/>
					{error && (
						<p className={styles.error} role="alert">
							{error}
						</p>
					)}
					<button type="submit" className={styles.primary} disabled={pending}>
						{pending ? "Signing inÃ¢â‚¬Â¦" : "Sign in"}
					</button>
				</form>
				<p className={styles.help}>
					For account access or password help, contact your administrator.
				</p>
			</main>
		);
	}

	if (pending) {
		return (
			<main className="page">
				<p role="status">Updating your sessionÃ¢â‚¬Â¦</p>
			</main>
		);
	}

	const active = session.memberships.find(
		(item) => item.id === session.active_membership_id,
	);

	return (
		<main className="page">
			<div className={styles.accountBar}>
				<span>Signed in as {session.user.username}</span>
				<button type="button" onClick={() => changeAccess("auth/logout/")}>
					Sign out
				</button>
			</div>
			{error && (
				<p className={styles.error} role="alert">
					{error}
				</p>
			)}
			{session.memberships.length === 0 ? (
				<>
					<h1>Company access required</h1>
					<p>Ask your administrator to activate your company membership.</p>
				</>
			) : (
				<>
					<label className={styles.companyPicker}>
						Company
						<select
							value={session.active_membership_id ?? ""}
							onChange={(event) =>
								changeAccess("auth/company/", {
									membership_id: event.currentTarget.value,
								})
							}
						>
							<option value="" disabled>
								Select a company
							</option>
							{session.memberships.map((item) => (
								<option key={item.id} value={item.id}>
									{item.company.name}
								</option>
							))}
						</select>
					</label>
					<h1>
						{workspace?.name ?? active?.company.name ?? "Select your company"}
					</h1>
					{workspace?.id === "company" && active ? (
						<CompanyAdmin
							companyId={active.company.id}
							onDirtyChange={onDirtyChange}
						/>
					) : workspace &&
						active &&
						(workspace.id === "operations" || workspace.id === "fleet") ? (
						<DirectoryWorkspace
							companyId={active.company.id}
							workspace={workspace.id}
							permissions={active.permissions}
							onDirtyChange={onDirtyChange}
						/>
					) : workspace ? (
						<section className={styles.panel}>
							<h2>{workspace.company.name}</h2>
							<p>
								Your workspace access is active. Operational features will
								appear here as they become available.
							</p>
							<Link href="/">All workspaces</Link>
						</section>
					) : (
						active && (
							<>
								<p>Choose a workspace to continue.</p>
								<nav aria-label="Your workspaces" className={styles.workspaces}>
									{active.workspaces.map((item) => (
										<Link
											className={styles.workspaceLink}
											key={item.id}
											href={`/workspaces/${item.id}`}
										>
											{item.name}
											<span aria-hidden="true"> Ã¢â€ â€™</span>
										</Link>
									))}
								</nav>
								{active.workspaces.length === 0 && (
									<p>
										Ask your administrator to assign a role for workspace
										access.
									</p>
								)}
							</>
						)
					)}
				</>
			)}
		</main>
	);
}
