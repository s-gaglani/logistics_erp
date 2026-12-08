import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
	Button,
	Card,
	FormSection,
	Notice,
	TextField,
	SelectField,
	SearchField,
} from "../../components/ui";
import { mutate } from "../../lib/api";
import { useShell } from "../access/shell-context";
import {
	bookingPath,
	type Customer,
	type Detail,
	type ResultPage,
	scoped,
	useBookingAction,
	useCompanyRead,
} from "./data";
import styles from "./bookings.module.css";

function CustomerPicker({
	company,
	selected,
	onPick,
	error,
}: {
	company: string;
	selected: Customer | null;
	onPick: (c: Customer | null) => void;
	error?: string;
}) {
	const [search, setSearch] = useState("");
	const [page, setPage] = useState(1);
	const {
		data,
		error: loadError,
		retry,
	} = useCompanyRead<ResultPage<Customer>>(
		"customers/?" +
			new URLSearchParams({ status: "active", search, page: String(page) }),
		company,
	);
	const options = data?.results ?? [];
	return (
		<>
			<SearchField
				id="customer-search"
				label="Search customers"
				maxLength={160}
				value={search}
				onChange={(e) => {
					setSearch(e.target.value);
					setPage(1);
				}}
				placeholder="Name or customer code"
			/>
			<div>
				<SelectField
					id="booking-customer"
					label="Customer (required)"
					value={selected?.id ?? ""}
					aria-invalid={!!error}
					aria-describedby={error ? "customer-error" : undefined}
					onChange={(e) =>
						onPick(options.find((c) => c.id === e.target.value) ?? null)
					}
				>
					<option value="">
						{data && !options.length
							? "No matching customers"
							: "Select a customer"}
					</option>
					{selected && !options.some((c) => c.id === selected.id) && (
						<option value={selected.id}>
							{selected.name} · {selected.code}
						</option>
					)}
					{options.map((c) => (
						<option key={c.id} value={c.id}>
							{c.name} · {c.code}
						</option>
					))}
				</SelectField>
				{error && (
					<p id="customer-error" className={styles.invalid} role="alert">
						{error}
					</p>
				)}
			</div>
			{loadError ? (
				<Notice
					tone="danger"
					role="alert"
					action={<Button onClick={retry}>Retry customers</Button>}
				>
					{loadError}
				</Notice>
			) : !data ? (
				<p role="status">Loading customers…</p>
			) : null}
			{(data?.next || data?.previous) && (
				<div className={styles.actions}>
					<Button disabled={!data.previous} onClick={() => setPage(page - 1)}>
						Previous customers
					</Button>
					<Button disabled={!data.next} onClick={() => setPage(page + 1)}>
						More customers
					</Button>
				</div>
			)}
		</>
	);
}
export function BookingForm({
	company,
	booking,
}: {
	company: string;
	booking?: Detail;
}) {
	const { setDirty, confirmDiscard } = useShell();
	const [dirty, markDirty] = useState(false);
	const [customer, setCustomer] = useState<Customer | null>(
		booking
			? {
					id: booking.customer_id,
					name: booking.customer_name,
					code: booking.customer_code,
				}
			: null,
	);
	const [customerError, setCustomerError] = useState("");
	const router = useRouter();
	const { run, pending, failure } = useBookingAction();
	const back = booking ? `${bookingPath}/${booking.id}` : bookingPath;
	const changed = () => {
		markDirty(true);
		setDirty(true);
	};
	async function submit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		if (!customer) {
			setCustomerError("Choose a customer before saving.");
			document.getElementById("booking-customer")?.focus();
			return;
		}
		const form = new FormData(e.currentTarget);
		const values = Object.fromEntries(form);
		await run(
			async () =>
				scoped(
					await mutate<Detail>(
						booking ? `orders/${booking.id}/` : "orders/",
						{
							...values,
							customer_id: customer.id,
							cargo_quantity: values.cargo_quantity || null,
							expected_company_id: company,
							...(booking ? { version: booking.version } : {}),
						},
						booking ? "PATCH" : "POST",
					),
					company,
				),
			(saved) => {
				setDirty(false);
				router.replace(`${bookingPath}/${saved.id}`);
			},
		);
	}
	function field(
		name:
			| "pickup_address"
			| "delivery_address"
			| "cargo_description"
			| "cargo_quantity"
			| "cargo_unit",
		label: string,
		max?: number,
	) {
		return (
			<TextField
				id={`booking-${name}`}
				name={name}
				label={label}
				defaultValue={booking?.[name] ?? ""}
				maxLength={max}
				placeholder={
					name === "pickup_address" || name === "delivery_address"
						? "Street address, city or town"
						: undefined
				}
				error={failure?.fields[name]?.join(" ")}
				{...(name === "cargo_quantity"
					? { type: "number", step: "0.001", min: "0.001", max: "9999999.999" }
					: {})}
			/>
		);
	}
	return (
		<section className={styles.page}>
			<Link
				href={back}
				onNavigate={(e) => {
					if (!confirmDiscard()) e.preventDefault();
				}}
			>
				‹ {booking ? "Booking details" : "Bookings"}
			</Link>
			<header>
				<h1>{booking ? "Edit booking" : "New booking"}</h1>
				<p>
					Save a draft with a customer. Complete the route and cargo before
					confirmation.
				</p>
			</header>
			{failure && (
				<Notice
					role="alert"
					tone="danger"
					action={
						failure.status === 409 ? (
							<Button
								onClick={() => {
									setDirty(false);
									window.location.reload();
								}}
							>
								Discard my edits and reload
							</Button>
						) : undefined
					}
				>
					{failure.status === 409
						? "Booking or company changed while you were editing. Your entries are still here."
						: Object.keys(failure.fields).length
							? "Review the highlighted fields."
							: failure.message}
				</Notice>
			)}
			<form onSubmit={submit} className={styles.page}>
				<fieldset disabled={pending} className={styles.body}>
					<Card className={styles.panel}>
						<FormSection title="Customer">
							<CustomerPicker
								company={company}
								selected={customer}
								onPick={(c) => {
									setCustomer(c);
									changed();
									setCustomerError("");
								}}
								error={customerError || failure?.fields.customer_id?.join(" ")}
							/>
						</FormSection>
					</Card>
					<Card className={styles.panel} onChange={changed}>
						<FormSection title="Pickup and delivery">
							{field("pickup_address", "Pickup address", 300)}
							{field("delivery_address", "Delivery address", 300)}
						</FormSection>
					</Card>
					<Card className={styles.panel} onChange={changed}>
						<FormSection title="Cargo">
							{field("cargo_description", "Description", 240)}
							{field("cargo_quantity", "Quantity")}
							{field("cargo_unit", "Unit", 32)}
						</FormSection>
					</Card>
				</fieldset>
				<Card className={styles.foot}>
					<span>{dirty ? "Unsaved changes" : ""}</span>
					<div className={styles.actions}>
						<Button
							disabled={pending}
							onClick={() => {
								if (confirmDiscard()) router.push(back);
							}}
						>
							Cancel
						</Button>
						<Button
							type="submit"
							variant="primary"
							pending={pending}
							disabled={pending}
						>
							Save draft
						</Button>
					</div>
				</Card>
			</form>
		</section>
	);
}
