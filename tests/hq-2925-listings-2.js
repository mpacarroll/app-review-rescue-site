// Second set for the listing text check (hq#2925): 10 clean and 10 with planted faults.
// Every app here is made up. This set was written after the rules were tuned on the first set.
// First run: all 10 clean listings were quiet, and 10 of 12 planted faults were found. Missed were
// "Lifetime Deal" and "World's most accurate sleep log"; both were added to the rules afterward,
// so this set is no longer a blind test. Three other findings were right (two repeated keywords
// and a subtitle one character over) and were added to "expect".
"use strict";

module.exports = [
  // ---- Clean ----
  { id: "sober", expect: [], n: "Dry Dock", s: "An alcohol-free day counter", p: "The new year is a good day to start. Or a Tuesday.",
    k: "sobriety,recovery,habit,streak,health,support,quit drinking", d: "Count the days, and the money you kept.\n\nDry Dock is private. There are no groups and no feed. Your first 30 days have a short note each morning.\n\nIf you drink heavily, talk to a doctor before you stop. Stopping suddenly can be dangerous.\n\nDry Dock is free to use. A one-time purchase adds charts.", w: "You can now set the start date in the past." },
  { id: "windowseat", expect: [], n: "Window Seat", s: "What you are flying over", p: "Now with 3,000 rivers and lakes.",
    k: "flight,airplane,geography,map,offline,airport,mountain,pilot", d: "Look out of the window and know what you see.\n\nEnter your flight number before takeoff. Window Seat saves the map and follows along with GPS, even in airplane mode.\n\nThe best views are often on the left side when you fly north along the coast.", w: "Shows the names of mountains as they pass. Fixed the time zone on overnight flights." },
  { id: "physics", expect: [], n: "Quanta: Physics Flashcards", s: "Alpha, beta and gamma decay", p: "The nuclear physics deck has been rewritten by a teacher.",
    k: "science,exam,revision,atom,electron,formula,student,quiz", d: "Short cards for long exams.\n\nEach deck follows one chapter: motion, waves, circuits, and the nucleus. In beta decay, a neutron turns into a proton, and the card shows you how.\n\nTest yourself, then see which cards you missed.", w: "New deck: alpha and beta particles. Test results can be printed." },
  { id: "resale", expect: [], n: "Yardsale Radar", s: "Garage sales on this street", p: "Saturday looks busy. See what is near you.",
    k: "thrift,secondhand,flea market,antique,bargain,neighbor,vintage", d: "See every yard sale within walking distance.\n\nSellers post an address, a time and three photos. Buyers plan a route.\n\nPosting is free. We never take a cut, and there is no chat, so nothing to moderate at midnight.", w: "Sales that have ended now disappear from the map." },
  { id: "habit", expect: [], n: "Loop & Ladder", s: "Small habits, step by step", p: "Set up your January in five minutes.",
    k: "routine,goals,streak,morning,self care,mindful,motivation", d: "Pick one habit. Do it today. Come back tomorrow.\n\nLoop & Ladder works in the free version with two habits.\n\nLoop & Ladder Plus is an auto-renewing subscription with unlimited habits. The price is shown in the app before you subscribe, and it renews until you cancel.\n\nTerms of Use (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/\nPrivacy Policy: https://loopandladder.app/privacy", w: "Move a habit to another day. Better VoiceOver labels." },
  { id: "remote", expect: [], n: "Couch Clicker", s: "A remote for your television", p: "Works with sets made since 2016.",
    k: "control,channel,volume,screen,living room,mute,input", d: "Lost the remote? Use your phone.\n\nCouch Clicker finds televisions on your Wi-Fi network and gives you the buttons you need: volume, input and power.\n\nIt supports many Samsung and LG models. The list is on our support page.\n\nCouch Clicker is not made or endorsed by any television maker.", w: "Finds the television faster after a power cut." },
  { id: "german", expect: [], n: "K\u00fcchenwaage Plus", s: "Rezepte f\u00fcr jede Portion", p: "Neu: Umrechnung f\u00fcr runde Backformen.",
    k: "kochen,backen,gramm,zutaten,umrechnen,mehl,einkauf", d: "Gib die Zahl der G\u00e4ste ein, und die App rechnet alle Mengen um.\n\nOhne Konto und ohne Werbung.", w: "Fehler bei halben Eiern behoben." },
  { id: "japanese", expect: [], n: "\u304a\u5f01\u5f53\u624b\u5e33", s: "\u6bce\u65e5\u306e\u732e\u7acb\u3092\u304b\u3093\u305f\u3093\u306b", p: "\u51ac\u306e\u30ec\u30b7\u30d4\u3092\u8ffd\u52a0\u3057\u307e\u3057\u305f\u3002",
    k: "\u6599\u7406,\u91ce\u83dc,\u5b50\u4f9b,\u8cb7\u3044\u7269,\u7bc0\u7d04,\u6804\u990a", d: "\u3010\u7279\u5fb4\u3011\n\u30fb\u51b7\u8535\u5eab\u306b\u3042\u308b\u3082\u306e\u304b\u3089\u9078\u3079\u307e\u3059\n\u30fb\u5e83\u544a\u306f\u3042\u308a\u307e\u305b\u3093", w: "\u6587\u5b57\u306e\u5927\u304d\u3055\u3092\u5909\u3048\u3089\u308c\u307e\u3059\u3002" },
  { id: "droids", expect: [], n: "Tin Orchard", s: "Farm on a quiet moon", p: "A new helper has landed. Give it a name.",
    k: "farming,robot,crops,space,cozy,story,harvest,pixel", d: "You are the last farmer on the moon, and your only neighbor is an android with a watering can.\n\nPlant, trade and talk. The android remembers what you say and plants flowers you mentioned once.\n\nTake your time. The best ending is a slow one.", w: "Your android can now wear a hat." },
  { id: "invoices", expect: [], n: "Tally Freelance", s: "Invoices in under a minute", p: "Year-end totals are ready to send to your accountant.",
    k: "billing,receipt,client,quote,tax,contractor,estimate,business", d: "Write the job, the hours and the rate. Tally makes a clean PDF.\n\nIt adds up what is unpaid, so a $1,200 invoice from March does not slip your mind.\n\nYour data stays on your device and in your own iCloud. Open the PDF on any computer, Mac or Windows.", w: "Invoices can show a discount. Fixed rounding when a line is $0.005 off." },

  // ---- With planted faults ----
  { id: "g-android-dev", expect: ["platform"], n: "Pocket Ledger", s: "Shared costs for couples", p: "",
    k: "expense,household,rent,bills,split", d: "One list of costs, kept by two people.", w: "- Dark mode\n- Fixed login on some Android 14 devices" },
  { id: "g-platform-kw", expect: ["platform"], n: "Moss & Fern", s: "Name any plant by its leaf", p: "",
    k: "botany,identify,flower,tree,android,nature", d: "Take a photo of a leaf and get three likely names, with how sure we are of each.", w: "Better with ferns." },
  { id: "g-offer", expect: ["price", "waste"], n: "Lifetime Deal: Focusbox", s: "Block noise while you work", p: "",
    k: "timer,concentration,study,deep work", d: "Pick a length, start the box, and put the phone down.", w: "New bell sound." },
  { id: "g-free-kw", expect: ["price"], n: "Ripple Metronome", s: "A steady beat for practice", p: "",
    k: "tempo,rhythm,drum,music,bpm,free,tuner", d: "A large dial, a loud click, and nothing in the way.", w: "Works with the screen locked." },
  { id: "g-template", expect: ["placeholder", "waste"], n: "Harbor Yoga Studio", s: "Book a class in two taps", p: "Welcome to {{studio_name}}",
    k: "stretch,pilates,class,booking,wellness", d: "See the week, pick a class and save your spot. Cancel up to two hours before.", w: "Waitlists." },
  { id: "g-superlative", expect: ["claim", "limit"], n: "Nightjar", s: "World's most accurate sleep log", p: "",
    k: "rest,insomnia,nap,bedtime,snore", d: "Write down when you slept and how you felt. Look for patterns after two weeks.", w: "Charts by month." },
  { id: "g-early", expect: ["beta"], n: "Parcelo", s: "Every package in one list", p: "Early access: help us shape the app.",
    k: "delivery,tracking,shipping,mail,courier", d: "Paste a tracking number and Parcelo follows it to your door.", w: "Added carriers in Canada." },
  { id: "g-competitor", expect: ["othername"], n: "Bramble Lessons", s: "Speak Spanish from day one", p: "",
    k: "duolingo,babbel,vocabulary,grammar,travel", d: "Ten minutes a day of real sentences, spoken by people from five countries.", w: "New unit on food." },
  { id: "g-waste", expect: ["waste", "short"], n: "Paddle Log", s: "Track kayak trips", p: "",
    k: "kayaks,canoe,river,the,gps,tv,lake", d: "Press start at the dock. Paddle Log draws your route and keeps the distance.", w: "Tides on the map." },
  { id: "g-over-promo", expect: ["limit", "claim"], n: "Crate Digger", s: "A shelf for your records", p: "The best vinyl collection app is back with cover scanning, wish lists, price notes, shelf labels, a listening diary, and a new way to lend a record to a friend and get it back again someday.",
    k: "album,lp collection,music,jazz,turntable", d: "Scan the barcode and the sleeve appears. Add where you bought it and what you paid.", w: "Sort by label." }
];
