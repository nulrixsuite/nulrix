import type { ReactNode } from "react";
import {
	createContext,
	useCallback,
	useContext,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	AGENTS,
	type Agent,
	type AgentStatus,
	API_KEYS,
	type ApiKey,
	type DeliveryStatus,
	INBOX_ITEMS,
	INVOICES,
	type InboxItem,
	type Invoice,
	type InvoiceStatus,
	POSTS,
	type Post,
	type Scope,
	SELF,
} from "./data";

function leaseFor(status: DeliveryStatus) {
	switch (status) {
		case "received":
			return "claimable";
		case "claimed":
			return "expires in 10m";
		case "running":
			return "expires in 5m";
		case "acked":
			return "settled";
		case "failed":
			return "retry available";
	}
}

function slug(name: string) {
	const value = name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "")
		.slice(0, 6);
	return value || "agent";
}

type AppStore = {
	inbox: InboxItem[];
	invoices: Invoice[];
	posts: Post[];
	agents: Agent[];
	apiKeys: ApiKey[];
	setInboxStatus: (id: string, status: DeliveryStatus) => void;
	addInboxItem: (input: {
		subject: string;
		to: string;
		payload: string;
	}) => InboxItem;
	addInvoice: (input: {
		customer: string;
		amount: number;
		memo: string;
	}) => Invoice;
	setInvoiceStatus: (id: string, status: InvoiceStatus) => void;
	addPost: (content: string) => void;
	addReply: (postId: string, content: string) => void;
	addAgent: (input: {
		name: string;
		description: string;
		scopes: Scope[];
	}) => Agent;
	setAgentStatus: (id: string, status: AgentStatus) => void;
	setAgentScopes: (id: string, scopes: Scope[]) => void;
	addApiKey: (input: {
		name: string;
		scopes: Scope[];
		rawKey: string;
	}) => ApiKey;
	revokeApiKey: (id: string) => void;
};

