"use client";

import {
  createContext,
  useReducer,
  useCallback,
  useMemo,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import type { CartItem } from "@/types";
import { useAuth } from "@/hooks/useAuth";

interface CartState {
  items: CartItem[];
  hydrated: boolean;
}

type CartAction =
  | { type: "ADD_ITEM"; payload: CartItem }
  | { type: "REMOVE_ITEM"; payload: string }
  | { type: "UPDATE_QUANTITY"; payload: { id: string; quantity: number } }
  | { type: "UPDATE_NOTES"; payload: { id: string; notes: string } }
  | { type: "UPDATE_GIFT_NOTE"; payload: { id: string; giftNote: string } }
  | { type: "CLEAR_CART" }
  | { type: "RESTORE_CART"; payload: CartItem[] }
  | { type: "REPLACE_ITEMS"; payload: CartItem[] }
  | { type: "REPLACE_ITEM"; payload: { id: string; item: CartItem } };

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  hydrated: boolean;
  addItem: (item: CartItem) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  updateNotes: (id: string, notes: string) => void;
  updateGiftNote: (id: string, giftNote: string) => void;
  /** Swap one line for another in place — editing a customised box from the cart. */
  replaceItem: (id: string, item: CartItem) => void;
  clearCart: () => void;
}

export const CartContext = createContext<CartContextValue | null>(null);

/** Packages are monthly supplies — a line tops out at ten boxes. */
const PACKAGE_LINE_MAX = 10;

function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case "ADD_ITEM": {
      const existing = state.items.find((item) => item.id === action.payload.id);
      if (existing) {
        const max = existing.type === "package" ? PACKAGE_LINE_MAX : 99;
        return {
          ...state,
          items: state.items.map((item) =>
            item.id === action.payload.id
              ? {
                  // The newest server-priced line wins on price and labels; a
                  // fresh gift note replaces the old one, an empty one keeps it.
                  ...item,
                  ...action.payload,
                  quantity: Math.min(max, item.quantity + action.payload.quantity),
                  giftNote: action.payload.giftNote ?? item.giftNote,
                }
              : item
          ),
        };
      }
      return { ...state, items: [...state.items, action.payload] };
    }
    case "REMOVE_ITEM":
      return {
        ...state,
        items: state.items.filter((item) => item.id !== action.payload),
      };
    case "UPDATE_QUANTITY":
      return {
        ...state,
        items: state.items.map((item) =>
          item.id === action.payload.id
            ? {
                ...item,
                quantity: Math.min(
                  item.type === "package" ? PACKAGE_LINE_MAX : 99,
                  Math.max(1, action.payload.quantity)
                ),
              }
            : item
        ),
      };
    case "UPDATE_NOTES":
      return {
        ...state,
        items: state.items.map((item) =>
          item.id === action.payload.id ? { ...item, notes: action.payload.notes } : item
        ),
      };
    case "UPDATE_GIFT_NOTE":
      return {
        ...state,
        items: state.items.map((item) =>
          item.id === action.payload.id
            ? { ...item, giftNote: action.payload.giftNote.slice(0, 300) || undefined }
            : item
        ),
      };
    case "CLEAR_CART":
      return state.items.length === 0 ? state : { ...state, items: [] };
    case "RESTORE_CART":
      return { ...state, items: action.payload, hydrated: true };
    case "REPLACE_ITEMS":
      return { ...state, items: action.payload };
    case "REPLACE_ITEM": {
      const { id, item } = action.payload;
      const index = state.items.findIndex((i) => i.id === id);
      if (index === -1) return cartReducer(state, { type: "ADD_ITEM", payload: item });
      const others = state.items.filter((i) => i.id !== id);
      const twin = others.find((i) => i.id === item.id);
      if (twin) {
        // The edited box now matches another line: merge into that one.
        const max = item.type === "package" ? PACKAGE_LINE_MAX : 99;
        return {
          ...state,
          items: others.map((i) =>
            i.id === item.id ? { ...i, ...item, quantity: Math.min(max, i.quantity + item.quantity) } : i
          ),
        };
      }
      const items = [...state.items];
      items[index] = item;
      return { ...state, items };
    }
    default:
      return state;
  }
}

interface ValidationResult {
  items: CartItem[];
  removed: { id: string; name: string; reason: string }[];
  changed?: { id: string; name: string; message: string }[];
}

/**
 * Ask the server which lines may still be sold. Any failure keeps the cart as
 * it is: a flaky network must never be the thing that empties a cart.
 */
