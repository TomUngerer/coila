/**
 * The router's components: <Stack>/<Tabs> layouts with their header, <Slot>,
 * <Link>, <Redirect>, the error boundary and the app root. Only components
 * are exported, so Fast Refresh can hot-swap this file. Import everything
 * from "./router".
 */
import {
  Children,
  Component,
  isValidElement,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";
import { t } from "./ui/i18n";
import { usePress } from "./ui/usePress";
import Skeleton from "./ui/Skeleton";
import { useLate, useOnline } from "./offline/online";
import { savedSession } from "./offline/saved";
import { leaveFlow } from "./carry";
import {
  ChildContext,
  OptionsContext,
  ParamsContext,
  ShellContext,
  matchPath,
  resolveHref,
  router,
  useCleanPath,
  useLocationState,
  type ChildRoute,
  type Href,
  type Loader,
  type ScreenOptions,
} from "./routing";

export function Redirect({ href }: { href: Href }) {
  useLayoutEffect(() => router.replace(href), [typeof href === "string" ? href : JSON.stringify(href)]);
  return null;
}

/** Links drawn as a button or a block: they sink, and spring back, before the page changes (their :active styles in app.css also
 *  take [data-down]). Text links and the menu go at once. */
const SOLID = /(^| )(btn|item|item-main|tally|visit-row|visit-row-body|me-round|slot|out-now-item|map-card|menu-row)( |$)/;

export function Link({ href, asChild, children, replace, style, className, onPress: _p, onClick: also, ...rest }: { href: Href; asChild?: boolean; children: ReactNode; replace?: boolean; style?: any; className?: string; [k: string]: any }) {
  // `also`: what else a tap does (a notification is read). With the page's opening, not before: it may take this link off the screen.
  const go = () => { also?.(); if (replace) router.replace(href); else router.push(href); };
  const solid = SOLID.test(className ?? "");
  const press = usePress(go);
  const onClick = (e?: { preventDefault?: () => void; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean }) => {
    if (e && (e.metaKey || e.ctrlKey || e.shiftKey)) return void also?.(); // let the browser open a new tab
    e?.preventDefault?.();
    solid ? press.onClick() : go();
  };
  if (asChild && isValidElement(children)) {
    const child = children as ReactElement<any>;
    return { ...child, props: { ...child.props, onPress: onClick, onClick } } as ReactElement;
  }
  return (
    <a href={resolveHref(href)} onClick={onClick} onPointerDown={solid ? press.onPointerDown : undefined} data-down={solid ? press["data-down"] : undefined} className={className} style={Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean)) : style} {...rest}>
      {children}
    </a>
  );
}

