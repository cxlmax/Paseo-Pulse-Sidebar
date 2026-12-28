import { useCallback, useMemo, useRef, type HTMLAttributes, type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";

export interface MenuPoint {
  left: number;
  top: number;
}

export interface MenuEmphasis {
  foreground: string;
  background: string;
}

export type WebMenuEvents = Pick<HTMLAttributes<HTMLElement>, "onContextMenu" | "onKeyDown">;

export function useRowMenuTrigger(web: boolean, show: (anchor: MenuPoint | null) => void) {
  const frameRef = useRef<View>(null);
  const openMore = useCallback(() => {
    if (!web || !frameRef.current) {
      show(null);
      return;
    }
    frameRef.current.measureInWindow((left, top, width) => show({ left: left + width, top }));
  }, [show, web]);
  const menuEvents = useMemo<WebMenuEvents | undefined>(() => {
    if (!web) return undefined;
    return {
      onContextMenu(event) {
        event.preventDefault();
        event.stopPropagation();
        const bounds = event.currentTarget.getBoundingClientRect();
        show({ left: bounds.right, top: bounds.top });
      },
      onKeyDown(event) {
        if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
        event.preventDefault();
        event.stopPropagation();
        openMore();
      },
    };
  }, [openMore, show, web]);
  return { frameRef, menuEvents, openMore };
}

const menuWidth = 228;
const viewportMargin = 8;

export function RowMenu({
  anchor,
  colors,
  menuHeight,
  testID,
  close,
  children,
}: {
  anchor: MenuPoint | null;
  colors: PluginTheme["colors"];
  menuHeight: number;
  testID: string;
  close(): void;
  children: ReactNode;
}) {
  const { width, height } = useWindowDimensions();
  const menuStyle = useMemo(() => {
    const widthToUse = Math.min(menuWidth, width - viewportMargin * 2);
    const maxLeft = width - widthToUse - viewportMargin;
    const maxTop = height - menuHeight - viewportMargin;
    const nextToRow = anchor ? anchor.left + 4 : (width - widthToUse) / 2;
    const left = nextToRow > maxLeft && anchor ? anchor.left - widthToUse - 4 : nextToRow;
    return [
      styles.menu,
      {
        backgroundColor: colors.surface1,
        borderColor: colors.border,
        width: widthToUse,
        left: Math.max(viewportMargin, Math.min(maxLeft, left)),
        top: Math.max(viewportMargin, Math.min(maxTop, anchor?.top ?? maxTop / 2)),
      },
    ];
  }, [anchor, colors.border, colors.surface1, height, menuHeight, width]);

  return (
    <Modal transparent visible onRequestClose={close}>
      <Pressable
        accessible={false}
        focusable={false}
        style={StyleSheet.absoluteFill}
        onPress={close}
      />
      <View testID={testID} accessibilityRole="menu" style={menuStyle}>
        {children}
      </View>
    </Modal>
  );
}

export function MenuDivider({ color }: { color: string }) {
  const style = useMemo(() => [styles.divider, { backgroundColor: color }], [color]);
  return <View style={style} />;
}

export function MenuItem({
  label,
  icon,
  colors,
  onPress,
  disabled,
  emphasis,
}: {
  label: string;
  icon: string;
  colors: PluginTheme["colors"];
  onPress(): void;
  disabled: boolean;
  emphasis?: MenuEmphasis;
}) {
  const foreground = emphasis?.foreground ?? colors.foreground;
  const textStyle = useMemo(() => ({ color: foreground }), [foreground]);
  const buttonStyle = useMemo(
    () => [
      styles.item,
      emphasis && { backgroundColor: emphasis.background },
      disabled && styles.disabled,
    ],
    [disabled, emphasis],
  );
  return (
    <Pressable
      accessibilityRole="menuitem"
      disabled={disabled}
      onPress={onPress}
      style={buttonStyle}
    >
      <Icon name={icon} size={14} color={foreground} />
      <Text style={textStyle}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  menu: { position: "absolute", borderRadius: 8, borderWidth: 1, padding: 4 },
  item: {
    minHeight: 34,
    borderRadius: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
  },
  divider: { height: 1, marginVertical: 3, marginHorizontal: 1 },
  disabled: { opacity: 0.45 },
});
