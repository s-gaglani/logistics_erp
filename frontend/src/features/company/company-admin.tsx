"use client";

import { useEffect, useState, useRef, type FormEvent } from "react";
import { api, mutate, ApiError } from "../../lib/api";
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
const roles = [
	["company_admin", "Company administrator"],
	["dispatcher", "Dispatcher"],
	["fleet_manager", "Fleet manager"],
] as const;

export function CompanyAdmin({
	companyId,
	onDirtyChange,
}: {
	companyId: string;
	onDirtyChange: (dirty: boolean) => void;
}) {
	const [company, setCompany] = useState<Company | null>(null);
	const [members, setMembers] = useState<Members | null>(null);
	const [page, setPage] = useState(1);
	const [search, setSearch] = useState("");
	const [mode, setMode] = useState<"company" | "new" | Member | null>(null);
	const [dirty, setDirty] = useState(false);
	const dirtyRef = useRef(false);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState("");
	const [fields, setFields] = useState<Record<string, string[]>>({});
	const [reload, setReload] = useState(0);

	useEffect(() => {
		const controller = new AbortController();
		setMembers(null);
		setError("");
		Promise.all([
			api<Company>("administration/company/", { signal: controller.signal }),
			api<Members>(
				`administration/members/?page=${page}&search=${encodeURIComponent(search)}&refresh=${reload}`,
				{ signal: controller.signal },
			),
		])
			.then(([details, result]) => {
				if (details.id !== companyId || result.company_id !== companyId)
					throw new Error(
						"Your active company changed. Reload before continuing.",
					);
				if (!controller.signal.aborted) {
					setCompany(details);
					setMembers(result);
				}
			})
			.catch((failure) => {
				if (!controller.signal.aborted)
					setError(
						failure instanceof Error
							? failure.message
							: "Unable to load company.",
					);
			});
		return () => controller.abort();
	}, [page, search, companyId, reload]);

	useEffect(() => {
		const warn = (event: BeforeUnloadEvent) => {
			if (dirtyRef.current) event.preventDefault();
		};
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, []);

	function markDirty(value: boolean) {
		dirtyRef.current = value;
		setDirty(value);
		onDirtyChange(value);
	}

	function edit(value: typeof mode) {
		if (dirty && !window.confirm("Discard unsaved changes?")) return;
		markDirty(false);
		setFields({});
		setError("");
		setMode(value);
	}

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!company || pending || !mode) return;
		const form = new FormData(event.currentTarget);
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
		if (mode !== "company" && (data.roles as string[]).length === 0) {
			setFields({ roles: ["Select at least one role."] });
			return;
		}
		setPending(true);
		setError("");
		setFields({});
		try {
			await mutate(path, data, method);
			markDirty(false);
			window.location.reload();
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : "Unable to save.");
			if (failure instanceof ApiError) setFields(failure.fields);
			setPending(false);
		}
	}

	const selected = typeof mode === "object" ? mode : null;
	return (
		<section className={styles.admin} aria-label="Company administration">
			{error && (
				<p role="alert" className={styles.error}>
					{error}
				</p>
			)}
			{!members || !company ? (
				<div>
					<p role="status">
						{error
							? "Company information is unavailable."
							: "Loading companyâ€¦"}
					</p>
					{error && (
						<button
							type="button"
							onClick={() => setReload((value) => value + 1)}
						>
							Retry
						</button>
					)}
				</div>
			) : (
				<>
					<div className={styles.actions}>
						<p>
							{company.name} Â· {company.slug}
						</p>
						<button
							type="button"
							disabled={pending}
							onClick={() => edit("company")}
						>
							Edit company
						</button>
						<button
							type="button"
							disabled={pending}
							onClick={() => edit("new")}
						>
							Add user
						</button>
					</div>
					{mode && (
						<form
							key={typeof mode === "string" ? mode : mode.id}
							onSubmit={save}
							onChange={() => markDirty(true)}
							className={styles.form}
						>
							<h2>
								{mode === "company"
									? "Company details"
									: mode === "new"
										? "New user"
										: `Access for ${selected?.username}`}
							</h2>
							<fieldset disabled={pending}>
								{mode === "company" ? (
									<label>
										Company name
										<input
											name="name"
											defaultValue={company.name}
											maxLength={160}
											required
											aria-invalid={!!fields.name}
										/>
									</label>
								) : (
									<>
										{mode === "new" && (
											<>
												<label>
													Username
													<input
														name="username"
														autoComplete="off"
														maxLength={150}
														required
														aria-invalid={!!fields.username}
													/>
												</label>
												<label>
													Initial password
													<input
														name="password"
														type="password"
														autoComplete="new-password"
														minLength={12}
														maxLength={1024}
														required
														aria-invalid={!!fields.password}
													/>
												</label>
												<p>
													Use at least 12 characters. Share the initial password
													directly with the user through your approved channel.
												</p>
											</>
										)}
										<fieldset>
											<legend>Roles</legend>
											{roles.map(([value, label]) => (
												<label className={styles.checkbox} key={value}>
													<input
														type="checkbox"
														name="roles"
														value={value}
														defaultChecked={
															selected?.roles.includes(value) ??
															value === "dispatcher"
														}
													/>
													{label}
												</label>
											))}
										</fieldset>
										{selected && (
											<label className={styles.checkbox}>
												<input
													type="checkbox"
													name="is_active"
													defaultChecked={selected.is_active}
												/>
												Company access active
											</label>
										)}
									</>
								)}
								{Object.entries(fields).map(([field, messages]) => (
									<p className={styles.error} role="alert" key={field}>
										{field.replaceAll("_", " ")} â€” {messages.join(" ")}
									</p>
								))}
								<div className={styles.actions}>
									<button type="submit">
										{pending ? "Savingâ€¦" : "Save changes"}
									</button>
									<button type="button" onClick={() => edit(null)}>
										Cancel
									</button>
								</div>
							</fieldset>
						</form>
					)}
					<h2>Company users</h2>
					<form
						className={styles.actions}
						onSubmit={(event) => {
							event.preventDefault();
							if (dirty && !window.confirm("Discard unsaved changes?")) return;
							markDirty(false);
							setMode(null);
							setSearch(
								String(new FormData(event.currentTarget).get("search") ?? ""),
							);
							setPage(1);
						}}
					>
						<label>
							Search username
							<input name="search" defaultValue={search} maxLength={150} />
						</label>
						<button type="submit" disabled={pending}>
							Search
						</button>
					</form>
					<div className={styles.tableWrap}>
						<table>
							<caption>{members.count} company users</caption>
							<thead>
								<tr>
									<th scope="col">Username</th>
									<th scope="col">Roles</th>
									<th scope="col">Access</th>
									<th scope="col">Action</th>
								</tr>
							</thead>
							<tbody>
								{members.results.map((member) => (
									<tr key={member.id}>
										<th scope="row">{member.username}</th>
										<td>
											{roles
												.filter(([value]) => member.roles.includes(value))
												.map(([, label]) => label)
												.join(", ") || "No roles"}
										</td>
										<td>
											{!member.account_active
												? "Account disabled"
												: member.is_active
													? "Active"
													: "Suspended"}
										</td>
										<td>
											<button
												type="button"
												disabled={pending}
												onClick={() => edit(member)}
												aria-label={`Edit access for ${member.username}`}
											>
												Edit access
											</button>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					{members.results.length === 0 && <p>No users match your search.</p>}
					<div className={styles.actions}>
						<button
							type="button"
							disabled={!members.previous || dirty || pending}
							onClick={() => setPage(page - 1)}
						>
							Previous
						</button>
						<span>Page {page}</span>
						<button
							type="button"
							disabled={!members.next || dirty || pending}
							onClick={() => setPage(page + 1)}
						>
							Next
						</button>
					</div>
				</>
			)}
		</section>
	);
}
