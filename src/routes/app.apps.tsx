import { APP_CATEGORIES } from "@nulrix/registry";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowUpRightIcon, CloseIcon, PlusIcon } from "../components/icons";
import type { RailControls } from "../components/rail";
import { RailMeta, RailPanel, RailSection, useRail } from "../components/rail";
import {
	Badge,
	Button,
	buttonClass,
	Card,
	CodeBlock,
	CopyButton,
	EmptyState,
	Field,
	Input,
	PageHeader,
	Select,
	Stat,
	Textarea,
} from "../components/ui";
import { formatDayTime } from "../lib/data";
import type { AppView } from "../server/apps";
import {
	createAppFn,
	getAppsPageFn,
	listAppReleasesFn,
	publishAppFn,
	updateAppFn,
} from "../server/apps-fns";

export const Route = createFileRoute("/app/apps")({
	loader: async () => getAppsPageFn(),
	component: WorkspaceAppsPage,
});

type AppRelease = {
	id: string;
	version: string;
	checksum: string;
	changelog: string;
	published_at: string | null;
};

const VISIBILITIES = [
	{ value: "public", label: "Public" },
	{ value: "unlisted", label: "Unlisted" },
	{ value: "private", label: "Private" },
];

function bumpPatch(version: string | null): string {
	if (!version) return "0.1.0";
	const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version);
	if (!match) return "0.1.0";
	return `${match[1]}.${match[2]}.${Number(match[3]) + 1}`;
}

function WorkspaceAppsPage() {
	const data = Route.useLoaderData();
	const { open } = useRail();
	const [ownedApps, setOwnedApps] = useState<AppView[]>(data.ownedApps);
	const [notice, setNotice] = useState<string | null>(null);
	const planLimit = data.plan?.apps ?? 0;

	const published = ownedApps.filter((entry) => entry.status === "published");
	const drafts = ownedApps.length - published.length;

	function updateOwned(app: AppView) {
		setOwnedApps((prev) =>
			prev.some((entry) => entry.id === app.id)
				? prev.map((entry) => (entry.id === app.id ? app : entry))
				: [app, ...prev],
		);
	}

	function openCreate() {
		open("app-create", 560, (controls) => (
			<NewAppPanel
				controls={controls}
				onCreated={(app) => {
					updateOwned(app);
					setNotice(
						`Created draft ${app.slug}. Publish its first release when ready.`,
					);
				}}
			/>
		));
	}

	function openApp(app: AppView) {
		open(`app-detail-${app.id}`, 560, (controls) => (
			<AppPanel app={app} controls={controls} onUpdated={updateOwned} />
		));
	}

	function openPublish(app: AppView) {
		open(`app-publish-${app.id}`, 560, (controls) => (
			<PublishReleasePanel
				app={app}
				controls={controls}
				onPublished={(updated, release) => {
					updateOwned(updated);
					setNotice(
						`Published ${updated.slug}@${release.version}. Checksum ${release.checksum.slice(0, 16)}…`,
					);
				}}
			/>
		));
	}

	return (
		<div>
			<PageHeader
				title="Your apps"
				description="Create drafts, publish immutable releases, and manage visibility under your workspace."
				actions={
					<>
						<Link to="/apps" className={buttonClass("secondary", "sm")}>
							Public registry
							<ArrowUpRightIcon size={14} />
						</Link>
						<Button size="sm" onClick={openCreate}>
							<PlusIcon size={15} />
							New app
						</Button>
					</>
				}
			/>

			{notice && (
				<div className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-2.5">
					<div className="flex items-center gap-2.5 text-sm">
						<span className="size-1.5 rounded-full bg-secure" />
						{notice}
					</div>
					<button
						type="button"
						onClick={() => setNotice(null)}
						aria-label="Dismiss notice"
						className="grid size-6 place-items-center rounded-md hover:bg-raised"
					>
						<CloseIcon size={14} />
					</button>
				</div>
			)}

			<div className="grid gap-3 sm:grid-cols-2 @4xl:grid-cols-4">
				<Stat
					label="Apps"
					value={`${ownedApps.length} / ${planLimit}`}
					hint={`${data.plan?.name ?? "Current"} plan allowance`}
				/>
				<Stat
					label="Published"
					value={published.length}
					hint="Immutable releases"
				/>
				<Stat label="Drafts" value={drafts} hint="Not in the registry yet" />
				<Stat
					label="Public registry"
					value={data.publicApps.length}
					hint="Discoverable right now"
				/>
			</div>

			<div className="mt-6">
				{ownedApps.length === 0 ? (
					<EmptyState
						title="No apps yet"
						description="Create a draft, add its release metadata, and publish it to the registry."
						action={
							<Button size="sm" onClick={openCreate}>
								<PlusIcon size={15} />
								New app
							</Button>
						}
					/>
				) : (
					<div className="grid gap-4 @xl:grid-cols-2">
						{ownedApps.map((app) => (
							<Card key={app.id} className="flex flex-col">
								<button
									type="button"
									onClick={() => openApp(app)}
									className="flex-1 p-5 text-left hover:bg-raised"
								>
									<div className="flex items-start justify-between gap-3">
										<div className="min-w-0">
											<h2 className="truncate text-[15px] font-semibold">
												{app.name}
											</h2>
											<p className="mt-0.5 truncate font-mono text-[11px]">
												{app.slug}
											</p>
										</div>
										<div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
											{app.latest_version && (
												<Badge tone="core">v{app.latest_version}</Badge>
											)}
											<Badge
												tone={app.status === "published" ? "secure" : "neutral"}
											>
												{app.status}
											</Badge>
										</div>
									</div>
									<p className="mt-3 text-sm leading-relaxed">
										{app.description || "No description yet."}
									</p>
									<div className="mt-3 flex flex-wrap items-center gap-1.5">
										<Badge>{app.visibility}</Badge>
										{app.category && <Badge>{app.category}</Badge>}
										{app.tags.slice(0, 3).map((tag) => (
											<Badge key={tag}>{tag}</Badge>
										))}
									</div>
								</button>
								<div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
									<span className="min-w-0 truncate text-xs">
										{app.published_at
											? `Published ${formatDayTime(app.published_at)}`
											: "Unpublished draft"}
									</span>
									<div className="flex shrink-0 items-center gap-1.5">
										<Button
											size="sm"
											variant="ghost"
											onClick={() => openApp(app)}
										>
											Details
										</Button>
										<Button
											size="sm"
											variant="secondary"
											onClick={() => openPublish(app)}
										>
											Publish
										</Button>
									</div>
								</div>
							</Card>
						))}
					</div>
				)}
			</div>
		</div>
	);
}

