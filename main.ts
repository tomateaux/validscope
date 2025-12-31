type Data = {
    content: string;
};

type Query = {
    timestamp?: number;
};

type PolicyBase = {
    kind: string;
};

type TimePolicy = PolicyBase & {
    kind: "time";
    validFrom: number;
    validTo: number;
};

function TimePolicyFn(policy: TimePolicy, query: Query): Validity {
    if (query.timestamp == null) return "unknown";

    if (query.timestamp < policy.validFrom) {
        return "invalid";
    }
    else if (policy.validFrom <= query.timestamp && query.timestamp <= policy.validTo) {
        return "valid";
    }
    else {
        return "invalid";
    }
}

type Policy = 
    | TimePolicy;

type Entry = {
    data: Data;
    policy?: Policy;
};

type Validity = "valid" | "invalid" | "unknown";

function valid(entry: Entry, query: Query): Validity {
    if (!entry.policy) return "unknown";

    switch (entry.policy.kind) {
        case "time":
            return TimePolicyFn(entry.policy, query);
        default:
            return "unknown";
    }
}


