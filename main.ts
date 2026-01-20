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
    policies: Policy[];
};

export function valid(entry: Entry, query: Query): Label {
    if (entry.policies.length === 0) {
        throw new Error('policies is required');
    }

    let policiesResult: Label = 'valid';
    for (const policy of entry.policies) {
        let policyResult: Label;

        try {
            switch (policy.kind) {
                case 'time':
                    policyResult = TimePolicyFn(policy, query);
                    break;
                case 'zone':
                    policyResult = ZonePolicyFn(policy, query);
                    break;
                default:
                    throw new Error(`unknown policy kind: ${policy.kind}`);
            }
        }
        catch (e) {
            throw e;
        }

        if (policyResult === 'unknown') {
            policiesResult = 'unknown';
        }
        if (policyResult !== 'unknown' && policyResult === 'invalid') {
            policiesResult = 'invalid';
        }
    }
    
    return policiesResult;
}