function NewAppPanel({
	controls,
	onCreated,
}: {
	controls: RailControls;
	onCreated: (app: AppView) => void;
}) {
	const [name, setName] = useState("");
	const [slug, setSlug] = useState("");
	const [description, setDescription] = useState("");
	const [visibility, setVisibility] = useState("public");
	const [category, setCategory] = useState("");
	const [homepageUrl, setHomepageUrl] = useState("");
	const [repositoryUrl, setRepositoryUrl] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!name.trim()) {
			setError("Give the app a name.");
			return;
		}
		setPending(true);
		setError(null);
		try {
			const app = await createAppFn({
				data: {
					name: name.trim(),
					slug: slug.trim() || undefined,
					description: description.trim() || undefined,
					visibility,
					category: category || undefined,
					homepageUrl: homepageUrl.trim() || undefined,
					repositoryUrl: repositoryUrl.trim() || undefined,
				},
			});
			onCreated(app);
			controls.close();
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Could not create the app.",
			);
		} finally {
			setPending(false);
		}
	}

	return (
		<RailPanel
			controls={controls}
			title="New app"
			subtitle="Create a draft under your workspace. Publish a release when it is ready."
		>
			<form onSubmit={submit} className="space-y-4">
				<Field label="Name">
					<Input
						value={name}
						onChange={(event) => setName(event.target.value)}
						placeholder="Weekly Digest"
						maxLength={80}
					/>
				</Field>
				<Field
					label="Slug"
					hint="Optional. Derived from the name if left blank."
				>
					<Input
						value={slug}
						onChange={(event) => setSlug(event.target.value)}
						placeholder="weekly-digest"
						className="font-mono text-xs"
					/>
				</Field>
				<Field label="Description">
					<Textarea
						value={description}
						onChange={(event) => setDescription(event.target.value)}
						placeholder="What does this app do?"
						maxLength={500}
						className="min-h-20"
					/>
				</Field>
				<div className="grid grid-cols-2 gap-3">
					<Field label="Visibility">
						<Select
							value={visibility}
							onChange={(event) => setVisibility(event.target.value)}
						>
							{VISIBILITIES.map((entry) => (
								<option key={entry.value} value={entry.value}>
									{entry.label}
								</option>
							))}
						</Select>
					</Field>
					<Field label="Category">
						<Select
							value={category}
							onChange={(event) => setCategory(event.target.value)}
						>
							<option value="">None</option>
							{APP_CATEGORIES.map((entry) => (
								<option key={entry} value={entry}>
									{entry}
								</option>
							))}
						</Select>
					</Field>
				</div>
				<Field label="Homepage URL (optional)">
					<Input
						value={homepageUrl}
						onChange={(event) => setHomepageUrl(event.target.value)}
						placeholder="https://example.com"
					/>
				</Field>
				<Field label="Repository URL (optional)">
					<Input
						value={repositoryUrl}
						onChange={(event) => setRepositoryUrl(event.target.value)}
						placeholder="https://github.com/you/app"
					/>
				</Field>
				{error && (
					<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
						{error}
					</p>
				)}
				<Button type="submit" className="w-full" disabled={pending}>
					{pending ? "Creating…" : "Create draft"}
				</Button>
			</form>
		</RailPanel>
	);
}

