/**
 * The router's state and hooks: the route tree from src/web/app, the address
 * bar store, router.push/replace/back and the expo-router hooks. No
 * components here, so dev hot updates of the views (RouterViews.tsx) never
 * re-run it: the location store and the contexts stay the same objects.
 * Import everything from "./router".
 */
import { createContext, useContext, useMemo, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { cancelRestore, restoreSpot, saveSpot } from "./carry";

// ------------------------------------------------------------ the route tree

export type Loader = () => Promise<{ default: ComponentType<any> }>;
type Node = { name: string; dirs: Map<string, Node>; files: Map<string, Loader>; layout?: Loader };

const webModules = import.meta.glob(["./app/**/*.tsx", "!./app/**/+*.tsx"]) as Record<string, Loader>;
const root: Node = { name: "", dirs: new Map(), files: new Map() };
/** Which routes are web screens (the rest still run on react-native-web). */
export const webRoutes = new Set<string>();
const entries: [string, Loader][] = [
  ...Object.entries(webModules).map(([k, l]) => { const key = k.replace("./app/", ""); webRoutes.add(key); return [key, l] as [string, Loader]; }),
];
for (const [key, loader] of entries) {
  const parts = key.replace(/\.tsx$/, "").split("/");
  let node = root;
  for (const dir of parts.slice(0, -1)) {
    if (!node.dirs.has(dir)) node.dirs.set(dir, { name: dir, dirs: new Map(), files: new Map() });
    node = node.dirs.get(dir)!;
  }
  const file = parts.at(-1)!;
  if (file === "_layout") node.layout = loader;
  else if (!file.startsWith("+") && !file.startsWith("_")) node.files.set(file, loader);
}

export const isGroup = (n: string) => n.startsWith("(") && n.endsWith(")");
const isParam = (n: string) => n.startsWith("[") && n.endsWith("]") && !n.startsWith("[...");
const paramName = (n: string) => n.slice(1, -1);

type Step = { node: Node; name: string; consumed: string[] };
type Match = { steps: Step[]; leaf: Loader; leafName: string; params: Record<string, string> };

function walk(node: Node, segs: string[], params: Record<string, string>, steps: Step[]): Match | null {
  const [seg, ...rest] = segs;
  // Files at this level
  if (seg === undefined && node.files.has("index")) return { steps, leaf: node.files.get("index")!, leafName: "index", params };
  if (seg !== undefined && rest.length === 0 && node.files.has(seg) && !isGroup(seg)) {
    return { steps, leaf: node.files.get(seg)!, leafName: seg, params };
  }
  // Static directories
  if (seg !== undefined && !isGroup(seg) && node.dirs.has(seg)) {
    const d = node.dirs.get(seg)!;
    const m = walk(d, rest, params, [...steps, { node: d, name: seg, consumed: [seg] }]);
    if (m) return m;
  }
  // Groups named in the address
  if (seg !== undefined && isGroup(seg) && node.dirs.has(seg)) {
    const d = node.dirs.get(seg)!;
    const m = walk(d, rest, params, [...steps, { node: d, name: seg, consumed: [] }]);
    if (m) return m;
  }
  // Groups, transparently
  for (const [name, d] of node.dirs) {
    if (!isGroup(name)) continue;
    const m = walk(d, segs, params, [...steps, { node: d, name, consumed: [] }]);
    if (m) return m;
  }
  // Dynamic files and directories
  if (seg !== undefined && !isGroup(seg)) {
    if (rest.length === 0) {
      for (const [name, loader] of node.files) {
        if (isParam(name)) return { steps, leaf: loader, leafName: name, params: { ...params, [paramName(name)]: decodeURIComponent(seg) } };
      }
    }
    for (const [name, d] of node.dirs) {
      if (!isParam(name)) continue;
      const p = { ...params, [paramName(name)]: decodeURIComponent(seg) };
      const m = walk(d, rest, p, [...steps, { node: d, name, consumed: [seg] }]);
      if (m) return m;
    }
  }
  return null;
}

export function matchPath(pathname: string): Match | null {
  const segs = pathname.split("/").filter(Boolean).map(decodeURIComponent);
  // People are at "/@manon"; their screens are in app/…/users/[username].
  if (segs[0]?.length > 1 && segs[0].startsWith("@")) segs.splice(0, 1, "users", segs[0].slice(1));
  // "/" is the Today tab, as in the Android app (app/index.tsx only redirected there).
  if (segs.length === 0) return walk(root, ["(user)", "(tabs)"], {}, [{ node: root, name: "", consumed: [] }]);
  return walk(root, segs, {}, [{ node: root, name: "", consumed: [] }]);
}

// ---------------------------------------------------------------- location

type Loc = { pathname: string; search: string; idx: number };
function readLoc(): Loc {
  if (typeof window === "undefined") return { pathname: "/", search: "", idx: 0 };
  const idx = (history.state as { idx?: number } | null)?.idx ?? 0;
  return { pathname: location.pathname, search: location.search, idx };
}

/**
 * One store and one set of contexts per page, kept on globalThis. In dev, Vite
 * can load this module a second time after a hot update (the route glob makes
 * every screen its dependency, so edits bubble up to it). A second store would
 * leave router.push from the new copy talking to listeners nobody renders, and
 * a second context would give screens nothing to read. Sharing them makes any
 * extra copy harmless; in a production build the module runs once anyway.
 */
type Shared = {
  current: Loc;
  listeners: Set<() => void>;
  ParamsContext: ReturnType<typeof createContext<Record<string, string>>>;
  ChildContext: ReturnType<typeof createContext<ChildRoute | null>>;
  OptionsContext: ReturnType<typeof createContext<((o: ScreenOptions) => void) | null>>;
  /** True inside the signed-in shell (its menu is on screen). */
  ShellContext: ReturnType<typeof createContext<boolean>>;
};
const g = globalThis as typeof globalThis & { __coilaRouter?: Shared };
const store: Shared = (g.__coilaRouter ??= (() => {
  if (typeof window !== "undefined" && (history.state as { idx?: number } | null)?.idx === undefined) history.replaceState({ idx: 0 }, "");
  const s: Shared = {
    current: readLoc(),
    listeners: new Set(),
    ParamsContext: createContext<Record<string, string>>({}),
    ChildContext: createContext<ChildRoute | null>(null),
    OptionsContext: createContext<((o: ScreenOptions) => void) | null>(null),
    ShellContext: createContext(false),
  };
  if (typeof window !== "undefined") {
    history.scrollRestoration = "manual"; // the browser tries before the screen has drawn
    window.addEventListener("popstate", () => {
      saveSpot(s.current.idx, s.current.pathname);
      emitTo(s);
      restoreSpot(s.current.idx);
    });
    window.addEventListener("pagehide", () => saveSpot(s.current.idx, s.current.pathname));
    restoreSpot(s.current.idx); // after a refresh
  }
  return s;
})());
function emitTo(s: Shared) {
  const before = s.current.pathname;
  s.current = readLoc();
  if (s.current.pathname !== before) document.title = "Coilà"; // until the screen gives its own (RouterViews.tsx)
  s.listeners.forEach((l) => l());
}
const emit = () => emitTo(store);
function subscribe(l: () => void) {
  store.listeners.add(l);
  return () => store.listeners.delete(l);
}
const snapshot = () => store.current;
export function useLocationState() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export type Href = string | { pathname: string; params?: Record<string, unknown> };

export function resolveHref(href: Href): string {
  let pathname: string;
  let params: Record<string, unknown> = {};
  if (typeof href === "string") pathname = href;
  else {
    pathname = href.pathname;
    params = { ...(href.params ?? {}) };
  }
  // Fill [param] placeholders; the rest go in the query string.
  pathname = pathname.replace(/\[([^\]]+)\]/g, (_, k) => {
    const val = params[k];
    delete params[k];
    return encodeURIComponent(String(val ?? ""));
  });
  const [path, query = ""] = pathname.split("?");
  const qs = new URLSearchParams(query);
  for (const [k, val] of Object.entries(params)) if (val !== undefined && val !== null) qs.set(k, typeof val === "string" ? val : JSON.stringify(val));
  // Strip group segments from the address: /(user)/(tabs)/ → /
  let clean = path.split("/").filter((s) => s && !isGroup(s)).join("/");
  clean = "/" + clean;
  // Relative hrefs ("edit") resolve against the current path
  if (!path.startsWith("/")) clean = store.current.pathname.replace(/\/[^/]*$/, "/") + path;
  const s = qs.toString();
  const target = matchPath(path.startsWith("/") ? path : clean) ? (path.startsWith("/") ? path : clean) : clean;
  // Keep group segments only when they're needed to reach the route
  const viaClean = matchPath(clean);
  const finalPath = viaClean && sameLeaf(viaClean, matchPath(target)) ? clean : target;
  return finalPath + (s ? `?${s}` : "");
}
function sameLeaf(a: Match | null, b: Match | null) {
  return !!a && !!b && a.leaf === b.leaf;
}

