import type {
	ButtonHTMLAttributes,
	InputHTMLAttributes,
	ReactNode,
	SelectHTMLAttributes,
	TextareaHTMLAttributes,
} from "react";
import { useState } from "react";
import type {
	AgentStatus,
	DeliveryStatus,
	InvoiceStatus,
	KeyStatus,
} from "../lib/data";
import { CheckIcon, CopyIcon, InboxIcon } from "./icons";

export function cn(...parts: Array<string | false | null | undefined>): string {
	return parts.filter(Boolean).join(" ");
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md";

export function buttonClass(
	variant: ButtonVariant = "primary",
	size: ButtonSize = "md",
	extra?: string,
) {
	return cn(
		"inline-flex select-none items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:pointer-events-none disabled:opacity-45",
		size === "sm" ? "h-8 px-3 text-[13px]" : "h-10 px-4 text-sm",
		variant === "primary" && "bg-core text-white hover:bg-core-deep",
		variant === "secondary" &&
			"border border-line bg-panel text-ink hover:border-line-strong hover:bg-raised",
		variant === "ghost" && "text-ink hover:bg-raised",
		variant === "danger" && "bg-danger text-white hover:bg-danger-deep",
		extra,
	);
}

export function Button({
	variant = "primary",
	size = "md",
	className,
	...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
	variant?: ButtonVariant;
	size?: ButtonSize;
}) {
	return (
		<button className={buttonClass(variant, size, className)} {...props} />
	);
}

export type BadgeTone =
	| "neutral"
	| "core"
	| "social"
	| "automation"
	| "secure"
	| "danger";

const toneDot: Record<BadgeTone, string> = {
	neutral: "bg-placeholder",
	core: "bg-core",
	social: "bg-social",
	automation: "bg-automation",
	secure: "bg-secure",
	danger: "bg-danger",
};

export function Badge({
	tone = "neutral",
	children,
	className,
}: {
	tone?: BadgeTone;
	children: ReactNode;
	className?: string;
}) {
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5 rounded-md bg-raised px-2 py-0.5 text-xs font-medium whitespace-nowrap",
				className,
			)}
		>
			<span className={cn("size-1.5 rounded-full", toneDot[tone])} />
			{children}
		</span>
	);
}

