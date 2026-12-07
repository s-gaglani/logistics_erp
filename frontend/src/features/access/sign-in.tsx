"use client";

import type { FormEvent } from "react";
import { ThemePicker } from "../../app/theme-picker";
import { BrandMark, Icon, type IconName } from "../../components/icons";
import { Button, Notice, TextField } from "../../components/ui";
import styles from "./sign-in.module.css";

const assurances: { icon: IconName; title: string; text: string }[] = [
	{
		icon: "shield",
		title: "Access follows your role",
		text: "You only see the workspaces and records your role allows.",
	},
	{
		icon: "building",
		title: "One company at a time",
		text: "Switch between the companies you belong to after you sign in.",
	},
];

export function SignIn({
	pending,
	error,
	onSubmit,
}: {
	pending: boolean;
	error: string;
	onSubmit: (credentials: { username: string; password: string }) => void;
}) {
	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (pending) return;
		const data = new FormData(event.currentTarget);
		onSubmit({
			username: String(data.get("username") ?? ""),
			password: String(data.get("password") ?? ""),
		});
	}

	return (
		<div className={styles.screen}>
			<aside className={styles.intro}>
				<div className={styles.brand}>
					<BrandMark size={36} />
					<span>Logistics ERP</span>
				</div>
				<div className={styles.pitch}>
					<p className={styles.eyebrow}>Company workspaces</p>
					<p className={styles.headline}>Daily logistics operations, kept in one place.</p>
					<ul className={styles.points}>
						{assurances.map((item) => (
							<li key={item.title}>
								<span className={styles.pointIcon}>
									<Icon name={item.icon} size={18} />
								</span>
								<div>
									<p className={styles.pointTitle}>{item.title}</p>
									<p className={styles.pointText}>{item.text}</p>
								</div>
							</li>
						))}
					</ul>
				</div>
				<span aria-hidden="true" className={styles.route} />
			</aside>
			<main className={styles.panel}>
				<div className={styles.theme}>
					<ThemePicker />
				</div>
				<div className={styles.card}>
					<div className={styles.mobileBrand}>
						<BrandMark size={32} />
						<span>Logistics ERP</span>
					</div>
					<h1 className={styles.title}>Sign in</h1>
					<p className={styles.lead}>Use your company account to continue.</p>
					<form onSubmit={submit} className={styles.form}>
						<TextField
							id="username"
							name="username"
							label="Username"
							autoComplete="username"
							maxLength={150}
							required
							showRequired={false}
							disabled={pending}
						/>
						<TextField
							id="password"
							name="password"
							label="Password"
							type="password"
							autoComplete="current-password"
							maxLength={1024}
							required
							showRequired={false}
							disabled={pending}
						/>
						{error && (
							<Notice tone="danger" role="alert">
								{error}
							</Notice>
						)}
						<Button type="submit" variant="primary" pending={pending}>
							{pending ? "Signing in…" : "Sign in"}
						</Button>
					</form>
					<p className={styles.help}>
						For account access or password help, contact your administrator.
					</p>
				</div>
			</main>
		</div>
	);
}
