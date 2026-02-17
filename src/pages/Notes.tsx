import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { CalendarIcon, Plus, CheckCircle2, RotateCcw, Phone, AlertCircle, ArrowLeft, Eye, Pencil, Clock, Hash, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Link } from "react-router-dom";
import logo from "@/assets/logo.png";

interface CourierNote {
  id: string;
  customer_phone: string;
  issue: string;
  status: string;
  resolved_at: string | null;
  created_at: string;
  updated_at: string | null;
  edit_count: number;
}

interface NoteEdit {
  id: string;
  note_id: string;
  old_issue: string;
  new_issue: string;
  old_customer_phone: string;
  new_customer_phone: string;
  edited_at: string;
}

const Notes = () => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [customerPhone, setCustomerPhone] = useState("");
  const [issue, setIssue] = useState("");
  const [deliveryDate, setDeliveryDate] = useState<Date>(new Date());
  const [returnDate, setReturnDate] = useState<Date>(new Date());

  // View/Edit states
  const [viewNote, setViewNote] = useState<CourierNote | null>(null);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [editNote, setEditNote] = useState<CourierNote | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editPhone, setEditPhone] = useState("");
  const [editIssue, setEditIssue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const { toast } = useToast();
  const queryClient = useQueryClient();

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

  // Fetch pending notes
  const { data: pendingNotes = [] } = useQuery({
    queryKey: ["courier-notes", "pending"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courier_notes")
        .select("*")
        .eq("status", "pending")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as CourierNote[];
    },
  });

  // Fetch delivered notes by date
  const { data: deliveredNotes = [] } = useQuery({
    queryKey: ["courier-notes", "delivered", format(deliveryDate, "yyyy-MM-dd")],
    queryFn: async () => {
      const dayStart = new Date(deliveryDate);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(deliveryDate);
      dayEnd.setHours(23, 59, 59, 999);
      const { data, error } = await supabase
        .from("courier_notes")
        .select("*")
        .eq("status", "delivered")
        .gte("resolved_at", dayStart.toISOString())
        .lte("resolved_at", dayEnd.toISOString())
        .order("resolved_at", { ascending: false });
      if (error) throw error;
      return data as CourierNote[];
    },
  });

  // Fetch returned notes by date
  const { data: returnedNotes = [] } = useQuery({
    queryKey: ["courier-notes", "returned", format(returnDate, "yyyy-MM-dd")],
    queryFn: async () => {
      const dayStart = new Date(returnDate);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(returnDate);
      dayEnd.setHours(23, 59, 59, 999);
      const { data, error } = await supabase
        .from("courier_notes")
        .select("*")
        .eq("status", "returned")
        .gte("resolved_at", dayStart.toISOString())
        .lte("resolved_at", dayEnd.toISOString())
        .order("resolved_at", { ascending: false });
      if (error) throw error;
      return data as CourierNote[];
    },
  });

  // Filter by search query
  const filterByPhone = (notes: CourierNote[]) => {
    if (!searchQuery.trim()) return notes;
    return notes.filter((n) => n.customer_phone.includes(searchQuery.trim()));
  };
  const filteredPending = filterByPhone(pendingNotes);
  const filteredDelivered = filterByPhone(deliveredNotes);
  const filteredReturned = filterByPhone(returnedNotes);

  // Create note mutation
  const createNote = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("courier_notes").insert({
        customer_phone: customerPhone.trim(),
        issue: issue.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["courier-notes"] });
      setDialogOpen(false);
      setCustomerPhone("");
      setIssue("");
      toast({ title: "নোট তৈরি হয়েছে ✅" });
    },
    onError: () => {
      toast({ title: "সমস্যা হয়েছে", variant: "destructive" });
    },
  });

  // Update status mutation
  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase
        .from("courier_notes")
        .update({ status, resolved_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["courier-notes"] });
    },
  });

  // Edit note mutation
  const editNoteMutation = useMutation({
    mutationFn: async () => {
      if (!editNote) return;
      // Save edit history
      const { error: histError } = await supabase.from("courier_note_edits").insert({
        note_id: editNote.id,
        old_issue: editNote.issue,
        new_issue: editIssue.trim(),
        old_customer_phone: editNote.customer_phone,
        new_customer_phone: editPhone.trim(),
      });
      if (histError) throw histError;

      // Update the note
      const { error } = await supabase
        .from("courier_notes")
        .update({
          customer_phone: editPhone.trim(),
          issue: editIssue.trim(),
          updated_at: new Date().toISOString(),
          edit_count: (editNote.edit_count || 0) + 1,
        })
        .eq("id", editNote.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["courier-notes"] });
      setEditDialogOpen(false);
      setEditNote(null);
      toast({ title: "নোট আপডেট হয়েছে ✅" });
    },
    onError: () => {
      toast({ title: "সমস্যা হয়েছে", variant: "destructive" });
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
    setEditIssue(note.issue);
    setEditDialogOpen(true);
  };

  const openView = (note: CourierNote) => {
    setViewNote(note);
    setViewDialogOpen(true);
  };

  const DateFilter = ({ date, onSelect }: { date: Date; onSelect: (d: Date | undefined) => void }) => (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="gap-2 text-sm">
          <CalendarIcon className="h-4 w-4" />
          {format(date, "dd MMM yyyy")}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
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

  const NoteCard = ({ note, showActions }: { note: CourierNote; showActions?: boolean }) => (
    <Card className="border shadow-sm">
      <CardContent className="p-4 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Phone className="h-3.5 w-3.5 text-primary" />
            {note.customer_phone}
          </div>
          <span className="text-xs text-muted-foreground">
            {format(new Date(note.created_at), "dd MMM, hh:mm a")}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">{note.issue}</p>

        {/* Edit info badge */}
        {note.edit_count > 0 && (
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            <Pencil className="h-3 w-3" /> {note.edit_count}বার এডিট হয়েছে
          </p>
        )}

        {/* View & Edit buttons */}
        <div className="flex gap-2 pt-1">
          <Button size="sm" variant="outline" className="gap-1 flex-1" onClick={() => openView(note)}>
            <Eye className="h-3.5 w-3.5" /> ভিউ
          </Button>
          <Button size="sm" variant="outline" className="gap-1 flex-1" onClick={() => openEdit(note)}>
            <Pencil className="h-3.5 w-3.5" /> এডিট
          </Button>
        </div>

        {showActions && (
          <div className="flex gap-2">
            <Button
              size="sm"
              className="bg-success hover:bg-success/90 text-success-foreground gap-1 flex-1"
              onClick={() => updateStatus.mutate({ id: note.id, status: "delivered" })}
              disabled={updateStatus.isPending}
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> ডেলিভারি
            </Button>
            <Button
              size="sm"
              variant="destructive"
              className="gap-1 flex-1"
              onClick={() => updateStatus.mutate({ id: note.id, status: "returned" })}
              disabled={updateStatus.isPending}
            >
              <RotateCcw className="h-3.5 w-3.5" /> রিটার্ন
            </Button>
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
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-gradient-to-r from-primary/10 to-primary/5">
        <div className="container mx-auto px-4 py-4 flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2">
            <ArrowLeft className="h-5 w-5 text-muted-foreground" />
            <img src={logo} alt="Quick-Shop" className="h-8 w-8" />
          </Link>
          <h1 className="text-xl font-bold text-foreground">কুরিয়ার নোট</h1>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-2xl space-y-4">
        {/* Search + Create */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="tel"
              placeholder="নম্বর দিয়ে সার্চ করুন..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
              maxLength={11}
            />
          </div>
          <Button onClick={() => setDialogOpen(true)} className="gap-1.5 shrink-0">
            <Plus className="h-4 w-4" /> নতুন নোট
          </Button>
        </div>

        <Tabs defaultValue="pending" className="space-y-4">
          <TabsList className="grid grid-cols-3 w-full">
            <TabsTrigger value="pending" className="gap-1">
              <AlertCircle className="h-3.5 w-3.5" /> পেন্ডিং ({filteredPending.length})
            </TabsTrigger>
            <TabsTrigger value="delivered" className="gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" /> ডেলিভারি
            </TabsTrigger>
            <TabsTrigger value="returned" className="gap-1">
              <RotateCcw className="h-3.5 w-3.5" /> রিটার্ন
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
            <DateFilter date={returnDate} onSelect={(d) => d && setReturnDate(d)} />
            {filteredReturned.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">{searchQuery ? "কোনো মিল পাওয়া যায়নি" : "এই তারিখে কোনো রিটার্ন নেই"}</p>
            ) : (
              filteredReturned.map((note) => <NoteCard key={note.id} note={note} />)
            )}
          </TabsContent>
        </Tabs>
      </main>

      {/* Create Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>নতুন নোট তৈরি করুন</DialogTitle>
            <DialogDescription>কাস্টমারের তথ্য ও সমস্যা লিখুন</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">কাস্টমার নম্বর</label>
              <Input type="tel" placeholder="01XXXXXXXXX" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} maxLength={11} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">সমস্যা</label>
              <Textarea placeholder="কি সমস্যা তা লিখুন..." value={issue} onChange={(e) => setIssue(e.target.value)} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleCreate} disabled={createNote.isPending} className="w-full">
              {createNote.isPending ? "তৈরি হচ্ছে..." : "নোট তৈরি করুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>নোট এডিট করুন</DialogTitle>
            <DialogDescription>তথ্য পরিবর্তন করে সেভ করুন</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">কাস্টমার নম্বর</label>
              <Input type="tel" placeholder="01XXXXXXXXX" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} maxLength={11} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">সমস্যা</label>
              <Textarea placeholder="কি সমস্যা তা লিখুন..." value={editIssue} onChange={(e) => setEditIssue(e.target.value)} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleEdit} disabled={editNoteMutation.isPending} className="w-full">
              {editNoteMutation.isPending ? "আপডেট হচ্ছে..." : "সেভ করুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Dialog */}
      <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>নোট বিস্তারিত</DialogTitle>
            <DialogDescription>নোটের সম্পূর্ণ তথ্য ও এডিট হিস্টোরি</DialogDescription>
          </DialogHeader>
          {viewNote && (
            <div className="space-y-4">
              {/* Current info */}
              <div className="space-y-2 p-3 rounded-lg bg-secondary/50">
                <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <Phone className="h-4 w-4 text-primary" /> {viewNote.customer_phone}
                </div>
                <p className="text-sm text-foreground">{viewNote.issue}</p>
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> তৈরি: {format(new Date(viewNote.created_at), "dd MMM yyyy, hh:mm a")}</span>
                  {viewNote.updated_at && (
                    <span className="flex items-center gap-1"><Pencil className="h-3 w-3" /> শেষ এডিট: {format(new Date(viewNote.updated_at), "dd MMM yyyy, hh:mm a")}</span>
                  )}
                  <span className="flex items-center gap-1"><Hash className="h-3 w-3" /> এডিট সংখ্যা: {viewNote.edit_count}</span>
                </div>
              </div>

              {/* Edit History */}
              {editHistory.length > 0 && (
                <>
                  <Separator />
                  <div className="space-y-3">
                    <h4 className="text-sm font-semibold text-foreground">এডিট হিস্টোরি</h4>
                    {editHistory.map((edit, i) => (
                      <div key={edit.id} className="p-3 rounded-lg border bg-card space-y-1.5">
                        <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {format(new Date(edit.edited_at), "dd MMM yyyy, hh:mm:ss a")}
                        </p>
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
    </div>
  );
};

export default Notes;