export function Tag({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	return (
		<span
			className={cn(
				"inline-flex items-center rounded-md border border-line px-1.5 py-0.5 font-mono text-[11px] leading-4 whitespace-nowrap",
				className,
			)}
		>
			{children}
		</span>
	);
}

const deliveryTone: Record<DeliveryStatus, BadgeTone> = {
	received: "neutral",
	claimed: "automation",
	running: "core",
	acked: "secure",
	failed: "danger",
};

export function DeliveryBadge({ status }: { status: DeliveryStatus }) {
	return <Badge tone={deliveryTone[status]}>{status}</Badge>;
}

const invoiceTone: Record<InvoiceStatus, BadgeTone> = {
	waiting: "neutral",
	confirming: "automation",
	finished: "secure",
	partially_paid: "social",
	expired: "neutral",
	failed: "danger",
	refunded: "social",
};

export function InvoiceBadge({ status }: { status: InvoiceStatus }) {
	return (
		<Badge tone={invoiceTone[status]}>{status.replaceAll("_", " ")}</Badge>
	);
}

export function AgentBadge({ status }: { status: AgentStatus }) {
	return (
		<Badge tone={status === "active" ? "secure" : "social"}>{status}</Badge>
	);
}

export function KeyBadge({ status }: { status: KeyStatus }) {
	return (
		<Badge tone={status === "active" ? "secure" : "danger"}>{status}</Badge>
	);
}

export function Card({
	className,
	children,
}: {
	className?: string;
	children: ReactNode;
}) {
	return (
		<div className={cn("rounded-xl border border-line bg-surface", className)}>
			{children}
		</div>
	);
}

export function Eyebrow({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	return (
		<p
			className={cn(
				"text-[11px] font-semibold tracking-[0.16em] uppercase",
				className,
			)}
		>
			{children}
		</p>
	);
}

export function PageHeader({
	title,
	description,
	actions,
}: {
	title: string;
	description?: string;
	actions?: ReactNode;
}) {
	return (
		<header className="mb-6 flex flex-wrap items-start justify-between gap-4">
			<div className="min-w-0">
				<h1 className="font-display text-[26px] leading-tight font-semibold tracking-[-0.01em] md:text-[30px]">
					{title}
				</h1>
				{description && (
					<p className="mt-1.5 max-w-2xl text-sm leading-relaxed">
						{description}
					</p>
				)}
			</div>
			{actions && (
				<div className="flex flex-wrap items-center gap-2">{actions}</div>
			)}
		</header>
	);
}

export function SectionHeader({
	title,
	description,
	action,
	className,
}: {
	title: string;
	description?: string;
	action?: ReactNode;
	className?: string;
}) {
	return (
		<div
			className={cn(
				"flex flex-wrap items-start justify-between gap-3",
				className,
			)}
		>
			<div className="min-w-0">
				<h2 className="text-sm font-semibold">{title}</h2>
				{description && <p className="mt-0.5 text-xs">{description}</p>}
			</div>
			{action}
		</div>
	);
}

export function Stat({
	label,
	value,
	hint,
	className,
}: {
	label: string;
	value: ReactNode;
	hint?: string;
	className?: string;
}) {
	return (
		<div
			className={cn(
				"rounded-xl border border-line bg-surface px-5 py-4",
				className,
			)}
		>
			<p className="text-xs font-medium">{label}</p>
			<p className="mt-2 text-[26px] leading-none font-semibold tracking-tight tabular-nums">
				{value}
			</p>
			{hint && <p className="mt-2 text-xs">{hint}</p>}
		</div>
	);
}

export function Label({ children }: { children: ReactNode }) {
	return <span className="mb-1.5 block text-xs font-medium">{children}</span>;
}

const fieldClass =
	"w-full rounded-lg border border-line bg-panel px-3 text-sm text-ink placeholder:text-placeholder transition-colors focus:border-core";

export function Input({
	className,
	...props
}: InputHTMLAttributes<HTMLInputElement>) {
	return <input className={cn(fieldClass, "h-10", className)} {...props} />;
}

export function Textarea({
	className,
	...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
	return (
		<textarea
			className={cn(fieldClass, "min-h-24 resize-y py-2.5", className)}
			{...props}
		/>
	);
}

export function Select({
	className,
	children,
	...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
	return (
		<select className={cn(fieldClass, "h-10", className)} {...props}>
			{children}
		</select>
	);
}

export function Field({
	label,
	hint,
	children,
}: {
	label: string;
	hint?: string;
	children: ReactNode;
}) {
	return (
		<label className="block">
			<Label>{label}</Label>
			{children}
			{hint && <span className="mt-1.5 block text-xs">{hint}</span>}
		</label>
	);
}

export function FieldGroup({
	label,
	hint,
	children,
}: {
	label: string;
	hint?: string;
	children: ReactNode;
}) {
	return (
		<fieldset className="m-0 min-w-0 border-0 p-0">
			<legend className="mb-1.5 block text-xs font-medium">{label}</legend>
			{children}
			{hint && <span className="mt-1.5 block text-xs">{hint}</span>}
		</fieldset>
	);
}

export function Toggle({
	checked,
	onChange,
	label,
	description,
}: {
	checked: boolean;
	onChange: (next: boolean) => void;
	label: string;
	description?: string;
}) {
	return (
		<div className="flex items-center justify-between gap-4">
			<div className="min-w-0">
				<p className="text-sm font-medium">{label}</p>
				{description && (
					<p className="mt-0.5 text-xs leading-relaxed">{description}</p>
				)}
			</div>
			<button
				type="button"
				role="switch"
				aria-checked={checked}
				aria-label={label}
				onClick={() => onChange(!checked)}
				className={cn(
					"relative h-5 w-9 shrink-0 rounded-full border transition-colors",
					checked ? "border-core bg-core" : "border-line-strong bg-panel",
				)}
			>
				<span
					className={cn(
						"absolute top-[2px] left-[2px] size-3.5 rounded-full transition-transform",
						checked ? "translate-x-4 bg-white" : "bg-placeholder",
					)}
				/>
			</button>
		</div>
	);
}

export function CopyButton({
	value,
	label = "Copy",
	className,
}: {
	value: string;
	label?: string;
	className?: string;
}) {
	const [copied, setCopied] = useState(false);

	async function copy() {
		try {
			await navigator.clipboard.writeText(value);
			setCopied(true);
			window.setTimeout(() => setCopied(false), 1600);
		} catch {
			// clipboard unavailable
		}
	}

	return (
		<button
			type="button"
			onClick={copy}
			className={cn(
				"inline-flex h-7 items-center gap-1.5 rounded-md border border-line px-2 text-[11px] font-medium hover:bg-raised",
				className,
			)}
		>
			{copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
			{copied ? "Copied" : label}
		</button>
	);
}

export function CodeBlock({ code, title }: { code: string; title?: string }) {
	return (
		<div className="overflow-hidden rounded-lg border border-line bg-raised">
			{title && (
				<div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2">
					<span className="text-xs font-medium">{title}</span>
					<CopyButton value={code} />
				</div>
			)}
			<pre className="overflow-x-auto p-4 text-xs leading-6">
				<code className="font-mono">{code}</code>
			</pre>
		</div>
	);
}

export function Monogram({
	name,
	className,
}: {
	name: string;
	className?: string;
}) {
	const initials = name
		.split(/\s+/)
		.map((word) => word[0])
		.slice(0, 2)
		.join("")
		.toUpperCase();
	return (
		<span
			className={cn(
				"inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-raised text-[11px] font-semibold",
				className,
			)}
		>
			{initials}
		</span>
	);
}

export function Kbd({ children }: { children: ReactNode }) {
	return (
		<kbd className="rounded border border-line bg-raised px-1.5 py-0.5 font-sans text-[10px] font-medium">
			{children}
		</kbd>
	);
}

export function EmptyState({
	title,
	description,
	action,
}: {
	title: string;
	description: string;
	action?: ReactNode;
}) {
	return (
		<div className="flex flex-col items-center justify-center rounded-xl border border-line bg-surface px-6 py-14 text-center">
			<span className="grid size-10 place-items-center rounded-lg bg-raised">
				<InboxIcon size={18} />
			</span>
			<p className="mt-4 text-sm font-semibold">{title}</p>
			<p className="mt-1 max-w-sm text-sm leading-relaxed">{description}</p>
			{action && <div className="mt-5">{action}</div>}
		</div>
	);
}

export function AvatarRow({
	name,
	meta,
	className,
}: {
	name: string;
	meta?: string;
	className?: string;
}) {
	return (
		<div className={cn("flex items-center gap-3", className)}>
			<Monogram name={name} />
			<div className="min-w-0">
				<p className="truncate text-sm font-medium">{name}</p>
				{meta && <p className="truncate text-xs">{meta}</p>}
			</div>
		</div>
	);
}
