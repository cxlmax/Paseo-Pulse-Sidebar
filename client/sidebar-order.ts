import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { keepRowOrder, type orderSidebarRows } from "./conversations";

type Rows = ReturnType<typeof orderSidebarRows>;

export function useSidebarOrder(rows: Rows, menuOpen: boolean) {
  const last = useRef(rows);
  const [scrolling, setScrolling] = useState(false);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const scroll = useCallback(() => {
    setScrolling(true);
    clearTimeout(timeout.current);
    timeout.current = setTimeout(() => setScrolling(false), 240);
  }, []);
  useEffect(() => () => clearTimeout(timeout.current), []);
  const hold = scrolling || menuOpen;
  const visible = useMemo(() => {
    if (!hold || last.current === rows) return rows;
    return {
      ...rows,
      groupRows: keepRowOrder(last.current.groupRows, rows.groupRows),
      projectIndex: keepRowOrder(last.current.projectIndex, rows.projectIndex),
    };
  }, [hold, rows]);
  useLayoutEffect(() => {
    last.current = visible;
  }, [visible]);
  return {
    ...visible,
    hold,
    scrollEvents: {
      scrollEventThrottle: 80,
      onScroll: scroll,
      onScrollBeginDrag: scroll,
      onScrollEndDrag: scroll,
      onMomentumScrollEnd: scroll,
      onTouchCancel: scroll,
    },
  };
}
