# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Now:** Tom's circle of friends in Marseille, who already know each other. They use Coilà over a coffee, through the day.
- **Later:** a public launch for people who go out in Marseille, including those who know nobody on the app yet. No date is set.

People mostly join from a friend's invite: a page says who invited them and what they'll both see, then two short steps and a 6-digit code by email (or Google). Signing up from a personal link makes them friends at once; from a shared picture, it asks. They skip the tour and go straight to their first coffee; notifications are offered after it.
Sign-up asks for a date of birth, with a minimum age of 15.

## Product Purpose

Coilà is for logging your coffees, seeing where your friends are, and finding cafés in Marseille.

The main job is deliberately a mix of three, with no fixed order between them:

1. **Log your coffees:** check in at a café, tap a coffee, look back through the calendar and stats.
2. **Meet up with friends:** see who is out and where, and hear when one is having a coffee nearby.
3. **Find a café:** explore cafés, coffee shops, roasteries and tea rooms, and what sets each one apart.

## Positioning

One check-in serves all three jobs: it fills your own record, tells your friends where you are, and teaches Coilà your usual coffee at home, sitting in and to go.

Coilà is Boilà's sister brand: the same app, for coffee, and simpler. Nothing is shared between the two.

## Operating Context

- Used on a phone, in a café, often with friends. It can be installed to the home screen.
- Everything except the sign-in screens needs an account, made with an email and password or with Google.
- It opens with no signal, showing what it last loaded. Coffees logged then are sent once there's signal.
- A day starts at 4 AM.
- Coffees can also be logged at "Home", "Work" or "Away", and added to past days from the Calendar.

## Capabilities and Constraints

- **Sections:** Today, Explore, Calendar, Me, Settings.
- **Month recap:** tap the month in the Calendar: new cafés, your usual, who you saw, beans roasted. Never a score or how much was drunk.
- **Ratings:** a coffee not rated yet at a café has a quiet "How was it?" in the Calendar, with a heart or a no.
- **Visits:** place, coffees, who you were with. A visit can be private, and ninja mode hides all of someone's visits from everyone else.
- **Totals:** a number of coffees, and nothing else. No size, no strength, no caffeine.
- **Going out together:** Today shows which friends are out and where; say you're on the way, invite friends to a café, or send one a cheers. An invitation means "come now": the host hears who's coming, who's there and who drops out after a yes, never of a plain no; a no lasts until the next morning. Moving or calling it off is told only when the host says so.
- **Friends** ("Amis" in French): both people say yes, by a request or a personal invite link. Only friends, and people added to a visit, see it. New sign-ups get a friend request from @tom.
- **Nearby alerts:** sent when a friend logs a coffee within 1.5 km, once per visit, never for private visits. They are on by default and can be turned off in Settings › Notifications.
- **Location:** the last position is rounded to about 100 m, ignored after 2 hours, and cleared when alerts are turned off.
- **Coffee crawls:** built but switched off, as in Boilà (`FEATURES.crawls`). Phones need a way in before they come back.
- **Phone notifications:** off until turned on in Settings › Notifications. On iPhone they need Coilà on the home screen.
- **Corrections:** what members add shows at once; their changes to a place or coffee wait for an admin.
- **Coffee beans:** one for each café someone goes to. It roasts at 3, 5 and 10 visits, one a day at most, never for how many
  coffees. The golden one is for bringing in friends: 5 people who joined from your invite and are your friends. Like visits, only friends see which cafés they're for.
- **The Coilà bean:** at 10 approved changes the admins are asked, and decide. Whoever has it (an "editor") corrects places and
  coffees live, except a place's name and address; the admins are told of each change and can take the bean back.
- **Admins:** Settings has what's waiting for review, who has the Coilà bean or could, and whose edits are stopped.
- **Deleting an account:** in Settings › My account, with the password, or by typing the username when there is none.

## Brand Commitments

- The name is **Coilà**, with the accent.
- Say "friends" / "amis", not "mates", "buddies" or "followers".
- French comes first: the app opens in French until someone picks English.

## Evidence on Hand

- 218 Marseille cafés in `convex/data/marseille-cafes.json`, from OpenStreetMap, with addresses from the Base Adresse Nationale and the business register (`scripts/osm-cafes.mjs`). OpenStreetMap data is under the ODbL, so its contributors must be credited.
- A short list of coffees in `convex/seed.ts`; members add more.
- There are no testimonials, user numbers or press. Don't invent any.

## Product Principles

1. **Phone first.** Design for one-handed use while out. Desktop works, but comes second.
2. **French and English are equal.** Every screen ships complete in both.
3. **Friends first, public later.** Serve the current circle well, and note where a feature only works if you already know people.
4. **Keep the three jobs connected.** Logging, friends and discovery should feed each other; don't improve one at the expense of another without deciding to.

## Open Decisions

- When to launch publicly, and what must change first.
- What someone with no friends on the app should see.
- Whether @tom keeps asking every new member after a public launch.
