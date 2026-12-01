import { db } from "@/lib/db";
import { isMembershipActive } from "./policy";
import { readGrantedMembership } from "./grants";

export async function membershipAccess(userId: string, now = new Date(), client: typeof db = db) {
  const membership = await readGrantedMembership(client, userId, now);
  const expiredMembership = membership && membership.endsAt <= now ? membership : null;
  return { active: isMembershipActive(membership, now), membership, expiredMembership };
}