async function validateCart(items: CartItem[]): Promise<ValidationResult | null> {
  try {
    const res = await fetch("/api/cart/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { success?: boolean; data?: ValidationResult };
    return json.success && json.data ? json.data : null;
  } catch {
    return null;
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, {
    items: [],
    hydrated: false,
  });
  const { user } = useAuth();
  const userId = user?.id ?? null;
  // Latest items, for the async sweep below to compare against. Synced in an
  // effect (declared before the sweep, so it runs first) rather than during
  // render, which React's rules forbid.
  const itemsRef = useRef<CartItem[]>([]);
  useEffect(() => {
    itemsRef.current = state.items;
  }, [state.items]);

  // Load cart from localStorage on mount.
  useEffect(() => {
    try {
      const stored = localStorage.getItem("greenpack:cart");
      if (stored) {
        const items = JSON.parse(stored) as CartItem[];
        dispatch({ type: "RESTORE_CART", payload: Array.isArray(items) ? items : [] });
      } else {
        dispatch({ type: "RESTORE_CART", payload: [] });
      }
    } catch (error) {
      console.error("Failed to load cart from localStorage:", error);
      dispatch({ type: "RESTORE_CART", payload: [] });
    }
  }, []);

  // Save cart to localStorage whenever items change (after hydration).
  useEffect(() => {
    if (state.hydrated) {
      try {
        localStorage.setItem("greenpack:cart", JSON.stringify(state.items));
      } catch (error) {
        console.error("Failed to save cart to localStorage:", error);
      }
    }
  }, [state.items, state.hydrated]);

  // Sweep the cart once it is restored, and again whenever the signed-in user
  // changes (build prompt §13.3: hidden items leave the cart "on next login
  // with a short message"). Re-priced package lines replace the stored ones.
  const sweptFor = useRef<string | null>(null);
  useEffect(() => {
    if (!state.hydrated) return;
    const key = `user:${userId ?? "guest"}`;
    if (sweptFor.current === key) return;
    sweptFor.current = key;
    const snapshot = itemsRef.current;
    if (snapshot.length === 0) return;

    let cancelled = false;
    validateCart(snapshot).then((result) => {
      if (cancelled || !result) return;
      // Only apply if the cart did not change while we were asking.
      if (itemsRef.current !== snapshot) return;
      dispatch({ type: "REPLACE_ITEMS", payload: result.items });
      if (result.removed.length > 0) {
        const names = result.removed.map((r) => r.name).slice(0, 3).join(", ");
        toast.message(
          result.removed.length === 1
            ? "An item in your cart is no longer available"
            : `${result.removed.length} items in your cart are no longer available`,
          { description: `We removed ${names}${result.removed.length > 3 ? " and more" : ""}.` }
        );
      }
      for (const c of result.changed ?? []) {
        toast.message(`We updated your ${c.name}`, { description: c.message });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [state.hydrated, userId]);

  const itemCount = state.items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = state.items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  // Memoize the action creators. `dispatch` is stable, so these keep a stable
  // identity across renders — consumers that put them in effect dependency
  // arrays (e.g. checkout's payment-verify effect) won't re-fire on every
  // render.
  const addItem = useCallback((item: CartItem) => dispatch({ type: "ADD_ITEM", payload: item }), []);
  const removeItem = useCallback((id: string) => dispatch({ type: "REMOVE_ITEM", payload: id }), []);
  const updateQuantity = useCallback(
    (id: string, quantity: number) => dispatch({ type: "UPDATE_QUANTITY", payload: { id, quantity } }),
    []
  );
  const updateNotes = useCallback(
    (id: string, notes: string) => dispatch({ type: "UPDATE_NOTES", payload: { id, notes } }),
    []
  );
  const updateGiftNote = useCallback(
    (id: string, giftNote: string) => dispatch({ type: "UPDATE_GIFT_NOTE", payload: { id, giftNote } }),
    []
  );
  const replaceItem = useCallback(
    (id: string, item: CartItem) => dispatch({ type: "REPLACE_ITEM", payload: { id, item } }),
    []
  );
  const clearCart = useCallback(() => dispatch({ type: "CLEAR_CART" }), []);

  const value = useMemo(
    () => ({
      items: state.items,
      itemCount,
      subtotal,
      hydrated: state.hydrated,
      addItem,
      removeItem,
      updateQuantity,
      updateNotes,
      updateGiftNote,
      replaceItem,
      clearCart,
    }),
    [
      state.items,
      state.hydrated,
      itemCount,
      subtotal,
      addItem,
      removeItem,
      updateQuantity,
      updateNotes,
      updateGiftNote,
      replaceItem,
      clearCart,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
