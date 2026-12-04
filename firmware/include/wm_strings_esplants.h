// Garden Manager's version of WiFiManager's wm_strings_en.h (v2.0.17, MIT
// license), selected with WM_STRINGS_FILE in platformio.ini. Only the page
// head, styles, page snippets and a few titles below differ from the original.
/**
 * wm_strings_en.h
 * engligh strings for
 * WiFiManager, a library for the ESP8266/Arduino platform
 * for configuration of WiFi credentials using a Captive Portal
 *
 * @author Creator tzapu
 * @author tablatronix
 * @version 0.0.0
 * @license MIT
 */

#ifndef _WM_STRINGS_EN_H_
#define _WM_STRINGS_EN_H_


#ifndef WIFI_MANAGER_OVERRIDE_STRINGS
// !!! ABOVE WILL NOT WORK if you define in your sketch, must be build flag, if anyone one knows how to order includes to be able to do this it would be neat.. I have seen it done..

// strings files must include a consts file!
#include "wm_consts_en.h" // include constants, tokens, routes

const char WM_LANGUAGE[] PROGMEM = "en-US"; // i18n lang code

// ESPlants: from here to the end of HTTP_STYLE is rewritten so the hub's setup
// page looks and reads like Garden Manager (colors from src/index.css). The hub
// has no internet while this page is up, so the app's web fonts can't load:
// the font stacks fall back to Georgia and the phone's own sans.
const char HTTP_HEAD_START[]       PROGMEM = "<!DOCTYPE html>"
"<html lang='en'><head>"
"<meta name='format-detection' content='telephone=no'>"
"<meta charset='UTF-8'>"
"<meta name='viewport' content='width=device-width,initial-scale=1'/>"
"<title>{v}</title>";

// c(): a network row was tapped. Fill in its name, enable the password only
// if it needs one, and mark the row as chosen. f(): show/hide the password.
const char HTTP_SCRIPT[]           PROGMEM = "<script>"
"function c(l){"
"document.getElementById('s').value=l.getAttribute('data-ssid');"
"var p=document.getElementById('p'),k=l.getAttribute('data-lock')=='l';"
"p.disabled=!k;p.placeholder=k?'':'No password needed';"
"document.querySelectorAll('.n').forEach(function(n){n.classList.toggle('on',n==l);n.setAttribute('aria-pressed',n==l)});"
"(k?p:document.querySelector('.f .btn')).focus();}"
"function f(){var x=document.getElementById('p');x.type=x.type==='password'?'text':'password';}"
"</script>";

// Every page starts with the ESPlants mark, like the app's nav
const char HTTP_HEAD_END[]         PROGMEM = "</head><body class='{c}'><div class='wrap'>"
"<header class='b'><svg viewBox='0 0 120 112' fill='none' stroke='currentColor' stroke-width='6' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'>"
"<path d='M60 34 C68 20 90 17 90 34 C90 51 68 48 60 34 C52 20 30 17 30 34 C30 51 52 48 60 34 Z'/><path d='M60 34 V70'/>"
"<path d='M34 70 H86 V78 H34 Z'/><path d='M39 78 L45 104 H75 L81 78'/></svg>ESPlants</header>";

// {v} is the setup network's name, e.g. ESPlants-hub-2
const char HTTP_ROOT_MAIN[]        PROGMEM = "<h1>Connect your hub</h1>"
"<p class='sub'>This hub needs your home WiFi to send its plant readings to Garden Manager. "
"You're connected to it now through its own network, <strong>{v}</strong>.</p>";

