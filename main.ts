type Data = {
    content: string;
};

type Query = {
    timestamp?: number;
    location?: string;
};

type Label = 'valid' | 'invalid' | 'unknown';

type PolicyBase = {
    label: Label;
};

type TimePolicy = PolicyBase & {
    kind: 'time';
    from: number;
    to: number;
};

type ZonePolicy = PolicyBase & {
    kind: 'zone';
    zone: string;
};

function TimePolicyFn(policy: TimePolicy, query: Query): Label {
    if (query.timestamp == null) throw new Error('timestamp is required');

    if (policy.from <= query.timestamp && query.timestamp <= policy.to) {
        return policy.label;
    }

    return 'unknown';
}

function ZonePolicyFn(policy: ZonePolicy, query: Query): Label {
    if (query.location == null) throw new Error('location is required');

    if (policy.zone === query.location) {
        return policy.label;
    }

    return 'unknown';
}

type Policy = 
    | TimePolicy
    | ZonePolicy;

type Entry = {
    data: Data;
    policy?: Policy;
};

export function valid(entry: Entry, query: Query): Label {
    if (!entry.policy) throw new Error('policy is required');

    switch (entry.policy.kind) {
        case 'time':
            return TimePolicyFn(entry.policy, query);
        case 'zone':
            return ZonePolicyFn(entry.policy, query);
        default:
            throw new Error(`unknown policy kind: ${entry.policy.kind}`);
    }
}

