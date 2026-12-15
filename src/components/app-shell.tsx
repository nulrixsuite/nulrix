import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import type { ComponentType, ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import { authClient } from "../lib/auth-client";
import type { WorkspaceSnapshot } from "../lib/data";
import { AppStoreProvider, useAppStore } from "../lib/store";
import { useMediaQuery } from "../lib/use-media";
import type { SessionUser } from "../server/session";
import {
	AgentsIcon,
	ArrowRightIcon,
	ChevronDownIcon,
	CloseIcon,
	HomeIcon,
	type IconProps,
	InboxIcon,
	KeyIcon,
	LayersIcon,
	LogoMark,
	MenuIcon,
	MeshIcon,
	SearchIcon,
	SettingsIcon,
	WalletIcon,
} from "./icons";
import type { RailControls } from "./rail";
import { RailHost, RailPanel, RailProvider, useRail } from "./rail";
import { Logo } from "./site-chrome";
import { ThemeToggle } from "./theme-toggle";
import { Badge, cn, Input, Kbd, Monogram } from "./ui";

type NavItem = {
	to:
		| "/app"
		| "/app/inbox"
		| "/app/wallet"
		| "/app/mesh"
		| "/app/agents"
		| "/app/keys"
		| "/app/settings"
		| "/apps";
	label: string;
	icon: ComponentType<IconProps>;
	exact: boolean;
	section: "product" | "platform" | "account";
	badge?: "inbox";
};

const NAV: NavItem[] = [
	{
		to: "/app",
		label: "Overview",
		icon: HomeIcon,
		exact: true,
		section: "product",
	},
	{
		to: "/app/inbox",
		label: "Inbox",
		icon: InboxIcon,
		exact: false,
		section: "product",
		badge: "inbox",
	},
	{
		to: "/app/wallet",
		label: "Wallet",
		icon: WalletIcon,
		exact: false,
		section: "product",
	},
	{
		to: "/app/mesh",
		label: "Mesh",
		icon: MeshIcon,
		exact: false,
		section: "product",
	},
	{
		to: "/app/agents",
		label: "Agents",
		icon: AgentsIcon,
		exact: false,
		section: "platform",
	},
	{
		to: "/app/keys",
		label: "API keys",
		icon: KeyIcon,
		exact: false,
		section: "platform",
	},
	{
		to: "/apps",
		label: "Apps",
		icon: LayersIcon,
		exact: false,
		section: "platform",
	},
	{
		to: "/app/settings",
		label: "Settings",
		icon: SettingsIcon,
		exact: false,
		section: "account",
	},
];

const TITLES: Record<string, string> = {
	"/app": "Overview",
	"/app/inbox": "Inbox",
	"/app/wallet": "Wallet",
	"/app/mesh": "Mesh",
	"/app/agents": "Agents",
	"/app/keys": "API keys",
	"/app/settings": "Settings",
	"/apps": "Apps",
	"/app/upgrade": "Plans",
};

export function AppShell({
	children,
	user,
	snapshot,
}: {
	children: ReactNode;
	user: SessionUser;
	snapshot: WorkspaceSnapshot;
}) {
	return (
		<AppStoreProvider user={user} snapshot={snapshot}>
			<RailProvider>
				<ShellFrame user={user}>{children}</ShellFrame>
			</RailProvider>
		</AppStoreProvider>
	);
}

function ShellFrame({
	children,
	user,
}: {
	children: ReactNode;
	user: SessionUser;
}) {
	const [navOpen, setNavOpen] = useState(false);
	const { topWidth } = useRail();
	const isDesktop = useMediaQuery("(min-width: 768px)");
	const { profile } = useAppStore();
	const identity =
		profile.name === user.name ? user : { ...user, name: profile.name };

	return (
		<div className="min-h-dvh bg-panel text-ink">
			<Topbar user={identity} onOpenNav={() => setNavOpen(true)} />
			<aside className="fixed top-16 bottom-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-panel md:flex">
				<SidebarNav user={identity} />
			</aside>
			{navOpen && (
				<MobileNav user={identity} onClose={() => setNavOpen(false)} />
			)}
			<div
				className="pt-16 md:pl-60"
				style={{ paddingRight: isDesktop ? topWidth : 0 }}
			>
				<div className="@container mx-auto w-full max-w-6xl px-4 py-7 md:px-8">
					{children}
				</div>
			</div>
			<RailHost />
		</div>
	);
}

function Topbar({
	user,
	onOpenNav,
}: {
	user: SessionUser;
	onOpenNav: () => void;
}) {
	const { open } = useRail();
	const pathname = useRouterState({
		select: (state) => state.location.pathname,
	});
	const title = TITLES[pathname] ?? "Nulrix";

	const openSearch = useCallback(() => {
		open("search", 420, (controls) => <SearchPanel controls={controls} />);
	}, [open]);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
				event.preventDefault();
				openSearch();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [openSearch]);

	return (
		<header className="fixed inset-x-0 top-0 z-40 border-b border-line bg-panel">
			<div className="flex h-16 items-center gap-3 px-4 md:px-6">
				<button
					type="button"
					onClick={onOpenNav}
					aria-label="Open navigation"
					className="grid size-9 place-items-center rounded-md hover:bg-raised md:hidden"
				>
					<MenuIcon size={18} />
				</button>
				<div className="hidden items-center gap-2 md:flex">
					<LogoMark size={22} />
					<span className="font-display text-sm font-semibold">Nulrix</span>
					<span>/</span>
					<span className="text-sm font-medium">{title}</span>
				</div>
				<div className="md:hidden">
					<span className="text-sm font-semibold">{title}</span>
				</div>
				<div className="ml-auto flex items-center gap-1.5">
					<button
						type="button"
						onClick={openSearch}
						aria-label="Search"
						className="inline-flex h-8 items-center gap-2 rounded-md border border-line px-2 text-[13px] hover:bg-raised"
					>
						<SearchIcon size={15} />
						<span className="hidden sm:inline">Search</span>
						<span className="hidden items-center gap-1 md:flex">
							<Kbd>⌘</Kbd>
							<Kbd>K</Kbd>
						</span>
					</button>
					<ThemeToggle />
					<Link
						to="/app/settings"
						aria-label="Account settings"
						className="ml-1 hidden md:block"
					>
						<Monogram name={user.name} />
					</Link>
				</div>
			</div>
		</header>
	);
}

