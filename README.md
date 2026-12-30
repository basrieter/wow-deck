# WoW-Deck

**Your World of Warcraft action bars, right on your Stream Deck.**

WoW-Deck brings your in-game action bar buttons to your Elgato Stream Deck. Instead of assigning static icons to your keys, it captures the actual buttons displayed in World of Warcraft and keeps their Stream Deck images updated as the game changes. Swap a spell, change an action bar slot, or watch an ability go on cooldown, and your Stream Deck reflects what is visible in the game.

It works with **any** version of World of Warcraft and can also capture buttons from other games or Windows applications. No World of Warcraft addon, game-file changes, or manual icon management required.

## How it works

WoW-Deck takes snapshots of a configurable area of your game window containing your action bar buttons. You define a grid matching the layout of those buttons, then link each Stream Deck key to one position in that grid. The plugin crops that button's image and displays it on your Stream Deck, updating it periodically as the on-screen image changes.

![alt text](assets/wow-bar.png)

For example, if your action bar uses three rows of five buttons, you can assign the top-left spell to position `1-1` and the button in the second row, third column to `2-3`. You can arrange your Stream Deck keys however you like. The Stream Deck layout does not have to match the order of your in-game action bar.

![alt text](assets/stream-deck-bar.png)

You can assign the corresponding WoW keybinding to each grid position. Every Stream Deck key assigned to that position shows the same in-game slot and sends the same shortcut while WoW is the active window.

**Good to know:** WoW-Deck mirrors what is visible on screen rather than reading WoW's spells or action bars directly. Keep the relevant action bar visible and use windowed or borderless window mode. Images are refreshed at a configurable interval when capture frames are available, so updates are near-real-time rather than guaranteed instantaneous.

## Quick start for WoW players

### First time setup
1. **Add a button.** In the Stream Deck app, drag **WoW Action Bar Button** onto any empty Stream Deck key. Select it to open its settings.
2. **Choose your game window.** On first setup, find **Window settings** (under the shared grid configuration) and choose your running World of Warcraft window. If it is not listed, refresh the window list. You only need to configure the shared capture grid once, even if you add many buttons.


![alt text](assets/grid-settings.png)

3. **Set up the capture zone.** Click **Show window preview** and select the top-left corner of the action bar buttons you want to mirror. Configure the number of rows and columns, button width and height, and spacing between buttons so the grid matches your on-screen action bar. Save the shared grid settings. You can fine-tune the starting point with the arrow keys.
4. **Choose a button position.** For the Stream Deck key you added, select an **Action Bar Position** such as `1-1`, `1-2`, or `2-3`. Its display will show the corresponding in-game button.
5. **Optional: assign the position's shortcut.** Enter or learn the **Grid Position Shortcut** bound to that slot in WoW, such as `1` or `Shift+2`.

**_All keys use the same shared capture configuration._**

### Fill your Stream Deck
1. Add more **WoW Action Bar Button** actions.
2. Choose a grid position for each button. Buttons assigned to the same position share its shortcut and crop offset. Use **Grid position offset X/Y** to adjust the crop in physical pixels. Positive values move right/down and negative values move left/up.

After that, manage your spells and abilities in WoW as usual. The Stream Deck images follow the visible action bar, so you don't have to update icons manually.

---

## Technical documentation

A Windows 11 Stream Deck plugin that mirrors a rectangular grid of pixels from a selected window onto Stream Deck keys. Select any application, such as Notepad, for testing or select WoW Forever for use with the game. Each **WoW Action Bar Button** can send its grid position's shortcut while the selected window is foreground. The grid is arbitrary: arrange the game UI to match it. There is no game addon, OCR, spell detection, or service.

The display name is **WoW-Deck**. The plugin UUID is `com.wow-deck` and its action UUID is `com.wow-deck.button`; Elgato's validator rejects the bare `wow-deck` identifier because plugin UUIDs require reverse-DNS form.

## Prerequisites and install

- Windows 11 x64, Stream Deck 7.1 or newer, and the original 15-key Stream Deck. Other key-based Stream Decks can also host the action; the default layout is intended for 5×3.
- The manifest declares Windows minimum version `10` because Windows 11 reports OS version `10.0`; this avoids a false "more recent operating system" installer error. The target platform is Windows 11.
- Node.js 24 for development. A release build includes the Windows x64 native packages and uses Stream Deck's Node 24 runtime.
- A target application running in a window or borderless window. The Windows Graphics Capture API and MSVC runtime must be available.

```powershell
npm install
npm run lint
npm test
npm run build
npm run validate
npm run link
npm run restart
```

`npm run link` links the generated `com.wow-deck.sdPlugin` folder into Stream Deck. To make a distributable installer, run `npm run pack` and open the `.streamDeckPlugin` file in `dist`. The Elgato CLI may need developer mode enabled (`npx streamdeck dev`). It requires Node 24. The generated plugin folder contains all Windows x64 runtime binaries; do not copy just `bin/plugin.js`.

