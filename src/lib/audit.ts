import { prisma, toJson } from "./db";

export async function recordAuditStep(input: {
  mode: string;
  status: string;
  printerId?: string;
  spoolId?: string;
  tagReadId?: string;
  requestPayload?: unknown;
  responsePayload?: unknown;
  error?: string;
}) {
  return prisma.syncEvent.create({
    data: {
      mode: input.mode,
      status: input.status,
      printerId: input.printerId,
      spoolId: input.spoolId,
      tagReadId: input.tagReadId,
      requestPayload: input.requestPayload === undefined ? undefined : toJson(input.requestPayload),
      responsePayload: input.responsePayload === undefined ? undefined : toJson(input.responsePayload),
      error: input.error
    }
  });
}
