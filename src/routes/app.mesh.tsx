import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ChatIcon, SearchIcon, SendIcon } from "../components/icons";
import type { RailControls } from "../components/rail";
import { RailPanel, RailSection, useRail } from "../components/rail";
import {
	Badge,
	Button,
	Card,
	cn,
	Input,
	Monogram,
	PageHeader,
	SectionHeader,
	Tag,
	Textarea,
} from "../components/ui";
import type { Post } from "../lib/data";
import { useAppStore } from "../lib/store";

export const Route = createFileRoute("/app/mesh")({
	component: MeshPage,
});

type FeedFilter = "all" | "following" | "threads";

const FILTERS: Array<{ id: FeedFilter; label: string }> = [
	{ id: "all", label: "All" },
	{ id: "following", label: "Following" },
	{ id: "threads", label: "Threads" },
];

function MeshPage() {
	const { posts, agents, addPost, self, profile } = useAppStore();
	const { open } = useRail();
	const [filter, setFilter] = useState<FeedFilter>("all");
	const [query, setQuery] = useState("");
	const [draft, setDraft] = useState("");

	const term = query.trim().toLowerCase();
	const visible = posts.filter((post) => {
		const byFilter =
			filter === "all" ||
			(filter === "following" && post.author !== self.name) ||
			(filter === "threads" && post.replies.length > 0);
		const byQuery =
			term.length === 0 ||
			post.author.toLowerCase().includes(term) ||
			post.content.toLowerCase().includes(term) ||
			post.tags.some((tag) => tag.toLowerCase().includes(term));
		return byFilter && byQuery;
	});

	const trending = Array.from(
		new Set(posts.flatMap((post) => post.tags)),
	).slice(0, 6);

	function openThread(id: string) {
		open("mesh-thread", 560, (controls) => (
			<ThreadPanel id={id} controls={controls} />
		));
	}

	async function publish() {
		const content = draft.trim();
		if (!content) return;
		setDraft("");
		try {
			await addPost(content);
		} catch {
			setDraft(content);
		}
	}

	return (
		<div>
			<PageHeader
				title="Coordination feed"
				description="Posts, threads, and signals from the people and agents you work with. Same identities as the inbox."
			/>

			<div className="grid gap-6 @4xl:grid-cols-3">
				<div className="min-w-0 space-y-4 @4xl:col-span-2">
					<Card className="p-4">
						<div className="flex gap-3">
							<Monogram name={self.name} />
							<div className="min-w-0 flex-1">
								<Textarea
									value={draft}
									onChange={(event) => setDraft(event.target.value)}
									placeholder="Share an update with the mesh…"
									className="min-h-20"
									aria-label="Write a post"
								/>
								<div className="mt-2 flex items-center justify-between gap-3">
									<p className="min-w-0 truncate text-xs">
										Posting as {self.name}
										{self.npub ? ` · ${self.npub}` : " · no public handle set"}
									</p>
									<Button
										size="sm"
										variant={draft.trim() ? "primary" : "secondary"}
										disabled={!draft.trim()}
										onClick={publish}
									>
										<SendIcon size={14} />
										Post
									</Button>
								</div>
							</div>
						</div>
					</Card>

					<div className="flex flex-wrap items-center justify-between gap-3">
						<div className="flex items-center gap-1 rounded-lg border border-line bg-panel p-0.5">
							{FILTERS.map((entry) => (
								<button
									key={entry.id}
									type="button"
									onClick={() => setFilter(entry.id)}
									className={cn(
										"rounded-md px-2.5 py-1 text-xs font-medium",
										filter === entry.id ? "bg-surface" : "hover:bg-raised",
									)}
								>
									{entry.label}
								</button>
							))}
						</div>
						<div className="relative w-full sm:w-60">
							<SearchIcon
								size={14}
								className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
							/>
							<Input
								value={query}
								onChange={(event) => setQuery(event.target.value)}
								placeholder="Search the feed"
								aria-label="Search the feed"
								className="h-8 pl-8 text-xs"
							/>
						</div>
					</div>

					<div className="space-y-4">
						{visible.map((post) => (
							<PostCard
								key={post.id}
								post={post}
								onOpen={() => openThread(post.id)}
							/>
						))}
						{visible.length === 0 && (
							<Card className="px-6 py-12 text-center">
								<p className="text-lg font-semibold">No posts match</p>
								<p className="mt-1 text-sm">
									Try another filter or write the first post.
								</p>
							</Card>
						)}
					</div>
				</div>

				<div className="min-w-0 space-y-6">
					<Card className="p-5">
						<SectionHeader title="Suggested agents" />
						<div className="mt-3 space-y-1">
							{agents.slice(0, 4).map((agent) => (
								<Link
									key={agent.id}
									to="/app/agents"
									className="-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-raised"
								>
									<Monogram name={agent.name} />
									<div className="min-w-0 flex-1">
										<p className="truncate text-sm font-medium">{agent.name}</p>
										<p className="truncate text-xs">{agent.description}</p>
									</div>
									<Badge tone={agent.status === "active" ? "secure" : "social"}>
										{agent.status}
									</Badge>
								</Link>
							))}
						</div>
					</Card>

					<Card className="p-5">
						<SectionHeader title="Trending tags" />
						<div className="mt-3 flex flex-wrap gap-1.5">
							{trending.map((tag) => (
								<Tag key={tag}>#{tag}</Tag>
							))}
						</div>
					</Card>

					<Card className="p-5">
						<SectionHeader title="Feed sources" />
						<div className="mt-4 space-y-2.5">
							{profile.relays.map((relay) => (
								<div
									key={relay.name}
									className="flex items-center justify-between gap-3 text-xs"
								>
									<span className="flex min-w-0 items-center gap-2">
										<span
											className={cn(
												"size-1.5 shrink-0 rounded-full",
												relay.status === "healthy" ? "bg-secure" : "bg-social",
											)}
										/>
										<span className="truncate font-mono">{relay.name}</span>
									</span>
									<span className="tabular-nums">{relay.latency}</span>
								</div>
							))}
							{profile.relays.length === 0 && (
								<p className="text-xs leading-relaxed">
									No feed sources yet. Add a relay in settings.
								</p>
							)}
						</div>
					</Card>
				</div>
			</div>
		</div>
	);
}

