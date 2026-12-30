// Inspector defaults and local state mirror the button and shared grid settings.
const $ = id => document.getElementById(id);
const defaults = {
    windowProcess: "",
    windowTitle: "",
    windowHandle: 0,
    originX: 0,
    originY: 0,
    cellWidth: 48,
    cellHeight: 48,
    rowCount: 3,
    columnCount: 5,
    horizontalGap: 0,
    verticalGap: 0,
    padding: 0,
    cellOffsets: {},
    cellShortcuts: {},
    captureInterval: 1000
};
let socket,
    uuid,
    action,
    grid = { ...defaults },
    settings = { position: "", live: true },
    windows = [];
let learning = false;
let selectedHandle = 0;
let windowDiagnostic = "";
let receivedPluginState = false;
let receivedGrid = false;
let pendingActionSave;
let pendingGridSave;
let pendingPick = 0;
let preview = null;
let pendingPreview = 0;
let originSaveTimer = null;
let originDirty = false;
const numeric = [
    "originX",
    "originY",
    "cellWidth",
    "cellHeight",
    "rowCount",
    "columnCount",
    "horizontalGap",
    "verticalGap",
    "padding",
    "captureInterval"
];
// Send a Stream Deck protocol event using this inspector's context.
function send(event, payload) {
    if (socket?.readyState !== 1) {
        return false;
    }
    const message = {
        event,
        context: uuid
    };
    if (["getSettings", "setSettings", "sendToPlugin"].includes(event)) {
        message.action = action;
    }
    if (payload !== undefined) {
        message.payload = payload;
    }
    socket.send(JSON.stringify(message));
    return true;
}
// Request a settings refresh and report a timeout if a save is not acknowledged.
function confirmSave(kind, expected) {
    const pending = { expected };
    if (kind === "button") {
        pendingActionSave = pending;
    }
    else {
        pendingGridSave = pending;
    }
    setStatus(`Saving ${kind} settings…`);
    setTimeout(() => {
        if ((kind === "button" ? pendingActionSave : pendingGridSave) !== pending) {
            return;
        }
        send(kind === "button" ? "getSettings" : "getGlobalSettings");
    }, 200);
    setTimeout(() => {
        if ((kind === "button" ? pendingActionSave : pendingGridSave) !== pending) {
            return;
        }
        setStatus(
            `${kind === "button" ? "Button" : "Shared grid"} settings could not be confirmed. Check the Stream Deck connection.`
        );
        if (kind === "button") {
            pendingActionSave = undefined;
        }
        else {
            pendingGridSave = undefined;
        }
    }, 3000);
}
// Accept a save acknowledgement only when it contains the expected settings.
function receivedSave(kind, actual) {
    const pending = kind === "button" ? pendingActionSave : pendingGridSave;
    if (!pending) {
        return false;
    }
    if (
        !Object.entries(pending.expected).every(
            ([key, value]) => typeof value === "object" && value !== null
                ? JSON.stringify(actual?.[key]) === JSON.stringify(value)
                : actual?.[key] === value
        )
    ) {
        return false;
    }
    if (kind === "button") {
        pendingActionSave = undefined;
    }
    else {
        pendingGridSave = undefined;
    }
    setStatus(`${kind === "button" ? "Button" : "Shared grid"} settings saved`);
    if (kind === "grid" && preview) {
        $("previewHint").textContent
            = `Origin X ${actual.originX}, Y ${actual.originY} saved. Use the arrow keys for one-pixel adjustments.`;
    }
    return true;
}
// Validate supported modifiers and keys before saving a shortcut.
function validShortcut(text) {
    let remaining = text.trim().toUpperCase();
    const parts = [];
    while (true) {
        const prefix = /^(CTRL|CONTROL|ALT|SHIFT)\s*[+-]\s*/.exec(remaining);
        if (!prefix) {
            break;
        }
        parts.push(prefix[1] === "CONTROL" ? "CTRL" : prefix[1]);
        remaining = remaining.slice(prefix[0].length);
    }
    const key = remaining.trim();
    const mods = new Set(parts);
    return (
        !!key
        && mods.size === parts.length
        && (/^[A-Z0-9]$/.test(key)
            || /^F(?:[1-9]|1[0-2])$/.test(key)
            || [
                "-",
                "=",
                "UP",
                "DOWN",
                "LEFT",
                "RIGHT",
                "SPACE",
                "ENTER",
                "TAB",
                "ESC",
                "ESCAPE"
            ].includes(key))
    );
}
// Update the connection and operation status shown in the inspector.
function setStatus(text) {
    $("status").textContent = text;
}
// Discard the preview and any pending origin adjustment.
function clearPreview() {
    if (originSaveTimer !== null) {
        clearTimeout(originSaveTimer);
    }
    originSaveTimer = null;
    originDirty = false;
    preview = null;
    $("previewWrap").hidden = true;
    $("previewImage").src = "";
}
// Map the client-area outline and grid origin onto the scaled preview image.
function drawPreviewOverlay() {
    if (!preview) {
        return;
    }
    const { frameWidth, frameHeight, client } = preview;
    const left = Math.max(0, client.x);
    const top = Math.max(0, client.y);
    const right = Math.min(frameWidth, client.x + client.width);
    const bottom = Math.min(frameHeight, client.y + client.height);
    const outline = $("previewClient");
    outline.style.left = `${(left / frameWidth) * 100}%`;
    outline.style.top = `${(top / frameHeight) * 100}%`;
    outline.style.width = `${(Math.max(0, right - left) / frameWidth) * 100}%`;
    outline.style.height = `${(Math.max(0, bottom - top) / frameHeight) * 100}%`;
    const marker = $("previewMarker");
    const x = client.x + Number($("originX").value);
    const y = client.y + Number($("originY").value);
    marker.style.display
        = x >= 0 && x < frameWidth && y >= 0 && y < frameHeight ? "block" : "none";
    marker.style.left = `${(x / frameWidth) * 100}%`;
    marker.style.top = `${(y / frameHeight) * 100}%`;
}
// Save keyboard origin adjustments together after a pause or key release.
function saveNudgedOrigin() {
    if (!originDirty) {
        return;
    }
    if (originSaveTimer !== null) {
        clearTimeout(originSaveTimer);
    }
    originSaveTimer = null;
    originDirty = false;
    $("previewHint").textContent
        = `Origin X ${$("originX").value}, Y ${$("originY").value}; saving…`;
    $("saveGrid").onclick();
}
// Populate grid positions while preserving assignments outside the current grid.
function drawPositions() {
    const select = $("position"),
        old = settings.position;
    select.replaceChildren();
    select.add(new Option("Choose a cell", ""));
    for (let r = 1; r <= grid.rowCount; r++) {
        for (let c = 1; c <= grid.columnCount; c++) {
            select.add(new Option(`${r}-${c}`, `${r}-${c}`));
        }
    }
    if (old && !Array.from(select.options).some(o => o.value === old)) {
        select.add(new Option(`${old} (invalid in current grid)`, old));
    }
    select.value = old;
}
// Populate discovered windows and retain a manually entered target when needed.
function drawWindows() {
    const el = $("window"),
        selected = JSON.stringify([
            $("windowProcess").value.trim(),
            $("windowTitle").value.trim(),
            selectedHandle
        ]);
    el.replaceChildren();
    el.add(
        new Option(
            "Choose a window or enter a target below",
            JSON.stringify(["", "", 0])
        )
    );
    for (const w of windows) {
        el.add(
            new Option(
                `${w.process} — ${w.title || "[untitled]"}`,
                JSON.stringify([w.process, w.title, w.handle])
            )
        );
    }
    if (
        selected !== JSON.stringify(["", "", 0])
        && !Array.from(el.options).some(o => o.value === selected)
    ) {
        el.add(new Option("Manual target", selected));
    }
    el.value = selected;
    $("windowHint").textContent = windows.length
        ? `${windows.length} visible windows found. Choose any application, then save the shared grid.`
        : windowDiagnostic
            || "No windows listed. Open a desktop app and click Refresh.";
}
// Refresh the shared grid and window controls from the current settings.
function drawGrid() {
    numeric.forEach(id => ($(id).value = grid[id]));
    $("windowProcess").value = grid.windowProcess;
    $("windowTitle").value = grid.windowTitle;
    selectedHandle = grid.windowHandle || 0;
    drawPositions();
    drawWindows();
    if (preview && selectedHandle && preview.windowHandle !== selectedHandle) {
        clearPreview();
    }
    drawPreviewOverlay();
}
// Refresh controls belonging to the selected Stream Deck action.
function drawAction() {
    drawPositions();
    drawOffsets();
    $("live").checked = settings.live !== false;
    drawShortcut();
}
// Show the shortcut that every button assigned to this position will use.
function drawShortcut() {
    const position = settings.position;
    const [row, column] = position.split("-").map(Number);
    const enabled = receivedGrid && row >= 1 && row <= grid.rowCount && column >= 1 && column <= grid.columnCount;
    const shortcut = enabled ? grid.cellShortcuts?.[position] ?? "" : "";
    $("shortcut").value = shortcut;
    $("shortcut").disabled = !enabled;
    $("learnShortcut").disabled = !enabled;
    if (!enabled) {
        setLearning(false);
    }
    const hint = $("shortcutHint");
    hint.style.color = "#bbb";
    hint.textContent = enabled
        ? `Shared by all buttons using ${position}. Match the binding in WoW.`
        : "Choose a valid grid position to set its shortcut.";
    if (enabled && !shortcut && settings.shortcut && validShortcut(settings.shortcut)) {
        hint.textContent += ` This button previously used ${settings.shortcut}.`;
    }
}
// Show the shared offset for the selected grid position, defaulting to zero.
function drawOffsets() {
    const offset = grid.cellOffsets?.[settings.position];
    $("offsetX").value = offset?.x ?? 0;
    $("offsetY").value = offset?.y ?? 0;
    $("offsetX").disabled = !settings.position;
    $("offsetY").disabled = !settings.position;
}
// Translate browser key codes into the supported shortcut key names.
function learnedMain(code) {
    if (/^Key[A-Z]$/.test(code)) {
        return code.slice(3);
    }
    if (/^Digit[0-9]$/.test(code)) {
        return code.slice(5);
    }
    if (/^F(?:[1-9]|1[0-2])$/.test(code)) {
        return code;
    }
    return (
        {
            Minus: "-",
            Equal: "=",
            Space: "Space",
            Enter: "Enter",
            Tab: "Tab",
            Escape: "Esc",
            ArrowUp: "Up",
            ArrowDown: "Down",
            ArrowLeft: "Left",
            ArrowRight: "Right"
        }[code] || null
    );
}
// Toggle shortcut capture and guide the user to press a key.
function setLearning(value) {
    learning = value;
    $("learnShortcut").textContent = value ? "Cancel learning" : "Learn shortcut";
    if (value) {
        setStatus("Press your shortcut now");
        $("learnShortcut").focus();
    }
}
// Capture a shortcut before the browser handles the key normally.
document.addEventListener(
    "keydown",
    (event) => {
        if (!learning) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) {
            return;
        }
        if (
            [
                "ControlLeft",
                "ControlRight",
                "AltLeft",
                "AltRight",
                "ShiftLeft",
                "ShiftRight"
            ].includes(event.code)
        ) {
            return;
        }
        if (event.metaKey) {
            setStatus("Windows-key shortcuts are not supported");
            return;
        }
        const main = learnedMain(event.code);
        if (!main) {
            setStatus("That key is not supported");
            return;
        }
        const shortcut = [
            event.ctrlKey && "Ctrl",
            event.altKey && "Alt",
            event.shiftKey && "Shift",
            main
        ]
            .filter(Boolean)
            .join("+");
        setLearning(false);
        saveShortcut(shortcut);
    },
    true
);
// Persist the shortcut under the selected grid position.
function saveShortcut(shortcut) {
    if ($("shortcut").disabled) {
        return;
    }
    const cellShortcuts = { ...grid.cellShortcuts };
    if (shortcut) {
        cellShortcuts[settings.position] = shortcut;
    }
    else {
        delete cellShortcuts[settings.position];
    }
    const next = { ...grid, cellShortcuts };
    if (!send("setGlobalSettings", next)) {
        setStatus("Stream Deck disconnected; grid position shortcut was not saved");
        return;
    }
    grid = next;
    drawShortcut();
    confirmSave("grid", next);
}
// Persist this action's settings and wait for Stream Deck to confirm them.
function saveAction() {
    const expected = { ...settings };
    delete expected.mirror;
    if (send("setSettings", expected)) {
        confirmSave("button", expected);
    }
    else {
        setStatus("Stream Deck disconnected; button settings were not saved");
    }
}
// Stream Deck calls this entry point to register and initialize the inspector.
window.connectElgatoStreamDeckSocket = (
    port,
    pluginUuid,
    registerEvent,
    _info,
    actionInfo
) => {
    uuid = pluginUuid;
    let data = JSON.parse(actionInfo);
    action = data.action;
    settings = { ...settings, ...data.payload?.settings };
    delete settings.offsetX;
    delete settings.offsetY;
    delete settings.mirror;
    if (typeof settings.live !== "boolean") {
        settings.live = true;
    }
    drawAction();
    socket = new WebSocket(`ws://127.0.0.1:${port}`);
    socket.onopen = () => {
        socket.send(JSON.stringify({ event: registerEvent, uuid }));
        send("getGlobalSettings");
        send("getSettings");
        send("sendToPlugin", { type: "refresh" });
        setTimeout(() => {
            if (!receivedPluginState && socket?.readyState === 1) {
                setStatus("Plugin did not respond");
                $("windowHint").textContent
                    = "No window list arrived from the plugin. Check whether the key shows Module error.";
            }
        }, 3000);
    };
    // Apply settings acknowledgements and responses from the plugin.
    socket.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.event === "didReceiveGlobalSettings") {
            if (!pendingGridSave || receivedSave("grid", m.payload.settings)) {
                receivedGrid = true;
                grid = { ...defaults, ...m.payload.settings };
                delete grid.debugLogging;
                delete grid.hashChangeDetection;
                drawGrid();
                drawOffsets();
                drawShortcut();
            }
        }
        if (m.event === "didReceiveSettings") {
            if (!pendingActionSave || receivedSave("button", m.payload.settings)) {
                settings = { position: "", live: true, ...m.payload.settings };
                delete settings.offsetX;
                delete settings.offsetY;
                delete settings.mirror;
                if (typeof settings.live !== "boolean") {
                    settings.live = true;
                }
                drawAction();
            }
        }
        if (m.event === "sendToPropertyInspector" && m.payload?.type === "state") {
            receivedPluginState = true;
            if (Array.isArray(m.payload.windows)) {
                windows = m.payload.windows;
                windowDiagnostic = m.payload.windowDiagnostic || "";
                drawWindows();
            }
            if (!pendingActionSave && !pendingGridSave) {
                setStatus(m.payload.status || "Ready");
            }
        }
        if (
            m.event === "sendToPropertyInspector"
            && m.payload?.type === "pickResult"
        ) {
            pendingPick = 0;
            setStatus(m.payload.message || "Window pick finished");
        }
        if (
            m.event === "sendToPropertyInspector"
            && m.payload?.type === "preview"
        ) {
            pendingPreview = 0;
            preview = m.payload;
            $("previewImage").src = preview.dataUrl;
            $("previewWrap").hidden = false;
            $("previewHint").textContent
                = "Green outline: client area. Click the grid's top-left corner, then use arrow keys for one-pixel adjustments. Changes save automatically.";
            drawPreviewOverlay();
            $("previewWrap").focus();
        }
        if (
            m.event === "sendToPropertyInspector"
            && m.payload?.type === "previewError"
        ) {
            pendingPreview = 0;
            $("previewHint").textContent = m.payload.message;
        }
    };
    socket.onclose = () => {
        receivedGrid = false;
        drawShortcut();
        pendingActionSave = undefined;
        pendingGridSave = undefined;
        pendingPick = 0;
        pendingPreview = 0;
        clearPreview();
        setStatus("Stream Deck disconnected");
    };
};
// The position and live setting belong to the button. Offsets and shortcuts belong to the grid position.
$("learnShortcut").onclick = () => setLearning(!learning);
$("position").onchange = () => {
    setLearning(false);
    if (settings.position !== $("position").value) {
        delete settings.shortcut;
    }
    settings.position = $("position").value;
    drawOffsets();
    drawShortcut();
    saveAction();
};
for (const id of ["offsetX", "offsetY"]) {
    $(id).onchange = () => {
        const input = $(id);
        const value = Number(input.value);
        if (input.value === "" || !input.checkValidity() || !Number.isInteger(value) || Math.abs(value) > 100000) {
            setStatus(`Invalid ${id}`);
            return;
        }
        if (!receivedGrid || !settings.position) {
            setStatus("Load the shared grid and choose a position first");
            return;
        }
        const offset = { x: 0, y: 0, ...grid.cellOffsets?.[settings.position] };
        offset[id === "offsetX" ? "x" : "y"] = value;
        const next = { ...grid, cellOffsets: { ...grid.cellOffsets, [settings.position]: offset } };
        if (!send("setGlobalSettings", next)) {
            setStatus("Stream Deck disconnected; grid position offset was not saved");
            return;
        }
        grid = next;
        confirmSave("grid", next);
    };
}
$("live").onchange = () => {
    settings.live = $("live").checked;
    saveAction();
};
$("shortcut").onchange = () => {
    const text = $("shortcut").value.trim();
    if (text && (text.length > 64 || !validShortcut(text))) {
        $("shortcutHint").style.color = "#ff7979";
        setStatus("Invalid shortcut");
        return;
    }
    saveShortcut(text);
};
// Window selection supports a discovered window, manual matching, or a timed picker.
$("refresh").onclick = () => send("sendToPlugin", { type: "refresh" });
$("pickWindow").onclick = () => {
    if (!send("sendToPlugin", { type: "pickForeground" })) {
        setStatus("Stream Deck disconnected; window picker unavailable");
        return;
    }
    const request = ++pendingPick;
    setStatus("Switch to the target window now; selecting in 3 seconds…");
    setTimeout(() => {
        if (pendingPick !== request) {
            return;
        }
        pendingPick = 0;
        setStatus(
            "Window picker received no reply. Check the WoW-Deck plugin log for a startup error."
        );
    }, 5500);
};
$("window").onchange = () => {
    [$("windowProcess").value, $("windowTitle").value, selectedHandle]
        = JSON.parse($("window").value);
    clearPreview();
};
$("windowProcess").oninput = () => {
    selectedHandle = 0;
    drawWindows();
    clearPreview();
};
$("windowTitle").oninput = () => {
    selectedHandle = 0;
    drawWindows();
    clearPreview();
};
// Request a preview only after the chosen target window has been saved.
$("showPreview").onclick = () => {
    if (!grid.windowProcess && !grid.windowTitle) {
        $("previewHint").textContent = "Choose and save a target window first.";
        return;
    }
    if (
        $("windowProcess").value.trim() !== grid.windowProcess
        || $("windowTitle").value.trim() !== grid.windowTitle
        || selectedHandle !== grid.windowHandle
    ) {
        $("previewHint").textContent
            = "Save the selected target window before opening its preview.";
        return;
    }
    if (!send("sendToPlugin", { type: "preview" })) {
        $("previewHint").textContent = "Stream Deck disconnected";
        return;
    }
    const request = ++pendingPreview;
    $("previewHint").textContent = "Loading the latest captured frame…";
    setTimeout(() => {
        if (pendingPreview !== request) {
            return;
        }
        pendingPreview = 0;
        $("previewHint").textContent = "No preview reply. Check the plugin log.";
    }, 5000);
};
// Convert a preview click from displayed image coordinates to client-area pixels.
$("previewImage").onclick = (event) => {
    if (!preview) {
        return;
    }
    const rect = $("previewImage").getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
        return;
    }
    const x = Math.floor(
        ((event.clientX - rect.left) / rect.width) * preview.frameWidth
        - preview.client.x
    );
    const y = Math.floor(
        ((event.clientY - rect.top) / rect.height) * preview.frameHeight
        - preview.client.y
    );
    if (
        x < 0
        || y < 0
        || x >= preview.client.width
        || y >= preview.client.height
    ) {
        $("previewHint").textContent
            = "Click inside the green client-area outline.";
        return;
    }
    $("originX").value = x;
    $("originY").value = y;
    drawPreviewOverlay();
    $("saveGrid").onclick();
    $("previewWrap").focus();
};
// Nudge the origin by one pixel and debounce repeated arrow-key changes.
$("previewWrap").onkeydown = (event) => {
    if (!preview) {
        return;
    }
    const direction = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1]
    }[event.key];
    if (!direction || event.ctrlKey || event.altKey || event.metaKey) {
        return;
    }
    event.preventDefault();
    const x = Number($("originX").value) + direction[0];
    const y = Number($("originY").value) + direction[1];
    const frameX = preview.client.x + x;
    const frameY = preview.client.y + y;
    if (
        x < 0
        || y < 0
        || x >= preview.client.width
        || y >= preview.client.height
        || frameX < 0
        || frameY < 0
        || frameX >= preview.frameWidth
        || frameY >= preview.frameHeight
    ) {
        $("previewHint").textContent
            = "The selected point must stay inside the visible client area.";
        return;
    }
    $("originX").value = x;
    $("originY").value = y;
    drawPreviewOverlay();
    $("previewHint").textContent
        = `Origin X ${x}, Y ${y}. Release the arrow key to save.`;
    originDirty = true;
    if (originSaveTimer !== null) {
        clearTimeout(originSaveTimer);
    }
    originSaveTimer = setTimeout(saveNudgedOrigin, 300);
};
$("previewWrap").onkeyup = (event) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        return;
    }
    event.preventDefault();
    saveNudgedOrigin();
};
$("previewWrap").onblur = saveNudgedOrigin;
$("originX").oninput = drawPreviewOverlay;
$("originY").oninput = drawPreviewOverlay;
// Validate and persist the shared window and grid settings.
$("saveGrid").onclick = () => {
    if (!receivedGrid) {
        setStatus("Waiting for shared grid settings");
        return;
    }
    const next = { ...grid };
    delete next.debugLogging;
    delete next.hashChangeDetection;
    for (const id of numeric) {
        const input = $(id),
            value = Number(input.value);
        if (!input.checkValidity() || !Number.isInteger(value)) {
            setStatus(`Invalid ${id}`);
            return;
        }
        next[id] = value;
    }
    next.windowProcess = $("windowProcess").value.trim();
    next.windowTitle = $("windowTitle").value.trim();
    next.windowHandle = selectedHandle;
    if (!next.windowProcess && !next.windowTitle) {
        setStatus("Choose a window or enter an executable/title");
        return;
    }
    if (!send("setGlobalSettings", next)) {
        setStatus("Stream Deck disconnected; shared grid was not saved");
        return;
    }
    grid = next;
    drawGrid();
    confirmSave("grid", next);
};
