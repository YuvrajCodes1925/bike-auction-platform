import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useLogin } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { setToken, setUser } from "@/lib/auth";
import { useLocation, Link } from "wouter";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export function Login() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const loginMutation = useLogin();

  const form = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = (data: z.infer<typeof loginSchema>) => {
    loginMutation.mutate({ data }, {
      onSuccess: (res) => {
        setToken(res.token);
        setUser(res.user);
        toast({ title: "Welcome back." });
        setLocation("/dashboard");
      },
      onError: (err) => {
        toast({ 
          title: "Login failed", 
          description: err.message, 
          variant: "destructive" 
        });
      }
    });
  };

  return (
    <div className="max-w-md mx-auto mt-16 p-8 border bg-card">
      <h1 className="text-3xl font-black uppercase mb-2">Access Terminal</h1>
      <p className="text-muted-foreground mb-8 text-sm">Enter your credentials to access live auctions.</p>
      
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="font-bold uppercase text-xs">Email</FormLabel>
                <FormControl>
                  <Input type="email" className="rounded-none bg-zinc-50 dark:bg-zinc-900 border-zinc-300 dark:border-zinc-800 focus-visible:ring-primary" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="font-bold uppercase text-xs">Password</FormLabel>
                <FormControl>
                  <Input type="password" className="rounded-none bg-zinc-50 dark:bg-zinc-900 border-zinc-300 dark:border-zinc-800 focus-visible:ring-primary" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          
          <Button 
            type="submit" 
            className="w-full rounded-none h-12 uppercase font-black tracking-widest text-lg" 
            disabled={loginMutation.isPending}
          >
            {loginMutation.isPending ? "Authenticating..." : "Login"}
          </Button>

          <p className="text-center text-sm text-muted-foreground mt-6">
            Don't have an account? <Link href="/register" className="text-primary font-bold uppercase hover:underline">Register</Link>
          </p>
        </form>
      </Form>
    </div>
  );
}
