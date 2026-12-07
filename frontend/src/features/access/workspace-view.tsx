"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, EmptyState, Notice, buttonClass } from "../../components/ui";
import { ApiError, api } from "../../lib/api";
import { CompanyAdmin } from "../company/company-admin";
import { DirectoryWorkspace } from "../directories/directory-workspace";
import type { DirectoryKind } from "../directories/kinds";
import { useShell } from "./shell-context";
import { PageSkeleton } from "./skeletons";
import styles from "./workspace-view.module.css";
import { metaFor } from "./workspaces";

type Workspace = {
	id: string;
	name: string;
	company: { id: string; name: string };
};

const directoryKinds: DirectoryKind[] = ["customers", "vehicles", "drivers"];

export function WorkspaceView({
	workspaceId,
	section,
}: {
	workspaceId: string;
	section?: string;
}) {
	const { active, setDirty, expireSession } = useShell();
	const [workspace, setWorkspace] = useState<Workspace | null>(null);
	const [error, setError] = useState("");
	const [attempt, setAttempt] = useState(0);
	const companyId = active?.company.id;

	// biome-ignore lint/correctness/useExhaustiveDependencies: attempt is the retry trigger.
	useEffect(() => {
		const controller = new AbortController();
		setWorkspace(null);
		setError("");
		api<Workspace>(`workspaces/${encodeURIComponent(workspaceId)}/`, {
			signal: controller.signal,
		})
			.then((detail) => {
				if (controller.signal.aborted) return;
				if (detail.company.id !== companyId) {
					throw new Error("Your active company changed. Reload before continuing.");
				}
				setWorkspace(detail);
			})
			.catch((failure: unknown) => {
				if (controller.signal.aborted) return;
				if (failure instanceof ApiError && failure.status === 401) {
					expireSession();
					return;
				}
				setError(
					failure instanceof Error ? failure.message : "Unable to load your workspace.",
				);
			});
		return () => controller.abort();
	}, [workspaceId, companyId, attempt, expireSession]);

	useEffect(() => {
		if (workspace) document.title = `${workspace.name} · Logistics ERP`;
		return () => {
			document.title = "Logistics ERP";
		};
	}, [workspace]);

	if (error) {
		return (
			<div className={styles.unavailable}>
				<h1 className={styles.title}>Workspace unavailable</h1>
				<Notice tone="danger" role="alert">
					{error}
				</Notice>
				<div className={styles.actions}>
					<Button variant="primary" onClick={() => setAttempt((n) => n + 1)}>
						Try again
					</Button>
					<Link href="/" className={buttonClass("secondary")}>
						Return to your account
					</Link>
				</div>
			</div>
		);
	}

	if (!workspace || !active) return <PageSkeleton label="Loading workspace…" />;

	const meta = metaFor(workspace.id);
	const initialKind = directoryKinds.find((kind) => kind === section);

	return (
		<div className={styles.page}>
			<header className={styles.header}>
				<h1 className={styles.title}>{workspace.name}</h1>
				{meta.summary && <p className={styles.summary}>{meta.summary}</p>}
			</header>
			{workspace.id === "company" ? (
				<CompanyAdmin companyId={active.company.id} onDirtyChange={setDirty} />
			) : workspace.id === "operations" || workspace.id === "fleet" ? (
				<DirectoryWorkspace
					companyId={active.company.id}
					workspace={workspace.id}
					permissions={active.permissions}
					initialKind={initialKind}
					onDirtyChange={setDirty}
				/>
			) : (
				<EmptyState icon="grid" title={workspace.company.name}>
					Your workspace access is active. Operational features will appear
					here as they become available.
				</EmptyState>
			)}
		</div>
	);
}
