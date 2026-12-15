import { type NostrEvent, type NostrEventTemplate, nowSeconds } from "./events";
import { signIdentityEvent } from "./identity";
import { type NostrFilter, publishNostrEvent, queryNostrEvents } from "./relay";

export type PublishInput = Omit<NostrEventTemplate, "created_at"> & {
	created_at?: number;
};

export class NostrClient {
	constructor(readonly userId: string) {}

	async publish(input: PublishInput): Promise<NostrEvent> {
		const event = await signIdentityEvent(this.userId, {
			...input,
			created_at: input.created_at ?? nowSeconds(),
		});
		return publishNostrEvent(event, this.userId);
	}

	async publishSigned(event: NostrEvent): Promise<NostrEvent> {
		return publishNostrEvent(event, this.userId);
	}

	async query(filter: NostrFilter = {}): Promise<NostrEvent[]> {
		return queryNostrEvents(filter);
	}
}

export function nostrClient(userId: string): NostrClient {
	return new NostrClient(userId);
}
