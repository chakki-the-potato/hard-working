#!/usr/bin/env node
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { hashPassword } from "../src/lib/auth/password.ts";

async function main() {
  const argPassword = process.argv[2];
  let password = argPassword;

  if (!password) {
    const rl = createInterface({ input, output });
    password = await rl.question("New admin password: ");
    rl.close();
  }

  if (!password || password.length < 8) {
    console.error("Password must be at least 8 characters long.");
    process.exit(1);
  }

  const hash = await hashPassword(password);
  console.log("\nGenerated ADMIN_PASSWORD_HASH:");
  console.log(hash);
  console.log("\nApply to Cloudflare Workers with:");
  console.log(
    "  printf '%s' '<HASH>' | npx wrangler secret put ADMIN_PASSWORD_HASH",
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
