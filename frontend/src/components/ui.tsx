import type {
	ButtonHTMLAttributes,
	CSSProperties,
	HTMLAttributes,
	InputHTMLAttributes,
	ReactNode,
	SelectHTMLAttributes,
} from "react";
import { Icon, type IconName } from "./icons";
import styles from "./ui.module.css";

type ButtonVariant = "primary" | "secondary" | "ghost";
type ButtonSize = "md" | "sm";

/** Class names for links or other elements that must look like buttons. */
export function buttonClass(
	variant: ButtonVariant = "secondary",
	size: ButtonSize = "md",
) {
	return `${styles.button} ${styles[variant]} ${size === "sm" ? styles.small : ""}`;
}

export function Spinner() {
	return <span className={styles.spinner} aria-hidden="true" />;
}

export function Button({
	variant = "secondary",
	size = "md",
	icon,
	pending = false,
	children,
	type = "button",
	disabled,
	...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
	variant?: ButtonVariant;
	size?: ButtonSize;
	icon?: IconName;
	pending?: boolean;
}) {
	return (
		<button
			type={type}
			className={buttonClass(variant, size)}
			disabled={disabled}
			aria-busy={pending || undefined}
			{...props}
		>
			{pending ? <Spinner /> : icon && <Icon name={icon} size={16} />}
			{children}
		</button>
	);
}

type Tone = "success" | "warning" | "danger" | "info" | "neutral";
const toneIcons: Record<Tone, IconName> = {
	success: "check",
	warning: "alert",
	danger: "alert",
	info: "info",
	neutral: "archive",
};

/** Status chip. Colour never carries meaning alone: every badge has an icon and text. */
export function Badge({
	tone = "neutral",
	icon,
	children,
}: {
	tone?: Tone;
	icon?: IconName;
	children: ReactNode;
}) {
	return (
		<span className={`${styles.badge} ${styles[`tone-${tone}`]}`}>
			<Icon name={icon ?? toneIcons[tone]} size={13} />
			{children}
		</span>
	);
}

export function Notice({
	tone = "info",
	role,
	children,
	action,
}: {
	tone?: Exclude<Tone, "neutral">;
	role?: "alert" | "status";
	children: ReactNode;
	action?: ReactNode;
}) {
	return (
		<div className={`${styles.notice} ${styles[`tone-${tone}`]}`} role={role}>
			<Icon name={toneIcons[tone]} size={18} />
			<p>{children}</p>
			{action && <div className={styles.noticeAction}>{action}</div>}
		</div>
	);
}

export function Skeleton({
	width,
	height = "1rem",
	radius,
}: {
	width?: string;
	height?: string;
	radius?: string;
}) {
	const style: CSSProperties = {
		inlineSize: width,
		blockSize: height,
		borderRadius: radius,
	};
	return <span className={styles.skeleton} style={style} aria-hidden="true" />;
}

export function Card({
	children,
	className = "",
	...props
}: {
	children: ReactNode;
	className?: string;
} & Omit<HTMLAttributes<HTMLElement>, "className">) {
	return (
		<section className={`${styles.card} ${className}`} {...props}>
			{children}
		</section>
	);
}

/** Summary figure backed by real company-scoped data. */
export function StatTile({
	icon,
	label,
	value,
	state,
}: {
	icon: IconName;
	label: string;
	value?: number;
	state: "loading" | "ready" | "unavailable";
}) {
	return (
		<li className={styles.stat}>
			<span className={styles.statIcon}>
				<Icon name={icon} size={20} />
			</span>
			<div>
				<p className={styles.statLabel}>{label}</p>
				<p className={styles.statValue}>
					{state === "loading" ? (
						<>
							<Skeleton width="2.5rem" height="1.5rem" />
							<span className="sr-only">Loading</span>
						</>
					) : state === "unavailable" ? (
						<>
							<span aria-hidden="true">&ndash;</span>
							<span className="sr-only">Unavailable</span>
						</>
					) : (
						value?.toLocaleString()
					)}
				</p>
			</div>
		</li>
	);
}

