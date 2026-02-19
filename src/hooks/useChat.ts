import { useState, useEffect, useCallback, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

export interface ChatMessage {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
  file_url?: string | null;
  file_name?: string | null;
  file_type?: string | null;
}

export interface ChatUser {
  id: string;
  name: string;
  role: string;
}

export function playNotificationSound() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();
    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, ctx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.1);
    gainNode.gain.setValueAtTime(0.3, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + 0.4);
  } catch (e) {
    // Audio not supported
  }
}

export async function uploadChatFile(
  file: File,
  senderId: string
): Promise<{ url: string; name: string; type: string }> {
  const ext = file.name.split(".").pop();
  const path = `${senderId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

  const { error } = await supabase.storage
    .from("chat-attachments")
    .upload(path, file, { cacheControl: "3600", upsert: false });

  if (error) throw error;

  const { data } = supabase.storage.from("chat-attachments").getPublicUrl(path);

  return { url: data.publicUrl, name: file.name, type: file.type };
}

export function useChat(currentUserId: string | undefined, currentUserRole: string) {
  const queryClient = useQueryClient();
  const [activeConversationUserId, setActiveConversationUserId] = useState<string | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // Fetch users to chat with based on role
  const { data: chatUsers = [] } = useQuery<ChatUser[]>({
    queryKey: ["chat-users", currentUserId, currentUserRole],
    queryFn: async () => {
      const { data: profiles, error: pErr } = await supabase
        .from("profiles")
        .select("id, name");
      if (pErr) throw pErr;

      const { data: roles, error: rErr } = await supabase
        .from("user_roles")
        .select("user_id, role");
      if (rErr) throw rErr;

      const roleMap: Record<string, string> = {};
      roles?.forEach((r) => { roleMap[r.user_id] = r.role; });

      const allUsers: ChatUser[] = (profiles || []).map((p) => ({
        id: p.id,
        name: p.name,
        role: roleMap[p.id] || "employee",
      })).filter((u) => u.id !== currentUserId);

      if (currentUserRole === "employee") {
        return allUsers.filter((u) => u.role === "rider_incharge");
      } else if (currentUserRole === "rider_incharge") {
        return allUsers.filter((u) => u.role === "employee");
      } else if (currentUserRole === "admin") {
        return allUsers;
      }
      return [];
    },
    enabled: !!currentUserId,
  });

  // Fetch messages for active conversation
  const { data: messages = [] } = useQuery<ChatMessage[]>({
    queryKey: ["chat-messages", currentUserId, activeConversationUserId],
    queryFn: async () => {
      if (!activeConversationUserId || !currentUserId) return [];
      const { data, error } = await supabase
        .from("chat_messages")
        .select("*")
        .or(
          `and(sender_id.eq.${currentUserId},receiver_id.eq.${activeConversationUserId}),and(sender_id.eq.${activeConversationUserId},receiver_id.eq.${currentUserId})`
        )
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as ChatMessage[];
    },
    enabled: !!currentUserId && !!activeConversationUserId,
  });

  // Unread counts per user
  const { data: unreadCounts = {} } = useQuery<Record<string, number>>({
    queryKey: ["chat-unread", currentUserId],
    queryFn: async () => {
      if (!currentUserId) return {};
      const { data, error } = await supabase
        .from("chat_messages")
        .select("sender_id")
        .eq("receiver_id", currentUserId)
        .eq("is_read", false);
      if (error) throw error;
      const counts: Record<string, number> = {};
      (data || []).forEach((m) => {
        counts[m.sender_id] = (counts[m.sender_id] || 0) + 1;
      });
      return counts;
    },
    enabled: !!currentUserId,
    refetchInterval: 5000,
  });

  const totalUnread = Object.values(unreadCounts).reduce((a, b) => a + b, 0);

  // Send message (with optional attachment)
  const sendMessage = useMutation({
    mutationFn: async ({
      content,
      receiverId,
      fileUrl,
      fileName,
      fileType,
    }: {
      content: string;
      receiverId: string;
      fileUrl?: string;
      fileName?: string;
      fileType?: string;
    }) => {
      if (!currentUserId) throw new Error("Not authenticated");
      const { error } = await supabase.from("chat_messages").insert({
        sender_id: currentUserId,
        receiver_id: receiverId,
        content: content.trim() || (fileName ? fileName : ""),
        file_url: fileUrl || null,
        file_name: fileName || null,
        file_type: fileType || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat-messages"] });
    },
  });

  // Mark messages as read
  const markAsRead = useCallback(async (senderId: string) => {
    if (!currentUserId) return;
    await supabase
      .from("chat_messages")
      .update({ is_read: true })
      .eq("receiver_id", currentUserId)
      .eq("sender_id", senderId)
      .eq("is_read", false);
    queryClient.invalidateQueries({ queryKey: ["chat-unread", currentUserId] });
  }, [currentUserId, queryClient]);

  // Realtime subscription
  useEffect(() => {
    if (!currentUserId) return;

    const channel = supabase
      .channel(`chat_realtime_${currentUserId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages" },
        (payload) => {
          const msg = payload.new as ChatMessage;
          if (msg.receiver_id === currentUserId) {
            playNotificationSound();
            queryClient.invalidateQueries({ queryKey: ["chat-messages"] });
            queryClient.invalidateQueries({ queryKey: ["chat-unread", currentUserId] });

            const senderName = chatUsers.find((u) => u.id === msg.sender_id)?.name || "কেউ";
            const preview = msg.file_name
              ? `📎 ${msg.file_name}`
              : msg.content.length > 60
              ? msg.content.slice(0, 60) + "…"
              : msg.content;

            toast({
              title: `💬 ${senderName}`,
              description: preview,
            });
          } else if (msg.sender_id === currentUserId) {
            queryClient.invalidateQueries({ queryKey: ["chat-messages"] });
          }
        }
      )
      .subscribe();

    channelRef.current = channel;
    return () => {
      channel.unsubscribe();
    };
  }, [currentUserId, chatUsers, queryClient]);

  return {
    chatUsers,
    messages,
    unreadCounts,
    totalUnread,
    activeConversationUserId,
    setActiveConversationUserId,
    sendMessage,
    markAsRead,
  };
}
