import { decodeAbiParameters, parseAbiParameters } from "viem";

export interface DecodedCalldata {
  selector: string;
  signature: string | null;
  functionName: string | null;
  params: DecodedParam[];
  raw: string;
}

export interface DecodedParam {
  name: string;
  type: string;
  value: string;
}

async function lookupOpenchain(selector: string): Promise<string[]> {
  const url = `https://api.openchain.xyz/signature-database/v1/lookup?function=${selector}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    ok: boolean;
    result: { function: Record<string, { name: string }[]> };
  };
  if (!json.ok) return [];
  return (json.result.function[selector] ?? []).map((e) => e.name);
}

async function resolveSignature(selector: string): Promise<string | null> {
  const candidates = await lookupOpenchain(selector).catch(() => []);
  return candidates[0] ?? null;
}

function serializeValue(value: unknown, depth = 0): string {
  if (value === null || value === undefined) return String(value);
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "boolean") return String(value);
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    const items = value.map((v) => serializeValue(v, depth + 1)).join(", ");
    return `[${items}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value)
      .map(([k, v]) => `${k}: ${serializeValue(v, depth + 1)}`)
      .join(", ");
    return `{ ${entries} }`;
  }
  return String(value);
}

function parseFunctionSignature(sig: string): {
  name: string;
  paramTypes: string;
} {
  const parenIdx = sig.indexOf("(");
  return {
    name: sig.slice(0, parenIdx),
    paramTypes: sig.slice(parenIdx + 1, sig.lastIndexOf(")")),
  };
}

export async function decodeCalldata(hex: string): Promise<DecodedCalldata> {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;

  if (clean.length < 8) {
    throw new Error("Input too short — need at least 4 bytes (8 hex chars).");
  }

  const selector = `0x${clean.slice(0, 8)}`;
  const encodedParams = `0x${clean.slice(8)}` as `0x${string}`;
  const raw = `0x${clean}`;

  const signature = await resolveSignature(selector);

  if (!signature) {
    return { selector, signature: null, functionName: null, params: [], raw };
  }

  const { name: functionName, paramTypes } = parseFunctionSignature(signature);

  if (!paramTypes) {
    return { selector, signature, functionName, params: [], raw };
  }

  let params: DecodedParam[] = [];
  try {
    const abiParams = parseAbiParameters(paramTypes);
    const decoded = decodeAbiParameters(abiParams, encodedParams);
    params = abiParams.map((p, i) => ({
      name: p.name ?? `param${i}`,
      type: p.type,
      value: serializeValue(decoded[i]),
    }));
  } catch {
    // Decoding failed — return structural info without param values
  }

  return { selector, signature, functionName, params, raw };
}
