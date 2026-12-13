#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { hashPassword } from "../src/lib/auth/password.ts";

async function main() {
  let password = process.argv[2];

  if (!password) {
    const rl = createInterface({ input, output });
    password = await rl.question("설정할 관리자 비밀번호 (8자 이상): ");
    rl.close();
  }

  if (!password || password.length < 8) {
    console.error("비밀번호는 8자 이상이어야 합니다.");
    process.exit(1);
  }

  const hash = await hashPassword(password);

  const result = spawnSync(
    "npx",
    ["wrangler", "secret", "put", "ADMIN_PASSWORD_HASH"],
    {
      input: hash,
      stdio: ["pipe", "inherit", "inherit"],
      env: {
        ...process.env,
        CLOUDFLARE_ACCOUNT_ID:
          process.env.CLOUDFLARE_ACCOUNT_ID ||
          "c716801860eb1bcca966e54c185b56db",
      },
    },
  );

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }

  console.log("\n✅ ADMIN_PASSWORD_HASH 시크릿이 Cloudflare Workers에 등록되었습니다.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
