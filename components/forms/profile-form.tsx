"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import { updateProfileAction } from "@/actions/user/updateProfile";
import { toast } from "../ui/toast";

import { buttonClass, inputClass, labelClass } from "../ui";
import { useLanguage } from "@/lib/i18n/language-context";

export function ProfileForm({
  initial,
}: {
  initial: { name: string | null; phone: string | null; image: string | null };
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    // Only send fields the user actually filled in.
    const input: Record<string, string> = {};
    for (const key of ["name", "phone", "image"] as const) {
      const value = String(fd.get(key) ?? "").trim();
      if (value) input[key] = value;
    }

    startTransition(async () => {
      const res = await updateProfileAction(input);
      if (!res.ok) {
        toast.error(res.error || t("form_profile_update_err", "Failed to update profile."));
        return;
      }
      toast.success(t("form_profile_updated", "Profile updated."));
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="name" className={labelClass}>
          {t("form_profile_name", "Name")}
        </label>
        <input
          id="name"
          name="name"
          type="text"
          defaultValue={initial.name ?? ""}
          className={inputClass}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="phone" className={labelClass}>
          {t("form_profile_phone", "Phone")}
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          defaultValue={initial.phone ?? ""}
          className={inputClass}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="image" className={labelClass}>
          {t("form_profile_avatar_url", "Avatar URL")}
        </label>
        <input
          id="image"
          name="image"
          type="url"
          defaultValue={initial.image ?? ""}
          className={inputClass}
        />
      </div>
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? t("profile_mgmt_saving", "Saving...") : t("form_profile_save_btn", "Save profile")}
      </button>
    </form>
  );
}
