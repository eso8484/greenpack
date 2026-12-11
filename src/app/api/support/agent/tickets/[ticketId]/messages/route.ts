import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/admin-auth";
import {
  lookupUserEmailById,
  notifyCustomerAgentReply,
} from "@/lib/support-notifications";

const CreateAgentMessageSchema = z.object({
  message: z.string().min(1).max(4000),
  sender_type: z.enum(["agent", "system"]).default("agent"),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ ticketId: string }> }
) {
  try {
    const access = await requireAdmin();
    if (!access.ok) return access.response;

    const { ticketId } = await params;
    const admin = createAdminClient();

    const { data: ticket, error: ticketError } = await admin
      .from("support_tickets")
      .select("id, customer_id")
      .eq("id", ticketId)
      .single();

    if (ticketError || !ticket) {
      return NextResponse.json({ success: false, error: "Ticket not found" }, { status: 404 });
    }

    const { data, error } = await admin
      .from("support_messages")
      .select("*")
      .eq("ticket_id", ticketId)
      .order("created_at", { ascending: true });

    if (error) throw error;

    return NextResponse.json({ success: true, data: data ?? [] });
  } catch (err) {
    console.error("GET /api/support/agent/tickets/[ticketId]/messages", err);
    return NextResponse.json({ success: false, error: "Failed to fetch messages" }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ ticketId: string }> }
) {
  try {
    const access = await requireAdmin();
    if (!access.ok) return access.response;

    const { ticketId } = await params;
    const body = await request.json();
    const parsed = CreateAgentMessageSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    const { data: ticket, error: ticketError } = await admin
      .from("support_tickets")
      .select("id, customer_id")
      .eq("id", ticketId)
      .single();

    if (ticketError || !ticket) {
      return NextResponse.json({ success: false, error: "Ticket not found" }, { status: 404 });
    }

    const { data, error } = await admin
      .from("support_messages")
      .insert({
        ticket_id: ticketId,
        sender_type: parsed.data.sender_type,
        message: parsed.data.message,
      })
      .select("*")
      .single();

    if (error) throw error;

    await admin
      .from("support_tickets")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", ticketId);

    if (parsed.data.sender_type === "agent") {
      const customerEmail = await lookupUserEmailById(admin, ticket.customer_id);
      if (customerEmail) {
        await notifyCustomerAgentReply({
          to: customerEmail,
          ticketId,
          replyText: parsed.data.message,
        });
      }
    }

    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (err) {
    console.error("POST /api/support/agent/tickets/[ticketId]/messages", err);
    return NextResponse.json({ success: false, error: "Failed to create message" }, { status: 500 });
  }
}