export class ErrorBoundary extends Component<{ children?: ReactNode; error?: Error; path?: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidUpdate(prev: { path?: string }) {
    if (this.state.error && prev.path !== this.props.path) this.setState({ error: null }); // moved on from the broken screen
  }
  render() {
    if (this.state.error) {
      return (
        <div className="page page--center" role="alert">
          <h1 className="section-title">{t("Something went wrong")}</h1>
          <p className="muted">{this.state.error.message}</p>
          <div className="btn-row">
            <button className="btn" onClick={() => this.setState({ error: null })}>{t("Try again")}</button>
            <button className="btn btn--light" onClick={() => router.replace("/")}>{t("Go to Today")}</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// --------------------------------------------------------- the navigators

function screensOf(children: ReactNode) {
  const map = new Map<string, ScreenOptions | ((p: any) => ScreenOptions)>();
  const order: string[] = [];
  Children.forEach(children, (c) => {
    if (isValidElement(c) && (c.props as { name?: string }).name) {
      const p = c.props as { name: string; options?: ScreenOptions };
      map.set(p.name, p.options ?? {});
      order.push(p.name);
    }
  });
  return { map, order };
}

function optionsFor(map: Map<string, any>, name: string) {
  // A folder with its own layout is named by its first segment ("settings" for settings/profile).
  const o = map.get(name) ?? map.get(name.replace(/\/index$/, "")) ?? map.get(name.split("/")[0]) ?? {};
  return typeof o === "function" ? o({ route: { name } }) : o;
}

function useScreenOptions(resetKey: string) {
  const [own, setOwn] = useState<ScreenOptions>({});
  const last = useRef(resetKey);
  if (last.current !== resetKey) {
    last.current = resetKey;
    if (Object.keys(own).length) setOwn({});
  }
  const sink = useCallback((o: ScreenOptions) => setOwn((prev) => ({ ...prev, ...o })), []);
  return [own, sink] as const;
}

function ScreenSlot({ child }: { child: ChildRoute }) {
  return <Suspense fallback={<Loading />}>{child.render()}</Suspense>;
}

/**
 * What a screen shows while it loads: a skeleton in the shape of the current address (ui/Skeleton.tsx), with
 * whatever isn't drawn around it yet (its header, the menu).
 * Opened with no signal and never saved on this phone, it says so instead of waiting in silence.
 */
export function Loading() {
  const path = useCleanPath();
  const inShell = useContext(ShellContext);
  const inScreen = useContext(OptionsContext) !== null;
  const stuck = useLate(!useOnline(), 1500);
  if (!inShell && !savedSession()) return <div className="spinner" role="status" aria-label={t("Loading")} />;
  if (stuck && inShell) {
    return (
      <div className="page page--center empty" role="status">
        <p className="empty-title">{t("This page isn't saved on your phone.")}</p>
        <p>{t("It'll open by itself when you're back online.")}</p>
      </div>
    );
  }
  return <Skeleton path={path} part={!inShell ? "app" : inScreen ? "body" : "screen"} label={t("Loading")} />;
}

/** A Stack layout: the header for the current screen, then the screen. */
function StackNav({ children, screenOptions, noBack }: { children?: ReactNode; screenOptions?: ScreenOptions; initialRouteName?: string; noBack?: boolean }) {
  const child = useContext(ChildContext);
  const loc = useLocationState();
  const [own, sink] = useScreenOptions(loc.pathname);
  const opts: ScreenOptions = { ...(screenOptions ?? {}), ...(child ? optionsFor(screensOf(children).map, child.name) : {}), ...own };
  // The page's title in its HTML is in English; here it's in the language in use, with the drink's or place's name.
  const title = opts.pageTitle ?? (typeof opts.headerTitle === "string" ? opts.headerTitle : opts.title);
  useEffect(() => {
    if (title) document.title = title === "Coilà" ? title : `${t(title)} · Coilà`;
  }, [title]);
  if (!child) return null;
  return (
    <OptionsContext.Provider value={sink}>
      <div className="screen" data-route={child.name}>
        {opts.headerShown !== false ? <Header options={opts} noBack={noBack} /> : null}
        <div className="screen-body">
          <ScreenSlot child={child} />
        </div>
      </div>
    </OptionsContext.Provider>
  );
}

function StackScreen({ options }: { name?: string; options?: ScreenOptions | ((p: any) => ScreenOptions) }) {
  const sink = useContext(OptionsContext);
  const resolved = typeof options === "function" ? options({}) : options;
  const key = JSON.stringify(resolved ?? {}, (_k, val) => (typeof val === "function" ? "ƒ" : val));
  useLayoutEffect(() => {
    if (resolved) sink?.(resolved);
  }, [key]);
  return null;
}

/** <Stack> with <Stack.Screen>: a plain function plus a property, so Fast Refresh sees a component. */
export function Stack(props: Parameters<typeof StackNav>[0]) {
  return <StackNav {...props} />;
}
Stack.Screen = StackScreen;
/** For web screens: set the header from inside the screen. */
export const Screen = StackScreen;
export function Slot() {
  const child = useContext(ChildContext);
  return child ? <ScreenSlot child={child} /> : null;
}

/** Tabs: like a Stack without a back arrow. The menu itself is the app shell's. */
function TabsNav(props: { children?: ReactNode; screenOptions?: ScreenOptions }) {
  return <StackNav {...props} noBack />;
}
export function Tabs(props: Parameters<typeof TabsNav>[0]) {
  return <TabsNav {...props} />;
}
Tabs.Screen = StackScreen;

function Header({ options: o, noBack }: { options: ScreenOptions; noBack?: boolean }) {
  const tint = o.headerTintColor ?? "#222222";
  // Literal titles from the layouts are English keys: translate them here, in one place.
  const tr = (x: any) => (typeof x === "string" ? t(x) : x);
  const title = typeof o.headerTitle === "function" ? o.headerTitle({ children: tr(o.title) }) : tr(o.headerTitle ?? o.title ?? "");
  const left = o.headerLeft
    ? o.headerLeft({ canGoBack: router.canGoBack(), tintColor: tint })
    : !noBack && o.headerBackVisible !== false
      ? (
          <button type="button" className="icon-btn" aria-label={t("Back")} onClick={router.back}>
            <i className="fa-solid fa-arrow-left" aria-hidden="true" />
          </button>
        )
      : null;
  const center = (o.headerTitleAlign ?? "left") === "center" || !!o.headerLeft || !noBack;
  return (
    <header className="topbar" data-shadow={o.headerShadowVisible === false ? "false" : "true"} data-align={center ? "center" : "left"} style={o.headerStyle?.backgroundColor ? { background: o.headerStyle.backgroundColor, backdropFilter: "none" } : undefined}>
      <div className="topbar-side">{left}</div>
      {typeof title === "string" ? (title ? <h1 className="topbar-title">{title}</h1> : <div className="topbar-title" />) : <div className="topbar-title">{title}</div>}
      <div className="topbar-side topbar-side--right">{o.headerRight ? o.headerRight({ tintColor: tint }) : null}</div>
    </header>
  );
}

// ------------------------------------------------------------ the app root

const lazyCache = new Map<Loader, ComponentType<any>>();
/** The menu's screens and the check-in's, fetched once the first one is up, so a tap draws straight away. */
const AHEAD = ["/", "/check-in/place", "/check-in/people", "/check-in/drink", "/search/places", "/search/people", "/search/drinks", "/explore", "/calendar", "/me"];
/** Then the ones a tap away from those, once the phone has nothing better to do. Only the code: any place's page is every place's. */
const NEXT = ["/places/1", "/drinks/1", "/@me", "/notifications", "/settings", "/settings/preferences", "/settings/profile", "/recap", "/groups", "/crawls", "/visits/new", "/visits/1/edit", "/invite-out"];
const load = (l: Loader) => lazyCache.has(l) ? undefined : l().then((mod) => { if (!lazyCache.has(l)) lazyCache.set(l, mod.default); }, () => {});
/** One screen after the other, so a tap never waits behind all of them. `stopped` says when to leave off. */
async function preloadScreens(paths: string[], stopped: () => boolean) {
  for (const m of paths.map(matchPath)) {
    if (stopped()) return;
    if (m) await Promise.all([m.leaf, ...m.steps.flatMap((s) => s.node.layout ?? [])].map(load));
  }
}
function lazyOf(l: Loader) {
  if (!lazyCache.has(l)) lazyCache.set(l, lazy(l));
  return lazyCache.get(l)!;
}

/** A new screen takes the focus the tapped link had, on its title, so a keyboard or a screen reader goes on from there. Not over something already in use. */
function useFocusPage(path: string) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    let tries = 0, timer = 0;
    const look = () => {
      const on = document.activeElement;
      if (on && on !== document.body && on.isConnected) return;
      const title = document.querySelector<HTMLElement>("#main h1");
      if (!title && tries++ < 25) { timer = window.setTimeout(look, 120); return; }
      const to = title ?? document.getElementById("main");
      if (!to) return;
      to.tabIndex = -1;
      to.focus({ preventScroll: true });
    };
    timer = window.setTimeout(look, 60);
    return () => clearTimeout(timer);
  }, [path]);
}

/** Renders the matched route: each layout wraps the rest. */
export function ExpoRouterRoot({ notFound }: { notFound?: ReactNode }) {
  const loc = useLocationState();
  const match = useMemo(() => matchPath(loc.pathname), [loc.pathname]);
  useEffect(leaveFlow, [loc.pathname]);
  useFocusPage(loc.pathname);
  useEffect(() => {
    // The first screen goes first, however long it takes: on a slow line, these would hold it up.
    let timer = 0, gone = false;
    const look = () => {
      if (document.querySelector("#root .skel, #root .sk-below")) timer = window.setTimeout(look, 300);
      else preloadScreens([...AHEAD, ...NEXT], () => gone);
    };
    // Not before someone's signed in: the map alone is a fifth of the app.
    if (savedSession()) timer = window.setTimeout(look, 400);
    return () => { gone = true; clearTimeout(timer); };
  }, []);
  if (!match) return <>{notFound ?? <div className="page"><h1>{t("Not found")}</h1></div>}</>;
  const { steps, leaf, leafName, params } = match;
  const layoutIdx = steps.map((s, i) => (s.node.layout ? i : -1)).filter((i) => i >= 0);

  // Build from the inside out.
  const Leaf = lazyOf(leaf);
  // Only the screen is new for each address: the layouts around it, the menu among them, stay as they are.
  let render: () => ReactNode = () => <ErrorBoundary key={loc.pathname}><Leaf /></ErrorBoundary>;
  for (let k = layoutIdx.length - 1; k >= 0; k--) {
    const i = layoutIdx[k];
    const next = layoutIdx[k + 1] ?? steps.length;
    // Include the nested layout's own folder: (me)'s child for /settings/profile is "settings".
    const rel = steps.slice(i + 1, next === steps.length ? next : next + 1).map((s) => s.name);
    const name = next === steps.length ? [...rel, leafName].join("/") : rel.join("/");
    const base = "/" + steps.slice(0, i + 1).flatMap((s) => s.consumed).map(encodeURIComponent).join("/");
    const Layout = lazyOf(steps[i].node.layout!);
    const inner = render;
    const childRoute: ChildRoute = { name, base: base.endsWith("/") ? base : base + "/", render: inner };
    render = () => (
      <ChildContext.Provider value={childRoute}>
        <Layout />
      </ChildContext.Provider>
    );
  }
  return (
    <ParamsContext.Provider value={params}>
      <ErrorBoundary path={loc.pathname}>
        <Suspense fallback={<Loading />}>{render()}</Suspense>
      </ErrorBoundary>
    </ParamsContext.Provider>
  );
}
