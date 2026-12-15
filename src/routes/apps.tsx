import { APP_CATEGORIES } from "@nulrix/registry";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
	ArrowRightIcon,
	ArrowUpRightIcon,
	CheckIcon,
	PlusIcon,
} from "../components/icons";
import { SiteFooter, SiteHeader } from "../components/site-chrome";
import {
	Badge,
	Button,
	Card,
	CodeBlock,
	Eyebrow,
	Field,
	Input,
	Select,
	Textarea,
} from "../components/ui";
import type { AppView } from "../server/apps";
import { createAppFn, getAppsPageFn, publishAppFn } from "../server/apps-fns";

export const Route = createFileRoute("/apps")({
	loader: async () => getAppsPageFn(),
	component: AppsPage,
});

const VISIBILITIES = [
	{ value: "public", label: "Public" },
	{ value: "unlisted", label: "Unlisted" },
	{ value: "private", label: "Private" },
];

const CLI_SAMPLE = `nulrix apps create --name "Weekly Digest" --category automation
nulrix apps publish --manifest nulrix.app.json --changelog "First release"`;

function bumpPatch(version: string | null): string {
	if (!version) return "0.1.0";
	const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version);
	if (!match) return "0.1.0";
	return `${match[1]}.${match[2]}.${Number(match[3]) + 1}`;
}

