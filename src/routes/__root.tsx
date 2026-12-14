import { TanStackDevtools } from "@tanstack/react-devtools";
import { createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { THEME_BOOTSTRAP } from "../lib/theme";

import appCss from "../styles.css?url";

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1",
			},
			{
				title: "Nulrix — Identity, inbox, and payments for agents",
			},
			{
				name: "description",
				content:
					"Nulrix is a developer platform for sovereign identities, async inboxes, programmable payments, and open coordination for people and their agents.",
			},
			{ name: "theme-color", content: "#161412" },
			{ property: "og:title", content: "Nulrix" },
			{
				property: "og:description",
				content:
					"Identity, inbox, wallet, and mesh for people and their agents. Open keys, portable data, verifiable delivery.",
			},
			{ property: "og:type", content: "website" },
		],
		links: [
			{ rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
			{ rel: "stylesheet", href: appCss },
			{ rel: "preconnect", href: "https://api.fontshare.com" },
			{
				rel: "preconnect",
				href: "https://cdn.fontshare.com",
				crossOrigin: "anonymous",
			},
			{
				rel: "stylesheet",
				href: "https://api.fontshare.com/v2/css?f[]=clash-display@600,700&f[]=satoshi@400,500,700&display=swap",
			},
		],
	}),
	shellComponent: RootDocument,
});

function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en" data-theme="dark" suppressHydrationWarning>
			<head>
				<HeadContent />
				{/* biome-ignore lint/security/noDangerouslySetInnerHtml: static trusted theme bootstrap */}
				<script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
			</head>
			<body>
				{children}
				<TanStackDevtools
					config={{
						position: "bottom-right",
					}}
					plugins={[
						{
							name: "Tanstack Router",
							render: <TanStackRouterDevtoolsPanel />,
						},
					]}
				/>
				<Scripts />
			</body>
		</html>
	);
}
