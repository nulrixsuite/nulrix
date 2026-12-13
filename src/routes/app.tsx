import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "../components/app-shell";
import { getSessionFn } from "../server/session";
import { getWorkspaceSnapshotFn } from "../server/workspace";

export const Route = createFileRoute("/app")({
	beforeLoad: async ({ location }) => {
		const session = await getSessionFn();
		if (!session) {
			throw redirect({
				to: "/signin",
				search: { redirect: location.href },
			});
		}
		return { user: session.user };
	},
	loader: async () => getWorkspaceSnapshotFn(),
	component: AppLayout,
});

function AppLayout() {
	const { user } = Route.useRouteContext();
	const snapshot = Route.useLoaderData();
	return (
		<AppShell user={user} snapshot={snapshot}>
			<Outlet />
		</AppShell>
	);
}
