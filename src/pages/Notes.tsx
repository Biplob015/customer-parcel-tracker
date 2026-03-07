import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { format } from "date-fns";
import { CalendarIcon, Plus, CheckCircle2, RotateCcw, Phone, AlertCircle, ArrowLeft, Eye, Pencil, Clock, Hash, Search, Truck, LogOut, Trash2, Activity, Users, User, Target, LayoutDashboard, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Link, useNavigate } from "react-router-dom";
import logo from "@/assets/logo.png";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { useProfile } from "@/hooks/useProfile";
import { ActivityLog } from "@/components/ActivityLog";

import { ChatMessenger } from "@/components/chat/ChatMessenger";

interface CourierNote {
  id: string;
  customer_phone: string;
  issue: string;
  status: string;
  resolved_at: string | null;
  created_at: string;
  updated_at: string | null;
  edit_count: number;
  attempt_count: number;
  return_reason: string | null;
  return_note: string | null;
  created_by: string | null;
}

const RETURN_REASONS = [
  "কল ধরে না",
  "পছন্দ হয় নাই",
  "প্রোডাক্টে সমস্যা",
  "ঠিকানায় পাওয়া যায়নি",
  "মূল্য বেশি মনে হয়েছে",
] as const;

interface NoteEdit {
  id: string;
  note_id: string;
  old_issue: string;
  new_issue: string;
  old_customer_phone: string;
  new_customer_phone: string;
  edited_at: string;
  edited_by: string | null;
}

