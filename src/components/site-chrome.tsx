import { Link } from "@tanstack/react-router";
import { LogoMark } from "./icons";
import { ThemeToggle } from "./theme-toggle";
import { buttonClass } from "./ui";

export function Logo() {
	return (
		<Link to="/" className="flex items-center gap-2.5 text-ink">
			<LogoMark size={26} />
			<span className="font-display text-[17px] font-semibold tracking-tight">
				Nulrix
			</span>
		</Link>
	);
}

export function SiteHeader() {
	return (
		<header className="sticky top-0 z-40 border-b border-line bg-panel">
			<div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 md:px-6">
				<div className="flex items-center gap-8">
					<Logo />
					<nav className="hidden items-center gap-6 text-sm font-medium md:flex">
						<a href="/#product" className="hover:text-core">
							Product
						</a>
						<a href="/#modules" className="hover:text-core">
							Modules
						</a>
						<a href="/#payments" className="hover:text-core">
							Payments
						</a>
						<a href="/#pricing" className="hover:text-core">
							Pricing
						</a>
						<Link to="/apps" className="hover:text-core">
							Apps
						</Link>
						<Link to="/docs" className="hover:text-core">
							Docs
						</Link>
					</nav>
				</div>
				<div className="flex items-center gap-2">
					<ThemeToggle />
					<Link
						to="/signin"
						className="hidden rounded-md px-2.5 py-1.5 text-[13px] font-medium hover:bg-raised sm:block"
					>
						Sign in
					</Link>
					<Link to="/app" className={buttonClass("primary", "sm")}>
						Open app
					</Link>
				</div>
			</div>
		</header>
	);
}

const footerGroups = [
	{
		label: "Product",
		links: [
			{ label: "Overview", to: "/app" as const },
			{ label: "Inbox", to: "/app/inbox" as const },
			{ label: "Wallet", to: "/app/wallet" as const },
			{ label: "Mesh", to: "/app/mesh" as const },
		],
	},
	{
		label: "Developers",
		links: [
			{ label: "Docs", to: "/docs" as const },
			{ label: "Apps", to: "/apps" as const },
			{ label: "Plans", to: "/app/upgrade" as const },
			{ label: "Agents", to: "/app/agents" as const },
			{ label: "API keys", to: "/app/keys" as const },
		],
	},
];

export function SiteFooter() {
	return (
		<footer className="border-t border-line">
			<div className="mx-auto max-w-6xl px-5 py-12 md:px-6">
				<div className="grid gap-10 md:grid-cols-[1.6fr_1fr_1fr]">
					<div>
						<Logo />
						<p className="mt-4 max-w-sm text-sm leading-relaxed">
							Sovereign identity, async inboxes, programmable payments, and open
							coordination for people and their agents.
						</p>
						<p className="mt-4 text-xs">Open source · AGPL-3.0</p>
					</div>
					{footerGroups.map((group) => (
						<div key={group.label}>
							<p className="text-xs font-medium">{group.label}</p>
							<ul className="mt-4 space-y-2.5">
								{group.links.map((link) => (
									<li key={link.label}>
										<Link
											to={link.to}
											className="text-sm font-medium hover:text-core"
										>
											{link.label}
										</Link>
									</li>
								))}
							</ul>
						</div>
					))}
				</div>
				<div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 text-xs">
					<p>© 2026 Nulrix Suite. Built on open protocols.</p>
					<a
						href="https://github.com/nulrixsuite/nulrix"
						target="_blank"
						rel="noreferrer"
						className="font-medium hover:text-core"
					>
						github.com/nulrixsuite/nulrix
					</a>
				</div>
			</div>
		</footer>
	);
}
