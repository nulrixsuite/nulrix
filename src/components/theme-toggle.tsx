import { useTheme } from "../lib/use-theme";
import { MoonIcon, SunIcon } from "./icons";
import { cn } from "./ui";

export function ThemeToggle({ className }: { className?: string }) {
	const { resolved, setTheme } = useTheme();
	const next = resolved === "dark" ? "light" : "dark";

	return (
		<button
			type="button"
			onClick={() => setTheme(next)}
			aria-label={`Switch to ${next} theme`}
			title={`Switch to ${next} theme`}
			className={cn(
				"grid size-8 place-items-center rounded-md text-ink hover:bg-raised",
				className,
			)}
		>
			{resolved === "dark" ? <MoonIcon size={16} /> : <SunIcon size={16} />}
		</button>
	);
}