function go(href: Href, mode: "push" | "replace") {
  const url = resolveHref(href);
  if (url === store.current.pathname + store.current.search) return;
  // In place, whatever the screen: each has its own Astro page, for opening it directly, but they all hold the whole
  // app, so moving around never reloads and the menu stays put.
  saveSpot(store.current.idx, store.current.pathname);
  cancelRestore();
  if (mode === "push") history.pushState({ idx: store.current.idx + 1, from: store.current.pathname }, "", url);
  else history.replaceState({ idx: store.current.idx, from: (history.state as { from?: string } | null)?.from }, "", url);
  window.scrollTo(0, 0);
  emit();
}

export const router = {
  push: (href: Href) => go(href, "push"),
  navigate: (href: Href) => go(href, "push"),
  replace: (href: Href) => go(href, "replace"),
  back: () => (store.current.idx > 0 ? history.back() : go("/", "replace")),
  /** Out of a flow, to Today: a real step back when that's where it was opened from. */
  home: () => ((history.state as { from?: string } | null)?.from === "/" && store.current.idx > 0 ? history.back() : go("/", "replace")),
  /** Done with a form: to the page it was about, back if that's where you came from. */
  backTo: (path: string) => ((history.state as { from?: string } | null)?.from === path && store.current.idx > 0 ? history.back() : go(path, "replace")),
  canGoBack: () => store.current.idx > 0,
  dismiss: () => router.back(),
  dismissAll: () => go("/", "replace"),
  /** Changes the address in place; null takes a value out of it. */
  setParams: (p: Record<string, unknown>) => {
    const qs = new URLSearchParams(store.current.search);
    for (const [k, val] of Object.entries(p)) val == null ? qs.delete(k) : qs.set(k, String(val));
    history.replaceState(history.state, "", store.current.pathname + (qs.size ? `?${qs}` : ""));
    emit();
  },
};

