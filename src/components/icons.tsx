import type { SVGProps } from "react";

export type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function iconProps(size: number, props: SVGProps<SVGSVGElement>) {
	return {
		width: size,
		height: size,
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: 1.75,
		strokeLinecap: "round" as const,
		strokeLinejoin: "round" as const,
		"aria-hidden": true,
		...props,
	};
}

export function LogoMark({ size = 28, ...props }: IconProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 32 32"
			fill="none"
			aria-hidden
			{...props}
		>
			<rect
				x="2"
				y="2"
				width="18"
				height="18"
				rx="4"
				stroke="currentColor"
				strokeWidth="1.75"
			/>
			<rect
				x="12"
				y="12"
				width="18"
				height="18"
				rx="4"
				fill="#161412"
				stroke="#6366F1"
				strokeWidth="1.75"
			/>
		</svg>
	);
}

export function HomeIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="M3 10.5 12 3l9 7.5" />
			<path d="M5.5 9.5V21h13V9.5" />
			<path d="M10 21v-6h4v6" />
		</svg>
	);
}

export function InboxIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="M4 4h16l2 9v7H2v-7l2-9Z" />
			<path d="M2 13h5l2 3h6l2-3h5" />
		</svg>
	);
}

export function WalletIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<rect x="2.5" y="6" width="19" height="13" rx="2.5" />
			<path d="M2.5 10h19" />
			<circle cx="17" cy="14.5" r="1" fill="currentColor" stroke="none" />
		</svg>
	);
}

export function MeshIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<circle cx="12" cy="5" r="2.5" />
			<circle cx="5" cy="18" r="2.5" />
			<circle cx="19" cy="18" r="2.5" />
			<path d="M10.5 7.2 6.4 15.6M13.5 7.2l4.1 8.4M7.5 18h9" />
		</svg>
	);
}

export function AgentsIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<rect x="4" y="7" width="16" height="12" rx="3" />
			<path d="M12 3v4" />
			<path d="M9 13h.01M15 13h.01" />
			<path d="M9.5 16.5h5" />
		</svg>
	);
}

export function KeyIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<circle cx="8.5" cy="8.5" r="4" />
			<path d="m11.5 11.5 8 8" />
			<path d="m17 17-2 2M19.5 14.5 17 17" />
		</svg>
	);
}

export function SettingsIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="M4 6h8M16 6h4M4 12h3M11 12h9M4 18h10M18 18h2" />
			<circle cx="14" cy="6" r="2" />
			<circle cx="9" cy="12" r="2" />
			<circle cx="16" cy="18" r="2" />
		</svg>
	);
}

export function SearchIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<circle cx="11" cy="11" r="7" />
			<path d="m20 20-3.5-3.5" />
		</svg>
	);
}

export function CloseIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="m6 6 12 12M18 6 6 18" />
		</svg>
	);
}

export function ChevronLeftIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="m15 5-7 7 7 7" />
		</svg>
	);
}

export function ChevronRightIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="m9 5 7 7-7 7" />
		</svg>
	);
}

export function ChevronDownIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="m5 9 7 7 7-7" />
		</svg>
	);
}

export function PlusIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="M12 5v14M5 12h14" />
		</svg>
	);
}

export function ArrowRightIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="M4 12h16M14 6l6 6-6 6" />
		</svg>
	);
}

export function ArrowUpRightIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="M7 17 17 7M8 7h9v9" />
		</svg>
	);
}

export function CopyIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<rect x="8" y="8" width="12" height="12" rx="2" />
			<path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
		</svg>
	);
}

export function CheckIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="m4 12 5 5L20 6" />
		</svg>
	);
}

export function SunIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<circle cx="12" cy="12" r="4" />
			<path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
		</svg>
	);
}

export function MoonIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="M20 13.5A8 8 0 0 1 10.5 4 8.5 8.5 0 1 0 20 13.5Z" />
		</svg>
	);
}

export function MenuIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="M4 7h16M4 12h16M4 17h16" />
		</svg>
	);
}

export function ShieldIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="M12 3l8 3v6c0 5-3.4 7.6-8 9-4.6-1.4-8-4-8-9V6l8-3Z" />
			<path d="m8.5 12 2.5 2.5 4.5-5" />
		</svg>
	);
}

export function BoltIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" />
		</svg>
	);
}

export function ChatIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="M21 12a8 8 0 0 1-8 8H4l2-3.2A8 8 0 1 1 21 12Z" />
		</svg>
	);
}

export function LayersIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="m12 3 9 5-9 5-9-5 9-5Z" />
			<path d="m3 13 9 5 9-5" />
		</svg>
	);
}

export function SendIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<path d="m22 2-7 20-4-9-9-4 20-7Z" />
			<path d="M22 2 11 13" />
		</svg>
	);
}

export function ClockIcon({ size = 18, ...props }: IconProps) {
	return (
		<svg {...iconProps(size, props)}>
			<circle cx="12" cy="12" r="9" />
			<path d="M12 7v5l3 2" />
		</svg>
	);
}
