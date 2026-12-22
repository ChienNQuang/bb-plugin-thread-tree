# Thread Tree Mentions

This companion keeps the installed Thread Tree plugin on its Git update channel.
It uses BB's app overlay for live sidebar data and a content script for native mention pills.
It reads the saved Thread Tree icon slots and never writes to the sidebar or the draft.
Unknown threads retain their native appearance.

Run `node sync-sidebar.mjs /path/to/bb-plugin-thread-tree` to refresh the shared source snapshot
from the matching Thread Tree checkout. The default source is the parent directory.
Run `npm ci`, `npm run typecheck`, `npm test` and `bb plugin build` before installing the local path.
Tested with BB 0.52.0 and Thread Tree b420cf49c237. The native pill markup and
the sidebar's local storage key are integration points to check after upgrades.
