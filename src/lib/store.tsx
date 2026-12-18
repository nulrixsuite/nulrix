import type { ReactNode } from "react";
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import type { SessionUser } from "../server/session";
import {
	addRelayFn,
	cancelSubscriptionFn,
	createAgentFn,
	createApiKeyFn,
	createIntentFn,
	createInvoiceFn,
	createInvoicePaymentLinkFn,
	createPostFn,
	createRailTransactionFn,
	createReplyFn,
	getWorkspaceSnapshotFn,
	removeRelayFn,
	requestPayoutFn,
	revokeApiKeyFn,
	saveProfileFn,
	saveSettingsFn,
	setAgentScopesFn,
	setAgentStatusFn,
	setIntentStatusFn,
	setInvoiceStatusFn,
	setRailTransactionStatusFn,
	startSubscriptionCheckoutFn,
} from "../server/workspace";
import type {
	Agent,
	AgentStatus,
	ApiKey,
	DeliveryStatus,
	InboxItem,
	Invoice,
	InvoiceStatus,
	Payout,
	PlanDefinition,
	Post,
	Profile,
	RailStatus,
	RailTransaction,
	Relay,
	Scope,
	SecurityPrefs,
	Subscription,
	Wallet,
	WorkspacePrefs,
	WorkspaceSnapshot,
} from "./data";

type Self = {
	name: string;
	email: string;
	npub: string | null;
};

type AppStore = WorkspaceSnapshot & {
	self: Self;
	setInboxStatus: (id: string, status: DeliveryStatus) => Promise<void>;
	addInboxItem: (input: {
		subject: string;
		to: string;
		payload: string;
	}) => Promise<InboxItem>;
	addInvoice: (input: {
		customer: string;
		amount: number;
		memo: string;
	}) => Promise<Invoice>;
	setInvoiceStatus: (id: string, status: InvoiceStatus) => Promise<void>;
	createInvoicePaymentLink: (id: string) => Promise<Invoice>;
	startSubscriptionCheckout: (
		plan: string,
	) => Promise<{ subscription: Subscription; invoice: Invoice }>;
	cancelSubscription: (id: string) => Promise<void>;
	requestPayout: (amount: number, destination: string) => Promise<Payout>;
	addRailTransaction: (input: {
		destination: string;
		amount: number;
		memo?: string;
		reference?: string;
		agentId?: string;
	}) => Promise<RailTransaction>;
	setRailTransactionStatus: (
		id: string,
		status: RailStatus,
		detail?: string,
	) => Promise<RailTransaction>;
	addPost: (content: string) => Promise<void>;
	addReply: (postId: string, content: string) => Promise<void>;
	addAgent: (input: {
		name: string;
		description: string;
		scopes: Scope[];
		npub: string;
	}) => Promise<Agent>;
	setAgentStatus: (id: string, status: AgentStatus) => Promise<void>;
	setAgentScopes: (id: string, scopes: Scope[]) => Promise<void>;
	addApiKey: (input: {
		name: string;
		scopes: Scope[];
	}) => Promise<{ key: ApiKey; raw: string }>;
	revokeApiKey: (id: string) => Promise<void>;
	saveProfile: (input: {
		name: string;
		npub: string;
		bio: string;
	}) => Promise<void>;
	saveSettings: (
		prefs: WorkspacePrefs,
		security: SecurityPrefs,
	) => Promise<void>;
	addRelay: (name: string) => Promise<void>;
	removeRelay: (name: string) => Promise<void>;
};

const AppStoreContext = createContext<AppStore | null>(null);

