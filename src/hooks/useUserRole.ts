import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "admin" | "employee" | "rider_incharge";

export const useUserRole = (userId: string | undefined) => {
  const { data: role, isLoading } = useQuery({
    queryKey: ["user-role", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) throw error;
      return data?.role as AppRole | null;
    },
    enabled: !!userId,
  });

  return {
    role: role ?? "employee",
    isAdmin: role === "admin",
    isRiderIncharge: role === "rider_incharge",
    isLoading,
  };
};
