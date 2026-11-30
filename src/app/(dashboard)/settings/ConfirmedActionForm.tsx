"use client";

import type { FormEvent } from "react";

type ConfirmedActionFormProps = {
  action: (formData: FormData) => void | Promise<void>;
  confirmation: string;
  label: string;
  className?: string;
  fieldName?: string;
  value?: string;
};

export function ConfirmedActionForm({
  action,
  confirmation,
  label,
  className,
  fieldName,
  value,
}: ConfirmedActionFormProps) {
  function confirmSubmit(event: FormEvent<HTMLFormElement>) {
    if (!window.confirm(confirmation)) event.preventDefault();
  }

  return (
    <form action={action} className={className} onSubmit={confirmSubmit}>
      {fieldName && value ? <input name={fieldName} type="hidden" value={value} /> : null}
      <button className="pf-button pf-button-secondary" type="submit">
        {label}
      </button>
    </form>
  );
}