export function AppStoreProvider({
	user,
	snapshot,
	children,
}: {
	user: SessionUser;
	snapshot: WorkspaceSnapshot;
	children: ReactNode;
}) {
	const [plan, setPlan] = useState<PlanDefinition>(snapshot.plan);
	const [inbox, setInbox] = useState<InboxItem[]>(snapshot.inbox);
	const [invoices, setInvoices] = useState<Invoice[]>(snapshot.invoices);
	const [subscriptions, setSubscriptions] = useState(snapshot.subscriptions);
	const [payouts, setPayouts] = useState<Payout[]>(snapshot.payouts);
	const [railTransactions, setRailTransactions] = useState<RailTransaction[]>(
		snapshot.railTransactions,
	);
	const [posts, setPosts] = useState<Post[]>(snapshot.posts);
	const [agents, setAgents] = useState<Agent[]>(snapshot.agents);
	const [apiKeys, setApiKeys] = useState<ApiKey[]>(snapshot.apiKeys);
	const [appsCount, setAppsCount] = useState(snapshot.appsCount);
	const [profile, setProfile] = useState<Profile>(snapshot.profile);
	const [wallet, setWallet] = useState<Wallet>(snapshot.wallet);
	const [activity, setActivity] = useState(snapshot.activity);
	const refreshing = useRef(false);

	const refresh = useCallback(async () => {
		if (refreshing.current) return;
		refreshing.current = true;
		try {
			const next = await getWorkspaceSnapshotFn();
			setPlan(next.plan);
			setInbox(next.inbox);
			setInvoices(next.invoices);
			setSubscriptions(next.subscriptions);
			setPayouts(next.payouts);
			setRailTransactions(next.railTransactions);
			setPosts(next.posts);
			setAgents(next.agents);
			setApiKeys(next.apiKeys);
			setAppsCount(next.appsCount);
			setProfile(next.profile);
			setWallet(next.wallet);
			setActivity(next.activity);
		} catch {
			// Keep the last good snapshot when a background refresh fails.
		} finally {
			refreshing.current = false;
		}
	}, []);

	useEffect(() => {
		if (typeof window === "undefined" || typeof EventSource === "undefined") {
			return;
		}
		const source = new EventSource("/api/events");
		let timer: number | undefined;
		source.onmessage = () => {
			if (timer !== undefined) return;
			timer = window.setTimeout(() => {
				timer = undefined;
				void refresh();
			}, 400);
		};
		return () => {
			source.close();
			if (timer !== undefined) window.clearTimeout(timer);
		};
	}, [refresh]);

	const setInboxStatus = useCallback(
		async (id: string, status: DeliveryStatus) => {
			await setIntentStatusFn({ data: { id, status } });
			setInbox((prev) =>
				prev.map((item) => (item.id === id ? { ...item, status } : item)),
			);
		},
		[],
	);

	const addInboxItem = useCallback(
		async (input: { subject: string; to: string; payload: string }) => {
			const item = await createIntentFn({ data: input });
			setInbox((prev) => [item, ...prev]);
			return item;
		},
		[],
	);

	const addInvoice = useCallback(
		async (input: { customer: string; amount: number; memo: string }) => {
			const invoice = await createInvoiceFn({ data: input });
			setInvoices((prev) => [invoice, ...prev]);
			return invoice;
		},
		[],
	);

	const setInvoiceStatus = useCallback(
		async (id: string, status: InvoiceStatus) => {
			await setInvoiceStatusFn({ data: { id, status } });
			setInvoices((prev) =>
				prev.map((invoice) =>
					invoice.id === id ? { ...invoice, status } : invoice,
				),
			);
		},
		[],
	);

	const createInvoicePaymentLink = useCallback(async (id: string) => {
		const invoice = await createInvoicePaymentLinkFn({ data: { id } });
		setInvoices((prev) =>
			prev.map((entry) => (entry.id === invoice.id ? invoice : entry)),
		);
		return invoice;
	}, []);

	const startSubscriptionCheckout = useCallback(async (plan: string) => {
		const result = await startSubscriptionCheckoutFn({ data: { plan } });
		setInvoices((prev) => [result.invoice, ...prev]);
		setSubscriptions((prev) => {
			const withoutPending = prev.filter(
				(entry) =>
					entry.id === result.subscription.id || entry.status !== "pending",
			);
			return [...withoutPending, result.subscription];
		});
		return result;
	}, []);

	const cancelSubscription = useCallback(async (id: string) => {
		const subscription = await cancelSubscriptionFn({ data: { id } });
		setSubscriptions((prev) =>
			prev.map((entry) =>
				entry.id === subscription.id ? subscription : entry,
			),
		);
	}, []);

	const requestPayout = useCallback(
		async (amount: number, destination: string) => {
			const payout = await requestPayoutFn({ data: { amount, destination } });
			setPayouts((prev) => [payout, ...prev]);
			return payout;
		},
		[],
	);

	const addRailTransaction = useCallback(
		async (input: {
			destination: string;
			amount: number;
			memo?: string;
			reference?: string;
			agentId?: string;
		}) => {
			const rail = await createRailTransactionFn({ data: input });
			setRailTransactions((prev) => [rail, ...prev]);
			return rail;
		},
		[],
	);

	const setRailTransactionStatus = useCallback(
		async (id: string, status: RailStatus, detail?: string) => {
			const rail = await setRailTransactionStatusFn({
				data: { id, status, detail },
			});
			setRailTransactions((prev) =>
				prev.map((entry) => (entry.id === rail.id ? rail : entry)),
			);
			return rail;
		},
		[],
	);

	const addPost = useCallback(async (content: string) => {
		const post = await createPostFn({ data: { content } });
		setPosts((prev) => [post, ...prev]);
	}, []);

	const addReply = useCallback(async (postId: string, content: string) => {
		const reply = await createReplyFn({ data: { postId, content } });
		setPosts((prev) =>
			prev.map((post) =>
				post.id === postId
					? { ...post, replies: [...post.replies, reply] }
					: post,
			),
		);
	}, []);

	const addAgent = useCallback(
		async (input: {
			name: string;
			description: string;
			scopes: Scope[];
			npub: string;
		}) => {
			const agent = await createAgentFn({ data: input });
			setAgents((prev) => [agent, ...prev]);
			return agent;
		},
		[],
	);

	const setAgentStatus = useCallback(
		async (id: string, status: AgentStatus) => {
			await setAgentStatusFn({ data: { id, status } });
			setAgents((prev) =>
				prev.map((agent) => (agent.id === id ? { ...agent, status } : agent)),
			);
		},
		[],
	);

	const setAgentScopes = useCallback(async (id: string, scopes: Scope[]) => {
		await setAgentScopesFn({ data: { id, scopes } });
		setAgents((prev) =>
			prev.map((agent) => (agent.id === id ? { ...agent, scopes } : agent)),
		);
	}, []);

	const addApiKey = useCallback(
		async (input: { name: string; scopes: Scope[] }) => {
			const result = await createApiKeyFn({ data: input });
			setApiKeys((prev) => [result.key, ...prev]);
			return result;
		},
		[],
	);

	const revokeApiKey = useCallback(async (id: string) => {
		await revokeApiKeyFn({ data: { id } });
		setApiKeys((prev) =>
			prev.map((key) =>
				key.id === id ? { ...key, status: "revoked" as const } : key,
			),
		);
	}, []);

	const saveProfile = useCallback(
		async (input: { name: string; npub: string; bio: string }) => {
			await saveProfileFn({ data: input });
			setProfile((prev) => ({
				...prev,
				name: input.name.trim(),
				npub: input.npub.trim() || null,
				bio: input.bio.trim(),
			}));
		},
		[],
	);

	const saveSettings = useCallback(
		async (prefs: WorkspacePrefs, security: SecurityPrefs) => {
			setProfile((prev) => ({ ...prev, prefs, security }));
			await saveSettingsFn({ data: { prefs, security } });
		},
		[],
	);

	const addRelay = useCallback(async (name: string) => {
		const relays: Relay[] = await addRelayFn({ data: { name } });
		setProfile((prev) => ({ ...prev, relays }));
	}, []);

	const removeRelay = useCallback(async (name: string) => {
		const relays: Relay[] = await removeRelayFn({ data: { name } });
		setProfile((prev) => ({ ...prev, relays }));
	}, []);

	const self = useMemo<Self>(
		() => ({
			name: profile.name,
			email: profile.email || user.email,
			npub: profile.npub,
		}),
		[profile.name, profile.email, profile.npub, user.email],
	);

	const value = useMemo<AppStore>(
		() => ({
			self,
			plan,
			profile,
			wallet,
			inbox,
			invoices,
			subscriptions,
			payouts,
			railTransactions,
			posts,
			agents,
			apiKeys,
			appsCount,
			activity,
			setInboxStatus,
			addInboxItem,
			addInvoice,
			setInvoiceStatus,
			createInvoicePaymentLink,
			startSubscriptionCheckout,
			cancelSubscription,
			requestPayout,
			addRailTransaction,
			setRailTransactionStatus,
			addPost,
			addReply,
			addAgent,
			setAgentStatus,
			setAgentScopes,
			addApiKey,
			revokeApiKey,
			saveProfile,
			saveSettings,
			addRelay,
			removeRelay,
		}),
		[
			self,
			plan,
			profile,
			wallet,
			inbox,
			invoices,
			subscriptions,
			payouts,
			railTransactions,
			posts,
			agents,
			apiKeys,
			appsCount,
			activity,
			setInboxStatus,
			addInboxItem,
			addInvoice,
			setInvoiceStatus,
			createInvoicePaymentLink,
			startSubscriptionCheckout,
			cancelSubscription,
			requestPayout,
			addRailTransaction,
			setRailTransactionStatus,
			addPost,
			addReply,
			addAgent,
			setAgentStatus,
			setAgentScopes,
			addApiKey,
			revokeApiKey,
			saveProfile,
			saveSettings,
			addRelay,
			removeRelay,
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
