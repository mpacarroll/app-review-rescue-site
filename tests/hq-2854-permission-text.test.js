// Run with: node --test tests/hq-2854-permission-text.test.js
// The XML reader needs a browser's DOMParser, so only its refusals are tested here.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const dir = path.join(__dirname, "..", "tools", "permission-text");
const p = require(path.join(dir, "permission-text.js"));
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");

const CAM = "NSCameraUsageDescription", MIC = "NSMicrophoneUsageDescription", LOC = "NSLocationWhenInUseUsageDescription";
const PHO = "NSPhotoLibraryUsageDescription", ADD = "NSPhotoLibraryAddUsageDescription", TRK = "NSUserTrackingUsageDescription";
const CON = "NSContactsUsageDescription", FID = "NSFaceIDUsageDescription", BLE = "NSBluetoothAlwaysUsageDescription";
const NET = "NSLocalNetworkUsageDescription", HLT = "NSHealthShareUsageDescription", CAL = "NSCalendarsFullAccessUsageDescription";
const MOT = "NSMotionUsageDescription", SPE = "NSSpeechRecognitionUsageDescription", NFC = "NFCReaderUsageDescription", MUS = "NSAppleMusicUsageDescription";

const GOOD = [
  // The first five are Apple's own examples of clear text.
  [LOC, "The app uses location data to determine the recommended route to your destination and provide turn-by-turn directions."],
  [TRK, "The app uses tracking data to deliver personalized advertising for products that are most relevant to you."],
  [MIC, "The app records during the night to detect snoring sounds."],
  [LOC, "Your location allows you to view restaurants in delivery range of your address."],
  [LOC, "Your location is used to find the closest coffee shop."],
  [CAM, "Acme uses the camera to scan receipts and fill in your expense report."],
  [CAM, "Scan barcodes to look up a book's price."],
  [CAM, "Scanning barcodes requires camera access."],
  [CAM, "$(PRODUCT_NAME) uses the camera so you can photograph a plant and find out its name."],
  [CAM, "Allow $(PRODUCT_NAME) to access your camera to scan QR codes on parking meters."],
  [MIC, "We use the microphone to turn your voice notes into text."],
  [MIC, "Your microphone is used when you call other players during a match."],
  [PHO, "Choose photos from your library to add to a birthday card."],
  [ADD, "Saves the collages you make to your photo library."],
  [CON, "The app uses your contacts to show which friends already share recipes with you."],
  [FID, "Use Face ID to sign in."],
  [FID, "Unlock your journal with Face ID instead of a passcode, for example."],
  [BLE, "The app uses Bluetooth to connect to your heart rate monitor during a run."],
  [NET, "The app looks for speakers on your local network so you can play music on them."],
  [HLT, "The app reads your step count to draw your weekly walking chart."],
  [CAL, "The app checks your calendar to suggest times when everyone in the band is free."],
  [MOT, "Motion data helps count your jumps while you skip rope."],
  [SPE, "Your speech is sent to Apple to transcribe interviews you record."],
  [NFC, "Hold your phone near a transit card to read its balance."],
  [MUS, "The app reads your playlists to match songs to your running pace."],
  [LOC, "To tag each photo with the town where you took it."],
  [TRK, "This identifier will be used to deliver personalized ads to you."],
  [TRK, "We use this to measure which ads bring people to the app."],
  [CAM, "Add receipts to your TODO list by taking a picture of them."],
  [LOC, "Navigation needs your location to announce the next turn."],
  [LOC, "Let us show nearby bus stops to you."],
  [PHO, "Pick a profile photo from your library."],
  [CON, "Invite friends from your contacts."],
  [FID, "Log in securely"],
  [CAM, "For video calls with your doctor"],
  [NET, "Discover and connect to Chromecast devices on your Wi-Fi."],
  [TRK, "Ads help keep the app free. Allowing tracking makes them more relevant to you."]
];

