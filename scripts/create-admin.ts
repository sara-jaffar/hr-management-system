import "dotenv/config";

import argon2 from "argon2";
import { createInterface } from "node:readline";
import { stdin, stdout } from "node:process";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Role, UserStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

const adminInputSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required.").max(100),
    email: z.string().trim().email("Enter a valid email address.").max(320),
    password: z.string().min(12, "Password must be at least 12 characters."),
    confirmation: z.string(),
  })
  .refine((input) => input.password === input.confirmation, {
    message: "Passwords do not match.",
    path: ["confirmation"],
  });

type AdminInput = z.infer<typeof adminInputSchema>;

function ask(question: string): Promise<string> {
  const readline = createInterface({ input: stdin, output: stdout });

  return new Promise((resolve) => {
    readline.question(question, (answer) => {
      readline.close();
      resolve(answer.trim());
    });
  });
}

function askHidden(question: string): Promise<string> {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error("Password input requires an interactive terminal.");
  }

  return new Promise((resolve) => {
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();

    let answer = "";
    const onData = (chunk: Buffer) => {
      const character = chunk.toString("utf8");

      if (character === "\u0003") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.off("data", onData);
        stdout.write("\n");
        process.exitCode = 130;
        resolve("");
        return;
      }

      if (character === "\r" || character === "\n") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.off("data", onData);
        stdout.write("\n");
        resolve(answer);
        return;
      }

      if (character === "\u007f") {
        answer = answer.slice(0, -1);
        return;
      }

      if (character >= " ") {
        answer += character;
      }
    };

    stdin.on("data", onData);
  });
}

async function collectAdminInput(): Promise<AdminInput> {
  const input = adminInputSchema.safeParse({
    name: await ask("Full name: "),
    email: (await ask("Work email: ")).toLowerCase(),
    password: await askHidden("Password (hidden): "),
    confirmation: await askHidden("Confirm password (hidden): "),
  });

  if (!input.success) {
    const messages = input.error.issues.map((issue) => issue.message).join(" ");
    throw new Error(`Invalid administrator details: ${messages}`);
  }

  return input.data;
}

async function main(): Promise<void> {
  const existingSuperAdmin = await prisma.user.findFirst({
    where: { role: Role.SUPER_ADMIN },
    select: { id: true },
  });

  if (existingSuperAdmin) {
    throw new Error("A SUPER_ADMIN already exists. No administrator was created.");
  }

  const input = await collectAdminInput();
  const now = new Date();
  const userId = randomUUID();
  const passwordHash = await argon2.hash(input.password);

  await prisma.$transaction([
    prisma.user.create({
      data: {
        id: userId,
        name: input.name,
        email: input.email,
        emailVerified: true,
        role: Role.SUPER_ADMIN,
        status: UserStatus.ACTIVE,
        createdAt: now,
        updatedAt: now,
      },
    }),
    prisma.account.create({
      data: {
        id: randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      },
    }),
  ]);

  console.log(`Created SUPER_ADMIN account for ${input.email}.`);
}

async function run(): Promise<void> {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Unable to create administrator.");
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

void run();
