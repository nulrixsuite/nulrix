import type { ReactNode } from "react";
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";
import { useMediaQuery } from "../lib/use-media";
import { ChevronLeftIcon, CloseIcon } from "./icons";

export type RailWidth = 420 | 560 | 640;

export type RailControls = {
	back: () => void;
	close: () => void;
	canGoBack: boolean;
	push: (key: string, width: RailWidth, render: RailRender) => void;
};

export type RailRender = (controls: RailControls) => ReactNode;

type RailLayer = {
	key: string;
	width: RailWidth;
	render: RailRender;
};

type RailContextValue = {
	layers: RailLayer[];
	topWidth: number;
	open: (key: string, width: RailWidth, render: RailRender) => void;
	push: (key: string, width: RailWidth, render: RailRender) => void;
	back: () => void;
	close: (key?: string) => void;
	dismiss: () => void;
};

const RailContext = createContext<RailContextValue | null>(null);

export function RailProvider({ children }: { children: ReactNode }) {
	const [layers, setLayers] = useState<RailLayer[]>([]);

	const open = useCallback(
		(key: string, width: RailWidth, render: RailRender) => {
			setLayers([{ key, width, render }]);
		},
		[],
	);

	const push = useCallback(
		(key: string, width: RailWidth, render: RailRender) => {
			setLayers((prev) => [
				...prev.filter((layer) => layer.key !== key),
				{ key, width, render },
			]);
		},
		[],
	);

	const back = useCallback(() => {
		setLayers((prev) => (prev.length > 1 ? prev.slice(0, -1) : []));
	}, []);

	const close = useCallback((key?: string) => {
		setLayers((prev) => {
			if (!key) return prev.slice(0, -1);
			const index = prev.findIndex((layer) => layer.key === key);
			return index === -1 ? prev : prev.slice(0, index);
		});
	}, []);

	const dismiss = useCallback(() => setLayers([]), []);

	useEffect(() => {
		if (layers.length === 0) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setLayers((prev) => prev.slice(0, -1));
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [layers.length]);

	const value = useMemo<RailContextValue>(
		() => ({
			layers,
			topWidth: layers.length > 0 ? layers[layers.length - 1].width : 0,
			open,
			push,
			back,
			close,
			dismiss,
		}),
		[layers, open, push, back, close, dismiss],
	);

	return <RailContext.Provider value={value}>{children}</RailContext.Provider>;
}

export function useRail() {
	const context = useContext(RailContext);
	if (!context) throw new Error("useRail must be used within RailProvider");
	return context;
}

export function RailHost() {
	const { layers, back, close, push } = useRail();
	const isDesktop = useMediaQuery("(min-width: 768px)");

	if (layers.length === 0) return null;

	const top = layers[layers.length - 1];

	const mounted = layers.map((layer, index) => (
		<div
			key={layer.key}
			className="absolute inset-0"
			style={{ display: index === layers.length - 1 ? "block" : "none" }}
		>
			{layer.render({
				back,
				close: () => close(layer.key),
				canGoBack: layers.length > 1,
				push,
			})}
		</div>
	));

	if (!isDesktop) {
		return (
			<div className="fixed inset-0 z-50 bg-panel">
				<div className="relative h-dvh">{mounted}</div>
			</div>
		);
	}

	return (
		<aside
			aria-label="Detail panel"
			className="fixed top-16 right-0 bottom-0 z-30 border-l border-line bg-panel"
			style={{ width: top.width }}
		>
			<div className="relative h-full">{mounted}</div>
		</aside>
	);
}

export function RailPanel({
	title,
	subtitle,
	controls,
	footer,
	children,
}: {
	title: string;
	subtitle?: string;
	controls: RailControls;
	footer?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="flex h-full flex-col">
			<header className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
				<div className="flex min-w-0 items-start gap-2">
					{controls.canGoBack && (
						<button
							type="button"
							onClick={controls.back}
							aria-label="Back"
							className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md text-ink hover:bg-raised"
						>
							<ChevronLeftIcon size={16} />
						</button>
					)}
					<div className="min-w-0">
						<h2 className="truncate text-[15px] font-semibold tracking-tight">
							{title}
						</h2>
						{subtitle && (
							<p className="mt-0.5 text-xs leading-relaxed">{subtitle}</p>
						)}
					</div>
				</div>
				<button
					type="button"
					onClick={controls.close}
					aria-label="Close panel"
					className="grid size-7 shrink-0 place-items-center rounded-md text-ink hover:bg-raised"
				>
					<CloseIcon size={16} />
				</button>
			</header>
			<div className="@container flex-1 overflow-y-auto px-5 py-5">
				{children}
			</div>
			{footer && <div className="border-t border-line px-5 py-4">{footer}</div>}
		</div>
	);
}

export function RailSection({
	title,
	aside,
	children,
}: {
	title: string;
	aside?: ReactNode;
	children: ReactNode;
}) {
	return (
		<section className="rounded-lg border border-line bg-surface p-4">
			<div className="mb-2.5 flex items-center justify-between gap-3">
				<h3 className="text-xs font-semibold">{title}</h3>
				{aside}
			</div>
			{children}
		</section>
	);
}

export function RailMeta({
	rows,
}: {
	rows: Array<{ label: string; value: ReactNode }>;
}) {
	return (
		<dl className="space-y-2.5">
			{rows.map((row) => (
				<div key={row.label} className="flex items-start justify-between gap-4">
					<dt className="text-xs">{row.label}</dt>
					<dd className="max-w-[60%] text-right text-sm">{row.value}</dd>
				</div>
			))}
		</dl>
	);
}
