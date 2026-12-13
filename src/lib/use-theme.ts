import { useCallback, useEffect, useState } from "react";
import {
	applyTheme,
	type ResolvedTheme,
	readThemePref,
	resolveTheme,
	THEME_KEY,
	type ThemePref,
} from "./theme";

export function useTheme() {
	const [pref, setPref] = useState<ThemePref>("system");
	const [resolved, setResolved] = useState<ResolvedTheme>("dark");

	const sync = useCallback(() => {
		const next = readThemePref();
		setPref(next);
		setResolved(resolveTheme(next));
		applyTheme(next);
	}, []);

	useEffect(() => {
		sync();
		const media = window.matchMedia("(prefers-color-scheme: light)");
		const onChange = () => {
			if (readThemePref() === "system") sync();
		};
		media.addEventListener("change", onChange);
		return () => media.removeEventListener("change", onChange);
	}, [sync]);

	const setTheme = useCallback((next: ThemePref) => {
		setPref(next);
		try {
			localStorage.setItem(THEME_KEY, next);
		} catch {
			// storage unavailable — theme still applies for this session
		}
		setResolved(resolveTheme(next));
		applyTheme(next);
	}, []);

	return { pref, resolved, setTheme };
}
