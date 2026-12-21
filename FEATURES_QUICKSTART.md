# GymKioskApp - New Features Quick Start Guide

## 🎯 What's New

Your GymKioskApp now includes three powerful engagement features:
1. **Workout Analytics** - Track your fitness progress
2. **Difficulty Levels** - Choose exercises at your skill level  
3. **Gamification** - Earn badges and maintain streaks

---

## 📊 Workout Analytics

### Access Analytics
1. From the main screen, click **"📊 My Analytics"** button
2. View your workout statistics and history

### What You'll See
- **Total Workouts**: How many you've completed
- **This Month**: Workouts completed this month
- **Avg Duration**: Average workout length (minutes)
- **Current Streak**: Consecutive days exercising

### Favorite Muscle Groups
Shows the muscle groups you exercise most frequently with counts

### Recent Workouts
Timeline of your last 10 workouts showing:
- Date and time
- Muscle groups targeted
- Number of exercises
- Duration

---

## 💪 Difficulty Levels

### How It Works
When selecting exercises for a muscle group, you'll see difficulty filter buttons:
- **🟢 Beginner** - Start here if new to the exercise
- **🟡 Intermediate** - For experienced users
- **🔴 Advanced** - For seasoned athletes

### Using Difficulty Filter
1. Click a muscle group (e.g., "Chest")
2. Click difficulty button to filter exercises
3. "All" shows all exercises
4. Filter persists during your selection

### Exercise Difficulty Indicators
Each exercise shows a colored emoji:
- 🟢 = Beginner level
- 🟡 = Intermediate level
- 🔴 = Advanced level

---

## 🏆 Gamification System

### Earn Badges
Complete specific goals to earn 10 different badges:

**Workout Count Badges:**
- 🎯 **First Step** - Complete 1 workout
- 💪 **Getting Started** - Complete 10 workouts
- 🔥 **Fitness Enthusiast** - Complete 50 workouts
- 👑 **Legendary** - Complete 100 workouts

**Streak Badges:**
- 🏆 **Week Warrior** - 7-day consecutive streak
- ⭐ **Month Master** - 30-day consecutive streak

**Specialty Badges:**
- Back specialist, leg day legend, quick finisher, marathon warrior

### Track Your Streak
Your current workout streak (consecutive days) appears at the top of analytics.
- Win by completing at least 1 workout per day
- Streak resets if you miss a day

### Badges in Progress
See your next 5 badges and progress toward earning them:
- Progress bar shows completion percentage
- "0/10" means you've done 0 of 10 required things

### View Your Achievements
In **"📊 My Analytics"** → **"🏆 Earned Badges"** section
- Green badges = earned
- Gray badges = not yet earned

---

## 🚀 Getting Started

### First Time
1. Create a user profile (required for analytics)
2. Enter your PIN (4 digits)
3. Start working out!

### Building Your Profile
1. Select muscle group → Choose difficulty → Pick exercises
2. After workout, your stats automatically update
3. Streaks calculated based on workout dates
4. Badges awarded when goals met

### Tips for Success
- **Earn badges**: Complete different numbers of workouts
- **Build streaks**: Work out every day (or every other day)
- **Progress badges**: Track progress toward your next badge
- **Try difficulties**: Mix beginner, intermediate, advanced

---

## 📈 Your Analytics Dashboard

### Main Stats (4-Card Grid)
Shows your key performance indicators at a glance

### Favorite Muscle Groups
Your top 5 most-exercised groups - good indicator of strengths

### Earned Badges
All 10 available badges with visual indicators

### Badges in Progress  
Up to 5 badges you're working toward with progress bars

### Recent Workouts
Last 10 workouts chronologically, most recent first

---

## 💡 Pro Tips

- **Build consistency**: Aim for daily workouts to earn streak badges
- **Variety is key**: Work different muscle groups to see "favorites" list
- **Challenge yourself**: Progress from beginner → intermediate → advanced
- **Track progress**: Check analytics weekly to see improvement
- **Share achievements**: View your badges in analytics screen

---

## ⚙️ Technical Details

### Data Storage
- All data stored locally on the kiosk
- No cloud sync (offline-first design)
- Data persists between sessions
- Cleared only when user profile deleted

### Workout Recording
Automatic - happens when you:
- Select exercises and complete builder
- Share a workout QR code
- Mark workout as complete

