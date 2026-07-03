import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { Layout } from "@/components/layout";
import { Home } from "@/pages/home";
import { Login } from "@/pages/login";
import { Register } from "@/pages/register";
import { Auctions } from "@/pages/auctions";
import { AuctionDetail } from "@/pages/auction-detail";
import { Bikes } from "@/pages/bikes";
import { BikeDetail } from "@/pages/bike-detail";
import { Dashboard } from "@/pages/dashboard";
import { Admin } from "@/pages/admin";
import { Sell } from "@/pages/sell";
import { Profile } from "@/pages/profile";

// Initialize auth token injection on app load
import "@/lib/auth";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/login" component={Login} />
        <Route path="/register" component={Register} />
        <Route path="/auctions" component={Auctions} />
        <Route path="/auctions/:id" component={AuctionDetail} />
        <Route path="/bikes" component={Bikes} />
        <Route path="/bikes/:id" component={BikeDetail} />
        <Route path="/dashboard" component={Dashboard} />
        <Route path="/admin" component={Admin} />
        <Route path="/sell" component={Sell} />
        <Route path="/profile" component={Profile} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
