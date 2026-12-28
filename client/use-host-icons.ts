import { useEffect, useRef, useState } from "react";
import { useTranslation, type SettingsState } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { messages } from "./messages";
import {
  assignHostIcons,
  defaultAppearance,
  type appearance,
  type Appearance,
} from "./preferences";

export function useHostIcons(
  hostIds: readonly string[],
  settings: SettingsState<typeof appearance.schema>,
) {
  const { t: translate } = useTranslation(messages);
  const toast = useToast();
  const [session, setSession] = useState<Appearance["assignedIcons"]>({});
  const writing = useRef(false);
  const { fixedIcons, assignedIcons } =
    settings.status === "ready" ? settings.values : defaultAppearance;
  const icons = { ...session, ...assignedIcons, ...fixedIcons };
  const missing = hostIds.some((id) => !icons[id]);
  useEffect(() => {
    if (!missing || settings.status === "loading" || settings.saving || writing.current) return;
    const next = assignHostIcons({
      hostIds,
      fixedIcons,
      assignedIcons: { ...session, ...assignedIcons },
    });
    setSession(next);
    if (settings.status !== "ready") return;
    writing.current = true;
    void settings
      .save({ ...settings.values, assignedIcons: next }, settings.revision)
      .then((saved) => {
        if (!saved) toast.error(translate("saveFailed"));
      })
      .catch(() => toast.error(translate("saveFailed")))
      .finally(() => { writing.current = false; });
  }, [hostIds, settings, missing, fixedIcons, assignedIcons, session, toast, translate]);
  return icons;
}