const char * const HTTP_PORTAL_MENU[] PROGMEM = {
"<form class='m' action='/wifi' method='get'><button class='btn'>Choose your WiFi</button></form>\n", // MENU_WIFI
"<form action='/0wifi' method='get'><button>Type your WiFi name</button></form>\n", // MENU_WIFINOSCAN
"<form action='/info' method='get'><button>Info</button></form>\n", // MENU_INFO
"<form action='/param' method='get'><button>Setup</button></form>\n",//MENU_PARAM
"<form action='/close' method='get'><button>Close</button></form>\n", // MENU_CLOSE
"<form action='/restart' method='get'><button>Restart</button></form>\n",// MENU_RESTART
"<form action='/exit' method='get'><button>Exit</button></form>\n",  // MENU_EXIT
"<form action='/erase' method='get'><button class='D'>Erase</button></form>\n", // MENU_ERASE
"<form action='/update' method='get'><button>Update</button></form>\n",// MENU_UPDATE
"" // MENU_SEP
};

const char HTTP_PORTAL_OPTIONS[]   PROGMEM = "";
// One row per network: a button holding its name and signal bars ({q} = 1-4).
// {i} becomes 'l' when the network needs a password.
const char HTTP_ITEM_QI[]          PROGMEM = "<span class='q q-{q}' role='img' aria-label='Signal {r}%'><i></i><i></i><i></i><i></i></span>";
const char HTTP_ITEM_QP[]          PROGMEM = "";
const char HTTP_ITEM[]             PROGMEM = "<button type='button' class='n' onclick='c(this)' data-ssid='{V}' data-lock='{i}' aria-pressed='false'><span>{v}</span>{qi}</button>";

const char HTTP_FORM_START[]       PROGMEM = "<h1 class='t'>Choose your WiFi</h1>"
"<p class='sub'>Tap your home network, then type its password. The hub only works with 2.4 GHz WiFi, "
"so if your network shows up twice, pick the one without &quot;5G&quot;.</p>"
"<form class='f' method='POST' action='{v}'>";
const char HTTP_FORM_WIFI[]        PROGMEM = "<div class='fw'><label for='s'>Network name</label>"
"<input id='s' name='s' maxlength='32' autocorrect='off' autocapitalize='none' placeholder='{v}'></div>"
"<div class='fw'><label for='p'>Password</label><input id='p' name='p' maxlength='64' type='password' placeholder='{p}'>"
"<label class='cb'><input type='checkbox' id='showpass' onclick='f()'> Show password</label></div>";
const char HTTP_FORM_WIFI_END[]    PROGMEM = "";
const char HTTP_FORM_STATIC_HEAD[] PROGMEM = "";
const char HTTP_FORM_END[]         PROGMEM = "<button class='btn' type='submit'>Connect</button></form>";
const char HTTP_FORM_LABEL[]       PROGMEM = "<label for='{i}'>{t}</label>";
const char HTTP_FORM_PARAM_HEAD[]  PROGMEM = "";
const char HTTP_FORM_PARAM[]       PROGMEM = "<br/><input id='{i}' name='{n}' maxlength='{l}' value='{v}' {c}>\n"; // do not remove newline!

const char HTTP_SCAN_LINK[]        PROGMEM = "<form class='r' action='/wifi?refresh=1' method='POST'><button name='refresh' value='1'>Scan again</button></form>";
const char HTTP_SAVED[]            PROGMEM = "<h1 class='t'>Connecting to your WiFi</h1>"
"<p class='sub'>The hub is switching to your network now, so this page will stop updating and your phone will go back to its usual WiFi.</p>"
"<p class='sub'>Open Garden Manager: the hub shows up on the Hubs page within a minute or two.</p>"
"<div class='msg'>If the hub's own network appears again, it couldn't connect. Join it again and check the password.</div>";
const char HTTP_PARAMSAVED[]       PROGMEM = "<div class='msg S'>Saved</div>";
const char HTTP_END[]              PROGMEM = "</div></body></html>";
const char HTTP_ERASEBTN[]         PROGMEM = "<form action='/erase' method='get'><button class='D'>Forget WiFi</button></form>";
const char HTTP_UPDATEBTN[]        PROGMEM = "<form action='/update' method='get'><button>Update</button></form>";
const char HTTP_BACKBTN[]          PROGMEM = "<form class='r' action='/' method='get'><button>Back</button></form>";

