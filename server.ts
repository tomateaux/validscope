import { createHash } from 'node:crypto';
import { z } from 'zod';
import { Entry } from './main.ts';

const textEncoder = new TextEncoder();

const sentProposals = new Map<string, any>();
const inboxProposals = new Map<string, any>();

const consents: any[] = [];

const Proposal = z
    .object({
        entry: Entry,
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

const Consent = z
    .object({
        entry: Entry,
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


function stableStringify(obj: any): string {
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

function generateSHA256(input: string): string {
    return createHash('sha256').update(input).digest('hex');
}

const server = Bun.serve({
    port: 3000,
    routes: {
        '/proposal': {
            POST: async req => {
                const body = await req.json();
                let proposalId = generateSHA256(stableStringify(body));
                inboxProposals.set(proposalId, body);
                return Response.json({ proposalId: proposalId, proposal: body });
            },
        },
        '/consent': {
            POST: async req => {
                const body = await req.json();
                let proposalId = body.proposalId;
                if (!sentProposals.has(proposalId)) {
                    return new Response('Proposal not found', { status: 404 });
                }
                consents.push(body);
                return Response.json({ body });
            },
        },
    },
});

console.log("server.ts loaded");

