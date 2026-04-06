import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Lock, Eye, EyeOff, CheckCircle } from "lucide-react";

export default function ChangePassword() {
  const { user, refreshUser } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [current, setCurrent] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const isForced = user?.forcePasswordChange;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPw !== confirm) { setError("Passwords don't match"); return; }
    if (newPw.length < 6) { setError("Password must be at least 6 characters"); return; }

    setLoading(true);
    try {
      const res = await apiRequest("POST", "/api/auth/change-password", {
        currentPassword: isForced ? undefined : current,
        newPassword: newPw,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await refreshUser();
      toast({ title: "Password updated" });
      setLocation("/");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="w-full max-w-sm">
        <div className="bg-card rounded-xl border p-6 shadow-lg">
          <div className="flex items-center gap-2 mb-4">
            <Lock size={18} className="text-primary" />
            <h2 className="text-base font-semibold font-display">
              {isForced ? "Set your password" : "Change password"}
            </h2>
          </div>

          {isForced && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 mb-4">
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Your administrator has required you to set a new password before continuing.
              </p>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 mb-4">
              <p className="text-xs text-destructive">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isForced && (
              <div className="space-y-1.5">
                <Label className="text-xs">Current password</Label>
                <Input
                  type="password"
                  value={current}
                  onChange={e => setCurrent(e.target.value)}
                  className="h-9 text-sm"
                  required={!isForced}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs">New password</Label>
              <div className="relative">
                <Input
                  type={showNew ? "text" : "password"}
                  value={newPw}
                  onChange={e => setNewPw(e.target.value)}
                  className="h-9 text-sm pr-9"
                  required
                  minLength={6}
                  placeholder="Minimum 6 characters"
                />
                <button type="button" onClick={() => setShowNew(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  {showNew ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Confirm new password</Label>
              <Input
                type="password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                className="h-9 text-sm"
                required
              />
            </div>

            <div className="flex gap-2">
              {!isForced && (
                <Button type="button" variant="outline" className="flex-1 h-9 text-sm"
                  onClick={() => setLocation("/")}>
                  Cancel
                </Button>
              )}
              <Button type="submit" className="flex-1 h-9 text-sm" disabled={loading}>
                {loading ? "Updating..." : "Update password"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
