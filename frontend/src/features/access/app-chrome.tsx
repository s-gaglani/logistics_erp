"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
	type MouseEvent,
	type ReactNode,
	type RefObject,
	useCallback,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { ThemePicker } from "../../app/theme-picker";
import { BrandMark, Icon } from "../../components/icons";
import { Button, EmptyState, Notice } from "../../components/ui";
import { describeRoles, workspaceIdFromPath } from "./session";
import { useShell } from "./shell-context";
import styles from "./shell.module.css";
import { metaFor } from "./workspaces";

const desktopQuery = "(min-width: 64rem)";

export function AppChrome({
	children,
	accessError,
	revision,
}: {
	children: ReactNode;
	accessError: string;
	revision: number;
}) {
	const { session, active } = useShell();
	const pathname = usePathname();
	const workspaceId = workspaceIdFromPath(pathname);
	const hasSidebar = !!active && workspaceId !== null;
	const [drawerOpen, setDrawerOpen] = useState(false);
	const menuButtonRef = useRef<HTMLButtonElement>(null);
	const closeButtonRef = useRef<HTMLButtonElement>(null);
	const leave = useLeaveGuard();

	const restoreFocusRef = useRef(false);

	const closeDrawer = useCallback((restoreFocus: boolean) => {
		restoreFocusRef.current = restoreFocus;
		setDrawerOpen(false);
	}, []);

	// The page behind the drawer is inert while it is open, so focus can only
	// return to the menu button after React has removed that state.
	useEffect(() => {
		if (!drawerOpen && restoreFocusRef.current) {
			restoreFocusRef.current = false;
			menuButtonRef.current?.focus();
		}
	}, [drawerOpen]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: closing on route change is the point.
	useEffect(() => {
		setDrawerOpen(false);
	}, [pathname]);

	useEffect(() => {
		const query = window.matchMedia(desktopQuery);
		const close = () => {
			if (query.matches) setDrawerOpen(false);
		};
		query.addEventListener("change", close);
		return () => query.removeEventListener("change", close);
	}, []);

	useEffect(() => {
		if (!drawerOpen) return;
		closeButtonRef.current?.focus();
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") closeDrawer(true);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [drawerOpen, closeDrawer]);

	const workspaceName = session.memberships
		.find((item) => item.id === session.active_membership_id)
		?.workspaces.find((item) => item.id === workspaceId)?.name;

	return (
		<div className={styles.app} data-sidebar={hasSidebar}>
			<a className={styles.skip} href="#main">
				Skip to main content
			</a>
			{hasSidebar && (
				<>
					<Sidebar
						open={drawerOpen}
						workspaceId={workspaceId}
						onClose={() => closeDrawer(true)}
						onNavigate={() => setDrawerOpen(false)}
						closeButtonRef={closeButtonRef}
					/>
					{drawerOpen && (
						<button
							type="button"
							className={styles.backdrop}
							tabIndex={-1}
							aria-label="Close navigation"
							onClick={() => closeDrawer(true)}
						/>
					)}
				</>
			)}
			<div className={styles.column} inert={drawerOpen}>
				<header className={styles.topbar}>
					{hasSidebar && (
						<button
							type="button"
							ref={menuButtonRef}
							className={styles.iconButton}
							aria-label="Open navigation"
							aria-expanded={drawerOpen}
							aria-controls="app-sidebar"
							onClick={() => setDrawerOpen(true)}
						>
							<Icon name="menu" />
						</button>
					)}
					<Link
						href="/"
						className={styles.topBrand}
						aria-label="Logistics ERP home"
						onClick={leave}
					>
						<BrandMark size={30} />
						<span className={styles.brandName}>Logistics ERP</span>
					</Link>
					{hasSidebar && (
						<nav aria-label="Breadcrumb" className={styles.breadcrumb}>
							<ol>
								<li>
									<Link href="/" onClick={leave}>
										Workspaces
									</Link>
								</li>
								<li aria-current="page">{workspaceName ?? "Workspace"}</li>
							</ol>
						</nav>
					)}
					<div className={styles.topActions}>
						<CompanySwitcher />
						<AccountMenu />
					</div>
				</header>
				<main id="main" tabIndex={-1} className={styles.main}>
					<div className={styles.content} key={`${pathname}:${revision}`}>
						{accessError && (
							<div className={styles.alert}>
								<Notice tone="danger" role="alert">
									{accessError}
								</Notice>
							</div>
						)}
						{session.memberships.length === 0 ? (
							<EmptyState icon="lock" title="Company access required">
								Ask your administrator to activate your company membership.
							</EmptyState>
						) : !active ? (
							<EmptyState icon="building" title="Select your company">
								Choose a company from the selector at the top of the page to
								continue.
							</EmptyState>
						) : (
							children
						)}
					</div>
				</main>
			</div>
		</div>
	);
}

/** Link click handler that asks before leaving a screen with unsaved edits. */
function useLeaveGuard(afterLeave?: () => void) {
	const { confirmDiscard } = useShell();
	return (event: MouseEvent<HTMLAnchorElement>) => {
		if (!confirmDiscard()) {
			event.preventDefault();
			return;
		}
		afterLeave?.();
	};
}

function Sidebar({
	open,
	workspaceId,
	onClose,
	onNavigate,
	closeButtonRef,
}: {
	open: boolean;
	workspaceId: string | null;
	onClose: () => void;
	onNavigate: () => void;
	closeButtonRef: RefObject<HTMLButtonElement | null>;
}) {
	const { active } = useShell();
	const guard = useLeaveGuard(onNavigate);
	return (
		<aside id="app-sidebar" className={styles.sidebar} data-open={open} aria-label="Primary">
			<div className={styles.sideHead}>
				<Link href="/" className={styles.sideBrand} onClick={guard}>
					<BrandMark size={32} />
					<span className={styles.brandName}>Logistics ERP</span>
				</Link>
				<button
					type="button"
					ref={closeButtonRef}
					className={`${styles.iconButton} ${styles.drawerClose}`}
					aria-label="Close navigation"
					onClick={onClose}
				>
					<Icon name="close" />
				</button>
			</div>
			<nav aria-label="Workspaces" className={styles.sideNav}>
				<Link href="/" className={styles.navItem} onClick={guard}>
					<Icon name="grid" />
					All workspaces
				</Link>
				<p className={styles.navHeading}>Your workspaces</p>
				{active?.workspaces.map((item) => (
					<Link
						key={item.id}
						href={`/workspaces/${item.id}`}
						className={styles.navItem}
						aria-current={item.id === workspaceId ? "page" : undefined}
						onClick={guard}
					>
						<Icon name={metaFor(item.id).icon} />
						{item.name}
					</Link>
				))}
			</nav>
			<p className={styles.sideNote}>
				Need access to another workspace? Contact your company administrator.
			</p>
		</aside>
	);
}

function CompanySwitcher() {
	const { session, changeAccess, pending } = useShell();
	return (
		<div className={styles.company}>
			<label htmlFor="company-switcher" className="sr-only">
				Company
			</label>
			<Icon name="building" size={16} />
			<select
				id="company-switcher"
				className={styles.companySelect}
				value={session.active_membership_id ?? ""}
				disabled={pending || session.memberships.length === 0}
				onChange={(event) =>
					void changeAccess("auth/company/", {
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
		</div>
	);
}

function AccountMenu() {
	const { session, active, changeAccess } = useShell();
	const [open, setOpen] = useState(false);
	const rootRef = useRef<HTMLDivElement>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);
	const panelId = useId();
	const username = session.user.username;

	useEffect(() => {
		if (!open) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setOpen(false);
				buttonRef.current?.focus();
			}
		};
		const onPointer = (event: PointerEvent) => {
			if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
		};
		const onFocus = (event: FocusEvent) => {
			if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
		};
		window.addEventListener("keydown", onKey);
		window.addEventListener("pointerdown", onPointer);
		document.addEventListener("focusin", onFocus);
		return () => {
			window.removeEventListener("keydown", onKey);
			window.removeEventListener("pointerdown", onPointer);
			document.removeEventListener("focusin", onFocus);
		};
	}, [open]);

	return (
		<div className={styles.account} ref={rootRef}>
			<button
				type="button"
				ref={buttonRef}
				className={styles.accountButton}
				aria-expanded={open}
				aria-controls={panelId}
				aria-label={`Account menu for ${username}`}
				onClick={() => setOpen((value) => !value)}
			>
				<span className={styles.avatar} aria-hidden="true">
					{username.slice(0, 1).toUpperCase()}
				</span>
				<span className={styles.accountName}>{username}</span>
				<Icon name="chevron-down" size={16} />
			</button>
			{open && (
				<div id={panelId} className={styles.panel}>
					<div className={styles.panelHead}>
						<p className={styles.panelName}>{username}</p>
						{active && (
							<p className={styles.panelMeta}>
								{active.company.name}
								{active.roles.length > 0 && ` · ${describeRoles(active.roles)}`}
							</p>
						)}
					</div>
					<div className={styles.panelRow}>
						<ThemePicker layout="row" />
					</div>
					<Button
						variant="ghost"
						icon="log-out"
						onClick={() => void changeAccess("auth/logout/")}
					>
						Sign out
					</Button>
				</div>
			)}
		</div>
	);
}