function AppsPage() {
	const data = Route.useLoaderData();
	const [publicApps, setPublicApps] = useState<AppView[]>(data.publicApps);
	const [ownedApps, setOwnedApps] = useState<AppView[]>(data.ownedApps);
	const [query, setQuery] = useState("");
	const [category, setCategory] = useState("");
	const [notice, setNotice] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [creating, setCreating] = useState(false);
	const [createForm, setCreateForm] = useState({
		name: "",
		slug: "",
		description: "",
		visibility: "public",
		category: "",
	});
	const [publishingSlug, setPublishingSlug] = useState<string | null>(null);
	const [publishing, setPublishing] = useState(false);
	const [publishForm, setPublishForm] = useState({
		version: "0.1.0",
		description: "",
		changelog: "",
	});

	const needle = query.trim().toLowerCase();
	const filteredApps = publicApps.filter((entry) => {
		const matchesQuery =
			!needle ||
			[entry.name, entry.slug, entry.description].some((value) =>
				value.toLowerCase().includes(needle),
			);
		const matchesCategory = !category || entry.category === category;
		return matchesQuery && matchesCategory;
	});

	async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setCreating(true);
		setError(null);
		setNotice(null);
		try {
			const app = await createAppFn({
				data: {
					name: createForm.name,
					slug: createForm.slug || undefined,
					description: createForm.description || undefined,
					visibility: createForm.visibility,
					category: createForm.category || undefined,
				},
			});
			setOwnedApps((prev) => [app, ...prev]);
			setCreateForm({
				name: "",
				slug: "",
				description: "",
				visibility: "public",
				category: "",
			});
			setNotice(`Created draft ${app.slug}. Publish its first release below.`);
		} catch (cause) {
			setError(
				cause instanceof Error ? cause.message : "Could not create app.",
			);
		} finally {
			setCreating(false);
		}
	}

	function beginPublish(app: AppView) {
		setPublishingSlug(app.slug);
		setPublishForm({
			version: bumpPatch(app.latest_version ?? null),
			description: app.description,
			changelog: "",
		});
	}

	async function handlePublish(
		event: React.FormEvent<HTMLFormElement>,
		app: AppView,
	) {
		event.preventDefault();
		setPublishing(true);
		setError(null);
		setNotice(null);
		try {
			const manifest = {
				schemaVersion: 1,
				name: app.name,
				slug: app.slug,
				version: publishForm.version.trim(),
				description: publishForm.description.trim(),
				...(app.category ? { category: app.category } : {}),
				...(app.homepage_url ? { homepageUrl: app.homepage_url } : {}),
				...(app.repository_url ? { repositoryUrl: app.repository_url } : {}),
			};
			const result = await publishAppFn({
				data: {
					slug: app.slug,
					manifest,
					changelog: publishForm.changelog.trim() || undefined,
				},
			});
			setOwnedApps((prev) =>
				prev.map((entry) => (entry.id === result.app.id ? result.app : entry)),
			);
			setPublicApps((prev) => {
				const hasApp = prev.some((entry) => entry.id === result.app.id);
				if (
					result.app.visibility !== "public" ||
					result.app.status !== "published"
				) {
					return prev.filter((entry) => entry.id !== result.app.id);
				}
				return hasApp
					? prev.map((entry) =>
							entry.id === result.app.id ? result.app : entry,
						)
					: [result.app, ...prev];
			});
			setNotice(
				`Published ${result.app.slug}@${result.release.version}. Checksum ${result.release.checksum.slice(0, 16)}…`,
			);
			setPublishingSlug(null);
		} catch (cause) {
			setError(
				cause instanceof Error ? cause.message : "Could not publish release.",
			);
		} finally {
			setPublishing(false);
		}
	}

	return (
		<div className="min-h-dvh">
			<SiteHeader />
			<main>
				<section className="border-b border-line">
					<div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-[1.15fr_0.85fr] md:px-6 md:py-20">
						<div>
							<Eyebrow>Registry</Eyebrow>
							<h1 className="mt-3 font-display text-4xl font-semibold tracking-[-0.02em] md:text-5xl">
								Apps, published for people and their agents.
							</h1>
							<p className="mt-4 max-w-xl text-sm leading-relaxed md:text-base">
								Create an app, publish immutable semver releases with a
								permission manifest, and let anyone discover it here or through
								the API and official CLI. Every release is checksummed and
								scoped to the same primitives as the workspace.
							</p>
							<div className="mt-7 flex flex-wrap gap-3">
								{data.signedIn ? (
									<a href="#manage" className="inline-flex">
										<span className="inline-flex h-10 items-center gap-2 rounded-lg bg-core px-4 text-sm font-medium text-white hover:bg-core-deep">
											Manage your apps
											<ArrowRightIcon size={16} />
										</span>
									</a>
								) : (
									<Link
										to="/signin"
										search={{ redirect: "/apps" }}
										className="inline-flex h-10 items-center gap-2 rounded-lg bg-core px-4 text-sm font-medium text-white hover:bg-core-deep"
									>
										Sign in to publish
										<ArrowRightIcon size={16} />
									</Link>
								)}
								<a
									href="#registry"
									className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-panel px-4 text-sm font-medium hover:bg-raised"
								>
									Browse registry
								</a>
							</div>
							<div className="mt-8 grid gap-3 sm:grid-cols-3">
								{[
									"Manifest validation",
									"Immutable releases",
									"Plan-aware app limits",
								].map((point) => (
									<div
										key={point}
										className="flex items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2 text-xs font-medium"
									>
										<CheckIcon size={14} className="shrink-0 text-secure" />
										{point}
									</div>
								))}
							</div>
						</div>
						<div className="self-center">
							<CodeBlock code={CLI_SAMPLE} title="Publish from the CLI" />
						</div>
					</div>
				</section>

				<section id="registry" className="scroll-mt-24 border-b border-line">
					<div className="mx-auto max-w-6xl px-5 py-16 md:px-6 md:py-20">
						<div className="flex flex-wrap items-end justify-between gap-4">
							<div>
								<Eyebrow>Public registry</Eyebrow>
								<h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.02em]">
									Published apps
								</h2>
								<p className="mt-2 max-w-xl text-sm leading-relaxed">
									Only published public apps appear here. Unlisted apps stay
									reachable by slug, and private apps stay with their owner.
								</p>
							</div>
							<Badge>{filteredApps.length} apps</Badge>
						</div>

						<div className="mt-7 grid gap-3 sm:grid-cols-[1fr_200px]">
							<Input
								value={query}
								onChange={(event) => setQuery(event.target.value)}
								placeholder="Search by name, slug, or description"
								aria-label="Search apps"
							/>
							<Select
								value={category}
								onChange={(event) => setCategory(event.target.value)}
								aria-label="Filter by category"
							>
								<option value="">All categories</option>
								{APP_CATEGORIES.map((entry) => (
									<option key={entry} value={entry}>
										{entry}
									</option>
								))}
							</Select>
						</div>

						{filteredApps.length > 0 ? (
							<div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
								{filteredApps.map((entry) => (
									<Card key={entry.id} className="flex flex-col p-5">
										<div className="flex items-start justify-between gap-3">
											<div className="min-w-0">
												<h3 className="truncate text-[15px] font-semibold">
													{entry.name}
												</h3>
												<p className="mt-0.5 truncate font-mono text-[11px]">
													{entry.slug}
												</p>
											</div>
											{entry.latest_version && (
												<Badge tone="core">v{entry.latest_version}</Badge>
											)}
										</div>
										<p className="mt-3 flex-1 text-sm leading-relaxed">
											{entry.description || "No description yet."}
										</p>
										<div className="mt-4 flex flex-wrap gap-1.5">
											{entry.category && <Badge>{entry.category}</Badge>}
											{entry.tags.slice(0, 3).map((tag) => (
												<Badge key={tag}>{tag}</Badge>
											))}
										</div>
										<div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3 text-xs">
											<span className="truncate">
												{entry.is_owner ? "You" : (entry.owner ?? "Unknown")}
											</span>
											<div className="flex items-center gap-3">
												{entry.homepage_url && (
													<a
														href={entry.homepage_url}
														target="_blank"
														rel="noreferrer"
														className="inline-flex items-center gap-1 font-medium hover:text-core"
													>
														Site
														<ArrowUpRightIcon size={12} />
													</a>
												)}
												{entry.repository_url && (
													<a
														href={entry.repository_url}
														target="_blank"
														rel="noreferrer"
														className="inline-flex items-center gap-1 font-medium hover:text-core"
													>
														Repo
														<ArrowUpRightIcon size={12} />
													</a>
												)}
											</div>
										</div>
									</Card>
								))}
							</div>
						) : (
							<Card className="mt-6 p-8 text-center">
								<p className="text-sm">
									No published apps match this view yet. Publish the first one
									from the workspace or CLI.
								</p>
							</Card>
						)}
					</div>
				</section>

				<section id="manage" className="scroll-mt-24 border-b border-line">
					<div className="mx-auto max-w-6xl px-5 py-16 md:px-6 md:py-20">
						<div className="flex flex-wrap items-end justify-between gap-4">
							<div>
								<Eyebrow>For builders and teams</Eyebrow>
								<h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.02em]">
									Create and publish
								</h2>
								<p className="mt-2 max-w-xl text-sm leading-relaxed">
									Apps live under your workspace. Drafts stay private, and each
									publish adds an immutable versioned release to the registry.
								</p>
							</div>
							{data.plan && (
								<Badge tone="core">
									{data.plan.name} · {ownedApps.length}/{data.plan.apps} apps
								</Badge>
							)}
						</div>

						{(notice || error) && (
							<div className="mt-6 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm">
								<span className={error ? "text-danger" : "text-ink"}>
									{error ?? notice}
								</span>
							</div>
						)}

						{data.signedIn ? (
							<div className="mt-6 grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
								<Card className="h-fit p-5">
									<h3 className="text-[15px] font-semibold">New app draft</h3>
									<form className="mt-4 space-y-4" onSubmit={handleCreate}>
										<Field label="Name">
											<Input
												required
												minLength={2}
												maxLength={80}
												value={createForm.name}
												onChange={(event) =>
													setCreateForm((prev) => ({
														...prev,
														name: event.target.value,
													}))
												}
												placeholder="Weekly Digest"
											/>
										</Field>
										<Field
											label="Slug"
											hint="Optional. Derived from the name if left blank."
										>
											<Input
												value={createForm.slug}
												onChange={(event) =>
													setCreateForm((prev) => ({
														...prev,
														slug: event.target.value,
													}))
												}
												placeholder="weekly-digest"
												className="font-mono text-xs"
											/>
										</Field>
										<Field label="Description">
											<Textarea
												value={createForm.description}
												onChange={(event) =>
													setCreateForm((prev) => ({
														...prev,
														description: event.target.value,
													}))
												}
												placeholder="What does this app do?"
												maxLength={500}
											/>
										</Field>
										<div className="grid grid-cols-2 gap-3">
											<Field label="Visibility">
												<Select
													value={createForm.visibility}
													onChange={(event) =>
														setCreateForm((prev) => ({
															...prev,
															visibility: event.target.value,
														}))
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
													value={createForm.category}
													onChange={(event) =>
														setCreateForm((prev) => ({
															...prev,
															category: event.target.value,
														}))
													}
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
										<Button
											type="submit"
											className="w-full"
											disabled={creating}
										>
											<PlusIcon size={15} />
											{creating ? "Creating…" : "Create draft"}
										</Button>
									</form>
								</Card>

								<div className="space-y-4">
									{ownedApps.length === 0 && (
										<Card className="p-8 text-center">
											<p className="text-sm">
												You have no apps yet. Create a draft to start publishing
												releases.
											</p>
										</Card>
									)}
									{ownedApps.map((entry) => (
										<Card key={entry.id} className="p-5">
											<div className="flex flex-wrap items-start justify-between gap-3">
												<div className="min-w-0">
													<div className="flex flex-wrap items-center gap-2">
														<h3 className="text-[15px] font-semibold">
															{entry.name}
														</h3>
														<Badge
															tone={
																entry.status === "published"
																	? "secure"
																	: "neutral"
															}
														>
															{entry.status}
														</Badge>
														<Badge>{entry.visibility}</Badge>
														{entry.latest_version && (
															<Badge tone="core">v{entry.latest_version}</Badge>
														)}
													</div>
													<p className="mt-1 font-mono text-[11px]">
														{entry.slug}
													</p>
													<p className="mt-2 text-sm leading-relaxed">
														{entry.description || "No description yet."}
													</p>
												</div>
												<Button
													variant="secondary"
													size="sm"
													onClick={() => beginPublish(entry)}
													disabled={publishing}
												>
													Publish release
												</Button>
											</div>

											{publishingSlug === entry.slug && (
												<form
													className="mt-4 space-y-3 rounded-lg border border-line bg-raised p-4"
													onSubmit={(event) => handlePublish(event, entry)}
												>
													<div className="grid gap-3 sm:grid-cols-[160px_1fr]">
														<Field label="Version">
															<Input
																required
																value={publishForm.version}
																onChange={(event) =>
																	setPublishForm((prev) => ({
																		...prev,
																		version: event.target.value,
																	}))
																}
																placeholder="1.0.0"
																className="font-mono text-xs"
															/>
														</Field>
														<Field label="Release description">
															<Input
																required
																value={publishForm.description}
																onChange={(event) =>
																	setPublishForm((prev) => ({
																		...prev,
																		description: event.target.value,
																	}))
																}
																placeholder="Short public description"
															/>
														</Field>
													</div>
													<Field label="Changelog (optional)">
														<Textarea
															value={publishForm.changelog}
															onChange={(event) =>
																setPublishForm((prev) => ({
																	...prev,
																	changelog: event.target.value,
																}))
															}
															placeholder="What changed in this release?"
														/>
													</Field>
													<div className="flex items-center justify-end gap-2">
														<Button
															type="button"
															variant="ghost"
															size="sm"
															onClick={() => setPublishingSlug(null)}
														>
															Cancel
														</Button>
														<Button
															type="submit"
															size="sm"
															disabled={publishing}
														>
															{publishing ? "Publishing…" : "Publish release"}
														</Button>
													</div>
												</form>
											)}
										</Card>
									))}
								</div>
							</div>
						) : (
							<Card className="mt-6 p-8 text-center">
								<p className="text-sm leading-relaxed">
									Sign in to create apps under your workspace and publish
									releases to the registry.
								</p>
								<Link
									to="/signin"
									search={{ redirect: "/apps" }}
									className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-core px-4 text-sm font-medium text-white hover:bg-core-deep"
								>
									Sign in to start
									<ArrowRightIcon size={15} />
								</Link>
							</Card>
						)}
					</div>
				</section>
			</main>
			<SiteFooter />
		</div>
	);
}
