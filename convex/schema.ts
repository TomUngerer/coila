/**
 * Coilà: Boilà's sister app, for coffee. The tables are Boilà's (a port of the Pints of Nice Android app), without
 * strengths, sizes, subtypes, breweries, countries, happy hours and the day after. Timestamps are milliseconds.
 * A coffee is a "drink" in the code, as in Boilà, so its fixes can still be merged here.
 */
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const gender = v.union(
  v.literal("male"),
  v.literal("female"),
  v.literal("non-binary"),
  v.literal("prefer-not-to-say"),
  v.literal("other"),
);
/** "mrs": Marseillais, an Easter egg. French, with some of the app's texts said differently. */
export const language = v.union(v.literal("en"), v.literal("fr"), v.literal("mrs"));
export const attributeType = v.union(v.literal("drink"), v.literal("location"));

export const editKind = v.union(v.literal("place"), v.literal("drink"));
/** Coffee beans, "caps" in the code (lib/caps.ts), by how roasted they are. */
export const capColour = v.union(v.literal("green"), v.literal("blonde"), v.literal("medium"), v.literal("dark"), v.literal("gold"));
/** A form's value: a text, a number (or the number of a type), numbers (of amenities), or rows of hours. */
export const editValue = v.union(v.null(), v.string(), v.number(), v.array(v.number()), v.array(v.object({ days: v.array(v.number()), open_time: v.string(), close_time: v.string() })));

