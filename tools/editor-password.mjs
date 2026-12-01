// Make the password line for one volunteer, to paste into EDITOR_ACCOUNTS.
//
//   node tools/editor-password.mjs "Art"
//
// It asks for the password (it isn't shown or saved anywhere), then prints
// what to add. See EDITOR-SETUP.md.
import { createInterface } from "node:readline";
import { hashPassword } from "../netlify/functions/api/auth.mjs";

const name = (process.argv[2] || "").trim();
if (!name) {
  console.error('Usage: node tools/editor-password.mjs "Name"');
  process.exit(1);
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
// Hide what's typed.
rl._writeToOutput = (s) => {
  if (s.includes("Password")) process.stdout.write(s);
};
rl.question(`Password for ${name}: `, (password) => {
  rl.close();
  process.stdout.write("\n");
  if (password.length < 10) {
    console.error("Use at least 10 characters. Anyone who signs in can change the public game.");
    process.exit(1);
  }
  console.log(`\nAdd this inside the { } of EDITOR_ACCOUNTS (commas between people):\n`);
  console.log(`  ${JSON.stringify(name)}: ${JSON.stringify(hashPassword(password))}`);
});
