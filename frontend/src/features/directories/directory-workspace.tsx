"use client";

import {
	useEffect,
	useRef,
	useState,
	type RefObject,
	type FormEvent,
} from "react";
import { api, ApiError, mutate } from "../../lib/api";
import styles from "./directory-workspace.module.css";

type DirectoryKind = "customers" | "vehicles" | "drivers";
type Field = {
	key: string;
	label: string;
	max: number;
	required?: boolean;
	type?: "email" | "tel";
};
const directories: Record<
	DirectoryKind,
	{ title: string; singular: string; fields: Field[] }
> = {
	customers: {
		title: "Customers",
		singular: "customer",
		fields: [
			{ key: "code", label: "Customer code", max: 40, required: true },
			{ key: "name", label: "Customer name", max: 160, required: true },
			{ key: "contact_name", label: "Contact name", max: 160 },
			{ key: "email", label: "Email", max: 254, type: "email" },
			{ key: "phone", label: "Phone", max: 32, type: "tel" },
		],
	},
	vehicles: {
		title: "Vehicles",
		singular: "vehicle",
		fields: [
			{ key: "code", label: "Registration number", max: 40, required: true },
			{ key: "name", label: "Vehicle name", max: 160, required: true },
		],
	},
	drivers: {
		title: "Drivers",
		singular: "driver",
		fields: [
			{ key: "code", label: "Driver code", max: 40, required: true },
			{ key: "name", label: "Driver name", max: 160, required: true },
			{ key: "phone", label: "Phone", max: 32, type: "tel" },
		],
	},
};
type RecordData = {
	id: string;
	company_id: string;
	code: string;
	name: string;
	is_active: boolean;
	version: number;
	created_at: string;
	updated_at: string;
	contact_name?: string;
	email?: string;
	phone?: string;
};
type RecordPage = {
	company_id: string;
	count: number;
	next: string | null;
	previous: string | null;
	results: RecordData[];
};

