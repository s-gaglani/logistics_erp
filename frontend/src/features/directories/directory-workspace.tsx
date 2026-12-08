"use client";

import {
	type FormEvent,
	type RefObject,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import Link from "next/link";
import { bookingPath } from "../bookings/data";
import { Icon } from "../../components/icons";
import {
	Badge,
	Button,
	Card,
	EmptyState,
	FormSection,
	Notice,
	SearchField,
	SelectField,
	Skeleton,
	StatTile,
	SwitchField,
	TextField,
} from "../../components/ui";
import { ApiError, api, mutate } from "../../lib/api";
import styles from "./directory-workspace.module.css";
import { type DirectoryKind, directories, fetchActiveCount } from "./kinds";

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
type Count =
	| { state: "loading" }
	| { state: "ready"; value: number }
	| { state: "unavailable" };

const pageSize = 20;

export function DirectoryWorkspace({
	companyId,
	workspace,
	permissions,
	initialKind,
	onDirtyChange,
}: {
	companyId: string;
	workspace: "operations" | "fleet";
	permissions: string[];
	initialKind?: DirectoryKind;
	onDirtyChange: (value: boolean) => void;
}) {
	const readable = (
		workspace === "operations"
			? ["customers", "vehicles", "drivers"]
			: ["vehicles", "drivers"]
	).filter((item) => permissions.includes(`${item}.read`)) as DirectoryKind[];
	const [kind, setKind] = useState<DirectoryKind>(
		initialKind && readable.includes(initialKind)
			? initialKind
			: (readable[0] ?? "vehicles"),
	);
	const [statsRevision, setStatsRevision] = useState(0);
	const [counts, setCounts] = useState<Partial<Record<DirectoryKind, Count>>>({});
	const dirtyRef = useRef(false);
	const readableKey = readable.join(",");

	// Summary tiles use the same company-scoped list endpoints as the tables.
	// biome-ignore lint/correctness/useExhaustiveDependencies: readableKey stands in for the readable list.
	useEffect(() => {
		const controller = new AbortController();
		setCounts((prev) => {
			const next: Partial<Record<DirectoryKind, Count>> = {};
			for (const item of readable) {
				next[item] = prev[item]?.state === "ready" ? prev[item] : { state: "loading" };
			}
			return next;
		});
		for (const item of readable) {
			fetchActiveCount(item, companyId, controller.signal)
				.then((value) => {
					if (!controller.signal.aborted) {
						setCounts((prev) => ({ ...prev, [item]: { state: "ready", value } }));
					}
				})
				.catch(() => {
					if (!controller.signal.aborted) {
						setCounts((prev) => ({ ...prev, [item]: { state: "unavailable" } }));
					}
				});
		}
		return () => controller.abort();
	}, [companyId, readableKey, statsRevision]);

	const markDirty = useCallback(
		(value: boolean) => {
			dirtyRef.current = value;
			onDirtyChange(value);
		},
		[onDirtyChange],
	);

	return (
		<section className={styles.workspace} aria-label="Operational directories">
			<ul className={styles.stats} aria-label="Active records">
				{readable.map((item) => {
					const count = counts[item] ?? { state: "loading" };
					return (
						<StatTile
							key={item}
							icon={directories[item].icon}
							label={`Active ${directories[item].title.toLowerCase()}`}
							state={count.state}
							value={count.state === "ready" ? count.value : undefined}
						/>
					);
				})}
			</ul>
			<nav aria-label="Directories" className={styles.tabs}>
				{readable.map((item) => (
					<button
						type="button"
						key={item}
						className={styles.tab}
						aria-pressed={item === kind}
						onClick={() => {
							if (kind === item) return;
							if (dirtyRef.current && !window.confirm("Discard unsaved changes?")) return;
							markDirty(false);
							setKind(item);
						}}
					>
						<Icon name={directories[item].icon} size={18} />
						{directories[item].title}
					</button>
				))}
                {workspace === "operations" && permissions.includes("orders.read") && (
                    <Link href={bookingPath} className={styles.tab} onNavigate={event => {
                        if (dirtyRef.current && !window.confirm("Discard unsaved changes?")) event.preventDefault();
                        else markDirty(false);
                    }}>Orders &amp; bookings</Link>
                )}
			</nav>
			<Directory
				key={`${companyId}:${kind}`}
				kind={kind}
				companyId={companyId}
				canManage={permissions.includes(`${kind}.manage`)}
				onDirtyChange={markDirty}
				dirtyRef={dirtyRef}
				onChanged={() => setStatsRevision((value) => value + 1)}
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
	onChanged,
}: {
	kind: DirectoryKind;
	companyId: string;
	canManage: boolean;
	onDirtyChange: (value: boolean) => void;
	dirtyRef: RefObject<boolean>;
	onChanged: () => void;
}) {
	const config = directories[kind];
	const [records, setRecords] = useState<RecordPage | null>(null);
	const [page, setPage] = useState(1);
	const [search, setSearch] = useState("");
	const [status, setStatus] = useState("active");
	const [searchDraft, setSearchDraft] = useState("");
	const [statusDraft, setStatusDraft] = useState("active");
	const [revision, setRevision] = useState(0);
	const [loading, setLoading] = useState(true);
	const [loadError, setLoadError] = useState("");
	const [error, setError] = useState("");
	const [fields, setFields] = useState<Record<string, string[]>>({});
	const [mode, setMode] = useState<RecordData | "new" | null>(null);
	const [dirty, setDirty] = useState(false);
	const [pending, setPending] = useState(false);
	const [notice, setNotice] = useState("");
	const submitRef = useRef(false);
	const headingRef = useRef<HTMLHeadingElement>(null);
	const formRef = useRef<HTMLFormElement>(null);
	const filtered = search !== "" || status !== "active";
	const hasContactColumn = kind === "customers";
	const hasPhoneColumn = kind === "drivers";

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
					throw new Error("Your active company changed. Reload before continuing.");
				if (!controller.signal.aborted) setRecords(result);
			})
			.catch((failure: unknown) => {
				if (!controller.signal.aborted) {
					setRecords(null);
					setLoadError(
						failure instanceof Error ? failure.message : "Unable to load records.",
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
		setDirty(value);
		onDirtyChange(value);
	}
	function discard() {
		if (dirtyRef.current && !window.confirm("Discard unsaved changes?")) return false;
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
	function validate(form: HTMLFormElement) {
		const problems: Record<string, string[]> = {};
		for (const field of config.fields) {
			const input = form.elements.namedItem(field.key) as HTMLInputElement | null;
			const value = input?.value.trim() ?? "";
			if (field.required && !value) {
				problems[field.key] = [`Enter the ${field.label.toLowerCase()}.`];
			} else if (value && input?.validity.typeMismatch) {
				problems[field.key] = ["Enter a valid email address."];
			} else if (value.length > field.max) {
				problems[field.key] = [`Use at most ${field.max} characters.`];
			}
		}
		return problems;
	}
	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (submitRef.current || !mode) return;
		const problems = validate(event.currentTarget);
		const firstProblem = Object.keys(problems)[0];
		if (firstProblem) {
			setFields(problems);
			setError("Review the highlighted fields and try again.");
			document.getElementById(`field-${firstProblem}`)?.focus();
			return;
		}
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
				throw new Error("Your active company changed. Reload before continuing.");
			markDirty(false);
			setMode(null);
			setNotice(`${config.singular[0].toUpperCase()}${config.singular.slice(1)} saved.`);
			setPage(1);
			setRevision((value) => value + 1);
			onChanged();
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
	function applyFilters(next: { search: string; status: string }) {
		if (pending || loading || !discard()) return;
		setMode(null);
		setPage(1);
		setSearch(next.search);
		setStatus(next.status);
		setRevision((value) => value + 1);
	}

	const selected = mode && mode !== "new" ? mode : null;
	const identityFields = config.fields.filter((field) => field.group === "identity");
	const contactFields = config.fields.filter((field) => field.group === "contact");
	const unmatchedFields = Object.entries(fields).filter(
		([key]) => !config.fields.some((field) => field.key === key),
	);
	const totalPages = records ? Math.max(1, Math.ceil(records.count / pageSize)) : 1;
	const rangeStart = records && records.count > 0 ? (page - 1) * pageSize + 1 : 0;
	const rangeEnd = records ? rangeStart + records.results.length - (records.count > 0 ? 1 : 0) : 0;
	const columns = 4 + (hasContactColumn || hasPhoneColumn ? 1 : 0) + (canManage ? 1 : 0);

	function renderField(field: (typeof config.fields)[number]) {
		return (
			<TextField
				key={field.key}
				id={`field-${field.key}`}
				name={field.key}
				label={field.label}
				type={field.type ?? "text"}
				maxLength={field.max}
				required={field.required}
				autoComplete="off"
				defaultValue={selected ? String(selected[field.key as keyof RecordData] ?? "") : ""}
				error={fields[field.key]?.join(" ")}
			/>
		);
	}

	return (
		<Card aria-labelledby="directory-heading" className={styles.directory}>
			<div className={styles.head}>
				<div>
					<h2 id="directory-heading" ref={headingRef} tabIndex={-1} className={styles.title}>
						{config.title}
					</h2>
					<p className={styles.subtitle}>
						{config.description} Archiving a record keeps its history.
					</p>
				</div>
				{canManage && (
					<Button
						variant="primary"
						icon="plus"
						disabled={pending || loading || !!loadError}
						onClick={() => edit("new")}
					>
						Add {config.singular}
					</Button>
				)}
			</div>

			<div className={styles.messages}>
				{!canManage && (
					<Notice tone="info">
						Read-only access. A fleet manager or company administrator can update
						these records.
					</Notice>
				)}
				{notice && (
					<Notice tone="success" role="status">
						{notice}
					</Notice>
				)}
			</div>

			{mode && (
				<form
					ref={formRef}
					key={selected?.id ?? "new"}
					className={styles.form}
					noValidate
					onSubmit={save}
					onChange={() => markDirty(true)}
					onInput={(event) => {
						const name = (event.target as HTMLInputElement).name;
						if (fields[name]) {
							setFields((prev) =>
								Object.fromEntries(Object.entries(prev).filter(([key]) => key !== name)),
							);
						}
					}}
				>
					<div className={styles.formHead}>
						<h3 className={styles.formTitle}>
							{mode === "new" ? "New" : "Edit"} {config.singular}
						</h3>
						{selected && (
							<Badge tone={selected.is_active ? "success" : "neutral"}>
								{selected.is_active ? "Active" : "Archived"}
							</Badge>
						)}
					</div>
					{error && (
						<Notice tone="danger" role="alert">
							{error}
						</Notice>
					)}
					<fieldset disabled={pending} className={styles.formBody}>
						<FormSection
							title="Identification"
							description={`Used to find and recognise this ${config.singular}.`}
						>
							{identityFields.map(renderField)}
						</FormSection>
						{contactFields.length > 0 && (
							<FormSection
								title="Contact details"
								description="Optional. Shown in the directory list."
							>
								{contactFields.map(renderField)}
							</FormSection>
						)}
						<FormSection title="Availability">
							<SwitchField
								id="field-is_active"
								name="is_active"
								label="Active record"
								hint="Clear to archive. Archived records keep their history and can be restored here."
								defaultChecked={selected?.is_active ?? true}
							/>
						</FormSection>
						{unmatchedFields.map(([key, messages]) => (
							<Notice tone="danger" role="alert" key={key}>
								{messages.join(" ")}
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
								{pending ? "Saving…" : "Save record"}
							</Button>
						</div>
					</div>
				</form>
			)}

			<form
				className={styles.filters}
				onSubmit={(event) => {
					event.preventDefault();
					applyFilters({ search: searchDraft, status: statusDraft });
				}}
			>
				<div className={styles.searchCell}>
					<SearchField
						id="directory-search"
						label="Search by name or identifier"
						name="search"
						maxLength={160}
						placeholder="Name or identifier"
						value={searchDraft}
						onChange={(event) => setSearchDraft(event.currentTarget.value)}
					/>
				</div>
				<SelectField
					id="directory-status"
					label="Record status"
					name="status"
					value={statusDraft}
					onChange={(event) => setStatusDraft(event.currentTarget.value)}
				>
					<option value="active">Active</option>
					<option value="archived">Archived</option>
					<option value="all">All records</option>
				</SelectField>
				<div className={styles.filterActions}>
					<Button type="submit" disabled={pending || loading}>
						Apply filters
					</Button>
					{filtered && (
						<Button
							variant="ghost"
							disabled={pending || loading}
							onClick={() => {
								setSearchDraft("");
								setStatusDraft("active");
								applyFilters({ search: "", status: "active" });
							}}
						>
							Clear
						</Button>
					)}
				</div>
			</form>

			{loadError && (
				<div className={styles.messages}>
					<Notice
						tone="danger"
						role="alert"
						action={
							<Button size="sm" onClick={() => setRevision((value) => value + 1)}>
								Retry
							</Button>
						}
					>
						{loadError}
					</Notice>
				</div>
			)}

			{loading && (
				<p role="status" className="sr-only">
					Loading {config.title.toLowerCase()}…
				</p>
			)}
			{loading && records && <div className={styles.progress} aria-hidden="true" />}

			{!records && loading && (
				<div className={styles.skeletonRows} aria-hidden="true">
					{[0, 1, 2, 3, 4].map((row) => (
						<Skeleton key={row} height="2.5rem" />
					))}
				</div>
			)}

			{records && (
				<div aria-busy={loading}>
					<section
						className={styles.tableWrap}
						aria-label={`${config.title} table`}
						// Keyboard users need to reach a horizontally scrolling table.
						// biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region
						tabIndex={0}
					>
						<table className={styles.table}>
							<caption className="sr-only">
								{records.count} {config.title.toLowerCase()} found
							</caption>
							<thead>
								<tr>
									<th scope="col">{config.fields[0].label}</th>
									<th scope="col">Name</th>
									{hasContactColumn && (
										<th scope="col" className={styles.secondary}>
											Contact
										</th>
									)}
									{hasPhoneColumn && (
										<th scope="col" className={styles.secondary}>
											Phone
										</th>
									)}
									<th scope="col">Status</th>
									<th scope="col" className={styles.wide}>
										Updated
									</th>
									{canManage && (
										<th scope="col" className={styles.actionCol}>
											<span className="sr-only">Actions</span>
										</th>
									)}
								</tr>
							</thead>
							<tbody>
								{records.results.map((record) => (
									<tr key={record.id}>
										<td className={styles.code}>{record.code}</td>
										<td className={styles.name}>{record.name}</td>
										{hasContactColumn && (
											<td className={styles.secondary}>
												<ContactCell
													name={record.contact_name}
													email={record.email}
													phone={record.phone}
												/>
											</td>
										)}
										{hasPhoneColumn && (
											<td className={styles.secondary}>
												<Optional value={record.phone} />
											</td>
										)}
										<td>
											{record.is_active ? (
												<Badge tone="success">Active</Badge>
											) : (
												<Badge tone="neutral">Archived</Badge>
											)}
										</td>
										<td className={`${styles.wide} ${styles.muted}`}>
											{formatDate(record.updated_at)}
										</td>
										{canManage && (
											<td className={styles.actionCol}>
												<Button
													size="sm"
													icon="pencil"
													disabled={pending || loading || !!loadError}
													aria-label={`Edit ${record.name}`}
													onClick={() => edit(record)}
												>
													<span className={styles.editLabel}>Edit</span>
												</Button>
											</td>
										)}
									</tr>
								))}
								{records.count === 0 && (
									<tr>
										<td colSpan={columns} className={styles.emptyCell}>
											{filtered ? (
												<EmptyState
													icon="search"
													title={`No ${config.title.toLowerCase()} match these filters.`}
												>
													Try a different name or identifier, change the record status, or
													clear the filters.
												</EmptyState>
											) : (
												<EmptyState
													icon={config.icon}
													title={`No active ${config.title.toLowerCase()} yet`}
												>
													{canManage
														? `Use Add ${config.singular} to create the first record.`
														: `${config.title} will appear here once they are added.`}
												</EmptyState>
											)}
										</td>
									</tr>
								)}
							</tbody>
						</table>
					</section>
					{records.count > 0 && (
						<nav className={styles.pager} aria-label="Pagination">
							<p className={styles.range}>
								Showing {rangeStart}&ndash;{rangeEnd} of {records.count.toLocaleString()}
								<span className={styles.pageOf}>
									{" "}
									&middot; Page {page} of {totalPages}
								</span>
							</p>
							<div className={styles.pagerActions}>
								<Button
									size="sm"
									icon="chevron-left"
									disabled={!records.previous || pending || loading}
									onClick={() => {
										if (discard()) {
											setMode(null);
											setPage((value) => value - 1);
										}
									}}
								>
									Previous
								</Button>
								<Button
									size="sm"
									disabled={!records.next || pending || loading}
									onClick={() => {
										if (discard()) {
											setMode(null);
											setPage((value) => value + 1);
										}
									}}
								>
									Next
									<Icon name="chevron-right" size={16} />
								</Button>
							</div>
						</nav>
					)}
				</div>
			)}
		</Card>
	);
}

function formatDate(value: string) {
	return new Date(value).toLocaleDateString(undefined, {
		day: "numeric",
		month: "short",
		year: "numeric",
	});
}

function Optional({ value }: { value?: string }) {
	if (value) return value;
	return (
		<>
			<span aria-hidden="true">&ndash;</span>
			<span className="sr-only">Not provided</span>
		</>
	);
}

function ContactCell({
	name,
	email,
	phone,
}: {
	name?: string;
	email?: string;
	phone?: string;
}) {
	if (!name && !email && !phone) return <Optional />;
	return (
		<div className={styles.contact}>
			{name && <span>{name}</span>}
			{(email || phone) && (
				<span className={styles.muted}>{[email, phone].filter(Boolean).join(" · ")}</span>
			)}
		</div>
	);
}
