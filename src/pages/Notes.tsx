import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { bn } from "date-fns/locale";
import { CalendarIcon, Plus, CheckCircle2, RotateCcw, Phone, AlertCircle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
}

const Notes = () => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [customerPhone, setCustomerPhone] = useState("");
  const [issue, setIssue] = useState("");
  const [deliveryDate, setDeliveryDate] = useState<Date>(new Date());
  const [returnDate, setReturnDate] = useState<Date>(new Date());
  const { toast } = useToast();
  const queryClient = useQueryClient();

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

  const handleCreate = () => {
    if (!customerPhone.trim() || !issue.trim()) {
      toast({ title: "সব ফিল্ড পূরণ করুন", variant: "destructive" });
      return;
    }
    createNote.mutate();
  };

  const DateFilter = ({ date, onSelect, label }: { date: Date; onSelect: (d: Date | undefined) => void; label: string }) => (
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
        {showActions && (
          <div className="flex gap-2 pt-1">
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

      <main className="container mx-auto px-4 py-6 max-w-2xl space-y-6">
        {/* Create Button */}
        <Button onClick={() => setDialogOpen(true)} className="w-full gap-2 h-12 text-base font-semibold">
          <Plus className="h-5 w-5" /> নতুন নোট তৈরি করুন
        </Button>

        <Tabs defaultValue="pending" className="space-y-4">
          <TabsList className="grid grid-cols-3 w-full">
            <TabsTrigger value="pending" className="gap-1">
              <AlertCircle className="h-3.5 w-3.5" /> পেন্ডিং ({pendingNotes.length})
            </TabsTrigger>
            <TabsTrigger value="delivered" className="gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" /> ডেলিভারি
            </TabsTrigger>
            <TabsTrigger value="returned" className="gap-1">
              <RotateCcw className="h-3.5 w-3.5" /> রিটার্ন
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pending" className="space-y-3">
            {pendingNotes.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">কোনো পেন্ডিং নোট নেই</p>
            ) : (
              pendingNotes.map((note) => <NoteCard key={note.id} note={note} showActions />)
            )}
          </TabsContent>

          <TabsContent value="delivered" className="space-y-3">
            <DateFilter date={deliveryDate} onSelect={(d) => d && setDeliveryDate(d)} label="ডেলিভারি তারিখ" />
            {deliveredNotes.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">এই তারিখে কোনো ডেলিভারি নেই</p>
            ) : (
              deliveredNotes.map((note) => <NoteCard key={note.id} note={note} />)
            )}
          </TabsContent>

          <TabsContent value="returned" className="space-y-3">
            <DateFilter date={returnDate} onSelect={(d) => d && setReturnDate(d)} label="রিটার্ন তারিখ" />
            {returnedNotes.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">এই তারিখে কোনো রিটার্ন নেই</p>
            ) : (
              returnedNotes.map((note) => <NoteCard key={note.id} note={note} />)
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
              <Input
                type="tel"
                placeholder="01XXXXXXXXX"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                maxLength={11}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">সমস্যা</label>
              <Textarea
                placeholder="কি সমস্যা তা লিখুন..."
                value={issue}
                onChange={(e) => setIssue(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleCreate} disabled={createNote.isPending} className="w-full">
              {createNote.isPending ? "তৈরি হচ্ছে..." : "নোট তৈরি করুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Notes;