const Notes = () => {
  const { user, loading: authLoading, signOut } = useAuth();
  const { isAdmin, role } = useUserRole(user?.id);
  const { data: profile } = useProfile(user?.id);
  const navigate = useNavigate();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [issue, setIssue] = useState("");
  const [deliveryDate, setDeliveryDate] = useState<Date>(new Date());
  const [returnDate, setReturnDate] = useState<Date>(new Date());

  const [viewNote, setViewNote] = useState<CourierNote | null>(null);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [editNote, setEditNote] = useState<CourierNote | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editPhone, setEditPhone] = useState("");
  const [editName, setEditName] = useState("");
  const [editIssue, setEditIssue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [courierProvider, setCourierProvider] = useState<"steadfast" | "pathao">("steadfast");
  const [newNoteProvider, setNewNoteProvider] = useState<"steadfast" | "pathao">("steadfast");
  const [editProvider, setEditProvider] = useState<"steadfast" | "pathao">("steadfast");
  const [attemptCount, setAttemptCount] = useState(1);
  const [editAttemptCount, setEditAttemptCount] = useState(1);
  const [returnReasonDialogOpen, setReturnReasonDialogOpen] = useState(false);
  const [selectedReturnReason, setSelectedReturnReason] = useState("");
  const [returningNoteId, setReturningNoteId] = useState<string | null>(null);
  const [returnNote, setReturnNote] = useState("");
  const [returnReasonFilter, setReturnReasonFilter] = useState<string>("all");
  // inline return state (for create/edit dialogs)
  const [inlineStatus, setInlineStatus] = useState<"pending" | "delivered" | "returned">("pending");
  const [inlineReturnReason, setInlineReturnReason] = useState("");
  const [inlineReturnNote, setInlineReturnNote] = useState("");
  const [editInlineStatus, setEditInlineStatus] = useState<"pending" | "delivered" | "returned">("pending");
  const [editInlineReturnReason, setEditInlineReturnReason] = useState("");
  const [editInlineReturnNote, setEditInlineReturnNote] = useState("");
  const [searchResultNotes, setSearchResultNotes] = useState<CourierNote[]>([]);
  const [searchResultDialogOpen, setSearchResultDialogOpen] = useState(false);

  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Redirect to auth if not logged in
  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/auth");
    }
  }, [authLoading, user, navigate]);

  const logActivity = async (action_type: string, note_id: string | null, details: string) => {
    await supabase.from("activity_log").insert({
      user_id: user?.id,
      action_type,
      note_id,
      details,
    });
  };

  // Fetch all profiles for name mapping
  const { data: allProfiles = {} } = useQuery({
    queryKey: ["all-profiles-map"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, name");
      if (error) throw error;
      const map: Record<string, string> = {};
      data?.forEach((p) => { map[p.id] = p.name; });
      return map;
    },
    enabled: !!user,
  });

  // Fetch edit history for a note
  const { data: editHistory = [] } = useQuery({
    queryKey: ["courier-note-edits", viewNote?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courier_note_edits")
        .select("*")
        .eq("note_id", viewNote!.id)
        .order("edited_at", { ascending: false });
      if (error) throw error;
      return data as NoteEdit[];
    },
    enabled: !!viewNote?.id && viewDialogOpen,
  });

  const { data: pendingNotes = [] } = useQuery({
    queryKey: ["courier-notes", "pending", courierProvider],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courier_notes")
        .select("*")
        .eq("status", "pending")
        .eq("courier_provider", courierProvider)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as CourierNote[];
    },
    enabled: !!user,
  });

  const { data: deliveredNotes = [] } = useQuery({
    queryKey: ["courier-notes", "delivered", format(deliveryDate, "yyyy-MM-dd"), courierProvider],
    queryFn: async () => {
      const dayStart = new Date(deliveryDate);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(deliveryDate);
      dayEnd.setHours(23, 59, 59, 999);
      const { data, error } = await supabase
        .from("courier_notes")
        .select("*")
        .eq("status", "delivered")
        .eq("courier_provider", courierProvider)
        .gte("resolved_at", dayStart.toISOString())
        .lte("resolved_at", dayEnd.toISOString())
        .order("resolved_at", { ascending: false });
      if (error) throw error;
      return data as CourierNote[];
    },
    enabled: !!user,
  });

  const { data: returnedNotes = [] } = useQuery({
    queryKey: ["courier-notes", "returned", format(returnDate, "yyyy-MM-dd"), courierProvider],
    queryFn: async () => {
      const dayStart = new Date(returnDate);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(returnDate);
      dayEnd.setHours(23, 59, 59, 999);
      const { data, error } = await supabase
        .from("courier_notes")
        .select("*")
        .eq("status", "returned")
        .eq("courier_provider", courierProvider)
        .gte("resolved_at", dayStart.toISOString())
        .lte("resolved_at", dayEnd.toISOString())
        .order("resolved_at", { ascending: false });
      if (error) throw error;
      return data as CourierNote[];
    },
    enabled: !!user,
  });

  const filterByPhone = (notes: CourierNote[]) => {
    if (!searchQuery.trim()) return notes;
    return notes.filter((n) => n.customer_phone.includes(searchQuery.trim()));
  };
  const filteredPending = filterByPhone(pendingNotes);
  const filteredDelivered = filterByPhone(deliveredNotes);
  const filteredReturned = filterByPhone(returnedNotes).filter(
    (n) => returnReasonFilter === "all" || n.return_reason === returnReasonFilter
  );

  const copyPhone = (phone: string) => {
    navigator.clipboard.writeText(phone);
    toast({ title: "✅ নম্বর কপি হয়েছে" });
  };

  const createNote = useMutation({
    mutationFn: async () => {
      // Build issue with name if provided
      const issueFinal = customerName.trim()
        ? `[${customerName.trim()}] ${issue.trim()}`
        : issue.trim();

      const insertData: any = {
        customer_phone: customerPhone.trim(),
        issue: issueFinal,
        courier_provider: newNoteProvider,
        created_by: user?.id,
        attempt_count: attemptCount,
      };

      if (inlineStatus !== "pending") {
        insertData.status = inlineStatus;
        insertData.resolved_at = new Date().toISOString();
        if (inlineStatus === "returned" && inlineReturnReason) {
          insertData.return_reason = inlineReturnReason;
          if (inlineReturnNote.trim()) insertData.return_note = inlineReturnNote.trim();
        }
      }

      const { data, error } = await supabase.from("courier_notes").insert(insertData).select("id").single();
      if (error) throw error;
      await logActivity("create", data.id, `নোট তৈরি: ${customerPhone.trim()} (${inlineStatus})`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["courier-notes"] });
      queryClient.invalidateQueries({ queryKey: ["activity-log"] });
      setDialogOpen(false);
      setCustomerPhone("");
      setCustomerName("");
      setIssue("");
      setAttemptCount(1);
      setInlineStatus("pending");
      setInlineReturnReason("");
      setInlineReturnNote("");
      toast({ title: "নোট তৈরি হয়েছে ✅" });
    },
    onError: () => {
      toast({ title: "সমস্যা হয়েছে", variant: "destructive" });
    },
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status, return_reason, return_note }: { id: string; status: string; return_reason?: string; return_note?: string }) => {
      const updateData: any = { status, resolved_at: new Date().toISOString() };
      if (return_reason) updateData.return_reason = return_reason;
      if (return_note) updateData.return_note = return_note;
      const { error } = await supabase
        .from("courier_notes")
        .update(updateData)
        .eq("id", id);
      if (error) throw error;
      const details = return_reason ? `স্ট্যাটাস: ${status} (${return_reason})` : `স্ট্যাটাস: ${status}`;
      await logActivity("status_change", id, details);
      return { id, status, return_reason, return_note };
    },
    onSuccess: (result) => {
      if (!result) return;
      const { id, status, return_reason, return_note } = result;
      const resolvedAt = new Date().toISOString();

      // Update in-place in pending list (remove if status changed away from pending)
      queryClient.setQueryData(["courier-notes", "pending", courierProvider], (old: CourierNote[] | undefined) => {
        if (!old) return old;
        if (status !== "pending") return old.filter((n) => n.id !== id);
        return old.map((n) => n.id === id ? { ...n, status, resolved_at: resolvedAt, return_reason: return_reason ?? n.return_reason, return_note: return_note ?? n.return_note } : n);
      });

      // Invalidate activity log only
      queryClient.invalidateQueries({ queryKey: ["activity-log"] });
    },
  });

  const handleReturn = (noteId: string) => {
    setReturningNoteId(noteId);
    setSelectedReturnReason("");
    setReturnNote("");
    setReturnReasonDialogOpen(true);
  };

  const confirmReturn = () => {
    if (!returningNoteId || !selectedReturnReason) {
      toast({ title: "রিটার্নের কারণ সিলেক্ট করুন", variant: "destructive" });
      return;
    }
    updateStatus.mutate({ id: returningNoteId, status: "returned", return_reason: selectedReturnReason, return_note: returnNote.trim() || undefined });
    setReturnReasonDialogOpen(false);
    setReturningNoteId(null);
    setReturnNote("");
  };

  const editNoteMutation = useMutation({
    mutationFn: async () => {
      if (!editNote) return null;
      const issueFinal = editName.trim()
        ? `[${editName.trim()}] ${editIssue.trim()}`
        : editIssue.trim();

      const { error: histError } = await supabase.from("courier_note_edits").insert({
        note_id: editNote.id,
        old_issue: editNote.issue,
        new_issue: issueFinal,
        old_customer_phone: editNote.customer_phone,
        new_customer_phone: editPhone.trim(),
        edited_by: user?.id,
      });
      if (histError) throw histError;

      const updatedAt = new Date().toISOString();
      const updateData: any = {
        customer_phone: editPhone.trim(),
        issue: issueFinal,
        attempt_count: editAttemptCount,
        updated_at: updatedAt,
        edit_count: (editNote.edit_count || 0) + 1,
      };

      // Handle inline status change from edit dialog
      if (editInlineStatus !== "pending") {
        updateData.status = editInlineStatus;
        updateData.resolved_at = updatedAt;
        if (editInlineStatus === "returned" && editInlineReturnReason) {
          updateData.return_reason = editInlineReturnReason;
          if (editInlineReturnNote.trim()) updateData.return_note = editInlineReturnNote.trim();
        }
      }

      const { error } = await supabase
        .from("courier_notes")
        .update(updateData)
        .eq("id", editNote.id);
      if (error) throw error;
      await logActivity("edit", editNote.id, `নোট এডিট: ${editPhone.trim()} (${editInlineStatus})`);
      return { noteId: editNote.id, updateData, newStatus: editInlineStatus };
    },
    onSuccess: (result) => {
      if (result) {
        const { noteId, updateData, newStatus } = result;

        // Update in-place — do NOT invalidate the whole list so order is preserved
        queryClient.setQueryData(["courier-notes", "pending", courierProvider], (old: CourierNote[] | undefined) => {
          if (!old) return old;
          if (newStatus !== "pending") return old.filter((n) => n.id !== noteId);
          return old.map((n) => n.id === noteId ? { ...n, ...updateData } : n);
        });
      }

      queryClient.invalidateQueries({ queryKey: ["activity-log"] });
      setEditDialogOpen(false);
      setEditNote(null);
      setEditInlineStatus("pending");
      setEditInlineReturnReason("");
      setEditInlineReturnNote("");
      toast({ title: "নোট আপডেট হয়েছে ✅" });
    },
    onError: () => {
      toast({ title: "সমস্যা হয়েছে", variant: "destructive" });
    },
  });

  const deleteNote = useMutation({
    mutationFn: async (id: string) => {
      await logActivity("delete", id, "নোট ডিলিট করা হয়েছে");
      const { error } = await supabase.from("courier_notes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["courier-notes"] });
      queryClient.invalidateQueries({ queryKey: ["activity-log"] });
      toast({ title: "নোট ডিলিট হয়েছে 🗑️" });
    },
    onError: () => {
      toast({ title: "ডিলিট করতে সমস্যা হয়েছে", variant: "destructive" });
    },
  });

  const handleCreate = () => {
    if (!customerPhone.trim() || !issue.trim()) {
      toast({ title: "সব ফিল্ড পূরণ করুন", variant: "destructive" });
      return;
    }
    createNote.mutate();
  };

  const handleEdit = () => {
    if (!editPhone.trim() || !editIssue.trim()) {
      toast({ title: "সব ফিল্ড পূরণ করুন", variant: "destructive" });
      return;
    }
    editNoteMutation.mutate();
  };

  const openEdit = (note: CourierNote) => {
    setEditNote(note);
    setEditPhone(note.customer_phone);
    // Extract name if issue starts with [Name]
    const nameMatch = note.issue.match(/^\[(.+?)\]\s*/);
    if (nameMatch) {
      setEditName(nameMatch[1]);
      setEditIssue(note.issue.replace(/^\[.+?\]\s*/, ""));
    } else {
      setEditName("");
      setEditIssue(note.issue);
    }
    setEditAttemptCount(note.attempt_count || 1);
    setEditInlineStatus("pending");
    setEditInlineReturnReason("");
    setEditInlineReturnNote("");
    setEditDialogOpen(true);
  };

  const openView = (note: CourierNote) => {
    setViewNote(note);
    setViewDialogOpen(true);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen mesh-bg flex items-center justify-center">
        <p className="text-muted-foreground">লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!user) return null;

  const DateFilter = ({ date, onSelect }: { date: Date; onSelect: (d: Date | undefined) => void }) => (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="gap-2 text-sm glass border-white/30">
          <CalendarIcon className="h-4 w-4" />
          {format(date, "dd MMM yyyy")}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 glass-strong" align="start">
        <Calendar
          mode="single"
          selected={date}
          onSelect={(d) => d && onSelect(d)}
          initialFocus
          className="p-3 pointer-events-auto"
        />
      </PopoverContent>
    </Popover>
  );

  const statusBorderClass = (status: string) => {
    if (status === "pending") return "status-border-pending";
    if (status === "delivered") return "status-border-delivered";
    return "status-border-returned";
  };

  const NoteCard = ({ note, showActions }: { note: CourierNote; showActions?: boolean }) => (
    <Card className={cn("glass card-hover border-white/30 relative overflow-hidden", statusBorderClass(note.status))}>
      {/* Attempt Badge */}
      <div className="absolute top-0 right-0 z-10 flex gap-0.5">
        {note.edit_count > 0 && (
          <div className={cn(
            "flex items-center gap-1 px-2 py-1 text-xs font-bold shadow-md",
            note.edit_count >= 3
              ? "bg-destructive text-destructive-foreground"
              : note.edit_count === 2
                ? "bg-warning text-warning-foreground"
                : "bg-accent/20 text-accent-foreground"
          )}>
            📞 {note.edit_count}বার কল
          </div>
        )}
        <div className={cn(
          "flex items-center gap-1 px-2.5 py-1 rounded-bl-xl text-xs font-bold shadow-md",
          note.edit_count > 0 ? "" : "rounded-bl-xl",
          note.attempt_count >= 3
            ? "bg-destructive text-destructive-foreground"
            : note.attempt_count === 2
              ? "bg-warning text-warning-foreground"
              : "bg-primary/20 text-primary"
        )}>
          <Target className="h-3 w-3" />
          {note.attempt_count}ম অ্যাটেম্পট
        </div>
      </div>
      <CardContent className="p-4 pt-8 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Phone className="h-3.5 w-3.5 text-primary" />
            {/* Extract and show name if present */}
            {note.customer_phone}
            <button
              type="button"
              className="ml-0.5 p-1 rounded-md hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
              title="কপি করুন"
              onClick={(e) => { e.stopPropagation(); copyPhone(note.customer_phone); }}
            >
              <Copy className="h-3 w-3" />
            </button>
            <a
              href={`https://wa.me/880${note.customer_phone.replace(/^0/, "")}`}
              target="_blank"
              rel="noopener noreferrer"
              title="WhatsApp-এ মেসেজ করুন"
              onClick={(e) => e.stopPropagation()}
              className="ml-0.5 p-1 rounded-md hover:bg-[#25D366]/10 text-muted-foreground hover:text-[#25D366] transition-colors"
            >
              <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
              </svg>
            </a>
          </div>
          <span className="text-xs text-muted-foreground">
            {format(new Date(note.created_at), "dd MMM, hh:mm a")}
          </span>
        </div>
        {/* Show name badge if issue has [Name] prefix */}
        {note.issue.match(/^\[(.+?)\]/) && (
          <p className="text-xs font-semibold text-primary flex items-center gap-1">
            <User className="h-3 w-3" /> {note.issue.match(/^\[(.+?)\]/)![1]}
          </p>
        )}
        <p className="text-sm text-muted-foreground">{note.issue.replace(/^\[.+?\]\s*/, "")}</p>

        {note.edit_count > 0 && (
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            <Pencil className="h-3 w-3" /> {note.edit_count}বার এডিট হয়েছে
          </p>
        )}

        <div className="flex gap-2 pt-1">
          <Button size="sm" variant="outline" className="gap-1 flex-1 glass border-white/30 hover:border-primary/40" onClick={() => openView(note)}>
            <Eye className="h-3.5 w-3.5" /> ভিউ
          </Button>
          <Button size="sm" variant="outline" className="gap-1 flex-1 glass border-white/30 hover:border-accent/40" onClick={() => openEdit(note)}>
            <Pencil className="h-3.5 w-3.5" /> এডিট
          </Button>
          {isAdmin && (
            <Button
              size="sm"
              variant="destructive"
              className="gap-1"
              onClick={() => deleteNote.mutate(note.id)}
              disabled={deleteNote.isPending}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>

        {showActions && (
          <div className="flex gap-2">
            <Button
              size="sm"
              className="gap-1 flex-1 bg-gradient-to-r from-success to-success/80 text-success-foreground hover:from-success/90 hover:to-success/70 shadow-md"
              onClick={() => updateStatus.mutate({ id: note.id, status: "delivered" })}
              disabled={updateStatus.isPending}
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> ডেলিভারি
            </Button>
            <Button
              size="sm"
              className="gap-1 flex-1 bg-gradient-to-r from-destructive to-destructive/80 text-destructive-foreground hover:from-destructive/90 hover:to-destructive/70 shadow-md"
              onClick={() => handleReturn(note.id)}
              disabled={updateStatus.isPending}
            >
              <RotateCcw className="h-3.5 w-3.5" /> রিটার্ন
            </Button>
          </div>
        )}

        {/* Show return reason badge on returned notes */}
        {note.status === "returned" && note.return_reason && (
          <div className="space-y-1 px-2.5 py-1.5 rounded-lg bg-destructive/10 border border-destructive/20">
            <div className="flex items-center gap-1.5">
              <RotateCcw className="h-3 w-3 text-destructive" />
              <span className="text-xs font-medium text-destructive">{note.return_reason}</span>
            </div>
            {note.return_note && (
              <p className="text-xs text-muted-foreground pl-4.5">📝 {note.return_note}</p>
            )}
          </div>
        )}

        {note.resolved_at && (
          <p className="text-xs text-muted-foreground">
            {note.status === "delivered" ? "✅" : "🔄"} {format(new Date(note.resolved_at), "dd MMM yyyy, hh:mm a")}
          </p>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="min-h-screen mesh-bg">
      {/* Background blobs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-10%] right-[-10%] w-[400px] h-[400px] rounded-full bg-primary/[0.05] animate-blob" />
        <div className="absolute bottom-[-10%] left-[-5%] w-[350px] h-[350px] rounded-full bg-accent/[0.05] animate-blob" style={{ animationDelay: "4s" }} />
      </div>

      {/* Header */}
      <header className="sticky top-0 z-50 glass-strong border-b border-white/20">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-2 group">
              <ArrowLeft className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
              <div className="relative">
                <img src={logo} alt="Quick-Shop" className="h-8 w-8 relative z-10" />
                <div className="absolute inset-0 bg-primary/20 rounded-full blur-lg" />
              </div>
            </Link>
            <div className="flex items-center gap-2">
              <div className="relative p-1.5 rounded-xl bg-gradient-to-br from-primary/20 to-accent/20">
                <Truck className="h-5 w-5 text-primary" />
                <div className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-success animate-pulse" />
              </div>
              <h1 className="text-xl font-bold gradient-text">কুরিয়ার নোট</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground hidden sm:block">
              {profile?.name || user?.email}
              {isAdmin && <span className="ml-1 text-primary font-medium">(অ্যাডমিন)</span>}
            </span>
            {isAdmin && (
              <>
                <Button variant="ghost" size="icon" onClick={() => navigate("/dashboard")} title="ড্যাশবোর্ড">
                  <LayoutDashboard className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => navigate("/users")} title="ইউজার ম্যানেজমেন্ট">
                  <Users className="h-4 w-4" />
                </Button>
              </>
            )}
            <ThemeToggle />
            <Button variant="ghost" size="icon" onClick={signOut} title="লগআউট">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-2xl space-y-4 relative z-10">
        {/* Search + Create */}
        <div className="flex gap-2 animate-slide-up">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="tel"
              placeholder="নম্বর দিয়ে সার্চ করুন..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (searchQuery.trim()) {
                  const allNotes = [...pendingNotes, ...deliveredNotes, ...returnedNotes];
                  const matched = allNotes.filter((n) => n.customer_phone.includes(searchQuery.trim()));
                  if (matched.length === 1) {
                    setViewNote(matched[0]);
                    setViewDialogOpen(true);
                  } else if (matched.length > 1) {
                    setSearchResultNotes(matched);
                    setSearchResultDialogOpen(true);
                  }
                  }
                }
              }}
              className="pl-9 input-glow bg-white/50 border-white/40"
              maxLength={11}
            />
          </div>
          <Button onClick={() => setDialogOpen(true)} className="gap-1.5 shrink-0 gradient-btn rounded-xl animate-pulse-glow">
            <Plus className="h-4 w-4" /> নতুন নোট
          </Button>
        </div>

        {/* Provider Toggle */}
        <div className="flex gap-2 animate-slide-up" style={{ animationDelay: "0.05s" }}>
          <Button
            variant={courierProvider === "steadfast" ? "default" : "outline"}
            size="sm"
            className={cn(
              "flex-1 rounded-xl transition-all font-medium",
              courierProvider === "steadfast"
                ? "bg-gradient-to-r from-primary to-accent text-white shadow-md"
                : "glass border-white/30"
            )}
            onClick={() => setCourierProvider("steadfast")}
          >
            🚚 স্টেডফাস্ট
          </Button>
          <Button
            variant={courierProvider === "pathao" ? "default" : "outline"}
            size="sm"
            className={cn(
              "flex-1 rounded-xl transition-all font-medium",
              courierProvider === "pathao"
                ? "bg-gradient-to-r from-primary to-accent text-white shadow-md"
                : "glass border-white/30"
            )}
            onClick={() => setCourierProvider("pathao")}
          >
            📦 পাঠাও
          </Button>
        </div>

        <Tabs defaultValue="pending" className="space-y-4 animate-slide-up" style={{ animationDelay: "0.1s" }}>
          <TabsList className="grid grid-cols-4 w-full glass-strong border-white/30 p-1 rounded-2xl">
            <TabsTrigger value="pending" className="gap-1 rounded-xl data-[state=active]:bg-gradient-to-r data-[state=active]:from-primary data-[state=active]:to-accent data-[state=active]:text-white data-[state=active]:shadow-md transition-all">
              <AlertCircle className="h-3.5 w-3.5" /> পেন্ডিং ({filteredPending.length})
            </TabsTrigger>
            <TabsTrigger value="delivered" className="gap-1 rounded-xl data-[state=active]:bg-gradient-to-r data-[state=active]:from-success data-[state=active]:to-success/80 data-[state=active]:text-white data-[state=active]:shadow-md transition-all">
              <CheckCircle2 className="h-3.5 w-3.5" /> ডেলিভারি
            </TabsTrigger>
            <TabsTrigger value="returned" className="gap-1 rounded-xl data-[state=active]:bg-gradient-to-r data-[state=active]:from-destructive data-[state=active]:to-destructive/80 data-[state=active]:text-white data-[state=active]:shadow-md transition-all">
              <RotateCcw className="h-3.5 w-3.5" /> রিটার্ন
            </TabsTrigger>
            <TabsTrigger value="activity" className="gap-1 rounded-xl data-[state=active]:bg-gradient-to-r data-[state=active]:from-primary data-[state=active]:to-primary/80 data-[state=active]:text-white data-[state=active]:shadow-md transition-all">
              <Activity className="h-3.5 w-3.5" /> লগ
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pending" className="space-y-3">
            {filteredPending.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">{searchQuery ? "কোনো মিল পাওয়া যায়নি" : "কোনো পেন্ডিং নোট নেই"}</p>
            ) : (
              filteredPending.map((note) => <NoteCard key={note.id} note={note} showActions />)
            )}
          </TabsContent>

          <TabsContent value="delivered" className="space-y-3">
            <DateFilter date={deliveryDate} onSelect={(d) => d && setDeliveryDate(d)} />
            {filteredDelivered.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">{searchQuery ? "কোনো মিল পাওয়া যায়নি" : "এই তারিখে কোনো ডেলিভারি নেই"}</p>
            ) : (
              filteredDelivered.map((note) => <NoteCard key={note.id} note={note} />)
            )}
          </TabsContent>

          <TabsContent value="returned" className="space-y-3">
            <div className="flex flex-wrap gap-2 items-center">
              <DateFilter date={returnDate} onSelect={(d) => d && setReturnDate(d)} />
              <Select value={returnReasonFilter} onValueChange={setReturnReasonFilter}>
                <SelectTrigger className="w-[180px] glass border-white/30 text-sm h-9">
                  <SelectValue placeholder="সব কারণ" />
                </SelectTrigger>
                <SelectContent className="glass-strong">
                  <SelectItem value="all">সব কারণ</SelectItem>
                  {RETURN_REASONS.map((reason) => (
                    <SelectItem key={reason} value={reason}>{reason}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* Return reason chart & summary */}
            {returnedNotes.length > 0 && (() => {
              const chartData = RETURN_REASONS.map((reason) => ({
                name: reason,
                count: returnedNotes.filter((n) => n.return_reason === reason).length,
              })).filter((d) => d.count > 0);
              const COLORS = ["hsl(var(--destructive))", "hsl(var(--primary))", "hsl(var(--accent))", "hsl(var(--warning, 38 92% 50%))", "hsl(var(--muted-foreground))"];
              return (
                <div className="space-y-3">
                  <Card className="glass border-white/30 overflow-hidden">
                    <CardContent className="p-4">
                      <h4 className="text-sm font-semibold text-foreground mb-3">রিটার্ন কারণ বিশ্লেষণ</h4>
                      <ResponsiveContainer width="100%" height={180}>
                        <BarChart data={chartData} layout="vertical" margin={{ left: 0, right: 16, top: 0, bottom: 0 }}>
                          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                          <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11 }} />
                          <Tooltip
                            contentStyle={{ borderRadius: 12, border: "none", boxShadow: "0 4px 20px rgba(0,0,0,0.15)" }}
                            formatter={(value: number) => [`${value}টি`, "রিটার্ন"]}
                          />
                          <Bar dataKey="count" radius={[0, 8, 8, 0]} cursor="pointer" onClick={(data) => setReturnReasonFilter(returnReasonFilter === data.name ? "all" : data.name)}>
                            {chartData.map((_, index) => (
                              <Cell key={index} fill={COLORS[index % COLORS.length]} opacity={returnReasonFilter === "all" || returnReasonFilter === chartData[index].name ? 1 : 0.3} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                      <p className="text-xs text-muted-foreground text-center mt-2">মোট রিটার্ন: {returnedNotes.length}টি</p>
                    </CardContent>
                  </Card>
                </div>
              );
            })()}
            {filteredReturned.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">{searchQuery || returnReasonFilter !== "all" ? "কোনো মিল পাওয়া যায়নি" : "এই তারিখে কোনো রিটার্ন নেই"}</p>
            ) : (
              filteredReturned.map((note) => <NoteCard key={note.id} note={note} />)
            )}
          </TabsContent>

          <TabsContent value="activity" className="space-y-3">
            <ActivityLog />
          </TabsContent>
        </Tabs>
      </main>

      {/* Create Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md glass-strong border-white/30 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="gradient-text">নতুন নোট তৈরি করুন</DialogTitle>
            <DialogDescription>কাস্টমারের তথ্য ও সমস্যা লিখুন</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">কুরিয়ার সার্ভিস</label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={newNoteProvider === "steadfast" ? "default" : "outline"}
                  size="sm"
                  className={cn(
                    "flex-1 rounded-xl transition-all",
                    newNoteProvider === "steadfast"
                      ? "bg-gradient-to-r from-primary to-accent text-white shadow-md"
                      : "glass border-white/30"
                  )}
                  onClick={() => setNewNoteProvider("steadfast")}
                >
                  🚚 স্টেডফাস্ট
                </Button>
                <Button
                  type="button"
                  variant={newNoteProvider === "pathao" ? "default" : "outline"}
                  size="sm"
                  className={cn(
                    "flex-1 rounded-xl transition-all",
                    newNoteProvider === "pathao"
                      ? "bg-gradient-to-r from-primary to-accent text-white shadow-md"
                      : "glass border-white/30"
                  )}
                  onClick={() => setNewNoteProvider("pathao")}
                >
                  📦 পাঠাও
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">কাস্টমার নম্বর ও নাম</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input type="tel" placeholder="01XXXXXXXXX" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} maxLength={11} className="pl-9 input-glow bg-white/50 border-white/40" />
                </div>
                <div className="relative flex-1">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="কাস্টমার নাম (ঐচ্ছিক)" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="pl-9 input-glow bg-white/50 border-white/40" />
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">সমস্যা</label>
              <Textarea placeholder="কি সমস্যা তা লিখুন..." value={issue} onChange={(e) => setIssue(e.target.value)} rows={3} className="input-glow bg-white/50 border-white/40" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">রাইডার অ্যাটেম্পট</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((num) => (
                  <Button
                    key={num}
                    type="button"
                    size="sm"
                    variant={attemptCount === num ? "default" : "outline"}
                    className={cn(
                      "flex-1 rounded-xl transition-all font-bold",
                      attemptCount === num
                        ? num >= 3
                          ? "bg-destructive text-destructive-foreground shadow-md"
                          : "bg-gradient-to-r from-primary to-accent text-white shadow-md"
                        : "glass border-white/30"
                    )}
                    onClick={() => setAttemptCount(num)}
                  >
                    {num}
                  </Button>
                ))}
              </div>
            </div>

            {/* Inline status marking */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">স্ট্যাটাস মার্ক করুন</label>
              <div className="flex gap-2">
                {[
                  { val: "pending", label: "⏳ পেন্ডিং", cls: "glass border-white/30", active: "bg-primary/20 border-primary/40 text-primary" },
                  { val: "delivered", label: "✅ ডেলিভারি", cls: "glass border-white/30", active: "bg-success/20 border-success/40 text-success" },
                  { val: "returned", label: "🔄 রিটার্ন", cls: "glass border-white/30", active: "bg-destructive/20 border-destructive/40 text-destructive" },
                ].map(({ val, label, cls, active }) => (
                  <Button
                    key={val}
                    type="button"
                    size="sm"
                    variant="outline"
                    className={cn("flex-1 rounded-xl text-xs transition-all border", inlineStatus === val ? active : cls)}
                    onClick={() => { setInlineStatus(val as typeof inlineStatus); setInlineReturnReason(""); setInlineReturnNote(""); }}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              {inlineStatus === "returned" && (
                <div className="space-y-2 mt-2">
                  <div className="flex flex-wrap gap-1.5">
                    {RETURN_REASONS.map((reason) => (
                      <button
                        key={reason}
                        type="button"
                        className={cn(
                          "text-xs px-2.5 py-1 rounded-full border transition-all",
                          inlineReturnReason === reason
                            ? "bg-destructive text-destructive-foreground border-destructive"
                            : "glass border-white/30 text-muted-foreground hover:border-destructive/30"
                        )}
                        onClick={() => setInlineReturnReason(reason)}
                      >
                        {reason}
                      </button>
                    ))}
                  </div>
                  <Input
                    placeholder="অতিরিক্ত নোট (ঐচ্ছিক)"
                    value={inlineReturnNote}
                    onChange={(e) => setInlineReturnNote(e.target.value)}
                    className="text-sm bg-white/50 border-white/40"
                  />
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleCreate} disabled={createNote.isPending} className="w-full gradient-btn rounded-xl">
              {createNote.isPending ? "তৈরি হচ্ছে..." : "নোট তৈরি করুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-md glass-strong border-white/30 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="gradient-text">নোট এডিট করুন</DialogTitle>
            <DialogDescription>তথ্য পরিবর্তন করে সেভ করুন</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {/* Call count indicator */}
            <div className={cn(
              "flex items-center gap-2 p-3 rounded-xl border",
              (editNote?.edit_count || 0) >= 2
                ? "bg-destructive/10 border-destructive/30"
                : "bg-accent/10 border-accent/30"
            )}>
              <div className={cn(
                "flex items-center justify-center h-8 w-8 rounded-full font-bold text-sm",
                (editNote?.edit_count || 0) >= 2
                  ? "bg-destructive text-destructive-foreground"
                  : "bg-primary text-primary-foreground"
              )}>
                {(editNote?.edit_count || 0) + 1}
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  📞 {(editNote?.edit_count || 0) + 1}ম কল
                </p>
                <p className="text-xs text-muted-foreground">
                  সেভ করলে {(editNote?.edit_count || 0) + 1}ম কল হিসেবে গণ্য হবে
                </p>
              </div>
              <div className="ml-auto">
                <div className="h-5 w-5 rounded-md bg-primary flex items-center justify-center">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary-foreground" />
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">কাস্টমার নম্বর ও নাম</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input type="tel" placeholder="01XXXXXXXXX" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} maxLength={11} className="pl-9 input-glow bg-white/50 border-white/40" />
                </div>
                <div className="relative flex-1">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="কাস্টমার নাম (ঐচ্ছিক)" value={editName} onChange={(e) => setEditName(e.target.value)} className="pl-9 input-glow bg-white/50 border-white/40" />
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">সমস্যা</label>
              <Textarea placeholder="কি সমস্যা তা লিখুন..." value={editIssue} onChange={(e) => setEditIssue(e.target.value)} rows={3} className="input-glow bg-white/50 border-white/40" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">রাইডার অ্যাটেম্পট</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((num) => (
                  <Button
                    key={num}
                    type="button"
                    size="sm"
                    variant={editAttemptCount === num ? "default" : "outline"}
                    className={cn(
                      "flex-1 rounded-xl transition-all font-bold",
                      editAttemptCount === num
                        ? num >= 3
                          ? "bg-destructive text-destructive-foreground shadow-md"
                          : "bg-gradient-to-r from-primary to-accent text-white shadow-md"
                        : "glass border-white/30"
                    )}
                    onClick={() => setEditAttemptCount(num)}
                  >
                    {num}
                  </Button>
                ))}
              </div>
            </div>

            {/* Inline status marking in edit */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">স্ট্যাটাস পরিবর্তন করুন</label>
              <div className="flex gap-2">
                {[
                  { val: "pending", label: "⏳ পেন্ডিং", active: "bg-primary/20 border-primary/40 text-primary" },
                  { val: "delivered", label: "✅ ডেলিভারি", active: "bg-success/20 border-success/40 text-success" },
                  { val: "returned", label: "🔄 রিটার্ন", active: "bg-destructive/20 border-destructive/40 text-destructive" },
                ].map(({ val, label, active }) => (
                  <Button
                    key={val}
                    type="button"
                    size="sm"
                    variant="outline"
                    className={cn("flex-1 rounded-xl text-xs transition-all border", editInlineStatus === val ? active : "glass border-white/30")}
                    onClick={() => { setEditInlineStatus(val as typeof editInlineStatus); setEditInlineReturnReason(""); setEditInlineReturnNote(""); }}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              {editInlineStatus === "returned" && (
                <div className="space-y-2 mt-2">
                  <div className="flex flex-wrap gap-1.5">
                    {RETURN_REASONS.map((reason) => (
                      <button
                        key={reason}
                        type="button"
                        className={cn(
                          "text-xs px-2.5 py-1 rounded-full border transition-all",
                          editInlineReturnReason === reason
                            ? "bg-destructive text-destructive-foreground border-destructive"
                            : "glass border-white/30 text-muted-foreground hover:border-destructive/30"
                        )}
                        onClick={() => setEditInlineReturnReason(reason)}
                      >
                        {reason}
                      </button>
                    ))}
                  </div>
                  <Input
                    placeholder="অতিরিক্ত নোট (ঐচ্ছিক)"
                    value={editInlineReturnNote}
                    onChange={(e) => setEditInlineReturnNote(e.target.value)}
                    className="text-sm bg-white/50 border-white/40"
                  />
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleEdit} disabled={editNoteMutation.isPending} className="w-full gradient-btn rounded-xl">
              {editNoteMutation.isPending ? "আপডেট হচ্ছে..." : "সেভ করুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Dialog */}
      <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto glass-strong border-white/30 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="gradient-text">নোট বিস্তারিত</DialogTitle>
            <DialogDescription>নোটের সম্পূর্ণ তথ্য ও এডিট হিস্টোরি</DialogDescription>
          </DialogHeader>
          {viewNote && (
            <div className="space-y-4">
              <div className="space-y-2 p-3 rounded-xl glass">
                <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <Phone className="h-4 w-4 text-primary" /> {viewNote.customer_phone}
                </div>
                <p className="text-sm text-foreground">{viewNote.issue}</p>
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  {viewNote.created_by && (
                    <span className="flex items-center gap-1"><User className="h-3 w-3" /> তৈরি করেছেন: <span className="font-medium text-primary">{allProfiles[viewNote.created_by] || "অজানা"}</span></span>
                  )}
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> তৈরি: {format(new Date(viewNote.created_at), "dd MMM yyyy, hh:mm a")}</span>
                  {viewNote.updated_at && (
                    <span className="flex items-center gap-1"><Pencil className="h-3 w-3" /> শেষ এডিট: {format(new Date(viewNote.updated_at), "dd MMM yyyy, hh:mm a")}</span>
                  )}
                  <span className="flex items-center gap-1"><Hash className="h-3 w-3" /> এডিট সংখ্যা: {viewNote.edit_count}</span>
                </div>
              </div>

              {editHistory.length > 0 && (
                <>
                  <Separator />
                  <div className="space-y-3">
                    <h4 className="text-sm font-semibold text-foreground">এডিট হিস্টোরি</h4>
                    {editHistory.map((edit) => (
                      <div key={edit.id} className="p-3 rounded-xl glass space-y-1.5">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {format(new Date(edit.edited_at), "dd MMM yyyy, hh:mm:ss a")}
                          </p>
                          {edit.edited_by && (
                            <p className="text-xs text-primary flex items-center gap-1 font-medium">
                              <User className="h-3 w-3" /> {allProfiles[edit.edited_by] || "অজানা"}
                            </p>
                          )}
                        </div>
                        {edit.old_customer_phone !== edit.new_customer_phone && (
                          <p className="text-xs text-muted-foreground">
                            📞 <span className="line-through">{edit.old_customer_phone}</span> → <span className="font-medium text-foreground">{edit.new_customer_phone}</span>
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          📝 <span className="line-through">{edit.old_issue}</span>
                        </p>
                        <p className="text-xs font-medium text-foreground">→ {edit.new_issue}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {editHistory.length === 0 && viewNote.edit_count === 0 && (
                <p className="text-center text-sm text-muted-foreground py-4">এই নোটটি এখনো এডিট করা হয়নি</p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Return Reason Dialog */}
      <Dialog open={returnReasonDialogOpen} onOpenChange={setReturnReasonDialogOpen}>
        <DialogContent className="max-w-sm glass-strong border-white/30 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="gradient-text">রিটার্নের কারণ</DialogTitle>
            <DialogDescription>রিটার্নের কারণ সিলেক্ট করুন</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {RETURN_REASONS.map((reason) => (
              <Button
                key={reason}
                type="button"
                variant={selectedReturnReason === reason ? "default" : "outline"}
                className={cn(
                  "w-full justify-start rounded-xl transition-all text-sm",
                  selectedReturnReason === reason
                    ? "bg-destructive text-destructive-foreground shadow-md"
                    : "glass border-white/30"
                )}
                onClick={() => setSelectedReturnReason(reason)}
              >
                {selectedReturnReason === reason ? "✓ " : ""}{reason}
              </Button>
            ))}
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">অতিরিক্ত নোট (ঐচ্ছিক)</label>
            <Textarea
              placeholder="বিস্তারিত কারণ লিখুন..."
              value={returnNote}
              onChange={(e) => setReturnNote(e.target.value)}
              rows={2}
              className="input-glow bg-white/50 border-white/40 text-sm"
            />
          </div>
          <DialogFooter>
            <Button
              onClick={confirmReturn}
              disabled={!selectedReturnReason || updateStatus.isPending}
              className="w-full bg-gradient-to-r from-destructive to-destructive/80 text-destructive-foreground rounded-xl"
            >
              {updateStatus.isPending ? "প্রসেসিং..." : "রিটার্ন করুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Search Results Dialog */}
      <Dialog open={searchResultDialogOpen} onOpenChange={setSearchResultDialogOpen}>
        <DialogContent className="glass max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>সার্চ রেজাল্ট ({searchResultNotes.length}টি)</DialogTitle>
            <DialogDescription>নম্বর: {searchQuery}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {searchResultNotes.map((note) => (
              <Card
                key={note.id}
                className="cursor-pointer hover:bg-accent/50 transition-colors border-white/30"
                onClick={() => {
                  setSearchResultDialogOpen(false);
                  setViewNote(note);
                  setViewDialogOpen(true);
                }}
              >
                <CardContent className="p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm">{note.customer_phone}</span>
                    <span className={cn(
                      "text-xs px-2 py-0.5 rounded-full",
                      note.status === "pending" ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400" :
                      note.status === "delivered" ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" :
                      "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
                    )}>
                      {note.status === "pending" ? "পেন্ডিং" : note.status === "delivered" ? "ডেলিভারি" : "রিটার্ন"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">{note.issue}</p>
                  <p className="text-xs text-muted-foreground">{format(new Date(note.created_at), "dd MMM yyyy")}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      {/* Floating Chat Messenger */}
      {user && (
        <ChatMessenger
          currentUserId={user.id}
          currentUserRole={role}
        />
      )}
    </div>
  );
};

export default Notes;