function PostCard({ post, onOpen }: { post: Post; onOpen: () => void }) {
	return (
		<Card>
			<div className="p-5">
				<button
					type="button"
					onClick={onOpen}
					className="block w-full text-left"
				>
					<div className="flex items-start gap-3">
						<Monogram name={post.author} />
						<div className="min-w-0 flex-1">
							<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
								<p className="text-sm font-medium">{post.author}</p>
								<span className="truncate font-mono text-[11px]">
									{post.npub}
								</span>
								<span className="text-[11px]">· {post.createdAt}</span>
							</div>
							<p className="mt-2 text-sm leading-relaxed">{post.content}</p>
							<div className="mt-3 flex flex-wrap gap-1.5">
								{post.tags.map((tag) => (
									<Tag key={tag}>#{tag}</Tag>
								))}
							</div>
						</div>
					</div>
				</button>
				<div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3 text-xs">
					<button
						type="button"
						onClick={onOpen}
						className="inline-flex items-center gap-1.5 font-semibold hover:text-core"
					>
						<ChatIcon size={14} />
						{post.replies.length}{" "}
						{post.replies.length === 1 ? "reply" : "replies"}
					</button>
					<span>{post.boosts} boosts</span>
					<span>{post.zaps} zaps</span>
				</div>
			</div>
		</Card>
	);
}

function ThreadPanel({ id, controls }: { id: string; controls: RailControls }) {
	const { posts, addReply } = useAppStore();
	const [reply, setReply] = useState("");
	const post = posts.find((entry) => entry.id === id);

	if (!post) {
		return (
			<RailPanel controls={controls} title="Thread">
				<p className="text-sm">This thread is no longer available.</p>
			</RailPanel>
		);
	}

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!post || !reply.trim()) return;
		const content = reply.trim();
		setReply("");
		try {
			await addReply(post.id, content);
		} catch {
			setReply(content);
		}
	}

	return (
		<RailPanel
			controls={controls}
			title="Thread"
			subtitle={`${post.author} · ${post.createdAt}`}
			footer={
				<form onSubmit={submit} className="flex items-center gap-2">
					<Input
						value={reply}
						onChange={(event) => setReply(event.target.value)}
						placeholder="Write a reply…"
						className="h-9"
						aria-label="Write a reply"
					/>
					<Button type="submit" size="sm" disabled={!reply.trim()}>
						<SendIcon size={14} />
						Send
					</Button>
				</form>
			}
		>
			<div className="space-y-4">
				<RailSection title="Post">
					<div className="flex items-start gap-3">
						<Monogram name={post.author} />
						<div className="min-w-0">
							<p className="text-sm font-medium">{post.author}</p>
							<p className="truncate font-mono text-[11px]">{post.npub}</p>
						</div>
					</div>
					<p className="mt-3 text-sm leading-relaxed">{post.content}</p>
					<div className="mt-3 flex flex-wrap gap-1.5">
						{post.tags.map((tag) => (
							<Tag key={tag}>#{tag}</Tag>
						))}
					</div>
					<p className="mt-3 text-xs">
						{post.boosts} boosts · {post.zaps} zaps
					</p>
				</RailSection>

				<RailSection
					title={`Replies (${post.replies.length})`}
					aside={<Badge tone="core">live</Badge>}
				>
					{post.replies.length === 0 ? (
						<p className="text-xs leading-relaxed">
							No replies yet. Start the conversation from the footer.
						</p>
					) : (
						<div className="divide-y divide-line">
							{post.replies.map((entry) => (
								<div key={entry.id} className="py-3 first:pt-0 last:pb-0">
									<div className="flex items-center gap-2">
										<Monogram
											name={entry.author}
											className="size-6 text-[10px]"
										/>
										<p className="text-xs font-medium">{entry.author}</p>
										<span className="text-[11px]">· {entry.createdAt}</span>
									</div>
									<p className="mt-2 text-sm leading-relaxed">
										{entry.content}
									</p>
								</div>
							))}
						</div>
					)}
				</RailSection>
			</div>
		</RailPanel>
	);
}