### Analytics Update
Instant - calculated in real-time from:
- Workout history
- Current date/time
- User profile data

---

## ❓ Frequently Asked Questions

**Q: How are workouts recorded?**
A: Automatically when you complete the workout builder or share a QR code.

**Q: Can I edit past workouts?**
A: Not in current version - future update may add editing.

**Q: What if I miss a day - does my streak reset?**
A: Yes, streaks require consecutive days. Missing 1 day resets to 0.

**Q: Are badges lost if I delete my profile?**
A: Yes - profile deletion removes all associated data.

**Q: Can I see other users' analytics?**
A: No - analytics are private to each user.

**Q: How are difficulty levels chosen?**
A: Manually added to exercise database based on skill requirement.

---

## 🎓 Learning Paths by Difficulty

### 🟢 Beginner Path
Start with fundamental movements to build foundation:
- Basic form and technique
- Lower injury risk
- Build confidence

### 🟡 Intermediate Path  
Advance techniques and increased challenge:
- More complex movements
- Higher intensity
- Better results

### 🔴 Advanced Path
Expert-level exercises:
- Maximum intensity
- Complex variations
- Specialized equipment

---

## 📊 Understanding Your Stats

### Total Workouts
Cumulative count of all completed sessions.
**Goal**: Build momentum - aim for consistent increases

### This Month
Workouts completed in current calendar month.
**Goal**: Consistency - weekly targets help

### Avg Duration
Average time spent per workout (in minutes).
**Goal**: Balance between time and effort

### Current Streak
Consecutive days with at least 1 workout.
**Goal**: Build sustainable habit - daily or every-other-day

---

## 🔄 What Gets Tracked

✅ Workout date & time
✅ Duration (in minutes)  
✅ Muscle groups targeted
✅ Exercises selected
✅ Completion status

❌ Individual exercise reps/sets
❌ Weights used
❌ Rest periods

(These may be added in future versions)

---

## 🎉 Celebrate Your Progress

- First badge? Screenshot it!
- Hit a new streak? High five! 🙌
- Completed 50 workouts? You're a legend!
- Stuck with it for 30 days? Amazing commitment!

Keep crushing those workouts! 💪🔥


# Racquetball touch keyboard

Sign Up, Log In, and administrator PIN reset open a keyboard directly below
the entry form inside the same panel.
Tap a field to reopen it. Name and email use letters; phone and PIN use numeric
keys. Next moves between enabled fields, Done hides the keyboard, and Cancel
closes the form. The panel scrolls to keep the form and keyboard accessible on
smaller screens. Typed characters follow the cursor, including when inserting
or replacing text in a field.

## Racquetball website administration

Open https://app.rdpsplace.me/admin/racquetball and sign in with an existing
gym website account. Render's `GYMKIOSK_RACQUETBALL_ADMIN_EMAILS` setting lists
the authorized account emails; the Blueprint grants access to `rickyp3@me.com`.
This setting does not create an account or change its password.
An absent or empty setting denies all administrator access.
Only grant access after the account exists. Public registration cannot claim an
email reserved in the administrator allowlist.

The private page lists each player's name, email, phone, and signup date, with
search and refresh controls. Player contacts are not available to unauthenticated
visitors or ordinary gym accounts. Plaintext PINs are never uploaded. Salted
scrypt verification hashes are synchronized over HTTPS using the private kiosk
device key so players can sign in online with the same email/PIN.

Use Remove beside a player and confirm to delete their website registration and
online session. A player linked to a scheduled game must first be reassigned or
the game removed. Calendar-only games and scores are unchanged. The separate
kiosk registration remains, but subsequent uploads of that registration are
ignored. For older registrations without a kiosk ID, uploads using the same email
are blocked as well. A new kiosk registration with a different ID can otherwise
be uploaded normally.

For a league withdrawal, choose a registered or scheduled player under Manage
Racquetball Schedule and use Preview Withdrawal. Review the listed 2026–27 games,
then confirm to permanently remove all those games and scores, including the
opponents' results, and any matching website registration. Standings are
recalculated. The kiosk registration remains; its uploads are blocked when its
website registration is deleted. Duplicate registered names must be resolved
first; linked games in other seasons prevent withdrawal.

