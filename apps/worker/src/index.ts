import { Elysia, t } from "elysia";
import { prisma } from "@subscription-manager/db";

const app = new Elysia()
  .get("/health", async () => {
    // Quick check that worker can reach Postgres via @subscription-manager/db
    const count = await prisma.inboundEmail.count();
    return { status: "ok", inboundEmails: count };
  })
  .post(
    "/webhooks/email",
    async ({ body, set }) => {
      // Idempotency check: ignore if we've already seen this messageId
      const existing = await prisma.inboundEmail.findUnique({
        where: { messageId: body.messageId },
      });

      if (existing) {
        return { accepted: true, duplicate: true, messageId: body.messageId };
      }

      const saved = await prisma.inboundEmail.create({
        data: {
          messageId: body.messageId,
          rawFrom: body.from,
          subject: body.subject,
        },
      });

      set.status = 202;
      return { accepted: true, duplicate: false, id: saved.id };
    },
    {
      body: t.Object({
        messageId: t.String(),
        from: t.String(),
        subject: t.String(),
        text: t.Optional(t.String()),
        html: t.Optional(t.String()),
      }),
    }
  )
  .listen(3001);

console.log(`Worker running on http://localhost:${app.server?.port}`);