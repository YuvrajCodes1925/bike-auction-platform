import { Link, useLocation } from "wouter";
import { useGetMe, getGetMeQueryKey } from "@workspace/api-client-react";
import { clearAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useLocation();
  const { data: user } = useGetMe({ query: { retry: false, queryKey: getGetMeQueryKey() } });

  const handleLogout = () => {
    clearAuth();
    window.location.href = "/login";
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background text-foreground font-sans">
      <header className="border-b bg-card sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="font-bold text-2xl tracking-tighter">
            <span className="text-primary">VELOCITY</span>
            <span className="text-foreground">AUCTIONS</span>
          </Link>

          <nav className="hidden md:flex gap-6 items-center font-medium text-sm">
            <Link href="/auctions" className="hover:text-primary transition-colors uppercase tracking-wide">
              Live Auctions
            </Link>
            <Link href="/bikes" className="hover:text-primary transition-colors uppercase tracking-wide">
              Browse Bikes
            </Link>
            {(user?.role === "seller" || user?.role === "admin") && (
              <Link href="/sell" className="hover:text-primary transition-colors uppercase tracking-wide">
                Sell a Bike
              </Link>
            )}
            {user?.role === "admin" && (
              <Link href="/admin" className="hover:text-primary transition-colors uppercase tracking-wide text-primary">
                Admin
              </Link>
            )}
          </nav>

          <div className="flex gap-4 items-center">
            {user ? (
              <>
                <Link href="/dashboard" className="text-sm font-bold hover:text-primary transition-colors uppercase">
                  Dashboard
                </Link>
                <Link href="/profile" className="text-sm font-bold hover:text-primary transition-colors uppercase hidden md:block">
                  {user.name.split(" ")[0]}
                </Link>
                <Button variant="outline" size="sm" onClick={handleLogout} className="rounded-none font-bold uppercase">
                  Logout
                </Button>
              </>
            ) : (
              <>
                <Link href="/login" className="text-sm font-bold hover:text-primary transition-colors uppercase">
                  Login
                </Link>
                <Button asChild size="sm" className="rounded-none font-bold uppercase">
                  <Link href="/register">Register</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full p-4 md:p-8">
        {children}
      </main>

      <footer className="border-t bg-card py-12 mt-12">
        <div className="max-w-7xl mx-auto px-4 text-center text-sm text-muted-foreground space-y-2">
          <p className="font-black tracking-widest uppercase">Velocity Auctions</p>
          <p>The high-stakes trading floor for premium cycling gear.</p>
          <p className="text-xs">&copy; {new Date().getFullYear()} VELOCITY AUCTIONS. ALL RIGHTS RESERVED.</p>
        </div>
      </footer>
    </div>
  );
}
