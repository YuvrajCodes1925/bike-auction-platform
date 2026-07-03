import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useRegister } from "@workspace/api-client-react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["buyer", "seller"]).default("buyer"),
});

export function Register() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const registerMutation = useRegister();

  const form = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "", role: "buyer" },
  });

  const onSubmit = (data: z.infer<typeof registerSchema>) => {
    registerMutation.mutate({ data }, {
      onSuccess: (res) => {
        setToken(res.token);
        setUser(res.user);
        toast({ title: "Registration complete. Welcome to the floor." });
        setLocation("/dashboard");
      },
      onError: (err) => {
        toast({ 
          title: "Registration failed", 
          description: err.message, 
          variant: "destructive" 
        });
      }
    });
  };

  return (
    <div className="max-w-md mx-auto mt-16 p-8 border bg-card">
      <h1 className="text-3xl font-black uppercase mb-2">Create Account</h1>
      <p className="text-muted-foreground mb-8 text-sm">Register to bid on or sell premium bikes.</p>
      
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="font-bold uppercase text-xs">Full Name</FormLabel>
                <FormControl>
                  <Input className="rounded-none bg-zinc-50 dark:bg-zinc-900 border-zinc-300 dark:border-zinc-800 focus-visible:ring-primary" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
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

          <FormField
            control={form.control}
            name="role"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="font-bold uppercase text-xs">I want to</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger className="rounded-none bg-zinc-50 dark:bg-zinc-900 border-zinc-300 dark:border-zinc-800">
                      <SelectValue placeholder="Select a role" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent className="rounded-none">
                    <SelectItem value="buyer">Buy Bikes</SelectItem>
                    <SelectItem value="seller">Sell Bikes</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          
          <Button 
            type="submit" 
            className="w-full rounded-none h-12 uppercase font-black tracking-widest text-lg" 
            disabled={registerMutation.isPending}
          >
            {registerMutation.isPending ? "Processing..." : "Register"}
          </Button>

          <p className="text-center text-sm text-muted-foreground mt-6">
            Already have an account? <Link href="/login" className="text-primary font-bold uppercase hover:underline">Login</Link>
          </p>
        </form>
      </Form>
    </div>
  );
}