export default defineSchema({
  /** Auth emails caught on a local dev backend (DEV_EMAIL_INBOX=1). */
  devEmails: defineTable({ to: v.array(v.string()), subject: v.optional(v.string()), text: v.optional(v.string()), html: v.optional(v.string()) }),

  /** The six digits in a sign-up email, and the link's own code they stand for (emailCodes.ts). Gone within the hour. */
  emailCodes: defineTable({ email: v.string(), digits: v.string(), code: v.string(), tries: v.number() }).index("by_email", ["email"]),

  /** Next numeric id per table (the app's ids are integers). */
  counters: defineTable({ table: v.string(), next: v.number() }).index("by_table", ["table"]),

  // ---------------------------------------------------------------- people
  /** profiles. Created empty at sign-up; the sign-up form fills it. */
  users: defineTable({
    email: v.optional(v.string()),
    username: v.optional(v.string()), // lowercase, unique
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    dob: v.optional(v.string()), // YYYY-MM-DD
    gender: v.optional(gender),
    avatarId: v.optional(v.id("avatars")), // a stock avatar
    imageId: v.optional(v.id("_storage")), // or an uploaded photo
    imageUrl: v.optional(v.string()),
    language: v.optional(language),
    city: v.optional(v.string()), // CURRENT_CITIES value
    userNumber: v.optional(v.number()),
    isAdmin: v.optional(v.boolean()), // profiles.group === "admin"
    // An admin stopped their additions and corrections to places and drinks (edits.setStopped).
    noEdits: v.optional(v.boolean()),
    // The Coilà bean (edits.ts): "yes", their corrections go live at once. "asked": they have enough approved changes, an admin decides. "no": one did.
    editor: v.optional(v.union(v.literal("asked"), v.literal("yes"), v.literal("no"))),
    // "A buddy is drinking near you" alerts. Off: false (unset is on).
    nearbyAlerts: v.optional(v.boolean()),
    // A new account that hasn't seen the welcome screens yet.
    welcome: v.optional(v.boolean()),
    // Signed up with Google: there's no password to change or to ask for.
    googleOnly: v.optional(v.boolean()),
    // Ninja mode: nobody else sees any of their visits, or that they were on someone's (lib/buddies.ts). Off when unset.
    ninja: v.optional(v.boolean()),
    // The coffees they said are their regulars (visits.setRegular), in place of what Coilà works out (null: none, whatever they log). Only for them.
    regulars: v.optional(v.object({ home: v.optional(v.union(v.id("drinks"), v.null())), sit: v.optional(v.union(v.id("drinks"), v.null())), go: v.optional(v.union(v.id("drinks"), v.null())) })),
    // Where the app last was, rounded to ~100 m, while open with location allowed.
    // Only for those alerts; ignored after 2 hours, cleared when they're turned off.
    // In their invite link: whoever opens it becomes a buddy without asking (people.ts).
    inviteCode: v.optional(v.string()),
    // Who brought them to Coilà: they'd just signed up from that person's invite (people.ts). And when they earned the golden bean themselves.
    invitedBy: v.optional(v.id("users")),
    goldBean: v.optional(v.number()),
    lastPos: v.optional(v.object({ lat: v.number(), lng: v.number(), at: v.number() })),
  })
    .index("by_username", ["username"])
    .index("by_no_edits", ["noEdits"])
    .index("by_editor", ["editor"])
    .index("by_email", ["email"])
    .index("by_admin", ["isAdmin"])
    .index("by_invite", ["inviteCode"])
    .index("by_invited_by", ["invitedBy"])
    .searchIndex("search_username", { searchField: "username" }),

  avatarTypes: defineTable({
    num: v.number(), name: v.string(), description: v.optional(v.string()) }).index("by_num", ["num"]),
  avatars: defineTable({
    num: v.number(), name: v.string(), slug: v.string(), typeId: v.optional(v.id("avatarTypes")) }).index("by_num", ["num"]),

  /** friends: one row per follow (userId follows friendId). */
  friends: defineTable({ userId: v.id("users"), friendId: v.id("users") })
    .index("by_user", ["userId", "friendId"])
    .index("by_friend", ["friendId"]),

  friendGroups: defineTable({
    num: v.number(), // the app's numeric id
    userId: v.id("users"),
    title: v.string(),
    friendIds: v.array(v.id("users")),
  }).index("by_user", ["userId"]).index("by_num", ["num"]),

  /** Glasses raised to buddies (cheers.ts): one row per direction, `at` is the last time. */
  cheers: defineTable({ userId: v.id("users"), friendId: v.id("users"), at: v.number() })
    .index("by_user", ["userId", "friendId"])
    .index("by_friend", ["friendId"]),

  notifications: defineTable({
    userId: v.id("users"),
    body: v.string(),
    // Shown in the list (the bell's dot goes), and opened or ticked off ("Read" in the list).
    seenAt: v.optional(v.number()),
    readAt: v.optional(v.number()),
    // What happened, so the app can phrase it in the reader's language.
    kind: v.optional(v.union(v.literal("follow"), v.literal("buddies"), v.literal("with"), v.literal("nearby"), v.literal("review"), v.literal("join"), v.literal("invite"), v.literal("moved"), v.literal("off"), v.literal("dropped"), v.literal("there"), v.literal("edit_ok"), v.literal("edit_no"), v.literal("cap"), v.literal("invited"), v.literal("gold"), v.literal("editor"), v.literal("editor_ask"), v.literal("live_edit"), v.literal("live_add"), v.literal("cheers"), v.literal("cheers_back"))),
    actor: v.optional(v.string()),
    place: v.optional(v.string()),
    // The place's number, when it's about one with a page. "nearby": also the drink, how far it was, and the visit (one alert per visit).
    placeNum: v.optional(v.number()),
    drink: v.optional(v.string()),
    // "edit_ok", "edit_no": the drink it was about (or placeNum), and why not.
    drinkNum: v.optional(v.number()),
    reason: v.optional(v.string()),
    // "edit_ok", "cap" (something they added was kept): "gold" on old ones, from when that turned a café's bean gold.
    cap: v.optional(capColour),
    metres: v.optional(v.number()),
    visitId: v.optional(v.id("visits")),
    // Deleted by its reader, but kept so the same visit doesn't alert them again.
    deletedAt: v.optional(v.number()),
  })
    .index("by_user", ["userId"])
    .index("by_actor", ["actor"]),

  // ------------------------------------------------------------- reference
  drinkTypes: defineTable({
    num: v.number(), name: v.string(), nameFr: v.optional(v.string()) }).index("by_num", ["num"]),
  locationTypes: defineTable({
    num: v.number(), name: v.string(), nameFr: v.optional(v.string()) }).index("by_num", ["num"]),
  /** Amenities of a place, or traits of a drink. `icon` is an IcoMoon glyph name. */
  attributes: defineTable({
    num: v.number(), // the app's numeric id
    type: attributeType,
    name: v.string(),
    icon: v.optional(v.string()),
    description: v.optional(v.string()),
  }).index("by_type", ["type"]).index("by_num", ["num"]),

  // ---------------------------------------------------------------- places
  locations: defineTable({
    num: v.number(), // the app's numeric id
    name: v.string(),
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    postcode: v.optional(v.string()),
    latitude: v.optional(v.number()),
    longitude: v.optional(v.number()),
    typeId: v.optional(v.id("locationTypes")),
    instagram: v.optional(v.string()),
    website: v.optional(v.string()),
    phone: v.optional(v.string()),
    wifi: v.optional(v.string()),
    attributeIds: v.array(v.id("attributes")),
    favouriteCount: v.number(),
    /** "home", "work" and "away" are the three special places. */
    special: v.optional(v.union(v.literal("home"), v.literal("work"), v.literal("away"))),
    /** "node/123" for places imported from OpenStreetMap (seed:marseille), so a rerun updates them. */
    osmId: v.optional(v.string()),
  })
    .index("by_special", ["special"])
    .index("by_osm", ["osmId"])
    .searchIndex("search_name", { searchField: "name" }).index("by_num", ["num"]),

  /** days: 1 = Monday … 7 = Sunday (the form and the open-now check use this). */
  openingHours: defineTable({
    num: v.number(), // the app's numeric id
    locationId: v.id("locations"),
    days: v.array(v.number()),
    openTime: v.string(), // "HH:MM"
    closeTime: v.string(),
  }).index("by_location", ["locationId"]).index("by_num", ["num"]),

  // ---------------------------------------------------------------- drinks
  drinks: defineTable({
    num: v.number(), // the app's numeric id
    name: v.string(),
    typeId: v.optional(v.id("drinkTypes")),
    attributeIds: v.array(v.id("attributes")),
    favouriteCount: v.number(),
  }).searchIndex("search_name", { searchField: "name" }).index("by_num", ["num"]),

  /** Members' corrections waiting for an admin, and what they added, to look over (edits.ts). */
  edits: defineTable({
    kind: editKind,
    num: v.number(), // the place's or drink's number
    added: v.boolean(), // already live: a new place or drink, or see `live`; otherwise a change that isn't
    live: v.optional(v.boolean()), // an editor's change: not a new place or drink
    userId: v.id("users"),
    status: v.union(v.literal("waiting"), v.literal("approved"), v.literal("refused")),
    changes: v.array(v.object({ field: v.string(), from: editValue, to: editValue })),
    at: v.number(), // when it was last sent
    reviewedBy: v.optional(v.id("users")),
    reason: v.optional(v.string()),
  })
    .index("by_status", ["status", "at"])
    .index("by_user", ["userId", "status", "added"])
    .index("by_target", ["kind", "num"]),

  // ---------------------------------------------------------------- visits
  /** user_visits. A visit lasts until `expires` (the next midnight). */
  visits: defineTable({
    userId: v.id("users"),
    locationId: v.id("locations"),
    timestamp: v.number(),
    expires: v.number(),
    isPrivate: v.boolean(),
    attendeeIds: v.array(v.id("users")),
    /** "Away" only: what they call it ("Cinema"). Words on this visit, never a place on the map. */
    where: v.optional(v.string()),
  })
    .index("by_user_time", ["userId", "timestamp"])
    .index("by_location_time", ["locationId", "timestamp"]),

  /** user_visit_attendees: who was with whom, for "visits together". */
  visitAttendees: defineTable({ visitId: v.id("visits"), userId: v.id("users") })
    .index("by_visit", ["visitId"])
    .index("by_user", ["userId"]),

  /** user_visit_drinks */
  visitDrinks: defineTable({
    visitId: v.id("visits"),
    userId: v.id("users"),
    locationId: v.id("locations"),
    drinkId: v.id("drinks"),
    timestamp: v.number(),
    /** Taken away, not drunk there. Never set at home or away. */
    toGo: v.optional(v.boolean()),
  })
    .index("by_visit", ["visitId", "timestamp"])
    .index("by_user_time", ["userId", "timestamp"])
    .index("by_drink_time", ["drinkId", "timestamp"])
    .index("by_location_time", ["locationId", "timestamp"]),

  /** Phones that get notifications with the app closed (push.ts). */
  pushDevices: defineTable({
    userId: v.id("users"),
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
  })
    .index("by_user", ["userId"])
    .index("by_endpoint", ["endpoint"]),

  /** Who's on the way to whom, and who was asked out (outings.ts). */
  outings: defineTable({
    userId: v.id("users"),
    hostId: v.id("users"),
    locationId: v.id("locations"),
    /** "there": they've got there, kept so the host's Today can say so. */
    status: v.union(v.literal("invited"), v.literal("going"), v.literal("there")),
    /** The café it was before the host moved everyone to this one: their card says it changed. */
    from: v.optional(v.id("locations")),
    at: v.number(),
    expires: v.number(),
    /** Said no: kept until it's over, so it can be undone. */
    left: v.optional(v.boolean()),
    /** The host has taken that no off their list. Kept, so they can't be asked again before tomorrow. */
    cleared: v.optional(v.boolean()),
  })
    .index("by_user", ["userId", "hostId"])
    .index("by_host", ["hostId"]),

  // ------------------------------------------------------- likes, dislikes
  /** What someone thought of a coffee at one café (tastes.ts): theirs, and their mates' to see when it was liked. */
  tastes: defineTable({ userId: v.id("users"), drinkId: v.id("drinks"), locationId: v.id("locations"), liked: v.boolean() })
    .index("by_user", ["userId", "drinkId", "locationId"])
    .index("by_drink", ["drinkId"])
    .index("by_location", ["locationId"]),
  /** Places you've been, ticked by hand (checking in counts on its own). */
  beenLocations: defineTable({ userId: v.id("users"), locationId: v.id("locations") })
    .index("by_location", ["locationId"])
    .index("by_user", ["userId", "locationId"]),
  favouriteLocations: defineTable({ userId: v.id("users"), locationId: v.id("locations") })
    .index("by_user", ["userId", "locationId"])
    .index("by_location", ["locationId"]),
  dislikedLocations: defineTable({ userId: v.id("users"), locationId: v.id("locations") })
    .index("by_location", ["locationId"])
    .index("by_user", ["userId", "locationId"]),
  favouriteCrawls: defineTable({ userId: v.id("users"), crawlId: v.id("crawls") })
    .index("by_user", ["userId", "crawlId"])
    .index("by_crawl", ["crawlId"]),

  // ---------------------------------------------------------------- crawls
  crawls: defineTable({
    num: v.number(), // the app's numeric id
    creatorId: v.optional(v.id("users")),
    title: v.string(),
    excerpt: v.optional(v.string()),
    description: v.optional(v.string()),
    image: v.optional(v.string()),
    isFeatured: v.boolean(),
    locationIds: v.array(v.id("locations")),
  })
    .index("by_creator", ["creatorId"])
    .index("by_featured", ["isFeatured"]).index("by_num", ["num"]),

  userCrawls: defineTable({
    userId: v.id("users"),
    crawlId: v.id("crawls"),
    attendeeIds: v.array(v.id("users")),
    isCompleted: v.boolean(),
    completedIds: v.array(v.id("locations")),
    skippedIds: v.array(v.id("locations")),
  }).index("by_user", ["userId", "crawlId"]),
});
