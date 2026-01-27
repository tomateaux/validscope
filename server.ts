import { createHash } from 'node:crypto';


const sentProposals = new Map<string, any>();
const inboxProposals = new Map<string, any>();

const consents: any[] = [];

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

