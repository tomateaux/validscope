import { createHash } from 'node:crypto';
import { z } from 'zod';
import fs from 'node:fs/promises';
import { EntrySchema } from './main.ts';

const stateDir = './.state';

const textEncoder = new TextEncoder();

const ProposalSchema = z
    .object({
        entry: EntrySchema,
        participants: z.array(z.string()).length(2),
        hash: z.string(),
        signatures: z.array(z.object({
            pubkey: z.string(),
            signature: z.string(),
        })).length(1),
    })
    .superRefine(async (val, ctx) => {
        if (val.signatures[0].pubkey !== val.participants[0] && val.signatures[0].pubkey !== val.participants[1]) {
            ctx.addIssue({
                code: 'custom',
                message: 'Signature pubkey must match one of the participants',
                input: val,
            });
            return;
        }

        const payload = {
            entry: val.entry,
            participants: val.participants,
        };
        if (val.hash !== generateSHA256(stableStringify(payload))) {
            ctx.addIssue({
                code: 'custom',
                message: 'Hash mismatch',
                input: val,
            });
            return;
        }
        
        const pubkeyBytes = Uint8Array.from(Buffer.from(val.signatures[0].pubkey, 'base64'));
        const signatureBytes = Uint8Array.from(Buffer.from(val.signatures[0].signature, 'base64'));
        const pubkeyKey = await crypto.subtle.importKey(
            'raw',
            pubkeyBytes,
            {
                name: 'Ed25519',
            },
            false,
            ['verify'],
        );
        const verified = await crypto.subtle.verify(
            {
                name: 'Ed25519',
            },
            pubkeyKey,
            signatureBytes,
            textEncoder.encode(val.hash),
        );
        if (!verified) {
            ctx.addIssue({
                code: 'custom',
                message: 'Invalid signature',
                input: val,
            });
        }
    });
type Proposal = z.infer<typeof ProposalSchema>;

const ConsentSchema = z
    .object({
        entry: EntrySchema,
        participants: z.array(z.string()).length(2),
        hash: z.string(),
        signatures: z.array(z.object({
            pubkey: z.string(),
            signature: z.string(),
        })).length(2),
    })
    .superRefine(async (val, ctx) => {
        const signerSet = new Set(val.signatures.map(s => s.pubkey));
        if (!signerSet.has(val.participants[0]) || !signerSet.has(val.participants[1])) {
            ctx.addIssue({
                code: 'custom',
                message: 'Both participants must sign the consent',
                input: val,
            });
            return;
        }

        const payload = {
            entry: val.entry,
            participants: val.participants,
        };
        if (val.hash !== generateSHA256(stableStringify(payload))) {
            ctx.addIssue({
                code: 'custom',
                message: 'Hash mismatch',
                input: val,
            });
            return;
        }

        for (const sig of val.signatures) {
            const pubkeyBytes = Uint8Array.from(Buffer.from(sig.pubkey, 'base64'));
            const signatureBytes = Uint8Array.from(Buffer.from(sig.signature, 'base64'));
            const pubkeyKey = await crypto.subtle.importKey(
                'raw',
                pubkeyBytes,
                {
                    name: 'Ed25519',
                },
                false,
                ['verify'],
            );
            const verified = await crypto.subtle.verify(
                {
                    name: 'Ed25519',
                },
                pubkeyKey,
                signatureBytes,
                textEncoder.encode(val.hash),
            );
            if (!verified) {
                ctx.addIssue({
                    code: 'custom',
                    message: 'Invalid signature',
                    input: val,
                });
            }
        }
    });
type Consent = z.infer<typeof ConsentSchema>;

export function stableStringify(obj: any): string {
  if (obj === null || typeof obj !== "object") {
    return JSON.stringify(obj);
  }
  if (Array.isArray(obj)) {
    return "[" + obj.map(stableStringify).join(",") + "]";
  }
  const keys = Object.keys(obj).sort();
  return (
    "{" +
    keys.map(k => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") +
    "}"
  );
}

export function generateSHA256(input: string): string {
    return createHash('sha256').update(input).digest('hex');
}

export async function startServer(port: number) {
    const inboxProposalsDir = `${stateDir}/${port}/proposals/inbox`;
    const consentsDir = `${stateDir}/${port}/consents`;
    const server = Bun.serve({
        port: port,
        routes: {
            '/proposal': {
                POST: async req => {
                    const body = await req.json();
                    const parsed = await ProposalSchema.safeParseAsync(body);
                    if (!parsed.success) {
                        return Response.json({ error: parsed.error.issues }, { status: 400 });
                    }

                    await fs.mkdir(inboxProposalsDir, { recursive: true });
                    const filePath = `${inboxProposalsDir}/${parsed.data.hash}.json`;
                    await fs.writeFile(filePath, JSON.stringify(parsed.data, null, 2), 'utf-8');
                    
                    console.log('[proposal received]');
                    console.log(`  from: ${parsed.data.signatures[0].pubkey}`);
                    console.log(`  saved to: ${filePath}`);

                    return Response.json(parsed.data);
                },
            },
            '/consent': {
                POST: async req => {
                    const body = await req.json();
                    const parsed = await ConsentSchema.safeParseAsync(body);
                    if (!parsed.success) {
                        return Response.json({ error: parsed.error.issues }, { status: 400 });
                    }

                    await fs.mkdir(consentsDir, { recursive: true });
                    const filePath = `${consentsDir}/${parsed.data.hash}.json`;
                    await fs.writeFile(filePath, JSON.stringify(parsed.data, null, 2), 'utf-8');

                    console.log('[consent received]');
                    console.log(`  participants: ${parsed.data.participants.join(', ')}`);
                    console.log(`  saved to: ${filePath}`);

                    return Response.json(parsed.data);
                },
            },
        },
    });

    console.log(`server listening on :${port}`);
}

if (import.meta.main) {
    startServer(3000);
}

