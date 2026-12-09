import { AccountForm } from "@/components/panel/account-form";

export const instant = false;

/** Staff'ın şifre sayfası. Owner aynı formu Ayarlar'ın altında da görür. */
export default function AccountPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-10">
      <h1 className="text-xl font-semibold">Hesap</h1>
      <AccountForm />
    </div>
  );
}