export function EmptyState({
	icon,
	title,
	children,
	action,
}: {
	icon: IconName;
	title: string;
	children?: ReactNode;
	action?: ReactNode;
}) {
	return (
		<div className={styles.empty}>
			<span className={styles.emptyIcon}>
				<Icon name={icon} size={24} />
			</span>
			<p className={styles.emptyTitle}>{title}</p>
			{children && <p className={styles.emptyText}>{children}</p>}
			{action}
		</div>
	);
}

function describedBy(...ids: (string | false | undefined)[]) {
	const value = ids.filter(Boolean).join(" ");
	return value || undefined;
}

export function TextField({
	id,
	label,
	hint,
	error,
	required,
	showRequired = true,
	...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
	id: string;
	label: string;
	hint?: string;
	error?: string;
	/** Draws the required asterisk. Turn off where every field is required and no legend is shown. */
	showRequired?: boolean;
}) {
	return (
		<div className={styles.field}>
			<div className={styles.labelRow}>
				<label htmlFor={id} className={styles.label}>
					{label}
				</label>
				{required && showRequired && (
					<span aria-hidden="true" className={styles.requiredMark}>
						*
					</span>
				)}
			</div>
			<input
				id={id}
				className={styles.input}
				required={required}
				aria-invalid={error ? true : undefined}
				aria-describedby={describedBy(hint && `${id}-hint`, error && `${id}-error`)}
				{...props}
			/>
			{hint && (
				<p id={`${id}-hint`} className={styles.hint}>
					{hint}
				</p>
			)}
			{error && (
				<p id={`${id}-error`} className={styles.error} role="alert">
					<Icon name="alert" size={14} />
					{error}
				</p>
			)}
		</div>
	);
}

export function SearchField({
	id,
	label,
	...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
	id: string;
	label: string;
}) {
	return (
		<div className={styles.field}>
			<label htmlFor={id} className={styles.label}>
				{label}
			</label>
			<div className={styles.searchWrap}>
				<Icon name="search" size={16} />
				<input
					id={id}
					type="search"
					className={`${styles.input} ${styles.searchInput}`}
					{...props}
				/>
			</div>
		</div>
	);
}

export function SelectField({
	id,
	label,
	children,
	...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, "id"> & {
	id: string;
	label: string;
}) {
	return (
		<div className={styles.field}>
			<label htmlFor={id} className={styles.label}>
				{label}
			</label>
			<select id={id} className={`${styles.input} ${styles.select}`} {...props}>
				{children}
			</select>
		</div>
	);
}

/** On/off setting rendered as a switch. The native checkbox keeps keyboard and screen-reader behaviour. */
export function SwitchField({
	id,
	label,
	hint,
	...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "type"> & {
	id: string;
	label: string;
	hint?: string;
}) {
	return (
		<div className={styles.switchRow}>
			<div className={styles.switch}>
				<input
					id={id}
					type="checkbox"
					className={styles.switchInput}
					aria-describedby={describedBy(hint && `${id}-hint`)}
					{...props}
				/>
				<label htmlFor={id} className={styles.switchText}>
					{label}
				</label>
			</div>
			{hint && (
				<p id={`${id}-hint`} className={styles.hint}>
					{hint}
				</p>
			)}
		</div>
	);
}

/** Selectable option card for choosing one or more values, such as roles. */
export function ChoiceField({
	id,
	label,
	hint,
	...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "type"> & {
	id: string;
	label: string;
	hint?: string;
}) {
	return (
		<div className={styles.choice}>
			<input
				id={id}
				type="checkbox"
				className={styles.choiceInput}
				aria-describedby={describedBy(hint && `${id}-hint`)}
				{...props}
			/>
			<label htmlFor={id} className={styles.choiceLabel}>
				{label}
			</label>
			{hint && (
				<p id={`${id}-hint`} className={styles.choiceHint}>
					{hint}
				</p>
			)}
		</div>
	);
}

export function FormSection({
	title,
	description,
	children,
}: {
	title: string;
	description?: string;
	children: ReactNode;
}) {
	return (
		<fieldset className={styles.formSection}>
			<legend className={styles.formSectionTitle}>{title}</legend>
			{description && <p className={styles.formSectionText}>{description}</p>}
			<div className={styles.formSectionBody}>{children}</div>
		</fieldset>
	);
}
