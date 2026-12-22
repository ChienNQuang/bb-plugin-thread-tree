import type { RollupState } from "../sidebar/tree.ts";

export function messageThreadId(href: string, base: string): string | null {
  try {
    const url = new URL(href, base);
    if (url.origin !== new URL(base).origin) return null;
    return /^\/(?:projects\/[^/]+\/)?threads\/(thr_[a-z0-9_-]+)\/?$/i.exec(url.pathname)?.[1] ?? null;
  } catch {
    return null;
  }
}

export function readSlots(): string[] {
  try {
    const slots: unknown = JSON.parse(localStorage.getItem("bb-plugin-thread-tree:thread-symbols") ?? "[]");
    return Array.isArray(slots) ? slots.filter((value): value is string => typeof value === "string") : [];
  } catch {
    return [];
  }
}

export type Target = { pill: HTMLElement; id: string; key: number; rollup: RollupState | null };
type ReadMention = (pill: HTMLElement) => { mention: { kind: string; threadId?: string } } | null;

const PILL = ".prompt-mention-pill";
const ROW = '[role="treeitem"][data-thread-row][data-thread-id]';
const TRACKED = PILL + "," + ROW;
const states = new Set(["running", "input", "waiting", "error", "unread"]);

/** Only native BB mentions. A link pointing at a particular message has no clipboard resource. */
function targetId(pill: HTMLElement, read: ReadMention): string | null {
  if (pill.closest("[data-thread-row],pre,code")) return null;
  if (pill.hasAttribute("data-prompt-mention")) {
    const resource = read(pill)?.mention;
    return resource?.kind === "thread" ? resource.threadId ?? null : null;
  }
  return pill.matches("a[href]") ? messageThreadId(pill.getAttribute("href")!, location.href) : null;
}

export function mentionStore(read: ReadMention) {
  let targets: Target[] = [];
  let serial = 0;
  const listeners = new Set<() => void>();
  const notify = (next: Target[]) => {
    targets = next;
    for (const listener of listeners) listener();
  };
  return {
    snapshot: () => targets,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    mount() {
      const pills = new Map<HTMLElement, Target>();
      let changed = false;
      function visit(el: HTMLElement) {
        const id = targetId(el, read);
        if (pills.get(el)?.id === (id ?? undefined)) return;
        if (id) pills.set(el, { pill: el, id, key: ++serial, rollup: null });
        else pills.delete(el);
        changed = true;
      }
      function scan(root: Element) {
        if (root instanceof HTMLElement && root.matches(PILL)) visit(root);
        root.querySelectorAll<HTMLElement>(PILL).forEach(visit);
      }
      function flush() {
        // A collapsed parent can inherit a more urgent state from a child.
        const folded = new Map<string, RollupState>();
        if (pills.size) {
          for (const row of document.querySelectorAll<HTMLElement>(ROW + "[data-rollup]")) {
            const { threadId, rollup } = row.dataset;
            if (threadId && rollup && states.has(rollup)) folded.set(threadId, rollup as RollupState);
          }
        }
        for (const [el, target] of pills) {
          if (!el.isConnected) {
            pills.delete(el);
            changed = true;
            continue;
          }
          const rollup = folded.get(target.id) ?? null;
          if (rollup !== target.rollup) {
            pills.set(el, { ...target, rollup });
            changed = true;
          }
        }
        if (changed) notify([...pills.values()]);
        changed = false;
      }
      const observer = new MutationObserver(records => {
        let refresh = false;
        for (const record of records) {
          if (record.type === "attributes" && record.target instanceof HTMLElement) {
            if (record.target.matches(PILL)) visit(record.target);
            if (record.target.matches(ROW)) refresh = true;
            continue;
          }
          for (const node of record.addedNodes) {
            if (!(node instanceof Element)) continue;
            scan(node);
            if (pills.size && (node.matches(ROW) || node.querySelector(ROW))) refresh = true;
          }
          if (pills.size && !refresh) {
            for (const node of record.removedNodes) {
              if (node instanceof Element && (node.matches(TRACKED) || node.querySelector(TRACKED))) {
                refresh = true;
                break;
              }
            }
          }
        }
        if (refresh || changed) flush();
      });
      scan(document.body);
      flush();
      observer.observe(document.body, {
        subtree: true, childList: true, attributes: true,
        attributeFilter: ["data-prompt-mention", "data-prompt-mention-resource", "data-prompt-mention-serialized-text", "href", "data-rollup", "data-thread-id"],
      });
      return () => {
        observer.disconnect();
        pills.clear();
        notify([]);
      };
    },
  };
}
