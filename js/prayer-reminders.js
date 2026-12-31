/* QuranHub native prayer reminder controls. */
(function () {
    'use strict';

    function elements() {
        return {
            status: document.getElementById('prayerReminderStatus'),
            enable: document.getElementById('enablePrayerReminders'),
            disable: document.getElementById('disablePrayerReminders')
        };
    }

    function render(enabled, message) {
        const ui = elements();
        if (!ui.status) return;
        ui.status.textContent = message || (enabled ? 'Prayer reminders are active for your saved location.' : 'Use your phone location to calculate daily prayer times.');
        if (ui.enable) ui.enable.hidden = !!enabled;
        if (ui.disable) ui.disable.hidden = !enabled;
    }

    window.onPrayerReminderStatus = function (enabled, message) {
        render(!!enabled, message);
    };

    window.enablePrayerReminders = function () {
        const ui = elements();
        if (!window.QuranHubNative || !window.QuranHubNative.enablePrayerReminders) {
            render(false, 'Prayer alarms require the QuranHub Android app.');
            return;
        }
        render(false, 'Requesting location and calculating prayer times…');
        window.QuranHubNative.enablePrayerReminders();
    };

    window.disablePrayerReminders = function () {
        if (!window.QuranHubNative || !window.QuranHubNative.disablePrayerReminders) {
            render(false, 'Prayer alarms can only be managed in the Android app.');
            return;
        }
        window.QuranHubNative.disablePrayerReminders();
    };

    document.addEventListener('DOMContentLoaded', function () {
        const ui = elements();
        if (!ui.status) return;
        if (!window.QuranHubNative) {
            render(false, 'Location-based prayer alarms are available in the Android app.');
            return;
        }
        try {
            const enabled = !!window.QuranHubNative.arePrayerRemindersEnabled();
            render(enabled, enabled ? 'Prayer reminders are active. Your saved location is used for daily times.' : 'Use your phone location to calculate daily prayer times.');
        } catch (_) {
            render(false, 'Prayer reminder status is unavailable.');
        }
    }, { once: true });
})();
