"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "../../components/icons";
import { EmptyState, Skeleton } from "../../components/ui";
import { api } from "../../lib/api";
import { type DirectoryKind, fetchActiveCount } from "../directories/kinds";
import { describeRoles, type Membership } from "./session";
import { useShell } from "./shell-context";
import styles from "./launcher.module.css";
import { type CountKey, metaFor } from "./workspaces";

type Count =
	| { state: "loading" }
	| { state: "ready"; value: number }
	| { state: "unavailable" };

async function fetchCount(key: CountKey, companyId: string, signal: AbortSignal) {
	if (key !== "users") return fetchActiveCount(key as DirectoryKind, companyId, signal);
	const result = await api<{ company_id: string; count: number }>(
		"administration/members/?page=1",
		{ signal },
	);
	if (result.company_id !== companyId) {
		throw new Error("Your active company changed. Reload before continuing.");
	}
	return result.count;
}

/**
 * Real, company-scoped counts for the shortcuts the user may open. A failed
 * count is simply omitted: the launcher must stay usable without it.
 */
function useCounts(active: Membership) {
	const keys = useMemo(() => {
		const wanted = new Set<CountKey>();
		for (const workspace of active.workspaces) {
			for (const shortcut of metaFor(workspace.id).shortcuts) {
				if (active.permissions.includes(shortcut.permission)) wanted.add(shortcut.key);
			}
		}
		return [...wanted];
	}, [active]);
	const [counts, setCounts] = useState<Partial<Record<CountKey, Count>>>({});

	useEffect(() => {
		const controller = new AbortController();
		setCounts(Object.fromEntries(keys.map((key) => [key, { state: "loading" } as Count])));
		for (const key of keys) {
			fetchCount(key, active.company.id, controller.signal)
				.then((value) => {
					if (!controller.signal.aborted) {
						setCounts((prev) => ({ ...prev, [key]: { state: "ready", value } }));
					}
				})
				.catch(() => {
					if (!controller.signal.aborted) {
						setCounts((prev) => ({ ...prev, [key]: { state: "unavailable" } }));
					}
				});
		}
		return () => controller.abort();
	}, [keys, active.company.id]);

	return counts;
}

export function Launcher() {
	const { active, session } = useShell();
	if (!active) return null;
	return <LauncherContent active={active} username={session.user.username} />;
}

function LauncherContent({
	active,
	username,
}: {
	active: Membership;
	username: string;
}) {
	const counts = useCounts(active);
	return (
		<div className={styles.page}>
			<header className={styles.header}>
				<p className={styles.eyebrow}>Your organization</p>
				<h1 className={styles.title}>{active.company.name}</h1>
				<p className={styles.lead}>
					Choose a workspace to continue. Signed in as{" "}
					<strong>{username}</strong>
					{active.roles.length > 0 && <> &middot; {describeRoles(active.roles)}</>}.
				</p>
			</header>

			{active.workspaces.length === 0 ? (
				<EmptyState icon="lock" title="No workspace access yet">
					Ask your administrator to assign a role for workspace access.
				</EmptyState>
			) : (
				<nav aria-label="Your workspaces">
					<ul className={styles.grid}>
						{active.workspaces.map((workspace) => {
							const meta = metaFor(workspace.id);
							const shortcuts = meta.shortcuts.filter((item) =>
								active.permissions.includes(item.permission),
							);
							return (
								<li className={styles.card} data-tone={meta.tone} key={workspace.id}>
									<span className={styles.icon}>
										<Icon name={meta.icon} size={24} />
									</span>
									<h2 className={styles.cardTitle}>
										<Link
											className={styles.cardLink}
											href={`/workspaces/${workspace.id}`}
										>
											{workspace.name}
										</Link>
									</h2>
									<p className={styles.cardText}>{meta.description}</p>
									{shortcuts.length > 0 && (
										<ul className={styles.shortcuts} aria-label={`${workspace.name} shortcuts`}>
											{shortcuts.map((shortcut) => {
												const count = counts[shortcut.key];
												return (
													<li key={shortcut.key}>
														<Link
															className={styles.chip}
															href={
																shortcut.key === "users"
																	? `/workspaces/${workspace.id}`
																	: `/workspaces/${workspace.id}?section=${shortcut.key}`
															}
														>
															{shortcut.label}
															{count?.state === "loading" && (
																<Skeleton width="1.25rem" height="0.875rem" />
															)}
															{count?.state === "ready" && (
																<span className={styles.count}>
																	{count.value.toLocaleString()}
																	{shortcut.key !== "users" && (
																		<span className="sr-only"> active</span>
																	)}
																</span>
															)}
														</Link>
													</li>
												);
											})}
										</ul>
									)}
									<div className={styles.foot} aria-hidden="true">
										<span>Open workspace</span>
										<Icon name="arrow-right" size={18} />
									</div>
								</li>
							);
						})}
					</ul>
				</nav>
			)}

			<p className={styles.note}>
				<Icon name="lock" size={16} />
				Only workspaces you have access to are shown. Need access to another
				workspace? Contact your company administrator.
			</p>
		</div>
	);
}
