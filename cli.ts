import fs from 'node:fs/promises';
import { Command } from 'commander';
import { generateSHA256, stableStringify, startServer } from './server.ts';
import { valid } from './main.ts';

const stateDir = './.state';

const textEncoder = new TextEncoder();

const program = new Command();

program
    .name('validscope')
    .version('0.1.0');

program
    .command('init')
    .description('initialize')
    .option('--port <number>', 'port number', '3000')
    .action(async (options) => {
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

        const dirPath = `${stateDir}/${options.port}`;
        await fs.mkdir(dirPath, { recursive: true });
        const publicKeyPath = `${dirPath}/id_ed25519.pub`;
        const privateKeyPath = `${dirPath}/id_ed25519`;
        await fs.writeFile(publicKeyPath, publicKeyBase64);
        await fs.writeFile(privateKeyPath, privateKeyBase64);

        console.log('key generated');
        console.log('public key:', publicKeyBase64);
    });

const proposalCmd = program.command('proposal').description('proposal operations');

proposalCmd
    .command('send')
    .description('send a proposal')
    .requiredOption('--entry <path>', 'path to the entry JSON file')
    .requiredOption('--to <pubkey>', 'recipient public key')
    .requiredOption('--host <url>', 'recipient server url')
    .option('--port <number>', 'port number', '3000')
    .action(async (options) => {
        const dirPath = `${stateDir}/${options.port}`;
        await fs.mkdir(dirPath, { recursive: true });
        const publicKeyPath = `${dirPath}/id_ed25519.pub`;
        const privateKeyPath = `${dirPath}/id_ed25519`;
        const myPubkey = (await fs.readFile(publicKeyPath, 'utf-8')).trim();
        const myPrivkey = (await fs.readFile(privateKeyPath, 'utf-8')).trim();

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

        console.log('[proposal sent]');

        const sentProposalsDir = `${dirPath}/proposals/sent`;
        await fs.mkdir(sentProposalsDir, { recursive: true });
        const filePath = `${sentProposalsDir}/${proposal.hash}.json`;
        await fs.writeFile(filePath, JSON.stringify(proposal, null, 2), 'utf-8');

        console.log(`  to: ${options.to}`);
        console.log(`  saved to: ${filePath}`);
    });

const inboxCmd = proposalCmd.command('inbox').description('inbox proposal operations');

inboxCmd
    .command('ls')
    .description('list inbox proposals')
    .option('--port <number>', 'port number', '3000')
    .action(async (options) => {
        const dir = `${stateDir}/${options.port}/proposals/inbox`;

        try {
            const files = await fs.readdir(dir);
            for (const file of files) {
                if (file.endsWith('.json')) {
                    console.log(`${dir}/${file}`);
                }
            }
        } catch {
            console.log('(empty)');
        }
    });

const sentCmd = proposalCmd.command('sent').description('sent proposal operations');

sentCmd
    .command('ls')
    .description('list sent proposals')
    .option('--port <number>', 'port number', '3000')
    .action(async (options) => {
        const dir = `${stateDir}/${options.port}/proposals/sent`;

        try {
            const files = await fs.readdir(dir);
            for (const file of files) {
                if (file.endsWith('.json')) {
                    console.log(`${dir}/${file}`);
                }
            }
        } catch {
            console.log('(empty)');
        }
    });

const consentCmd = program.command('consent').description('consent operations');

consentCmd
    .command('send')
    .description('send a consent')
    .requiredOption('--proposal <path>', 'path to the proposal JSON file')
    .requiredOption('--host <url>', 'recipient server url')
    .option('--port <number>', 'port number', '3000')
    .action(async (options) => {
        const dirPath = `${stateDir}/${options.port}`;
        await fs.mkdir(dirPath, { recursive: true });
        const publicKeyPath = `${dirPath}/id_ed25519.pub`;
        const privateKeyPath = `${dirPath}/id_ed25519`;
        const myPubkey = (await fs.readFile(publicKeyPath, 'utf-8')).trim();
        const myPrivkey = (await fs.readFile(privateKeyPath, 'utf-8')).trim();

        const proposalText = await fs.readFile(options.proposal, 'utf-8');
        const proposal = JSON.parse(proposalText);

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
            textEncoder.encode(proposal.hash),
        );
        
        const consent = {
            entry: proposal.entry,
            participants: proposal.participants,
            hash: proposal.hash,
            signatures: [
                ...proposal.signatures,
                {
                    pubkey: myPubkey,
                    signature: Buffer.from(new Uint8Array(signature)).toString('base64'),
                },
            ],
        };

        const res = await fetch(new URL('/consent', options.host).toString() , {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(consent),
        });
        
        if (!res.ok) {
            const errText = await res.text();
            console.error(`Failed to send consent: ${res.status}\n${errText}`);
            process.exit(1);
        }

        console.log('[consent sent]');

        const consentsDir = `${dirPath}/consents`;
        await fs.mkdir(consentsDir, { recursive: true });
        const filePath = `${consentsDir}/${consent.hash}.json`;
        await fs.writeFile(filePath, JSON.stringify(consent, null, 2), 'utf-8');

        console.log(`  participants: ${consent.participants.join(', ')}`);
        console.log(`  saved to: ${filePath}`);
    });

consentCmd
    .command('ls')
    .description('list consents')
    .option('--port <number>', 'port number', '3000')
    .action(async (options) => {
        const dir = `${stateDir}/${options.port}/consents`;

        try {
            const files = await fs.readdir(dir);
            for (const file of files) {
                if (file.endsWith('.json')) {
                    console.log(`${dir}/${file}`);
                }
            }
        } catch {
            console.log('(empty)');
        }
    });

const serverCmd = program.command('server').description('server operations');

serverCmd
    .command('start')
    .description('start server')
    .option('--port <number>', 'port number', '3000')
    .action(async (options) => {
        await startServer(Number(options.port));
    });

program
    .command('eval <path>')
    .description('check if an information link is valid')
    .option('--timestamp <number>', 'current time')
    .option('--location <string>', 'current location')
    .action(async (path, options) => {
        const consentText = (await fs.readFile(path, 'utf-8')).trim();
        const consent = JSON.parse(consentText);

        const query: any = {};
        if (options.timestamp !== undefined) query.timestamp = Number(options.timestamp);
        if (options.location !== undefined) query.location = options.location;

        console.log(valid(consent.entry, query));
    });

await program.parseAsync(process.argv);

