import { Prisma, type MembershipGrant } from "@prisma/client";
import { isMembershipActive, seasonPassWindow } from "./policy";

/** All writers lock User before touching Membership or its grant ledger. */
export async function lockMember(tx: Prisma.TransactionClient, userId: string) {
  return (await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`SELECT "id" FROM "User" WHERE "id"=${userId} FOR UPDATE`)).length > 0;
}

async function preserveBaseline(tx: Prisma.TransactionClient, userId: string) {
  if (await tx.membershipGrant.count({ where: { userId } })) return;
  const current = await tx.membership.findUnique({ where: { userId } });
  if (current) await tx.membershipGrant.create({ data: {
    id: `baseline:${userId}`, userId, plan: current.plan, startsAt: current.startsAt, endsAt: current.endsAt,
  } });
}

/** Original paid intervals stay fixed; never bridge a revoked interval. */
export function effectiveGrantWindow(grants: MembershipGrant[], now: Date) {
  const ordered = grants.filter(g => !g.revokedAt).sort((a,b) => +a.startsAt - +b.startsAt);
  const groups: Array<{ startsAt: Date; endsAt: Date; plan: "trial" | "season_pass"; sourceOrderId: string | null }> = [];
  for (const g of ordered) {
    const previous = groups.at(-1);
    if (previous && +g.startsAt <= +previous.endsAt) {
      if (+g.endsAt > +previous.endsAt) { previous.endsAt = g.endsAt; previous.sourceOrderId = g.orderId ?? previous.sourceOrderId; }
      if (g.plan === "season_pass") previous.plan = "season_pass";
    } else groups.push({ startsAt:g.startsAt, endsAt:g.endsAt, plan:g.plan, sourceOrderId:g.orderId });
  }
  return groups.find(g => isMembershipActive(g,now)) ?? groups.find(g => +g.startsAt > +now) ?? groups.at(-1) ?? null;
}

/** An expired projection can precede a retained paid interval after a refund. */
export async function readGrantedMembership(
  client: Pick<Prisma.TransactionClient, "membership" | "membershipGrant">,
  userId: string,
  now: Date,
): Promise<Pick<MembershipGrant, "plan" | "startsAt" | "endsAt"> | null> {
  const current = await client.membership.findUnique({
    where: { userId }, select: { plan: true, startsAt: true, endsAt: true },
  });
  if (isMembershipActive(current, now)) return current;
  const grants = await client.membershipGrant.findMany({ where: { userId } });
  if (!grants.length) return current;
  const window = effectiveGrantWindow(grants, now);
  return window ? { plan: window.plan, startsAt: window.startsAt, endsAt: window.endsAt } : null;
}

export async function refreshGrantedMembership(tx: Prisma.TransactionClient, userId: string, now = new Date()) {
  const grants = await tx.membershipGrant.findMany({ where: { userId } });
  const window = effectiveGrantWindow(grants,now);
  if (!window) {
    await tx.membership.updateMany({ where: { userId }, data: { endsAt: now, startsAt: new Date(+now-1) } });
  } else await tx.membership.upsert({ where:{userId},create:{userId,...window},update:window });
}

/** Caller holds the User row lock. Unique grant IDs make retries harmless. */
export async function grantCalendarPass(tx: Prisma.TransactionClient, input: {
  userId: string; id: string; orderId?: string; months: number; now: Date;
}) {
  const existing = await tx.membershipGrant.findUnique({ where: { id: input.id } });
  if (existing) return existing;
  await preserveBaseline(tx,input.userId);
  await refreshGrantedMembership(tx,input.userId,input.now);
  const current = await tx.membership.findUnique({ where:{userId:input.userId} });
  const window = seasonPassWindow(current,input.now,input.months);
  const grant = await tx.membershipGrant.create({ data:{
    id:input.id,userId:input.userId,orderId:input.orderId,plan:"season_pass",
    startsAt:current && isMembershipActive(current,input.now)?current.endsAt:input.now, endsAt:window.endsAt,
  } });
  await refreshGrantedMembership(tx,input.userId,input.now);
  return grant;
}