## Setup

1. Add **WoW Action Bar Button** to any key. Open its Property Inspector.
2. Under **Shared Grid Settings**, select any visible top-level window, including Notepad or a browser for testing. Click **Refresh window list** if it opened after the inspector. If the list is empty, click **Pick active window in 3 seconds** and switch to the target application before the countdown ends. You can also type an executable name (for example `notepad.exe`) and/or part of a window title, then save the shared grid. The picker uses Windows window enumeration independently of screen capture. A dropdown choice uses the window handle for exact selection while it exists, then falls back to executable and title after restart. A title-only target matches visible windows by substring. Some protected processes may appear with a `pid-...` label and will need reselection after restart. Manual matching still requires an accessible desktop window.
3. Save the target window, then click **Show window preview**. Click the top-left corner of your grid in the preview; the Inspector sets and saves `originX` and `originY`. With the preview focused, press **Left**, **Right**, **Up**, or **Down** to move the selected point by one physical pixel per keypress. Hold a key to move repeatedly; the grid saves when you release it or pause. The green outline shows the window client area, and the orange marker shows the chosen origin. Enter cell width/height, gaps, rows, and columns in shared settings, then save. All values are **physical pixels relative to the top left of the selected window's client area**, excluding the title bar. The preview uses the existing shared capture frame and is generated only when requested. It is scaled down for the Inspector, so the arrow keys or numeric fields help with single-pixel precision on a large window. At 125% Windows scaling, use actual captured pixel distances, not unscaled UI units. The plugin requests per-monitor DPI awareness before querying the window. If another component already fixed process DPI awareness or a display mode changes, recalibrate and verify the crop.
4. For each button, choose **Action Bar Position**, such as `2-3`, and set the **Grid Position Shortcut** once per position. Shortcut changes save automatically to the shared grid. A blank shortcut still mirrors the selected cell.

When upgrading from per-button shortcuts, the Inspector shows the previous shortcut for an unconfigured position. Check it against the WoW binding, then enter or learn the shortcut for that position. If multiple buttons previously sent different shortcuts for the same position, choose the one bound to that slot in WoW.

The default 3×5 reference grid is:

```text
1-1   1-2   1-3   1-4   1-5
2-1   2-2   2-3   2-4   2-5
3-1   3-2   3-3   3-4   3-5
```

Suggested editable shortcuts in row order are `1 2 3 4 5`, `6 7 8 9 0`, and `- = Shift+1 Shift+2 Shift+3`. Actions can be moved, duplicated, or placed on multiple devices. **All connected Stream Decks on this computer share one grid and one capture session.** Each button chooses a cell and follows that cell's shortcut.

Shortcuts support one main key (`A`–`Z`, `0`–`9`, `F1`–`F12`, `-`, `=`, arrows, Space, Enter, Tab, Esc) and optional Ctrl, Alt, Shift. Click **Learn shortcut** and press the desired combination, or type it with plus or hyphen separators, for example `Ctrl+Alt+Shift+F1` or `Ctrl-Alt-Shift-F1`. OS-reserved combinations may not reach the inspector. They use Win32 virtual keys and the active Windows keyboard layout. The plugin sends key-down on press and key-up on release, with modifiers in order. It never activates or focuses the selected window on your behalf. If another app is foreground when a key is pressed, it sends nothing. User-level `SendInput` cannot promise that a game accepts synthetic input; some games reject it. If that happens, use Stream Deck's built-in Hotkey action on a separate key for input and keep this action for images.

## Window capture limits and troubleshooting

Capture uses one Windows Graphics Capture session for the selected window. It can work in normal windowed and borderless fullscreen modes. Minimized windows, exclusive fullscreen, protected or inaccessible windows, a disabled capture service, or Windows capture permissions may block frames. Windows may draw a capture border or require permission depending on system settings. Occlusion behavior depends on the Windows capture implementation. The plugin does not elevate, inject into, or read memory from the game.

The selected window is identified by executable name and/or title and re-discovered after restart when possible. Move or resize it freely, but verify grid coordinates when the client area resolution changes. The plugin compares Windows' visible frame bounds with the captured frame before mapping the client area; this helps with Chrome and other apps that use custom borders. A few clipped client pixels at a window edge do not stop interior cells from working. A cell that extends outside the captured frame shows **Invalid cell**. If **Client area unavailable** persists, check the plugin log for frame and window dimensions, then check display scaling and window mode. With no selected/running window, minimized window, or failed capture, keys show a visible fallback. Native module loading errors show **Module error** and are written to the plugin log.