// Shown when the hub has a saved WiFi it isn't on (e.g. after a wrong password)
const char HTTP_STATUS_ON[]        PROGMEM = "<div class='msg S'>Connected to <strong>{v}</strong> right now.</div>";
const char HTTP_STATUS_OFF[]       PROGMEM = "<div class='msg {c}'>Not connected to <strong>{v}</strong>{r}</div>"; // {c=class} {v=ssid} {r=status_off}
const char HTTP_STATUS_OFFPW[]     PROGMEM = ". The password didn't work; type it again.";
const char HTTP_STATUS_OFFNOAP[]   PROGMEM = ". The hub can't see that network; check the router is on and nearby.";
const char HTTP_STATUS_OFFFAIL[]   PROGMEM = ". Check the password and try again.";
const char HTTP_STATUS_NONE[]      PROGMEM = "";
const char HTTP_BR[]               PROGMEM = "<br/>";

// Garden Manager's look: cream page, soil text, moss buttons, white cards.
// .wrap is a flex column and `order` puts the title first on every page,
// because the library writes the network list before the form's heading.
const char HTTP_STYLE[]            PROGMEM = "<style>"
"*{box-sizing:border-box}"
"body{margin:0;background:#f5f0e8;color:#3b2a1a;font:16px/1.5 'DM Sans',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}"
".wrap{display:flex;flex-direction:column;gap:.6rem;max-width:28rem;margin:0 auto;padding:1.5rem 1.25rem 3rem}"
".wrap>br{display:none}"
".b{order:-3;display:flex;align-items:center;gap:.5rem;margin-bottom:1.25rem;color:#4a6741;font:700 1.2rem 'Playfair Display',Georgia,'Times New Roman',serif}"
".b svg{width:30px;height:28px}"
"h1{order:-2;margin:0;font:700 2rem/1.15 'Playfair Display',Georgia,'Times New Roman',serif}"
".sub{order:-2;margin:0;color:#6b5b47}"
".msg{order:-1;margin-top:.4rem;padding:.75rem 1rem;border-radius:12px;background:#fff;border:1px solid rgba(74,103,65,.15)}"
".msg.S{background:#d4e8c2;border-color:#8aaa7b}"
".msg.D{border-color:#b4583c;color:#8c3f27}"
".n{display:flex;align-items:center;justify-content:space-between;gap:1rem;width:100%;padding:.9rem 1rem;"
"background:#fff;border:1px solid rgba(74,103,65,.15);border-radius:12px;color:#3b2a1a;text-align:left}"
".n:first-of-type{margin-top:.75rem}"
".n span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}"
".n.on{background:#d4e8c2;border-color:#4a6741}"
".q{display:inline-flex;align-items:flex-end;gap:2px;height:14px;flex:none}"
".q i{width:4px;border-radius:1px;background:rgba(74,103,65,.2)}"
".q i:nth-child(1){height:30%}.q i:nth-child(2){height:55%}.q i:nth-child(3){height:80%}.q i:nth-child(4){height:100%}"
".q-1 i:nth-child(-n+1),.q-2 i:nth-child(-n+2),.q-3 i:nth-child(-n+3),.q-4 i{background:#4a6741}"
".f{order:1;display:flex;flex-direction:column;gap:1rem;margin-top:.75rem;padding:1.25rem;"
"background:#fff;border:1px solid rgba(74,103,65,.15);border-radius:16px;box-shadow:0 2px 10px rgba(59,42,26,.04)}"
".fw{display:flex;flex-direction:column;gap:.35rem}"
"label{font-size:.88rem;font-weight:500}"
"input{width:100%;padding:.65rem .85rem;border:1px solid rgba(74,103,65,.25);border-radius:9px;background:#f5f0e8;color:#3b2a1a;font:inherit}"
"input:focus{outline:none;border-color:#4a6741}"
"input:disabled{opacity:.5}"
".cb{display:flex;align-items:center;gap:.5rem;margin-top:.25rem;font-weight:400;color:#8a7a6a}"
".cb input{width:auto;accent-color:#4a6741}"
"button{font:inherit;cursor:pointer}"
"form{margin:0}"
"form button{background:#4a6741;color:#fff;border:0;border-radius:99px;padding:.75rem 1.75rem;font-weight:500}"
"form button:active{background:#3b2a1a}"
".f .btn{align-self:flex-start}"
".r{order:2}.r button{background:none;color:#4a6741;padding:.4rem 0;border-radius:0}"
"button.D{background:#b4583c}"
"button:focus-visible{outline:2px solid #4a6741;outline-offset:2px}"
".h{display:none}"
"</style>";