Kiosk registrations and their upload queue are saved together in SQLite.
Uploads use the same private Render device key configured in kiosk Admin
Settings for phone QR exports. Existing registrations are queued on startup.
New registrations trigger an upload, and failed or offline uploads retry every
minute while the kiosk is running. A signup succeeds locally even when offline.

Deploy the updated server and synchronize the Render Blueprint settings before
using the page. Restart the updated kiosk so it can upload players. Contact
records persist on Render's configured data disk and survive server restarts.

### Racquetball website calendar

The public calendar is at https://app.rdpsplace.me/racquetball, linked from the
gym website home page and the administrator page. Calendar dates show player
names or event titles and confirmed scores (home player first); narrow screens can scroll the calendar horizontally.
Visitors can browse months, select a date for event details, use Today, and refresh for schedule updates.
The calendar starts empty; no placeholder matches are published.

Administrators can confirm or correct results for assigned matches and published
`Week N: Home (home) vs Away (away)` calendar entries under Results and Disputes.
Use Enter / Edit Scores beside a schedule entry or while editing it to open the
correct game's score fields. The player dropdowns are for linking accounts.
On the public calendar, select the date and choose Edit scores (administrator)
under the game. Sign in with an authorized website administrator account to
confirm scores directly; the session is kept only in the current page.
Calendar-only results immediately count in standings using the scheduled names.
Names matching exactly one registered player share that player's standings; if
multiple registrations have the same name, the calendar row remains unlinked.
Player score submissions and rescheduling still require assigned accounts.

Sign into the existing Racquetball administrator page to add, edit, or delete
matches, practices, and other events. Each entry has a title, date, start/end
time, optional location/court, and public notes. All times are Eastern Time
(Ontario), not the visitor's local time. End times must be later on the same
day; split an overnight event into separate dates. Entries are persisted in
SQLite and visible publicly after saving. Do not enter private player contact
details in titles or notes. Deletion requires confirmation.

The website is the shared source for kiosk schedules and standings. Kiosks cache
up to 25 public views for offline use and show their saved-data timestamp. Online
login, score submission, and rescheduling require internet.

### 2026–27 league play

The branded Racquetball home page includes Norfolk Fitness and RDP logos, league
points, public standings, and (after player sign-in) a Canadian rules summary and
My Scheduled Games. The public standings also have a direct URL:
https://app.rdpsplace.me/racquetball/standings. Only player names and aggregate
results are public; contact details and credential hashes remain private.

Admins assign two registered players to each match. Scheduling and accepted
changes reject overlapping player bookings or the same named court. Use
consistent court names. Matches use best-of-three: every game to 15,
with a two-point winning margin in every game. Straight wins/forfeits earn 5
points; tiebreak wins 4; tiebreak losses 2; straight losses scoring at least 20
total points earn 1, otherwise 0. Forfeiting earns 0 without artificial scores.
Ranking uses points, wins, then scored-point differential; equal records tie.

Only the home player can submit a full match result. A durable email queue
sends a score copy to the home player and a confirmation link to the away player;
standings change only after explicit
approval on the website. Visiting an email link alone does not approve anything.
Links expire in seven days and cannot be reused. Rejected scores become disputes
for admin resolution; configured Racquetball administrators receive the
disputed score by email, and the home player is notified. An approved score
triggers a confirmation email to the home player. Admins can confirm/correct a
result or clear it to reopen a match; edits invalidate old confirmation requests.
Existing requests made before the home-only rule remain valid for their original recipient.

Players may suggest one to three alternative date/time slots. The opponent can
select and accept one, or decline all on the website. Acceptance checks conflicts
again, updates the shared calendar, and emails both players the selected time.
Declining notifies the requester. Both actions also work from My Scheduled Games
after sign-in. Confirmation emails use the existing `ALERT_SMTP_*` settings and
`ALERT_EMAIL_FROM` sender; failed delivery retries every minute. Missing email
configuration is reported in server logs, and messages remain queued for retry.
Disputes require `GYMKIOSK_RACQUETBALL_ADMIN_EMAILS` for email notifications;
if it is missing, the dispute is saved but the player is told to contact an administrator.

The Canadian rules panel is an original summary with official Racquetball Canada
and IRF links. It explicitly distinguishes this local league's scoring format
from federation competition rules. Rules were checked October 10, 2026.