function SidebarNav({
	user,
	onNavigate,
}: {
	user: SessionUser;
	onNavigate?: () => void;
}) {
	const { inbox } = useAppStore();
	const navigate = useNavigate();
	const queueCount = inbox.filter(
		(item) => item.status === "received" || item.status === "claimed",
	).length;

	const groups = [
		{ label: "Product", section: "product" as const },
		{ label: "Platform", section: "platform" as const },
	];

	const settings = NAV.find((item) => item.section === "account");

	return (
		<>
			<div className="border-b border-line p-2.5">
				<button
					type="button"
					className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left hover:bg-raised"
				>
					<div className="min-w-0">
						<p className="text-[10px] font-medium tracking-wide uppercase">
							Workspace
						</p>
						<p className="truncate text-[13px] font-medium">
							{user.name} / personal
						</p>
					</div>
					<ChevronDownIcon size={15} />
				</button>
			</div>
			<nav className="flex-1 overflow-y-auto px-2.5 py-3">
				{groups.map((group) => (
					<div key={group.label} className="mb-3">
						<p className="px-2 pb-1.5 text-[10px] font-semibold tracking-[0.12em] uppercase">
							{group.label}
						</p>
						{NAV.filter((item) => item.section === group.section).map(
							(item) => (
								<NavLink
									key={item.to}
									item={item}
									badge={item.badge === "inbox" ? queueCount : undefined}
									onNavigate={onNavigate}
								/>
							),
						)}
					</div>
				))}
				<div>
					<p className="px-2 pb-1.5 text-[10px] font-semibold tracking-[0.12em] uppercase">
						Account
					</p>
					{settings && <NavLink item={settings} onNavigate={onNavigate} />}
				</div>
			</nav>
			<div className="space-y-2 border-t border-line p-2.5">
				<div className="rounded-lg border border-line p-2.5">
					<div className="flex items-center justify-between gap-2">
						<p className="text-xs font-medium">Free plan</p>
						<Badge tone="core">Preview</Badge>
					</div>
					<p className="mt-1 text-xs">No usage recorded yet.</p>
					<Link
						to="/app/upgrade"
						onClick={onNavigate}
						className="mt-2 inline-flex items-center gap-1 text-xs font-medium hover:text-core"
					>
						Compare plans
						<ArrowRightIcon size={12} />
					</Link>
				</div>
				<Link
					to="/app/settings"
					onClick={onNavigate}
					className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-raised"
				>
					<Monogram name={user.name} />
					<div className="min-w-0">
						<p className="truncate text-[13px] font-medium">{user.name}</p>
						<p className="truncate text-[11px]">{user.email}</p>
					</div>
				</Link>
				<button
					type="button"
					onClick={() => {
						void authClient.signOut().then(() => {
							onNavigate?.();
							navigate({ to: "/signin" });
						});
					}}
					className="w-full rounded-md px-2 py-1.5 text-left text-xs font-medium hover:bg-raised"
				>
					Sign out
				</button>
			</div>
		</>
	);
}

