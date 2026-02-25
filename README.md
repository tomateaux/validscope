# validscope

## Usage

### Start server

Start a server to receive proposals and consents.

```sh
validscope server start --port 3001
```

Endpoints:
- POST /proposal
- POST /consent

### Send proposal

Send a proposal to the other participant.

```sh
validscope proposal send \
    --entry entry.json \
    --to <pubkey> \
    --host http://localhost:3002 \
    --port 3001
```

#### entry.json format

```json
{
    "data": {
        "content": "A agreed with B during the project meeting on 2026-01-01."
    },
    "policies": [
        {
            "label": "invalid",
            "kind": "time",
            "from": 50,
            "to": 100
        }
    ]
}
```

`policies.label` can be `valid`, `invalid`, or `unknown`.

Currently supported `policies.kind` values:
- `time`
- `zone`

### Send consent

Send consent for a proposal to the other participant.

```sh
validscope consent send \
    --proposal path/to/proposal.json \
    --host http://localhost:3001 \
    --port 3002
```

### Evaluate validity

Evaluate the validity of a consent based on the current context.

```sh
validscope eval path/to/consent.json \
    --timestamp 100 \
    --location tokyo
```

It returns `valid`, `invalid`, or `unknown`.