#ifndef WM_NOHELP
const char HTTP_HELP[]             PROGMEM =
 "<br/><h3>Available pages</h3><hr>"
 "<table class='table'>"
 "<thead><tr><th>Page</th><th>Function</th></tr></thead><tbody>"
 "<tr><td><a href='/'>/</a></td>"
 "<td>Menu page.</td></tr>"
 "<tr><td><a href='/wifi'>/wifi</a></td>"
 "<td>Show WiFi scan results and enter WiFi configuration.(/0wifi noscan)</td></tr>"
 "<tr><td><a href='/wifisave'>/wifisave</a></td>"
 "<td>Save WiFi configuration information and configure device. Needs variables supplied.</td></tr>"
 "<tr><td><a href='/param'>/param</a></td>"
 "<td>Parameter page</td></tr>"
 "<tr><td><a href='/info'>/info</a></td>"
 "<td>Information page</td></tr>"
 "<tr><td><a href='/u'>/u</a></td>"
 "<td>OTA Update</td></tr>"
 "<tr><td><a href='/close'>/close</a></td>"
 "<td>Close the captiveportal popup, config portal will remain active</td></tr>"
 "<tr><td>/exit</td>"
 "<td>Exit Config portal, config portal will close</td></tr>"
 "<tr><td>/restart</td>"
 "<td>Reboot the device</td></tr>"
 "<tr><td>/erase</td>"
 "<td>Erase WiFi configuration and reboot device. Device will not reconnect to a network until new WiFi configuration data is entered.</td></tr>"
 "</table>"
 "<p/>Github <a href='https://github.com/tzapu/WiFiManager'>https://github.com/tzapu/WiFiManager</a>.";
#else
const char HTTP_HELP[]             PROGMEM = "";
#endif

const char HTTP_UPDATE[] PROGMEM = "Upload new firmware<br/><form method='POST' action='u' enctype='multipart/form-data' onchange=\"(function(el){document.getElementById('uploadbin').style.display = el.value=='' ? 'none' : 'initial';})(this)\"><input type='file' name='update' accept='.bin,application/octet-stream'><button id='uploadbin' type='submit' class='h D'>Update</button></form><small><a href='http://192.168.4.1/update' target='_blank'>* May not function inside captive portal, open in browser http://192.168.4.1</a><small>";
const char HTTP_UPDATE_FAIL[] PROGMEM = "<div class='msg D'><strong>Update failed!</strong><Br/>Reboot device and try again</div>";
const char HTTP_UPDATE_SUCCESS[] PROGMEM = "<div class='msg S'><strong>Update successful.  </strong> <br/> Device rebooting now...</div>";

#ifdef WM_JSTEST
const char HTTP_JS[] PROGMEM =
"<script>function postAjax(url, data, success) {"
"    var params = typeof data == 'string' ? data : Object.keys(data).map("
"            function(k){ return encodeURIComponent(k) + '=' + encodeURIComponent(data[k]) }"
"        ).join('&');"
"    var xhr = window.XMLHttpRequest ? new XMLHttpRequest() : new ActiveXObject(\"Microsoft.XMLHTTP\");"
"    xhr.open('POST', url);"
"    xhr.onreadystatechange = function() {"
"        if (xhr.readyState>3 && xhr.status==200) { success(xhr.responseText); }"
"    };"
"    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');"
"    xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');"
"    xhr.send(params);"
"    return xhr;}"
"postAjax('/status', 'p1=1&p2=Hello+World', function(data){ console.log(data); });"
"postAjax('/status', { p1: 1, p2: 'Hello World' }, function(data){ console.log(data); });"
"</script>";
#endif

