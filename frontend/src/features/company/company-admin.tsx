"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../../components/icons";
import {
	Badge,
	Button,
	Card,
	ChoiceField,
	EmptyState,
	FormSection,
	Notice,
	SearchField,
	Skeleton,
	SwitchField,
	TextField,
} from "../../components/ui";
import { ApiError, api, mutate } from "../../lib/api";
import { roleLabels } from "../access/session";
import { useShell } from "../access/shell-context";
import styles from "./company-admin.module.css";

type Company = { id: string; name: string; slug: string; version: number };
type Member = {
	id: string;
	username: string;
	roles: string[];
	is_active: boolean;
	account_active: boolean;
	version: number;
};
type Members = {
	company_id: string;
	count: number;
	next: string | null;
	previous: string | null;
	results: Member[];
};
type Mode = "company" | "new" | Member | null;

const roles = [
	{
		value: "company_admin",
		label: roleLabels.company_admin,
		hint: "Manages users and roles, and manages every directory.",
	},
	{
		value: "dispatcher",
		label: roleLabels.dispatcher,
		hint: "Manages customers. Reads vehicles and drivers.",
	},
	{
		value: "fleet_manager",
		label: roleLabels.fleet_manager,
		hint: "Manages vehicles and drivers.",
	},
] as const;
const pageSize = 20;