export function DirectoryWorkspace({
	companyId,
	workspace,
	permissions,
	onDirtyChange,
}: {
	companyId: string;
	workspace: "operations" | "fleet";
	permissions: string[];
	onDirtyChange: (value: boolean) => void;
}) {
	const [kind, setKind] = useState<DirectoryKind>(
		workspace === "operations" ? "customers" : "vehicles",
	);
	const dirtyRef = useRef(false);
	useEffect(() => {
		const warn = (event: BeforeUnloadEvent) => {
			if (dirtyRef.current) event.preventDefault();
		};
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, []);
	function markDirty(value: boolean) {
		dirtyRef.current = value;
		onDirtyChange(value);
	}
	function leave() {
		if (dirtyRef.current && !window.confirm("Discard unsaved changes?")) return;
		markDirty(false);
		window.location.assign("/");
	}
	const available: DirectoryKind[] =
		workspace === "operations"
			? ["customers", "vehicles", "drivers"]
			: ["vehicles", "drivers"];
	return (
		<section className={styles.workspace} aria-label="Operational directories">
			<div className={styles.navigation}>
				<nav aria-label="Directories">
					{available
						.filter((item) => permissions.includes(`${item}.read`))
						.map((item) => (
							<button
								type="button"
								key={item}
								aria-pressed={item === kind}
								onClick={() => {
									if (kind === item) return;
									if (
										dirtyRef.current &&
										!window.confirm("Discard unsaved changes?")
									)
										return;
									markDirty(false);
									setKind(item);
								}}
							>
								{directories[item].title}
							</button>
						))}
				</nav>
				<button type="button" onClick={leave}>
					All workspaces
				</button>
			</div>
			<Directory
				key={`${companyId}:${kind}`}
				kind={kind}
				companyId={companyId}
				canManage={permissions.includes(`${kind}.manage`)}
				onDirtyChange={markDirty}
				dirtyRef={dirtyRef}
			/>
		</section>
	);
}

function Directory({
	kind,
	companyId,
	canManage,
	onDirtyChange,
	dirtyRef,
}: {
	kind: DirectoryKind;
	companyId: string;
	canManage: boolean;
	onDirtyChange: (value: boolean) => void;
	dirtyRef: RefObject<boolean>;
}) {
	const config = directories[kind];
	const [records, setRecords] = useState<RecordPage | null>(null);
	const [page, setPage] = useState(1);
	const [search, setSearch] = useState("");
	const [status, setStatus] = useState("active");
	const [revision, setRevision] = useState(0);
	const [loading, setLoading] = useState(true);
	const [loadError, setLoadError] = useState("");
	const [error, setError] = useState("");
	const [fields, setFields] = useState<Record<string, string[]>>({});
	const [mode, setMode] = useState<RecordData | "new" | null>(null);
	const [pending, setPending] = useState(false);
	const [notice, setNotice] = useState("");
	const submitRef = useRef(false);
	const headingRef = useRef<HTMLHeadingElement>(null);
	const formRef = useRef<HTMLFormElement>(null);

	useEffect(() => {
		const controller = new AbortController();
		setLoading(true);
		setLoadError("");
		api<RecordPage>(
			`${kind}/?page=${page}&search=${encodeURIComponent(search)}&status=${status}&refresh=${revision}`,
			{ signal: controller.signal },
		)
			.then((result) => {
				if (result.company_id !== companyId)
					throw new Error(
						"Your active company changed. Reload before continuing.",
					);
				if (!controller.signal.aborted) setRecords(result);
			})
			.catch((failure: unknown) => {
				if (!controller.signal.aborted) {
					setRecords(null);
					setLoadError(
						failure instanceof Error
							? failure.message
							: "Unable to load records.",
					);
				}
			})
			.finally(() => {
				if (!controller.signal.aborted) setLoading(false);
			});
		return () => controller.abort();
	}, [companyId, kind, page, search, status, revision]);

	useEffect(() => {
		if (mode) formRef.current?.querySelector("input")?.focus();
	}, [mode]);

	function markDirty(value: boolean) {
		dirtyRef.current = value;
		onDirtyChange(value);
	}
	function discard() {
		if (dirtyRef.current && !window.confirm("Discard unsaved changes?"))
			return false;
		markDirty(false);
		return true;
	}
	function edit(value: typeof mode) {
		if (pending || !discard()) return;
		setMode(value);
		setError("");
		setFields({});
		setNotice("");
		if (!value) headingRef.current?.focus();
	}
	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (submitRef.current || !mode) return;
		const form = new FormData(event.currentTarget);
		const body: Record<string, unknown> = {
			expected_company_id: companyId,
			is_active: form.has("is_active"),
		};
		for (const field of config.fields) body[field.key] = form.get(field.key);
		if (mode !== "new") body.version = mode.version;
		submitRef.current = true;
		setPending(true);
		setError("");
		setFields({});
		try {
			const result = await mutate<RecordData>(
				mode === "new" ? `${kind}/` : `${kind}/${mode.id}/`,
				body,
				mode === "new" ? "POST" : "PATCH",
			);
			if (result.company_id !== companyId)
				throw new Error(
					"Your active company changed. Reload before continuing.",
				);
			markDirty(false);
			setMode(null);
			setNotice(
				`${config.singular[0].toUpperCase()}${config.singular.slice(1)} saved.`,
			);
			setPage(1);
			setRevision((value) => value + 1);
			headingRef.current?.focus();
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : "Unable to save.");
			if (failure instanceof ApiError) setFields(failure.fields);
		} finally {
			submitRef.current = false;
			setPending(false);
		}
	}
	const selected = mode && mode !== "new" ? mode : null;
	return (
		<section aria-labelledby="directory-heading">
			<div className={styles.actions}>
				<h2 id="directory-heading" ref={headingRef} tabIndex={-1}>
					{config.title}
				</h2>
				{canManage && (
					<button
						type="button"
						disabled={pending || loading || !!loadError}
						onClick={() => edit("new")}
					>
						Add {config.singular}
					</button>
				)}
			</div>
			{!canManage && (
				<p className={styles.muted}>
					Read-only access. A fleet manager or company administrator can update
					these records.
				</p>
			)}
			<p className={styles.muted}>
				Active records are available for future operational use. Archiving
				retains their history.
			</p>
			{notice && <p role="status">{notice}</p>}
			{mode && (
				<form
					ref={formRef}
					key={selected?.id ?? "new"}
					className={styles.form}
					onSubmit={save}
					onChange={() => markDirty(true)}
				>
					<h3>
						{mode === "new" ? "New" : "Edit"} {config.singular}
					</h3>
					<p>Fields marked * are required.</p>
					{error && (
						<p role="alert" className={styles.error}>
							{error}
						</p>
					)}
					<fieldset disabled={pending}>
						<div className={styles.grid}>
							{config.fields.map((field) => (
								<label key={field.key} htmlFor={field.key}>
									{field.label}
									{field.required ? " *" : ""}
									<input
										id={field.key}
										name={field.key}
										type={field.type ?? "text"}
										maxLength={field.max}
										required={field.required}
										defaultValue={
											selected
												? String(selected[field.key as keyof RecordData] ?? "")
												: ""
										}
										aria-invalid={!!fields[field.key]}
										aria-describedby={
											fields[field.key] ? `${field.key}-error` : undefined
										}
									/>
									{fields[field.key] && (
										<span
											role="alert"
											id={`${field.key}-error`}
											className={styles.error}
										>
											{fields[field.key].join(" ")}
										</span>
									)}
								</label>
							))}
						</div>
						<label className={styles.checkbox}>
							<input
								name="is_active"
								type="checkbox"
								defaultChecked={selected?.is_active ?? true}
							/>
							Active record
						</label>
						<p className={styles.muted}>
							Clear Active record to archive. Restore it here when needed.
						</p>
						{Object.entries(fields)
							.filter(
								([key]) => !config.fields.some((field) => field.key === key),
							)
							.map(([key, messages]) => (
								<p role="alert" className={styles.error} key={key}>
									{messages.join(" ")}
								</p>
							))}
						<div className={styles.actions}>
							<button type="submit">
								{pending ? "Saving..." : "Save record"}
							</button>
							<button type="button" onClick={() => edit(null)}>
								Cancel
							</button>
						</div>
					</fieldset>
				</form>
			)}
			<form
				className={styles.filters}
				onSubmit={(event) => {
					event.preventDefault();
					if (pending || loading || !discard()) return;
					const data = new FormData(event.currentTarget);
					setMode(null);
					setPage(1);
					setSearch(String(data.get("search") ?? ""));
					setStatus(String(data.get("status") ?? "active"));
					setRevision((value) => value + 1);
				}}
			>
				<label>
					Search by name or identifier
					<input
						name="search"
						maxLength={160}
						type="search"
						defaultValue={search}
					/>
				</label>
				<label>
					Record status
					<select name="status" defaultValue={status}>
						<option value="active">Active</option>
						<option value="archived">Archived</option>
						<option value="all">All records</option>
					</select>
				</label>
				<button type="submit" disabled={pending || loading}>
					Apply filters
				</button>
			</form>
			{loadError && (
				<div role="alert">
					<p className={styles.error}>{loadError}</p>
					<button
						type="button"
						onClick={() => setRevision((value) => value + 1)}
					>
						Retry
					</button>
				</div>
			)}
			{loading && <p role="status">Loading {config.title.toLowerCase()}...</p>}
			{records && (
				<div aria-busy={loading}>
					<section
						className={styles.tableWrap}
						aria-label={`${config.title} table`}
					>
						<table>
							<caption>
								{records.count} {config.title.toLowerCase()} found
							</caption>
							<thead>
								<tr>
									<th scope="col">{config.fields[0].label}</th>
									<th scope="col">Name</th>
									<th scope="col">Status</th>
									{canManage && <th scope="col">Actions</th>}
								</tr>
							</thead>
							<tbody>
								{records.results.map((record) => (
									<tr key={record.id}>
										<td>{record.code}</td>
										<td>{record.name}</td>
										<td>{record.is_active ? "Active" : "Archived"}</td>
										{canManage && (
											<td>
												<button
													type="button"
													disabled={pending || loading || !!loadError}
													aria-label={`Edit ${record.name}`}
													onClick={() => edit(record)}
												>
													Edit
												</button>
											</td>
										)}
									</tr>
								))}
							</tbody>
						</table>
					</section>
					{!records.count && (
						<p>No {config.title.toLowerCase()} match these filters.</p>
					)}
					<nav className={styles.actions} aria-label="Pagination">
						<button
							type="button"
							disabled={!records.previous || pending || loading}
							onClick={() => {
								if (discard()) {
									setMode(null);
									setPage((value) => value - 1);
								}
							}}
						>
							Previous
						</button>
						<span>
							Page {page} of {Math.max(1, Math.ceil(records.count / 20))}
						</span>
						<button
							type="button"
							disabled={!records.next || pending || loading}
							onClick={() => {
								if (discard()) {
									setMode(null);
									setPage((value) => value + 1);
								}
							}}
						>
							Next
						</button>
					</nav>
				</div>
			)}
		</section>
	);
}
