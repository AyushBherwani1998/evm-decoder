#!/usr/bin/env node
import { Command } from "commander";
import { decodeCalldata } from "./decoder.js";

const program = new Command();

program
  .name("evm-decoder")
  .description("Decode EVM calldata hex into a human-readable function call")
  .version("1.0.0")
  .argument("<hex>", "Raw calldata hex string (with or without 0x prefix)")
  .option("--json", "Output raw JSON instead of formatted text")
  .action(async (hex: string, opts: { json?: boolean }) => {
    try {
      const result = await decodeCalldata(hex);

      if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
        return;
      }

      console.log("");
      console.log(`Selector:  ${result.selector}`);

      if (!result.signature) {
        console.log("Function:  unknown");
        console.log(
          "\nThe 4-byte selector was not found in any signature database."
        );
        console.log(`Raw calldata: ${result.raw}`);
        return;
      }

      console.log(`Function:  ${result.signature}`);
      console.log("");

      if (result.params.length === 0) {
        console.log("Parameters: (none)");
      } else {
        console.log("Parameters:");
        const maxType = Math.max(...result.params.map((p) => p.type.length));
        const maxName = Math.max(...result.params.map((p) => p.name.length));
        for (const p of result.params) {
          const type = p.type.padEnd(maxType);
          const name = p.name.padEnd(maxName);
          console.log(`  ${type}  ${name}  ${p.value}`);
        }
      }
      console.log("");
    } catch (err) {
      console.error(
        `Error: ${err instanceof Error ? err.message : String(err)}`
      );
      process.exit(1);
    }
  });

program.parse();
