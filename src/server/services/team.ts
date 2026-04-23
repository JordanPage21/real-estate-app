import { prismaUnscoped } from "@/server/db";
import type { Role } from "@prisma/client";

/**
 * Create a new team and make the user its first ADMIN.
 * Runs unscoped because the caller does not yet belong to a team.
 */
export async function createTeamForUser(userId: string, teamName: string) {
  if (!teamName.trim()) throw new Error("Team name required.");

  return prismaUnscoped.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { id: userId }, select: { teamId: true } });
    if (existing?.teamId) throw new Error("User already belongs to a team.");

    const team = await tx.team.create({ data: { name: teamName.trim() } });
    await tx.user.update({
      where: { id: userId },
      data: { teamId: team.id, role: "ADMIN" as Role },
    });
    return team;
  });
}

/**
 * Accept an invite. Assigns the user to the invited team and marks the invite consumed.
 * The invite email must match the user's email (case-insensitive).
 */
export async function acceptInvite(userId: string, userEmail: string, token: string) {
  const invite = await prismaUnscoped.invite.findUnique({ where: { token } });
  if (!invite) throw new Error("Invite not found.");
  if (invite.acceptedAt) throw new Error("Invite already used.");
  if (invite.expiresAt < new Date()) throw new Error("Invite expired.");
  if (invite.email.toLowerCase() !== userEmail.toLowerCase()) {
    throw new Error("Invite was issued to a different email.");
  }

  return prismaUnscoped.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { teamId: invite.teamId, role: invite.role },
    });
    await tx.invite.update({
      where: { id: invite.id },
      data: { acceptedAt: new Date() },
    });
    return { teamId: invite.teamId };
  });
}
