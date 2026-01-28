import fs from 'node:fs/promises';

const cli = require('cac')();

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

cli.parse();

