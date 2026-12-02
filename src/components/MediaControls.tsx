"use client";
// Small client helpers for Admin → Media (ADM-02): a native confirm before deleting and "select all on this page".
// The server action re-validates everything; without JavaScript the buttons still submit.

export function ConfirmSubmit({ message, children, className, name, value }: { message: string; children: React.ReactNode; className?: string; name?: string; value?: string }) {
  return (
    <button
      type="submit"
      className={className}
      name={name}
      value={value}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}

export function SelectAll({ label, formId }: { label: string; formId: string }) {
  return (
    <label className="check" style={{ alignItems: "center" }}>
      <input
        type="checkbox"
        onChange={(e) => {
          const form = document.getElementById(formId);
          form?.querySelectorAll<HTMLInputElement>('input[name="ids"]:not(:disabled)').forEach((c) => (c.checked = e.currentTarget.checked));
        }}
      />
      <span>{label}</span>
    </label>
  );
}