function NavLink({
	item,
	badge,
	onNavigate,
}: {
	item: NavItem;
	badge?: number;
	onNavigate?: () => void;
}) {
	const Icon = item.icon;
	return (
		<Link
			to={item.to}
			onClick={onNavigate}
			activeOptions={{ exact: item.exact }}
			activeProps={{ className: "bg-surface" }}
			className="mb-0.5 flex items-center gap-2.5 rounded-md px-2 py-[7px] text-[13px] font-medium hover:bg-raised"
		>
			<Icon size={16} className="shrink-0" />
			<span className="flex-1">{item.label}</span>
			{badge !== undefined && badge > 0 && (
				<span className="text-[11px] tabular-nums">{badge}</span>
			)}
		</Link>
	);
}

function MobileNav({
	user,
	onClose,
}: {
	user: SessionUser;
	onClose: () => void;
}) {
	return (
		<div className="fixed inset-0 z-50 md:hidden">
			<button
				type="button"
				aria-label="Close navigation"
				onClick={onClose}
				className="absolute inset-0 bg-black/60"
			/>
			<div className="relative flex h-dvh w-72 max-w-[85vw] flex-col border-r border-line bg-panel">
				<div className="flex h-16 items-center justify-between border-b border-line px-4">
					<Logo />
					<button
						type="button"
						onClick={onClose}
						aria-label="Close navigation"
						className="grid size-8 place-items-center rounded-md hover:bg-raised"
					>
						<CloseIcon size={16} />
					</button>
				</div>
				<div className="flex min-h-0 flex-1 flex-col">
					<SidebarNav user={user} onNavigate={onClose} />
				</div>
			</div>
		</div>
	);
}

function SearchPanel({ controls }: { controls: RailControls }) {
	const [query, setQuery] = useState("");
	const term = query.trim().toLowerCase();
	const results = NAV.filter((item) => item.label.toLowerCase().includes(term));

	return (
		<RailPanel
			controls={controls}
			title="Search"
			subtitle="Jump to a page in the workspace."
		>
			<Input
				autoFocus
				value={query}
				onChange={(event) => setQuery(event.target.value)}
				placeholder="Search pages…"
				aria-label="Search pages"
			/>
			<div className="mt-4 space-y-1">
				{results.map((item) => {
					const Icon = item.icon;
					return (
						<Link
							key={item.to}
							to={item.to}
							onClick={controls.close}
							className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm font-medium hover:bg-raised"
						>
							<Icon size={16} />
							<span className="flex-1">{item.label}</span>
							<ArrowRightIcon size={14} />
						</Link>
					);
				})}
				{results.length === 0 && (
					<p className="rounded-lg border border-line bg-surface px-3 py-6 text-center text-sm">
						No page matches “{query}”.
					</p>
				)}
			</div>
			<p className={cn("mt-4 text-xs")}>
				Press Esc to close. ⌘K opens search from anywhere.
			</p>
		</RailPanel>
	);
}