function EditAppPanel({
	app,
	controls,
	onUpdated,
}: {
	app: AppView;
	controls: RailControls;
	onUpdated: (app: AppView) => void;
}) {
	const [name, setName] = useState(app.name);
	const [description, setDescription] = useState(app.description);
	const [visibility, setVisibility] = useState(app.visibility);
	const [category, setCategory] = useState(app.category ?? "");
	const [homepageUrl, setHomepageUrl] = useState(app.homepage_url ?? "");
	const [repositoryUrl, setRepositoryUrl] = useState(app.repository_url ?? "");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!name.trim()) {
			setError("Give the app a name.");
			return;
		}
		setPending(true);
		setError(null);
		try {
			const updated = await updateAppFn({
				data: {
					slug: app.slug,
					name: name.trim(),
					description: description.trim(),
					visibility,
					category,
					homepageUrl: homepageUrl.trim(),
					repositoryUrl: repositoryUrl.trim(),
				},
			});
			onUpdated(updated);
			controls.close();
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Could not update the app.",
			);
		} finally {
			setPending(false);
		}
	}

	return (
		<RailPanel controls={controls} title="Edit app" subtitle={app.slug}>
			<form onSubmit={submit} className="space-y-4">
				<Field label="Name">
					<Input
						value={name}
						onChange={(event) => setName(event.target.value)}
						maxLength={80}
					/>
				</Field>
				<Field label="Description">
					<Textarea
						value={description}
						onChange={(event) => setDescription(event.target.value)}
						maxLength={500}
						className="min-h-20"
					/>
				</Field>
				<div className="grid grid-cols-2 gap-3">
					<Field label="Visibility">
						<Select
							value={visibility}
							onChange={(event) =>
								setVisibility(event.target.value as AppView["visibility"])
							}
						>
							{VISIBILITIES.map((entry) => (
								<option key={entry.value} value={entry.value}>
									{entry.label}
								</option>
							))}
						</Select>
					</Field>
					<Field label="Category">
						<Select
							value={category}
							onChange={(event) => setCategory(event.target.value)}
						>
							<option value="">None</option>
							{APP_CATEGORIES.map((entry) => (
								<option key={entry} value={entry}>
									{entry}
								</option>
							))}
						</Select>
					</Field>
				</div>
				<Field label="Homepage URL">
					<Input
						value={homepageUrl}
						onChange={(event) => setHomepageUrl(event.target.value)}
						placeholder="https://example.com"
					/>
				</Field>
				<Field label="Repository URL">
					<Input
						value={repositoryUrl}
						onChange={(event) => setRepositoryUrl(event.target.value)}
						placeholder="https://github.com/you/app"
					/>
				</Field>
				{error && (
					<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
						{error}
					</p>
				)}
				<Button type="submit" className="w-full" disabled={pending}>
					{pending ? "Saving…" : "Save changes"}
				</Button>
			</form>
		</RailPanel>
	);
}