On Windows, the plugin log is at `%APPDATA%\Elgato\StreamDeck\Plugins\com.wow-deck.sdPlugin\logs\com.wow-deck.0.log`. The Stream Deck application log is at `%APPDATA%\Elgato\StreamDeck\logs\StreamDeck.log` on current installations; older versions use `StreamDeck0.log`. If the plugin crashes before its logger starts, the plugin log may not exist, but the application log will show `com.wow-deck` terminating. Open these paths in File Explorer by pasting them into its address bar. Reinstalling removes plugin logs, so copy them first if reporting an issue.

The capture API supplies one whole selected-window frame; it cannot limit the native window capture to the action-bar region. Before reading frame pixels into Node.js, WoW-Deck now crops the native frame once to the bounding rectangle of the active mapped cells. It then hashes and renders cells from that smaller buffer. A preview explicitly reads the whole frame on demand. The plugin processes at most one frame per configured interval (100, 150, 200, 250, 500, 1000, or 2000 ms). The interval is a rate limit, not a promise to produce a fresh frame: Windows may deliver no frame when the window is static. Thus 100 ms and 2000 ms can look identical during static or infrequently changing content. Non-square cells are scaled to fit on a dark square without stretching.

Unchanged cell pixels reuse their prior PNG without encoding again. Identical button images are not resent to Stream Deck.

The shared **Image padding** setting adds a transparent border of 0–71 pixels on each side of the final 144 × 144 key image. The captured image is scaled to fit inside that border. Existing configurations default to zero padding.

## Profiling and development

Compare the plugin process CPU and memory in Task Manager while the game is idle and active. Capture warnings and failures appear in the plugin log. No CPU or game FPS target has been measured here.

`npm run lint` runs TypeScript checking and ESLint. Tests cover row-column placement, bounds, dropdown options, settings normalization, shortcut parsing, crop comparison, and BGRA color conversion.

`npm audit --omit=dev` currently reports a high-severity memory-exhaustion advisory in `zod`, pulled in by the official SDK's `@elgato/utils`. The SDK requires Zod 3, and npm's suggested downgrade would remove the current SDK APIs used here. This plugin does not expose an HTTP endpoint; review SDK updates before distributing broadly.

## Windows 11 hardware smoke test

0. Open Notepad. Select it from **Target Window**, or enter `notepad.exe` manually, save the shared grid, and map one cell within its client area. Confirm the key shows Notepad content. This checks arbitrary-window selection before testing WoW.
1. Install/link the plugin, connect the original 15-key Deck, and add two buttons mapped to `2-3`. Set the position's shortcut from either button and confirm their images and shortcuts match. Assign one button to another position and confirm it follows that position's shortcut.
2. Configure the shared origin, size, and gaps once. Move the origin; confirm both buttons update after the next refresh. Change a visible spell icon or cooldown and check the next image.
3. Shrink the grid below row 2 or column 3. Confirm the dropdown marks `2-3` invalid and the button shows **Invalid cell**. Restore it.
4. With WoW foreground, press and hold a mapped key and check the configured binding in game. Release it and confirm no stuck key. Repeat with another application foreground; confirm it receives no shortcut.
5. Minimize/close and reopen WoW; confirm fallback and reconnect. Move WoW to a monitor at 125% scaling and verify the crop stays aligned. Recheck after a resize.
6. Add buttons across two Stream Decks if available and confirm buttons assigned to the same position share its shortcut. Check CPU, memory, and image update frequency.

## Native and SDK notes

The current [Stream Deck SDK](https://docs.elgato.com/streamdeck/sdk/guides/keys/) provides action lifecycle events and image data URLs; [global settings](https://docs.elgato.com/streamdeck/sdk/guides/settings/) synchronize the shared grid. The [manifest](https://docs.elgato.com/streamdeck/sdk/references/manifest/) requests SDK v3, Stream Deck 7.1+, and Node 24. The [CLI](https://docs.elgato.com/streamdeck/cli/intro/) builds and validates the plugin. Physical key coordinates exist in the protocol, but are intentionally not used as game-cell assignments.

[`@screen-capture/node` 1.1.0](https://github.com/tux-tn/node-screen-capture) uses Windows Graphics Capture, exposes window discovery and one async window session, requires Windows 10 1903+ and Node 20.17+/24-compatible N-API, and is MIT licensed. [`koffi` 3.3.4](https://koffi.dev/) is an MIT-licensed N-API 8 FFI package used only for `SendInput` and client-area Win32 calls. [`sharp` 0.35.5](https://sharp.pixelplumbing.com/) handles PNG resizing. The build copies their Windows x64 native binaries and runtime dependencies. They loaded under a local Windows Node 24.22.1 process; this does **not** establish successful capture or WoW input on a real desktop. The Stream Deck 7.6 documentation lists its Node 24 runtime as 24.22.1, but a hardware test remains necessary.
