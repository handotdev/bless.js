// A fictional shop and twelve original sleeves. In each sequence the flip
// from side A to side B happens halfway through.
export const releases = [
  {
    slug: "blue-hour", title: "Blue Hour", artist: "Emi Sato Trio", genre: "Jazz",
    year: 1977, label: "Harbor Light", code: "HL–017", origin: "Japan", price: 32,
    note: "Listen for the ferry horn at the end of Side A. The trio cut this set in a room above the pier, with the windows open and a single mic over Sato’s upright piano.",
    tracks: [
      ["Lanterns", "5:42"], ["Blue Hour", "6:12"], ["Last Ferry", "4:38"],
      ["Harbor Steps", "5:03"], ["An Open Window", "7:21"], ["Daybreak", "4:15"]
    ]
  },
  {
    slug: "melt-index", title: "Melt Index", artist: "Relay FM", genre: "Electronic",
    year: 1994, label: "Link System", code: "LINK–09", origin: "United Kingdom", price: 24,
    note: "Four cuts from a drum machine with a missing snare key. The handclaps take its place, tucked just behind a rubbery bass line. Flip for the stripped-back dub.",
    tracks: [["Melt Index", "6:32"], ["Wide Band", "5:11"], ["Substrate", "7:20"], ["Melt Dub", "5:56"]]
  },
  {
    slug: "after-rain", title: "After Rain", artist: "Billie West", genre: "Soul",
    year: 1972, label: "Maple", code: "MPL–204", origin: "United States", price: 28,
    note: "The room quiets down when West starts singing. There’s a little string section on the opener, but the best take here is a first pass with just guitar and voice.",
    tracks: [
      ["Morning Light", "3:58"], ["After Rain", "4:24"], ["Call Me In", "3:31"],
      ["Over My Shoulder", "4:11"], ["Only Once", "5:10"], ["Wild Honey", "4:08"]
    ]
  },
  {
    slug: "soft-focus", title: "Soft Focus", artist: "Oren Vale", genre: "Ambient",
    year: 1986, label: "Air Mail", code: "AM–016", origin: "Canada", price: 34,
    note: "Vale sent loops of bowed glass and electric piano through two tape decks at slightly different speeds. The parts drift apart for most of Side B, then meet on the last chord.",
    tracks: [
      ["Drift", "6:49"], ["Almost Still", "7:54"], ["Soft Focus", "4:12"],
      ["Contour", "5:04"], ["Distant Weather", "8:23"], ["Back Together", "4:40"]
    ]
  },
  {
    slug: "here-again", title: "Here Again", artist: "Calico Green", genre: "Folk",
    year: 1970, label: "Woven", code: "WV–03", origin: "United Kingdom", price: 26,
    note: "The sisters trade verses, one voice dry and low, the other high and close to the mic. A borrowed twelve-string rings through all six songs.",
    tracks: [
      ["Little Bird", "4:36"], ["Here Again", "3:49"], ["To the Hill", "4:02"],
      ["Mallow", "4:27"], ["South Wind", "5:12"], ["Three More Miles", "4:38"]
    ]
  },
  {
    slug: "kite-season", title: "Kite Season", artist: "Lido Ensemble", genre: "Jazz",
    year: 1968, label: "Plateau", code: "PLT–113", origin: "France", price: 36,
    note: "A baritone sax and three flutes make a strange front line. On the title cut they circle each other for a full minute before the rhythm section comes in.",
    tracks: [
      ["Kite Season", "7:04"], ["String Theory", "5:32"], ["Portside", "5:28"],
      ["The Cut", "4:50"], ["Open Air", "6:17"], ["Four Reeds", "7:02"]
    ]
  },
  {
    slug: "basin-street", title: "Basin Street", artist: "Night Objects", genre: "Electronic",
    year: 1998, label: "Metro Unit", code: "MU–002", origin: "Germany", price: 22,
    note: "A pair of deep, patient club tracks built around a two-note organ figure. The flip holds two edits made for the last half hour of a long night.",
    tracks: [["Basin Street", "7:28"], ["Unit Six", "6:42"], ["Basin Edit", "5:03"], ["First Train", "6:13"]]
  },
  {
    slug: "paper-moon", title: "Paper Moon", artist: "The Longways", genre: "Soul",
    year: 1973, label: "Roundabout", code: "RBT–88", origin: "United States", price: 32,
    note: "Three singers around one microphone and a rhythm guitar that never stops moving. The slow version of “Carousel” turns up at the very end of the record.",
    tracks: [
      ["Carousel", "4:12"], ["Paper Moon", "3:34"], ["Good Company", "4:21"],
      ["Velvet", "5:03"], ["All My Days", "4:51"], ["Carousel (Reprise)", "3:26"]
    ]
  },
  {
    slug: "field-work", title: "Field Work", artist: "Nora Gale", genre: "Folk",
    year: 1974, label: "Finch", code: "FN–14", origin: "Australia", price: 29,
    note: "Gale wrote these songs on the overnight train home. On the quieter cuts a brushed snare keeps the rhythm of the wheels.",
    tracks: [
      ["Passing Places", "4:15"], ["Field Work", "4:42"], ["Acre", "3:56"],
      ["Sleepers", "5:02"], ["Red Dust", "4:32"], ["Porch Light", "4:48"]
    ]
  },
  {
    slug: "low-tide", title: "Low Tide", artist: "Cora Nix", genre: "Ambient",
    year: 1991, label: "Stone Pool", code: "SP–022", origin: "New Zealand", price: 30,
    note: "The pulse under “Swell” is a recording of water moving through the gaps in a sea wall. Nix slows it to half speed, then lets a low organ chord wash over it.",
    tracks: [
      ["Sea Wall", "5:23"], ["Swell", "6:17"], ["Low Tide", "6:07"],
      ["Dunes", "7:34"], ["Sandbar", "4:02"], ["Return", "6:13"]
    ]
  },
  {
    slug: "westbound", title: "Westbound", artist: "Red Line Quintet", genre: "Jazz",
    year: 1965, label: "Signal", code: "SIG–35", origin: "United States", price: 33,
    note: "The drummer calls the changes on the ride cymbal. A young rhythm section pulls the brass through six tunes, barely pausing for applause between them.",
    tracks: [
      ["Switchback", "5:29"], ["Westbound", "6:16"], ["Handoff", "4:55"],
      ["All Aboard", "6:04"], ["Local", "4:42"], ["The Long Run", "7:02"]
    ]
  },
  {
    slug: "orbital", title: "Orbital", artist: "Broad Channel", genre: "Electronic",
    year: 2001, label: "Arc Minute", code: "ARC–18", origin: "Netherlands", price: 21,
    note: "The bass drum drops out twice on “Apogee,” leaving a thin ribbon of melody in the middle of the room. Cut at 45 for plenty of space between the grooves.",
    tracks: [["Orbital", "6:14"], ["Apogee", "5:35"], ["Short Wave", "6:37"], ["Reentry", "6:01"]]
  }
]