// Info html
// @todo remove html elements from progmem, repetetive strings
#ifdef ESP32
	const char HTTP_INFO_esphead[]    PROGMEM = "<h3>esp32</h3><hr><dl>";
	const char HTTP_INFO_chiprev[]    PROGMEM = "<dt>Chip rev</dt><dd>{1}</dd>";
  	const char HTTP_INFO_lastreset[]  PROGMEM = "<dt>Last reset reason</dt><dd>CPU0: {1}<br/>CPU1: {2}</dd>";
  	const char HTTP_INFO_aphost[]     PROGMEM = "<dt>Access point hostname</dt><dd>{1}</dd>";
    const char HTTP_INFO_psrsize[]    PROGMEM = "<dt>PSRAM Size</dt><dd>{1} bytes</dd>";
	const char HTTP_INFO_temp[]       PROGMEM = "<dt>Temperature</dt><dd>{1} C&deg; / {2} F&deg;</dd>";
    const char HTTP_INFO_hall[]       PROGMEM = "<dt>Hall</dt><dd>{1}</dd>";
#else
	const char HTTP_INFO_esphead[]    PROGMEM = "<h3>esp8266</h3><hr><dl>";
	const char HTTP_INFO_fchipid[]    PROGMEM = "<dt>Flash chip ID</dt><dd>{1}</dd>";
	const char HTTP_INFO_corever[]    PROGMEM = "<dt>Core version</dt><dd>{1}</dd>";
	const char HTTP_INFO_bootver[]    PROGMEM = "<dt>Boot version</dt><dd>{1}</dd>";
	const char HTTP_INFO_lastreset[]  PROGMEM = "<dt>Last reset reason</dt><dd>{1}</dd>";
	const char HTTP_INFO_flashsize[]  PROGMEM = "<dt>Real flash size</dt><dd>{1} bytes</dd>";
#endif

const char HTTP_INFO_memsmeter[]  PROGMEM = "<br/><progress value='{1}' max='{2}'></progress></dd>";
const char HTTP_INFO_memsketch[]  PROGMEM = "<dt>Memory - Sketch size</dt><dd>Used / Total bytes<br/>{1} / {2}";
const char HTTP_INFO_freeheap[]   PROGMEM = "<dt>Memory - Free heap</dt><dd>{1} bytes available</dd>";
const char HTTP_INFO_wifihead[]   PROGMEM = "<br/><h3>WiFi</h3><hr>";
const char HTTP_INFO_uptime[]     PROGMEM = "<dt>Uptime</dt><dd>{1} mins {2} secs</dd>";
const char HTTP_INFO_chipid[]     PROGMEM = "<dt>Chip ID</dt><dd>{1}</dd>";
const char HTTP_INFO_idesize[]    PROGMEM = "<dt>Flash size</dt><dd>{1} bytes</dd>";
const char HTTP_INFO_sdkver[]     PROGMEM = "<dt>SDK version</dt><dd>{1}</dd>";
const char HTTP_INFO_cpufreq[]    PROGMEM = "<dt>CPU frequency</dt><dd>{1}MHz</dd>";
const char HTTP_INFO_apip[]       PROGMEM = "<dt>Access point IP</dt><dd>{1}</dd>";
const char HTTP_INFO_apmac[]      PROGMEM = "<dt>Access point MAC</dt><dd>{1}</dd>";
const char HTTP_INFO_apssid[]     PROGMEM = "<dt>Access point SSID</dt><dd>{1}</dd>";
const char HTTP_INFO_apbssid[]    PROGMEM = "<dt>BSSID</dt><dd>{1}</dd>";
const char HTTP_INFO_stassid[]    PROGMEM = "<dt>Station SSID</dt><dd>{1}</dd>";
const char HTTP_INFO_staip[]      PROGMEM = "<dt>Station IP</dt><dd>{1}</dd>";
const char HTTP_INFO_stagw[]      PROGMEM = "<dt>Station gateway</dt><dd>{1}</dd>";
const char HTTP_INFO_stasub[]     PROGMEM = "<dt>Station subnet</dt><dd>{1}</dd>";
const char HTTP_INFO_dnss[]       PROGMEM = "<dt>DNS Server</dt><dd>{1}</dd>";
const char HTTP_INFO_host[]       PROGMEM = "<dt>Hostname</dt><dd>{1}</dd>";
const char HTTP_INFO_stamac[]     PROGMEM = "<dt>Station MAC</dt><dd>{1}</dd>";
const char HTTP_INFO_conx[]       PROGMEM = "<dt>Connected</dt><dd>{1}</dd>";
const char HTTP_INFO_autoconx[]   PROGMEM = "<dt>Autoconnect</dt><dd>{1}</dd>";

