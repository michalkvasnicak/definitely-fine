import { spawn } from "node:child_process";

type Check = {
  name: string;
  command: string;
  args: string[];
};

type CheckResult = {
  name: string;
  stdout: string;
  stderr: string;
  code: number;
};

const checks: Check[] = [
  {
    name: "eslint",
    command: "pnpm",
    args: ["exec", "eslint", "."],
  },
  {
    name: "depcruise",
    command: "pnpm",
    args: ["run", "lint:deps"],
  },
];

function runCheck({ name, command, args }: Check): Promise<CheckResult> {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk: Buffer | string) => {
      stdout += chunk;
    });

    child.stderr.on("data", (chunk: Buffer | string) => {
      stderr += chunk;
    });

    child.on("close", (code, signal) => {
      resolve({
        name,
        stdout,
        stderr,
        code: signal ? 1 : (code ?? 1),
      });
    });
  });
}

const results = await Promise.all(checks.map(runCheck));

for (const result of results) {
  const status = result.code === 0 ? "passed" : "failed";
  const stdout = result.stdout.trimEnd();
  const stderr = result.stderr.trimEnd();

  if (stdout) {
    process.stdout.write(`\n[${result.name}] ${status} stdout\n${stdout}\n`);
  }

  if (stderr) {
    process.stderr.write(`\n[${result.name}] ${status} stderr\n${stderr}\n`);
  }

  if (!stdout && !stderr) {
    process.stdout.write(`\n[${result.name}] ${status}\n(no output)\n`);
  }
}

const failed = results.find((result) => result.code !== 0);

if (failed) {
  process.exit(failed.code);
}
