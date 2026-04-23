import NextAuth, { type DefaultSession } from "next-auth";
import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prismaUnscoped } from "@/server/db";
import type { Role } from "@prisma/client";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      teamId: string | null;
      role: Role;
    } & DefaultSession["user"];
  }
}

const config: NextAuthConfig = {
  adapter: PrismaAdapter(prismaUnscoped),
  session: { strategy: "database" },
  pages: {
    signIn: "/login",
    verifyRequest: "/login?check-email=1",
    error: "/login",
  },
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
    Resend({
      apiKey: process.env.RESEND_API_KEY,
      from: process.env.EMAIL_FROM ?? "login@example.com",
    }),
  ],
  callbacks: {
    async session({ session, user }) {
      // Enrich session with teamId + role from the DB.
      const db = await prismaUnscoped.user.findUnique({
        where: { id: user.id },
        select: { teamId: true, role: true },
      });
      session.user.id = user.id;
      session.user.teamId = db?.teamId ?? null;
      session.user.role = db?.role ?? "AGENT";
      return session;
    },
    authorized({ auth, request }) {
      // Route protection handled by middleware.ts — this is a fallback.
      const path = request.nextUrl.pathname;
      const isPublic =
        path.startsWith("/login") ||
        path.startsWith("/accept-invite") ||
        path.startsWith("/api/auth") ||
        path === "/";
      return !!auth || isPublic;
    },
  },
};

export const { handlers, signIn, signOut, auth } = NextAuth(config);