function PublishReleasePanel({
	app,
	controls,
	onPublished,
}: {
	app: AppView;
	controls: RailControls;
	onPublished: (app: AppView, release: AppRelease) => void;
}) {
	const [version, setVersion] = useState(bumpPatch(app.latest_version));
	const [description, setDescription] = useState(app.description);
	const [changelog, setChangelog] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setPending(true);
		setError(null);
		try {
			const manifest = {
				schemaVersion: 1,
				name: app.name,
				slug: app.slug,
				version: version.trim(),
				description: description.trim(),
				...(app.category ? { category: app.category } : {}),
				...(app.homepage_url ? { homepageUrl: app.homepage_url } : {}),
				...(app.repository_url ? { repositoryUrl: app.repository_url } : {}),
				...(app.tags.length > 0 ? { tags: app.tags } : {}),
			};
			const result = await publishAppFn({
				data: {
					slug: app.slug,
					manifest,
					changelog: changelog.trim() || undefined,
				},
			});
			onPublished(result.app, result.release);
			controls.close();
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Could not publish the release.",
			);
		} finally {
			setPending(false);
		}
	}

	return (
		<RailPanel
			controls={controls}
			title={`Publish ${app.slug}`}
			subtitle={
				app.latest_version
					? `Latest published v${app.latest_version}`
					: "First release — starts at 0.1.0"
			}
		>
			<form onSubmit={submit} className="space-y-4">
				<Field label="Version" hint="Semver: major.minor.patch.">
					<Input
						value={version}
						onChange={(event) => setVersion(event.target.value)}
						placeholder="0.1.0"
						className="font-mono text-xs"
					/>
				</Field>
				<Field label="Release description">
					<Input
						value={description}
						onChange={(event) => setDescription(event.target.value)}
						placeholder="Short public description"
					/>
				</Field>
				<Field label="Changelog (optional)">
					<Textarea
						value={changelog}
						onChange={(event) => setChangelog(event.target.value)}
						placeholder="What changed in this release?"
						className="min-h-20"
						maxLength={2000}
					/>
				</Field>
				{error && (
					<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
						{error}
					</p>
				)}
				<Button type="submit" className="w-full" disabled={pending}>
					{pending ? "Publishing…" : "Publish release"}
				</Button>
				<p className="text-xs leading-relaxed">
					Releases are immutable. The manifest is validated and checksummed
					before it enters the registry.
				</p>
			</form>
		</RailPanel>
	);
}

