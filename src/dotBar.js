// Persistent clickable workspace dot bar shown on each secondary monitor.

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { monitorIndexOf } from './monitorState.js';

const TOP_MARGIN_PX = 6;

export class DotBar {
    constructor({ settings, getStates, onSwitch }) {
        this._settings = settings;
        this._getStates = getStates;
        this._onSwitch = onSwitch;
        this._pills = new Map();
        this._signals = [];

        this._signals.push([
            this._settings,
            this._settings.connect('changed::secondary-dot-bar', () => this.sync()),
        ]);

        if (Main.overview) {
            this._signals.push([
                Main.overview,
                Main.overview.connect('showing', () => this._updateVisibility()),
            ]);
            this._signals.push([
                Main.overview,
                Main.overview.connect('hidden', () => this._updateVisibility()),
            ]);
        }

        this.sync();
    }

    sync() {
        if (!this._settings?.get_boolean('secondary-dot-bar')) {
            this._clearPills();
            return;
        }

        const states = this._getStates?.() ?? [];
        const liveConnectors = new Set();

        for (const state of states) {
            const monitorIndex = monitorIndexOf(state.connector);
            const monitor = Main.layoutManager?.monitors?.[monitorIndex];
            if (!monitor)
                continue;

            liveConnectors.add(state.connector);
            let pill = this._pills.get(state.connector);
            if (!pill) {
                pill = new St.BoxLayout({
                    style_class: 'wi-dot-bar',
                    reactive: true,
                    track_hover: true,
                    y_align: Clutter.ActorAlign.CENTER,
                });
                Main.layoutManager.addChrome(pill, {
                    trackFullscreen: true,
                });
                this._pills.set(state.connector, pill);
            }

            pill.destroy_all_children();
            for (let i = 0; i < state.size; i++) {
                const active = i === state.activeIndex;
                const empty = state.windowsOn(i).length === 0;
                const styleClass = active
                    ? 'wi-dot-bar-dot wi-dot-bar-dot-active'
                    : empty
                        ? 'wi-dot-bar-dot wi-dot-bar-dot-empty'
                        : 'wi-dot-bar-dot';

                const dot = new St.Button({
                    style_class: styleClass,
                    reactive: true,
                    can_focus: false,
                    track_hover: true,
                });
                const targetIndex = i;
                dot.connect('clicked', () => {
                    this._onSwitch?.(state, targetIndex);
                });
                pill.add_child(dot);
            }

            const [, natWidth] = pill.get_preferred_width(-1);
            const x = Math.round(monitor.x + (monitor.width - natWidth) / 2);
            const y = monitor.y + TOP_MARGIN_PX;
            pill.set_position(x, y);
        }

        for (const [connector, pill] of [...this._pills.entries()]) {
            if (!liveConnectors.has(connector)) {
                Main.layoutManager?.removeChrome(pill);
                pill.destroy();
                this._pills.delete(connector);
            }
        }

        this._updateVisibility();
    }

    _updateVisibility() {
        const overviewVisible = Boolean(Main.overview?.visible);
        for (const [connector, pill] of this._pills.entries()) {
            const idx = monitorIndexOf(connector);
            const monitor = Main.layoutManager?.monitors?.[idx];
            pill.visible = !overviewVisible && !monitor?.inFullscreen;
        }
    }

    _clearPills() {
        for (const pill of this._pills.values()) {
            Main.layoutManager?.removeChrome(pill);
            pill.destroy();
        }
        this._pills.clear();
    }

    destroy() {
        for (const [object, id] of this._signals)
            object.disconnect(id);
        this._signals = [];
        this._clearPills();
        this._settings = null;
        this._getStates = null;
        this._onSwitch = null;
    }
}
