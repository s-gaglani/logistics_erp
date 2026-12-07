import { Skeleton } from "../../components/ui";
import styles from "./skeletons.module.css";

/** Content-area placeholder shaped like a page header, summary tiles and a table. */
export function PageSkeleton({ label = "Loading…" }: { label?: string }) {
	return (
		<div className={styles.page} aria-busy="true">
			<p role="status" className="sr-only">
				{label}
			</p>
			<div className={styles.header}>
				<Skeleton width="min(18rem, 60%)" height="2rem" />
				<Skeleton width="min(28rem, 90%)" height="1rem" />
			</div>
			<div className={styles.tiles}>
				<Skeleton height="4.5rem" radius="0.75rem" />
				<Skeleton height="4.5rem" radius="0.75rem" />
				<Skeleton height="4.5rem" radius="0.75rem" />
			</div>
			<Skeleton height="16rem" radius="0.75rem" />
		</div>
	);
}

/** Full-screen placeholder used before the session is known. Matches the shell layout. */
export function ShellSkeleton({ label }: { label: string }) {
	return (
		<div className={styles.shell}>
			<div className={styles.bar}>
				<Skeleton width="2rem" height="2rem" radius="0.5rem" />
				<Skeleton width="8rem" height="1rem" />
			</div>
			<div className={styles.body}>
				<PageSkeleton label={label} />
			</div>
		</div>
	);
}