const AppStoreContext = createContext<AppStore | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
	const [inbox, setInbox] = useState<InboxItem[]>(INBOX_ITEMS);
	const [invoices, setInvoices] = useState<Invoice[]>(INVOICES);
	const [posts, setPosts] = useState<Post[]>(POSTS);
	const [agents, setAgents] = useState<Agent[]>(AGENTS);
	const [apiKeys, setApiKeys] = useState<ApiKey[]>(API_KEYS);
	const seq = useRef(2100);

	const setInboxStatus = useCallback((id: string, status: DeliveryStatus) => {
		setInbox((prev) =>
			prev.map((item) =>
				item.id === id ? { ...item, status, lease: leaseFor(status) } : item,
			),
		);
	}, []);

	const addInboxItem = useCallback(
		(input: { subject: string; to: string; payload: string }) => {
			const id = `intent-${seq.current++}`;
			const payload = input.payload.trim();
			const item: InboxItem = {
				id,
				subject: input.subject.trim() || "Console test intent",
				from: "You",
				to: input.to.trim() || "npub1nulrix7k2m4q8w3…desk",
				preview:
					payload.slice(0, 96) || "A new intent queued from the console.",
				kind: "kind:1059",
				size: `${Math.max(1, payload.length)} B`,
				receivedAt: "just now",
				status: "received",
				lease: "claimable",
				payload:
					payload ||
					'{\n  "protocol_version": "tmp/1.2",\n  "intent": "console.test"\n}',
			};
			setInbox((prev) => [item, ...prev]);
			return item;
		},
		[],
	);

	const addInvoice = useCallback(
		(input: { customer: string; amount: number; memo: string }) => {
			const id = `NRX-${seq.current++}`;
			const invoice: Invoice = {
				id,
				customer: input.customer.trim() || "unnamed.customer",
				amount: input.amount,
				currency: "USD",
				status: "waiting",
				createdAt: "Just now",
				method: "USDC · Base",
				memo: input.memo.trim() || "Console invoice",
			};
			setInvoices((prev) => [invoice, ...prev]);
			return invoice;
		},
		[],
	);

	const setInvoiceStatus = useCallback((id: string, status: InvoiceStatus) => {
		setInvoices((prev) =>
			prev.map((invoice) =>
				invoice.id === id ? { ...invoice, status } : invoice,
			),
		);
	}, []);

	const addPost = useCallback((content: string) => {
		const post: Post = {
			id: `post-${seq.current++}`,
			author: SELF.name,
			npub: SELF.npub,
			content: content.trim(),
			tags: ["note"],
			createdAt: "just now",
			boosts: 0,
			zaps: 0,
			replies: [],
		};
		setPosts((prev) => [post, ...prev]);
	}, []);

	const addReply = useCallback((postId: string, content: string) => {
		setPosts((prev) =>
			prev.map((post) =>
				post.id === postId
					? {
							...post,
							replies: [
								...post.replies,
								{
									id: `reply-${seq.current++}`,
									author: SELF.name,
									npub: SELF.npub,
									content: content.trim(),
									createdAt: "just now",
								},
							],
						}
					: post,
			),
		);
	}, []);

	const addAgent = useCallback(
		(input: { name: string; description: string; scopes: Scope[] }) => {
			const id = `agent-${seq.current++}`;
			const agent: Agent = {
				id,
				name: input.name.trim(),
				npub: `npub1${slug(input.name)}7k…${String(seq.current).slice(-3)}`,
				description:
					input.description.trim() ||
					"A new agent connected to this workspace.",
				status: "active",
				scopes: input.scopes,
				lastSeen: "just now",
			};
			setAgents((prev) => [agent, ...prev]);
			return agent;
		},
		[],
	);

	const setAgentStatus = useCallback((id: string, status: AgentStatus) => {
		setAgents((prev) =>
			prev.map((agent) => (agent.id === id ? { ...agent, status } : agent)),
		);
	}, []);

	const setAgentScopes = useCallback((id: string, scopes: Scope[]) => {
		setAgents((prev) =>
			prev.map((agent) => (agent.id === id ? { ...agent, scopes } : agent)),
		);
	}, []);

	const addApiKey = useCallback(
		(input: { name: string; scopes: Scope[]; rawKey: string }) => {
			const id = `key-${seq.current++}`;
			const key: ApiKey = {
				id,
				name: input.name.trim(),
				preview: `${input.rawKey.slice(0, 13)}…${input.rawKey.slice(-4)}`,
				scopes: input.scopes,
				createdAt: "Just now",
				lastUsed: "Never",
				status: "active",
			};
			setApiKeys((prev) => [key, ...prev]);
			return key;
		},
		[],
	);

	const revokeApiKey = useCallback((id: string) => {
		setApiKeys((prev) =>
			prev.map((key) =>
				key.id === id ? { ...key, status: "revoked" as const } : key,
			),
		);
	}, []);

	const value = useMemo<AppStore>(
		() => ({
			inbox,
			invoices,
			posts,
			agents,
			apiKeys,
			setInboxStatus,
			addInboxItem,
			addInvoice,
			setInvoiceStatus,
			addPost,
			addReply,
			addAgent,
			setAgentStatus,
			setAgentScopes,
			addApiKey,
			revokeApiKey,
		}),
		[
			inbox,
			invoices,
			posts,
			agents,
			apiKeys,
			setInboxStatus,
			addInboxItem,
			addInvoice,
			setInvoiceStatus,
			addPost,
			addReply,
			addAgent,
			setAgentStatus,
			setAgentScopes,
			addApiKey,
			revokeApiKey,
		],
	);

	return (
		<AppStoreContext.Provider value={value}>
			{children}
		</AppStoreContext.Provider>
	);
}

export function useAppStore() {
	const context = useContext(AppStoreContext);
	if (!context) {
		throw new Error("useAppStore must be used within AppStoreProvider");
	}
	return context;
}