const char HTTP_INFO_aboutver[]     PROGMEM = "<dt>WiFiManager</dt><dd>{1}</dd>";
const char HTTP_INFO_aboutarduino[] PROGMEM = "<dt>Arduino</dt><dd>{1}</dd>";
const char HTTP_INFO_aboutsdk[]     PROGMEM = "<dt>ESP-SDK/IDF</dt><dd>{1}</dd>";
const char HTTP_INFO_aboutdate[]    PROGMEM = "<dt>Build date</dt><dd>{1}</dd>";

const char S_brand[]              PROGMEM = "WiFiManager";
const char S_debugPrefix[]        PROGMEM = "*wm:";
const char S_y[]                  PROGMEM = "Yes";
const char S_n[]                  PROGMEM = "No";
const char S_enable[]             PROGMEM = "Enabled";
const char S_disable[]            PROGMEM = "Disabled";
const char S_GET[]                PROGMEM = "GET";
const char S_POST[]               PROGMEM = "POST";
const char S_NA[]                 PROGMEM = "Unknown";
const char S_passph[]             PROGMEM = "********";
const char S_titlewifisaved[]     PROGMEM = "Connecting";
const char S_titlewifisettings[]  PROGMEM = "Settings saved";
const char S_titlewifi[]          PROGMEM = "Choose your WiFi";
const char S_titleinfo[]          PROGMEM = "Info";
const char S_titleparam[]         PROGMEM = "Setup";
const char S_titleparamsaved[]    PROGMEM = "Setup saved";
const char S_titleexit[]          PROGMEM = "Exit";
const char S_titlereset[]         PROGMEM = "Reset";
const char S_titleerase[]         PROGMEM = "Erase";
const char S_titleclose[]         PROGMEM = "Close";
const char S_options[]            PROGMEM = "options";
const char S_nonetworks[]         PROGMEM = "<p class='e'>No networks found. Move the hub closer to your router and scan again, or type your network's name below.</p>";
const char S_staticip[]           PROGMEM = "Static IP";
const char S_staticgw[]           PROGMEM = "Static gateway";
const char S_staticdns[]          PROGMEM = "Static DNS";
const char S_subnet[]             PROGMEM = "Subnet";
const char S_exiting[]            PROGMEM = "Exiting";
const char S_resetting[]          PROGMEM = "Module will reset in a few seconds.";
const char S_closing[]            PROGMEM = "You can close the page, portal will continue to run";
const char S_error[]              PROGMEM = "An error occured";
const char S_notfound[]           PROGMEM = "File not found\n\n";
const char S_uri[]                PROGMEM = "URI: ";
const char S_method[]             PROGMEM = "\nMethod: ";
const char S_args[]               PROGMEM = "\nArguments: ";
const char S_parampre[]           PROGMEM = "param_";

// debug strings
const char D_HR[]                 PROGMEM = "--------------------";


// softap ssid default prefix
#ifdef ESP8266
    const char S_ssidpre[]        PROGMEM = "ESP";
#elif defined(ESP32)
    const char S_ssidpre[]        PROGMEM = "ESP32";
#else
    const char S_ssidpre[]        PROGMEM = "WM";
#endif

// END WIFI_MANAGER_OVERRIDE_STRINGS
#endif

#endif