// ------------------------------------------------------------------ hooks

export const ParamsContext = store.ParamsContext;

export function useLocalSearchParams<T = Record<string, string>>(): T {
  const dyn = useContext(ParamsContext);
  const { search } = useLocationState();
  return useMemo(() => {
    const out: Record<string, string> = { ...dyn };
    new URLSearchParams(search).forEach((val, k) => (out[k] = val));
    return out as T;
  }, [dyn, search]);
}

export type ScreenOptions = {
  title?: string;
  headerShown?: boolean;
  headerTitle?: string | ((p: any) => ReactNode);
  headerLeft?: (p: any) => ReactNode;
  headerRight?: (p: any) => ReactNode;
  headerTitleAlign?: "left" | "center";
  headerTitleStyle?: any;
  headerStyle?: any;
  headerShadowVisible?: boolean;
  headerTintColor?: string;
  headerBackVisible?: boolean;
  /** The browser tab's title, when the header doesn't show one. */
  pageTitle?: string;
  href?: string | null;
  tabBarIcon?: (p: { focused: boolean; color: string; size: number }) => ReactNode;
  tabBarStyle?: any;
  tabBarActiveTintColor?: string;
  tabBarInactiveTintColor?: string;
  [k: string]: unknown;
};

export type ChildRoute = { name: string; base: string; render: () => ReactNode };
export const ChildContext = store.ChildContext;
export const OptionsContext = store.OptionsContext;
export const ShellContext = store.ShellContext;

/** The current address without group segments: "/(user)/(tabs)/me" → "/me". */
export function useCleanPath() {
  const p = useLocationState().pathname;
  return "/" + p.split("/").filter((s) => s && !isGroup(s)).join("/");
}
