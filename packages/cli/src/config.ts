import {
	chmodSync,
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export type CliConfig = {
	host: string;
	apiKey: string;
};

export function configPath(): string {
	const base =
		process.env.NULRIX_CONFIG_DIR ?? join(homedir(), ".config", "nulrix");
	return join(base, "config.json");
}

export function loadConfig(): CliConfig | null {
	const path = configPath();
	if (!existsSync(path)) return null;
	try {
		const parsed = JSON.parse(readFileSync(path, "utf8")) as Partial<CliConfig>;
		if (typeof parsed.host !== "string" || typeof parsed.apiKey !== "string") {
			return null;
		}
		return { host: parsed.host, apiKey: parsed.apiKey };
	} catch {
		return null;
	}
}

export function saveConfig(config: CliConfig): void {
	const path = configPath();
	mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
	writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`, {
		encoding: "utf8",
		mode: 0o600,
	});
	try {
		chmodSync(path, 0o600);
	} catch {
		// Best effort on filesystems without POSIX permissions.
	}
}

export function clearConfig(): boolean {
	const path = configPath();
	if (!existsSync(path)) return false;
	rmSync(path, { force: true });
	return true;
}