const BAD = [
  [CAM, "", "empty"], [CAM, "  \n ", "empty"], [CAM, true, "type"], [CAM, null, "type"],
  [LOC, "To use location.", "restates"],                         // Apple's example
  [LOC, "Your data will be used to provide a better experience.", "vague"], // Apple's example
  [MIC, "Microphone access is needed for a better experience.", "vague"],   // Apple's example
  [MIC, "Turn on microphone access.", "restates"],               // Apple's example
  [CAM, "This app needs access to your camera.", "restates"],
  [CAM, "Acme needs access to your camera.", "restates"],
  [CAM, "myApp needs camera access", "restates"],
  [CAM, "Camera", "restates"],
  [CAM, "Camera access is required.", "restates"],
  [CAM, "We need your permission to use the camera", "restates"],
  [PHO, "Sample Trails would like to access your photos.", "restates"],
  [CON, "Allow Acme to access your contacts.", "restates"],
  [CAM, "This app requires camera access to function properly.", "vague"],
  [LOC, "We use your location to improve our services.", "vague"],
  [BLE, "Bluetooth is needed for some features of the app.", "vague"],
  [CAM, "Allow $(PRODUCT_NAME) to access your camera", "template"],
  [CAL, "Allow $(PRODUCT_NAME) to access your calendars.", "template"],
  [MOT, "Allow $(PRODUCT_NAME) to detect your current motion activity", "template"],
  [CAM, "$(PRODUCT_NAME)", "variable"], [CAM, "${PRODUCT_NAME}.", "variable"], [CAM, "$(CAMERA_TEXT)", "setting"],
  [CAM, "TODO", "placeholder"], [CAM, "TODO: ask legal", "placeholder"], [CAM, "Lorem ipsum dolor sit amet", "placeholder"],
  [CAM, "Your text here", "placeholder"], [CAM, "asdf", "placeholder"], [CAM, "...", "placeholder"], [CAM, "N/A", "placeholder"],
  [CAM, "Privacy - Camera Usage Description", "placeholder"], [CAM, CAM, "placeholder"],
  [CAM, "{{appName}} uses the camera to scan receipts.", "placeholder"], [CAM, "The app uses the camera to [reason].", "placeholder"],
  [CAM, "This app needs the camera to take photos.", "thin"],
  [LOC, "Used for weather.", "thin"],
  [HLT, "Acme Health reads your step count.", "noPurpose"],
  [CAM, "The app uses the camera to scan your receipts. ".repeat(6), "long"],
  [CAM, "The app uses the camera to scan your receipts. ".repeat(100), "tooLong"],
  [TRK, "Allow tracking to get 50 free coins.", "reward"],
  [TRK, "Get a $5 gift card when you allow tracking for ads.", "reward"],
  [TRK, "You must allow tracking to continue using the app.", "reward"],
  [TRK, "Unlock premium themes by accepting personalized ads.", "reward"],
  [TRK, "We use this to suggest hiking trails near your home.", "hidden"],
  [TRK, "This gives you a better experience.", "vague"]
];

const OTHER = [
  [CAM, "La aplicaci\u00f3n necesita acceso a la c\u00e1mara para escanear recibos."],
  [CAM, "L'application utilise la cam\u00e9ra pour scanner vos re\u00e7us."],
  [CAM, "Die App verwendet die Kamera, um Belege zu scannen."],
  [CAM, "Kamerazugriff"],
  [CAM, "Acesso \u00e0 c\u00e2mera para digitalizar documentos."],
  [CAM, "L'app usa la fotocamera per scansionare gli scontrini."],
  [CAM, "De app gebruikt de camera om bonnetjes te scannen."],
  [CAM, "\u30ec\u30b7\u30fc\u30c8\u3092\u30b9\u30ad\u30e3\u30f3\u3059\u308b\u305f\u3081\u306b\u30ab\u30e1\u30e9\u3092\u4f7f\u7528\u3057\u307e\u3059\u3002"],
  [CAM, "\u041f\u0440\u0438\u043b\u043e\u0436\u0435\u043d\u0438\u044e \u043d\u0443\u0436\u043d\u0430 \u043a\u0430\u043c\u0435\u0440\u0430."],
  [CAM, "\u064a\u062d\u062a\u0627\u062c \u0627\u0644\u062a\u0637\u0628\u064a\u0642 \u0625\u0644\u0649 \u0627\u0644\u0643\u0627\u0645\u064a\u0631\u0627"],
  [TRK, "Diese Kennung wird verwendet, um Ihnen Werbung zu zeigen."]
];

for (const [key, text] of GOOD) test("nothing flagged: " + text, () => assert.deepEqual(p.judge(key, text), { status: "ok", ids: [], language: false }));
for (const [key, text, id] of BAD) test(id + ": " + String(text).slice(0, 60), () => {
  const r = p.judge(key, text);
  assert.ok(r.ids.includes(id), JSON.stringify(r));
  assert.ok(r.status === "fix" || r.status === "look");
});
for (const [key, text] of OTHER) test("not judged as English: " + text, () => assert.deepEqual(p.judge(key, text), { status: "language", ids: [], language: true }));

