"use client";

import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import { changePassword } from "@/app/panel/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MIN_PASSWORD_LENGTH, validateNewPassword } from "@/lib/panel";

export function AccountForm() {
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = validateNewPassword(password, repeat);
    setError(message);
    if (message) return;

    startTransition(async () => {
      const result = await changePassword({ password, repeat });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setPassword("");
      setRepeat("");
      toast.success("Şifreniz değiştirildi.");
    });
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={submit}>
      <h2 className="panel-eyebrow">Hesap</h2>
      <p className="text-sm text-muted-foreground">Şifreyi değiştir</p>
      <Label htmlFor="new-password">Yeni şifre</Label>
      <Input
        id="new-password"
        type="password"
        autoComplete="new-password"
        minLength={MIN_PASSWORD_LENGTH}
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        className="h-12 px-3"
      />
      <Label htmlFor="repeat-password">Yeni şifre (tekrar)</Label>
      <Input
        id="repeat-password"
        type="password"
        autoComplete="new-password"
        minLength={MIN_PASSWORD_LENGTH}
        required
        value={repeat}
        onChange={(event) => setRepeat(event.target.value)}
        className="h-12 px-3"
      />
      <p className="text-sm text-muted-foreground">
        En az {MIN_PASSWORD_LENGTH} karakter.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="h-12" disabled={pending}>
        {pending ? "Kaydediliyor…" : "Şifreyi değiştir"}
      </Button>
    </form>
  );
}