function AppPanel({
	app,
	controls,
	onUpdated,
}: {
	app: AppView;
	controls: RailControls;
	onUpdated: (app: AppView) => void;
}) {
	const [current, setCurrent] = useState(app);
	const [releases, setReleases] = useState<AppRelease[] | null>(null);
	const [releaseError, setReleaseError] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		setReleases(null);
		setReleaseError(null);
		void listAppReleasesFn({ data: { slug: current.slug } })
			.then((rows) => {
				if (!cancelled) setReleases(rows);
			})
			.catch((failure) => {
				if (!cancelled) {
					setReleases([]);
					setReleaseError(
						failure instanceof Error
							? failure.message
							: "Could not load releases.",
					);
				}
			});
		return () => {
			cancelled = true;
		};
	}, [current.slug]);

	function openEdit() {
		controls.push(`app-edit-${current.id}`, 560, (child) => (
			<EditAppPanel
				app={current}
				controls={child}
				onUpdated={(updated) => {
					setCurrent(updated);
					onUpdated(updated);
				}}
			/>
		));
	}

	function openPublish() {
		controls.push(`app-publish-${current.id}`, 560, (child) => (
			<PublishReleasePanel
				app={current}
				controls={child}
				onPublished={(updated, release) => {
					setCurrent(updated);
					setReleases((prev) => [release, ...(prev ?? [])]);
					onUpdated(updated);
				}}
			/>
		));
	}

	return (
		<RailPanel
			controls={controls}
			title={current.name}
			subtitle={`${current.slug} · ${current.status}`}
			footer={
				<div className="flex flex-wrap items-center justify-between gap-2">
					<CopyButton value={current.slug} label="Copy slug" />
					<div className="flex items-center gap-2">
						<Button size="sm" variant="secondary" onClick={openEdit}>
							Edit details
						</Button>
						<Button size="sm" onClick={openPublish}>
							Publish release
						</Button>
					</div>
				</div>
			}
		>
			<div className="space-y-4">
				<RailSection title="Details">
					<RailMeta
						rows={[
							{
								label: "Status",
								value: (
									<Badge
										tone={current.status === "published" ? "secure" : "neutral"}
									>
										{current.status}
									</Badge>
								),
							},
							{
								label: "Visibility",
								value: <Badge>{current.visibility}</Badge>,
							},
							{
								label: "Latest version",
								value: current.latest_version
									? `v${current.latest_version}`
									: "No release yet",
							},
							{ label: "Category", value: current.category ?? "None" },
							{
								label: "Created",
								value: current.created_at
									? formatDayTime(current.created_at)
									: "Recently",
							},
							{
								label: "Published",
								value: current.published_at
									? formatDayTime(current.published_at)
									: "Not yet",
							},
						]}
					/>
				</RailSection>

				<RailSection title="Description">
					<p className="text-sm leading-relaxed">
						{current.description || "No description yet."}
					</p>
				</RailSection>

				{(current.homepage_url || current.repository_url) && (
					<RailSection title="Links">
						<div className="space-y-2 text-sm">
							{current.homepage_url && (
								<a
									href={current.homepage_url}
									target="_blank"
									rel="noreferrer"
									className="flex items-center justify-between gap-3 font-medium hover:text-core"
								>
									<span className="truncate">{current.homepage_url}</span>
									<ArrowUpRightIcon size={14} className="shrink-0" />
								</a>
							)}
							{current.repository_url && (
								<a
									href={current.repository_url}
									target="_blank"
									rel="noreferrer"
									className="flex items-center justify-between gap-3 font-medium hover:text-core"
								>
									<span className="truncate">{current.repository_url}</span>
									<ArrowUpRightIcon size={14} className="shrink-0" />
								</a>
							)}
						</div>
					</RailSection>
				)}

				{current.manifest && (
					<RailSection title="Latest manifest">
						<CodeBlock code={JSON.stringify(current.manifest, null, 2)} />
					</RailSection>
				)}

				<RailSection
					title={`Releases (${releases?.length ?? 0})`}
					aside={<Badge tone="core">immutable</Badge>}
				>
					{releases === null && <p className="text-xs">Loading releases…</p>}
					{releaseError && (
						<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
							{releaseError}
						</p>
					)}
					{releases && releases.length === 0 && !releaseError && (
						<p className="text-xs leading-relaxed">
							No releases yet. Publish a manifest to make this app discoverable.
						</p>
					)}
					{releases && releases.length > 0 && (
						<div className="divide-y divide-line">
							{releases.map((release) => (
								<div key={release.id} className="py-3 first:pt-0 last:pb-0">
									<div className="flex items-center justify-between gap-2">
										<p className="font-mono text-xs font-semibold">
											v{release.version}
										</p>
										<span className="text-[11px]">
											{release.published_at
												? formatDayTime(release.published_at)
												: "Published"}
										</span>
									</div>
									<p className="mt-1 truncate font-mono text-[11px]">
										{release.checksum}
									</p>
									{release.changelog && (
										<p className="mt-2 text-sm leading-relaxed">
											{release.changelog}
										</p>
									)}
								</div>
							))}
						</div>
					)}
				</RailSection>
			</div>
		</RailPanel>
	);
}
