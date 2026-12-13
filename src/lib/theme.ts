export type ThemePref = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";

export const THEME_KEY = "nulrix-theme";

export const THEME_BOOTSTRAP = `(function(){try{var p=localStorage.getItem("${THEME_KEY}");if(p!=="dark"&&p!=="light"&&p!=="system")p="system";var t=p==="system"?(window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):p;document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme="dark";}})();`;

export function resolveTheme(pref: ThemePref): ResolvedTheme {
	if (pref === "system") {
		if (typeof window === "undefined") return "dark";
		return window.matchMedia("(prefers-color-scheme: light)").matches
			? "light"
			: "dark";
	}
	return pref;
}

export function readThemePref(): ThemePref {
	try {
		const stored = localStorage.getItem(THEME_KEY);
		return stored === "dark" || stored === "light" || stored === "system"
			? stored
			: "system";
	} catch {
		return "system";
	}
}

export function applyTheme(pref: ThemePref) {
	if (typeof document === "undefined") return;
	document.documentElement.dataset.theme = resolveTheme(pref);
}
