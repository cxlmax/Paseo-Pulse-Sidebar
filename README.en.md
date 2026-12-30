# Pulse Sidebar

[简体中文](README.md) | English

A Paseo sidebar that groups conversations by host and project. See what’s still running and which replies you haven’t read.

- **Recent tasks** shows up to 15 conversations across all online hosts, newest AI text reply first. You can collapse it independently. Opening a conversation doesn’t change its rank.
- **Task lists** keep long-term and short-term work separate. Use `⋯` to add a conversation to either list. It then disappears from Recent tasks and the project list.
- **Conversation titles** normally show your last message. Renaming a conversation keeps its title in place until you choose `⋯ → Restore automatic preview`.

## Install

Both the host and client require Paseo 0.19.0 or later. Run this on the machine hosting the Paseo daemon:

```sh
paseo plugin install git:cxlmax/Paseo-Pulse-Sidebar
```

Approve the plugin, then select **Settings → Sidebar → View → Pulse Sidebar**. On desktop and mobile, select the sidebar from the same host to sync task lists.

## Preview

Light mode (left) and **Settings → Appearance → Theme → Night Notebook** (right). Both screenshots use sample data.

<p>
  <img src="docs/screenshots/light-en.png" width="42%" alt="Light sidebar showing task lists, recent tasks across hosts and projects">
  <img src="docs/screenshots/night-en.png" width="42%" alt="Night Notebook with host stickers, running indicators and unread replies">
</p>
