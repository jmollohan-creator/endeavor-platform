import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Eye, EyeOff, Lock, Mail, AlertCircle } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const user = await login(email, password);
      if (user.forcePasswordChange) {
        setLocation("/change-password");
      } else {
        setLocation("/");
      }
    } catch (err: any) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center bg-background"
      style={{ background: "hsl(var(--sidebar-background))" }}
    >
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 mb-4">
            <svg viewBox="0 0 32 32" fill="none" aria-label="Endeavor Exteriors">
              <rect width="32" height="32" rx="6" fill="hsl(213 72% 55%)" />
              <path d="M8 22 L16 8 L24 22" stroke="white" strokeWidth="2.5" strokeLinejoin="round" fill="none" />
              <rect x="10" y="18" width="12" height="2" rx="1" fill="white" />
            </svg>
          </div>
          <h1 className="text-lg font-bold text-white font-display">Endeavor Exteriors</h1>
          <p className="text-sm mt-1" style={{ color: "hsl(var(--sidebar-foreground))", opacity: 0.6 }}>
            Field Operations Platform
          </p>
        </div>

        {/* Card */}
        <div className="bg-card rounded-xl border p-6 shadow-lg">
          <h2 className="text-base font-semibold font-display mb-1">Sign in</h2>
          <p className="text-xs text-muted-foreground mb-5">Enter your email and password to continue</p>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 mb-4">
              <AlertCircle size={14} className="text-destructive mt-0.5 flex-shrink-0" />
              <p className="text-xs text-destructive">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-medium">Email</Label>
              <div className="relative">
                <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  placeholder="you@endeavorexteriors.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="pl-9 h-9 text-sm"
                  autoComplete="email"
                  required
                  data-testid="login-email"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs font-medium">Password</Label>
              <div className="relative">
                <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPw ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="pl-9 pr-9 h-9 text-sm"
                  autoComplete="current-password"
                  required
                  data-testid="login-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  tabIndex={-1}
                >
                  {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              className="w-full h-9"
              disabled={loading}
              data-testid="login-submit"
            >
              {loading ? "Signing in..." : "Sign in"}
            </Button>
          </form>

          <p className="text-xs text-muted-foreground text-center mt-4">
            Forgot your password? Contact your manager or admin to reset it.
          </p>
        </div>

        {/* Demo credentials hint */}
        <div className="mt-4 p-3 rounded-lg border border-white/10 text-xs space-y-1" style={{ color: "hsl(var(--sidebar-foreground))", opacity: 0.55 }}>
          <p className="font-semibold mb-2 opacity-100" style={{ color: "hsl(var(--sidebar-foreground))" }}>Demo accounts:</p>
          {[
            { label: "Admin",    email: "j.mollohan@endeavorexteriors.com",   pw: "Endeavor2026!" },
            { label: "Manager",  email: "mike.torres@endeavorexteriors.com",  pw: "Manager2026!" },
            { label: "Team Lead",email: "sarah.chen@endeavorexteriors.com",   pw: "Lead2026!" },
            { label: "Marketer", email: "alex.rivera@endeavorexteriors.com",  pw: "Field2026!" },
          ].map(({ label, email, pw }) => (
            <div key={label} className="flex items-baseline justify-between gap-3">
              <div>
                <span className="font-medium">{label}:</span> {email}
              </div>
              <span className="font-mono flex-shrink-0">{pw}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
