export class ApiError extends Error {
	constructor(
		message: string,
		public status: number,
		public fields: Record<string, string[]> = {},
	) {
		super(message);
	}
}

export async function api<T>(
	path: string,
	options: RequestInit = {},
): Promise<T> {
	let response: Response;
	try {
		response = await fetch(`/api/v1/${path}`, {
			...options,
			cache: "no-store",
			credentials: "same-origin",
			headers: { "Content-Type": "application/json", ...options.headers },
		});
	} catch (error) {
		if (error instanceof DOMException && error.name === "AbortError")
			throw error;
		throw new ApiError(
			"Connection unavailable. Check your connection and try again.",
			0,
		);
	}
	if (!response.ok) {
		const body: unknown = await response.json().catch(() => null);
		const message =
			body &&
			typeof body === "object" &&
			"detail" in body &&
			typeof body.detail === "string"
				? body.detail
				: "The request could not be completed.";

		const fields: Record<string, string[]> = {};
		if (body && typeof body === "object") {
			for (const [key, value] of Object.entries(body)) {
				if (
					Array.isArray(value) &&
					value.every((item) => typeof item === "string")
				)
					fields[key] = value;
			}
		}
		throw new ApiError(message, response.status, fields);
	}
	if (response.status === 204) return undefined as T;
	return response.json();
}

export async function mutate<T>(
	path: string,
	data: unknown = {},
	method: "POST" | "PATCH" = "POST",
): Promise<T> {
	const csrf = await api<{ csrf_token: string }>("auth/csrf/");
	return api<T>(path, {
		method,
		headers: { "X-CSRFToken": csrf.csrf_token },
		body: JSON.stringify(data),
	});
}