test("the same text is flagged across permissions, not within one", () => {
  const text = "The app uses this to help you plan a hike.";
  const ids = (a, b) => p.check([{ key: a, value: text }, { key: b, value: text + " " }]).lines.map((l) => l.ids.includes("copy"));
  assert.deepEqual(ids(CAM, MIC), [true, true]);
  assert.deepEqual(ids("NSLocationAlwaysUsageDescription", "NSLocationAlwaysAndWhenInUseUsageDescription"), [false, false]);
});

test("unknown keys are named and not judged", () => {
  const r = p.check([{ key: "NSCamreaUsageDescription", value: "x" }, { key: "constructor", value: "x" }, { key: CAM, value: "" }]);
  assert.deepEqual(r.unknown.map((u) => u.key), ["NSCamreaUsageDescription", "constructor"]);
  assert.equal(p.summary(r), "3 lines read: 1 needs a rewrite, 2 keys were not checked.");
});

test("reads an app.json, a bare block and plugin text", () => {
  const block = { [CAM]: "a", CFBundleName: "x", NSLocationTemporaryUsageDescriptionDictionary: { coffee: "c" } };
  const want = [{ key: CAM, value: "a" }, { key: "NSLocationTemporaryUsageDescriptionDictionary", part: "coffee", value: "c" }];
  for (const text of [JSON.stringify({ expo: { ios: { infoPlist: block } } }), JSON.stringify(block), '"infoPlist": ' + JSON.stringify(block) + ","]) {
    assert.deepEqual(p.read(text).entries, want);
  }
  const r = p.read(JSON.stringify({ ios: { infoPlist: { [CAM]: "a" } }, plugins: ["x", ["expo-camera", { microphonePermission: "m", cameraPermission: false }]] }));
  assert.match(r.notes[0], /did not read: expo-camera microphonePermission\./);
});

test("reads typed lines, build settings, strings files and app.config.js", () => {
  const e = (t) => p.read(t).entries.map((x) => [x.key, x.value]);
  assert.deepEqual(e(CAM + ": Scans \"old\" books\n\n" + MIC + " ="), [[CAM, 'Scans "old" books'], [MIC, ""]]);
  assert.deepEqual(e("INFOPLIST_KEY_" + CAM + ' = "Scans it; twice.";'), [[CAM, "Scans it; twice."]]);
  assert.deepEqual(e('INFOPLIST_KEY_' + CAM + '[sdk=iphoneos*] = Scans it.'), [[CAM, "Scans it."]]);
  assert.deepEqual(e(`export default { ios: { infoPlist: {\n // ${MIC}: "old",\n ${CAM}:\n  "Say \\"hi\\".",\n '${MIC}': 'It\\'s on', } } }`), [[CAM, 'Say "hi".'], [MIC, "It's on"]]);
});

test("refuses what it cannot read, in plain words", () => {
  assert.match(p.read("").error, /Paste your Info.plist/);
  assert.match(p.read("bplist00\u0001").error, /binary property list/);
  assert.match(p.read('<!DOCTYPE plist [<!ENTITY a SYSTEM "file:///etc/passwd">]><plist/>').error, /entities/);
  assert.match(p.read("hello").error, /no permission lines/);
  assert.match(p.read("{}").error, /no permission lines/);
  assert.match(p.read("x".repeat(1000001)).error, /one million/);
});

test("the pattern uses the visitor's words and stays blank without them", () => {
  assert.equal(p.pattern(CAM, " to scan receipts. "), "The app uses the camera to scan receipts.");
  for (const key of Object.keys(p.KEYS)) {
    assert.deepEqual(p.judge(key, p.pattern(key, "")).ids, ["placeholder"], key);
    assert.equal(p.judge(key, p.pattern(key, key.includes("Tracking") ? "show ads for hiking boots" : "plan weekend hikes along quiet rivers")).status, "ok", key);
    assert.notEqual(p.judge(key, p.pattern(key, "work properly")).status, "ok", key);
  }
});

test("the page follows the house rules", () => {
  const files = ["index.html", "keys.js", "permission-text.js", "permission-text.css"].map((f) => fs.readFileSync(path.join(dir, f), "utf8"));
  for (const f of files) assert.doesNotMatch(f, /[\u2013\u2014\u2018\u2019\u201c\u201d]/);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)|\sstyle=|\son\w+=|<style/);
  assert.doesNotMatch(files[2], /innerHTML|outerHTML|insertAdjacentHTML|document\.write|fetch\(|localStorage/);
  for (const [, id] of files[2].matchAll(/\$\("([\w-]+)"\)/g)) assert.ok(html.includes(`id="${id}"`), id);
});
