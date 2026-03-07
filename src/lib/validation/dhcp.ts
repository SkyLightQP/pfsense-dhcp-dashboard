import { z } from 'zod';
import type { PfSenseLease, PfSenseStaticMapping } from '@/src/types/dhcp';

const nullableString = z
  .string()
  .nullable()
  .optional()
  .transform((value) => value ?? null);

const leaseSchema = z.object({
  ip: nullableString,
  mac: nullableString,
  hostname: nullableString,
  if: nullableString,
  starts: nullableString,
  ends: nullableString,
  active_status: nullableString,
  online_status: nullableString,
  descr: nullableString,
});

const staticMappingSchema = z.object({
  mac: z.string(),
  ipaddr: nullableString,
  cid: nullableString,
  hostname: nullableString,
  descr: z
    .string()
    .optional()
    .transform((value) => value ?? ''),
});

const apiEnvelope = <T extends z.ZodTypeAny>(inner: T) =>
  z.object({
    code: z.number(),
    status: z.string(),
    message: z.string().optional(),
    data: inner,
  });

export function parseLeases(payload: unknown): PfSenseLease[] {
  return apiEnvelope(z.array(leaseSchema))
    .parse(payload)
    .data.map(({ descr, ...lease }) => ({
      ...lease,
      description: descr,
    }));
}

export function parseStaticMappings(payload: unknown): PfSenseStaticMapping[] {
  return apiEnvelope(z.array(staticMappingSchema))
    .parse(payload)
    .data.map(({ descr, ...mapping }) => ({
      ...mapping,
      description: descr,
    }));
}
