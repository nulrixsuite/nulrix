#!/usr/bin/env node
/**
 * Runs a command with secrets injected from the Kylrix vault. The repo stores
 * no secret values: `.env.local` holds only SECRETS_ID, which is resolved via
 * the hosted API by default so local dev servers do not shadow it.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const FETCH_ATTEMPTS = 8;

function readSecretsId(path) {
	try {
		const raw = readFileSync(path, "utf8");
		for (const line of raw.split(/\r?\n/)) {
			const match = /^\s*(?:export\s+)?SECRETS_ID\s*=\s*(.*)$/.exec(line);
			if (!match) continue;
			const value = match[1]
				.trim()
				.replace(/^["']|["']$/g, "")
				.trim();
			if (value) return value;
		}
	} catch {
		// Missing or unreadable files fall through to the next source.
	}
	return "";
}

function resolveSecretsId() {
	const fromProcess = (process.env.SECRETS_ID ?? "").trim();
	if (fromProcess) return fromProcess;
	for (const file of [".env.local", ".env"]) {
		const path = `${repoRoot}${file}`;
		if (existsSync(path)) {
			const value = readSecretsId(path);
			if (value) return value;
		}
	}
	return "";
}

function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

async function resolveSecrets(secretsId, secretsApiUrl) {
	let lastError = "";
	for (let attempt = 1; attempt <= FETCH_ATTEMPTS; attempt += 1) {
		const result = spawnSync(
			"kylrix",
			["--url", secretsApiUrl, "--json", "env", "get", secretsId],
			{ encoding: "utf8" },
		);
		if (result.status === 0) {
			try {
				const parsed = JSON.parse(result.stdout);
				if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
					const entries = Object.entries(parsed).filter(
						([key, value]) =>
							/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) &&
							typeof value === "string",
					);
					if (entries.length > 0) return Object.fromEntries(entries);
				}
				lastError = "Vault returned an empty environment.";
			} catch {
				lastError = "Vault returned invalid environment JSON.";
			}
		} else {
			const stderr = (result.stderr || "").trim().split("\n").at(-1) ?? "";
			lastError = stderr || `kylrix exited with ${result.status ?? "unknown"}`;
		}
		if (attempt < FETCH_ATTEMPTS) {
			await sleep(Math.min(200 * 2 ** (attempt - 1), 2000));
		}
	}
	throw new Error(
		`Could not resolve environment secret "${secretsId}" after ${FETCH_ATTEMPTS} attempts. Verify the secret ID, public link, or run \`kylrix vault unlock\`. ${lastError}`.trim(),
	);
}

const secretsId = resolveSecretsId();
if (!secretsId) {
	console.error(
		"SECRETS_ID is missing. Run `pnpm env:push` (or `kylrix env push --names-only`) and keep SECRETS_ID in .env.local.",
	);
	process.exit(1);
}

const command = process.argv.slice(2);
if (command.length === 0) {
	console.error("Missing command. Usage: node scripts/env-run.mjs <command...>");
	process.exit(1);
}

const secretsApiUrl = (
	process.env.KYLRIX_SECRETS_API_URL || "https://www.kylrix.space"
).replace(/\/+$/, "");

let secrets;
try {
	secrets = await resolveSecrets(secretsId, secretsApiUrl);
} catch (error) {
	console.error(
		error instanceof Error ? error.message : "Could not resolve secrets.",
	);
	process.exit(1);
}

const [bin, ...args] = command;
const childEnv = { ...process.env, ...secrets };
const child = spawn(bin, args, {
	stdio: "inherit",
	env: childEnv,
	shell: process.platform === "win32",
});
child.on("error", (error) => {
	console.error(`Failed to start ${bin}: ${error.message}`);
	process.exit(1);
});
child.on("exit", (code, signal) => {
	for (const key of Object.keys(secrets)) {
		delete secrets[key];
		delete childEnv[key];
	}
	if (signal) process.kill(process.pid, signal);
	process.exit(code ?? 1);
});
