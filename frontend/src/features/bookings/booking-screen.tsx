"use client";
import Link from "next/link";
import { Button, Notice } from "../../components/ui";
import { useShell } from "../access/shell-context";
import { BookingList, LoadingBookings } from "./booking-list";
import { BookingForm } from "./booking-form";
import { BookingDetail } from "./booking-detail";
import { bookingPath, type Detail, useCompanyRead } from "./data";

type Mode = "list" | "new" | "detail" | "edit";
export function BookingScreen({ mode, id }: { mode: Mode; id?: string }) {
	const { active } = useShell();
	if (
		!active?.permissions.includes("orders.read") ||
		((mode === "new" || mode === "edit") &&
			!active.permissions.includes("orders.manage"))
	)
		return (
			<Notice tone="warning" role="alert">
				You do not have permission to open this booking screen.{" "}
				<Link href="/">Return to workspaces</Link>
			</Notice>
		);
	const company = active.company.id;
	if (mode === "list")
		return (
			<BookingList
				company={company}
				manage={active.permissions.includes("orders.manage")}
			/>
		);
	if (mode === "new") return <BookingForm company={company} />;
	return (
		<ExistingBooking
			company={company}
			id={id ?? ""}
			edit={mode === "edit"}
			permissions={active.permissions}
		/>
	);
}
function ExistingBooking({
	company,
	id,
	edit,
	permissions,
}: {
	company: string;
	id: string;
	edit: boolean;
	permissions: string[];
}) {
	const { data, error, retry } = useCompanyRead<Detail>(
		`orders/${id}/`,
		company,
	);
	if (error)
		return (
			<Notice
				role="alert"
				tone="danger"
				action={<Button onClick={retry}>Retry</Button>}
			>
				{error} <Link href={bookingPath}>Back to bookings</Link>
			</Notice>
		);
	if (!data) return <LoadingBookings />;
	if (edit && data.status !== "draft")
		return (
			<Notice tone="warning">
				Only draft bookings can be edited.{" "}
				<Link href={`${bookingPath}/${id}`}>View booking</Link>
			</Notice>
		);
	return edit ? (
		<BookingForm company={company} booking={data} />
	) : (
		<BookingDetail booking={data} permissions={permissions} reload={retry} />
	);
}
