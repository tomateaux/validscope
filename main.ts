import { z } from 'zod';

const DataSchema = z.object({
    content: z.string(),
});
export type Data = z.infer<typeof DataSchema>;

const QuerySchema = z.object({
    timestamp: z.number().optional(),
    location: z.string().optional(),
});
export type Query = z.infer<typeof QuerySchema>;

const LabelSchema = z.enum(['valid', 'invalid', 'unknown']);
export type Label = z.infer<typeof LabelSchema>;

const PolicyBaseSchema = z.object({
    label: LabelSchema,
});
export type PolicyBase = z.infer<typeof PolicyBaseSchema>;

const TimePolicySchema = PolicyBaseSchema.extend({
    kind: z.literal('time'),
    from: z.number(),
    to: z.number(),
});
export type TimePolicy = z.infer<typeof TimePolicySchema>;

const ZonePolicySchema = PolicyBaseSchema.extend({
    kind: z.literal('zone'),
    zone: z.string(),
});
export type ZonePolicy = z.infer<typeof ZonePolicySchema>;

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

const PolicySchema = z.discriminatedUnion('kind', [
    TimePolicySchema,
    ZonePolicySchema,
]);
export type Policy = z.infer<typeof PolicySchema>;

export const EntrySchema = z.object({
    data: DataSchema,
    policies: z.array(PolicySchema),
});
export type Entry = z.infer<typeof EntrySchema>;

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