export function CompanyAdmin({
	companyId,
	onDirtyChange,
}: {
	companyId: string;
	onDirtyChange: (dirty: boolean) => void;
}) {
	const { refreshSession, dirtyRef } = useShell();
	const [company, setCompany] = useState<Company | null>(null);
	const [members, setMembers] = useState<Members | null>(null);
	const [page, setPage] = useState(1);
	const [search, setSearch] = useState("");
	const [searchDraft, setSearchDraft] = useState("");
	const [mode, setMode] = useState<Mode>(null);
	const [dirty, setDirty] = useState(false);
	const [pending, setPending] = useState(false);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [loadError, setLoadError] = useState("");
	const [notice, setNotice] = useState("");
	const [fields, setFields] = useState<Record<string, string[]>>({});
	const [reload, setReload] = useState(0);
	const submitRef = useRef(false);
	const formRef = useRef<HTMLFormElement>(null);
	const headingRef = useRef<HTMLHeadingElement>(null);

	useEffect(() => {
		const controller = new AbortController();
		setLoading(true);
		setLoadError("");
		Promise.all([
			api<Company>("administration/company/", { signal: controller.signal }),
			api<Members>(
				`administration/members/?page=${page}&search=${encodeURIComponent(search)}&refresh=${reload}`,
				{ signal: controller.signal },
			),
		])
			.then(([details, result]) => {
				if (details.id !== companyId || result.company_id !== companyId)
					throw new Error("Your active company changed. Reload before continuing.");
				if (!controller.signal.aborted) {
					setCompany(details);
					setMembers(result);
				}
			})
			.catch((failure) => {
				if (!controller.signal.aborted)
					setLoadError(failure instanceof Error ? failure.message : "Unable to load company.");
			})
			.finally(() => {
				if (!controller.signal.aborted) setLoading(false);
			});
		return () => controller.abort();
	}, [page, search, companyId, reload]);

	useEffect(() => {
		if (mode) formRef.current?.querySelector("input")?.focus();
	}, [mode]);

	const markDirty = useCallback(
		(value: boolean) => {
			setDirty(value);
			onDirtyChange(value);
		},
		[onDirtyChange],
	);

	function discard() {
		if (dirtyRef.current && !window.confirm("Discard unsaved changes?")) return false;
		markDirty(false);
		return true;
	}

	function edit(value: Mode) {
		if (pending || !discard()) return;
		setFields({});
		setError("");
		setNotice("");
		setMode(value);
		if (!value) headingRef.current?.focus();
	}

	function validate(form: FormData) {
		const problems: Record<string, string[]> = {};
		const text = (key: string) => String(form.get(key) ?? "");
		if (mode === "company") {
			if (!text("name").trim()) problems.name = ["Enter the company name."];
		} else {
			if (mode === "new") {
				if (!text("username").trim()) problems.username = ["Enter a username."];
				if (text("password").length < 12)
					problems.password = ["Use at least 12 characters."];
			}
			if (form.getAll("roles").length === 0)
				problems.roles = ["Select at least one role."];
		}
		return problems;
	}

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!company || !mode || submitRef.current) return;
		const form = new FormData(event.currentTarget);
		const problems = validate(form);
		const first = Object.keys(problems)[0];
		if (first) {
			setFields(problems);
			setError("Review the highlighted fields and try again.");
			const target =
				first === "roles"
					? formRef.current?.querySelector<HTMLElement>('input[name="roles"]')
					: document.getElementById(`field-${first}`);
			target?.focus();
			return;
		}
		const data: Record<string, unknown> = { expected_company_id: companyId };
		let path = "administration/company/";
		let method: "POST" | "PATCH" = "PATCH";
		if (mode === "company") {
			Object.assign(data, { name: form.get("name"), version: company.version });
		} else {
			data.roles = form.getAll("roles");
			if (mode === "new") {
				path = "administration/members/";
				method = "POST";
				Object.assign(data, {
					username: form.get("username"),
					password: form.get("password"),
				});
			} else {
				path = `administration/members/${mode.id}/`;
				Object.assign(data, {
					version: mode.version,
					is_active: form.has("is_active"),
				});
			}
		}
		submitRef.current = true;
		setPending(true);
		setError("");
		setFields({});
		try {
			const result = await mutate<Company | Member>(path, data, method);
			const saved =
				mode === "company"
					? "Company details saved."
					: mode === "new"
						? "User added."
						: "Access updated.";
			if (mode === "company") {
				setCompany(result as Company);
				await refreshSession();
			}
			markDirty(false);
			setMode(null);
			setNotice(saved);
			setReload((value) => value + 1);
			headingRef.current?.focus();
		} catch (failure) {
			const hasFields = failure instanceof ApiError && Object.keys(failure.fields).length > 0;
			setError(
				hasFields
					? "Review the highlighted fields and try again."
					: failure instanceof Error
						? failure.message
						: "Unable to save.",
			);
			if (failure instanceof ApiError) setFields(failure.fields);
		} finally {
			submitRef.current = false;
			setPending(false);
		}
	}

	function applySearch(value: string) {
		if (pending || !discard()) return;
		setMode(null);
		setSearch(value);
		setPage(1);
	}

	const selected = typeof mode === "object" && mode ? mode : null;
	const busy = pending || loading;
	const totalPages = members ? Math.max(1, Math.ceil(members.count / pageSize)) : 1;
	const rangeStart = members && members.count > 0 ? (page - 1) * pageSize + 1 : 0;
	const rangeEnd = members && members.count > 0 ? rangeStart + members.results.length - 1 : 0;

	return (
		<section className={styles.admin} aria-label="Company administration">
			{loadError && (
				<Notice
					tone="danger"
					role="alert"
					action={
						<Button size="sm" onClick={() => setReload((value) => value + 1)}>
							Retry
						</Button>
					}
				>
					{loadError}
				</Notice>
			)}

			{!company || !members ? (
				!loadError && (
					<div className={styles.loading} aria-hidden="true">
						<Skeleton height="6rem" radius="0.75rem" />
						<Skeleton height="18rem" radius="0.75rem" />
					</div>
				)
			) : (
				<>
					<Card className={styles.profile} aria-label="Company profile">
						<div className={styles.profileMain}>
							<span className={styles.profileIcon}>
								<Icon name="building" size={24} />
							</span>
							<div className={styles.profileText}>
								<p className={styles.eyebrow}>Company</p>
								<p className={styles.companyName}>{company.name}</p>
								<p className={styles.meta}>
									Identifier <span className={styles.slug}>{company.slug}</span>
									<span aria-hidden="true"> &middot; </span>
									{members.count.toLocaleString()} {members.count === 1 ? "user" : "users"}
									{search && " match your search"}
								</p>
							</div>
						</div>
						<div className={styles.profileActions}>
							<Button icon="pencil" disabled={busy} onClick={() => edit("company")}>
								Edit company
							</Button>
							<Button variant="primary" icon="plus" disabled={busy} onClick={() => edit("new")}>
								Add user
							</Button>
						</div>
					</Card>

					{notice && (
						<Notice tone="success" role="status">
							{notice}
						</Notice>
					)}

					{mode && (
						<Card className={styles.formCard}>
							<form
								key={typeof mode === "string" ? mode : mode.id}
								ref={formRef}
								noValidate
								onSubmit={save}
								onChange={() => markDirty(true)}
								onInput={(event) => {
									const name = (event.target as HTMLInputElement).name;
									if (fields[name]) {
										setFields((prev) =>
											Object.fromEntries(
												Object.entries(prev).filter(([key]) => key !== name),
											),
										);
									}
								}}
								className={styles.form}
							>
								<h3 className={styles.formTitle}>
									{mode === "company"
										? "Company details"
										: mode === "new"
											? "New user"
											: `Access for ${selected?.username}`}
								</h3>
								{error && (
									<Notice tone="danger" role="alert">
										{error}
									</Notice>
								)}
								<fieldset disabled={pending} className={styles.formBody}>
									{mode === "company" ? (
										<FormSection title="Identity" description="Shown in the company selector for every user.">
											<TextField
												id="field-name"
												name="name"
												label="Company name"
												defaultValue={company.name}
												maxLength={160}
												required
												error={fields.name?.join(" ")}
											/>
										</FormSection>
									) : (
										<>
											{mode === "new" && (
												<FormSection
													title="Account"
													description="Share the initial password with the user through your approved channel."
												>
													<TextField
														id="field-username"
														name="username"
														label="Username"
														autoComplete="off"
														maxLength={150}
														required
														error={fields.username?.join(" ")}
													/>
													<TextField
														id="field-password"
														name="password"
														label="Initial password"
														type="password"
														autoComplete="new-password"
														minLength={12}
														maxLength={1024}
														required
														hint="Use at least 12 characters."
														error={fields.password?.join(" ")}
													/>
												</FormSection>
											)}
											<FormSection
												title="Roles"
												description="Roles decide which workspaces and records this user can reach."
											>
												{roles.map((role) => (
													<ChoiceField
														key={role.value}
														id={`role-${role.value}`}
														name="roles"
														value={role.value}
														label={role.label}
														hint={role.hint}
														defaultChecked={
															selected?.roles.includes(role.value) ?? role.value === "dispatcher"
														}
													/>
												))}
											</FormSection>
											{fields.roles && (
												<p className={styles.groupError} role="alert">
													<Icon name="alert" size={14} />
													{fields.roles.join(" ")}
												</p>
											)}
											{selected && (
												<FormSection title="Access">
													<SwitchField
														id="field-is_active"
														name="is_active"
														label="Company access active"
														hint="Clear to suspend this user's access to this company. Their account is not deleted."
														defaultChecked={selected.is_active}
													/>
												</FormSection>
											)}
										</>
									)}
									{Object.entries(fields)
										.filter(
											([key]) => !["name", "username", "password", "roles"].includes(key),
										)
										.map(([key, messages]) => (
											<Notice tone="danger" role="alert" key={key}>
												{key.replaceAll("_", " ")}: {messages.join(" ")}
											</Notice>
										))}
								</fieldset>
								<div className={styles.formFoot}>
									<p className={styles.formStatus}>
										<span>* Required fields</span>
										{dirty && <span className={styles.unsaved}>Unsaved changes</span>}
									</p>
									<div className={styles.formActions}>
										<Button onClick={() => edit(null)}>Cancel</Button>
										<Button type="submit" variant="primary" pending={pending}>
											{pending ? "Saving…" : "Save changes"}
										</Button>
									</div>
								</div>
							</form>
						</Card>
					)}

					<Card className={styles.users} aria-labelledby="users-heading">
						<div className={styles.usersHead}>
							<div>
								<h2 id="users-heading" ref={headingRef} tabIndex={-1} className={styles.title}>
									Company users
								</h2>
								<p className={styles.subtitle}>
									People with access to this company and the roles they hold.
								</p>
							</div>
						</div>
						<form
							className={styles.search}
							onSubmit={(event) => {
								event.preventDefault();
								applySearch(searchDraft);
							}}
						>
							<div className={styles.searchCell}>
								<SearchField
									id="member-search"
									label="Search username"
									name="search"
									maxLength={150}
									placeholder="Username"
									value={searchDraft}
									onChange={(event) => setSearchDraft(event.currentTarget.value)}
								/>
							</div>
							<Button type="submit" disabled={busy}>
								Search
							</Button>
							{search && (
								<Button
									variant="ghost"
									disabled={busy}
									onClick={() => {
										setSearchDraft("");
										applySearch("");
									}}
								>
									Clear
								</Button>
							)}
						</form>
						{loading && (
							<p role="status" className="sr-only">
								Loading users…
							</p>
						)}
						<section
							className={styles.tableWrap}
							aria-label="Company users table"
							aria-busy={loading}
							// Keyboard users need to reach a horizontally scrolling table.
							// biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region
							tabIndex={0}
						>
							<table className={styles.table}>
								<caption className="sr-only">{members.count} company users</caption>
								<thead>
									<tr>
										<th scope="col">Username</th>
										<th scope="col">Roles</th>
										<th scope="col">Access</th>
										<th scope="col" className={styles.actionCol}>
											<span className="sr-only">Action</span>
										</th>
									</tr>
								</thead>
								<tbody>
									{members.results.map((member) => (
										<tr key={member.id}>
											<th scope="row" className={styles.userCell}>
												<div className={styles.user}>
													<span className={styles.avatar} aria-hidden="true">
														{member.username.slice(0, 1).toUpperCase()}
													</span>
													<span className={styles.username}>{member.username}</span>
												</div>
											</th>
											<td>
												<ul className={styles.roles} aria-label="Roles">
													{roles
														.filter((role) => member.roles.includes(role.value))
														.map((role) => (
															<li key={role.value} className={styles.role}>
																{role.label}
															</li>
														))}
													{member.roles.length === 0 && <li className={styles.muted}>No roles</li>}
												</ul>
											</td>
											<td>
												{!member.account_active ? (
													<Badge tone="danger">Account disabled</Badge>
												) : member.is_active ? (
													<Badge tone="success">Active</Badge>
												) : (
													<Badge tone="warning">Suspended</Badge>
												)}
											</td>
											<td className={styles.actionCol}>
												<Button
													size="sm"
													icon="pencil"
													disabled={busy}
													onClick={() => edit(member)}
													aria-label={`Edit access for ${member.username}`}
												>
													Edit access
												</Button>
											</td>
										</tr>
									))}
									{members.results.length === 0 && (
										<tr>
											<td colSpan={4} className={styles.emptyCell}>
												<EmptyState icon="search" title="No users match your search.">
													Try a different username, or clear the search.
												</EmptyState>
											</td>
										</tr>
									)}
								</tbody>
							</table>
						</section>
						{members.count > 0 && (
							<nav className={styles.pager} aria-label="Pagination">
								<p className={styles.range}>
									Showing {rangeStart}&ndash;{rangeEnd} of {members.count.toLocaleString()}
									<span className={styles.pageOf}> &middot; Page {page} of {totalPages}</span>
								</p>
								<div className={styles.pagerActions}>
									<Button
										size="sm"
										icon="chevron-left"
										disabled={!members.previous || dirty || busy}
										onClick={() => setPage(page - 1)}
									>
										Previous
									</Button>
									<Button
										size="sm"
										disabled={!members.next || dirty || busy}
										onClick={() => setPage(page + 1)}
									>
										Next
										<Icon name="chevron-right" size={16} />
									</Button>
								</div>
							</nav>
						)}
					</Card>
				</>
			)}
		</section>
	);
}
