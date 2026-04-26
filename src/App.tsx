import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { SpeedInsights } from "@vercel/speed-insights/react";
import Index from "./pages/Index";
import Notes from "./pages/Notes";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import UserManagement from "./pages/UserManagement";
import Dashboard from "./pages/Dashboard";
import FundFlow from "./pages/FundFlow";
import SalarySheet from "./pages/SalarySheet";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/notes" element={<Notes />} />
            <Route path="/users" element={<UserManagement />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/fund-flow" element={<FundFlow />} />
            <Route path="/salary-sheet" element={<SalarySheet />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
        <SpeedInsights />
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
