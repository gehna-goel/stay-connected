# STAY Connected

A mobile-first web app that helps international Stray Kids fans keep up without juggling five apps. It started as my Interaction Design master's thesis at Cal State East Bay (2025), based on 391 survey responses, 13 interviews, a diary study and two rounds of usability testing.

**Live app:** https://gehna-goel.github.io/stay-connected/

Fan-made. Not affiliated with JYP Entertainment.

## What works

- **Sign up, onboarding and profile.** Display name, language, timezone, age, bias and calendar opt-in. Saved on the fan's device.
- **Catch Up.** Today / This Week / Since Last Visit filters with counts. New uploads from the official Stray Kids YouTube channel show up automatically every hour.
- **Schedule.** Every time is entered in Korea time and shown in the fan's own timezone. Fans can subscribe in Google or Apple Calendar, and the calendar stays in sync.
- **Lives.** Filter by year or member, search, recap with key moments, and fan translations that can be edited.
- **Comeback Hub.** Streaming links, voting guides, milestones and a personal checklist.
- **Events.** Official and fan events on a map, city following, RSVP, a downloadable e-ticket and add to calendar.
- **Community and Profile.** Posts, likes, replies, watchlist, RSVPs, saved items and favorite moments.
- **Suggestions.** Fans can suggest missing schedules or events. Each suggestion opens a GitHub issue for review.

## Updating content (no code needed)

Edit these files on GitHub (open the file, click the pencil, then Commit):

| File | What it controls |
| --- | --- |
| `data/schedule.json` | Calendar items. Use Korea time (KST). |
| `data/updates.json` | Hand-picked Catch Up posts (Instagram, news). For an Instagram post, paste the post's link (instagram.com/p/...) as `link` and the card gets a View on Instagram button. |
| `data/content.json` | Members, discography, lives, comebacks, events. Every release in `discography` shows up in the Comeback Hub automatically. Add one line there for a new album. Use `comebacks` only for extra detail (milestones, checklist, content). |

`data/feed.json` and `data/schedule.ics` update themselves through the **Update feed and calendar** GitHub Action. Don't edit them by hand.

### Add a schedule item

```json
{ "title": "Music Bank performance", "date": "2026-12-12", "time": "17:00", "type": "show", "members": ["ot8"] }
```

`type` is one of `event`, `show`, `release`, `anniversary` or `misc`. Leave out `time` for all-day items.

## Tech

Plain HTML, CSS and JavaScript with no build step, hosted on GitHub Pages. The maps use Leaflet with OpenStreetMap tiles. A scheduled GitHub Action reads the public YouTube RSS feed.
