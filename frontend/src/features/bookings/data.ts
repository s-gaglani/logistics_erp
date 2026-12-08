import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../../lib/api";
import { useShell } from "../access/shell-context";

export const bookingPath = "/workspaces/operations/bookings";
export type Customer = { id: string; code: string; name: string };
export type ResultPage<T> = {
	company_id: string;
	count: number;
	next: string | null;
	previous: string | null;
	results: T[];
};
export type Booking = {
	id: string;
	company_id: string;
	customer_id: string;
	customer_code: string;
	customer_name: string;
	cargo_description: string;
	cargo_quantity: string | null;
	cargo_unit: string;
	status: "draft" | "confirmed" | "cancelled";
	version: number;
	created_at: string;
	updated_at: string;
	shipment: {
		id: string;
		status: "awaiting_dispatch" | "cancelled";
		created_at: string;
	} | null;
};
export type Detail = Booking & {
	pickup_address: string;
	delivery_address: string;
	customer_active: boolean;
};
export const labels = {
	draft: "Draft",
	confirmed: "Confirmed",
	cancelled: "Cancelled",
} as const;
export const fieldLabels: Record<string, string> = {
	customer_id: "Customer",
	pickup_address: "Pickup address",
	delivery_address: "Delivery address",
	cargo_description: "Cargo description",
	cargo_quantity: "Quantity",
	cargo_unit: "Unit",
};
export function scoped<T extends { company_id: string }>(
	result: T,
	company: string,
) {
	if (result.company_id !== company)
		throw new Error("Your active company changed. Reload to continue.");
	return result;
}
export function useCompanyRead<T extends { company_id: string }>(
	path: string,
	company: string,
) {
	const { expireSession } = useShell();
	const [attempt, setAttempt] = useState(0);
	const [result, setResult] = useState<{
		key: string;
		data?: T;
		error?: string;
	}>();
	const key = JSON.stringify([company, path, attempt]);
	useEffect(() => {
		const controller = new AbortController();
		api<T>(path, { signal: controller.signal })
			.then((value) => {
				if (!controller.signal.aborted)
					setResult({ key, data: scoped(value, company) });
			})
			.catch((e: unknown) => {
				if (controller.signal.aborted) return;
				if (e instanceof ApiError && e.status === 401) expireSession();
				else
					setResult({
						key,
						error: e instanceof Error ? e.message : "Unable to load records.",
					});
			});
		return () => controller.abort();
	}, [key, path, company, expireSession]);
	return {
		...(result?.key === key ? result : {}),
		retry: () => setAttempt((n) => n + 1),
	};
}
export function useBookingAction() {
	const { expireSession } = useShell();
	const [pending, setPending] = useState(false);
	const [failure, setFailure] = useState<ApiError | null>(null);
	const locked = useRef(false);
	const mounted = useRef(true);
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);
	async function run<T>(work: () => Promise<T>, onSuccess: (value: T) => void) {
		if (locked.current) return;
		locked.current = true;
		setPending(true);
		setFailure(null);
		try {
			const result = await work();
			if (mounted.current) onSuccess(result);
		} catch (e) {
			if (!mounted.current) return;
			if (e instanceof ApiError && e.status === 401) expireSession();
			else
				setFailure(
					e instanceof ApiError
						? e
						: new ApiError(
								e instanceof Error ? e.message : "Unable to save.",
								0,
							),
				);
			// A successful write navigates or reloads the record. Keep it locked
			// until unmount so a second click cannot resubmit a saved draft.
			locked.current = false;
			setPending(false);
		}
	}
	return { run, pending, failure };
}
