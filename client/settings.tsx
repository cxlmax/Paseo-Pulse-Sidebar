import { useCallback, useMemo } from "react";
import {
  useHosts,
  useSettings,
  useTranslation,
  type PluginSurfaceProps,
} from "@getpaseo/plugin/client";
import {
  SettingsAction,
  SettingsCard,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from "@getpaseo/plugin/client/ui";
import { Text } from "react-native";
import { messages } from "./messages";
import {
  appearance,
  cradleThresholds,
  darkFlashLevels,
  densities,
  hostIconEffects,
  hostIconNames,
  hostKinds,
  lightFlashLevels,
  motionRates,
  type Appearance,
  type HostIcon,
  type HostKind,
  type MotionRate,
} from "./preferences";

const darkOptions = darkFlashLevels.map((value) => ({ value, label: `${value}%` }));
const lightOptions = lightFlashLevels.map((value) => ({ value, label: `${value}%` }));

function HostIconSetting({
  serverId,
  label,
  value,
  options,
  fixed,
  assigned,
  icons,
  changeIcon,
  disabled,
  change,
}: {
  serverId: string;
  label: string;
  value: HostKind;
  options: readonly { value: HostKind; label: string }[];
  fixed?: HostIcon;
  assigned?: HostIcon;
  icons: readonly { value: HostIcon | "auto"; label: string }[];
  changeIcon(serverId: string, icon: HostIcon | "auto"): void;
  disabled: boolean;
  change(serverId: string, kind: HostKind): void;
}) {
  const { t: translate } = useTranslation(messages);
  const selected = fixed ?? assigned;
  const hint = selected
    ? translate("iconEffect", {
        icon: translate(selected),
        effect: translate(hostIconEffects[selected]),
      })
    : translate("randomIcon");
  const onChange = useCallback((kind: HostKind) => change(serverId, kind), [change, serverId]);
  const onIconChange = useCallback(
    (icon: HostIcon | "auto") => changeIcon(serverId, icon),
    [changeIcon, serverId],
  );
  return (
    <>
      <SettingsSelect
        label={label}
        hint={translate("hostIconHint")}
        value={value}
        options={options}
        onValueChange={onChange}
        disabled={disabled}
      />
      <SettingsSelect
        label={translate("fixedIcon", { host: label })}
        hint={hint}
        value={fixed ?? "auto"}
        options={icons}
        onValueChange={onIconChange}
        disabled={disabled}
      />
    </>
  );
}

export function AppearanceSettings({ theme, layout }: PluginSurfaceProps) {
  const hosts = useHosts();
  const settings = useSettings(appearance);
  const { t: translate } = useTranslation(messages);
  const textStyle = useMemo(() => ({ color: theme.colors.foreground }), [theme.colors.foreground]);
  const densityOptions = useMemo(
    () => densities.map((value) => ({ value, label: translate(value) })),
    [translate],
  );
  const hostOptions = useMemo(
    () => hostKinds.map((value) => ({ value, label: translate(value) })),
    [translate],
  );
  const iconOptions = useMemo(
    () => [
      { value: "auto" as const, label: translate("genericHost") },
      ...hostIconNames.map((value) => ({ value, label: translate(value) })),
    ],
    [translate],
  );
  const rateOptions = useMemo(
    () => motionRates.map((value) => ({ value, label: translate(value) })),
    [translate],
  );
  const cradleOptions = useMemo(
    () =>
      cradleThresholds.map((value) => ({
        value,
        label:
          value === "off"
            ? translate("ecgOnly")
            : translate("cradleMinimum", { count: Number(value) }),
      })),
    [translate],
  );
  const change = useCallback(
    (patch: Partial<Appearance>) => {
      if (settings.status === "ready")
        void settings.save({ ...settings.values, ...patch }, settings.revision);
    },
    [settings],
  );
  const changeDensity = useCallback(
    (density: Appearance["density"]) => change({ density }),
    [change],
  );
  const changeDark = useCallback(
    (darkFlash: Appearance["darkFlash"]) => change({ darkFlash }),
    [change],
  );
  const changeLight = useCallback(
    (lightFlash: Appearance["lightFlash"]) => change({ lightFlash }),
    [change],
  );
  const changeSweepRate = useCallback((sweepRate: MotionRate) => change({ sweepRate }), [change]);
  const changeCradleThreshold = useCallback(
    (cradleThreshold: Appearance["cradleThreshold"]) => change({ cradleThreshold }),
    [change],
  );
  const changeFlashRate = useCallback((flashRate: MotionRate) => change({ flashRate }), [change]);
  const changeVibration = useCallback((vibrate: boolean) => change({ vibrate }), [change]);
  const changeIcon = useCallback(
    (serverId: string, icon: HostIcon | "auto") => {
      if (settings.status !== "ready") return;
      const fixedIcons = { ...settings.values.fixedIcons };
      if (icon === "auto") delete fixedIcons[serverId];
      else fixedIcons[serverId] = icon;
      change({ fixedIcons });
    },
    [change, settings],
  );
  const changeHost = useCallback(
    (serverId: string, kind: HostKind) => {
      if (settings.status === "ready")
        change({ hostKinds: { ...settings.values.hostKinds, [serverId]: kind } });
    },
    [change, settings],
  );
  if (settings.status !== "ready") {
    return (
      <SettingsSection title={translate("appearance")}>
        <SettingsCard>
          <Text style={textStyle}>
            {settings.status === "loading" ? translate("loading") : settings.error}
          </Text>
          {settings.status === "error" ? (
            <SettingsAction
              label={translate("appearance")}
              actionLabel={translate("retry")}
              onPress={settings.reload}
            />
          ) : null}
          {settings.status === "invalid" ? (
            <SettingsAction
              label={translate("appearance")}
              actionLabel={translate("reset")}
              onPress={settings.reset}
              disabled={settings.saving}
            />
          ) : null}
        </SettingsCard>
      </SettingsSection>
    );
  }

  const { values, saving, saveError } = settings;
  return (
    <>
      <SettingsSection title={translate("appearance")}>
        <SettingsCard>
          <SettingsSelect
            label={translate("density")}
            value={values.density}
            options={densityOptions}
            onValueChange={changeDensity}
            disabled={saving}
          />
          <SettingsSelect
            label={translate("darkFlash")}
            value={values.darkFlash}
            options={darkOptions}
            onValueChange={changeDark}
            disabled={saving}
          />
          <SettingsSelect
            label={translate("lightFlash")}
            value={values.lightFlash}
            options={lightOptions}
            onValueChange={changeLight}
            disabled={saving}
          />
          <SettingsSelect
            label={translate("sweepRate")}
            value={values.sweepRate}
            options={rateOptions}
            onValueChange={changeSweepRate}
            disabled={saving}
          />
          <SettingsSelect
            label={translate("cradleThreshold")}
            hint={translate("cradleHint")}
            value={values.cradleThreshold}
            options={cradleOptions}
            onValueChange={changeCradleThreshold}
            disabled={saving}
          />
          <SettingsSelect
            label={translate("flashRate")}
            value={values.flashRate}
            options={rateOptions}
            onValueChange={changeFlashRate}
            disabled={saving}
          />
          {layout.platform === "android" ? (
            <SettingsSwitch
              label={translate("vibrate")}
              value={values.vibrate}
              onValueChange={changeVibration}
              disabled={saving}
            />
          ) : null}
          {saveError ? (
            <Text accessibilityRole="alert" style={textStyle}>
              {saveError}
            </Text>
          ) : null}
        </SettingsCard>
      </SettingsSection>
      {hosts.length > 0 ? (
        <SettingsSection title={translate("hostIcons")}>
          <SettingsCard>
            {hosts.map(({ serverId, label }) => (
              <HostIconSetting
                key={serverId}
                serverId={serverId}
                label={label}
                value={values.hostKinds[serverId] ?? "genericHost"}
                options={hostOptions}
                fixed={values.fixedIcons[serverId]}
                assigned={values.assignedIcons[serverId]}
                icons={iconOptions}
                changeIcon={changeIcon}
                change={changeHost}
                disabled={saving}
              />
            ))}
          </SettingsCard>
        </SettingsSection>
      ) : null}
    </>
  );
}
