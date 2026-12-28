// Screenshot sizes for the checker (hq#2826), copied from the stores' own pages on
// December 28, 2026. When a store changes a number, change it here and in the table
// in index.html; the test fails if the two differ.
(function (root) {
  "use strict";

  // One size, held either way up.
  function either(w, h) { return [[w, h], [h, w]]; }
  function sizes() { return Array.prototype.concat.apply([], arguments); }

  // Source: App Store Connect Help, "Screenshot specifications".
  // need: the requirement this set can meet, as used in the App Store summary.
  var APPLE = [
    { id: "duo", family: "iPhone", name: "iPhone Duo", sizes: sizes(either(1398, 2034), either(2007, 2853)) },
    { id: "di-large", family: "iPhone", name: "iPhone with Dynamic Island (large display)", need: "iphone-large", sizes: sizes(either(1260, 2736), either(1290, 2796), either(1320, 2868)) },
    { id: "face-large", family: "iPhone", name: "iPhone with Face ID (large display)", need: "iphone-large", sizes: sizes(either(1284, 2778), either(1242, 2688)) },
    { id: "di-medium", family: "iPhone", name: "iPhone with Dynamic Island (medium display)", need: "iphone-medium", sizes: sizes(either(1179, 2556), either(1206, 2622)) },
    { id: "face-medium", family: "iPhone", name: "iPhone with Face ID (medium display)", sizes: sizes(either(1170, 2532), either(1125, 2436), either(1080, 2340)) },
    { id: "home-large", family: "iPhone", name: "iPhone with Home Button (large display)", sizes: either(1242, 2208) },
    { id: "home-medium", family: "iPhone", name: "iPhone with Home Button (medium display)", sizes: either(750, 1334) },
    { id: "home-4", family: "iPhone", name: "iPhone with Home Button (4\" display)", sizes: [[640, 1096], [640, 1136], [1136, 600], [1136, 640]] },
    { id: "home-35", family: "iPhone", name: "iPhone with Home Button (3.5\" display)", sizes: [[640, 920], [640, 960], [960, 600], [960, 640]] },
    { id: "ipad-13", family: "iPad", name: "iPad 13\" display", need: "ipad", sizes: sizes(either(2064, 2752), either(2048, 2732)) },
    { id: "ipad-129", family: "iPad", name: "iPad 12.9\" display", sizes: either(2048, 2732) },
    { id: "ipad-11", family: "iPad", name: "iPad 11\" display", sizes: sizes(either(1488, 2266), either(1512, 2316), either(1668, 2420), either(1668, 2388), either(1640, 2360)) },
    { id: "ipad-105", family: "iPad", name: "iPad 10.5\" display", sizes: either(1668, 2224) },
    { id: "ipad-97", family: "iPad", name: "iPad 9.7\" display", sizes: [[1536, 2008], [1536, 2048], [2048, 1496], [2048, 1536], [768, 1004], [768, 1024], [1024, 748], [1024, 768]] },
    { id: "mac", family: "Mac", name: "Mac", need: "mac", sizes: [[1280, 800], [1440, 900], [2560, 1600], [2880, 1800]] },
    { id: "tv", family: "Apple TV", name: "Apple TV", need: "tv", sizes: [[1920, 1080], [3840, 2160]] },
    { id: "vision", family: "Apple Vision Pro", name: "Apple Vision Pro", need: "vision", sizes: [[3840, 2160]] },
    { id: "watch", family: "Apple Watch", name: "Apple Watch", need: "watch", sizes: [[422, 514], [410, 502], [416, 496], [396, 484], [368, 448], [312, 390]] }
  ];
  var APPLE_MAX = 10;

  // Source: Android Developers, "Capture app screenshots for Google Play". The 384 px
  // Wear OS size, the 960 px foldable side, the file format and the 8 MB limit come
  // from Play Console Help, "Add preview assets to showcase your app".
  // side: limits for each side. maxRatio: long side over short side.
  // shapes: exact width to height, each with its own limits on the width.
  var PLAY = [
    { id: "phone", name: "Phone", side: [320, 3840], maxRatio: 2.3, min: 2, max: 8 },
    { id: "foldable", name: "Foldable", shapes: [
      { ratio: [1, 1], width: [320, 3840] },
      { ratio: [4, 3], width: [427, 3840] },
      { ratio: [10, 16], width: [320, 2400] },
      { ratio: [16, 10], width: [512, 3840] },
      { ratio: [3, 4], width: [320, 2880] } // from the help page only: games, or as an extra
    ], safeSide: 960, min: 3, max: 8 },
    { id: "tablet", name: "Tablet, 7-inch and 10-inch", side: [1080, 3840], maxRatio: 2.3, max: 8 },
    { id: "desktop", name: "Chromebook and desktop", shapes: [
      { ratio: [16, 9], width: [1920, 7680] },
      { ratio: [9, 16], width: [1080, 4320] }
    ], min: 4, max: 8 },
    { id: "wear", name: "Wear OS", shapes: [{ ratio: [1, 1], width: [384, 3840] }], min: 1 }
  ];
  var PLAY_MAX_BYTES = 8 * 1024 * 1024;

  var api = { APPLE: APPLE, APPLE_MAX: APPLE_MAX, PLAY: PLAY, PLAY_MAX_BYTES: PLAY_MAX_BYTES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ARR_SHOT_SIZES = api;
})(typeof window !== "undefined" ? window : null);
