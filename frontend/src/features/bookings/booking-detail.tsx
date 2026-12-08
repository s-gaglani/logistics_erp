import Link from "next/link";
import { useRef } from "react";
import { Badge, Button, Card, Notice, buttonClass } from "../../components/ui";
import { mutate } from "../../lib/api";
import { BookingBadge } from "./booking-list";
import {
	bookingPath,
	type Detail,
	fieldLabels,
	scoped,
	useBookingAction,
} from "./data";
import styles from "./bookings.module.css";

export function BookingDetail({
	booking: b,
	permissions,
	reload,
}: {
	booking: Detail;
	permissions: string[];
	reload: () => void;
}) {
	const { run, pending, failure } = useBookingAction();
	const key = useRef<string | null>(null);
	const base = `orders/${b.id}/`;
	const input = { expected_company_id: b.company_id, version: b.version };
	function confirm() {
		key.current ??= crypto.randomUUID();
		void run(
			async () =>
				scoped(
					await mutate<{ company_id: string }>(`${base}confirm/`, {
						...input,
						operation_id: key.current,
					}),
					b.company_id,
				),
			reload,
		);
	}
	function cancel() {
		const message = b.shipment
			? "Cancel this booking and its awaiting-dispatch shipment?"
			: "Cancel this draft booking?";
		if (window.confirm(message))
			void run(
				async () =>
					scoped(await mutate<Detail>(`${base}cancel/`, input), b.company_id),
				reload,
			);
	}
	const fieldErrors = Object.entries(failure?.fields ?? {})
		.map(([k, v]) => `${fieldLabels[k] ?? k} — ${v.join(" ")}`)
		.join(" ");
	const details = [
		["Customer", `${b.customer_name} · ${b.customer_code}`],
		["Pickup", b.pickup_address],
		["Delivery", b.delivery_address],
		["Cargo", b.cargo_description],
		["Quantity", [b.cargo_quantity, b.cargo_unit].filter(Boolean).join(" ")],
		["Version", String(b.version)],
		["Last updated", new Date(b.updated_at).toLocaleString()],
	];
	const events = [
		...(b.status === "cancelled" ? [["Booking cancelled", b.updated_at]] : []),
		...(b.shipment
			? [["Booking confirmed and shipment created", b.shipment.created_at]]
			: []),
		...(b.status === "draft" && b.version > 0
			? [["Draft updated", b.updated_at]]
			: []),
		["Booking created", b.created_at],
	];
	return (
		<section className={styles.page}>
			<Link href={bookingPath}>‹ Bookings</Link>
			<header className={styles.head}>
				<div>
					<h1>Booking {b.id.slice(0, 8)}</h1>
					<p>{b.customer_name}</p>
					<small className={styles.ref}>{b.id}</small>
				</div>
				<div className={styles.actions}>
					<BookingBadge status={b.status} />
					{b.status === "draft" && permissions.includes("orders.manage") && (
						<Link
							href={`${bookingPath}/${b.id}/edit`}
							className={buttonClass()}
						>
							Edit draft
						</Link>
					)}
					{b.status !== "cancelled" &&
						permissions.includes("orders.cancel") && (
							<Button disabled={pending} onClick={cancel}>
								Cancel booking
							</Button>
						)}
				</div>
			</header>
			{failure && (
				<Notice
					tone="danger"
					role="alert"
					action={
						failure.status === 409 ? (
							<Button onClick={reload}>Reload booking</Button>
						) : undefined
					}
				>
					{fieldErrors || failure.message}
				</Notice>
			)}
			{b.status === "draft" && permissions.includes("orders.confirm") && (
				<Card className={styles.callout}>
					<div>
						<h2>Confirm booking</h2>
						<p>
							Confirmation locks the booking details and creates one shipment.
						</p>
					</div>
					<Button
						variant="primary"
						disabled={pending}
						pending={pending}
						onClick={confirm}
					>
						Confirm booking
					</Button>
				</Card>
			)}
			{b.shipment && (
				<Card className={styles.panel}>
					<h2>Shipment</h2>
					<p className={styles.ref}>{b.shipment.id}</p>
					<div>
						<Badge tone={b.shipment.status === "cancelled" ? "danger" : "info"}>
							{b.shipment.status === "cancelled"
								? "Cancelled"
								: "Awaiting dispatch"}
						</Badge>
					</div>
				</Card>
			)}
			<div className={styles.columns}>
				<Card className={styles.panel}>
					<h2>Booking details</h2>
					<dl className={styles.details}>
						{details.map(([label, value]) => (
							<div key={label}>
								<dt>{label}</dt>
								<dd>{value || "—"}</dd>
							</div>
						))}
					</dl>
				</Card>
				<Card className={styles.panel}>
					<h2>Activity</h2>
					<ol className={styles.activity}>
						{events.map(([label, when]) => (
							<li key={label}>
								<strong>{label}</strong>
								<time dateTime={when}>{new Date(when).toLocaleString()}</time>
							</li>
						))}
					</ol>
				</Card>
			</div>
		</section>
	);
}
