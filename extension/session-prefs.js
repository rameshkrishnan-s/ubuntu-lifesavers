// The temporary GTK 3 indicator opens the same GTK 4 preferences in a separate process.
import Adw from 'gi://Adw?version=1';
import {fillWindow} from './preferences.js';
import {localSettings} from './settings.js';

const app = new Adw.Application({application_id: 'io.github.rameshkrishnan_s.Lifesavers'});
app.connect('activate', () => {
    let window = app.active_window;
    if (!window) {
        window = new Adw.PreferencesWindow({application: app, title: 'Ubuntu Lifesavers'});
        fillWindow(window, localSettings(), true);
    }
    window.present();
});
app.run([]);
