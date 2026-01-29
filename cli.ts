import fs from 'node:fs/promises';
import { cac } from 'cac';
import { generateSHA256, stableStringify } from './server.ts';

const textEncoder = new TextEncoder();

const cli = cac('proposal-cli');

cli
    .command('init', 'Initialize ')
    .action(async () => {
        const { publicKey, privateKey } = await crypto.subtle.generateKey(
            {
                name: 'Ed25519',
            },
            true,
            ['sign', 'verify'],
        );

        const publicKeyBytes = new Uint8Array(
            await crypto.subtle.exportKey('raw', publicKey)
        );
        const privateKeyBytes = new Uint8Array(
            await crypto.subtle.exportKey('pkcs8', privateKey)
        );

        const publicKeyBase64 = Buffer.from(publicKeyBytes).toString('base64');
        const privateKeyBase64 = Buffer.from(privateKeyBytes).toString('base64');

        await fs.writeFile('id_ed25519.pub', publicKeyBase64);
        await fs.writeFile('id_ed25519', privateKeyBase64);

        console.log('key generated');
        console.log('public key:', publicKeyBase64);
    });

cli
    .command('proposal-send', 'Send a proposal')
    .option('--entry <path>', 'Path to the entry JSON file')
    .option('--to <pubkey>', 'Recipient public key')
    .option('--host <url>', 'Recipient server URL')
    .action(async (options) => {
        console.log(options);
        if (!options.entry) {
            console.error('Missing required options: --entry');
            process.exit(1);
        }
        if (!options.to) {
            console.error('Missing required options: --to');
            process.exit(1);
        }
        if (!options.host) {
            console.error('Missing required options: --host');
            process.exit(1);
        }

        const myPubkey = (await fs.readFile('id_ed25519.pub', 'utf-8')).trim();
        const myPrivkey = (await fs.readFile('id_ed25519', 'utf-8')).trim();

        const entryText = await fs.readFile(options.entry, 'utf-8');
        const entry = JSON.parse(entryText);

        const payload = {
            entry,
            participants: [myPubkey, options.to],
        };
        const hash = generateSHA256(stableStringify(payload));

        const privateKeyBytes = Uint8Array.from(Buffer.from(myPrivkey, 'base64'));
        const privateKey = await crypto.subtle.importKey(
            'pkcs8',
            privateKeyBytes,
            {
                name: 'Ed25519',
            },
            false,
            ['sign'],
        );

        const signature = await crypto.subtle.sign(
            {
                name: 'Ed25519',
            },
            privateKey,
            textEncoder.encode(hash),
        );
        
        const proposal = {
            ...payload,
            hash,
            signatures: [
                {
                    pubkey: myPubkey,
                    signature: Buffer.from(new Uint8Array(signature)).toString('base64'),
                },
            ],
        };

        const res = await fetch(new URL('/proposal', options.host).toString() , {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(proposal),
        });
        
        if (!res.ok) {
            const errText = await res.text();
            console.error(`Failed to send proposal: ${res.status}\n${errText}`);
            process.exit(1);
        }

        console.log('Proposal sent successfully');
        console.log(await res.json());
    });

cli.help();

cli.parse();

