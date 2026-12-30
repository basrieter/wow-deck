import { parseShortcut } from "../input/shortcut.js";

const gridPosition = /^(?:[1-9]|1[0-2])-(?:[1-9]|1[0-2])$/;

export interface GridSettings {
    windowProcess: string;
    windowTitle: string;
    windowHandle: number;
    originX: number;
    originY: number;
    cellWidth: number;
    cellHeight: number;
    rowCount: number;
    columnCount: number;
    horizontalGap: number;
    verticalGap: number;
    padding: number;
    cellOffsets: Record<string, { x: number; y: number }>;
    cellShortcuts: Record<string, string>;
    captureInterval: 100 | 150 | 200 | 250 | 500 | 1000 | 2000;
}

export const DEFAULT_GRID: GridSettings = {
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

const bounded = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : fallback;

export function normalizeGrid(value: unknown): GridSettings {
    const v = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
    const interval = [100, 150, 200, 250, 500, 1000, 2000].includes(Number(v.captureInterval)) ? Number(v.captureInterval) : 1000;
    const cellOffsets: GridSettings["cellOffsets"] = {};
    if (v.cellOffsets && typeof v.cellOffsets === "object" && !Array.isArray(v.cellOffsets)) {
        for (const [position, offset] of Object.entries(v.cellOffsets)) {
            if (!gridPosition.test(position) || !offset || typeof offset !== "object" || Array.isArray(offset)) {
                continue;
            }
            const entry = offset as Record<string, unknown>;
            cellOffsets[position] = { x: bounded(entry.x, -100000, 100000, 0), y: bounded(entry.y, -100000, 100000, 0) };
        }
    }
    const cellShortcuts: GridSettings["cellShortcuts"] = {};
    if (v.cellShortcuts && typeof v.cellShortcuts === "object" && !Array.isArray(v.cellShortcuts)) {
        for (const [position, value] of Object.entries(v.cellShortcuts)) {
            if (gridPosition.test(position) && typeof value === "string") {
                const shortcut = value.trim();
                if (shortcut.length <= 64 && parseShortcut(shortcut)) {
                    cellShortcuts[position] = shortcut;
                }
            }
        }
    }
    return {
        windowProcess: typeof v.windowProcess === "string" ? v.windowProcess.slice(0, 260) : "",
        windowTitle: typeof v.windowTitle === "string" ? v.windowTitle.slice(0, 260) : "",
        windowHandle: bounded(v.windowHandle, 0, Number.MAX_SAFE_INTEGER, 0),
        originX: bounded(v.originX, 0, 100000, 0),
        originY: bounded(v.originY, 0, 100000, 0),
        cellWidth: bounded(v.cellWidth, 1, 4096, 48),
        cellHeight: bounded(v.cellHeight, 1, 4096, 48),
        rowCount: bounded(v.rowCount, 1, 12, 3),
        columnCount: bounded(v.columnCount, 1, 12, 5),
        horizontalGap: bounded(v.horizontalGap, 0, 4096, 0),
        verticalGap: bounded(v.verticalGap, 0, 4096, 0),
        padding: bounded(v.padding, 0, 71, 0),
        cellOffsets,
        cellShortcuts,
        captureInterval: interval as GridSettings["captureInterval"]
    };
}

export function shortcutForPosition(grid: GridSettings, position: string): string | undefined {
    if (!gridPosition.test(position)) {
        return undefined;
    }
    const [row, column] = position.split("-").map(Number);
    if (row > grid.rowCount || column > grid.columnCount) {
        return undefined;
    }
    return grid.cellShortcuts[position];
}

export function positions(grid: GridSettings): string[] {
    return Array.from(
        { length: grid.rowCount * grid.columnCount },
        (_, i) => `${Math.floor(i / grid.columnCount) + 1}-${(i % grid.columnCount) + 1}`
    );
}

export function cellRegion(grid: GridSettings, position: string, clientWidth: number, clientHeight: number) {
    const match = /^(\d+)-(\d+)$/.exec(position);
    if (!match) {
        return null;
    }
    const row = Number(match[1]),
        col = Number(match[2]);
    if (row < 1 || col < 1 || row > grid.rowCount || col > grid.columnCount) {
        return null;
    }
    const offset = grid.cellOffsets[position] ?? { x: 0, y: 0 };
    const x = grid.originX + (col - 1) * (grid.cellWidth + grid.horizontalGap) + offset.x;
    const y = grid.originY + (row - 1) * (grid.cellHeight + grid.verticalGap) + offset.y;
    if (x < 0 || y < 0 || x + grid.cellWidth > clientWidth || y + grid.cellHeight > clientHeight) {
        return null;
    }
    return { x, y, width: grid.cellWidth, height: grid.cellHeight };
}
