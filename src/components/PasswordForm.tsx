import type { T } from "@/i18n/server";
import { changePasswordAction } from "@/app/actions/account";

export function PasswordForm({ t }: { t: T }) {
  return (
    <form action={changePasswordAction} className="stack">
      <label>
        {t("field.current_password")}
        <input name="current" type="password" autoComplete="current-password" required />
      </label>
      <label>
        {t("field.new_password")}
        <span className="hint">{t("hint.password")}</span>
        <input name="password" type="password" autoComplete="new-password" required minLength={8} />
      </label>
      <label>
        {t("field.password_confirm")}
        <input name="password2" type="password" autoComplete="new-password" required minLength={8} />
      </label>
      <button className="btn" type="submit">
        {t("profile.change_password")}
      </button>
    </form>
  );
}
