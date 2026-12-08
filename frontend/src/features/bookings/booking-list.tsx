import Link from "next/link";
import { useState } from "react";
import {
	Badge,
	Button,
	Card,
	SearchField,
	SelectField,
	EmptyState,
	Notice,
	Skeleton,
	buttonClass,
} from "../../components/ui";
import {
	type Booking,
	type ResultPage,
	bookingPath,
	labels,
	useCompanyRead,
} from "./data";
import styles from "./bookings.module.css";

export function BookingBadge({ status }: { status: Booking["status"] }) {
	return (
		<Badge
			tone={
				status === "confirmed"
					? "success"
					: status === "cancelled"
						? "danger"
						: "neutral"
			}
			icon={status === "draft" ? "pencil" : undefined}
		>
			{labels[status]}
		</Badge>
	);
}
export function LoadingBookings() {
	return (
		<div className={styles.panel} role="status">
			<span className="sr-only">Loading bookings</span>
			<Skeleton width="30%" height="1.4rem" />
			<Skeleton height="2.75rem" />
			<Skeleton height="2.75rem" />
		</div>
	);
}
export function BookingList({
	company,
	manage,
}: {
	company: string;
	manage: boolean;
}) {
	const [query, setQuery] = useState({ search: "", status: "all", page: 1 });
	const [search, setSearch] = useState("");
	const [status, setStatus] = useState("all");
	const params = new URLSearchParams({ ...query, page: String(query.page) });
	const { data, error, retry } = useCompanyRead<ResultPage<Booking>>(
		`orders/?${params}`,
		company,
	);
	return (
		<section className={styles.page}>
			<header className={styles.head}>
				<div>
					<h1>Bookings</h1>
					<p>Customer bookings, from draft to a confirmed shipment.</p>
				</div>
				{manage && (
					<Link className={buttonClass("primary")} href={`${bookingPath}/new`}>
						New booking
					</Link>
				)}
			</header>
			<nav className={styles.tabs} aria-label="Operations sections">
				{["Customers", "Vehicles", "Drivers"].map((item) => (
					<Link
						key={item}
						href={`/workspaces/operations?section=${item.toLowerCase()}`}
					>
						{item}
					</Link>
				))}
				<span aria-current="page">Orders &amp; bookings</span>
			</nav>
			<Card className={styles.list}>
				<form
					className={styles.filters}
					onSubmit={(e) => {
						e.preventDefault();
						setQuery({ search: search.trim(), status, page: 1 });
					}}
				>
					<SearchField
						id="booking-search"
						label="Search bookings"
						placeholder="Reference, customer or cargo"
						maxLength={160}
						value={search}
						onChange={(e) => setSearch(e.target.value)}
					/>
					<SelectField
						id="booking-status"
						label="Status"
						value={status}
						onChange={(e) => setStatus(e.target.value)}
					>
						<option value="all">All statuses</option>
						{Object.entries(labels).map(([v, l]) => (
							<option key={v} value={v}>
								{l}
							</option>
						))}
					</SelectField>
					<div className={styles.actions}>
						<Button type="submit">Apply</Button>
						<Button
							variant="ghost"
							onClick={() => {
								setSearch("");
								setStatus("all");
								setQuery({ search: "", status: "all", page: 1 });
							}}
						>
							Clear
						</Button>
					</div>
				</form>
				{error ? (
					<Notice
						tone="danger"
						role="alert"
						action={<Button onClick={retry}>Retry</Button>}
					>
						{error}
					</Notice>
				) : !data ? (
					<LoadingBookings />
				) : data.count === 0 ? (
					<EmptyState
						icon="briefcase"
						title={
							query.search || query.status !== "all"
								? "No matching bookings"
								: "No bookings yet"
						}
					>
						{query.search || query.status !== "all"
							? "Try another search or clear the filters."
							: manage
								? "Select New booking to save your first draft."
								: "Bookings will appear here when created."}
					</EmptyState>
				) : (
					<>
						<div className={styles.tableWrap}>
							<table>
								<caption className="sr-only">Company bookings</caption>
								<thead>
									<tr>
										<th>Reference</th>
										<th>Customer</th>
										<th className={styles.optional}>Cargo</th>
										<th>Status</th>
										<th className={styles.optional}>Updated</th>
									</tr>
								</thead>
								<tbody>
									{data.results.map((b) => (
										<tr key={b.id}>
											<td>
												<Link title={b.id} href={`${bookingPath}/${b.id}`}>
													{b.id}
												</Link>
											</td>
											<td>{b.customer_name}</td>
											<td className={styles.optional}>
												{[b.cargo_quantity, b.cargo_unit]
													.filter(Boolean)
													.join(" ") ||
													b.cargo_description ||
													"—"}
											</td>
											<td>
												<BookingBadge status={b.status} />
											</td>
											<td className={styles.optional}>
												{new Date(b.updated_at).toLocaleString()}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
						<footer className={styles.foot}>
							<span>
								Page {query.page} of {Math.ceil(data.count / 20)} · {data.count}{" "}
								bookings
							</span>
							<div className={styles.actions}>
								<Button
									disabled={!data.previous}
									onClick={() => setQuery({ ...query, page: query.page - 1 })}
								>
									Previous
								</Button>
								<Button
									disabled={!data.next}
									onClick={() => setQuery({ ...query, page: query.page + 1 })}
								>
									Next
								</Button>
							</div>
						</footer>
					</>
				)}
			</Card>
		</section>
	);
}
