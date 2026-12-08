import { notFound } from "next/navigation";
import { BookingScreen } from "../../../../../features/bookings/booking-screen";
export default async function BookingsPage({
	params,
}: {
	params: Promise<{ workspace: string; record?: string[] }>;
}) {
	const { workspace, record = [] } = await params;
	if (workspace !== "operations") notFound();
	if (!record.length) return <BookingScreen mode="list" />;
	const [id, action] = record;
	if (record.length === 1 && id === "new") return <BookingScreen mode="new" />;
	if (
		!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ||
		record.length > 2 ||
		(action && action !== "edit")
	)
		notFound();
	return <BookingScreen mode={action === "edit" ? "edit" : "detail"} id={id} />;
}
