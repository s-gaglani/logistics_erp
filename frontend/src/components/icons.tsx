import type { ReactNode, SVGProps } from "react";

/**
 * Shared stroke icons. They are decorative by default (aria-hidden); pair them
 * with visible text or an accessible name on the control that contains them.
 */
export type IconName =
	| "alert"
	| "archive"
	| "arrow-right"
	| "briefcase"
	| "building"
	| "check"
	| "chevron-down"
	| "chevron-left"
	| "chevron-right"
	| "close"
	| "grid"
	| "info"
	| "lock"
	| "log-out"
	| "menu"
	| "monitor"
	| "moon"
	| "pencil"
	| "plus"
	| "restore"
	| "route"
	| "search"
	| "shield"
	| "steering"
	| "sun"
	| "truck"
	| "users";

const paths: Record<IconName, ReactNode> = {
	alert: (
		<>
			<path d="M12 4 2.8 19.5h18.4z" />
			<path d="M12 10v4.5M12 17.3v.1" />
		</>
	),
	archive: (
		<>
			<rect x="3" y="4" width="18" height="4" rx="1" />
			<path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4" />
		</>
	),
	"arrow-right": <path d="M5 12h14M13 6l6 6-6 6" />,
	briefcase: (
		<>
			<rect x="3" y="7" width="18" height="13" rx="2" />
			<path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" />
		</>
	),
	building: (
		<>
			<path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16" />
			<path d="M15 10h4a1 1 0 0 1 1 1v10M3 21h18M8 8h3M8 12h3M8 16h3" />
		</>
	),
	check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
	"chevron-down": <path d="m6 9 6 6 6-6" />,
	"chevron-left": <path d="m15 6-6 6 6 6" />,
	"chevron-right": <path d="m9 6 6 6-6 6" />,
	close: <path d="M6 6l12 12M18 6 6 18" />,
	grid: (
		<>
			<rect x="4" y="4" width="6.5" height="6.5" rx="1.2" />
			<rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2" />
			<rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2" />
			<rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2" />
		</>
	),
	info: (
		<>
			<circle cx="12" cy="12" r="9" />
			<path d="M12 11v5.5M12 7.8v.1" />
		</>
	),
	lock: (
		<>
			<rect x="5" y="11" width="14" height="9" rx="2" />
			<path d="M8 11V8a4 4 0 0 1 8 0v3" />
		</>
	),
	"log-out": (
		<>
			<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" />
			<path d="m15 8 4 4-4 4M19 12H9" />
		</>
	),
	menu: <path d="M4 6h16M4 12h16M4 18h16" />,
	monitor: (
		<>
			<rect x="3" y="4" width="18" height="12" rx="2" />
			<path d="M8 20h8M12 16v4" />
		</>
	),
	moon: <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />,
	pencil: <path d="m4 20 1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" />,
	plus: <path d="M12 5v14M5 12h14" />,
	restore: (
		<>
			<path d="M20 11a8 8 0 1 0-2.3 5.7" />
			<path d="M20 5v6h-6" />
		</>
	),
	route: (
		<>
			<circle cx="6" cy="18" r="2.5" />
			<circle cx="18" cy="6" r="2.5" />
			<path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" />
		</>
	),
	search: (
		<>
			<circle cx="11" cy="11" r="6.5" />
			<path d="m20 20-4.2-4.2" />
		</>
	),
	shield: (
		<>
			<path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z" />
			<path d="m9 12 2.2 2.2L15 10.5" />
		</>
	),
	steering: (
		<>
			<circle cx="12" cy="12" r="9" />
			<circle cx="12" cy="12" r="2.5" />
			<path d="M12 14.5V21M9.8 11 3.4 9.6M14.2 11l6.4-1.4" />
		</>
	),
	sun: (
		<>
			<circle cx="12" cy="12" r="4" />
			<path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
		</>
	),
	truck: (
		<>
			<path d="M3 6h11v10H3z" />
			<path d="M14 9h4l3 3v4h-7z" />
			<circle cx="7" cy="17.5" r="1.8" />
			<circle cx="17" cy="17.5" r="1.8" />
		</>
	),
	users: (
		<>
			<circle cx="9" cy="8" r="3.5" />
			<path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
			<path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.2.7 3.5 2.6 3.5 5.7" />
		</>
	),
};

export function Icon({
	name,
	size = 20,
	...props
}: { name: IconName; size?: number } & Omit<
	SVGProps<SVGSVGElement>,
	"children" | "name"
>) {
	return (
		<svg
			aria-hidden="true"
			focusable="false"
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={1.8}
			strokeLinecap="round"
			strokeLinejoin="round"
			{...props}
		>
			{paths[name]}
		</svg>
	);
}

/** Product mark used in the header, sidebar and sign-in screen. */
export function BrandMark({ size = 32 }: { size?: number }) {
	return (
		<svg
			aria-hidden="true"
			focusable="false"
			width={size}
			height={size}
			viewBox="0 0 32 32"
		>
			<rect width="32" height="32" rx="8" fill="var(--primary)" />
			<g
				fill="none"
				stroke="var(--on-primary)"
				strokeWidth="2.2"
				strokeLinecap="round"
				strokeLinejoin="round"
				transform="translate(4 4) scale(1)"
			>
				<circle cx="6" cy="18" r="2.5" />
				<circle cx="18" cy="6" r="2.5" />
				<path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" />
			</g>
		</svg>
	);
}
