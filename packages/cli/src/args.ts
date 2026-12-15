export type ParsedArgs = {
	positionals: string[];
	flags: Record<string, string | boolean>;
};

export function parseArgs(argv: string[]): ParsedArgs {
	const positionals: string[] = [];
	const flags: Record<string, string | boolean> = {};
	for (let index = 0; index < argv.length; index += 1) {
		const token = argv[index];
		if (token === "--") {
			positionals.push(...argv.slice(index + 1));
			break;
		}
		if (token === "-h") {
			flags.help = true;
			continue;
		}
		if (token === "-v") {
			flags.version = true;
			continue;
		}
		if (token.startsWith("--")) {
			const body = token.slice(2);
			if (!body) continue;
			const eq = body.indexOf("=");
			if (eq !== -1) {
				flags[body.slice(0, eq)] = body.slice(eq + 1);
				continue;
			}
			const next = argv[index + 1];
			if (next !== undefined && !next.startsWith("-")) {
				flags[body] = next;
				index += 1;
			} else {
				flags[body] = true;
			}
			continue;
		}
		positionals.push(token);
	}
	return { positionals, flags };
}

export function flagString(
	flags: Record<string, string | boolean>,
	...names: string[]
): string | undefined {
	for (const name of names) {
		const value = flags[name];
		if (typeof value === "string" && value.trim()) return value.trim();
	}
	return undefined;
}

export function flagBool(
	flags: Record<string, string | boolean>,
	name: string,
): boolean {
	return flags[name] === true || flags[name] === "true" || flags[name] === "1";
}

export function flagInt(
	flags: Record<string, string | boolean>,
	name: string,
): number | undefined {
	const raw = flagString(flags, name);
	if (raw === undefined) return undefined;
	const value = Number(raw);
	if (!Number.isInteger(value) || value < 0) {
		throw new Error(`--${name} must be a non-negative integer.`);
	}
	return value;
}
