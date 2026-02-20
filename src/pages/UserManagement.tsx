import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, UserPlus, Shield, Users, Trash2, Crown, Bike, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { ThemeToggle } from "@/components/ThemeToggle";
import logo from "@/assets/logo.png";

type UserRow = { id: string; name: string; created_at: string; role: string };

const UserManagement = () => {
  const { user, loading: authLoading, signOut } = useAuth();
  const { isAdmin, isLoading: roleLoading } = useUserRole(user?.id);
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "employee" | "rider_incharge">("employee");

  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPassword, setEditPassword] = useState("");

  // Redirect if not admin
  if (!authLoading && !roleLoading && !isAdmin) {
    navigate("/notes");
    return null;
  }

  // Fetch all profiles with roles
  const { data: users = [], isLoading: usersLoading } = useQuery({
    queryKey: ["all-users-with-roles"],
    queryFn: async () => {
      const { data: profiles, error: pErr } = await supabase
        .from("profiles")
        .select("id, name, created_at")
        .order("created_at", { ascending: true });
      if (pErr) throw pErr;

      const { data: roles, error: rErr } = await supabase
        .from("user_roles")
        .select("user_id, role");
      if (rErr) throw rErr;

      const roleMap: Record<string, string> = {};
      roles?.forEach((r) => { roleMap[r.user_id] = r.role; });

      return (profiles || []).map((p) => ({
        ...p,
        role: roleMap[p.id] || "employee",
      })) as UserRow[];
    },
    enabled: !!user && isAdmin,
  });

  const createUserMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("create-user", {
        body: { email: newEmail.trim(), password: newPassword, name: newName.trim(), role: newRole },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-users-with-roles"] });
      setCreateDialogOpen(false);
      setNewEmail("");
      setNewPassword("");
      setNewName("");
      setNewRole("employee");
      toast({ title: "ইউজার তৈরি হয়েছে ✅" });
    },
    onError: (err: Error) => {
      toast({ title: "সমস্যা হয়েছে", description: err.message, variant: "destructive" });
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: "admin" | "employee" | "rider_incharge" }) => {
      await supabase.from("user_roles").delete().eq("user_id", userId);
      const { error } = await supabase.from("user_roles").insert({ user_id: userId, role });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-users-with-roles"] });
      toast({ title: "রোল আপডেট হয়েছে ✅" });
    },
    onError: () => {
      toast({ title: "রোল আপডেট করতে সমস্যা হয়েছে", variant: "destructive" });
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await supabase.functions.invoke("delete-user", {
        body: { userId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-users-with-roles"] });
      toast({ title: "ইউজার ডিলিট হয়েছে 🗑️" });
    },
    onError: (err: Error) => {
      toast({ title: "ডিলিট করতে সমস্যা", description: err.message, variant: "destructive" });
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: async () => {
      const body: { userId: string; name?: string; email?: string; password?: string } = { userId: editUser!.id };
      if (editName.trim()) body.name = editName.trim();
      if (editEmail.trim()) body.email = editEmail.trim();
      if (editPassword) body.password = editPassword;
      const { data, error } = await supabase.functions.invoke("update-user", { body });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-users-with-roles"] });
      setEditDialogOpen(false);
      setEditUser(null);
      setEditPassword("");
      toast({ title: "ইউজার আপডেট হয়েছে ✅" });
    },
    onError: (err: Error) => {
      toast({ title: "আপডেট করতে সমস্যা", description: err.message, variant: "destructive" });
    },
  });

  const openEditDialog = (u: UserRow) => {
    setEditUser(u);
    setEditName(u.name);
    setEditEmail("");
    setEditPassword("");
    setEditDialogOpen(true);
  };

  if (authLoading || roleLoading) {
    return (
      <div className="min-h-screen mesh-bg flex items-center justify-center">
        <p className="text-muted-foreground">লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!user) {
    navigate("/auth");
    return null;
  }

  return (
    <div className="min-h-screen mesh-bg">
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-10%] right-[-10%] w-[400px] h-[400px] rounded-full bg-primary/[0.05] animate-blob" />
        <div className="absolute bottom-[-10%] left-[-5%] w-[350px] h-[350px] rounded-full bg-accent/[0.05] animate-blob" style={{ animationDelay: "4s" }} />
      </div>

      <header className="sticky top-0 z-50 glass-strong border-b border-white/20">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/notes" className="flex items-center gap-2 group">
              <ArrowLeft className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
              <div className="relative">
                <img src={logo} alt="Quick-Shop" className="h-8 w-8 relative z-10" />
                <div className="absolute inset-0 bg-primary/20 rounded-full blur-lg" />
              </div>
            </Link>
            <div className="flex items-center gap-2">
              <div className="relative p-1.5 rounded-xl bg-gradient-to-br from-primary/20 to-accent/20">
                <Users className="h-5 w-5 text-primary" />
              </div>
              <h1 className="text-xl font-bold gradient-text">ইউজার ম্যানেজমেন্ট</h1>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 max-w-2xl space-y-4 relative z-10">
        <div className="flex justify-between items-center animate-slide-up">
          <h2 className="text-lg font-semibold text-foreground">সব ইউজার ({users.length})</h2>
          <Button onClick={() => setCreateDialogOpen(true)} className="gap-1.5 gradient-btn rounded-xl">
            <UserPlus className="h-4 w-4" /> নতুন ইউজার
          </Button>
        </div>

        {usersLoading ? (
          <p className="text-center text-muted-foreground py-8">লোড হচ্ছে...</p>
        ) : users.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">কোনো ইউজার নেই</p>
        ) : (
          <div className="space-y-3 animate-slide-up" style={{ animationDelay: "0.05s" }}>
            {users.map((u) => (
              <Card key={u.id} className="glass border-white/30 card-hover">
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {u.role === "admin" ? (
                        <Crown className="h-4 w-4 text-warning" />
                      ) : u.role === "rider_incharge" ? (
                        <Bike className="h-4 w-4 text-warning" />
                      ) : (
                        <Shield className="h-4 w-4 text-muted-foreground" />
                      )}
                      <span className="font-medium text-foreground">{u.name}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {u.role === "admin" ? "অ্যাডমিন" : u.role === "rider_incharge" ? "রাইডার ইনচার্জ" : "এমপ্লয়ি"}
                    </p>
                  </div>
                  {u.id !== user?.id && (
                    <div className="flex items-center gap-2">
                      <Select
                        value={u.role}
                        onValueChange={(val) => updateRoleMutation.mutate({ userId: u.id, role: val as "admin" | "employee" | "rider_incharge" })}
                      >
                        <SelectTrigger className="w-[140px] glass border-white/30">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="glass-strong">
                          <SelectItem value="employee">এমপ্লয়ি</SelectItem>
                          <SelectItem value="rider_incharge">রাইডার ইনচার্জ</SelectItem>
                          <SelectItem value="admin">অ্যাডমিন</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        size="icon"
                        variant="outline"
                        className="glass border-white/30"
                        onClick={() => openEditDialog(u)}
                        title="ইউজার এডিট"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="destructive"
                        onClick={() => deleteUserMutation.mutate(u.id)}
                        disabled={deleteUserMutation.isPending}
                        title="ইউজার ডিলিট"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>

      {/* Create User Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="max-w-md glass-strong border-white/30 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="gradient-text">নতুন ইউজার তৈরি</DialogTitle>
            <DialogDescription>ইমেইল, পাসওয়ার্ড ও রোল দিন</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">নাম</label>
              <Input placeholder="ইউজারের নাম" value={newName} onChange={(e) => setNewName(e.target.value)} className="input-glow bg-white/50 border-white/40" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">ইমেইল</label>
              <Input type="email" placeholder="user@example.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className="input-glow bg-white/50 border-white/40" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">পাসওয়ার্ড</label>
              <Input type="password" placeholder="কমপক্ষে ৬ অক্ষর" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="input-glow bg-white/50 border-white/40" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">রোল</label>
              <Select value={newRole} onValueChange={(v) => setNewRole(v as "admin" | "employee" | "rider_incharge")}>
                <SelectTrigger className="glass border-white/30">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="glass-strong">
                  <SelectItem value="employee">এমপ্লয়ি</SelectItem>
                  <SelectItem value="rider_incharge">রাইডার ইনচার্জ</SelectItem>
                  <SelectItem value="admin">অ্যাডমিন</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              onClick={() => createUserMutation.mutate()}
              disabled={createUserMutation.isPending || !newEmail.trim() || !newPassword || !newName.trim()}
              className="w-full gradient-btn rounded-xl"
            >
              {createUserMutation.isPending ? "তৈরি হচ্ছে..." : "ইউজার তৈরি করুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-md glass-strong border-white/30 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="gradient-text">ইউজার এডিট</DialogTitle>
            <DialogDescription>যা পরিবর্তন করতে চান তা লিখুন (খালি রাখলে পরিবর্তন হবে না)</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">নাম</label>
              <Input
                placeholder="নতুন নাম"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="input-glow bg-white/50 border-white/40"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">নতুন ইমেইল</label>
              <Input
                type="email"
                placeholder="নতুন ইমেইল (ঐচ্ছিক)"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="input-glow bg-white/50 border-white/40"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">নতুন পাসওয়ার্ড</label>
              <Input
                type="password"
                placeholder="নতুন পাসওয়ার্ড (ঐচ্ছিক)"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                className="input-glow bg-white/50 border-white/40"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditDialogOpen(false)}
              className="glass border-white/30"
            >
              বাতিল
            </Button>
            <Button
              onClick={() => updateUserMutation.mutate()}
              disabled={updateUserMutation.isPending}
              className="gradient-btn rounded-xl"
            >
              {updateUserMutation.isPending ? "আপডেট হচ্ছে..." : "আপডেট করুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default UserManagement;
