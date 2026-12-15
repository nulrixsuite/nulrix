export const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const GENERATORS = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

function polymod(values: number[]): number {
	let chk = 1;
	for (const value of values) {
		const top = chk >>> 25;
		chk = ((chk & 0x1ffffff) << 5) ^ value;
		for (let i = 0; i < 5; i += 1) {
			if ((top >>> i) & 1) chk ^= GENERATORS[i];
		}
	}
	return chk;
}

function hrpExpand(hrp: string): number[] {
	const out: number[] = [];
	for (let i = 0; i < hrp.length; i += 1) out.push(hrp.charCodeAt(i) >>> 5);
	out.push(0);
	for (let i = 0; i < hrp.length; i += 1) out.push(hrp.charCodeAt(i) & 31);
	return out;
}

function convertBits(
	data: Uint8Array | number[],
	from: number,
	to: number,
	pad: boolean,
): number[] | null {
	let acc = 0;
	let bits = 0;
	const out: number[] = [];
	const maxv = (1 << to) - 1;
	for (const value of data) {
		if (value < 0 || value >> from !== 0) return null;
		acc = (acc << from) | value;
		bits += from;
		while (bits >= to) {
			bits -= to;
			out.push((acc >> bits) & maxv);
		}
	}
	if (pad) {
		if (bits > 0) out.push((acc << (to - bits)) & maxv);
	} else if (bits >= from || ((acc << (to - bits)) & maxv) !== 0) {
		return null;
	}
	return out;
}

export function bech32Encode(hrp: string, bytes: Uint8Array): string {
	const data = convertBits(bytes, 8, 5, true);
	if (!data) throw new Error("Could not encode bech32 payload.");
	const checksumInput = [...hrpExpand(hrp), ...data, 0, 0, 0, 0, 0, 0];
	const polymodValue = polymod(checksumInput) ^ 1;
	const checksum: number[] = [];
	for (let i = 0; i < 6; i += 1) {
		checksum.push((polymodValue >>> (5 * (5 - i))) & 31);
	}
	return `${hrp}1${[...data, ...checksum].map((value) => CHARSET[value]).join("")}`;
}

export function bech32Decode(
	value: string,
): { hrp: string; bytes: Uint8Array } | null {
	const trimmed = value.trim();
	if (trimmed.length === 0 || trimmed.length > 200) return null;
	if (trimmed !== trimmed.toLowerCase() && trimmed !== trimmed.toUpperCase()) {
		return null;
	}
	const normalized = trimmed.toLowerCase();
	const separator = normalized.lastIndexOf("1");
	if (separator < 1 || separator + 7 > normalized.length) return null;
	const hrp = normalized.slice(0, separator);
	const data: number[] = [];
	for (const char of normalized.slice(separator + 1)) {
		const index = CHARSET.indexOf(char);
		if (index === -1) return null;
		data.push(index);
	}
	if (polymod([...hrpExpand(hrp), ...data]) !== 1) return null;
	const bytes = convertBits(data.slice(0, -6), 5, 8, false);
	if (!bytes || bytes.length !== 32) return null;
	return { hrp, bytes: Uint8Array.from(bytes) };
}
