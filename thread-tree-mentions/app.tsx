import {
  definePluginApp,
  experimental_readPromptMentionClipboard as readMention,
  experimental_useSidebarThreads as useSidebarThreads,
  useSidebarThreadDraft,
  useSidebarThreadRowStatus,
  type PluginSidebarThread,
} from "@get-bb/plugin-sdk/app";
import { useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { RowStatusGlyph } from "./sidebar/ThreadGlyph";
import { resolveRowGlyph, rollupGlyph } from "./sidebar/statusGlyph";
import { statusLook } from "./sidebar/statusLook";
import { threadSymbols } from "./sidebar/threadIdentity";
import { foldState } from "./sidebar/tree";
import { treeColor } from "./sidebar/treeColor";
import { mentionStore, readSlots, type Target } from "./lib/mentions";

const store = mentionStore(readMention);

// Keep BB's label, focus, selection, clipboard attributes and handlers intact.
const css = `
.prompt-mention-pill[data-tt-mention] > :first-child:not(.truncate):not([data-tt-icon]) { display:none !important }
.prompt-mention-pill[data-tt-mention] { padding-inline: 1px; }
.prompt-mention-pill[data-tt-mention]:not(.prompt-mention-pill--selected):not(:focus-visible) {
  color: color-mix(in oklab, var(--tt-ink) 35%, var(--foreground));
  background: transparent;
  border-color: transparent;
  box-shadow: none;
}
.prompt-mention-pill[data-tt-mention]:is(a, [role="link"]):hover > .truncate {
  text-decoration: underline;
  text-underline-offset: 2px;
}
.prompt-mention-pill > [data-tt-icon] > svg[data-thread-state="running"] {
  stroke-width: 2.8;
}
.prompt-mention-pill > [data-tt-icon] {
  display:inline-flex; align-self:center; align-items:center; justify-content:center;
  flex:none; order:-1; width:16px; height:16px; margin-right:2px; user-select:none; pointer-events:none;
}
`;

function Icon({ target, thread, symbol }: { target: Target; thread: PluginSidebarThread; symbol?: string }) {
  const { pill, rollup } = target;
  const { hasUnsubmittedDraft } = useSidebarThreadDraft(thread.id);
  const own = resolveRowGlyph(thread, hasUnsubmittedDraft, useSidebarThreadRowStatus(thread.id));
  const glyph = rollup ? rollupGlyph(rollup, own.label) : own;
  const state = rollup ?? foldState(thread);
  const tint = treeColor(thread.id);
  const label = glyph.label || statusLook[state].label;
  useLayoutEffect(() => {
    pill.setAttribute("data-tt-mention", "");
    pill.style.setProperty("--tt-ink", tint);
    return () => {
      pill.removeAttribute("data-tt-mention");
      pill.style.removeProperty("--tt-ink");
    };
  }, [pill, tint]);
  return createPortal(
    <span data-tt-icon="" data-bb-plugin="thread-tree-mentions" role="img" aria-label={label} contentEditable={false}>
      <RowStatusGlyph glyph={glyph} state={state} symbol={symbol} tint={tint} />
    </span>,
    pill,
  );
}

function LiveMentions({ targets }: { targets: Target[] }) {
  const { threads, status } = useSidebarThreads();
  const active = useMemo(() => new Map(threads.filter(t => !t.isHidden).map(t => [t.id, t])), [threads]);
  const needsArchive = status === "ready" && targets.some(t => !active.has(t.id));
  const archived = useSidebarThreads({ experimental_lifecycles: ["archived"], experimental_enabled: needsArchive });
  const all = useMemo(() => {
    const known = new Map(active);
    if (needsArchive) for (const t of archived.threads) if (!t.isHidden && !known.has(t.id)) known.set(t.id, t);
    return known;
  }, [active, archived.threads, needsArchive]);
  const symbols = useMemo(() => {
    const map = threadSymbols(threads, readSlots());
    if (needsArchive) for (const [id, path] of threadSymbols(archived.threads)) if (!map.has(id)) map.set(id, path);
    return map;
  }, [threads, archived.threads, needsArchive]);
  return targets.map(target => {
    const thread = all.get(target.id);
    return thread ? <Icon key={target.key} target={target} thread={thread} symbol={symbols.get(target.id)} /> : null;
  });
}

function Mentions() {
  const targets = useSyncExternalStore(store.subscribe, store.snapshot);
  return targets.length ? <LiveMentions targets={targets} /> : null;
}

export default definePluginApp(app => {
  app.contentScripts.register({
    id: "native-mentions",
    mount() {
      const style = document.createElement("style");
      style.textContent = css;
      document.head.append(style);
      const stop = store.mount();
      return () => { stop(); style.remove(); };
    },
  });
  app.slots.experimental_appOverlay({ id: "mention-icons", component: Mentions });
});
